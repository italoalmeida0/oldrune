#!/usr/bin/env python3
"""
Gielinor 2007 (HDOS Edition) — Studio-Grade Smooth-Shaded PBR 3D Character, Equipment,
Monster & Skeletal Animation Pipeline (Blender 4.5.9 LTS headless -> GLB + manifest.json)

Run:
  blender --background --python tools/blender/build_characters.py

Conventions:
  - 1 OSRS Tile = 1.0m, Human height = 1.75m, Origin (0,0,0) between feet soles.
  - Blender Z-up (+Z Up, -Y Forward, +X Character Left, -X Character Right)
    -> glTF export_yup=True (+Y Up, +Z Forward, +X Character Left, -X Character Right).
  - Vertex Colors: BYTE_COLOR CORNER written via .color_srgb (NEVER linear .color).
  - HDOS Smooth Shading: smooth organic lofts (10-12 sides) + angle-based crease edge-split (~44 deg)
    preserving 100% exact bone weights & face colors!
  - HDOS PBR Materials:
      * matte:    Metallic=0.00, Roughness=0.84, Specular IOR Level=0.35 (skin, cloth, wood, hides)
      * metal:    Metallic=0.72, Roughness=0.28, Specular IOR Level=0.50 (gleaming Bronze->Dragon gear!)
      * emissive: Metallic=0.00, Roughness=0.35, Emission Strength=1.60  (demon eyes, wizard orb!)
  - Animations: 30 FPS (18 frames = 600ms OSRS tick), export_animation_mode='ACTIONS'.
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
CHAR_OUT_DIR = REPO_ROOT / "public" / "assets" / "models" / "characters"
NPC_OUT_DIR = REPO_ROOT / "public" / "assets" / "models" / "npcs"

FPS = 30
TICK_FRAMES = 18  # 600ms OSRS game tick @ 30 FPS

# Exact 25 HumanRig bones (20 anatomical + 3 attachment sockets + 2 multi-segment flowing cape chain bones)
HUMAN_BONES = [
    "Root", "Pelvis", "Spine", "Chest", "Neck", "Head",
    "Shoulder_L", "UpperArm_L", "Forearm_L", "Hand_L",
    "Shoulder_R", "UpperArm_R", "Forearm_R", "Hand_R",
    "Thigh_L", "Shin_L", "Foot_L",
    "Thigh_R", "Shin_R", "Foot_R",
    "Weapon_R", "Shield_L", "Cape_Back", "Cape_Mid", "Cape_Hem",
]

# Classic OSRS default "Bob" appearance hex palette (lifted cleanly for HDOS ACESFilmic lighting)
BOB_DEFAULTS = {
    "Body_Skin": "#DFA984",
    "Body_Torso": "#3F7E34",
    "Body_Arms": "#3F7E34",
    "Body_Legs": "#866C4C",
    "Body_Boots": "#523A24",
    "Body_Hands": "#DFA984",
    "Body_Hair": "#4E341E",
}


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
    return (clamp01(rgb[0] * factor), clamp01(rgb[1] * factor), clamp01(rgb[2] * factor))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.render.fps_base = 1.0


def make_hdos_material(name: str, pbr: str = "matte", base_tint_hex: str = None, emissive_hex: str = None):
    """
    Create HDOS-grade PBR vertex-colored material (Blender 4.5.9 LTS).
      pbr='matte':    Metallic=0.00, Roughness=0.84, Specular IOR Level=0.35 (skin, cloth, wood, fur)
      pbr='metal':    Metallic=0.72, Roughness=0.28, Specular IOR Level=0.50 (gleaming armor/blades/gold!)
      pbr='emissive': Metallic=0.00, Roughness=0.35, Emission Strength=1.60  (demon eyes, magic orb!)
    """
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")

    if pbr == "metal":
        bsdf.inputs["Metallic"].default_value = 0.72
        bsdf.inputs["Roughness"].default_value = 0.28
        bsdf.inputs["Specular IOR Level"].default_value = 0.50
    elif pbr == "molten":
        bsdf.inputs["Metallic"].default_value = 0.0
        bsdf.inputs["Roughness"].default_value = 0.62
        bsdf.inputs["Specular IOR Level"].default_value = 0.35
        bsdf.inputs["Emission Strength"].default_value = 0.44
        if emissive_hex is not None:
            bsdf.inputs["Emission Color"].default_value = hex_to_linear(emissive_hex)
    elif pbr == "emissive":
        bsdf.inputs["Metallic"].default_value = 0.0
        bsdf.inputs["Roughness"].default_value = 0.35
        bsdf.inputs["Specular IOR Level"].default_value = 0.40
        bsdf.inputs["Emission Strength"].default_value = 1.65
        if emissive_hex is not None:
            bsdf.inputs["Emission Color"].default_value = hex_to_linear(emissive_hex)
    else:
        bsdf.inputs["Metallic"].default_value = 0.0
        bsdf.inputs["Roughness"].default_value = 0.84
        bsdf.inputs["Specular IOR Level"].default_value = 0.35

    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"

    if base_tint_hex is not None:
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs[7].default_value = hex_to_linear(base_tint_hex)
        nt.links.new(vc.outputs["Color"], mix.inputs[6])
        nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    else:
        nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])

    if pbr == "emissive" and emissive_hex is None:
        nt.links.new(vc.outputs["Color"], bsdf.inputs["Emission Color"])

    return mat


def export_glb(filepath: Path, has_rig: bool = True, has_anims: bool = True):
    filepath.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(filepath),
        export_format="GLB",
        export_yup=True,
        export_apply=not has_rig,
        export_materials="EXPORT",
        export_vertex_color="MATERIAL",
        export_all_vertex_colors=False,
        export_normals=True,
        export_texcoords=False,
        export_skins=has_rig,
        export_animations=has_anims,
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
        export_frame_step=1,
        export_optimize_animation_size=True,
        export_lights=False,
        export_cameras=False,
    )


# ==============================================================================
# HDOS SMOOTH-SHADED SCULPTING ENGINE (BMesh + Crease Edge-Split + Bone Weights)
# ==============================================================================
class OSRSMeshBuilder:
    """
    Builds silky smooth-shaded HDOS character, armor & monster meshes with:
      - High-craft tapered organic lofts (10-12 sides), smooth limbs, sculpted blades & shields
      - Per-face sRGB color + top-down directional & vertical AO lift
      - Angle-based bmesh crease edge-splitting (~44 deg) so organic limbs/faces/capes are
        silky smooth while armor bevels, sword ridges & shield keels stay razor crisp!
      - 100% preserved per-vertex bone weights even across crease splits!
    """

    def __init__(self, name: str):
        self.name = name
        self.bm = bmesh.new()
        self.face_colors = {}     # BMFace -> (r, g, b) sRGB
        self.face_shade_mode = {} # BMFace -> float AO strength
        self.vert_weights = {}    # BMVert -> dict[bone_name, float]

    def _add_vert(self, co, weights=None):
        v = self.bm.verts.new(Vector(co))
        if weights:
            self.vert_weights[v] = dict(weights)
        return v

    def _add_face(self, verts, color_srgb, ao_strength=1.0, smooth=True):
        """Add triangle/quad face, or fan-triangulate N-gons immediately so EVERY face keeps its color."""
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
                n = r.get("n", 10)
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
                bm_rings.append([self._add_vert(p, w(p) if callable(w) else w) for p in pts])
                centers.append(c)
            else:
                pts, w = r
                bm_rings.append([self._add_vert(p, w(p) if callable(w) else w) for p in pts])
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
                if color_fn is not None:
                    fc = (r0[i].co + r0[j].co + r1[j].co + r1[i].co) * 0.25
                    cval = color_fn(fc, ri, i, n)
                    f_rgb = hex_to_srgb(cval) if isinstance(cval, str) else cval
                elif rgb_alt is not None and ((ri + i) % 2 == 1):
                    f_rgb = rgb_alt
                f = self._add_face([r0[i], r0[j], r1[j], r1[i]], f_rgb, ao_strength, smooth)
                if f:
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
                tang = (t1 + t2)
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
            checkered_color=checkered_color,
        )

    def add_lobe(
        self, center, radii, color, weights=None, subdiv=2, jitter=0.0, seed=0,
        smooth=True, ao_strength=1.0, rot_euler=(0.0, 0.0, 0.0),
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
                faces.append(f)
        tmp.free()
        self._ensure_outward(faces, c)
        return faces

    def add_wedge(self, center, dims, taper_top=(0.6, 0.6), color="#FFFFFF", weights=None, rot_euler=(0, 0, 0), smooth=False, ao_strength=1.0):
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
        """Crisp diamond-cross-section medieval blade (sharp creases preserved for gleaming HDOS steel!)."""
        rgb_e = hex_to_srgb(color_edge) if isinstance(color_edge, str) else color_edge
        rgb_s = (
            (hex_to_srgb(color_spine) if isinstance(color_spine, str) else color_spine)
            if color_spine else shade_srgb(rgb_e, 0.88)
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
            tip_v = self._add_vert((top_c.x, top_c.y - 0.006, top_c.z + 0.045), weights)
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

    def add_quad_patch(self, p0, p1, p2, p3, color, weights=None, ao_strength=0.3):
        rgb = hex_to_srgb(color) if isinstance(color, str) else color
        vs = [self._add_vert(p, weights) for p in (p0, p1, p2, p3)]
        return self._add_face(vs, rgb, ao_strength, smooth=False)

    def finalize(self, material, arm_obj=None, collection=None, crease_angle_deg=44.0):
        """
        Finalize BMesh into Blender Mesh Object with:
          - HDOS smooth shading + exact angle-based crease edge-splitting (default 44 deg)
          - Preserved bone weights across all split vertices
          - Accurate sRGB vertex colors written via .color_srgb
        """
        if len(self.bm.faces) == 0:
            self.bm.free()
            return None

        # Triangulate any stray N-gons while preserving face colors
        ngons = [f for f in self.bm.faces if len(f.verts) > 4]
        if ngons:
            orig_col = {f: (self.face_colors.get(f, (0.85, 0.85, 0.85)), self.face_shade_mode.get(f, 1.0)) for f in ngons}
            ret = bmesh.ops.triangulate(self.bm, faces=ngons)
            for new_f, old_f in ret.get("face_map", {}).items():
                if old_f in orig_col:
                    self.face_colors[new_f], self.face_shade_mode[new_f] = orig_col[old_f]

        # Snapshot bone weights by quantized 3D position BEFORE edge-splitting
        pos_weights = {}
        for v, w in self.vert_weights.items():
            if v.is_valid:
                key = (round(v.co.x, 5), round(v.co.y, 5), round(v.co.z, 5))
                pos_weights[key] = w

        # Apply crisp HDOS crease edge-splitting: edges sharper than crease_angle_deg OR bordering flat faces stay crisp;
        # smooth curved organic surfaces (< crease_angle_deg) interpolate silky smooth normals!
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

        # Compute per-face sRGB color with subtle HDOS top-down directional & vertical AO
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

        # Re-resolve weights for all vertices (including newly split crease verts!)
        v_weights_by_idx = {}
        for i, v in enumerate(self.bm.verts):
            w = self.vert_weights.get(v)
            if w is None:
                key = (round(v.co.x, 5), round(v.co.y, 5), round(v.co.z, 5))
                w = pos_weights.get(key)
            if w:
                v_weights_by_idx[i] = w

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
            vgroups = {}
            for vi, wdict in v_weights_by_idx.items():
                total = sum(wdict.values())
                if total <= 1e-6:
                    continue
                for bname, wt in wdict.items():
                    vg = vgroups.get(bname)
                    if vg is None:
                        vg = obj.vertex_groups.new(name=bname)
                        vgroups[bname] = vg
                    vg.add([vi], wt / total, "REPLACE")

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


UPRIGHT_BONES = {"Root", "Pelvis", "Spine", "Chest", "Neck", "Head", "Cape_Back", "Cape_Mid", "Cape_Hem"}


def set_pose_armature_rot(arm_obj, bone_name: str, rx_deg: float, ry_deg: float, rz_deg: float, frame: int):
    """
    Apply an intuitive armature-space rotation around the bone's head, converted cleanly into bone-local XYZ:
      - Upright spine/root/head/cape bones use 'ZYX' (R = Rx @ Ry @ Rz): axial yaw twist happens FIRST
        around vertical +Z before forward pitch, preventing sideways falling lean during slashes/woodcut/run!
      - Hanging limb bones use 'YXZ' (R = Rz @ Rx @ Ry): outward abduction happens before forward pitch
        so overhead arms stay spread cleanly outward.
    """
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


def up_rot(fwd=0.0, lean_L=0.0, turn_L=0.0):
    return (fwd, lean_L, turn_L)


def limb_L(fwd=0.0, out=0.0, twist=0.0):
    return (-fwd, -out, -twist)


def limb_R(fwd=0.0, out=0.0, twist=0.0):
    return (-fwd, out, twist)


def cape_rot(billow=0.0, sway_L=0.0):
    """Cape_Back: +billow trails lower cape gently backward (already inherits torso pitch!)."""
    return (billow, sway_L, 0.0)


def reset_pose(arm_obj):
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def author_action(arm_obj, clip_name: str, frame_end: int, keyframes, loop: bool = False, linear_bones=None):
    """
    Author a Blender 4.5.9 LTS Action with buttery BEZIER (AUTO_CLAMPED) organic easing
    and automatic phase-delayed secondary cloth wave physics on Cape_Mid -> Cape_Hem!
    """
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    if arm_obj.animation_data is None:
        arm_obj.animation_data_create()
    reset_pose(arm_obj)

    act = bpy.data.actions.new(name=clip_name)
    act.use_fake_user = True
    arm_obj.animation_data.action = act

    has_cape_chain = (
        arm_obj.pose.bones.get("Cape_Mid") is not None
        and arm_obj.pose.bones.get("Cape_Hem") is not None
    )

    # Synthesize gravity-draped & phase-delayed secondary cloth wave on Cape_Back/Cape_Mid/Cape_Hem when not explicitly keyed!
    processed_kfs = []
    n_kf = len(keyframes)
    cycle_n = max(1, n_kf - 1)
    has_any_cape = any("Cape_Back" in (k[1] or {}) for k in keyframes)
    for idx, (frame, rdict, ldict) in enumerate(keyframes):
        rd = dict(rdict or {})
        if has_cape_chain:
            explicit_chain = ("Cape_Mid" in rd) or ("Cape_Hem" in rd)
            torso_fwd = (
                rd.get("Pelvis", (0.0, 0.0, 0.0))[0]
                + rd.get("Spine", (0.0, 0.0, 0.0))[0]
                + rd.get("Chest", (0.0, 0.0, 0.0))[0]
            )
            if not explicit_chain and torso_fwd > 10.0:
                # GLOBAL GRAVITY-DRAPED CAPE FIX: counter-pitch forward torso bends (-0.92 * torso_fwd weighted
                # lower down the cloth chain: -0.12 / -0.44 / -0.36) so upper cape skims cleanly over the bent
                # spine/buttocks (ZERO back clip on bury/emote_bow) while mid & hem cascade straight down!
                base_sway = rd.get("Cape_Back", (0.0, 0.0, 0.0))[1]
                rd["Cape_Back"] = (round(-0.12 * torso_fwd, 2), base_sway * 0.65, 0.0)
                rd["Cape_Mid"]  = (round(-0.44 * torso_fwd, 2), base_sway * 0.45, 0.0)
                rd["Cape_Hem"]  = (round(-0.36 * torso_fwd, 2), base_sway * 0.30, 0.0)
            elif not explicit_chain and torso_fwd < -10.0:
                # Backward-arch windup (mine mn_up, attack_crush cr_up): drape cape smoothly down behind arched back!
                base_sway = rd.get("Cape_Back", (0.0, 0.0, 0.0))[1]
                arch = -torso_fwd
                rd["Cape_Back"] = (round(0.45 * arch, 2), base_sway * 0.70, 0.0)
                rd["Cape_Mid"]  = (round(0.25 * arch, 2), base_sway * 0.50, 0.0)
                rd["Cape_Hem"]  = (round(0.15 * arch, 2), base_sway * 0.35, 0.0)
            elif has_any_cape or ("Cape_Back" in rd):
                prev_i = (idx - 1) % cycle_n if (loop and n_kf > 2) else max(0, idx - 1)
                prev2_i = (idx - 2) % cycle_n if (loop and n_kf > 2) else max(0, idx - 2)
                cb_now = rd.get("Cape_Back", (0.0, 0.0, 0.0))
                cb_p1 = (keyframes[prev_i][1] or {}).get("Cape_Back", cb_now)
                cb_p2 = (keyframes[prev2_i][1] or {}).get("Cape_Back", cb_p1)
                if "Cape_Mid" not in rd:
                    mb_x = max(-14.0, min(28.0, 0.42 * cb_now[0] + 0.58 * cb_p1[0]))
                    mb_y = max(-18.0, min(18.0, 0.35 * cb_now[1] + 0.72 * cb_p1[1]))
                    rd["Cape_Mid"] = (mb_x, mb_y, 0.0)
                if "Cape_Hem" not in rd:
                    hb_x = max(-16.0, min(32.0, 0.22 * cb_now[0] + 0.45 * cb_p1[0] + 0.43 * cb_p2[0]))
                    hb_y = max(-22.0, min(22.0, 0.18 * cb_now[1] + 0.48 * cb_p1[1] + 0.56 * cb_p2[1]))
                    rd["Cape_Hem"] = (hb_x, hb_y, 0.0)
        processed_kfs.append((frame, rd, ldict or {}))

    rot_bones = set()
    loc_bones = set()
    for _, rdict, ldict in processed_kfs:
        rot_bones.update(rdict.keys())
        loc_bones.update(ldict.keys())
    rot_bones.add("Root")

    for frame, rdict, ldict in processed_kfs:
        for bname in rot_bones:
            rx, ry, rz = rdict.get(bname, (0.0, 0.0, 0.0))
            set_pose_armature_rot(arm_obj, bname, rx, ry, rz, frame)
        for bname in loc_bones:
            dx, dy, dz = ldict.get(bname, (0.0, 0.0, 0.0))
            set_pose_armature_loc(arm_obj, bname, dx, dy, dz, frame)

    # Apply smooth BEZIER (AUTO_CLAMPED) organic easing across all Blender 4.5.9 layered channelbags!
    lin_set = set(linear_bones or ())
    fcurves_all = []
    if hasattr(act, "layers") and act.layers:
        for layer in act.layers:
            for strip in layer.strips:
                if hasattr(strip, "channelbags"):
                    for cb in strip.channelbags:
                        fcurves_all.extend(cb.fcurves)
    elif hasattr(act, "fcurves"):
        fcurves_all.extend(act.fcurves)

    for fc in fcurves_all:
        is_linear = any(f'pose.bones["{bn}"]' in fc.data_path for bn in lin_set)
        for kp in fc.keyframe_points:
            if is_linear:
                kp.interpolation = "LINEAR"
            else:
                kp.interpolation = "BEZIER"
                kp.handle_left_type = "AUTO_CLAMPED"
                kp.handle_right_type = "AUTO_CLAMPED"
        fc.update()

    act.frame_start = 0
    act.frame_end = frame_end
    act.use_frame_range = True
    bpy.ops.object.mode_set(mode="OBJECT")
    return act


# ==============================================================================
# PART 1: CANONICAL HUMAN RIG (25 BONES, 1.75m) & SMOOTH HDOS BODY + 47 CLIPS
# ==============================================================================
def make_human_bone_defs(scale=1.0, shoulder_w=0.21, hunch_y=0.0, tail_bones=False, wing_bones=False, cape_chain=False):
    s = scale
    sw = shoulder_w * s
    hy = hunch_y * s
    defs = [
        ("Root",       (0.0, 0.0, 0.0),                (0.0, 0.0, 0.14 * s),                 None,         None),
        ("Pelvis",     (0.0, 0.0, 0.86 * s),           (0.0, 0.0, 1.02 * s),                 "Root",       None),
        ("Spine",      (0.0, 0.0, 1.02 * s),           (0.0, hy * 0.5, 1.22 * s),            "Pelvis",     None),
        ("Chest",      (0.0, hy * 0.5, 1.22 * s),      (0.0, hy, 1.44 * s),                  "Spine",      None),
        ("Neck",       (0.0, hy, 1.44 * s),            (0.0, hy * 1.15, 1.51 * s),           "Chest",      None),
        ("Head",       (0.0, hy * 1.15, 1.51 * s),     (0.0, hy * 1.15, 1.75 * s),           "Neck",       None),

        ("Shoulder_L", ( 0.05 * s, hy, 1.40 * s),      ( sw, hy, 1.39 * s),                  "Chest",      None),
        ("UpperArm_L", ( sw, hy, 1.39 * s),            ( sw + 0.025 * s, hy + 0.015 * s, 1.12 * s), "Shoulder_L", None),
        ("Forearm_L",  ( sw + 0.025 * s, hy + 0.015 * s, 1.12 * s), (sw + 0.035 * s, hy - 0.02 * s, 0.87 * s), "UpperArm_L", None),
        ("Hand_L",     ( sw + 0.035 * s, hy - 0.02 * s, 0.87 * s), (sw + 0.035 * s, hy - 0.04 * s, 0.77 * s), "Forearm_L",  None),

        ("Shoulder_R", (-0.05 * s, hy, 1.40 * s),      (-sw, hy, 1.39 * s),                  "Chest",      None),
        ("UpperArm_R", (-sw, hy, 1.39 * s),            (-sw - 0.025 * s, hy + 0.015 * s, 1.12 * s), "Shoulder_R", None),
        ("Forearm_R",  (-sw - 0.025 * s, hy + 0.015 * s, 1.12 * s), (-sw - 0.035 * s, hy - 0.02 * s, 0.87 * s), "UpperArm_R", None),
        ("Hand_R",     (-sw - 0.035 * s, hy - 0.02 * s, 0.87 * s), (-sw - 0.035 * s, hy - 0.04 * s, 0.77 * s), "Forearm_R",  None),

        ("Thigh_L",    ( 0.10 * s, 0.0, 0.86 * s),     ( 0.10 * s, -0.01 * s, 0.46 * s),     "Pelvis",     None),
        ("Shin_L",     ( 0.10 * s, -0.01 * s, 0.46 * s), (0.10 * s, 0.01 * s, 0.10 * s),     "Thigh_L",    None),
        ("Foot_L",     ( 0.10 * s, 0.01 * s, 0.10 * s),  (0.10 * s, -0.14 * s, 0.02 * s),    "Shin_L",     None),

        ("Thigh_R",    (-0.10 * s, 0.0, 0.86 * s),     (-0.10 * s, -0.01 * s, 0.46 * s),     "Pelvis",     None),
        ("Shin_R",     (-0.10 * s, -0.01 * s, 0.46 * s), (-0.10 * s, 0.01 * s, 0.10 * s),    "Thigh_R",    None),
        ("Foot_R",     (-0.10 * s, 0.01 * s, 0.10 * s),  (-0.10 * s, -0.14 * s, 0.02 * s),   "Shin_R",     None),

        # Exact glTF socket bones (pure identity on Head/Chest/Pelvis/Shield_L/Cape_Back, forward grip on Weapon_R!)
        ("Weapon_R",   (-sw - 0.035 * s, hy - 0.04 * s, 0.81 * s), (-sw - 0.035 * s, hy - 0.15 * s, 0.85 * s), "Hand_R", (0.0, -0.34, -0.94)),
        ("Shield_L",   ( sw + 0.085 * s, hy - 0.01 * s, 0.94 * s), ( sw + 0.085 * s, hy - 0.01 * s, 1.06 * s), "Forearm_L", None),
        ("Cape_Back",  ( 0.0, hy + 0.11 * s, 1.41 * s), (0.0, hy + 0.11 * s, 1.53 * s),      "Chest",      None),
    ]
    if cape_chain:
        defs.extend([
            ("Cape_Mid", (0.0, hy + 0.188 * s, 1.09 * s), (0.0, hy + 0.188 * s, 1.21 * s), "Cape_Back", None),
            ("Cape_Hem", (0.0, hy + 0.244 * s, 0.72 * s), (0.0, hy + 0.244 * s, 0.84 * s), "Cape_Mid",  None),
        ])
    if tail_bones:
        defs.extend([
            ("Tail_1", (0.0, 0.12 * s, 0.84 * s), (0.0, 0.38 * s, 0.72 * s), "Pelvis", None),
            ("Tail_2", (0.0, 0.38 * s, 0.72 * s), (0.0, 0.66 * s, 0.82 * s), "Tail_1", None),
        ])
    if wing_bones:
        defs.extend([
            ("Wing_L", ( 0.14 * s, hy + 0.15 * s, 1.36 * s), ( 0.68 * s, hy + 0.32 * s, 1.68 * s), "Chest", None),
            ("Wing_R", (-0.14 * s, hy + 0.15 * s, 1.36 * s), (-0.68 * s, hy + 0.32 * s, 1.68 * s), "Chest", None),
        ])
    return defs


def build_human_base_meshes(arm_obj, scale=1.0, female=False, tintable_mode=True, colors=None, include_hair=True):
    """
    Sculpt true HDOS heroic stylized medieval humanoid body (~2,200-2,600 tris) across 7 Makeover sub-meshes:
      Body_Skin, Body_Torso, Body_Arms, Body_Hands, Body_Legs, Body_Boots, Body_Hair
    Features sculpted face/jawline/chin/nose bridge/brow ridge/ears/eyes, athletic tapered chest/shoulders/clavicle,
    tailored medieval tunic collar + leather belt & buckle + hem bevel, dedicated Body_Arms with tapered deltoids/biceps/
    forearms (enabling bare-arm Vests & contrasted Shirts/Jerkins!), articulated trousers, and cuffed heeled boots (minY=0.000).
    """
    s = scale
    sw = 0.184 if female else 0.214
    hip_w = 0.170 if female else 0.158
    waist_w = 0.124 if female else 0.148
    chest_w = 0.202 if female else 0.240

    col_map = dict(colors or BOB_DEFAULTS)
    if "Body_Arms" not in col_map:
        col_map["Body_Arms"] = col_map.get("Body_Torso", BOB_DEFAULTS["Body_Torso"])
    objs = {}

    def part_color(part_name):
        return "#F4F4F4" if tintable_mode else col_map[part_name]

    def part_mat(part_name):
        if tintable_mode:
            return make_hdos_material(f"Mat_{part_name}", pbr="matte", base_tint_hex=col_map[part_name])
        return make_hdos_material("HDOS_Matte_NPC", pbr="matte")

    # 1. Body_Skin (AAA Sculpted HDOS head: crisp jawline/chin, zygomatic cheekbones, sculpted nose bridge & nostrils,
    #    anatomical ears, contoured orbital brows, expressive curved eyes w/ sclera + iris glint, sculpted mouth & collarbone!)
    mb = OSRSMeshBuilder("Body_Skin")
    skin_c = part_color("Body_Skin")
    skin_rgb = hex_to_srgb(skin_c)
    skin_sh = shade_srgb(skin_rgb, 0.91)
    skin_deep = shade_srgb(skin_rgb, 0.82)
    skin_hi = shade_srgb(skin_rgb, 1.05)

    # Anatomical neck + trapezius/clavicle V-neck base (nested cleanly beneath ALL collars — ZERO collar poke-through!)
    mb.add_loft([
        {"c": (0, -0.004 * s, 1.382 * s), "rx": 0.088 * s, "ry": 0.072 * s, "n": 14, "w": {"Chest": 0.72, "Neck": 0.28}},
        {"c": (0,  0.000 * s, 1.430 * s), "rx": 0.056 * s, "ry": 0.056 * s, "n": 14, "w": {"Chest": 0.35, "Neck": 0.65}},
        {"c": (0, -0.004 * s, 1.488 * s), "rx": 0.047 * s, "ry": 0.050 * s, "n": 14, "w": {"Neck": 0.70, "Head": 0.30}},
        {"c": (0, -0.008 * s, 1.535 * s), "rx": 0.045 * s, "ry": 0.048 * s, "n": 14, "w": {"Head": 1.0}},
    ], color=skin_c, ring_colors=[skin_sh, skin_c, skin_c], cap_bottom=True, cap_top=False, smooth=True)

    # Sculpted 16-sided heroic head w/ crisp chin point, tapered jawline, defined cheekbones, brow arch & cranial dome
    head_w = {"Head": 1.0}
    mb.add_loft([
        {"c": (0, -0.040 * s, 1.507 * s), "rx": 0.030 * s, "ry": 0.042 * s, "n": 16, "rot": math.pi / 16, "w": head_w, "front_y": 1.22},  # Crisp sculpted chin
        {"c": (0, -0.024 * s, 1.540 * s), "rx": 0.061 * s, "ry": 0.078 * s, "n": 16, "rot": math.pi / 16, "w": head_w, "front_y": 1.14},  # Defined jawline angle
        {"c": (0, -0.012 * s, 1.586 * s), "rx": 0.083 * s, "ry": 0.095 * s, "n": 16, "rot": math.pi / 16, "w": head_w, "front_y": 1.09},  # Sculpted cheekbones
        {"c": (0, -0.009 * s, 1.628 * s), "rx": 0.087 * s, "ry": 0.097 * s, "n": 16, "rot": math.pi / 16, "w": head_w, "front_y": 1.01},  # Recessed orbital eye plane
        {"c": (0, -0.007 * s, 1.662 * s), "rx": 0.092 * s, "ry": 0.106 * s, "n": 16, "rot": math.pi / 16, "w": head_w, "front_y": 1.09},  # Prominent heroic brow ridge
        {"c": (0,  0.002 * s, 1.716 * s), "rx": 0.085 * s, "ry": 0.100 * s, "n": 16, "rot": math.pi / 16, "w": head_w},                   # Temple & forehead crown
        {"c": (0,  0.006 * s, 1.755 * s), "rx": 0.046 * s, "ry": 0.058 * s, "n": 16, "rot": math.pi / 16, "w": head_w},                   # Skull apex
    ], color=skin_c, ring_colors=[skin_sh, skin_c, skin_hi, skin_c, skin_hi, skin_c], cap_bottom=True, cap_top=True, smooth=True)

    # Sculpted nose bridge + defined tip + warm-shaded nostril wings
    mb.add_loft([
        {"c": (0, -0.098 * s, 1.590 * s), "rx": 0.013 * s, "ry": 0.014 * s, "n": 8, "w": head_w},
        {"c": (0, -0.115 * s, 1.599 * s), "rx": 0.012 * s, "ry": 0.014 * s, "n": 8, "w": head_w},
        {"c": (0, -0.111 * s, 1.616 * s), "rx": 0.010 * s, "ry": 0.012 * s, "n": 8, "w": head_w},
        {"c": (0, -0.101 * s, 1.640 * s), "rx": 0.008 * s, "ry": 0.009 * s, "n": 8, "w": head_w},
    ], color=skin_hi, ring_colors=[skin_sh, skin_hi, skin_hi], cap_bottom=True, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.012 * s, -0.104 * s, 1.593 * s), (0.007 * s, 0.008 * s, 0.006 * s), skin_sh, head_w, subdiv=1, smooth=True)

    # Sculpted chin highlight + anatomical outer ears (helix rim + recessed inner concha shadow!)
    mb.add_lobe((0.0, -0.075 * s, 1.520 * s), (0.022 * s, 0.020 * s, 0.016 * s), skin_hi, head_w, subdiv=1, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe(
            (sx * 0.091 * s, 0.004 * s, 1.616 * s), (0.015 * s, 0.023 * s, 0.032 * s),
            skin_c, head_w, subdiv=2, smooth=True, rot_euler=(0.0, sx * math.radians(10), sx * math.radians(-14)),
        )
        mb.add_lobe(
            (sx * 0.095 * s, 0.002 * s, 1.616 * s), (0.007 * s, 0.012 * s, 0.018 * s),
            skin_deep, head_w, subdiv=1, smooth=True, rot_euler=(0.0, sx * math.radians(10), sx * math.radians(-14)),
        )
        # Sculpted supraorbital brow arch
        mb.add_wedge(
            (sx * 0.035 * s, -0.102 * s, 1.653 * s), (0.038 * s, 0.016 * s, 0.011 * s),
            taper_top=(0.82, 0.72), color=skin_sh, weights=head_w,
            rot_euler=(math.radians(8), 0.0, sx * math.radians(8)), smooth=True,
        )

    # Expressive curved HDOS eyes (sclera + dark iris + bright glint + contoured angled brow) & sculpted mouth
    eye_c = "#141210"
    brow_c = "#362B22"
    sclera_c = "#ECEAE4"
    for sx in (-1.0, 1.0):
        ex = sx * 0.034 * s
        ey = -0.100 * s
        ez = 1.630 * s
        ew = 0.014 * s
        eh = 0.009 * s
        # Slight curve wrap around face cylinder
        dy_out = 0.003 * s
        # Subtle white sclera strip
        mb.add_quad_patch(
            (ex - sx * ew * 0.96, ey,          ez - eh * 0.82),
            (ex + sx * ew * 0.96, ey + dy_out, ez - eh * 0.82),
            (ex + sx * ew * 0.96, ey + dy_out, ez + eh * 0.82),
            (ex - sx * ew * 0.96, ey,          ez + eh * 0.82),
            color=sclera_c, weights=head_w, ao_strength=0.04,
        ) if sx > 0 else mb.add_quad_patch(
            (ex + sx * ew * 0.96, ey + dy_out, ez - eh * 0.82),
            (ex - sx * ew * 0.96, ey,          ez - eh * 0.82),
            (ex - sx * ew * 0.96, ey,          ez + eh * 0.82),
            (ex + sx * ew * 0.96, ey + dy_out, ez + eh * 0.82),
            color=sclera_c, weights=head_w, ao_strength=0.04,
        )
        # Crisp dark iris
        mb.add_quad_patch(
            (ex - ew * 0.78, ey - 0.0014 * s, ez - eh * 0.90),
            (ex + ew * 0.78, ey - 0.0014 * s, ez - eh * 0.90),
            (ex + ew * 0.78, ey - 0.0014 * s, ez + eh * 0.90),
            (ex - ew * 0.78, ey - 0.0014 * s, ez + eh * 0.90),
            color=eye_c, weights=head_w, ao_strength=0.04,
        )
        # Specular light-catch glint
        mb.add_quad_patch(
            (ex + ew * 0.08, ey - 0.0024 * s, ez + eh * 0.06),
            (ex + ew * 0.52, ey - 0.0024 * s, ez + eh * 0.06),
            (ex + ew * 0.52, ey - 0.0024 * s, ez + eh * 0.56),
            (ex + ew * 0.08, ey - 0.0024 * s, ez + eh * 0.56),
            color="#FFFFFF", weights=head_w, ao_strength=0.0,
        )
        # Expressive contoured eyebrow arching slightly over orbital ridge
        mb.add_wedge(
            (ex, ey - 0.002 * s, ez + eh * 1.95), (ew * 2.55, 0.007 * s, 0.0075 * s),
            taper_top=(0.88, 0.80), color=brow_c, weights=head_w,
            rot_euler=(0.0, sx * math.radians(-5), sx * math.radians(10)), smooth=False, ao_strength=0.08,
        )
    # Sculpted mouth line + subtle lower lip highlight
    mb.add_quad_patch(
        (-0.021 * s, -0.097 * s, 1.560 * s), (0.021 * s, -0.097 * s, 1.560 * s),
        (0.018 * s, -0.097 * s, 1.567 * s), (-0.018 * s, -0.097 * s, 1.567 * s),
        color="#6E5046" if not tintable_mode else "#7C6862", weights=head_w, ao_strength=0.08,
    )
    mb.add_lobe((0.0, -0.094 * s, 1.553 * s), (0.016 * s, 0.007 * s, 0.005 * s), skin_hi, head_w, subdiv=1, smooth=True)
    objs["Body_Skin"] = mb.finalize(part_mat("Body_Skin"), arm_obj)

    # 2. Body_Torso (Athletic heroic 16-sided tapered chest/clavicle, tailored tunic V-collar, sculpted double leather belt + framed buckle & stitched hem!)
    mb = OSRSMeshBuilder("Body_Torso")
    tc = part_color("Body_Torso")
    tc_rgb = hex_to_srgb(tc)
    belt_c = shade_srgb(tc_rgb, 0.44)
    belt_edge = shade_srgb(tc_rgb, 0.34)
    collar_c = shade_srgb(tc_rgb, 0.84)
    hem_c = shade_srgb(tc_rgb, 0.86)
    buckle_c = shade_srgb(tc_rgb, 1.12) if tintable_mode else hex_to_srgb("#D8AF44")

    mb.add_loft([
        {"c": (0,  0.000,      0.845 * s), "rx": (hip_w + 0.024) * s,  "ry": 0.120 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}, "back_y": 0.98},  # Flared Pelvis-anchored hem (+3.4cm over Body_Legs, tucked cleanly inside legs_skirt!)
        {"c": (0,  0.000,      0.915 * s), "rx": (hip_w + 0.016) * s,  "ry": 0.114 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.72, "Spine": 0.28}},
        {"c": (0,  0.000,      0.990 * s), "rx": (waist_w + 0.004) * s, "ry": 0.100 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.25, "Spine": 0.75}},  # Tapered waist (+2.2cm over inset Body_Legs!)
        {"c": (0,  0.000,      1.055 * s), "rx": (waist_w + 0.014) * s, "ry": 0.102 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 0.80, "Chest": 0.20}},
        {"c": (0, -0.006 * s,  1.225 * s), "rx": (chest_w * 0.90) * s, "ry": 0.118 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 0.22, "Chest": 0.78}, "keel_front": 0.015 * s},  # Ribcage/pectorals
        {"c": (0, -0.005 * s,  1.355 * s), "rx": chest_w * s,          "ry": 0.126 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 1.0}, "keel_front": 0.018 * s, "back_y": 1.05},  # Athletic broad chest
        {"c": (0, -0.001 * s,  1.404 * s), "rx": (chest_w * 0.92) * s, "ry": 0.118 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 0.95, "Neck": 0.05}, "back_y": 1.06},  # Sealed upper-back shoulder yoke (zero bare-skin sliver!)
        {"c": (0,  0.002 * s,  1.438 * s), "rx": (chest_w * 0.72) * s, "ry": 0.096 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 0.88, "Neck": 0.12}, "back_y": 1.05},  # Clavicle slope
    ], color=tc, ring_colors=[hem_c, tc, belt_c, tc, tc, tc, collar_c], cap_bottom=True, cap_top=True, smooth=True)

    # Tailored raised medieval tunic collar & subtle front V-neck lacing placket
    mb.add_loft([
        {"c": (0,  0.002 * s, 1.418 * s), "rx": 0.098 * s, "ry": 0.082 * s, "n": 14, "w": {"Chest": 0.80, "Neck": 0.20}},
        {"c": (0,  0.004 * s, 1.456 * s), "rx": 0.082 * s, "ry": 0.072 * s, "n": 14, "w": {"Chest": 0.45, "Neck": 0.55}},
    ], color=collar_c, cap_bottom=False, cap_top=True, smooth=True)
    mb.add_limb([
        ((0.0, -0.100 * s, 1.418 * s), 0.014 * s, 0.008 * s, {"Chest": 0.85, "Neck": 0.15}),
        ((0.0, -0.138 * s, 1.330 * s), 0.013 * s, 0.008 * s, {"Chest": 1.0}),
    ], color=collar_c, n_sides=6, smooth=False)
    # Sculpted leather waist belt band w/ beveled metallic frame buckle & side keeper loops
    mb.add_loft([
        {"c": (0, -0.001 * s, 0.960 * s), "rx": (waist_w + 0.012) * s, "ry": 0.105 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.40, "Spine": 0.60}},
        {"c": (0, -0.001 * s, 0.994 * s), "rx": (waist_w + 0.014) * s, "ry": 0.107 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.30, "Spine": 0.70}},
        {"c": (0, -0.001 * s, 1.030 * s), "rx": (waist_w + 0.011) * s, "ry": 0.104 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.20, "Spine": 0.80}},
    ], color=belt_c, ring_colors=[belt_edge, belt_c], cap_bottom=True, cap_top=True, smooth=False)
    mb.add_wedge(
        (0.0, -0.111 * s, 0.995 * s), (0.060 * s, 0.022 * s, 0.056 * s),
        taper_top=(0.92, 0.86), color=buckle_c, weights={"Pelvis": 0.30, "Spine": 0.70}, smooth=False,
    )
    mb.add_wedge(
        (0.0, -0.120 * s, 0.995 * s), (0.032 * s, 0.012 * s, 0.030 * s),
        taper_top=(0.94, 0.90), color=belt_edge, weights={"Pelvis": 0.30, "Spine": 0.70}, smooth=False,
    )
    for sx in (-1.0, 1.0):
        mb.add_wedge(
            (sx * 0.072 * s, -0.102 * s, 0.995 * s), (0.016 * s, 0.024 * s, 0.062 * s),
            taper_top=(0.95, 0.95), color=belt_edge, weights={"Pelvis": 0.30, "Spine": 0.70},
            rot_euler=(0, 0, sx * math.radians(-18)), smooth=False,
        )
    objs["Body_Torso"] = mb.finalize(part_mat("Body_Torso"), arm_obj)

    # 3. Body_Arms (Dedicated Makeover submesh! Sculpted 14-sided muscular deltoids, biceps, elbow contour, forearms & seamless bare-skin wrist!)
    mb = OSRSMeshBuilder("Body_Arms")
    ac = part_color("Body_Arms")
    ac_rgb = hex_to_srgb(ac)
    ac_hi = shade_srgb(ac_rgb, 1.03)
    ac_cuff = shade_srgb(ac_rgb, 0.98)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        arm_r = 0.88 if female else 1.04
        sh_b, ua_b, fa_b, ha_b = f"Shoulder_{side}", f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        # Single continuous anatomical shoulder-to-wrist muscular taper (ZERO stepped shoulder-pad ridge & seamless wrist transition!)
        mb.add_limb([
            ((sx * (sw - 0.044) * s,  0.000,      1.392 * s), 0.058 * arm_r * s, 0.058 * arm_r * s, {"Chest": 0.65, sh_b: 0.35}),
            ((sx * (sw - 0.006) * s,  0.002 * s,  1.358 * s), 0.063 * arm_r * s, 0.061 * arm_r * s, {"Chest": 0.28, sh_b: 0.32, ua_b: 0.40}),  # Smooth sculpted deltoid crown
            ((sx * (sw + 0.010) * s,  0.006 * s,  1.298 * s), 0.059 * arm_r * s, 0.057 * arm_r * s, {sh_b: 0.12, ua_b: 0.88}),  # Deltoid-bicep taper
            ((sx * (sw + 0.018) * s,  0.009 * s,  1.215 * s), 0.057 * arm_r * s, 0.056 * arm_r * s, {ua_b: 1.0}),               # Muscular bicep/tricep swell
            ((sx * (sw + 0.025) * s,  0.015 * s,  1.120 * s), 0.047 * arm_r * s, 0.048 * arm_r * s, {ua_b: 0.50, fa_b: 0.50}),  # Defined elbow joint
            ((sx * (sw + 0.029) * s,  0.005 * s,  1.042 * s), 0.052 * arm_r * s, 0.050 * arm_r * s, {fa_b: 1.0}),               # Athletic upper forearm
            ((sx * (sw + 0.033) * s, -0.010 * s,  0.942 * s), 0.041 * arm_r * s, 0.039 * arm_r * s, {fa_b: 0.90, ha_b: 0.10}),  # Sleek lower forearm
            ((sx * (sw + 0.035) * s, -0.020 * s,  0.872 * s), 0.035 * arm_r * s, 0.035 * arm_r * s, {fa_b: 0.55, ha_b: 0.45}),  # Soft blended bare wrist
        ], color=ac, ring_colors=[ac, ac_hi, ac_hi, ac, ac_hi, ac, ac_cuff], n_sides=14, cap_start=True, cap_end=True, smooth=True)
    objs["Body_Arms"] = mb.finalize(part_mat("Body_Arms"), arm_obj)

    # 4. Body_Hands (Sculpted AAA HDOS hands w/ seamless wrist blend, metacarpal contour, 4 distinct knuckle lobes, curled finger pack & opposable thumb!)
    mb = OSRSMeshBuilder("Body_Hands")
    hc = part_color("Body_Hands")
    hc_rgb = hex_to_srgb(hc)
    hc_sh = shade_srgb(hc_rgb, 0.92)
    hc_hi = shade_srgb(hc_rgb, 1.04)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        hw = {f"Hand_{side}": 1.0}
        fa_b = f"Forearm_{side}"
        hx = sx * (sw + 0.035) * s
        # Sculpted metacarpal palm & natural slightly curled 4-finger contour (wrist matches Body_Arms smoothly!)
        mb.add_loft([
            {"c": (hx,               -0.020 * s, 0.878 * s), "rx": 0.035 * s, "ry": 0.035 * s, "n": 12, "w": {fa_b: 0.45, f"Hand_{side}": 0.55}},
            {"c": (hx + sx * 0.002 * s, -0.030 * s, 0.836 * s), "rx": 0.035 * s, "ry": 0.046 * s, "n": 12, "w": hw},  # Metacarpal knuckle ridge
            {"c": (hx + sx * 0.001 * s, -0.038 * s, 0.798 * s), "rx": 0.028 * s, "ry": 0.041 * s, "n": 12, "w": hw},  # Mid-phalanges
            {"c": (hx - sx * 0.004 * s, -0.042 * s, 0.766 * s), "rx": 0.019 * s, "ry": 0.028 * s, "n": 12, "w": hw},  # Tapered fingertips
        ], color=hc, ring_colors=[hc, hc_hi, hc_sh], cap_bottom=True, cap_top=True, smooth=True)
        # 4 subtle sculpted dorsal knuckles along outer hand back
        for ky in (-0.056, -0.039, -0.022, -0.006):
            mb.add_lobe(
                (hx + sx * 0.026 * s, ky * s, 0.830 * s),
                (0.010 * s, 0.009 * s, 0.010 * s), hc_hi, hw, subdiv=1, smooth=True,
            )
        # Articulated opposable thumb w/ thenar pad muscle
        mb.add_limb([
            ((hx - sx * 0.018 * s, -0.042 * s, 0.852 * s), 0.018 * s, 0.018 * s, hw),
            ((hx - sx * 0.033 * s, -0.062 * s, 0.822 * s), 0.014 * s, 0.015 * s, hw),
            ((hx - sx * 0.030 * s, -0.070 * s, 0.792 * s), 0.009 * s, 0.010 * s, hw),
        ], color=hc_sh, n_sides=8, smooth=True)
    objs["Body_Hands"] = mb.finalize(part_mat("Body_Hands"), arm_obj)

    # 5. Body_Legs (Sculpted 14-sided athletic trousers/calves w/ -2.0cm inset upper pelvis -> ZERO tunic-hem poke-through!)
    mb = OSRSMeshBuilder("Body_Legs")
    lc = part_color("Body_Legs")
    lc_rgb = hex_to_srgb(lc)
    lc_sh = shade_srgb(lc_rgb, 0.90)
    lc_hi = shade_srgb(lc_rgb, 1.04)
    mb.add_loft([
        {"c": (0, 0.0, 0.780 * s), "rx": (hip_w - 0.004) * s, "ry": 0.100 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.840 * s), "rx": (hip_w - 0.010) * s, "ry": 0.095 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.895 * s), "rx": (hip_w - 0.018) * s, "ry": 0.088 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.960 * s), "rx": (hip_w - 0.032) * s, "ry": 0.080 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.70, "Spine": 0.30}},
    ], color=lc, cap_bottom=True, cap_top=True, smooth=True)

    for side, sx in (("L", 1.0), ("R", -1.0)):
        th_b, sh_b = f"Thigh_{side}", f"Shin_{side}"
        mb.add_limb([
            ((sx * 0.096 * s,  0.000,     0.835 * s), 0.072 * s, 0.074 * s, {"Pelvis": 0.65, th_b: 0.35}),  # Inset hip socket cleanly inside Body_Torso hem!
            ((sx * 0.100 * s, -0.004 * s, 0.750 * s), 0.082 * s, 0.084 * s, {"Pelvis": 0.15, th_b: 0.85}),
            ((sx * 0.102 * s, -0.009 * s, 0.660 * s), 0.080 * s, 0.083 * s, {th_b: 1.0}),                  # Athletic quad fullness
            ((sx * 0.100 * s, -0.015 * s, 0.508 * s), 0.065 * s, 0.068 * s, {th_b: 0.75, sh_b: 0.25}),     # Above-knee taper
            ((sx * 0.100 * s, -0.014 * s, 0.458 * s), 0.062 * s, 0.066 * s, {th_b: 0.50, sh_b: 0.50}),     # Articulated patella knee
            ((sx * 0.100 * s,  0.008 * s, 0.345 * s), 0.066 * s, 0.069 * s, {sh_b: 1.0}),                  # Sculpted gastrocnemius calf muscle!
            ((sx * 0.100 * s,  0.008 * s, 0.265 * s), 0.055 * s, 0.057 * s, {sh_b: 1.0}),                  # Lower calf taper
            ((sx * 0.100 * s,  0.008 * s, 0.200 * s), 0.046 * s, 0.048 * s, {sh_b: 1.0}),                  # Sleek ankle tuck into boot
        ], color=lc, ring_colors=[lc, lc_hi, lc, lc_sh, lc_hi, lc, lc_sh], n_sides=14, cap_start=True, cap_end=True, smooth=True)
    objs["Body_Legs"] = mb.finalize(part_mat("Body_Legs"), arm_obj)

    # 6. Body_Boots (AAA Cuffed medieval leather boots: stitched welt sole, block heel, vamp instep, folded top cuff + ankle strap buckle, exact minY=0.000!)
    mb = OSRSMeshBuilder("Body_Boots")
    bc = part_color("Body_Boots")
    bc_rgb = hex_to_srgb(bc)
    cuff_c = shade_srgb(bc_rgb, 1.15)
    sole_c = shade_srgb(bc_rgb, 0.56)
    strap_c = shade_srgb(bc_rgb, 0.74)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh_b, ft_b = f"Shin_{side}", f"Foot_{side}"
        bx = sx * 0.100 * s
        # Sculpted ankle shaft + folded turned-down medieval leather cuff
        mb.add_loft([
            {"c": (bx, 0.008 * s, 0.082 * s), "rx": 0.050 * s, "ry": 0.056 * s, "n": 14, "w": {sh_b: 0.30, ft_b: 0.70}},
            {"c": (bx, 0.008 * s, 0.180 * s), "rx": 0.052 * s, "ry": 0.054 * s, "n": 14, "w": {sh_b: 0.90, ft_b: 0.10}},
            {"c": (bx, 0.006 * s, 0.206 * s), "rx": 0.063 * s, "ry": 0.065 * s, "n": 14, "w": {sh_b: 1.0}},
            {"c": (bx, 0.006 * s, 0.246 * s), "rx": 0.061 * s, "ry": 0.063 * s, "n": 14, "w": {sh_b: 1.0}},
        ], color=bc, ring_colors=[bc, cuff_c, cuff_c], cap_bottom=False, cap_top=True, smooth=True)
        # Subtle ankle leather strap & outer buckle
        mb.add_loft([
            {"c": (bx, 0.007 * s, 0.145 * s), "rx": 0.055 * s, "ry": 0.058 * s, "n": 12, "w": {sh_b: 0.85, ft_b: 0.15}},
            {"c": (bx, 0.007 * s, 0.168 * s), "rx": 0.055 * s, "ry": 0.058 * s, "n": 12, "w": {sh_b: 0.85, ft_b: 0.15}},
        ], color=strap_c, cap_bottom=False, cap_top=False, smooth=False)
        mb.add_wedge((bx + sx * 0.058 * s, 0.004 * s, 0.156 * s), (0.012 * s, 0.024 * s, 0.026 * s), taper_top=(0.9, 0.9), color=cuff_c, weights={sh_b: 0.85, ft_b: 0.15}, smooth=False)
        fw = {ft_b: 1.0}
        # Distinct grounded welt sole + block heel (z = 0.000..0.024) transitioning into sculpted leather vamp & toe cap!
        mb.add_loft([
            ([(bx - 0.050 * s,  0.064 * s, 0.000),     (bx + 0.050 * s,  0.064 * s, 0.000),
              (bx + 0.054 * s, -0.055 * s, 0.000),     (bx + 0.038 * s, -0.168 * s, 0.003 * s),
              (bx - 0.038 * s, -0.168 * s, 0.003 * s), (bx - 0.054 * s, -0.055 * s, 0.000)], fw),
            ([(bx - 0.052 * s,  0.066 * s, 0.024 * s), (bx + 0.052 * s,  0.066 * s, 0.024 * s),
              (bx + 0.055 * s, -0.055 * s, 0.020 * s), (bx + 0.039 * s, -0.170 * s, 0.020 * s),
              (bx - 0.039 * s, -0.170 * s, 0.020 * s), (bx - 0.055 * s, -0.055 * s, 0.020 * s)], fw),
            ([(bx - 0.045 * s,  0.055 * s, 0.088 * s), (bx + 0.045 * s,  0.055 * s, 0.088 * s),
              (bx + 0.047 * s, -0.045 * s, 0.075 * s), (bx + 0.028 * s, -0.156 * s, 0.046 * s),
              (bx - 0.028 * s, -0.156 * s, 0.046 * s), (bx - 0.047 * s, -0.045 * s, 0.075 * s)], fw),
        ], color=bc, ring_colors=[sole_c, bc], cap_bottom=True, cap_top=True, smooth=True)
    objs["Body_Boots"] = mb.finalize(part_mat("Body_Boots"), arm_obj)

    # 7. Body_Hair (Upgraded layered HDOS hair)
    if include_hair:
        mb = OSRSMeshBuilder("Body_Hair")
        add_hair_short_geom(mb, origin_z=1.51 * s, scale=s, color=part_color("Body_Hair"), weights={"Head": 1.0})
        objs["Body_Hair"] = mb.finalize(part_mat("Body_Hair"), arm_obj)

    return objs


def add_hair_short_geom(mb: OSRSMeshBuilder, origin_z: float, scale: float, color, weights=None):
    """Upgraded HDOS layered medieval short haircut w/ swept sculpted bangs, crown volume, sideburns & tapered nape!"""
    s = scale
    z0 = origin_z
    c_rgb = hex_to_srgb(color) if isinstance(color, str) else color
    c_sh = shade_srgb(c_rgb, 0.88)
    c_hi = shade_srgb(c_rgb, 1.06)
    mb.add_loft([
        {"c": (0,  0.028 * s, z0 + 0.095 * s), "rx": 0.092 * s, "ry": 0.092 * s, "n": 14, "rot": math.pi / 14, "w": weights, "front_y": 0.62, "back_y": 1.18},  # Tapered nape
        {"c": (0,  0.015 * s, z0 + 0.145 * s), "rx": 0.098 * s, "ry": 0.106 * s, "n": 14, "rot": math.pi / 14, "w": weights, "front_y": 0.88, "back_y": 1.14},
        {"c": (0,  0.006 * s, z0 + 0.188 * s), "rx": 0.102 * s, "ry": 0.116 * s, "n": 14, "rot": math.pi / 14, "w": weights, "front_y": 1.04, "back_y": 1.08},  # Fuller crown volume
        {"c": (0,  0.004 * s, z0 + 0.232 * s), "rx": 0.094 * s, "ry": 0.108 * s, "n": 14, "rot": math.pi / 14, "w": weights},
        {"c": (0,  0.006 * s, z0 + 0.266 * s), "rx": 0.056 * s, "ry": 0.068 * s, "n": 14, "rot": math.pi / 14, "w": weights},
    ], color=c_rgb, ring_colors=[c_sh, c_rgb, c_hi, c_hi], cap_bottom=True, cap_top=True, smooth=True)
    # Layered tousled bangs sweeping naturally across forehead
    mb.add_wedge(
        (-0.022 * s, -0.096 * s, z0 + 0.184 * s), (0.092 * s, 0.036 * s, 0.038 * s),
        taper_top=(0.82, 0.72), color=c_hi, weights=weights, rot_euler=(math.radians(-18), math.radians(-8), 0), smooth=True,
    )
    mb.add_wedge(
        (0.044 * s, -0.090 * s, z0 + 0.180 * s), (0.064 * s, 0.032 * s, 0.034 * s),
        taper_top=(0.78, 0.70), color=c_rgb, weights=weights, rot_euler=(math.radians(-14), math.radians(14), 0), smooth=True,
    )
    # Soft tapered temple hair locks (replaces rectangular sideburn flaps!)
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.088 * s, -0.008 * s, z0 + 0.152 * s), 0.012 * s, 0.018 * s, weights),
            ((sx * 0.085 * s, -0.016 * s, z0 + 0.122 * s), 0.010 * s, 0.015 * s, weights),
            ((sx * 0.080 * s, -0.018 * s, z0 + 0.096 * s), 0.005 * s, 0.008 * s, weights),
        ], color=c_sh, n_sides=8, smooth=True)


def author_all_29_human_animations(arm_obj, scale=1.0, heavy_factor=1.0):
    """
    Author ALL 29 authentic tick-synced HDOS/OSRS humanoid AnimationClips @ 30 FPS (18f = 600ms tick).
    Polished grounded foot swing, natural ~14 deg sprint lean, and realistic non-rigid cape billow!
    """
    s = scale
    h = heavy_factor
    clips_meta = []

    def add_clip(name, frames, loop, kfs, linear_bones=None):
        author_action(arm_obj, name, frames, kfs, loop=loop, linear_bones=linear_bones)
        clips_meta.append({"name": name, "frames": frames, "durationSec": round(frames / FPS, 3), "loop": loop})

    # 1. idle (72f / 4t / Loop) — Natural relaxed arms + lively breathing, shoulder rise, head glance & gentle multi-bone wind cloth wave!
    idle_base = {
        "Pelvis": up_rot(1, -2, -3),
        "Spine": up_rot(2, 1, 2),
        "Chest": up_rot(2, 0, 2),
        "Head": up_rot(-1, 0, 4),
        "Shoulder_L": up_rot(0, 0, 0),
        "Shoulder_R": up_rot(0, 0, 0),
        "UpperArm_R": limb_R(2, 4, 0),
        "Forearm_R": limb_R(10, -2, 0),
        "UpperArm_L": limb_L(2, 4, 0),
        "Forearm_L": limb_L(10, -2, 0),
        "Thigh_L": limb_L(4, 2, 0),
        "Shin_L": limb_L(-7, 0, 0),
        "Thigh_R": limb_R(2, 2, 0),
        "Shin_R": limb_R(-4, 0, 0),
        "Cape_Back": cape_rot(2, -2),
        "Cape_Mid":  cape_rot(3, -3),
        "Cape_Hem":  cape_rot(2, -4),
    }
    idle_inhale = {
        "Pelvis": up_rot(-1, 2, 3),
        "Spine": up_rot(-4, -2, -3),
        "Chest": up_rot(-5, 0, -2),
        "Head": up_rot(-4, 2, -11),
        "Shoulder_L": up_rot(0, 5, 0),
        "Shoulder_R": up_rot(0, -5, 0),
        "UpperArm_R": limb_R(5, 6, 0),
        "Forearm_R": limb_R(15, -2, 0),
        "UpperArm_L": limb_L(5, 6, 0),
        "Forearm_L": limb_L(15, -2, 0),
        "Thigh_L": limb_L(2, 2, 0),
        "Shin_L": limb_L(-4, 0, 0),
        "Thigh_R": limb_R(5, 2, 0),
        "Shin_R": limb_R(-8, 0, 0),
        "Cape_Back": cape_rot(6, 3),
        "Cape_Mid":  cape_rot(5, 2),
        "Cape_Hem":  cape_rot(6, 4),
    }
    idle_glance = dict(idle_base)
    idle_glance.update({
        "Pelvis": up_rot(0, 1, 2),
        "Spine": up_rot(-1, 0, 4),
        "Head": up_rot(2, -2, 12),
        "UpperArm_R": limb_R(3, 5, 0),
        "Forearm_R": limb_R(12, -2, 0),
        "UpperArm_L": limb_L(3, 5, 0),
        "Forearm_L": limb_L(12, -2, 0),
        "Cape_Back": cape_rot(5, -3),
        "Cape_Mid":  cape_rot(4, -1),
        "Cape_Hem":  cape_rot(7, -5),
    })
    add_clip("idle", 72, True, [
        (0,  idle_base,   {"Pelvis": (-0.010 * s, 0, -0.012 * s)}),
        (18, idle_glance, {"Pelvis": ( 0.005 * s, 0,  0.006 * s)}),
        (36, idle_inhale, {"Pelvis": ( 0.012 * s, 0,  0.022 * s)}),
        (54, idle_glance, {"Pelvis": (-0.004 * s, 0,  0.005 * s)}),
        (72, idle_base,   {"Pelvis": (-0.010 * s, 0, -0.012 * s)}),
    ])

    # 2. walk (36f / 2t / Loop) — Authentic upright relaxed classic OSRS walk w/ heel-toe roll & alternating cloth ripple!
    w_cL = {
        "Pelvis": up_rot(0, 1.5, 5),
        "Spine": up_rot(0, -1, -4),
        "Chest": up_rot(0, 0, -3),
        "Head": up_rot(0, 0, 2),
        "Thigh_L": limb_L(24, 2, 0), "Shin_L": limb_L(-4, 0, 0), "Foot_L": limb_L(12, 0, 0),
        "Thigh_R": limb_R(-20, 2, 0), "Shin_R": limb_R(-12, 0, 0), "Foot_R": limb_R(-14, 0, 0),
        "UpperArm_R": limb_R(18, 5, 0), "Forearm_R": limb_R(16, -2, 0),
        "UpperArm_L": limb_L(-16, 5, 0), "Forearm_L": limb_L(10, -2, 0),
        "Cape_Back": cape_rot(5, -3),
        "Cape_Mid":  cape_rot(7, 2),
        "Cape_Hem":  cape_rot(9, 4),
    }
    w_pL = {
        "Pelvis": up_rot(0, 0, 0), "Spine": up_rot(0, 0, 0), "Chest": up_rot(0, 0, 0), "Head": up_rot(0, 0, 0),
        "Thigh_L": limb_L(2, 2, 0), "Shin_L": limb_L(-3, 0, 0), "Foot_L": limb_L(0, 0, 0),
        "Thigh_R": limb_R(6, 2, 0), "Shin_R": limb_R(-26, 0, 0), "Foot_R": limb_R(-6, 0, 0),
        "UpperArm_R": limb_R(1, 5, 0), "Forearm_R": limb_R(12, -2, 0),
        "UpperArm_L": limb_L(1, 5, 0), "Forearm_L": limb_L(12, -2, 0),
        "Cape_Back": cape_rot(4, -1),
        "Cape_Mid":  cape_rot(6, -3),
        "Cape_Hem":  cape_rot(5, -2),
    }
    w_cR = {
        "Pelvis": up_rot(0, -1.5, -5),
        "Spine": up_rot(0, 1, 4),
        "Chest": up_rot(0, 0, 3),
        "Head": up_rot(0, 0, -2),
        "Thigh_R": limb_R(24, 2, 0), "Shin_R": limb_R(-4, 0, 0), "Foot_R": limb_R(12, 0, 0),
        "Thigh_L": limb_L(-20, 2, 0), "Shin_L": limb_L(-12, 0, 0), "Foot_L": limb_L(-14, 0, 0),
        "UpperArm_L": limb_L(18, 5, 0), "Forearm_L": limb_L(16, -2, 0),
        "UpperArm_R": limb_R(-16, 5, 0), "Forearm_R": limb_R(10, -2, 0),
        "Cape_Back": cape_rot(5, 3),
        "Cape_Mid":  cape_rot(7, -2),
        "Cape_Hem":  cape_rot(9, -4),
    }
    w_pR = {
        "Pelvis": up_rot(0, 0, 0), "Spine": up_rot(0, 0, 0), "Chest": up_rot(0, 0, 0), "Head": up_rot(0, 0, 0),
        "Thigh_R": limb_R(2, 2, 0), "Shin_R": limb_R(-3, 0, 0), "Foot_R": limb_R(0, 0, 0),
        "Thigh_L": limb_L(6, 2, 0), "Shin_L": limb_L(-26, 0, 0), "Foot_L": limb_L(-6, 0, 0),
        "UpperArm_R": limb_R(1, 5, 0), "Forearm_R": limb_R(12, -2, 0),
        "UpperArm_L": limb_L(1, 5, 0), "Forearm_L": limb_L(12, -2, 0),
        "Cape_Back": cape_rot(4, 1),
        "Cape_Mid":  cape_rot(6, 3),
        "Cape_Hem":  cape_rot(5, 2),
    }
    add_clip("walk", 36, True, [
        (0,  w_cL, {"Pelvis": ( 0.010 * s, 0, -0.012 * s)}),
        (9,  w_pL, {"Pelvis": ( 0.000,     0,  0.014 * s)}),
        (18, w_cR, {"Pelvis": (-0.010 * s, 0, -0.012 * s)}),
        (27, w_pR, {"Pelvis": ( 0.000,     0,  0.014 * s)}),
        (36, w_cL, {"Pelvis": ( 0.010 * s, 0, -0.012 * s)}),
    ])

    # 3. run (18f / 1t / Loop) — Energetic athletic +12-deg forward HDOS/OSRS sprint w/ dramatic billowing multi-bone cape wave!
    r_0 = {
        "Pelvis": up_rot(3, 0, 10),
        "Spine": up_rot(6, 0, -8),
        "Chest": up_rot(3, 0, -6),
        "Head": up_rot(-9, 0, 4),
        "Thigh_L": limb_L(44, 2, 0), "Shin_L": limb_L(-14, 0, 0), "Foot_L": limb_L(14, 0, 0),
        "Thigh_R": limb_R(-34, 2, 0), "Shin_R": limb_R(-36, 0, 0), "Foot_R": limb_R(-22, 0, 0),
        "UpperArm_R": limb_R(44, 7, 0), "Forearm_R": limb_R(84, -6, 0),
        "UpperArm_L": limb_L(-28, 7, 0), "Forearm_L": limb_L(68, -8, 0),
        "Shield_L": (32, 0, 0),
        "Cape_Back": cape_rot(10, -4),
        "Cape_Mid":  cape_rot(10, 3),
        "Cape_Hem":  cape_rot(14, 6),
    }
    r_4 = {
        "Pelvis": up_rot(3, 0, 0), "Spine": up_rot(6, 0, 0), "Chest": up_rot(3, 0, 0), "Head": up_rot(-9, 0, 0),
        "Thigh_L": limb_L(10, 2, 0), "Shin_L": limb_L(-20, 0, 0), "Foot_L": limb_L(-4, 0, 0),
        "Thigh_R": limb_R(22, 2, 0), "Shin_R": limb_R(-66, 0, 0), "Foot_R": limb_R(-12, 0, 0),
        "UpperArm_R": limb_R(8, 8, 0), "Forearm_R": limb_R(86, -6, 0),
        "UpperArm_L": limb_L(8, 8, 0), "Forearm_L": limb_L(70, -8, 0),
        "Shield_L": (56, 0, 0),
        "Cape_Back": cape_rot(12, -1),
        "Cape_Mid":  cape_rot(13, -4),
        "Cape_Hem":  cape_rot(7, -2),
    }
    r_9 = {
        "Pelvis": up_rot(3, 0, -10),
        "Spine": up_rot(6, 0, 8),
        "Chest": up_rot(3, 0, 6),
        "Head": up_rot(-9, 0, -4),
        "Thigh_R": limb_R(44, 2, 0), "Shin_R": limb_R(-14, 0, 0), "Foot_R": limb_R(14, 0, 0),
        "Thigh_L": limb_L(-34, 2, 0), "Shin_L": limb_L(-36, 0, 0), "Foot_L": limb_L(-22, 0, 0),
        "UpperArm_L": limb_L(36, 8, 0), "Forearm_L": limb_L(70, -8, 0),
        "Shield_L": (70, 0, 0),
        "UpperArm_R": limb_R(-34, 7, 0), "Forearm_R": limb_R(80, -6, 0),
        "Cape_Back": cape_rot(10, 4),
        "Cape_Mid":  cape_rot(10, -3),
        "Cape_Hem":  cape_rot(14, -6),
    }
    r_13 = {
        "Pelvis": up_rot(3, 0, 0), "Spine": up_rot(6, 0, 0), "Chest": up_rot(3, 0, 0), "Head": up_rot(-9, 0, 0),
        "Thigh_R": limb_R(10, 2, 0), "Shin_R": limb_R(-20, 0, 0), "Foot_R": limb_R(-4, 0, 0),
        "Thigh_L": limb_L(22, 2, 0), "Shin_L": limb_L(-66, 0, 0), "Foot_L": limb_L(-12, 0, 0),
        "UpperArm_R": limb_R(8, 8, 0), "Forearm_R": limb_R(86, -6, 0),
        "UpperArm_L": limb_L(8, 8, 0), "Forearm_L": limb_L(70, -8, 0),
        "Shield_L": (56, 0, 0),
        "Cape_Back": cape_rot(12, 1),
        "Cape_Mid":  cape_rot(13, 4),
        "Cape_Hem":  cape_rot(7, 2),
    }
    add_clip("run", 18, True, [
        (0,  r_0,  {"Pelvis": (0, 0, -0.036 * s)}),
        (4,  r_4,  {"Pelvis": (0, 0,  0.044 * s)}),
        (9,  r_9,  {"Pelvis": (0, 0, -0.036 * s)}),
        (13, r_13, {"Pelvis": (0, 0,  0.044 * s)}),
        (18, r_0,  {"Pelvis": (0, 0, -0.036 * s)}),
    ])

    # 4. attack_slash (27f / 1.5t) — Upright heroic diagonal cleave w/ sturdy low Shield_L guard at left ribs!
    sl_wind = {
        "Pelvis": up_rot(2, 0, -12), "Spine": up_rot(-2, 0, -14), "Chest": up_rot(-1, 0, -8),
        "Head": up_rot(2, 0, 32),
        "UpperArm_R": limb_R(128 * h, 30, 0), "Forearm_R": limb_R(32, -8, 0),
        "UpperArm_L": limb_L(8, 8, 0), "Forearm_L": limb_L(34, -12, 0), "Shield_L": (24, 0, 0),
        "Thigh_L": limb_L(12, 4, 0), "Shin_L": limb_L(-14, 0, 0),
        "Thigh_R": limb_R(-8, 4, 0), "Shin_R": limb_R(-10, 0, 0),
        "Cape_Back": cape_rot(6, 5),
    }
    sl_hit = {
        "Pelvis": up_rot(4, 0, 10), "Spine": up_rot(5, 0, 12), "Chest": up_rot(3, 0, 6),
        "Head": up_rot(-5, 0, -26),
        "UpperArm_R": limb_R(36, -20, 0), "Forearm_R": limb_R(22, -14, 0), "Hand_R": limb_R(-26, 0, 0),
        "UpperArm_L": limb_L(4, 10, 0), "Forearm_L": limb_L(32, -10, 0), "Shield_L": (26, 0, 0),
        "Thigh_L": limb_L(24, 4, 0), "Shin_L": limb_L(-24, 0, 0),
        "Thigh_R": limb_R(-18, 4, 0), "Shin_R": limb_R(-14, 0, 0),
        "Cape_Back": cape_rot(9, -6),
    }
    add_clip("attack_slash", 27, False, [
        (0,  idle_base, {"Pelvis": (0, 0, 0)}),
        (6,  sl_wind,   {"Pelvis": (0, 0.04 * s, -0.02 * s)}),
        (11, sl_hit,    {"Pelvis": (0, -0.09 * s, -0.04 * s)}),
        (17, sl_hit,    {"Pelvis": (0, -0.07 * s, -0.03 * s)}),
        (27, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    # 5. attack_stab (24f / 1.33t)
    st_coil = {
        "Pelvis": up_rot(4, 0, -16), "Spine": up_rot(3, 0, -20), "Head": up_rot(-3, 0, 30),
        "UpperArm_R": limb_R(-36, 16, 0), "Forearm_R": limb_R(95, -8, 0), "Hand_R": limb_R(-42, 0, 0),
        "UpperArm_L": limb_L(14, 8, 0), "Forearm_L": limb_L(38, -14, 0), "Shield_L": (24, 0, 0),
        "Thigh_L": limb_L(14, 4, 0), "Shin_L": limb_L(-18, 0, 0),
        "Thigh_R": limb_R(-12, 4, 0), "Shin_R": limb_R(-16, 0, 0),
        "Cape_Back": cape_rot(8, 5),
    }
    st_lunge = {
        "Pelvis": up_rot(8, 0, 14), "Spine": up_rot(10, 0, 18), "Head": up_rot(-10, 0, -26),
        "UpperArm_R": limb_R(88, 4, 0), "Forearm_R": limb_R(6, 0, 0), "Hand_R": limb_R(-68, 0, 0),
        "UpperArm_L": limb_L(6, 10, 0), "Forearm_L": limb_L(36, -12, 0), "Shield_L": (24, 0, 0),
        "Thigh_L": limb_L(32, 5, 0), "Shin_L": limb_L(-34, 0, 0),
        "Thigh_R": limb_R(-26, 5, 0), "Shin_R": limb_R(-14, 0, 0),
        "Cape_Back": cape_rot(10, -5),
    }
    add_clip("attack_stab", 24, False, [
        (0,  idle_base, {"Pelvis": (0, 0, 0)}),
        (5,  st_coil,   {"Pelvis": (0, 0.06 * s, -0.03 * s)}),
        (9,  st_lunge,  {"Pelvis": (0, -0.14 * s, -0.06 * s)}),
        (13, st_lunge,  {"Pelvis": (0, -0.11 * s, -0.05 * s)}),
        (24, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    # 6. attack_crush (30f / 1.67t)
    cr_up = {
        "Pelvis": up_rot(-6, 0, -8), "Spine": up_rot(-12, 0, -10), "Chest": up_rot(-8, 0, 0),
        "Head": up_rot(10, 0, 12),
        "UpperArm_R": limb_R(148, 16, 0), "Forearm_R": limb_R(28, -12, 0),
        "UpperArm_L": limb_L(105, -8, 0), "Forearm_L": limb_L(48, -20, 0),
        "Thigh_L": limb_L(12, 5, 0), "Shin_L": limb_L(-14, 0, 0),
        "Thigh_R": limb_R(-10, 5, 0), "Shin_R": limb_R(-14, 0, 0),
        "Cape_Back": cape_rot(12, 0),
    }
    cr_slam = {
        "Pelvis": up_rot(14, 0, 10), "Spine": up_rot(24, 0, 12), "Chest": up_rot(12, 0, 0),
        "Head": up_rot(-16, 0, -14),
        "UpperArm_R": limb_R(28, 6, 0), "Forearm_R": limb_R(12, 0, 0), "Hand_R": limb_R(-30, 0, 0),
        "UpperArm_L": limb_L(-12, 20, 0), "Forearm_L": limb_L(38, -8, 0),
        "Thigh_L": limb_L(30, 7, 0), "Shin_L": limb_L(-38, 0, 0),
        "Thigh_R": limb_R(20, 7, 0), "Shin_R": limb_R(-34, 0, 0),
        "Cape_Back": cape_rot(14, 0),
    }
    add_clip("attack_crush", 30, False, [
        (0,  idle_base, {"Pelvis": (0, 0, 0)}),
        (9,  cr_up,     {"Pelvis": (0, 0.05 * s, 0.03 * s)}),
        (14, cr_slam,   {"Pelvis": (0, -0.10 * s, -0.10 * s)}),
        (19, cr_slam,   {"Pelvis": (0, -0.08 * s, -0.09 * s)}),
        (30, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    # 7. attack_bow (30f / 1.67t) — Authentic OSRS Archery Stance (Upright bow in Shield_L left hand, Right draws string smoothly to right cheek — ZERO sideways flare!)
    bow_aim = {
        "Pelvis": up_rot(2, 0, -34), "Spine": up_rot(2, 0, -16), "Chest": up_rot(0, 0, -6), "Head": up_rot(0, 0, 54),
        # Left arm extends straight at target (-Y); Shield_L (82,-6,24) cancels rest carry (6,+6,-24) -> 99.8% DEAD VERTICAL bow!
        "UpperArm_L": limb_L(84, 54, 0), "Forearm_L": limb_L(6, 0, 0), "Shield_L": (82, -6, 24),
        # Right hand reaches smoothly forward to nock arrow onto bowstring
        "UpperArm_R": limb_R(76, 36, 62), "Forearm_R": limb_R(28, -28, 0),
        "Thigh_L": limb_L(12, 6, 0), "Shin_L": limb_L(-12, 0, 0),
        "Thigh_R": limb_R(-10, 6, 0), "Shin_R": limb_R(-10, 0, 0),
        "Cape_Back": cape_rot(4, 4),
    }
    bow_draw = dict(bow_aim)
    bow_draw.update({
        # Natural compact archer cheek-anchor draw (Hand_R at right cheek [-0.13,-0.03,1.47], elbow back cleanly — ZERO awkward sideways flare!)
        "UpperArm_R": limb_R(54, 32, 65), "Forearm_R": limb_R(126, -14, 0),
    })
    bow_rel = dict(bow_aim)
    bow_rel.update({
        "UpperArm_L": limb_L(86, 54, 0), "Shield_L": (80, -6, 24),
        "UpperArm_R": limb_R(46, 36, 56), "Forearm_R": limb_R(106, -10, 0),
        "Chest": up_rot(-3, 0, -10),
    })
    add_clip("attack_bow", 30, False, [
        (0,  idle_base, {"Pelvis": (0, 0, 0)}),
        (5,  bow_aim,   {"Pelvis": (0, 0, -0.02 * s)}),
        (14, bow_draw,  {"Pelvis": (0, 0, -0.02 * s)}),
        (16, bow_rel,   {"Pelvis": (0, 0.02 * s, -0.02 * s)}),
        (21, bow_rel,   {"Pelvis": (0, 0.01 * s, -0.02 * s)}),
        (30, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    # 8. attack_magic (30f / 1.67t) — Iconic dead-upright OSRS Staff Raise & Forward Arcane Palm Cast!
    # Torso stays proud & upright (0..6 deg, ZERO sideways lean!), Staff rises 100% VERTICAL in front of right
    # shoulder on charge and pulses upright-forward on cast (ZERO horizontal cross-body swing!), left hand forward!
    mg_charge = {
        "Pelvis": up_rot(0, 0, -4), "Spine": up_rot(-2, 0, -4), "Chest": up_rot(0, 0, -2), "Head": up_rot(-3, 0, 10),
        "UpperArm_R": limb_R(76, 10, 0), "Forearm_R": limb_R(52, -4, 0), "Hand_R": limb_R(-60, 0, 0),
        "UpperArm_L": limb_L(42, 10, 0), "Forearm_L": limb_L(64, -22, 0), "Shield_L": (42, 0, 0),
        "Thigh_L": limb_L(10, 4, 0), "Shin_L": limb_L(-12, 0, 0),
        "Thigh_R": limb_R(-8, 4, 0), "Shin_R": limb_R(-10, 0, 0),
        "Cape_Back": cape_rot(5, 0),
    }
    mg_cast = {
        "Pelvis": up_rot(2, 0, 4), "Spine": up_rot(3, 0, 4), "Chest": up_rot(1, 0, 2), "Head": up_rot(-4, 0, -10),
        "UpperArm_R": limb_R(62, 6, 0), "Forearm_R": limb_R(28, -4, 0), "Hand_R": limb_R(-35, 0, 0),
        "UpperArm_L": limb_L(74, 8, 0), "Forearm_L": limb_L(24, -10, 0), "Shield_L": (68, 0, 0),
        "Thigh_L": limb_L(16, 4, 0), "Shin_L": limb_L(-18, 0, 0),
        "Thigh_R": limb_R(-12, 4, 0), "Shin_R": limb_R(-12, 0, 0),
        "Cape_Back": cape_rot(8, 0),
    }
    add_clip("attack_magic", 30, False, [
        (0,  idle_base, {"Pelvis": (0, 0, 0)}),
        (9,  mg_charge, {"Pelvis": (0, 0.02 * s, 0.03 * s)}),
        (14, mg_cast,   {"Pelvis": (0, -0.05 * s, -0.01 * s)}),
        (20, mg_cast,   {"Pelvis": (0, -0.04 * s, -0.01 * s)}),
        (30, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    # 9. block (15f / 0.83t)
    blk = {
        "Pelvis": up_rot(-4, 0, -16), "Spine": up_rot(-12, 4, -12), "Head": up_rot(6, -6, 22),
        "UpperArm_L": limb_L(74, -28, 0), "Forearm_L": limb_L(84, -26, 0),
        "UpperArm_R": limb_R(-12, 18, 0), "Forearm_R": limb_R(42, 0, 0),
        "Thigh_L": limb_L(18, 7, 0), "Shin_L": limb_L(-24, 0, 0),
        "Thigh_R": limb_R(-14, 7, 0), "Shin_R": limb_R(-22, 0, 0),
        "Cape_Back": cape_rot(10, 5),
    }
    add_clip("block", 15, False, [
        (0,  idle_base, {"Pelvis": (0, 0, 0)}),
        (4,  blk,       {"Pelvis": (0, 0.06 * s, -0.05 * s)}),
        (8,  blk,       {"Pelvis": (0, 0.08 * s, -0.06 * s)}),
        (15, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    # 10. death (54f / 1.80s / 3t / Hold — full flat collapse @ f32..f54 inside the 2.4s server death window!)
    d_stagger = {
        "Pelvis": up_rot(-12, 4, 0), "Spine": up_rot(-22, 6, 0), "Head": up_rot(-28, -10, 0),
        "UpperArm_R": limb_R(48, -26, 0), "Forearm_R": limb_R(88, -20, 0),
        "UpperArm_L": limb_L(42, 32, 0),  "Forearm_L": limb_L(45, 0, 0),
        "Thigh_L": limb_L(16, 8, 0), "Shin_L": limb_L(-24, 0, 0),
        "Thigh_R": limb_R(-12, 8, 0), "Shin_R": limb_R(-20, 0, 0),
        "Cape_Back": cape_rot(10, 0),
        "Cape_Mid":  cape_rot(8, 0),
        "Cape_Hem":  cape_rot(6, 0),
    }
    d_knees = {
        "Pelvis": up_rot(12, 0, 0), "Spine": up_rot(24, 0, 0), "Head": up_rot(28, 12, 0),
        "UpperArm_R": limb_R(32, 24, 0), "Forearm_R": limb_R(52, 0, 0),
        "UpperArm_L": limb_L(32, 24, 0), "Forearm_L": limb_L(52, 0, 0),
        "Thigh_L": limb_L(78, 10, 0), "Shin_L": limb_L(-112, 0, 0),
        "Thigh_R": limb_R(76, 10, 0), "Shin_R": limb_R(-112, 0, 0),
        "Cape_Back": cape_rot(-10, 0),
        "Cape_Mid":  cape_rot(-14, 0),
        "Cape_Hem":  cape_rot(-10, 0),
    }
    d_flat = {
        "Root": up_rot(86, 12, 0), "Spine": up_rot(6, 0, 0), "Head": up_rot(-14, 22, 18),
        "UpperArm_R": limb_R(28, 62, 0), "Forearm_R": limb_R(22, 0, 0),
        "UpperArm_L": limb_L(40, 56, 0), "Forearm_L": limb_L(28, 0, 0),
        "Thigh_L": limb_L(8, 14, 0),  "Shin_L": limb_L(-12, 0, 0),
        "Thigh_R": limb_R(6, 12, 0),  "Shin_R": limb_R(-10, 0, 0),
        "Cape_Back": cape_rot(-2, 0),
        "Cape_Mid":  cape_rot(-4, 0),
        "Cape_Hem":  cape_rot(-4, 0),
    }
    add_clip("death", 54, False, [
        (0,  idle_base, {"Pelvis": (0, 0, 0), "Root": (0, 0, 0)}),
        (8,  d_stagger, {"Pelvis": (0, 0.12 * s, -0.04 * s), "Root": (0, 0, 0)}),
        (18, d_knees,   {"Pelvis": (0, 0.08 * s, -0.44 * s), "Root": (0, 0, 0)}),
        (32, d_flat,    {"Pelvis": (0, 0, 0), "Root": (0, 0.35 * s, 0.14 * s)}),
        (54, d_flat,    {"Pelvis": (0, 0, 0), "Root": (0, 0.35 * s, 0.14 * s)}),
    ])

    # 11. woodcut (36f / 2t / Loop) — Locked 2-handed horizontal lumberjack chop (FK-solved <=4mm Hand_L grip contact on hickory shaft + flat 10deg trunk cleave!)
    wc_back = {
        "Pelvis": up_rot(2, 0, -24), "Spine": up_rot(6, -2, -32), "Chest": up_rot(4, 0, -16), "Head": up_rot(-2, 0, 62),
        "UpperArm_R": limb_R(42, 20, 0),  "Forearm_R": limb_R(68, -22, 0), "Hand_R": limb_R(-50, -50, -60),
        "UpperArm_L": limb_L(33, -28, 0), "Forearm_L": limb_L(40, -39, 0), "Hand_L": limb_L(-10, 0, 0),
        "Thigh_L": limb_L(18, 6, 0), "Shin_L": limb_L(-20, 0, 0),
        "Thigh_R": limb_R(-10, 6, 0), "Shin_R": limb_R(-14, 0, 0),
        "Cape_Back": cape_rot(8, 7),
    }
    wc_chop = {
        "Pelvis": up_rot(6, 0, 8), "Spine": up_rot(10, 2, 12), "Chest": up_rot(4, 0, 6), "Head": up_rot(-2, 0, -24),
        "UpperArm_R": limb_R(66, -12, 0), "Forearm_R": limb_R(24, -18, 0), "Hand_R": limb_R(-26, 0, -60),
        "UpperArm_L": limb_L(37, -22, 0), "Forearm_L": limb_L(56, -3, 0),  "Hand_L": limb_L(-14, 0, 0),
        "Thigh_L": limb_L(24, 6, 0), "Shin_L": limb_L(-26, 0, 0),
        "Thigh_R": limb_R(-14, 6, 0), "Shin_R": limb_R(-18, 0, 0),
        "Cape_Back": cape_rot(11, -7),
    }
    wc_bite = dict(wc_chop)
    wc_bite.update({
        "Pelvis": up_rot(6, 0, 4), "Spine": up_rot(8, 2, 8), "Chest": up_rot(4, 0, 4), "Head": up_rot(-2, 0, -16),
        "UpperArm_R": limb_R(62, -6, 0),  "Forearm_R": limb_R(30, -18, 0), "Hand_R": limb_R(-32, 0, -60),
        "UpperArm_L": limb_L(41, -24, 0), "Forearm_L": limb_L(44, -7, 0),
    })
    add_clip("woodcut", 36, True, [
        (0,  wc_back, {"Pelvis": (0,  0.04 * s, -0.04 * s)}),
        (10, wc_back, {"Pelvis": (0,  0.05 * s, -0.04 * s)}),
        (16, wc_chop, {"Pelvis": (0, -0.09 * s, -0.07 * s)}),
        (21, wc_bite, {"Pelvis": (0, -0.07 * s, -0.06 * s)}),
        (36, wc_back, {"Pelvis": (0,  0.04 * s, -0.04 * s)}),
    ])

    # 12. mine (36f / 2t / Loop) — Powerful 2-handed overhead miner's pickaxe strike w/ back-arch & crisp ore-vein impact beat!
    mn_up = {
        "Pelvis": up_rot(-6, 0, -6), "Spine": up_rot(-18, 0, -8), "Chest": up_rot(-10, 0, -4), "Head": up_rot(-8, 0, 8),
        "UpperArm_R": limb_R(158, 12, 0), "Forearm_R": limb_R(36, -16, 0), "Hand_R": limb_R(16, 0, 0),
        "UpperArm_L": limb_L(146, -18, 0), "Forearm_L": limb_L(48, -22, 0),
        "Thigh_L": limb_L(16, 6, 0), "Shin_L": limb_L(-18, 0, 0),
        "Thigh_R": limb_R(-12, 6, 0), "Shin_R": limb_R(-16, 0, 0),
        "Cape_Back": cape_rot(12, 0),
    }
    mn_hit = {
        "Pelvis": up_rot(12, 0, 6), "Spine": up_rot(24, 0, 10), "Chest": up_rot(10, 0, 4), "Head": up_rot(-12, 0, -8),
        "UpperArm_R": limb_R(56, -6, 0), "Forearm_R": limb_R(24, -12, 0), "Hand_R": limb_R(-42, 0, 0),
        "UpperArm_L": limb_L(52, -18, 0), "Forearm_L": limb_L(34, -20, 0),
        "Thigh_L": limb_L(30, 8, 0), "Shin_L": limb_L(-36, 0, 0),
        "Thigh_R": limb_R(16, 8, 0), "Shin_R": limb_R(-30, 0, 0),
        "Cape_Back": cape_rot(8, 0),
    }
    mn_recoil = dict(mn_hit)
    mn_recoil.update({
        "Spine": up_rot(20, 0, 8), "UpperArm_R": limb_R(62, -6, 0), "Hand_R": limb_R(-34, 0, 0),
    })
    add_clip("mine", 36, True, [
        (0,  mn_up,     {"Pelvis": (0,  0.05 * s,  0.02 * s)}),
        (11, mn_up,     {"Pelvis": (0,  0.06 * s,  0.03 * s)}),
        (17, mn_hit,    {"Pelvis": (0, -0.09 * s, -0.11 * s)}),
        (23, mn_recoil, {"Pelvis": (0, -0.07 * s, -0.09 * s)}),
        (36, mn_up,     {"Pelvis": (0,  0.05 * s,  0.02 * s)}),
    ])

    # 13. fish_net (54f / 3t / Loop) — Authentic OSRS Small Fishing Net cast, water dip & steady two-handed scoop to waist!
    fn_ready = {
        "Pelvis": up_rot(4, 0, 0), "Spine": up_rot(14, 0, 0), "Chest": up_rot(4, 0, 0), "Head": up_rot(14, 0, 0),
        "UpperArm_R": limb_R(36, -4, 0), "Forearm_R": limb_R(46, -10, 0), "Hand_R": limb_R(-8, 0, 0),
        "UpperArm_L": limb_L(36, -4, 0), "Forearm_L": limb_L(46, -10, 0), "Hand_L": limb_L(-8, 0, 0),
        "Thigh_L": limb_L(14, 5, 0), "Shin_L": limb_L(-18, 0, 0),
        "Thigh_R": limb_R(10, 5, 0), "Shin_R": limb_R(-14, 0, 0),
        "Cape_Back": cape_rot(5, 0),
    }
    fn_cast = {
        "Pelvis": up_rot(10, 0, 0), "Spine": up_rot(36, 0, 0), "Chest": up_rot(12, 0, 0), "Head": up_rot(18, 0, 0),
        "UpperArm_R": limb_R(76, -4, 0), "Forearm_R": limb_R(12, -8, 0), "Hand_R": limb_R(-18, 0, 0),
        "UpperArm_L": limb_L(76, -4, 0), "Forearm_L": limb_L(12, -8, 0), "Hand_L": limb_L(-18, 0, 0),
        "Thigh_L": limb_L(22, 6, 0), "Shin_L": limb_L(-26, 0, 0),
        "Thigh_R": limb_R(14, 6, 0), "Shin_R": limb_R(-20, 0, 0),
        "Cape_Back": cape_rot(10, 0),
    }
    fn_sweep_r = {
        "Pelvis": up_rot(10, -2, -6), "Spine": up_rot(34, -4, -12), "Chest": up_rot(10, 0, -6), "Head": up_rot(18, 0, -8),
        "UpperArm_R": limb_R(66, 12, 0), "Forearm_R": limb_R(22, -4, 0), "Hand_R": limb_R(-20, 0, 0),
        "UpperArm_L": limb_L(68, -16, 0), "Forearm_L": limb_L(24, -12, 0), "Hand_L": limb_L(-18, 0, 0),
        "Thigh_L": limb_L(20, 6, 0), "Shin_L": limb_L(-24, 0, 0),
        "Thigh_R": limb_R(16, 6, 0), "Shin_R": limb_R(-22, 0, 0),
        "Cape_Back": cape_rot(9, -3),
    }
    fn_sweep_l = {
        "Pelvis": up_rot(10, 2, 6), "Spine": up_rot(34, 4, 12), "Chest": up_rot(10, 0, 6), "Head": up_rot(18, 0, 8),
        "UpperArm_R": limb_R(68, -16, 0), "Forearm_R": limb_R(24, -12, 0), "Hand_R": limb_R(-20, 0, 0),
        "UpperArm_L": limb_L(66, 12, 0), "Forearm_L": limb_L(22, -4, 0), "Hand_L": limb_L(-18, 0, 0),
        "Thigh_L": limb_L(22, 6, 0), "Shin_L": limb_L(-26, 0, 0),
        "Thigh_R": limb_R(14, 6, 0), "Shin_R": limb_R(-20, 0, 0),
        "Cape_Back": cape_rot(9, 3),
    }
    fn_pull = {
        "Pelvis": up_rot(2, 0, 0), "Spine": up_rot(12, 0, 0), "Chest": up_rot(4, 0, 0), "Head": up_rot(16, 0, 0),
        "UpperArm_R": limb_R(22, 8, 0), "Forearm_R": limb_R(72, -14, 0), "Hand_R": limb_R(6, 0, 0),
        "UpperArm_L": limb_L(22, 8, 0), "Forearm_L": limb_L(72, -14, 0), "Hand_L": limb_L(6, 0, 0),
        "Thigh_L": limb_L(14, 5, 0), "Shin_L": limb_L(-18, 0, 0),
        "Thigh_R": limb_R(12, 5, 0), "Shin_R": limb_R(-16, 0, 0),
        "Cape_Back": cape_rot(6, 0),
    }
    add_clip("fish_net", 54, True, [
        (0,  fn_ready,   {"Pelvis": (0, -0.02 * s, -0.03 * s)}),
        (10, fn_cast,    {"Pelvis": (0, -0.08 * s, -0.08 * s)}),
        (22, fn_sweep_r, {"Pelvis": (0, -0.07 * s, -0.08 * s)}),
        (34, fn_sweep_l, {"Pelvis": (0, -0.07 * s, -0.08 * s)}),
        (45, fn_pull,    {"Pelvis": (0, -0.02 * s, -0.03 * s)}),
        (54, fn_ready,   {"Pelvis": (0, -0.02 * s, -0.03 * s)}),
    ])

    # 14. fish_rod (54f / 3t / Loop) — Gentle forward wrist-flick cast (rod NEVER behind vertical!) -> relaxed hold w/ bobber at water level + rhythmic nibble tug!
    fr_back = {
        "Pelvis": up_rot(0, 0, -4), "Spine": up_rot(2, 0, -6), "Chest": up_rot(0, 0, -3), "Head": up_rot(8, 0, 6),
        "UpperArm_R": limb_R(40, -6, 0), "Forearm_R": limb_R(28, -12, 0), "Hand_R": limb_R(-14, 0, 0),
        "UpperArm_L": limb_L(36, -20, 0), "Forearm_L": limb_L(42, -22, 0),
        "Thigh_L": limb_L(10, 4, 0), "Shin_L": limb_L(-12, 0, 0),
        "Thigh_R": limb_R(4, 4, 0), "Shin_R": limb_R(-8, 0, 0),
    }
    fr_cast = {
        "Pelvis": up_rot(3, 0, 2), "Spine": up_rot(10, 0, 2), "Chest": up_rot(4, 0, 2), "Head": up_rot(12, 0, -2),
        "UpperArm_R": limb_R(36, -10, 0), "Forearm_R": limb_R(14, -12, 0), "Hand_R": limb_R(-32, 0, 0),
        "UpperArm_L": limb_L(32, -20, 0), "Forearm_L": limb_L(34, -22, 0),
        "Thigh_L": limb_L(14, 4, 0), "Shin_L": limb_L(-16, 0, 0),
        "Thigh_R": limb_R(6, 4, 0), "Shin_R": limb_R(-10, 0, 0),
    }
    fr_hold = {
        "Pelvis": up_rot(2, 0, 0), "Spine": up_rot(8, 0, 0), "Chest": up_rot(2, 0, 0), "Head": up_rot(10, 0, 0),
        "UpperArm_R": limb_R(30, -10, 0), "Forearm_R": limb_R(20, -12, 0), "Hand_R": limb_R(-30, 0, 0),
        "UpperArm_L": limb_L(30, -20, 0), "Forearm_L": limb_L(36, -22, 0),
        "Thigh_L": limb_L(12, 4, 0), "Shin_L": limb_L(-14, 0, 0),
        "Thigh_R": limb_R(6, 4, 0), "Shin_R": limb_R(-10, 0, 0),
    }
    fr_tug = dict(fr_hold)
    fr_tug.update({
        "Pelvis": up_rot(1, 0, -2), "Spine": up_rot(5, 0, -2), "Chest": up_rot(1, 0, -1), "Head": up_rot(8, 0, 2),
        "UpperArm_R": limb_R(35, -10, 0), "Forearm_R": limb_R(24, -12, 0), "Hand_R": limb_R(-25, 0, 0),
        "UpperArm_L": limb_L(33, -20, 0), "Forearm_L": limb_L(40, -22, 0),
    })
    add_clip("fish_rod", 54, True, [
        (0,  fr_hold, {"Pelvis": (0, -0.02 * s, -0.02 * s)}),
        (7,  fr_back, {"Pelvis": (0,  0.01 * s,  0.00 * s)}),
        (14, fr_cast, {"Pelvis": (0, -0.04 * s, -0.03 * s)}),
        (22, fr_hold, {"Pelvis": (0, -0.02 * s, -0.02 * s)}),
        (32, fr_tug,  {"Pelvis": (0, -0.01 * s, -0.01 * s)}),
        (42, fr_hold, {"Pelvis": (0, -0.02 * s, -0.02 * s)}),
        (48, fr_tug,  {"Pelvis": (0, -0.01 * s, -0.01 * s)}),
        (54, fr_hold, {"Pelvis": (0, -0.02 * s, -0.02 * s)}),
    ])

    # 15. cook (36f / 2t / Loop) — Natural forward reach tending/turning food over range/fire!
    ck_a = {
        "Pelvis": up_rot(8, 0, 0), "Spine": up_rot(22, 0, -4), "Chest": up_rot(6, 0, 0), "Head": up_rot(14, 0, 4),
        "UpperArm_R": limb_R(64, -10, 0), "Forearm_R": limb_R(38, -10, 0), "Hand_R": limb_R(-6, 0, 0),
        "UpperArm_L": limb_L(54, -8, 0),  "Forearm_L": limb_L(48, -12, 0),
        "Thigh_L": limb_L(22, 6, 0), "Shin_L": limb_L(-28, 0, 0),
        "Thigh_R": limb_R(18, 6, 0), "Shin_R": limb_R(-24, 0, 0),
    }
    ck_b = dict(ck_a)
    ck_b.update({
        "Spine": up_rot(24, 0, 5), "Head": up_rot(16, 0, -5),
        "UpperArm_R": limb_R(76, -12, 0), "Forearm_R": limb_R(22, -14, 0), "Hand_R": limb_R(14, 0, 0),
        "UpperArm_L": limb_L(62, -10, 0), "Forearm_L": limb_L(36, -10, 0),
    })
    add_clip("cook", 36, True, [
        (0,  ck_a, {"Pelvis": (0, -0.05 * s, -0.09 * s)}),
        (9,  ck_b, {"Pelvis": (0, -0.07 * s, -0.10 * s)}),
        (18, ck_a, {"Pelvis": (0, -0.05 * s, -0.09 * s)}),
        (27, ck_b, {"Pelvis": (0, -0.07 * s, -0.10 * s)}),
        (36, ck_a, {"Pelvis": (0, -0.05 * s, -0.09 * s)}),
    ])

    # 16. smith (36f / 2t / Loop) — Forceful rhythmic right-hand anvil hammer strikes w/ outward wrist clearance past right temple!
    sm_up = {
        "Pelvis": up_rot(4, 0, -8), "Spine": up_rot(6, 0, -12), "Chest": up_rot(2, 0, -6), "Head": up_rot(14, 0, 14),
        "UpperArm_L": limb_L(52, -8, 0), "Forearm_L": limb_L(46, -16, 0), "Hand_L": limb_L(0, 0, 0),
        "UpperArm_R": limb_R(120, 34, 0), "Forearm_R": limb_R(34, 14, 0), "Hand_R": limb_R(6, 26, -18),
        "Thigh_L": limb_L(16, 6, 0), "Shin_L": limb_L(-18, 0, 0),
        "Thigh_R": limb_R(-10, 6, 0), "Shin_R": limb_R(-14, 0, 0),
        "Cape_Back": cape_rot(8, 3),
    }
    sm_hit = {
        "Pelvis": up_rot(8, 0, 6), "Spine": up_rot(20, 0, 10), "Chest": up_rot(8, 0, 4), "Head": up_rot(12, 0, -10),
        "UpperArm_L": limb_L(52, -8, 0), "Forearm_L": limb_L(46, -16, 0),
        "UpperArm_R": limb_R(38, -8, 0), "Forearm_R": limb_R(22, -8, 0), "Hand_R": limb_R(-30, 0, 0),
        "Thigh_L": limb_L(20, 6, 0), "Shin_L": limb_L(-24, 0, 0),
        "Thigh_R": limb_R(-8, 6, 0), "Shin_R": limb_R(-16, 0, 0),
        "Cape_Back": cape_rot(10, -3),
    }
    sm_mid = dict(sm_up)
    sm_mid.update({"Spine": up_rot(10, 0, -4), "UpperArm_R": limb_R(84, 20, 0), "Forearm_R": limb_R(34, 6, 0), "Hand_R": limb_R(-2, 12, -8)})
    add_clip("smith", 36, True, [
        (0,  sm_mid, {"Pelvis": (0, -0.01 * s, -0.03 * s)}),
        (8,  sm_up,  {"Pelvis": (0,  0.02 * s,  0.00 * s)}),
        (13, sm_hit, {"Pelvis": (0, -0.05 * s, -0.06 * s)}),
        (19, sm_mid, {"Pelvis": (0, -0.01 * s, -0.03 * s)}),
        (26, sm_up,  {"Pelvis": (0,  0.02 * s,  0.00 * s)}),
        (31, sm_hit, {"Pelvis": (0, -0.05 * s, -0.06 * s)}),
        (36, sm_mid, {"Pelvis": (0, -0.01 * s, -0.03 * s)}),
    ])

    # 17. firemake (36f / 2t / Loop) — Grounded kneeling posture striking tinderbox over logs (ZERO underground boot clipping!)
    fm_a = {
        "Pelvis": up_rot(10, 0, -3), "Spine": up_rot(42, 0, -4), "Chest": up_rot(10, 0, 0), "Head": up_rot(24, 0, 4),
        "Thigh_L": limb_L(100, 8, 0), "Shin_L": limb_L(-100, 0, 0), "Foot_L": limb_L(10, 0, 0),
        "Thigh_R": limb_R(14, 8, 0),  "Shin_R": limb_R(-104, 0, 0), "Foot_R": limb_R(-48, 0, 0),
        "UpperArm_R": limb_R(62, -16, 0), "Forearm_R": limb_R(58, -18, 0), "Hand_R": limb_R(-10, 0, 0),
        "UpperArm_L": limb_L(50, -18, 0), "Forearm_L": limb_L(46, -18, 0),
        "Cape_Back": cape_rot(10, 0),
    }
    fm_b = dict(fm_a)
    fm_b.update({
        "Spine": up_rot(44, 0, 4), "Head": up_rot(24, 0, -4),
        "UpperArm_R": limb_R(46, -20, 0), "Forearm_R": limb_R(36, -16, 0), "Hand_R": limb_R(-22, 0, 0),
        "UpperArm_L": limb_L(62, -16, 0), "Forearm_L": limb_L(64, -18, 0),
    })
    add_clip("firemake", 36, True, [
        (0,  fm_a, {"Pelvis": (0, -0.05 * s, -0.31 * s)}),
        (6,  fm_b, {"Pelvis": (0, -0.05 * s, -0.31 * s)}),
        (12, fm_a, {"Pelvis": (0, -0.05 * s, -0.31 * s)}),
        (18, fm_b, {"Pelvis": (0, -0.05 * s, -0.31 * s)}),
        (24, fm_a, {"Pelvis": (0, -0.05 * s, -0.31 * s)}),
        (30, fm_b, {"Pelvis": (0, -0.05 * s, -0.31 * s)}),
        (36, fm_a, {"Pelvis": (0, -0.05 * s, -0.31 * s)}),
    ])

    # 18. eat (27f / 1.5t) — Bold unmistakable OSRS arm-to-mouth bite & chew!
    eat_1 = {
        "Pelvis": up_rot(-2, 0, 0), "Spine": up_rot(-8, 0, -4), "Chest": up_rot(-4, 0, 0), "Head": up_rot(-18, 0, 6),
        "UpperArm_R": limb_R(94, -18, 0), "Forearm_R": limb_R(138, -24, 0), "Hand_R": limb_R(16, 0, 0),
        "UpperArm_L": limb_L(22, 8, 0),   "Forearm_L": limb_L(52, -14, 0),
        "Cape_Back": cape_rot(6, 0),
    }
    eat_2 = dict(eat_1)
    eat_2.update({"Spine": up_rot(-2, 0, 0), "Head": up_rot(12, 0, -4), "UpperArm_R": limb_R(82, -16, 0), "Forearm_R": limb_R(118, -20, 0)})
    add_clip("eat", 27, False, [
        (0, idle_base, None), (6, eat_1, None), (11, eat_2, None),
        (16, eat_1, None), (21, eat_2, None), (27, idle_base, None),
    ])

    # 19. bury (27f / 1.5t) — Deep unmistakable crouch-to-ground digging & patting soil!
    br_a = {
        "Pelvis": up_rot(22, 0, 0), "Spine": up_rot(58, 0, 0), "Chest": up_rot(10, 0, 0), "Head": up_rot(22, 0, 0),
        "UpperArm_R": limb_R(88, -10, 0), "Forearm_R": limb_R(22, -10, 0),
        "UpperArm_L": limb_L(88, -10, 0), "Forearm_L": limb_L(22, -10, 0),
        "Thigh_L": limb_L(72, 8, 0), "Shin_L": limb_L(-92, 0, 0),
        "Thigh_R": limb_R(68, 8, 0), "Shin_R": limb_R(-88, 0, 0),
        "Cape_Back": cape_rot(10, 0),
    }
    br_b = dict(br_a)
    br_b.update({"Spine": up_rot(48, 0, 0), "Forearm_R": limb_R(46, -14, 0), "Forearm_L": limb_L(46, -14, 0)})
    add_clip("bury", 27, False, [
        (0,  idle_base, {"Pelvis": (0, 0, 0)}),
        (7,  br_a,      {"Pelvis": (0, -0.08 * s, -0.34 * s)}),
        (13, br_b,      {"Pelvis": (0, -0.07 * s, -0.30 * s)}),
        (18, br_a,      {"Pelvis": (0, -0.08 * s, -0.34 * s)}),
        (27, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    pr_hold = {
        "Pelvis": up_rot(6, 0, 0), "Spine": up_rot(10, 0, 0), "Head": up_rot(24, 0, 0),
        "UpperArm_R": limb_R(42, -22, 0), "Forearm_R": limb_R(96, -24, 0),
        "UpperArm_L": limb_L(42, -22, 0), "Forearm_L": limb_L(96, -24, 0),
        "Thigh_L": limb_L(78, 8, 0), "Shin_L": limb_L(-102, 0, 0),
        "Thigh_R": limb_R(78, 8, 0), "Shin_R": limb_R(-102, 0, 0),
    }
    add_clip("pray", 36, False, [
        (0, idle_base, {"Pelvis": (0, 0, 0)}), (10, pr_hold, {"Pelvis": (0, 0, -0.38 * s)}),
        (26, pr_hold, {"Pelvis": (0, 0, -0.38 * s)}), (36, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    pp_reach = {
        "Spine": up_rot(26, 0, 14), "Head": up_rot(-12, 0, -14),
        "UpperArm_R": limb_R(82, -6, 0), "Forearm_R": limb_R(14, 0, 0),
        "UpperArm_L": limb_L(-16, 16, 0), "Forearm_L": limb_L(44, 0, 0),
        "Thigh_L": limb_L(22, 5, 0), "Shin_L": limb_L(-26, 0, 0),
        "Thigh_R": limb_R(-12, 5, 0), "Shin_R": limb_R(-18, 0, 0),
    }
    pp_snatch = dict(pp_reach)
    pp_snatch.update({"UpperArm_R": limb_R(32, -16, 0), "Forearm_R": limb_R(105, -20, 0)})
    add_clip("pickpocket", 24, False, [
        (0, idle_base, {"Pelvis": (0, 0, 0)}), (6, pp_reach, {"Pelvis": (0, -0.10 * s, -0.07 * s)}),
        (11, pp_snatch, {"Pelvis": (0, -0.03 * s, -0.05 * s)}), (24, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    st_f = {"Spine": up_rot(14, 0, 0), "Head": up_rot(18, 12, 0), "UpperArm_R": limb_R(28, 28, 0), "Forearm_R": limb_R(46, 0, 0), "UpperArm_L": limb_L(28, 28, 0), "Forearm_L": limb_L(46, 0, 0)}
    st_l = {"Spine": up_rot(0, 16, 8), "Head": up_rot(6, 22, 10), "UpperArm_R": limb_R(22, 36, 0), "Forearm_R": limb_R(38, 0, 0), "UpperArm_L": limb_L(32, 20, 0), "Forearm_L": limb_L(52, 0, 0)}
    st_b = {"Spine": up_rot(-12, 0, 0), "Head": up_rot(-14, -12, 0), "UpperArm_R": limb_R(18, 30, 0), "Forearm_R": limb_R(42, 0, 0), "UpperArm_L": limb_L(18, 30, 0), "Forearm_L": limb_L(42, 0, 0)}
    st_r = {"Spine": up_rot(0, -16, -8), "Head": up_rot(6, -22, -10), "UpperArm_R": limb_R(32, 20, 0), "Forearm_R": limb_R(52, 0, 0), "UpperArm_L": limb_L(22, 36, 0), "Forearm_L": limb_L(38, 0, 0)}
    add_clip("stun", 36, True, [(0, st_f, None), (9, st_l, None), (18, st_b, None), (27, st_r, None), (36, st_f, None)])

    wv_in = {"Spine": up_rot(0, 6, 0), "Head": up_rot(-4, 6, 0), "UpperArm_R": limb_R(138, 32, 0), "Forearm_R": limb_R(18, -28, 0), "UpperArm_L": limb_L(8, 6, 0), "Forearm_L": limb_L(24, 0, 0)}
    wv_out = {"Spine": up_rot(0, -4, 0), "Head": up_rot(-4, -4, 0), "UpperArm_R": limb_R(138, 46, 0), "Forearm_R": limb_R(18, 28, 0), "UpperArm_L": limb_L(8, 6, 0), "Forearm_L": limb_L(24, 0, 0)}
    add_clip("emote_wave", 54, False, [
        (0, idle_base, None), (10, wv_out, None), (16, wv_in, None), (22, wv_out, None),
        (28, wv_in, None), (34, wv_out, None), (40, wv_in, None), (45, wv_out, None), (54, idle_base, None),
    ])

    dn_L = {"Pelvis": up_rot(0, 14, 12), "Spine": up_rot(4, -10, -8), "Head": up_rot(0, 8, -8),
            "UpperArm_R": limb_R(56, 36, 0), "Forearm_R": limb_R(84, -14, 0), "UpperArm_L": limb_L(-14, 24, 0), "Forearm_L": limb_L(74, 0, 0),
            "Thigh_L": limb_L(30, 12, 0), "Shin_L": limb_L(-38, 0, 0), "Thigh_R": limb_R(8, 6, 0), "Shin_R": limb_R(-10, 0, 0)}
    dn_R = {"Pelvis": up_rot(0, -14, -12), "Spine": up_rot(4, 10, 8), "Head": up_rot(0, -8, 8),
            "UpperArm_L": limb_L(56, 36, 0), "Forearm_L": limb_L(84, -14, 0), "UpperArm_R": limb_R(-14, 24, 0), "Forearm_R": limb_R(74, 0, 0),
            "Thigh_R": limb_R(30, 12, 0), "Shin_R": limb_R(-38, 0, 0), "Thigh_L": limb_L(8, 6, 0), "Shin_L": limb_L(-10, 0, 0)}
    dn_hi_open = {"Pelvis": up_rot(-4, 8, 0), "Spine": up_rot(-6, -6, 0), "UpperArm_R": limb_R(142, 42, 0), "Forearm_R": limb_R(18, -10, 0), "UpperArm_L": limb_L(142, 42, 0), "Forearm_L": limb_L(18, -10, 0), "Thigh_L": limb_L(16, 10, 0), "Shin_L": limb_L(-20, 0, 0), "Thigh_R": limb_R(16, 10, 0), "Shin_R": limb_R(-20, 0, 0)}
    dn_hi_clap = {"Pelvis": up_rot(-4, -8, 0), "Spine": up_rot(-6, 6, 0), "UpperArm_R": limb_R(148, -12, 0), "Forearm_R": limb_R(28, -22, 0), "UpperArm_L": limb_L(148, -12, 0), "Forearm_L": limb_L(28, -22, 0), "Thigh_L": limb_L(8, 8, 0), "Shin_L": limb_L(-10, 0, 0), "Thigh_R": limb_R(8, 8, 0), "Shin_R": limb_R(-10, 0, 0)}
    add_clip("emote_dance", 72, False, [
        (0, idle_base, {"Pelvis": (0, 0, 0)}), (9, dn_L, {"Pelvis": (0.04 * s, 0, -0.04 * s)}),
        (18, dn_R, {"Pelvis": (-0.04 * s, 0, -0.04 * s)}), (27, dn_L, {"Pelvis": (0.04 * s, 0, -0.04 * s)}),
        (36, dn_R, {"Pelvis": (-0.04 * s, 0, -0.04 * s)}), (45, dn_hi_open, {"Pelvis": (0, 0, 0.04 * s)}),
        (52, dn_hi_clap, {"Pelvis": (0, 0, -0.03 * s)}), (59, dn_hi_open, {"Pelvis": (0, 0, 0.04 * s)}),
        (65, dn_hi_clap, {"Pelvis": (0, 0, -0.03 * s)}), (72, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    ch_crouch = {"Spine": up_rot(10, 0, 0), "UpperArm_R": limb_R(46, 22, 0), "Forearm_R": limb_R(88, 0, 0), "UpperArm_L": limb_L(46, 22, 0), "Forearm_L": limb_L(88, 0, 0), "Thigh_L": limb_L(28, 8, 0), "Shin_L": limb_L(-38, 0, 0), "Thigh_R": limb_R(28, 8, 0), "Shin_R": limb_R(-38, 0, 0)}
    ch_hop = {"Spine": up_rot(-12, 0, 0), "Head": up_rot(-12, 0, 0), "UpperArm_R": limb_R(152, 26, 0), "Forearm_R": limb_R(16, 0, 0), "UpperArm_L": limb_L(152, 26, 0), "Forearm_L": limb_L(16, 0, 0), "Thigh_L": limb_L(14, 12, 0), "Shin_L": limb_L(-28, 0, 0), "Thigh_R": limb_R(14, 12, 0), "Shin_R": limb_R(-28, 0, 0), "Cape_Back": cape_rot(18, 0)}
    add_clip("emote_cheer", 54, False, [
        (0, idle_base, {"Pelvis": (0, 0, 0)}), (6, ch_crouch, {"Pelvis": (0, 0, -0.10 * s)}),
        (14, ch_hop, {"Pelvis": (0, 0, 0.18 * s)}), (23, ch_crouch, {"Pelvis": (0, 0, -0.09 * s)}),
        (34, ch_hop, {"Pelvis": (0, 0, 0.18 * s)}), (44, ch_crouch, {"Pelvis": (0, 0, -0.06 * s)}),
        (54, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    bw_hold = {"Pelvis": up_rot(14, 0, 0), "Spine": up_rot(48, 0, 0), "Chest": up_rot(10, 0, 0), "Head": up_rot(14, 0, 0), "UpperArm_R": limb_R(48, -32, 0), "Forearm_R": limb_R(76, -24, 0), "UpperArm_L": limb_L(-22, 34, 0), "Forearm_L": limb_L(28, 0, 0), "Thigh_L": limb_L(16, 4, 0), "Shin_L": limb_L(-12, 0, 0), "Thigh_R": limb_R(-22, 6, 0), "Shin_R": limb_R(-16, 0, 0), "Cape_Back": cape_rot(4, 0)}
    add_clip("emote_bow", 54, False, [
        (0, idle_base, {"Pelvis": (0, 0, 0)}), (16, bw_hold, {"Pelvis": (0, 0.04 * s, -0.06 * s)}),
        (38, bw_hold, {"Pelvis": (0, 0.04 * s, -0.06 * s)}), (54, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    cl_open = {"Spine": up_rot(2, 0, 0), "UpperArm_R": limb_R(46, 18, 0), "Forearm_R": limb_R(62, -10, 0), "UpperArm_L": limb_L(46, 18, 0), "Forearm_L": limb_L(62, -10, 0)}
    cl_hit = {"Spine": up_rot(6, 0, 0), "Head": up_rot(5, 0, 0), "UpperArm_R": limb_R(52, -26, 0), "Forearm_R": limb_R(76, -22, 0), "UpperArm_L": limb_L(52, -26, 0), "Forearm_L": limb_L(76, -22, 0)}
    add_clip("emote_clap", 54, False, [
        (0, idle_base, None), (6, cl_open, None), (10, cl_hit, None), (15, cl_open, None),
        (20, cl_hit, None), (25, cl_open, None), (30, cl_hit, None), (35, cl_open, None),
        (40, cl_hit, None), (46, cl_open, None), (54, idle_base, None),
    ])

    def spin_pose(yaw_deg):
        return {
            "Root": up_rot(0, 0, yaw_deg),
            "UpperArm_R": limb_R(14, 78, 0), "Forearm_R": limb_R(12, 0, 0),
            "UpperArm_L": limb_L(14, 78, 0), "Forearm_L": limb_L(12, 0, 0),
            "Thigh_L": limb_L(8, 6, 0), "Shin_L": limb_L(-12, 0, 0),
            "Thigh_R": limb_R(8, 6, 0), "Shin_R": limb_R(-12, 0, 0),
            "Cape_Back": cape_rot(22, -8),
            "Cape_Mid":  cape_rot(24, -12),
            "Cape_Hem":  cape_rot(20, -14),
        }
    add_clip("emote_spin", 45, False, [
        (0, idle_base, {"Pelvis": (0, 0, 0)}), (8, spin_pose(0), {"Pelvis": (0, 0, 0.03 * s)}),
        (15, spin_pose(90), {"Pelvis": (0, 0, 0.05 * s)}), (22, spin_pose(180), {"Pelvis": (0, 0, 0.05 * s)}),
        (29, spin_pose(270), {"Pelvis": (0, 0, 0.04 * s)}), (36, spin_pose(360), {"Pelvis": (0, 0, -0.05 * s)}),
        (45, idle_base, {"Pelvis": (0, 0, 0)}),
    ], linear_bones={"Root"})

    # 29. emote_jump (45f / 2.5t) — Athletic Hurdle-Hop (for Wilderness Ditch, Agility & Jump emote — ZERO airplane T-pose!)
    jp_crouch = {
        "Pelvis": up_rot(6, 0, 0), "Spine": up_rot(14, 0, 0), "Head": up_rot(-8, 0, 0),
        "UpperArm_R": limb_R(-26, 8, 0), "Forearm_R": limb_R(52, 0, 0),
        "UpperArm_L": limb_L(-26, 8, 0), "Forearm_L": limb_L(52, 0, 0),
        "Thigh_L": limb_L(42, 4, 0), "Shin_L": limb_L(-58, 0, 0),
        "Thigh_R": limb_R(42, 4, 0), "Shin_R": limb_R(-58, 0, 0),
        "Cape_Back": cape_rot(4, 0),
    }
    jp_hurdle = {
        "Pelvis": up_rot(4, 0, 0), "Spine": up_rot(10, 0, 0), "Chest": up_rot(4, 0, 0), "Head": up_rot(-12, 0, 0),
        "UpperArm_R": limb_R(84, 14, 0), "Forearm_R": limb_R(76, -8, 0),
        "UpperArm_L": limb_L(54, 14, 0), "Forearm_L": limb_L(82, -8, 0),
        "Thigh_L": limb_L(64, 4, 0), "Shin_L": limb_L(-92, 0, 0), "Foot_L": limb_L(-14, 0, 0),
        "Thigh_R": limb_R(32, 4, 0), "Shin_R": limb_R(-84, 0, 0), "Foot_R": limb_R(-20, 0, 0),
        "Cape_Back": cape_rot(14, 0),
    }
    jp_land = {
        "Pelvis": up_rot(6, 0, 0), "Spine": up_rot(12, 0, 0), "Head": up_rot(-8, 0, 0),
        "UpperArm_R": limb_R(28, 10, 0), "Forearm_R": limb_R(56, 0, 0),
        "UpperArm_L": limb_L(28, 10, 0), "Forearm_L": limb_L(56, 0, 0),
        "Thigh_L": limb_L(36, 4, 0), "Shin_L": limb_L(-52, 0, 0),
        "Thigh_R": limb_R(32, 4, 0), "Shin_R": limb_R(-46, 0, 0),
        "Cape_Back": cape_rot(8, 0),
    }
    add_clip("emote_jump", 45, False, [
        (0,  idle_base, {"Pelvis": (0, 0, 0)}),
        (7,  jp_crouch, {"Pelvis": (0, 0, -0.15 * s)}),
        (17, jp_hurdle, {"Pelvis": (0, 0,  0.38 * s)}),
        (25, jp_hurdle, {"Pelvis": (0, 0,  0.30 * s)}),
        (34, jp_land,   {"Pelvis": (0, 0, -0.12 * s)}),
        (45, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    # 30. dig_spade (36f / 2t) — Bold unmistakable two-handed spade lift -> high-knee stomp thrust -> wide dirt toss!
    dg_lift = {
        "Pelvis": up_rot(4, 0, -14), "Spine": up_rot(8, 0, -12), "Head": up_rot(14, 0, 18),
        "UpperArm_R": limb_R(94, 14, 0), "Forearm_R": limb_R(64, -14, 0), "Hand_R": limb_R(-34, 0, 0),
        "UpperArm_L": limb_L(82, -22, 0), "Forearm_L": limb_L(58, -22, 0),
        "Thigh_L": limb_L(16, 4, 0), "Shin_L": limb_L(-18, 0, 0),
        "Thigh_R": limb_R(66, 6, 0), "Shin_R": limb_R(-84, 0, 0),
        "Cape_Back": cape_rot(8, 0),
    }
    dg_stomp = {
        "Pelvis": up_rot(18, 0, 8), "Spine": up_rot(34, 0, 12), "Head": up_rot(18, 0, -12),
        "UpperArm_R": limb_R(46, -6, 0), "Forearm_R": limb_R(20, -10, 0), "Hand_R": limb_R(-58, 0, 0),
        "UpperArm_L": limb_L(42, -18, 0), "Forearm_L": limb_L(24, -18, 0),
        "Thigh_L": limb_L(38, 6, 0), "Shin_L": limb_L(-48, 0, 0),
        "Thigh_R": limb_R(42, 6, 0), "Shin_R": limb_R(-52, 0, 0),
        "Cape_Back": cape_rot(12, 0),
    }
    dg_toss = {
        "Pelvis": up_rot(-2, 0, -24), "Spine": up_rot(-8, 0, -26), "Head": up_rot(-6, 0, 28),
        "UpperArm_R": limb_R(84, 34, 0), "Forearm_R": limb_R(48, -10, 0), "Hand_R": limb_R(18, 0, 0),
        "UpperArm_L": limb_L(68, -28, 0), "Forearm_L": limb_L(54, -20, 0),
        "Thigh_L": limb_L(14, 4, 0), "Shin_L": limb_L(-16, 0, 0),
        "Thigh_R": limb_R(-12, 4, 0), "Shin_R": limb_R(-14, 0, 0),
        "Cape_Back": cape_rot(14, 10),
    }
    add_clip("dig_spade", 36, False, [
        (0,  idle_base, {"Pelvis": (0, 0, 0)}),
        (8,  dg_lift,   {"Pelvis": (0, 0.03 * s, -0.02 * s)}),
        (15, dg_stomp,  {"Pelvis": (0, -0.09 * s, -0.18 * s)}),
        (24, dg_toss,   {"Pelvis": (0, 0.04 * s,  0.02 * s)}),
        (36, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    # 31. climb_ladder (36f / 2t / Loop) — Alternating hand-over-hand rung pull & high-knee climb!
    cl_L = {
        "Pelvis": up_rot(4, -3, 0), "Spine": up_rot(6, 3, -6), "Head": up_rot(-16, 0, 4),
        "UpperArm_L": limb_L(136, 12, 0), "Forearm_L": limb_L(32, -8, 0),
        "UpperArm_R": limb_R(46, 12, 0),  "Forearm_R": limb_R(84, -8, 0),
        "Thigh_L": limb_L(14, 4, 0),  "Shin_L": limb_L(-18, 0, 0),
        "Thigh_R": limb_R(68, 6, 0),  "Shin_R": limb_R(-84, 0, 0),
        "Cape_Back": cape_rot(6, 0),
    }
    cl_R = {
        "Pelvis": up_rot(4, 3, 0), "Spine": up_rot(6, -3, 6), "Head": up_rot(-16, 0, -4),
        "UpperArm_R": limb_R(136, 12, 0), "Forearm_R": limb_R(32, -8, 0),
        "UpperArm_L": limb_L(46, 12, 0),  "Forearm_L": limb_L(84, -8, 0),
        "Thigh_R": limb_R(14, 4, 0),  "Shin_R": limb_R(-18, 0, 0),
        "Thigh_L": limb_L(68, 6, 0),  "Shin_L": limb_L(-84, 0, 0),
        "Cape_Back": cape_rot(6, 0),
    }
    add_clip("climb_ladder", 36, True, [
        (0,  cl_L, {"Pelvis": (0, -0.02 * s, -0.03 * s)}),
        (9,  cl_L, {"Pelvis": (0, -0.02 * s,  0.04 * s)}),
        (18, cl_R, {"Pelvis": (0, -0.02 * s, -0.03 * s)}),
        (27, cl_R, {"Pelvis": (0, -0.02 * s,  0.04 * s)}),
        (36, cl_L, {"Pelvis": (0, -0.02 * s, -0.03 * s)}),
    ])

    # 32. spin_wheel (36f / 2t / Loop) — Rhythmic spinning-wheel crank & yarn feed (Lumbridge P1 Crafting!)
    sp_up = {
        "Pelvis": up_rot(6, 0, -4), "Spine": up_rot(10, 0, -4), "Head": up_rot(10, 0, 4),
        "UpperArm_R": limb_R(68, 12, 0), "Forearm_R": limb_R(68, -14, 0),
        "UpperArm_L": limb_L(48, -6, 0), "Forearm_L": limb_L(54, -14, 0),
        "Thigh_L": limb_L(10, 4, 0), "Shin_L": limb_L(-12, 0, 0),
        "Thigh_R": limb_R(8, 4, 0),  "Shin_R": limb_R(-10, 0, 0),
    }
    sp_dn = {
        "Pelvis": up_rot(8, 0, 4), "Spine": up_rot(14, 0, 6), "Head": up_rot(12, 0, -4),
        "UpperArm_R": limb_R(36, 16, 0), "Forearm_R": limb_R(34, -8, 0),
        "UpperArm_L": limb_L(56, -10, 0), "Forearm_L": limb_L(44, -16, 0),
        "Thigh_L": limb_L(12, 4, 0), "Shin_L": limb_L(-14, 0, 0),
        "Thigh_R": limb_R(10, 4, 0), "Shin_R": limb_R(-12, 0, 0),
    }
    add_clip("spin_wheel", 36, True, [
        (0,  sp_up, {"Pelvis": (0, -0.02 * s, -0.02 * s)}),
        (9,  sp_dn, {"Pelvis": (0, -0.04 * s, -0.04 * s)}),
        (18, sp_up, {"Pelvis": (0, -0.02 * s, -0.02 * s)}),
        (27, sp_dn, {"Pelvis": (0, -0.04 * s, -0.04 * s)}),
        (36, sp_up, {"Pelvis": (0, -0.02 * s, -0.02 * s)}),
    ])

    # 33. emote_think (54f / 3t) — Left arm across waist, right hand tapping chin thoughtfully!
    th_a = {
        "Pelvis": up_rot(0, 2, -6), "Spine": up_rot(2, 3, -6), "Head": up_rot(8, -12, 12),
        "UpperArm_R": limb_R(56, -16, 0), "Forearm_R": limb_R(118, -26, 0),
        "UpperArm_L": limb_L(28, -24, 0), "Forearm_L": limb_L(82, -32, 0),
        "Thigh_L": limb_L(6, 4, 0), "Shin_L": limb_L(-8, 0, 0),
        "Thigh_R": limb_R(-4, 4, 0), "Shin_R": limb_R(-6, 0, 0),
    }
    th_b = dict(th_a)
    th_b.update({"Head": up_rot(2, -16, 18), "Forearm_R": limb_R(124, -28, 0)})
    add_clip("emote_think", 54, False, [
        (0,  idle_base, None), (12, th_a, None), (26, th_b, None), (40, th_a, None), (54, idle_base, None),
    ])

    # 34. emote_angry (45f / 2.5t) — Stomping feet, clenched fists shaking furiously!
    an_L = {
        "Pelvis": up_rot(6, -4, -10), "Spine": up_rot(10, -4, -8), "Head": up_rot(8, 0, 24),
        "UpperArm_R": limb_R(118, 28, 0), "Forearm_R": limb_R(62, -12, 0),
        "UpperArm_L": limb_L(88, 28, 0),  "Forearm_L": limb_L(74, -12, 0),
        "Thigh_L": limb_L(46, 8, 0), "Shin_L": limb_L(-64, 0, 0),
        "Thigh_R": limb_R(10, 6, 0), "Shin_R": limb_R(-14, 0, 0),
        "Cape_Back": cape_rot(12, 6),
    }
    an_R = {
        "Pelvis": up_rot(6, 4, 10), "Spine": up_rot(10, 4, 8), "Head": up_rot(8, 0, -24),
        "UpperArm_R": limb_R(88, 28, 0),  "Forearm_R": limb_R(74, -12, 0),
        "UpperArm_L": limb_L(118, 28, 0), "Forearm_L": limb_L(62, -12, 0),
        "Thigh_R": limb_R(46, 8, 0), "Shin_R": limb_R(-64, 0, 0),
        "Thigh_L": limb_L(10, 6, 0), "Shin_L": limb_L(-14, 0, 0),
        "Cape_Back": cape_rot(12, -6),
    }
    add_clip("emote_angry", 45, False, [
        (0,  idle_base, {"Pelvis": (0, 0, 0)}),
        (8,  an_L, {"Pelvis": (0, 0, -0.06 * s)}),
        (17, an_R, {"Pelvis": (0, 0, -0.06 * s)}),
        (26, an_L, {"Pelvis": (0, 0, -0.06 * s)}),
        (35, an_R, {"Pelvis": (0, 0, -0.05 * s)}),
        (45, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    # 35. emote_laugh (54f / 3t) — Leaning back holding belly, shaking joyfully!
    lg_a = {
        "Pelvis": up_rot(-6, 0, 0), "Spine": up_rot(-16, 0, 0), "Chest": up_rot(-6, 0, 0), "Head": up_rot(-22, 6, 0),
        "UpperArm_R": limb_R(28, 12, 0), "Forearm_R": limb_R(84, -34, 0),
        "UpperArm_L": limb_L(28, 12, 0), "Forearm_L": limb_L(84, -34, 0),
        "Thigh_L": limb_L(10, 6, 0), "Shin_L": limb_L(-14, 0, 0),
        "Thigh_R": limb_R(10, 6, 0), "Shin_R": limb_R(-14, 0, 0),
        "Cape_Back": cape_rot(10, 0),
    }
    lg_b = dict(lg_a)
    lg_b.update({"Spine": up_rot(-8, 0, 0), "Head": up_rot(-12, -6, 0)})
    add_clip("emote_laugh", 54, False, [
        (0, idle_base, None), (9, lg_a, None), (16, lg_b, None), (23, lg_a, None),
        (30, lg_b, None), (37, lg_a, None), (44, lg_b, None), (54, idle_base, None),
    ])

    # 36. emote_cry (54f / 3t) — Hunched shoulders, both hands wiping eyes sadly!
    cry_a = {
        "Pelvis": up_rot(6, 0, 0), "Spine": up_rot(18, 0, 0), "Head": up_rot(20, 10, -10),
        "UpperArm_R": limb_R(76, -10, 0), "Forearm_R": limb_R(116, -24, 0),
        "UpperArm_L": limb_L(76, -10, 0), "Forearm_L": limb_L(116, -24, 0),
        "Thigh_L": limb_L(12, 4, 0), "Shin_L": limb_L(-16, 0, 0),
        "Thigh_R": limb_R(12, 4, 0), "Shin_R": limb_R(-16, 0, 0),
    }
    cry_b = dict(cry_a)
    cry_b.update({"Head": up_rot(22, -10, 10), "Forearm_R": limb_R(106, -18, 0), "Forearm_L": limb_L(106, -18, 0)})
    add_clip("emote_cry", 54, False, [
        (0, idle_base, None), (10, cry_a, None), (20, cry_b, None), (30, cry_a, None),
        (40, cry_b, None), (54, idle_base, None),
    ])

    # 37. emote_salute (45f / 2.5t) — Crisp military attention + right-hand brow salute!
    sal_hold = {
        "Pelvis": up_rot(-2, 0, 0), "Spine": up_rot(-4, 0, 0), "Chest": up_rot(-2, 0, 0), "Head": up_rot(0, 0, 0),
        "UpperArm_R": limb_R(96, 54, 0), "Forearm_R": limb_R(106, -68, 0), "Hand_R": limb_R(12, 0, 0),
        "UpperArm_L": limb_L(2, 2, 0), "Forearm_L": limb_L(8, 0, 0),
        "Thigh_L": limb_L(0, 0, 0), "Shin_L": limb_L(0, 0, 0),
        "Thigh_R": limb_R(0, 0, 0), "Shin_R": limb_R(0, 0, 0),
        "Cape_Back": cape_rot(2, 0),
    }
    add_clip("emote_salute", 45, False, [
        (0, idle_base, None), (9, sal_hold, None), (34, sal_hold, None), (45, idle_base, None),
    ])

    # 38. emote_yes (36f / 2t) — Emphatic unmistakable double head-nod + upbeat fist-pump!
    yes_dn = {
        "Spine": up_rot(8, 0, 0), "Chest": up_rot(4, 0, 0), "Head": up_rot(34, 0, 0),
        "UpperArm_R": limb_R(78, 20, 0), "Forearm_R": limb_R(84, -12, 0),
        "UpperArm_L": limb_L(14, 8, 0),  "Forearm_L": limb_L(38, -10, 0),
    }
    yes_up = {
        "Spine": up_rot(-4, 0, 0), "Chest": up_rot(-4, 0, 0), "Head": up_rot(-16, 0, 0),
        "UpperArm_R": limb_R(118, 26, 0), "Forearm_R": limb_R(54, -8, 0),
        "UpperArm_L": limb_L(14, 8, 0),   "Forearm_L": limb_L(38, -10, 0),
    }
    add_clip("emote_yes", 36, False, [
        (0, idle_base, None), (6, yes_up, None), (12, yes_dn, None),
        (18, yes_up, None), (24, yes_dn, None), (36, idle_base, None),
    ])

    # 39. emote_shrug (36f / 2t) — Iconic OSRS BOTH-elbows-bent palms-upward shrug + head tilt!
    shrug_hold = {
        "Pelvis": up_rot(-2, 0, 0), "Spine": up_rot(-6, 4, 0), "Chest": up_rot(-4, 4, 0),
        "Head": up_rot(6, 18, 12),
        "Shoulder_L": up_rot(0, 18, 0), "Shoulder_R": up_rot(0, -18, 0),
        "UpperArm_L": limb_L(18, 46, -24), "Forearm_L": limb_L(88, 38, 0),
        "UpperArm_R": limb_R(18, 46, -24), "Forearm_R": limb_R(88, 38, 0),
        "Thigh_L": limb_L(6, 4, 0), "Shin_L": limb_L(-8, 0, 0),
        "Thigh_R": limb_R(6, 4, 0), "Shin_R": limb_R(-8, 0, 0),
        "Cape_Back": cape_rot(6, 0),
    }
    add_clip("emote_shrug", 36, False, [
        (0, idle_base, None), (9, shrug_hold, {"Pelvis": (0, 0, 0.02 * s)}),
        (26, shrug_hold, {"Pelvis": (0, 0, 0.02 * s)}), (36, idle_base, None),
    ])

    # 40. drink_potion (27f / 1.5t) — Unmistakable tilt-head-back potion chug!
    drk_up = {
        "Pelvis": up_rot(-4, 0, 0), "Spine": up_rot(-10, 0, -4), "Chest": up_rot(-6, 0, 0),
        "Head": up_rot(-34, 0, 4),
        "UpperArm_R": limb_R(108, -16, 0), "Forearm_R": limb_R(128, -24, 0), "Hand_R": limb_R(24, 0, 0),
        "UpperArm_L": limb_L(20, 10, 0),   "Forearm_L": limb_L(48, -12, 0),
        "Cape_Back": cape_rot(8, 0),
    }
    drk_gulp = dict(drk_up)
    drk_gulp.update({"Head": up_rot(-24, 0, 4), "Forearm_R": limb_R(136, -24, 0)})
    add_clip("drink_potion", 27, False, [
        (0, idle_base, None), (7, drk_up, None), (13, drk_gulp, None),
        (19, drk_up, None), (27, idle_base, None),
    ])

    # 41. teleport_cast (36f / 2t) — Iconic graceful OSRS Magic Teleport: gather arcane energy -> smooth upward levitation -> clean landing (ZERO helicopter spin!)
    tp_gather = {
        "Pelvis": up_rot(3, 0, 0), "Spine": up_rot(4, 0, 0), "Chest": up_rot(-2, 0, 0), "Head": up_rot(-10, 0, 0),
        "UpperArm_R": limb_R(64, 18, 0), "Forearm_R": limb_R(82, -24, 0),
        "UpperArm_L": limb_L(64, 18, 0), "Forearm_L": limb_L(82, -24, 0),
        "Thigh_L": limb_L(16, 4, 0), "Shin_L": limb_L(-24, 0, 0),
        "Thigh_R": limb_R(16, 4, 0), "Shin_R": limb_R(-24, 0, 0),
        "Cape_Back": cape_rot(10, 0),
    }
    tp_ascend = {
        "Pelvis": up_rot(-4, 0, 0), "Spine": up_rot(-8, 0, 0), "Chest": up_rot(-6, 0, 0), "Head": up_rot(-18, 0, 0),
        "UpperArm_R": limb_R(134, 34, 0), "Forearm_R": limb_R(24, -12, 0),
        "UpperArm_L": limb_L(134, 34, 0), "Forearm_L": limb_L(24, -12, 0),
        "Thigh_L": limb_L(-6, 2, 0), "Shin_L": limb_L(-14, 0, 0), "Foot_L": limb_L(-28, 0, 0),
        "Thigh_R": limb_R(-6, 2, 0), "Shin_R": limb_R(-14, 0, 0), "Foot_R": limb_R(-28, 0, 0),
        "Cape_Back": cape_rot(20, 0),
    }
    tp_land = {
        "Pelvis": up_rot(4, 0, 0), "Spine": up_rot(6, 0, 0), "Head": up_rot(-4, 0, 0),
        "UpperArm_R": limb_R(24, 14, 0), "Forearm_R": limb_R(32, -6, 0),
        "UpperArm_L": limb_L(24, 14, 0), "Forearm_L": limb_L(32, -6, 0),
        "Thigh_L": limb_L(18, 4, 0), "Shin_L": limb_L(-28, 0, 0),
        "Thigh_R": limb_R(18, 4, 0), "Shin_R": limb_R(-28, 0, 0),
        "Cape_Back": cape_rot(12, 0),
    }
    add_clip("teleport_cast", 36, False, [
        (0,  idle_base, {"Pelvis": (0, 0,  0.00 * s)}),
        (8,  tp_gather, {"Pelvis": (0, 0, -0.05 * s)}),
        (16, tp_ascend, {"Pelvis": (0, 0,  0.34 * s)}),
        (23, tp_ascend, {"Pelvis": (0, 0,  0.38 * s)}),
        (30, tp_land,   {"Pelvis": (0, 0, -0.05 * s)}),
        (36, idle_base, {"Pelvis": (0, 0,  0.00 * s)}),
    ])

    # 42. spec_attack (27f / 1.5t) — Visceral high-impact Special Attack leaping overhead power-cleave!
    sp_coil = {
        "Pelvis": up_rot(-4, 0, -24), "Spine": up_rot(-14, 0, -26), "Chest": up_rot(-8, 0, -14),
        "Head": up_rot(-8, 0, 48),
        "UpperArm_R": limb_R(158, 28, 0), "Forearm_R": limb_R(28, -12, 0), "Hand_R": limb_R(14, 0, 0),
        "UpperArm_L": limb_L(112, 16, 0), "Forearm_L": limb_L(58, -22, 0), "Shield_L": (-14, 0, 0),
        "Thigh_L": limb_L(28, 6, 0), "Shin_L": limb_L(-38, 0, 0),
        "Thigh_R": limb_R(-12, 6, 0), "Shin_R": limb_R(-26, 0, 0),
        "Cape_Back": cape_rot(22, -10),
    }
    sp_leap = {
        "Pelvis": up_rot(14, 0, 26), "Spine": up_rot(24, 0, 28), "Chest": up_rot(10, 0, 14),
        "Head": up_rot(-16, 0, -48),
        "UpperArm_R": limb_R(24, -18, 0), "Forearm_R": limb_R(14, -12, 0), "Hand_R": limb_R(-42, 0, 0),
        "UpperArm_L": limb_L(-26, 26, 0), "Forearm_L": limb_L(46, -10, 0), "Shield_L": (12, 0, 0),
        "Thigh_L": limb_L(44, 8, 0), "Shin_L": limb_L(-52, 0, 0),
        "Thigh_R": limb_R(18, 8, 0), "Shin_R": limb_R(-42, 0, 0),
        "Cape_Back": cape_rot(28, 12),
    }
    add_clip("spec_attack", 27, False, [
        (0,  idle_base, {"Pelvis": (0, 0, 0)}),
        (7,  sp_coil,   {"Pelvis": (0,  0.08 * s,  0.14 * s)}),
        (13, sp_leap,   {"Pelvis": (0, -0.18 * s, -0.10 * s)}),
        (18, sp_leap,   {"Pelvis": (0, -0.14 * s, -0.08 * s)}),
        (27, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    # 43. fletch_craft (36f / 2t / Loop) — Crisp waist/lower-chest level carving strokes w/ knife angled forward-outward AWAY from face (ZERO cheek/jaw clipping!)
    fc_a = {
        "Pelvis": up_rot(2, 0, -4), "Spine": up_rot(8, 0, -5), "Chest": up_rot(3, 0, -3), "Head": up_rot(18, 0, 5),
        "UpperArm_L": limb_L(28, -14, 0), "Forearm_L": limb_L(56, -24, 0), "Hand_L": limb_L(-12, 0, 0),
        "UpperArm_R": limb_R(28, 6, 0),   "Forearm_R": limb_R(56, -24, 0), "Hand_R": limb_R(-26, 18, 0),
        "Thigh_L": limb_L(8, 3, 0), "Shin_L": limb_L(-10, 0, 0),
        "Thigh_R": limb_R(6, 3, 0), "Shin_R": limb_R(-8, 0, 0),
    }
    fc_b = dict(fc_a)
    fc_b.update({
        "Spine": up_rot(10, 0, 4), "Chest": up_rot(4, 0, 3), "Head": up_rot(20, 0, -4),
        "UpperArm_R": limb_R(46, -14, 0), "Forearm_R": limb_R(26, -18, 0), "Hand_R": limb_R(-38, 12, 0),
    })
    add_clip("fletch_craft", 36, True, [
        (0,  fc_a, {"Pelvis": (0, -0.02 * s, -0.02 * s)}),
        (8,  fc_b, {"Pelvis": (0, -0.03 * s, -0.03 * s)}),
        (16, fc_a, {"Pelvis": (0, -0.02 * s, -0.02 * s)}),
        (25, fc_b, {"Pelvis": (0, -0.03 * s, -0.03 * s)}),
        (36, fc_a, {"Pelvis": (0, -0.02 * s, -0.02 * s)}),
    ])

    # 44. open_interact (21f / 1.17t) — Crisp unmistakable forward reach & pull (doors, chests, levers, ground item pickup!)
    oi_reach = {
        "Pelvis": up_rot(8, 0, 8), "Spine": up_rot(18, 0, 10), "Head": up_rot(8, 0, -10),
        "UpperArm_R": limb_R(88, -6, 0), "Forearm_R": limb_R(18, -6, 0), "Hand_R": limb_R(-10, 0, 0),
        "UpperArm_L": limb_L(12, 8, 0),  "Forearm_L": limb_L(38, -10, 0),
        "Thigh_L": limb_L(16, 4, 0), "Shin_L": limb_L(-20, 0, 0),
        "Thigh_R": limb_R(-6, 4, 0), "Shin_R": limb_R(-10, 0, 0),
    }
    oi_pull = dict(oi_reach)
    oi_pull.update({
        "Spine": up_rot(8, 0, -6),
        "UpperArm_R": limb_R(52, 8, 0), "Forearm_R": limb_R(76, -12, 0),
    })
    add_clip("open_interact", 21, False, [
        (0,  idle_base, {"Pelvis": (0, 0, 0)}),
        (7,  oi_reach,  {"Pelvis": (0, -0.08 * s, -0.05 * s)}),
        (13, oi_pull,   {"Pelvis": (0, -0.03 * s, -0.02 * s)}),
        (21, idle_base, {"Pelvis": (0, 0, 0)}),
    ])

    # ==========================================================================
    # WAVE 11 — AUTHENTIC 16-TICK (9.6s) 3-PHASE OSRS HOME TELEPORT RITUAL
    # Exact seamless pose continuity: home_tp_draw (90f/3.0s) -> home_tp_read (126f/4.2s) -> home_tp_rise (72f/2.4s)
    # ==========================================================================
    htp_kneel_legs = {
        "Thigh_L": limb_L(102, 8, 0), "Shin_L": limb_L(-102, 0, 0), "Foot_L": limb_L(10, 0, 0),
        "Thigh_R": limb_R(14, 8, 0),  "Shin_R": limb_R(-104, 0, 0), "Foot_R": limb_R(-48, 0, 0),
    }
    # Shared handoff pose between Phase 1 end (f90), Phase 2 start/end (f0/f126), and Phase 3 start (f0)!
    htp_kneel_read_base = {
        "Pelvis": up_rot(8, 0, 0), "Spine": up_rot(10, 0, 0), "Chest": up_rot(4, 0, 0), "Head": up_rot(22, 0, 0),
        "Shoulder_L": up_rot(0, 0, 0), "Shoulder_R": up_rot(0, 0, 0),
        "UpperArm_L": limb_L(48, -14, 0), "Forearm_L": limb_L(68, -18, 0), "Hand_L": limb_L(12, 0, 0),
        "UpperArm_R": limb_R(48, -14, 0), "Forearm_R": limb_R(68, -18, 0), "Hand_R": limb_R(12, 0, 0),
        "Cape_Back": cape_rot(-4, 0),
        "Cape_Mid":  cape_rot(4, 0),
        "Cape_Hem":  cape_rot(12, 0),
        **htp_kneel_legs,
    }
    htp_kneel_pelvis = {"Pelvis": (0, -0.04 * s, -0.31 * s)}

    # 45. home_tp_draw (90f / 3.0s / 5t) — Kneel on one knee & sweep right hand low clockwise tracing glowing magic rune circle on ground!
    # Negative Cape_Back/Cape_Mid/Cape_Hem counter-pitch lets gravity drape the cape naturally down the forward-bent (+68 deg) torso!
    htp_d_front = {
        "Pelvis": up_rot(12, 0, 0), "Spine": up_rot(44, 0, 4), "Chest": up_rot(12, 0, 0), "Head": up_rot(24, 0, 0),
        "UpperArm_R": limb_R(66, -6, 0), "Forearm_R": limb_R(10, -8, 0), "Hand_R": limb_R(-14, 0, 0),
        "UpperArm_L": limb_L(32, 14, 0), "Forearm_L": limb_L(48, -12, 0), "Hand_L": limb_L(0, 0, 0),
        "Cape_Back": cape_rot(-16, 0),
        "Cape_Mid":  cape_rot(-22, 0),
        "Cape_Hem":  cape_rot(-12, 0),
        **htp_kneel_legs,
    }
    htp_d_right = {
        "Pelvis": up_rot(10, -2, -10), "Spine": up_rot(42, -6, -18), "Chest": up_rot(10, -2, -8), "Head": up_rot(24, -4, -14),
        "UpperArm_R": limb_R(74, 24, 0), "Forearm_R": limb_R(12, 4, 0), "Hand_R": limb_R(-14, 0, 0),
        "UpperArm_L": limb_L(30, 14, 0), "Forearm_L": limb_L(50, -10, 0),
        "Cape_Back": cape_rot(-14, -4),
        "Cape_Mid":  cape_rot(-20, -5),
        "Cape_Hem":  cape_rot(-12, -6),
        **htp_kneel_legs,
    }
    htp_d_back_r = {
        "Pelvis": up_rot(10, -3, -14), "Spine": up_rot(38, -8, -24), "Chest": up_rot(8, -4, -10), "Head": up_rot(22, -4, -18),
        "UpperArm_R": limb_R(62, 34, 0), "Forearm_R": limb_R(16, 4, 0), "Hand_R": limb_R(-12, 0, 0),
        "UpperArm_L": limb_L(28, 16, 0), "Forearm_L": limb_L(52, -10, 0),
        "Cape_Back": cape_rot(-12, -5),
        "Cape_Mid":  cape_rot(-18, -6),
        "Cape_Hem":  cape_rot(-10, -7),
        **htp_kneel_legs,
    }
    htp_d_left = {
        "Pelvis": up_rot(12, 4, 14), "Spine": up_rot(44, 8, 30), "Chest": up_rot(12, 4, 14), "Head": up_rot(24, 4, 22),
        "UpperArm_R": limb_R(66, -38, 0), "Forearm_R": limb_R(18, -18, 0), "Hand_R": limb_R(-14, 0, 0),
        "UpperArm_L": limb_L(14, 28, 0), "Forearm_L": limb_L(50, -6, 0),
        "Cape_Back": cape_rot(-16, 5),
        "Cape_Mid":  cape_rot(-22, 6),
        "Cape_Hem":  cape_rot(-12, 7),
        **htp_kneel_legs,
    }
    add_clip("home_tp_draw", 90, False, [
        (0,  idle_base,           {"Pelvis": (0, 0, 0)}),
        (14, htp_d_front,         htp_kneel_pelvis),
        (28, htp_d_right,         {"Pelvis": (-0.03 * s, -0.04 * s, -0.31 * s)}),
        (42, htp_d_back_r,        {"Pelvis": (-0.04 * s, -0.02 * s, -0.31 * s)}),
        (58, htp_d_left,          {"Pelvis": ( 0.03 * s, -0.05 * s, -0.31 * s)}),
        (74, htp_d_front,         htp_kneel_pelvis),
        (90, htp_kneel_read_base, htp_kneel_pelvis),
    ])

    # 46. home_tp_read (126f / 4.2s / 7t) — Kneeling inside rune circle, cradling glowing arcane spellbook w/ mystical sway & page turns!
    htp_r_sway_l = dict(htp_kneel_read_base)
    htp_r_sway_l.update({
        "Spine": up_rot(12, 5, 5), "Chest": up_rot(4, 3, 4), "Head": up_rot(20, 4, 6),
        "UpperArm_L": limb_L(52, -14, 0), "Forearm_L": limb_L(72, -18, 0),
        "UpperArm_R": limb_R(50, -12, 0), "Forearm_R": limb_R(70, -16, 0),
        "Cape_Back": cape_rot(10, 4),
    })
    htp_r_page_lift = dict(htp_kneel_read_base)
    htp_r_page_lift.update({
        "Spine": up_rot(10, -2, -4), "Head": up_rot(20, -3, -6),
        "UpperArm_R": limb_R(60, 4, 0), "Forearm_R": limb_R(78, -6, 0), "Hand_R": limb_R(22, 0, 0),
        "Cape_Back": cape_rot(9, -2),
    })
    htp_r_page_turn = dict(htp_kneel_read_base)
    htp_r_page_turn.update({
        "Spine": up_rot(13, 3, 6), "Head": up_rot(23, 2, 8),
        "UpperArm_R": limb_R(62, -26, 0), "Forearm_R": limb_R(94, -28, 0), "Hand_R": limb_R(16, 0, 0),
        "Cape_Back": cape_rot(10, 3),
    })
    htp_r_sway_r = dict(htp_kneel_read_base)
    htp_r_sway_r.update({
        "Spine": up_rot(9, -5, -5), "Chest": up_rot(2, -3, -4), "Head": up_rot(24, -4, -6),
        "UpperArm_L": limb_L(50, -12, 0), "Forearm_L": limb_L(70, -16, 0),
        "UpperArm_R": limb_R(52, -14, 0), "Forearm_R": limb_R(72, -18, 0),
        "Cape_Back": cape_rot(10, -4),
    })
    htp_r_chant = dict(htp_kneel_read_base)
    htp_r_chant.update({
        "Spine": up_rot(4, 0, 0), "Chest": up_rot(-4, 0, 0), "Head": up_rot(8, 0, 0),
        "Shoulder_L": up_rot(0, 4, 0), "Shoulder_R": up_rot(0, -4, 0),
        "UpperArm_L": limb_L(58, -10, 0), "Forearm_L": limb_L(74, -16, 0), "Hand_L": limb_L(18, 0, 0),
        "UpperArm_R": limb_R(58, -10, 0), "Forearm_R": limb_R(74, -16, 0), "Hand_R": limb_R(18, 0, 0),
        "Cape_Back": cape_rot(13, 0),
    })
    add_clip("home_tp_read", 126, False, [
        (0,   htp_kneel_read_base, htp_kneel_pelvis),
        (20,  htp_r_sway_l,        {"Pelvis": ( 0.014 * s, -0.04 * s, -0.30 * s)}),
        (36,  htp_r_page_lift,     {"Pelvis": ( 0.000,     -0.04 * s, -0.305 * s)}),
        (46,  htp_r_page_turn,     {"Pelvis": ( 0.010 * s, -0.04 * s, -0.31 * s)}),
        (60,  htp_r_sway_r,        {"Pelvis": (-0.014 * s, -0.04 * s, -0.30 * s)}),
        (78,  htp_r_chant,         {"Pelvis": ( 0.000,     -0.03 * s, -0.285 * s)}),
        (92,  htp_r_page_lift,     {"Pelvis": ( 0.000,     -0.04 * s, -0.305 * s)}),
        (102, htp_r_page_turn,     {"Pelvis": ( 0.010 * s, -0.04 * s, -0.31 * s)}),
        (114, htp_r_chant,         {"Pelvis": ( 0.000,     -0.03 * s, -0.29 * s)}),
        (126, htp_kneel_read_base, htp_kneel_pelvis),
    ])

    # 47. home_tp_rise (72f / 2.4s / 4t) — Smooth rise from kneel -> standing -> arms thrown skyward -> levitate to +0.55m (HELD to teleport landing; ZERO spin!)
    htp_u_push = {
        "Pelvis": up_rot(8, 0, 0), "Spine": up_rot(14, 0, 0), "Chest": up_rot(2, 0, 0), "Head": up_rot(4, 0, 0),
        "UpperArm_L": limb_L(48, 8, 0), "Forearm_L": limb_L(64, -14, 0),
        "UpperArm_R": limb_R(48, 8, 0), "Forearm_R": limb_R(64, -14, 0),
        "Thigh_L": limb_L(38, 6, 0), "Shin_L": limb_L(-48, 0, 0), "Foot_L": limb_L(8, 0, 0),
        "Thigh_R": limb_R(22, 6, 0), "Shin_R": limb_R(-38, 0, 0), "Foot_R": limb_R(-10, 0, 0),
        "Cape_Back": cape_rot(12, 0),
    }
    htp_u_stand = {
        "Pelvis": up_rot(0, 0, 0), "Spine": up_rot(-2, 0, 0), "Chest": up_rot(-4, 0, 0), "Head": up_rot(-10, 0, 0),
        "Shoulder_L": up_rot(0, 4, 0), "Shoulder_R": up_rot(0, -4, 0),
        "UpperArm_L": limb_L(72, 28, 0), "Forearm_L": limb_L(48, -14, 0),
        "UpperArm_R": limb_R(72, 28, 0), "Forearm_R": limb_R(48, -14, 0),
        "Thigh_L": limb_L(8, 3, 0), "Shin_L": limb_L(-12, 0, 0), "Foot_L": limb_L(2, 0, 0),
        "Thigh_R": limb_R(8, 3, 0), "Shin_R": limb_R(-12, 0, 0), "Foot_R": limb_R(2, 0, 0),
        "Cape_Back": cape_rot(16, 0),
    }
    htp_u_launch = {
        "Pelvis": up_rot(-4, 0, 0), "Spine": up_rot(-8, 0, 0), "Chest": up_rot(-8, 0, 0), "Head": up_rot(-18, 0, 0),
        "Shoulder_L": up_rot(0, 8, 0), "Shoulder_R": up_rot(0, -8, 0),
        "UpperArm_L": limb_L(142, 36, 0), "Forearm_L": limb_L(18, -10, 0), "Hand_L": limb_L(10, 0, 0),
        "UpperArm_R": limb_R(142, 36, 0), "Forearm_R": limb_R(18, -10, 0), "Hand_R": limb_R(10, 0, 0),
        "Thigh_L": limb_L(-6, 3, 0), "Shin_L": limb_L(-14, 0, 0), "Foot_L": limb_L(-30, 0, 0),
        "Thigh_R": limb_R(-6, 3, 0), "Shin_R": limb_R(-14, 0, 0), "Foot_R": limb_R(-30, 0, 0),
        "Cape_Back": cape_rot(20, 0),
        "Cape_Mid":  cape_rot(12, 0),
        "Cape_Hem":  cape_rot(-10, 0),
    }
    htp_u_apex = {
        "Pelvis": up_rot(-5, 0, 0), "Spine": up_rot(-10, 0, 0), "Chest": up_rot(-8, 0, 0), "Head": up_rot(-22, 0, 0),
        "Shoulder_L": up_rot(0, 10, 0), "Shoulder_R": up_rot(0, -10, 0),
        "UpperArm_L": limb_L(156, 28, 0), "Forearm_L": limb_L(12, -8, 0), "Hand_L": limb_L(12, 0, 0),
        "UpperArm_R": limb_R(156, 28, 0), "Forearm_R": limb_R(12, -8, 0), "Hand_R": limb_R(12, 0, 0),
        "Thigh_L": limb_L(-8, 2, 0), "Shin_L": limb_L(-16, 0, 0), "Foot_L": limb_L(-34, 0, 0),
        "Thigh_R": limb_R(-8, 2, 0), "Shin_R": limb_R(-16, 0, 0), "Foot_R": limb_R(-34, 0, 0),
        "Cape_Back": cape_rot(24, 0),
        "Cape_Mid":  cape_rot(8, 0),
        "Cape_Hem":  cape_rot(-16, 0),
    }
    add_clip("home_tp_rise", 72, False, [
        (0,  htp_kneel_read_base, htp_kneel_pelvis),
        (16, htp_u_push,          {"Pelvis": (0, -0.02 * s, -0.15 * s)}),
        (28, htp_u_stand,         {"Pelvis": (0,  0.00,      0.00 * s)}),
        (44, htp_u_launch,        {"Pelvis": (0,  0.00,      0.28 * s)}),
        (58, htp_u_apex,          {"Pelvis": (0,  0.00,      0.48 * s)}),
        (72, htp_u_apex,          {"Pelvis": (0,  0.00,      0.55 * s)}),
    ])

    return clips_meta


WEARABLE_MESH_NAMES = [
    "Wear_Platebody",
    "Wear_Chainbody",
    "Wear_Dhide",
    "Wear_RobeTop",
    "Wear_TorsoVest",
    "Wear_TorsoShirt",
    "Wear_TorsoJerkin",
    "Wear_Platelegs",
    "Wear_LegsFlared",
    "Wear_LegsBreeches",
    "Wear_LegsSkirt",
    "Wear_RobeBottom",
    "Wear_BootsFancy",
    "Wear_BootsFighting",
    "Wear_CapeClassic",
    "Wear_CapeSkill",
    "Wear_CapeFire",
]


def build_human_wearable_meshes(arm_obj, scale=1.0):
    """
    Build ALL 17 true armature-skinned AAA HDOS wearable sub-meshes directly on HumanRig (25 bones, 47 clips!):
      Torso (7): Wear_Platebody, Wear_Chainbody, Wear_Dhide, Wear_RobeTop,
                 Wear_TorsoVest, Wear_TorsoShirt, Wear_TorsoJerkin
      Legs  (5): Wear_Platelegs, Wear_LegsFlared, Wear_LegsBreeches, Wear_LegsSkirt, Wear_RobeBottom
      Feet  (2): Wear_BootsFancy, Wear_BootsFighting
      Capes (3): Wear_CapeClassic, Wear_CapeSkill, Wear_CapeFire (multi-bone Chest->Cape_Back->Cape_Mid->Cape_Hem!)
    Strict non-crossing nesting guarantees ZERO waist/hip seam clipping across ALL torso x leg combinations,
    ZERO legs poking through skirts/robes, ZERO cape-back/leg clipping, and strictly <= 4 joints per vertex!
    """
    s = scale
    sw = 0.214
    hip_w = 0.158
    waist_w = 0.148
    chest_w = 0.240
    objs = {}

    def wear_mat(name, pbr="matte", emissive_hex=None):
        return make_hdos_material(f"Mat_{name}", pbr=pbr, base_tint_hex="#FFFFFF", emissive_hex=emissive_hex)

    def add_full_sleeves(mb, c_upper, c_lower=None, c_cuff=None, r_scale=1.06, checkered_upper=None, bell_cuff=False, elbow_couter=None, cuff_trim=None, arm_rings=None):
        """Build articulated full-length sleeves skinned across Chest/Shoulder/UpperArm/Forearm/Hand."""
        c_lo = c_lower or c_upper
        c_cf = c_cuff or c_lo
        for side, sx in (("L", 1.0), ("R", -1.0)):
            sh_b, ua_b, fa_b, ha_b = f"Shoulder_{side}", f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
            if bell_cuff:
                # Dramatic flowing wizard/monk bell-sleeves widening gracefully toward double-trimmed arcane cuff!
                pts = [
                    ((sx * (sw - 0.042) * s,  0.000,      1.392 * s), 0.064 * s, 0.064 * s, {"Chest": 0.65, sh_b: 0.35}),
                    ((sx * (sw - 0.002) * s,  0.002 * s,  1.356 * s), 0.069 * s, 0.067 * s, {"Chest": 0.25, sh_b: 0.35, ua_b: 0.40}),
                    ((sx * (sw + 0.012) * s,  0.006 * s,  1.285 * s), 0.065 * s, 0.063 * s, {sh_b: 0.10, ua_b: 0.90}),
                    ((sx * (sw + 0.018) * s,  0.010 * s,  1.205 * s), 0.063 * s, 0.063 * s, {ua_b: 1.0}),
                    ((sx * (sw + 0.025) * s,  0.015 * s,  1.120 * s), 0.059 * s, 0.061 * s, {ua_b: 0.50, fa_b: 0.50}),
                    ((sx * (sw + 0.029) * s,  0.004 * s,  1.020 * s), 0.072 * s, 0.074 * s, {fa_b: 1.0}),
                    ((sx * (sw + 0.033) * s, -0.011 * s,  0.942 * s), 0.084 * s, 0.088 * s, {fa_b: 0.92, ha_b: 0.08}),
                    ((sx * (sw + 0.035) * s, -0.018 * s,  0.902 * s), 0.089 * s, 0.093 * s, {fa_b: 0.85, ha_b: 0.15}),
                    ((sx * (sw + 0.036) * s, -0.023 * s,  0.874 * s), 0.093 * s, 0.097 * s, {fa_b: 0.80, ha_b: 0.20}),
                    # Inner tucked cuff closing cleanly around wrist so no hollow sleeve gap shows!
                    ((sx * (sw + 0.035) * s, -0.018 * s,  0.892 * s), 0.038 * s, 0.038 * s, {fa_b: 0.75, ha_b: 0.25}),
                ]
                mb.add_limb(
                    pts, color=c_upper,
                    ring_colors=[c_upper, c_upper, c_upper, c_upper, c_upper, c_cf, c_upper, c_cf, "#707070"],
                    n_sides=14, cap_start=True, cap_end=True, smooth=True,
                )
            elif checkered_upper is not None:
                # Chainbody hauberk: high-detail checkered mail down past elbow + quilted gambeson forearm + buckled leather bracer!
                mb.add_limb([
                    ((sx * (sw - 0.042) * s,  0.000,      1.392 * s), 0.065 * s, 0.065 * s, {"Chest": 0.65, sh_b: 0.35}),
                    ((sx * (sw - 0.002) * s,  0.002 * s,  1.356 * s), 0.071 * s, 0.069 * s, {"Chest": 0.25, sh_b: 0.35, ua_b: 0.40}),
                    ((sx * (sw + 0.010) * s,  0.005 * s,  1.300 * s), 0.068 * s, 0.066 * s, {sh_b: 0.12, ua_b: 0.88}),
                    ((sx * (sw + 0.016) * s,  0.009 * s,  1.235 * s), 0.066 * s, 0.064 * s, {ua_b: 1.0}),
                    ((sx * (sw + 0.021) * s,  0.012 * s,  1.170 * s), 0.064 * s, 0.062 * s, {ua_b: 0.88, fa_b: 0.12}),
                    ((sx * (sw + 0.025) * s,  0.015 * s,  1.115 * s), 0.061 * s, 0.061 * s, {ua_b: 0.55, fa_b: 0.45}),
                    ((sx * (sw + 0.028) * s,  0.009 * s,  1.062 * s), 0.062 * s, 0.062 * s, {ua_b: 0.15, fa_b: 0.85}),
                ], color=c_upper, checkered_color=checkered_upper, n_sides=14, cap_start=True, cap_end=True, smooth=True)
                mb.add_limb([
                    ((sx * (sw + 0.027) * s,  0.011 * s,  1.085 * s), 0.053 * s, 0.051 * s, {ua_b: 0.25, fa_b: 0.75}),
                    ((sx * (sw + 0.029) * s,  0.006 * s,  1.025 * s), 0.053 * s, 0.051 * s, {fa_b: 1.0}),
                    ((sx * (sw + 0.032) * s, -0.007 * s,  0.955 * s), 0.047 * s, 0.045 * s, {fa_b: 0.92, ha_b: 0.08}),
                    ((sx * (sw + 0.035) * s, -0.020 * s,  0.872 * s), 0.040 * s, 0.038 * s, {fa_b: 0.75, ha_b: 0.25}),
                ], color=c_lo, ring_colors=[c_lo, c_cf, c_cf], n_sides=12, cap_start=True, cap_end=True, smooth=True)
                # Buckled leather forearm bracer straps
                for bz, by in ((0.950, -0.008), (0.900, -0.016)):
                    mb.add_loft([
                        {"c": (sx * (sw + 0.033) * s, by * s, (bz - 0.011) * s), "rx": 0.049 * s, "ry": 0.047 * s, "n": 10, "w": {fa_b: 0.88, ha_b: 0.12}},
                        {"c": (sx * (sw + 0.033) * s, by * s, (bz + 0.011) * s), "rx": 0.049 * s, "ry": 0.047 * s, "n": 10, "w": {fa_b: 0.88, ha_b: 0.12}},
                    ], color="#6E6E6E", cap_bottom=True, cap_top=True, smooth=False)
            else:
                # Articulated full armor / tunic / d'hide / jerkin sleeves
                rs = r_scale
                mb.add_limb([
                    ((sx * (sw - 0.042) * s,  0.000,      1.392 * s), 0.062 * rs * s, 0.062 * rs * s, {"Chest": 0.65, sh_b: 0.35}),
                    ((sx * (sw - 0.004) * s,  0.002 * s,  1.356 * s), 0.067 * rs * s, 0.065 * rs * s, {"Chest": 0.25, sh_b: 0.35, ua_b: 0.40}),
                    ((sx * (sw + 0.011) * s,  0.006 * s,  1.292 * s), 0.063 * rs * s, 0.061 * rs * s, {sh_b: 0.10, ua_b: 0.90}),
                    ((sx * (sw + 0.018) * s,  0.010 * s,  1.210 * s), 0.060 * rs * s, 0.059 * rs * s, {ua_b: 1.0}),
                    ((sx * (sw + 0.025) * s,  0.015 * s,  1.120 * s), 0.051 * rs * s, 0.052 * rs * s, {ua_b: 0.50, fa_b: 0.50}),
                    ((sx * (sw + 0.029) * s,  0.006 * s,  1.035 * s), 0.055 * rs * s, 0.053 * rs * s, {fa_b: 1.0}),
                    ((sx * (sw + 0.033) * s, -0.010 * s,  0.940 * s), 0.046 * rs * s, 0.044 * rs * s, {fa_b: 0.90, ha_b: 0.10}),
                    ((sx * (sw + 0.035) * s, -0.020 * s,  0.872 * s), 0.041 * rs * s, 0.039 * rs * s, {fa_b: 0.75, ha_b: 0.25}),
                ], color=c_upper, ring_colors=[c_upper, c_upper, c_upper, c_upper, c_lo, c_lo, c_cf], n_sides=14, cap_start=True, cap_end=True, smooth=True)
                if arm_rings is not None:
                    # Raised rerebrace upper-arm reinforcement ridge
                    mb.add_loft([
                        {"c": (sx * (sw + 0.018) * s, 0.010 * s, 1.200 * s), "rx": 0.066 * s, "ry": 0.065 * s, "n": 12, "w": {ua_b: 1.0}},
                        {"c": (sx * (sw + 0.017) * s, 0.009 * s, 1.232 * s), "rx": 0.068 * s, "ry": 0.067 * s, "n": 12, "w": {ua_b: 1.0}},
                    ], color=arm_rings, cap_bottom=True, cap_top=True, smooth=False)
                if elbow_couter is not None:
                    # Sculpted Gothic pointed elbow couter + fan wing!
                    cw = {ua_b: 0.50, fa_b: 0.50}
                    mb.add_lobe(
                        (sx * (sw + 0.034) * s, 0.032 * s, 1.120 * s),
                        (0.056 * s, 0.054 * s, 0.052 * s),
                        color=elbow_couter, weights=cw, subdiv=2, smooth=False,
                    )
                    mb.add_wedge(
                        (sx * (sw + 0.062) * s, 0.014 * s, 1.120 * s),
                        (0.024 * s, 0.072 * s, 0.068 * s),
                        taper_top=(0.65, 0.65), color=c_cf, weights=cw,
                        rot_euler=(0, sx * math.radians(15), 0), smooth=False,
                    )
                if cuff_trim is not None:
                    # Flared articulated vambrace / bracer cuff w/ raised rim
                    mb.add_loft([
                        {"c": (sx * (sw + 0.035) * s, -0.018 * s, 0.876 * s), "rx": 0.045 * s, "ry": 0.043 * s, "n": 12, "w": {fa_b: 0.80, ha_b: 0.20}},
                        {"c": (sx * (sw + 0.034) * s, -0.012 * s, 0.916 * s), "rx": 0.049 * s, "ry": 0.047 * s, "n": 12, "w": {fa_b: 0.92, ha_b: 0.08}},
                        {"c": (sx * (sw + 0.032) * s, -0.004 * s, 0.962 * s), "rx": 0.055 * s, "ry": 0.053 * s, "n": 12, "w": {fa_b: 1.0}},
                    ], color=c_cf if cuff_trim is True else cuff_trim, cap_bottom=True, cap_top=True, smooth=False)

    def make_skirt_vert_weights(pelvis_w, thigh_w, shin_w, spread=0.115):
        """Per-vertex lateral-split L/R weight function (strictly <= 4 joints per vertex -> zero leg poke-through!)."""
        def w_fn(p):
            u = max(-1.0, min(1.0, p[0] / (spread * s)))
            lf = 0.5 + 0.5 * (u * (1.5 - 0.5 * u * u))
            rf = 1.0 - lf
            d = {}
            if pelvis_w > 1e-4:
                d["Pelvis"] = pelvis_w
            if thigh_w > 1e-4:
                if lf > 1e-4:
                    d["Thigh_L"] = thigh_w * lf
                if rf > 1e-4:
                    d["Thigh_R"] = thigh_w * rf
            if shin_w > 1e-4:
                if lf > 1e-4:
                    d["Shin_L"] = shin_w * lf
                if rf > 1e-4:
                    d["Shin_R"] = shin_w * rf
            return d
        return w_fn

    def cape_skin_weights(z_world):
        """Smooth 2-bone cloth skinning chain (Chest -> Cape_Back -> Cape_Mid -> Cape_Hem, strictly <= 2 bones/vert!)."""
        z = z_world / s
        if z >= 1.40:
            return {"Chest": 0.72, "Cape_Back": 0.28}
        if z >= 1.24:
            t = (1.40 - z) / 0.16
            return {"Chest": round(0.72 * (1.0 - t), 4), "Cape_Back": round(0.28 + 0.72 * t, 4)}
        if z >= 1.00:
            t = (1.24 - z) / 0.24
            w_mid = 0.65 * t
            return {"Cape_Back": round(1.0 - w_mid, 4), "Cape_Mid": round(w_mid, 4)}
        if z >= 0.80:
            t = (1.00 - z) / 0.20
            w_back = 0.35 * (1.0 - t)
            return {"Cape_Back": round(w_back, 4), "Cape_Mid": round(1.0 - w_back, 4)}
        if z >= 0.54:
            t = (0.80 - z) / 0.26
            w_hem = 0.85 * t
            return {"Cape_Mid": round(1.0 - w_hem, 4), "Cape_Hem": round(w_hem, 4)}
        t = min(1.0, (0.54 - z) / 0.14)
        w_mid = 0.15 * (1.0 - t)
        if w_mid < 0.01:
            return {"Cape_Hem": 1.0}
        return {"Cape_Mid": round(w_mid, 4), "Cape_Hem": round(1.0 - w_mid, 4)}

    # ------------------------------------------------------------------
    # 1. Wear_Platebody (AAA Metal PBR, beveled Gothic cuirass + 3-tier pauldrons + besagews + groin tassets + winged couters!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_Platebody")
    c_m, c_hi, c_lo, c_dk = "#F2F2F2", "#FFFFFF", "#B8B8B8", "#888888"
    mb.add_loft([
        {"c": (0,  0.000,      0.845 * s), "rx": 0.202 * s, "ry": 0.128 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}, "back_y": 0.98},
        {"c": (0,  0.000,      0.915 * s), "rx": 0.189 * s, "ry": 0.119 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.72, "Spine": 0.28}},
        {"c": (0,  0.000,      0.988 * s), "rx": 0.168 * s, "ry": 0.108 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.25, "Spine": 0.75}},
        {"c": (0, -0.004 * s,  1.065 * s), "rx": 0.185 * s, "ry": 0.115 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 0.80, "Chest": 0.20}, "keel_front": 0.016 * s},
        {"c": (0, -0.008 * s,  1.225 * s), "rx": 0.234 * s, "ry": 0.133 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 0.22, "Chest": 0.78}, "keel_front": 0.032 * s},
        {"c": (0, -0.008 * s,  1.358 * s), "rx": 0.260 * s, "ry": 0.137 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 1.0}, "keel_front": 0.036 * s},
        {"c": (0,  0.000,      1.442 * s), "rx": 0.186 * s, "ry": 0.108 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 0.88, "Neck": 0.12}},
    ], color=c_m, ring_colors=[c_lo, c_m, c_dk, c_m, c_hi, c_hi], cap_bottom=True, cap_top=True, smooth=True)
    # Sharp raised central breastplate spine ridge & V-pectoral chevron bevel ribs!
    mb.add_limb([
        ((0.0, -0.116 * s, 1.040 * s), 0.014 * s, 0.016 * s, {"Spine": 0.85, "Chest": 0.15}),
        ((0.0, -0.158 * s, 1.225 * s), 0.016 * s, 0.020 * s, {"Spine": 0.22, "Chest": 0.78}),
        ((0.0, -0.168 * s, 1.358 * s), 0.016 * s, 0.020 * s, {"Chest": 1.0}),
        ((0.0, -0.122 * s, 1.428 * s), 0.012 * s, 0.014 * s, {"Chest": 0.88, "Neck": 0.12}),
    ], color=c_hi, n_sides=6, smooth=False)
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.016 * s, -0.160 * s, 1.245 * s), 0.011 * s, 0.010 * s, {"Spine": 0.20, "Chest": 0.80}),
            ((sx * 0.118 * s, -0.144 * s, 1.305 * s), 0.011 * s, 0.010 * s, {"Chest": 1.0}),
            ((sx * 0.188 * s, -0.104 * s, 1.368 * s), 0.010 * s, 0.009 * s, {"Chest": 0.90, f"Shoulder_{'L' if sx > 0 else 'R'}": 0.10}),
        ], color=c_lo, n_sides=6, smooth=False)
    # High rolled-rim armored gorget collar + front studs
    mb.add_loft([
        {"c": (0,  0.002 * s, 1.425 * s), "rx": 0.112 * s, "ry": 0.094 * s, "n": 14, "w": {"Chest": 0.80, "Neck": 0.20}},
        {"c": (0,  0.004 * s, 1.466 * s), "rx": 0.098 * s, "ry": 0.084 * s, "n": 14, "w": {"Chest": 0.45, "Neck": 0.55}},
        {"c": (0,  0.004 * s, 1.476 * s), "rx": 0.104 * s, "ry": 0.088 * s, "n": 14, "w": {"Chest": 0.40, "Neck": 0.60}},
    ], color=c_lo, ring_colors=[c_lo, c_hi], cap_bottom=False, cap_top=True, smooth=False)
    # Sculpted heavy waist armor belt + ornate framed buckle + 3 articulated groin/hip tasset armor plates!
    mb.add_loft([
        {"c": (0, 0.0, 0.962 * s), "rx": 0.178 * s, "ry": 0.117 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.40, "Spine": 0.60}},
        {"c": (0, 0.0, 1.022 * s), "rx": 0.178 * s, "ry": 0.117 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.20, "Spine": 0.80}},
    ], color=c_dk, cap_bottom=True, cap_top=True, smooth=False)
    mb.add_wedge((0.0, -0.123 * s, 0.992 * s), (0.068 * s, 0.026 * s, 0.058 * s), taper_top=(0.92, 0.88), color=c_hi, weights={"Pelvis": 0.30, "Spine": 0.70}, smooth=False)
    mb.add_wedge((0.0, -0.132 * s, 0.992 * s), (0.036 * s, 0.014 * s, 0.032 * s), taper_top=(0.94, 0.90), color=c_dk, weights={"Pelvis": 0.30, "Spine": 0.70}, smooth=False)
    # Center + twin angled hip tassets nested cleanly over lower fauld!
    mb.add_wedge((0.0, -0.130 * s, 0.865 * s), (0.095 * s, 0.026 * s, 0.132 * s), taper_top=(1.15, 0.88), color=c_hi, weights={"Pelvis": 1.0}, rot_euler=(math.radians(-10), 0, 0), smooth=False)
    for sx in (-1.0, 1.0):
        mb.add_wedge(
            (sx * 0.145 * s, -0.072 * s, 0.868 * s), (0.096 * s, 0.030 * s, 0.128 * s),
            taper_top=(1.08, 0.88), color=c_m, weights={"Pelvis": 1.0},
            rot_euler=(math.radians(-8), sx * math.radians(10), sx * math.radians(-38)), smooth=False,
        )
    # 3-Tier Layered Articulated Gothic Shoulder Pauldrons w/ rolled outer rim + round besagew armpit guards!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        pw = {"Chest": 0.25, f"Shoulder_{side}": 0.55, f"UpperArm_{side}": 0.20}
        # Main domed upper pauldron plate
        mb.add_wedge(
            (sx * 0.244 * s, 0.0, 1.416 * s), (0.142 * s, 0.172 * s, 0.096 * s),
            taper_top=(0.66, 0.70), color=c_hi, weights=pw, rot_euler=(0, sx * math.radians(24), 0), smooth=False,
        )
        # Raised haute-piece neck-guard crest ridge on inner pauldron shoulder
        mb.add_wedge(
            (sx * 0.194 * s, 0.0, 1.454 * s), (0.024 * s, 0.138 * s, 0.044 * s),
            taper_top=(0.55, 0.82), color=c_hi, weights=pw, rot_euler=(0, sx * math.radians(-10), 0), smooth=False,
        )
        # Middle overlapping articulation lame
        mb.add_wedge(
            (sx * 0.264 * s, 0.0, 1.364 * s), (0.146 * s, 0.174 * s, 0.032 * s),
            taper_top=(0.94, 0.94), color=c_m, weights=pw, rot_euler=(0, sx * math.radians(26), 0), smooth=False,
        )
        # Lower rolled edge lame
        mb.add_wedge(
            (sx * 0.276 * s, 0.0, 1.326 * s), (0.140 * s, 0.166 * s, 0.024 * s),
            taper_top=(0.96, 0.96), color=c_lo, weights=pw, rot_euler=(0, sx * math.radians(28), 0), smooth=False,
        )
        # Sculpted flush front besagew hinge plate guarding shoulder seam
        mb.add_lobe((sx * 0.198 * s, -0.095 * s, 1.356 * s), (0.032 * s, 0.014 * s, 0.036 * s), color=c_hi, weights=pw, subdiv=1, smooth=False)
    add_full_sleeves(mb, c_m, c_lower=c_m, c_cuff=c_lo, r_scale=1.10, elbow_couter=c_hi, cuff_trim=c_lo, arm_rings=c_hi)
    objs["Wear_Platebody"] = mb.finalize(wear_mat("Wear_Platebody", pbr="metal"), arm_obj)

    # ------------------------------------------------------------------
    # 2. Wear_Chainbody (AAA Metal PBR, refined subtle-weave 16-sided chainmail hauberk + flush contour straps + sword belt + gambeson bracers!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_Chainbody")
    c_ch, c_ch_alt, c_gamb, c_lth, c_bkl = "#F2F2F2", "#E4E4E4", "#B8B8B8", "#929292", "#FAFAFA"
    mb.add_loft([
        {"c": (0,  0.000,      0.838 * s), "rx": 0.200 * s, "ry": 0.125 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}, "back_y": 0.98},
        {"c": (0,  0.000,      0.885 * s), "rx": 0.193 * s, "ry": 0.120 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.85, "Spine": 0.15}},
        {"c": (0,  0.000,      0.935 * s), "rx": 0.182 * s, "ry": 0.114 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.60, "Spine": 0.40}},
        {"c": (0,  0.000,      0.990 * s), "rx": 0.164 * s, "ry": 0.104 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.25, "Spine": 0.75}},
        {"c": (0, -0.004 * s,  1.065 * s), "rx": 0.177 * s, "ry": 0.109 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 0.80, "Chest": 0.20}},
        {"c": (0, -0.005 * s,  1.150 * s), "rx": 0.200 * s, "ry": 0.118 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 0.45, "Chest": 0.55}},
        {"c": (0, -0.006 * s,  1.235 * s), "rx": 0.223 * s, "ry": 0.127 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 0.18, "Chest": 0.82}},
        {"c": (0, -0.006 * s,  1.310 * s), "rx": 0.240 * s, "ry": 0.130 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 1.0}},
        {"c": (0, -0.005 * s,  1.368 * s), "rx": 0.246 * s, "ry": 0.130 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 1.0}},
        {"c": (0,  0.000,      1.442 * s), "rx": 0.174 * s, "ry": 0.102 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 0.88, "Neck": 0.12}},
    ], color=c_ch, checkered_color=c_ch_alt, cap_bottom=True, cap_top=True, smooth=True)
    # Leather collar trim + flush contour-hugging shoulder straps (11-pt exact hull arc, ZERO chest/collarbone poke-through!)
    mb.add_loft([
        {"c": (0, 0.002 * s, 1.425 * s), "rx": 0.106 * s, "ry": 0.090 * s, "n": 14, "w": {"Chest": 0.80, "Neck": 0.20}},
        {"c": (0, 0.004 * s, 1.460 * s), "rx": 0.088 * s, "ry": 0.076 * s, "n": 14, "w": {"Chest": 0.45, "Neck": 0.55}},
    ], color=c_lth, cap_bottom=False, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.128 * s, -0.124 * s, 1.338 * s), 0.019 * s, 0.007 * s, {"Chest": 1.0}),
            ((sx * 0.128 * s, -0.125 * s, 1.368 * s), 0.020 * s, 0.007 * s, {"Chest": 1.0}),
            ((sx * 0.125 * s, -0.102 * s, 1.404 * s), 0.020 * s, 0.007 * s, {"Chest": 1.0}),
            ((sx * 0.121 * s, -0.081 * s, 1.438 * s), 0.020 * s, 0.007 * s, {"Chest": 1.0}),
            ((sx * 0.120 * s, -0.036 * s, 1.448 * s), 0.020 * s, 0.007 * s, {"Chest": 1.0}),
            ((sx * 0.120 * s,  0.000,     1.450 * s), 0.020 * s, 0.007 * s, {"Chest": 1.0}),
            ((sx * 0.120 * s,  0.036 * s, 1.448 * s), 0.020 * s, 0.007 * s, {"Chest": 1.0}),
            ((sx * 0.121 * s,  0.081 * s, 1.438 * s), 0.020 * s, 0.007 * s, {"Chest": 1.0}),
            ((sx * 0.125 * s,  0.097 * s, 1.404 * s), 0.020 * s, 0.007 * s, {"Chest": 1.0}),
            ((sx * 0.128 * s,  0.115 * s, 1.368 * s), 0.020 * s, 0.007 * s, {"Chest": 1.0}),
            ((sx * 0.128 * s,  0.114 * s, 1.338 * s), 0.019 * s, 0.007 * s, {"Chest": 1.0}),
        ], color=c_lth, n_sides=6, smooth=False)
        mb.add_wedge(
            (sx * 0.128 * s, -0.128 * s, 1.356 * s), (0.030 * s, 0.010 * s, 0.022 * s),
            taper_top=(0.94, 0.94), color=c_bkl, weights={"Chest": 1.0}, smooth=False,
        )
    # Heavy leather sword-belt cinching chain hauberk w/ framed buckle & flush keeper loops (ZERO protruding tab over lower skirt!)
    mb.add_loft([
        {"c": (0, 0.0, 0.962 * s), "rx": 0.176 * s, "ry": 0.114 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.40, "Spine": 0.60}},
        {"c": (0, 0.0, 1.026 * s), "rx": 0.176 * s, "ry": 0.114 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.20, "Spine": 0.80}},
    ], color=c_lth, cap_bottom=True, cap_top=True, smooth=False)
    mb.add_wedge((0.0, -0.120 * s, 0.994 * s), (0.060 * s, 0.018 * s, 0.054 * s), taper_top=(0.92, 0.90), color=c_bkl, weights={"Pelvis": 0.30, "Spine": 0.70}, smooth=False)
    mb.add_wedge((0.0, -0.126 * s, 0.994 * s), (0.030 * s, 0.010 * s, 0.028 * s), taper_top=(0.94, 0.92), color=c_lth, weights={"Pelvis": 0.30, "Spine": 0.70}, smooth=False)
    for sx in (-1.0, 1.0):
        mb.add_wedge(
            (sx * 0.062 * s, -0.109 * s, 0.994 * s), (0.012 * s, 0.016 * s, 0.068 * s),
            taper_top=(0.95, 0.95), color=c_bkl, weights={"Pelvis": 0.30, "Spine": 0.70}, smooth=False,
        )
    add_full_sleeves(mb, c_ch, c_lower=c_gamb, c_cuff="#969696", checkered_upper=c_ch_alt)
    objs["Wear_Chainbody"] = mb.finalize(wear_mat("Wear_Chainbody", pbr="metal"), arm_obj)

    # ------------------------------------------------------------------
    # 3. Wear_Dhide (AAA Matte PBR, sculpted layered ranger dragonhide cuirass + studded straps + 3 pouches + shoulder cops!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_Dhide")
    c_dh, c_dh_hi, c_strap, c_stud = "#F0F0F0", "#FFFFFF", "#7C7870", "#FFFFFF"
    mb.add_loft([
        {"c": (0,  0.000,      0.845 * s), "rx": 0.198 * s, "ry": 0.124 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}, "back_y": 0.98},
        {"c": (0,  0.000,      0.915 * s), "rx": 0.186 * s, "ry": 0.116 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.72, "Spine": 0.28}},
        {"c": (0,  0.000,      0.990 * s), "rx": 0.164 * s, "ry": 0.104 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.25, "Spine": 0.75}},
        {"c": (0, -0.004 * s,  1.065 * s), "rx": 0.178 * s, "ry": 0.110 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 0.80, "Chest": 0.20}},
        {"c": (0, -0.006 * s,  1.225 * s), "rx": 0.223 * s, "ry": 0.128 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 0.22, "Chest": 0.78}, "keel_front": 0.016 * s},
        {"c": (0, -0.006 * s,  1.358 * s), "rx": 0.249 * s, "ry": 0.132 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 1.0}, "keel_front": 0.018 * s},
        {"c": (0,  0.000,      1.440 * s), "rx": 0.176 * s, "ry": 0.104 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 0.88, "Neck": 0.12}},
    ], color=c_dh, ring_colors=[c_strap, c_dh, c_strap, c_dh, c_dh_hi, c_strap], cap_bottom=True, cap_top=True, smooth=True)
    # Sculpted overlapping chevron stitched leather breast-panels + waist ranger utility belt + 3 pouches!
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.012 * s, -0.146 * s, 1.240 * s), 0.012 * s, 0.009 * s, {"Spine": 0.25, "Chest": 0.75}),
            ((sx * 0.108 * s, -0.136 * s, 1.315 * s), 0.012 * s, 0.009 * s, {"Chest": 1.0}),
            ((sx * 0.168 * s, -0.102 * s, 1.380 * s), 0.012 * s, 0.009 * s, {"Chest": 0.90, f"Shoulder_{'L' if sx > 0 else 'R'}": 0.10}),
        ], color=c_strap, n_sides=6, smooth=False)
        # Reinforced studded leather shoulder cops
        pw = {"Chest": 0.30, f"Shoulder_{'L' if sx > 0 else 'R'}": 0.50, f"UpperArm_{'L' if sx > 0 else 'R'}": 0.20}
        mb.add_wedge(
            (sx * 0.238 * s, 0.0, 1.396 * s), (0.118 * s, 0.148 * s, 0.072 * s),
            taper_top=(0.74, 0.78), color=c_dh_hi, weights=pw, rot_euler=(0, sx * math.radians(24), 0), smooth=False,
        )
        mb.add_lobe((sx * 0.246 * s, -0.044 * s, 1.392 * s), (0.014 * s, 0.014 * s, 0.014 * s), color=c_stud, weights=pw, subdiv=1, smooth=False)
        mb.add_lobe((sx * 0.246 * s,  0.044 * s, 1.392 * s), (0.014 * s, 0.014 * s, 0.014 * s), color=c_stud, weights=pw, subdiv=1, smooth=False)
        # Sculpted leather ranger belt pouches on hips
        mb.add_wedge(
            (sx * 0.162 * s, -0.068 * s, 0.962 * s), (0.058 * s, 0.044 * s, 0.076 * s),
            taper_top=(0.88, 0.88), color=c_strap, weights={"Pelvis": 0.60, "Spine": 0.40},
            rot_euler=(0, 0, sx * math.radians(-55)), smooth=False,
        )
    # Contoured diagonal ranger chest bandolier strap + brass chest buckle + metallic studs
    mb.add_limb([
        (( 0.150 * s, -0.108 * s, 1.425 * s), 0.023 * s, 0.013 * s, {"Chest": 1.0}),
        (( 0.080 * s, -0.148 * s, 1.340 * s), 0.023 * s, 0.013 * s, {"Chest": 0.85, "Spine": 0.15}),
        (( 0.000,     -0.152 * s, 1.235 * s), 0.023 * s, 0.013 * s, {"Chest": 0.55, "Spine": 0.45}),
        ((-0.085 * s, -0.136 * s, 1.115 * s), 0.023 * s, 0.013 * s, {"Spine": 0.85, "Pelvis": 0.15}),
        ((-0.148 * s, -0.108 * s, 1.000 * s), 0.023 * s, 0.013 * s, {"Spine": 0.65, "Pelvis": 0.35}),
    ], color=c_strap, n_sides=6, smooth=False)
    mb.add_wedge((0.042 * s, -0.156 * s, 1.292 * s), (0.044 * s, 0.018 * s, 0.042 * s), taper_top=(0.92, 0.92), color=c_stud, weights={"Chest": 0.78, "Spine": 0.22}, rot_euler=(0, math.radians(-38), 0), smooth=False)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.104 * s, -0.146 * s, 1.310 * s), (0.013 * s, 0.011 * s, 0.013 * s), color=c_stud, weights={"Chest": 1.0}, subdiv=1, smooth=False)
        mb.add_lobe((sx * 0.096 * s, -0.136 * s, 1.160 * s), (0.013 * s, 0.011 * s, 0.013 * s), color=c_stud, weights={"Spine": 0.45, "Chest": 0.55}, subdiv=1, smooth=False)
    add_full_sleeves(mb, c_dh, c_lower="#DCDCDC", c_cuff=c_strap, r_scale=1.05, cuff_trim=c_strap)
    objs["Wear_Dhide"] = mb.finalize(wear_mat("Wear_Dhide", pbr="matte"), arm_obj)

    # ------------------------------------------------------------------
    # 4. Wear_RobeTop (AAA Matte PBR, wizard/monk robe bodice + shoulder mantle + arcane clasp + waist stole + flared bell-sleeves!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_RobeTop")
    c_rb, c_rt, c_rhi = "#F2F2F2", "#B2B2B2", "#FFFFFF"
    mb.add_loft([
        {"c": (0,  0.000,      0.840 * s), "rx": 0.204 * s, "ry": 0.128 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}, "back_y": 0.98},
        {"c": (0,  0.000,      0.915 * s), "rx": 0.190 * s, "ry": 0.120 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.72, "Spine": 0.28}},
        {"c": (0,  0.000,      0.990 * s), "rx": 0.168 * s, "ry": 0.108 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.25, "Spine": 0.75}},
        {"c": (0, -0.004 * s,  1.065 * s), "rx": 0.184 * s, "ry": 0.114 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 0.80, "Chest": 0.20}},
        {"c": (0, -0.006 * s,  1.230 * s), "rx": 0.228 * s, "ry": 0.132 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 0.22, "Chest": 0.78}},
        {"c": (0, -0.004 * s,  1.365 * s), "rx": 0.252 * s, "ry": 0.136 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 1.0}},
        {"c": (0,  0.002 * s,  1.448 * s), "rx": 0.178 * s, "ry": 0.106 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 0.88, "Neck": 0.12}},
    ], color=c_rb, ring_colors=[c_rt, c_rb, c_rt, c_rb, c_rb, c_rt], cap_bottom=True, cap_top=True, smooth=True)
    # Draped wizard shoulder mantle collar + ornate V-lapels + arcane central brooch clasp!
    mb.add_loft([
        {"c": (0, 0.002 * s, 1.385 * s), "rx": 0.254 * s, "ry": 0.144 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 1.0}},
        {"c": (0, 0.002 * s, 1.435 * s), "rx": 0.202 * s, "ry": 0.118 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 0.90, "Neck": 0.10}},
        {"c": (0, 0.004 * s, 1.466 * s), "rx": 0.110 * s, "ry": 0.092 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 0.55, "Neck": 0.45}},
    ], color=c_rb, ring_colors=[c_rt, c_rb], cap_bottom=True, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.092 * s, -0.106 * s, 1.442 * s), 0.024 * s, 0.015 * s, {"Chest": 0.85, "Neck": 0.15}),
            ((sx * 0.056 * s, -0.148 * s, 1.352 * s), 0.025 * s, 0.015 * s, {"Chest": 1.0}),
            ((sx * 0.014 * s, -0.150 * s, 1.265 * s), 0.022 * s, 0.014 * s, {"Chest": 0.85, "Spine": 0.15}),
        ], color=c_rt, n_sides=6, smooth=False)
    mb.add_lobe((0.0, -0.156 * s, 1.292 * s), (0.028 * s, 0.016 * s, 0.032 * s), color=c_rhi, weights={"Chest": 0.92, "Spine": 0.08}, subdiv=2, smooth=False)
    # Cinched embroidered waist sash + twin hanging front stole sash tails (Pelvis-weighted cleanly proud of waist!)
    mb.add_loft([
        {"c": (0, 0.0, 0.956 * s), "rx": 0.180 * s, "ry": 0.118 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.40, "Spine": 0.60}},
        {"c": (0, 0.0, 1.030 * s), "rx": 0.180 * s, "ry": 0.118 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.20, "Spine": 0.80}},
    ], color=c_rt, cap_bottom=True, cap_top=True, smooth=True)
    for sx, tail_z in ((-1.0, 0.775), (1.0, 0.805)):
        mb.add_limb([
            ((sx * 0.044 * s, -0.122 * s, 0.985 * s), 0.024 * s, 0.012 * s, {"Pelvis": 0.65, "Spine": 0.35}),
            ((sx * 0.054 * s, -0.132 * s, 0.895 * s), 0.026 * s, 0.012 * s, {"Pelvis": 1.0}),
            ((sx * 0.060 * s, -0.138 * s, tail_z * s), 0.028 * s, 0.011 * s, {"Pelvis": 1.0}),
        ], color=c_rt, ring_colors=[c_rt, c_rhi], n_sides=6, smooth=False)
    add_full_sleeves(mb, c_rb, c_cuff=c_rt, bell_cuff=True)
    objs["Wear_RobeTop"] = mb.finalize(wear_mat("Wear_RobeTop", pbr="matte"), arm_obj)

    # ------------------------------------------------------------------
    # 5. Wear_TorsoVest (AAA Matte PBR, SLEEVELESS skinned tailored doublet vest — seamless shoulder yoke + welt pockets + 5 buttons + cinch tab!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_TorsoVest")
    c_v, c_vt, c_vb = "#F2F2F2", "#B8B8B8", "#FFFFFF"
    def vest_top_w(chest_base, sh_max):
        def w_fn(p):
            ax = abs(p[0])
            sh_t = max(0.0, min(1.0, (ax - 0.11 * s) / (0.09 * s)))
            sh_w = sh_max * sh_t
            if sh_w < 1e-4:
                return {"Chest": chest_base, "Neck": 1.0 - chest_base}
            sb = "Shoulder_L" if p[0] >= 0 else "Shoulder_R"
            rem = 1.0 - sh_w
            return {"Chest": rem * chest_base, "Neck": rem * (1.0 - chest_base), sb: sh_w}
        return w_fn
    mb.add_loft([
        {"c": (0,  0.000,      0.848 * s), "rx": 0.194 * s, "ry": 0.122 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 1.0}, "back_y": 0.98},
        {"c": (0,  0.000,      0.918 * s), "rx": 0.184 * s, "ry": 0.116 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.72, "Spine": 0.28}},
        {"c": (0,  0.000,      0.990 * s), "rx": 0.162 * s, "ry": 0.104 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.25, "Spine": 0.75}},
        {"c": (0, -0.004 * s,  1.065 * s), "rx": 0.174 * s, "ry": 0.108 * s, "n": 14, "rot": math.pi / 14, "w": {"Spine": 0.80, "Chest": 0.20}},
        {"c": (0, -0.007 * s,  1.225 * s), "rx": 0.220 * s, "ry": 0.124 * s, "n": 14, "rot": math.pi / 14, "w": {"Spine": 0.22, "Chest": 0.78}, "keel_front": 0.012 * s},
        {"c": (0, -0.007 * s,  1.358 * s), "rx": 0.236 * s, "ry": 0.128 * s, "n": 14, "rot": math.pi / 14, "w": vest_top_w(1.00, 0.22), "keel_front": 0.012 * s},
        {"c": (0, -0.002 * s,  1.412 * s), "rx": 0.220 * s, "ry": 0.120 * s, "n": 14, "rot": math.pi / 14, "w": vest_top_w(0.95, 0.42)},  # Seamless sculpted armhole-crown curve!
        {"c": (0,  0.000,      1.442 * s), "rx": 0.184 * s, "ry": 0.104 * s, "n": 14, "rot": math.pi / 14, "w": vest_top_w(0.90, 0.32)},
        {"c": (0,  0.003 * s,  1.464 * s), "rx": 0.126 * s, "ry": 0.084 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.78, "Neck": 0.22}},
        {"c": (0,  0.005 * s,  1.474 * s), "rx": 0.082 * s, "ry": 0.072 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.55, "Neck": 0.45}},
    ], color=c_v, ring_colors=[c_vt, c_v, c_v, c_v, c_v, c_v, c_v, c_v, c_vt], cap_bottom=True, cap_top=True, smooth=True)
    # Sculpted notched V-neck vest lapels + twin tailored waist welt pockets + rear waist cinch strap!
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.088 * s, -0.108 * s, 1.434 * s), 0.020 * s, 0.013 * s, {"Chest": 0.88, "Neck": 0.12}),
            ((sx * 0.056 * s, -0.148 * s, 1.356 * s), 0.023 * s, 0.014 * s, {"Chest": 1.0}),
            ((sx * 0.016 * s, -0.150 * s, 1.286 * s), 0.018 * s, 0.013 * s, {"Chest": 0.90, "Spine": 0.10}),
        ], color=c_vt, n_sides=6, smooth=False)
        mb.add_wedge(
            (sx * 0.095 * s, -0.105 * s, 0.935 * s), (0.064 * s, 0.016 * s, 0.020 * s),
            taper_top=(0.94, 0.90), color=c_vt, weights={"Pelvis": 0.65, "Spine": 0.35},
            rot_euler=(0, sx * math.radians(-8), sx * math.radians(-24)), smooth=False,
        )
    # Rear waist cinch tab + small metal adjuster buckle
    mb.add_wedge((0.0, 0.110 * s, 0.985 * s), (0.145 * s, 0.018 * s, 0.028 * s), taper_top=(0.94, 0.90), color=c_vt, weights={"Pelvis": 0.35, "Spine": 0.65}, smooth=False)
    mb.add_wedge((0.0, 0.118 * s, 0.985 * s), (0.032 * s, 0.012 * s, 0.034 * s), taper_top=(0.95, 0.95), color=c_vb, weights={"Pelvis": 0.35, "Spine": 0.65}, smooth=False)
    # Curved center placket & 5 proud faceted buttons skinned smoothly along Spine/Chest
    mb.add_limb([
        ((0.0, -0.118 * s, 0.905 * s), 0.016 * s, 0.011 * s, {"Pelvis": 0.72, "Spine": 0.28}),
        ((0.0, -0.110 * s, 0.995 * s), 0.016 * s, 0.011 * s, {"Pelvis": 0.25, "Spine": 0.75}),
        ((0.0, -0.136 * s, 1.190 * s), 0.016 * s, 0.011 * s, {"Spine": 0.35, "Chest": 0.65}),
        ((0.0, -0.148 * s, 1.300 * s), 0.016 * s, 0.011 * s, {"Chest": 1.0}),
    ], color=c_vt, n_sides=6, smooth=False)
    for by, bz, bw in (
        (-0.125, 0.920, {"Pelvis": 0.72, "Spine": 0.28}),
        (-0.121, 0.995, {"Pelvis": 0.25, "Spine": 0.75}),
        (-0.130, 1.085, {"Spine": 0.75, "Chest": 0.25}),
        (-0.147, 1.185, {"Spine": 0.35, "Chest": 0.65}),
        (-0.156, 1.280, {"Chest": 1.0}),
    ):
        mb.add_lobe((0.0, by * s, bz * s), (0.014 * s, 0.010 * s, 0.014 * s), color=c_vb, weights=bw, subdiv=1, smooth=False)
    objs["Wear_TorsoVest"] = mb.finalize(wear_mat("Wear_TorsoVest", pbr="matte"), arm_obj)

    # ------------------------------------------------------------------
    # 6. Wear_TorsoShirt (AAA Matte PBR, collared Renaissance linen shirt + 4 cross-laces w/ eyelets + bloused cuffed sleeves!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_TorsoShirt")
    c_sh, c_sh_f, c_sh_l = "#F4F4F4", "#C8C8C8", "#888888"
    mb.add_loft([
        {"c": (0,  0.000,      0.845 * s), "rx": 0.198 * s, "ry": 0.124 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}, "back_y": 0.98},
        {"c": (0,  0.000,      0.915 * s), "rx": 0.186 * s, "ry": 0.116 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.72, "Spine": 0.28}},
        {"c": (0,  0.000,      0.990 * s), "rx": 0.164 * s, "ry": 0.104 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.25, "Spine": 0.75}},
        {"c": (0, -0.004 * s,  1.065 * s), "rx": 0.178 * s, "ry": 0.108 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 0.80, "Chest": 0.20}},
        {"c": (0, -0.006 * s,  1.225 * s), "rx": 0.224 * s, "ry": 0.126 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 0.22, "Chest": 0.78}},
        {"c": (0, -0.006 * s,  1.358 * s), "rx": 0.246 * s, "ry": 0.130 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 1.0}},
        {"c": (0,  0.002 * s,  1.442 * s), "rx": 0.176 * s, "ry": 0.104 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 0.88, "Neck": 0.12}},
    ], color=c_sh, ring_colors=[c_sh_f, c_sh, c_sh_f, c_sh, c_sh, c_sh_f], cap_bottom=True, cap_top=True, smooth=True)
    # Sculpted raised neckband + folded winged collar lapels + corded chest placket w/ 4 X-cross laces & eyelets!
    mb.add_loft([
        {"c": (0, 0.005 * s, 1.425 * s), "rx": 0.104 * s, "ry": 0.088 * s, "n": 14, "w": {"Chest": 0.78, "Neck": 0.22}},
        {"c": (0, 0.008 * s, 1.464 * s), "rx": 0.092 * s, "ry": 0.080 * s, "n": 14, "w": {"Chest": 0.45, "Neck": 0.55}},
    ], color=c_sh_f, cap_bottom=False, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_wedge(
            (sx * 0.084 * s, -0.104 * s, 1.426 * s), (0.086 * s, 0.088 * s, 0.036 * s),
            taper_top=(0.76, 0.68), color=c_sh_f, weights={"Chest": 0.85, "Neck": 0.15},
            rot_euler=(math.radians(22), sx * math.radians(18), sx * math.radians(-20)), smooth=True,
        )
        # Vertical placket cord trim flanking the cross-laces
        mb.add_limb([
            ((sx * 0.030 * s, -0.140 * s, 1.215 * s), 0.008 * s, 0.008 * s, {"Spine": 0.22, "Chest": 0.78}),
            ((sx * 0.034 * s, -0.144 * s, 1.385 * s), 0.008 * s, 0.008 * s, {"Chest": 1.0}),
        ], color=c_sh_f, n_sides=6, smooth=False)
    for ly, lz in ((-0.140, 1.235), (-0.143, 1.285), (-0.145, 1.335), (-0.140, 1.382)):
        mb.add_wedge((0.0, ly * s, lz * s), (0.058 * s, 0.015 * s, 0.010 * s), taper_top=(0.95, 0.9), color=c_sh_l, weights={"Chest": 1.0}, rot_euler=(0, math.radians(18), 0), smooth=False)
        mb.add_wedge((0.0, ly * s, lz * s), (0.058 * s, 0.015 * s, 0.010 * s), taper_top=(0.95, 0.9), color=c_sh_l, weights={"Chest": 1.0}, rot_euler=(0, math.radians(-18), 0), smooth=False)
    add_full_sleeves(mb, "#FFFFFF", c_lower="#F8F8F8", c_cuff=c_sh_f, r_scale=1.07, cuff_trim=c_sh_f)
    objs["Wear_TorsoShirt"] = mb.finalize(wear_mat("Wear_TorsoShirt", pbr="matte"), arm_obj)

    # ------------------------------------------------------------------
    # 7. Wear_TorsoJerkin (AAA Matte PBR, belted adventurer jerkin + upturned collar + riveted baldric + chest/hip pouches + double shoulder caps!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_TorsoJerkin")
    c_jk, c_jkt, c_jkd, c_jkh = "#EBEBEB", "#B2B2B2", "#7C7C7C", "#FFFFFF"
    mb.add_loft([
        {"c": (0,  0.000,      0.845 * s), "rx": 0.200 * s, "ry": 0.126 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}, "back_y": 0.98},
        {"c": (0,  0.000,      0.915 * s), "rx": 0.188 * s, "ry": 0.118 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.72, "Spine": 0.28}},
        {"c": (0,  0.000,      0.990 * s), "rx": 0.166 * s, "ry": 0.106 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.25, "Spine": 0.75}},
        {"c": (0, -0.004 * s,  1.065 * s), "rx": 0.180 * s, "ry": 0.110 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 0.80, "Chest": 0.20}},
        {"c": (0, -0.007 * s,  1.225 * s), "rx": 0.226 * s, "ry": 0.128 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 0.22, "Chest": 0.78}, "keel_front": 0.012 * s},
        {"c": (0, -0.007 * s,  1.358 * s), "rx": 0.250 * s, "ry": 0.132 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 1.0}, "keel_front": 0.014 * s},
        {"c": (0,  0.002 * s,  1.442 * s), "rx": 0.178 * s, "ry": 0.106 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 0.88, "Neck": 0.12}},
    ], color=c_jk, ring_colors=[c_jkt, c_jkt, c_jkd, c_jk, c_jk, c_jkt], cap_bottom=True, cap_top=True, smooth=True)
    # Upturned bandit collar + contoured riveted diagonal baldric strap + brass buckle + waist belt & hip pouch!
    mb.add_loft([
        {"c": (0, 0.006 * s, 1.425 * s), "rx": 0.112 * s, "ry": 0.098 * s, "n": 14, "w": {"Chest": 0.75, "Neck": 0.25}, "front_y": 0.80},
        {"c": (0, 0.012 * s, 1.474 * s), "rx": 0.120 * s, "ry": 0.104 * s, "n": 14, "w": {"Chest": 0.45, "Neck": 0.55}, "front_y": 0.72},
    ], color=c_jkd, cap_bottom=False, cap_top=True, smooth=True)
    mb.add_limb([
        (( 0.150 * s, -0.108 * s, 1.425 * s), 0.024 * s, 0.013 * s, {"Chest": 1.0}),
        (( 0.080 * s, -0.148 * s, 1.340 * s), 0.024 * s, 0.013 * s, {"Chest": 0.85, "Spine": 0.15}),
        (( 0.000,     -0.154 * s, 1.235 * s), 0.024 * s, 0.013 * s, {"Chest": 0.55, "Spine": 0.45}),
        ((-0.085 * s, -0.136 * s, 1.115 * s), 0.024 * s, 0.013 * s, {"Spine": 0.85, "Pelvis": 0.15}),
        ((-0.148 * s, -0.112 * s, 1.000 * s), 0.024 * s, 0.013 * s, {"Spine": 0.65, "Pelvis": 0.35}),
    ], color=c_jkd, n_sides=6, smooth=False)
    mb.add_wedge((0.052 * s, -0.156 * s, 1.305 * s), (0.044 * s, 0.018 * s, 0.040 * s), taper_top=(0.92, 0.92), color=c_jkh, weights={"Chest": 0.82, "Spine": 0.18}, rot_euler=(0, math.radians(-38), 0), smooth=False)
    mb.add_loft([
        {"c": (0, 0.0, 0.960 * s), "rx": 0.178 * s, "ry": 0.116 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.40, "Spine": 0.60}},
        {"c": (0, 0.0, 1.026 * s), "rx": 0.178 * s, "ry": 0.116 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.20, "Spine": 0.80}},
    ], color=c_jkd, cap_bottom=True, cap_top=True, smooth=False)
    mb.add_wedge((0.0, -0.123 * s, 0.993 * s), (0.068 * s, 0.024 * s, 0.060 * s), taper_top=(0.92, 0.90), color=c_jkh, weights={"Pelvis": 0.30, "Spine": 0.70}, smooth=False)
    mb.add_wedge((0.0, -0.132 * s, 0.993 * s), (0.036 * s, 0.012 * s, 0.032 * s), taper_top=(0.94, 0.92), color=c_jkd, weights={"Pelvis": 0.30, "Spine": 0.70}, smooth=False)
    mb.add_wedge((0.152 * s, -0.072 * s, 0.945 * s), (0.060 * s, 0.044 * s, 0.082 * s), taper_top=(0.88, 0.86), color=c_jkd, weights={"Pelvis": 0.65, "Spine": 0.35}, rot_euler=(0, 0, math.radians(-55)), smooth=False)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        pw = {"Chest": 0.30, f"Shoulder_{side}": 0.55, f"UpperArm_{side}": 0.15}
        mb.add_wedge(
            (sx * 0.236 * s, 0.0, 1.396 * s), (0.122 * s, 0.154 * s, 0.084 * s),
            taper_top=(0.70, 0.74), color=c_jkt, weights=pw, rot_euler=(0, sx * math.radians(24), 0), smooth=False,
        )
        mb.add_wedge(
            (sx * 0.254 * s, 0.0, 1.350 * s), (0.126 * s, 0.158 * s, 0.022 * s),
            taper_top=(0.95, 0.95), color=c_jkd, weights=pw, rot_euler=(0, sx * math.radians(24), 0), smooth=False,
        )
        mb.add_lobe((sx * 0.242 * s, -0.056 * s, 1.390 * s), (0.013 * s, 0.013 * s, 0.013 * s), color=c_jkh, weights=pw, subdiv=1, smooth=False)
    add_full_sleeves(mb, "#A8A8A8", c_lower="#9A9A9A", c_cuff=c_jkd, r_scale=1.04, cuff_trim=c_jkd)
    objs["Wear_TorsoJerkin"] = mb.finalize(wear_mat("Wear_TorsoJerkin", pbr="matte"), arm_obj)

    # ------------------------------------------------------------------
    # 8. Wear_Platelegs (AAA Metal PBR, faceted thigh cuisses + central armor ridges + winged knee poleyns + beveled greaves!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_Platelegs")
    c_pl, c_pl_hi, c_pl_lo, c_pl_dk = "#F2F2F2", "#FFFFFF", "#B8B8B8", "#888888"
    mb.add_loft([
        {"c": (0, 0.0, 0.775 * s), "rx": 0.166 * s, "ry": 0.104 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.840 * s), "rx": 0.158 * s, "ry": 0.096 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.895 * s), "rx": 0.150 * s, "ry": 0.090 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.955 * s), "rx": 0.136 * s, "ry": 0.080 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.75, "Spine": 0.25}},
    ], color=c_pl, ring_colors=[c_pl, c_pl_lo, c_pl_dk], cap_bottom=True, cap_top=True, smooth=True)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        th_b, sh_b = f"Thigh_{side}", f"Shin_{side}"
        lx = sx * 0.100 * s
        # Faceted Gothic armored cuisses + greaves
        mb.add_limb([
            ((sx * 0.096 * s,  0.000,     0.835 * s), 0.074 * s, 0.076 * s, {"Pelvis": 0.65, th_b: 0.35}),
            ((sx * 0.102 * s, -0.005 * s, 0.745 * s), 0.089 * s, 0.092 * s, {"Pelvis": 0.12, th_b: 0.88}),
            ((sx * 0.102 * s, -0.010 * s, 0.650 * s), 0.086 * s, 0.090 * s, {th_b: 1.0}),
            ((sx * 0.100 * s, -0.015 * s, 0.515 * s), 0.073 * s, 0.076 * s, {th_b: 0.75, sh_b: 0.25}),
            ((sx * 0.100 * s, -0.014 * s, 0.458 * s), 0.068 * s, 0.072 * s, {th_b: 0.50, sh_b: 0.50}),
            ((sx * 0.100 * s,  0.003 * s, 0.345 * s), 0.072 * s, 0.076 * s, {sh_b: 1.0}),
            ((sx * 0.100 * s,  0.008 * s, 0.195 * s), 0.052 * s, 0.056 * s, {sh_b: 1.0}),
        ], color=c_pl, ring_colors=[c_pl, c_pl_hi, c_pl_lo, c_pl_hi, c_pl, c_pl_lo], n_sides=12, cap_start=True, cap_end=True, smooth=False)
        # Central sharp front thigh & shin armor keel ridges!
        mb.add_limb([
            ((lx, -0.092 * s, 0.720 * s), 0.014 * s, 0.016 * s, {"Pelvis": 0.10, th_b: 0.90}),
            ((lx, -0.090 * s, 0.540 * s), 0.013 * s, 0.015 * s, {th_b: 0.85, sh_b: 0.15}),
        ], color=c_pl_hi, n_sides=6, smooth=False)
        mb.add_limb([
            ((lx, -0.078 * s, 0.415 * s), 0.014 * s, 0.017 * s, {th_b: 0.15, sh_b: 0.85}),
            ((lx, -0.070 * s, 0.320 * s), 0.014 * s, 0.017 * s, {sh_b: 1.0}),
            ((lx, -0.052 * s, 0.215 * s), 0.012 * s, 0.014 * s, {sh_b: 1.0}),
        ], color=c_pl_hi, n_sides=6, smooth=False)
        # Articulated Gothic Winged Knee Poleyn (pointed forward cop + upper/lower lames + outer fan wing!)
        kw = {th_b: 0.50, sh_b: 0.50}
        mb.add_lobe(
            (lx, -0.080 * s, 0.460 * s), (0.050 * s, 0.036 * s, 0.056 * s),
            color=c_pl_hi, weights=kw, subdiv=2, smooth=False,
        )
        mb.add_wedge(
            (lx + sx * 0.068 * s, -0.018 * s, 0.460 * s), (0.022 * s, 0.076 * s, 0.074 * s),
            taper_top=(0.68, 0.68), color=c_pl_lo, weights=kw,
            rot_euler=(0, sx * math.radians(10), 0), smooth=False,
        )
        mb.add_wedge((lx, -0.072 * s, 0.505 * s), (0.092 * s, 0.026 * s, 0.022 * s), taper_top=(0.90, 0.90), color=c_pl_lo, weights={th_b: 0.72, sh_b: 0.28}, smooth=False)
        mb.add_wedge((lx, -0.070 * s, 0.416 * s), (0.088 * s, 0.026 * s, 0.022 * s), taper_top=(0.90, 0.90), color=c_pl_lo, weights={th_b: 0.28, sh_b: 0.72}, smooth=False)
    objs["Wear_Platelegs"] = mb.finalize(wear_mat("Wear_Platelegs", pbr="metal"), arm_obj)

    # ------------------------------------------------------------------
    # 9. Wear_LegsFlared (AAA Matte PBR, tailored flared traveler trousers w/ outer piping + double-trimmed wide bell-cuffs!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_LegsFlared")
    c_fl, c_fl_t, c_fl_d = "#F2F2F2", "#C4C4C4", "#989898"
    mb.add_loft([
        {"c": (0, 0.0, 0.775 * s), "rx": 0.164 * s, "ry": 0.102 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.840 * s), "rx": 0.158 * s, "ry": 0.095 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.895 * s), "rx": 0.150 * s, "ry": 0.088 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.955 * s), "rx": 0.136 * s, "ry": 0.080 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.75, "Spine": 0.25}},
    ], color=c_fl, cap_bottom=True, cap_top=True, smooth=True)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        th_b, sh_b = f"Thigh_{side}", f"Shin_{side}"
        bx = sx * 0.100 * s
        # Horizontal-ring add_loft (bottom-up: inner underside tuck -> outer bell hem -> knee -> hip) so the
        # flared cuff NEVER suffers add_limb tangent-reversal twisting and cleanly encloses Body_Boots across
        # idle, walk, and run with generous front/side/rear clearance!
        mb.add_loft([
            {"c": (bx,            0.006 * s, 0.222 * s), "rx": 0.050 * s, "ry": 0.052 * s, "n": 14, "w": {sh_b: 1.0}},
            {"c": (bx,           -0.004 * s, 0.184 * s), "rx": 0.106 * s, "ry": 0.118 * s, "n": 14, "w": {sh_b: 1.0}},
            {"c": (bx,           -0.002 * s, 0.258 * s), "rx": 0.095 * s, "ry": 0.104 * s, "n": 14, "w": {sh_b: 1.0}},
            {"c": (bx,            0.000,     0.350 * s), "rx": 0.082 * s, "ry": 0.088 * s, "n": 14, "w": {sh_b: 1.0}},
            {"c": (bx,           -0.012 * s, 0.460 * s), "rx": 0.068 * s, "ry": 0.072 * s, "n": 14, "w": {th_b: 0.50, sh_b: 0.50}},
            {"c": (sx * 0.102 * s, -0.006 * s, 0.675 * s), "rx": 0.085 * s, "ry": 0.087 * s, "n": 14, "w": {th_b: 1.0}},
            {"c": (sx * 0.096 * s,  0.000,     0.835 * s), "rx": 0.072 * s, "ry": 0.074 * s, "n": 14, "w": {"Pelvis": 0.65, th_b: 0.35}},
        ], color=c_fl, ring_colors=["#7A7A7A", c_fl_d, c_fl_t, c_fl, c_fl, c_fl], cap_bottom=False, cap_top=True, smooth=True)
        # Outer trouser piping seam hugging the exact horizontal bell-flare contour
        mb.add_limb([
            ((sx * 0.184 * s, -0.004 * s, 0.720 * s), 0.008 * s, 0.008 * s, {"Pelvis": 0.15, th_b: 0.85}),
            ((sx * 0.168 * s, -0.012 * s, 0.460 * s), 0.008 * s, 0.008 * s, {th_b: 0.50, sh_b: 0.50}),
            ((sx * 0.194 * s, -0.002 * s, 0.258 * s), 0.008 * s, 0.008 * s, {sh_b: 1.0}),
            ((sx * 0.205 * s, -0.004 * s, 0.188 * s), 0.009 * s, 0.009 * s, {sh_b: 1.0}),
        ], color=c_fl_t, n_sides=6, smooth=False)
    objs["Wear_LegsFlared"] = mb.finalize(wear_mat("Wear_LegsFlared", pbr="matte"), arm_obj)

    # ------------------------------------------------------------------
    # 10. Wear_LegsBreeches (AAA Matte PBR, puffy Renaissance slashed thighs w/ 6 puff-panes + buckled knee garter cuffs + dark stockings!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_LegsBreeches")
    c_br, c_br_c, c_br_hi, c_hose = "#F2F2F2", "#B2B2B2", "#FFFFFF", "#8C8C8C"
    mb.add_loft([
        {"c": (0, 0.0, 0.775 * s), "rx": 0.166 * s, "ry": 0.104 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.840 * s), "rx": 0.158 * s, "ry": 0.095 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.895 * s), "rx": 0.150 * s, "ry": 0.088 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.955 * s), "rx": 0.136 * s, "ry": 0.080 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.75, "Spine": 0.25}},
    ], color=c_br, cap_bottom=True, cap_top=True, smooth=True)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        th_b, sh_b = f"Thigh_{side}", f"Shin_{side}"
        mb.add_limb([
            ((sx * 0.096 * s,  0.000,     0.835 * s), 0.072 * s, 0.074 * s, {"Pelvis": 0.65, th_b: 0.35}),
            ((sx * 0.106 * s, -0.006 * s, 0.750 * s), 0.104 * s, 0.108 * s, {"Pelvis": 0.12, th_b: 0.88}),
            ((sx * 0.108 * s, -0.010 * s, 0.640 * s), 0.114 * s, 0.118 * s, {th_b: 1.0}),               # Voluminous bloused thigh!
            ((sx * 0.102 * s, -0.014 * s, 0.510 * s), 0.088 * s, 0.092 * s, {th_b: 0.75, sh_b: 0.25}),
            ((sx * 0.100 * s, -0.013 * s, 0.456 * s), 0.073 * s, 0.077 * s, {th_b: 0.50, sh_b: 0.50}),   # Banded knee garter cuff!
            ((sx * 0.100 * s,  0.000,     0.435 * s), 0.062 * s, 0.064 * s, {th_b: 0.20, sh_b: 0.80}),   # Fitted lower hose/stocking
            ((sx * 0.100 * s,  0.005 * s, 0.340 * s), 0.063 * s, 0.065 * s, {sh_b: 1.0}),
            ((sx * 0.100 * s,  0.008 * s, 0.195 * s), 0.047 * s, 0.049 * s, {sh_b: 1.0}),
        ], color=c_br, ring_colors=[c_br, c_br, c_br, c_br_c, c_hose, c_hose, c_hose], n_sides=14, cap_start=True, cap_end=True, smooth=True)
        # 6 Sculpted vertical Renaissance slashed puff-panes around each bloused thigh + buckled knee garter!
        for k in range(6):
            ang = k * (math.pi / 3.0) + math.pi / 6.0
            ca, sa = math.cos(ang), math.sin(ang)
            mb.add_limb([
                ((sx * 0.104 * s + ca * 0.096 * s, -0.006 * s + sa * 0.100 * s, 0.752 * s), 0.012 * s, 0.012 * s, {"Pelvis": 0.12, th_b: 0.88}),
                ((sx * 0.108 * s + ca * 0.112 * s, -0.010 * s + sa * 0.116 * s, 0.640 * s), 0.015 * s, 0.015 * s, {th_b: 1.0}),
                ((sx * 0.102 * s + ca * 0.086 * s, -0.014 * s + sa * 0.090 * s, 0.515 * s), 0.011 * s, 0.011 * s, {th_b: 0.75, sh_b: 0.25}),
            ], color=c_br_c, n_sides=6, smooth=True)
        # Raised knee garter band + outer buckle accent
        mb.add_loft([
            {"c": (sx * 0.100 * s, -0.012 * s, 0.446 * s), "rx": 0.077 * s, "ry": 0.080 * s, "n": 12, "w": {th_b: 0.45, sh_b: 0.55}},
            {"c": (sx * 0.100 * s, -0.013 * s, 0.476 * s), "rx": 0.079 * s, "ry": 0.082 * s, "n": 12, "w": {th_b: 0.55, sh_b: 0.45}},
        ], color=c_br_c, cap_bottom=True, cap_top=True, smooth=False)
        mb.add_wedge((sx * 0.178 * s, -0.012 * s, 0.461 * s), (0.016 * s, 0.032 * s, 0.032 * s), taper_top=(0.90, 0.90), color=c_br_hi, weights={th_b: 0.50, sh_b: 0.50}, smooth=False)
    objs["Wear_LegsBreeches"] = mb.finalize(wear_mat("Wear_LegsBreeches", pbr="matte"), arm_obj)

    # ------------------------------------------------------------------
    # 11. Wear_LegsSkirt (AAA Matte PBR, 20-sided crisp accordion-pleated medieval skirt + double hem trim + lateral-split L/R weights!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_LegsSkirt")
    c_sk, c_sk_p, c_sk_t, c_sk_hi = "#F4F4F4", "#E2E2E2", "#C4C4C4", "#FFFFFF"
    n_sk = 20
    # Strictly inside ALL torso hems at z=0.955..0.845, flaring cleanly below z=0.84 down to knee z=0.41!
    skirt_levels = [
        (0.435, 0.232, 0.172, 0.008, make_skirt_vert_weights(0.00, 0.58, 0.42)),  # Inner folded cloth lining (no flat bottom cap!)
        (0.415, 0.266, 0.202, 0.018, make_skirt_vert_weights(0.00, 0.58, 0.42)),  # Crisp accordion-pleated knee hem
        (0.455, 0.260, 0.196, 0.016, make_skirt_vert_weights(0.00, 0.68, 0.32)),  # Embroidered double hem border band!
        (0.555, 0.246, 0.184, 0.014, make_skirt_vert_weights(0.00, 0.86, 0.14)),
        (0.675, 0.232, 0.174, 0.010, make_skirt_vert_weights(0.14, 0.86, 0.00)),
        (0.775, 0.212, 0.154, 0.005, make_skirt_vert_weights(0.32, 0.68, 0.00)),  # Tracks Thigh closely even on 64deg emote_jump!
        (0.840, 0.180, 0.112, 0.000, make_skirt_vert_weights(0.92, 0.08, 0.00)),  # Cleanly inside torso hem (0.194/0.122)!
        (0.895, 0.162, 0.100, 0.000, {"Pelvis": 1.0}),
        (0.955, 0.142, 0.086, 0.000, {"Pelvis": 0.80, "Spine": 0.20}),
    ]
    rings = []
    for pz, rx, ry, pleat_amp, w_spec in skirt_levels:
        pts = []
        for k in range(n_sk):
            a = 2.0 * math.pi * k / n_sk
            wave = pleat_amp if (k % 2 == 0) else -pleat_amp * 0.70
            pts.append((math.cos(a) * (rx + wave) * s, math.sin(a) * (ry + wave * 0.82) * s, pz * s))
        rings.append((pts, w_spec))
    def skirt_pleat_color(_fc, ri, i, _n):
        if ri == 0:
            return "#9C9C9C"
        if ri == 1:
            return c_sk_t
        if ri == 2:
            return c_sk_hi if (i % 2 == 0) else "#EAEAEA"
        if ri >= 7:
            return c_sk_t
        return c_sk if (i % 2 == 0) else c_sk_p
    mb.add_loft(
        rings, color=c_sk, color_fn=skirt_pleat_color,
        cap_bottom=False, cap_top=True, smooth=True,
    )
    objs["Wear_LegsSkirt"] = mb.finalize(wear_mat("Wear_LegsSkirt", pbr="matte"), arm_obj)

    # ------------------------------------------------------------------
    # 12. Wear_RobeBottom (AAA Matte PBR, 20-sided ankle-length wizard/monk robe skirt w/ embroidered arcane hem & front stole panel!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_RobeBottom")
    c_rbb, c_rbb_f, c_rbb_t, c_rbb_hi = "#F2F2F2", "#DEDEDE", "#AEAEAE", "#FFFFFF"
    n_rb = 20
    # Full flowing ankle-length robe (z=0.955 -> 0.120) smoothly tracking BOTH Thigh_L/R and Shin_L/R!
    robe_levels = [
        (0.145, 0.260, 0.194, 0.006, make_skirt_vert_weights(0.00, 0.00, 1.00)),  # Inner folded cloth hem lining
        (0.120, 0.296, 0.224, 0.015, make_skirt_vert_weights(0.00, 0.00, 1.00)),  # Embroidered ankle hem clear above boot soles!
        (0.175, 0.288, 0.218, 0.014, make_skirt_vert_weights(0.00, 0.06, 0.94)),  # Upper embroidered border band!
        (0.270, 0.275, 0.208, 0.012, make_skirt_vert_weights(0.00, 0.20, 0.80)),
        (0.400, 0.260, 0.194, 0.011, make_skirt_vert_weights(0.00, 0.50, 0.50)),
        (0.540, 0.244, 0.180, 0.010, make_skirt_vert_weights(0.00, 0.84, 0.16)),
        (0.675, 0.230, 0.172, 0.008, make_skirt_vert_weights(0.14, 0.86, 0.00)),
        (0.775, 0.210, 0.152, 0.004, make_skirt_vert_weights(0.32, 0.68, 0.00)),  # Tracks Thigh closely even on 64deg emote_jump!
        (0.840, 0.180, 0.112, 0.000, make_skirt_vert_weights(0.92, 0.08, 0.00)),  # Cleanly inside Wear_RobeTop hem!
        (0.895, 0.162, 0.100, 0.000, {"Pelvis": 1.0}),
        (0.955, 0.142, 0.086, 0.000, {"Pelvis": 0.80, "Spine": 0.20}),
    ]
    rings = []
    for pz, rx, ry, fold_amp, w_spec in robe_levels:
        pts = []
        for k in range(n_rb):
            a = 2.0 * math.pi * k / n_rb
            wave = fold_amp if (k % 2 == 0) else -fold_amp * 0.65
            pts.append((math.cos(a) * (rx + wave) * s, math.sin(a) * (ry + wave * 0.82) * s, pz * s))
        rings.append((pts, w_spec))
    mb.add_loft(
        rings, color=c_rbb, checkered_color=c_rbb_f,
        ring_colors=["#8C8C8C", c_rbb_t, c_rbb_hi, c_rbb, c_rbb, c_rbb, c_rbb, c_rbb, c_rbb, c_rbb_t],
        cap_bottom=False, cap_top=True, smooth=True,
    )
    # Sculpted embroidered front-center vertical stole panel riding cleanly proud of the front robe folds!
    stole_rings = []
    for pz, hw, fy, w_spec in (
        (0.145, 0.056, -0.232, make_skirt_vert_weights(0.00, 0.00, 1.00)),
        (0.280, 0.052, -0.218, make_skirt_vert_weights(0.00, 0.20, 0.80)),
        (0.440, 0.048, -0.202, make_skirt_vert_weights(0.00, 0.58, 0.42)),
        (0.620, 0.044, -0.184, make_skirt_vert_weights(0.08, 0.92, 0.00)),
        (0.770, 0.040, -0.160, make_skirt_vert_weights(0.32, 0.68, 0.00)),
        (0.840, 0.036, -0.118, make_skirt_vert_weights(0.92, 0.08, 0.00)),
    ):
        pts = [
            (-hw * s, (fy - 0.006) * s, pz * s), (hw * s, (fy - 0.006) * s, pz * s),
            ( hw * s, (fy + 0.008) * s, pz * s), (-hw * s, (fy + 0.008) * s, pz * s),
        ]
        stole_rings.append((pts, w_spec))
    mb.add_loft(stole_rings, color=c_rbb_t, ring_colors=[c_rbb_hi, c_rbb_t, c_rbb_t, c_rbb_t, c_rbb_hi], cap_bottom=True, cap_top=True, smooth=False)
    objs["Wear_RobeBottom"] = mb.finalize(wear_mat("Wear_RobeBottom", pbr="matte"), arm_obj)

    # ------------------------------------------------------------------
    # 13. Wear_BootsFancy (AAA Matte PBR, iconic rainbow Stronghold Fancy Boots + gilded cuff rim + 3-feather sculpted golden ankle wings!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_BootsFancy")
    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh_b, ft_b = f"Shin_{side}", f"Foot_{side}"
        bx = sx * 0.100 * s
        # Rainbow-tiered leather ankle shaft w/ gilded rolled cuff rim
        mb.add_loft([
            {"c": (bx, 0.008 * s, 0.082 * s), "rx": 0.055 * s, "ry": 0.060 * s, "n": 14, "w": {sh_b: 0.30, ft_b: 0.70}},
            {"c": (bx, 0.008 * s, 0.140 * s), "rx": 0.057 * s, "ry": 0.061 * s, "n": 14, "w": {sh_b: 0.85, ft_b: 0.15}},
            {"c": (bx, 0.007 * s, 0.195 * s), "rx": 0.062 * s, "ry": 0.064 * s, "n": 14, "w": {sh_b: 1.0}},
            {"c": (bx, 0.006 * s, 0.244 * s), "rx": 0.070 * s, "ry": 0.072 * s, "n": 14, "w": {sh_b: 1.0}},
            {"c": (bx, 0.006 * s, 0.266 * s), "rx": 0.073 * s, "ry": 0.075 * s, "n": 14, "w": {sh_b: 1.0}},
        ], color="#D62E68", ring_colors=["#F0BA2A", "#2EA852", "#2D6ED6", "#F7D440"], cap_bottom=False, cap_top=True, smooth=True)
        fw = {ft_b: 1.0}
        mb.add_loft([
            ([(bx - 0.053 * s,  0.065 * s, 0.000),     (bx + 0.053 * s,  0.065 * s, 0.000),
              (bx + 0.057 * s, -0.055 * s, 0.000),     (bx + 0.041 * s, -0.176 * s, 0.003 * s),
              (bx - 0.041 * s, -0.176 * s, 0.003 * s), (bx - 0.057 * s, -0.055 * s, 0.000)], fw),
            ([(bx - 0.054 * s,  0.066 * s, 0.024 * s), (bx + 0.054 * s,  0.066 * s, 0.024 * s),
              (bx + 0.058 * s, -0.055 * s, 0.020 * s), (bx + 0.042 * s, -0.177 * s, 0.020 * s),
              (bx - 0.042 * s, -0.177 * s, 0.020 * s), (bx - 0.058 * s, -0.055 * s, 0.020 * s)], fw),
            ([(bx - 0.048 * s,  0.057 * s, 0.092 * s), (bx + 0.048 * s,  0.057 * s, 0.092 * s),
              (bx + 0.050 * s, -0.046 * s, 0.078 * s), (bx + 0.032 * s, -0.164 * s, 0.048 * s),
              (bx - 0.032 * s, -0.164 * s, 0.048 * s), (bx - 0.050 * s, -0.046 * s, 0.078 * s)], fw),
        ], color="#E02848", ring_colors=["#921630", "#E02848"], cap_bottom=True, cap_top=True, smooth=True)
        # Golden sculpted toe-cap highlight
        mb.add_lobe((bx, -0.156 * s, 0.036 * s), (0.034 * s, 0.026 * s, 0.018 * s), color="#F5CE38", weights=fw, subdiv=1, smooth=True)
        # Sculpted 3-plume arched golden Hermes ankle wings on outer boot cuff!
        for fi, (fy, fz, flen, fpitch, fcol) in enumerate((
            (0.032, 0.246, 0.118, 28, "#FFE055"),
            (0.038, 0.214, 0.098, 18, "#F5C62E"),
            (0.036, 0.184, 0.076,  8, "#DFAA20"),
        )):
            mb.add_wedge(
                (bx + sx * (0.072 + fi * 0.003) * s, fy * s, fz * s),
                (0.018 * s, flen * s, 0.030 * s),
                taper_top=(0.35, 0.22), color=fcol, weights={sh_b: 1.0},
                rot_euler=(math.radians(fpitch), sx * math.radians(16), sx * math.radians(-10)), smooth=False,
            )
    objs["Wear_BootsFancy"] = mb.finalize(wear_mat("Wear_BootsFancy", pbr="matte"), arm_obj)

    # ------------------------------------------------------------------
    # 14. Wear_BootsFighting (AAA Metal PBR, articulated steel sabatons + triple outer ankle spikes + twin toe-claws + heel spur!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_BootsFighting")
    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh_b, ft_b = f"Shin_{side}", f"Foot_{side}"
        bx = sx * 0.100 * s
        mb.add_loft([
            {"c": (bx, 0.008 * s, 0.082 * s), "rx": 0.057 * s, "ry": 0.062 * s, "n": 14, "w": {sh_b: 0.30, ft_b: 0.70}},
            {"c": (bx, 0.008 * s, 0.158 * s), "rx": 0.061 * s, "ry": 0.064 * s, "n": 14, "w": {sh_b: 0.90, ft_b: 0.10}},
            {"c": (bx, 0.006 * s, 0.236 * s), "rx": 0.069 * s, "ry": 0.071 * s, "n": 14, "w": {sh_b: 1.0}},
            {"c": (bx, 0.006 * s, 0.262 * s), "rx": 0.072 * s, "ry": 0.074 * s, "n": 14, "w": {sh_b: 1.0}},
        ], color="#525864", ring_colors=["#8A2420", "#68707E", "#9AA4B2"], cap_bottom=False, cap_top=True, smooth=True)
        fw = {ft_b: 1.0}
        mb.add_loft([
            ([(bx - 0.055 * s,  0.067 * s, 0.000),     (bx + 0.055 * s,  0.067 * s, 0.000),
              (bx + 0.059 * s, -0.055 * s, 0.000),     (bx + 0.043 * s, -0.180 * s, 0.003 * s),
              (bx - 0.043 * s, -0.180 * s, 0.003 * s), (bx - 0.059 * s, -0.055 * s, 0.000)], fw),
            ([(bx - 0.056 * s,  0.068 * s, 0.025 * s), (bx + 0.056 * s,  0.068 * s, 0.025 * s),
              (bx + 0.060 * s, -0.055 * s, 0.022 * s), (bx + 0.044 * s, -0.181 * s, 0.022 * s),
              (bx - 0.044 * s, -0.181 * s, 0.022 * s), (bx - 0.060 * s, -0.055 * s, 0.022 * s)], fw),
            ([(bx - 0.050 * s,  0.058 * s, 0.094 * s), (bx + 0.050 * s,  0.058 * s, 0.094 * s),
              (bx + 0.052 * s, -0.046 * s, 0.080 * s), (bx + 0.034 * s, -0.168 * s, 0.050 * s),
              (bx - 0.034 * s, -0.168 * s, 0.050 * s), (bx - 0.052 * s, -0.046 * s, 0.080 * s)], fw),
        ], color="#424752", ring_colors=["#282C34", "#505764"], cap_bottom=True, cap_top=True, smooth=True)
        # Articulated overlapping steel sabaton vamp lames
        for ly, lz in ((-0.072, 0.072), (-0.116, 0.058)):
            mb.add_wedge((bx, ly * s, lz * s), (0.098 * s, 0.030 * s, 0.022 * s), taper_top=(0.88, 0.88), color="#788290", weights=fw, rot_euler=(math.radians(18), 0, 0), smooth=False)
        # Triple forged outer ankle guard spikes + twin toe-claw spikes + rear heel spur!
        for sz_off, sy_off, sp_len in ((0.232, 0.014, 0.044), (0.194, 0.018, 0.052), (0.156, 0.014, 0.040)):
            mb.add_wedge(
                (bx + sx * 0.072 * s, sy_off * s, sz_off * s), (sp_len * s, 0.022 * s, 0.022 * s),
                taper_top=(0.12, 0.12), color="#CBD5E2", weights={sh_b: 1.0},
                rot_euler=(0, sx * math.radians(-85), 0), smooth=False,
            )
        for tx_off in (-0.018, 0.018):
            mb.add_wedge(
                (bx + tx_off * s, -0.178 * s, 0.034 * s), (0.024 * s, 0.046 * s, 0.024 * s),
                taper_top=(0.18, 0.18), color="#CBD5E2", weights=fw,
                rot_euler=(math.radians(-72), 0, 0), smooth=False,
            )
        mb.add_wedge((bx, 0.078 * s, 0.036 * s), (0.022 * s, 0.040 * s, 0.022 * s), taper_top=(0.18, 0.18), color="#AAB4C2", weights=fw, rot_euler=(math.radians(78), 0, 0), smooth=False)
    objs["Wear_BootsFighting"] = mb.finalize(wear_mat("Wear_BootsFighting", pbr="metal"), arm_obj)

    # ------------------------------------------------------------------
    # 15. Wear_CapeClassic (NEW! Multi-Bone Armature-Skinned Flowing Cloak w/ Shoulder Mantle, Twin Clasps & Pleated Hem — Tintable!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_CapeClassic")
    c_cp, c_cp_tr, c_cp_in, c_clasp = "#F2F2F2", "#C2C2C2", "#A8A8A8", "#FFFFFF"
    classic_sections = [
        (1.410, 0.205, 0.158, 0.016, 0.002),
        (1.280, 0.218, 0.174, 0.015, 0.004),
        (1.130, 0.232, 0.192, 0.015, 0.006),
        (0.970, 0.246, 0.212, 0.014, 0.008),
        (0.810, 0.260, 0.230, 0.014, 0.009),
        (0.650, 0.270, 0.246, 0.013, 0.010),
        (0.500, 0.276, 0.258, 0.012, 0.010),
        (0.380, 0.266, 0.266, 0.010, 0.009),
    ]
    c_rings = []
    for wz, hw, by, th, pleat in classic_sections:
        w = cape_skin_weights(wz * s)
        # 12-vertex pleated cloth cross-section (6 front inner + 6 back outer with soft drapery ripples!)
        pts = [
            (-hw * s,        (by - 0.016) * s,          wz * s),
            (-hw * 0.62 * s, (by - th + pleat * 0.5) * s, wz * s),
            (-hw * 0.24 * s, (by - th * 0.5 - pleat * 0.4) * s, wz * s),
            ( hw * 0.24 * s, (by - th * 0.5 - pleat * 0.4) * s, wz * s),
            ( hw * 0.62 * s, (by - th + pleat * 0.5) * s, wz * s),
            ( hw * s,        (by - 0.016) * s,          wz * s),
            ( hw * 0.66 * s, (by + th - pleat * 0.5) * s, wz * s),
            ( hw * 0.30 * s, (by + th * 1.25 + pleat) * s, wz * s),
            ( 0.0,           (by + th * 1.05 - pleat * 0.5) * s, wz * s),
            (-hw * 0.30 * s, (by + th * 1.25 + pleat) * s, wz * s),
            (-hw * 0.66 * s, (by + th - pleat * 0.5) * s, wz * s),
        ]
        c_rings.append((pts, w))
    mb.add_loft(
        c_rings, color=c_cp,
        ring_colors=[c_cp, c_cp, c_cp, c_cp, c_cp, c_cp, c_cp_tr],
        cap_bottom=True, cap_top=True, smooth=True,
    )
    # Sculpted draped collar mantle hugging shoulders + flush subtle cloak clasps!
    mb.add_loft([
        {"c": (0, 0.056 * s, 1.420 * s), "rx": 0.214 * s, "ry": 0.132 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.78, "Cape_Back": 0.22}, "front_y": 0.72},
        {"c": (0, 0.042 * s, 1.454 * s), "rx": 0.168 * s, "ry": 0.114 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.80, "Neck": 0.20}, "front_y": 0.78},
    ], color=c_cp_tr, cap_bottom=True, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.106 * s, -0.104 * s, 1.416 * s), (0.017 * s, 0.010 * s, 0.017 * s), color=c_clasp, weights={"Chest": 1.0}, subdiv=2, smooth=True)
    objs["Wear_CapeClassic"] = mb.finalize(wear_mat("Wear_CapeClassic", pbr="matte"), arm_obj)

    # ------------------------------------------------------------------
    # 16. Wear_CapeSkill (NEW! Multi-Bone Skinned Ceremonial OSRS Skillcape — Raised Shoulder Pads, 100% FLUSH S-Curve Side Trim & Crest!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_CapeSkill")
    c_skc, c_skc_tr, c_skc_dk, c_skc_em = "#F2F2F2", "#B8B8B8", "#969696", "#FFFFFF"
    skill_sections = [
        (1.410, 0.205, 0.158, 0.017),
        (1.280, 0.216, 0.174, 0.016),
        (1.130, 0.230, 0.192, 0.016),
        (0.970, 0.244, 0.212, 0.015),
        (0.810, 0.258, 0.230, 0.014),
        (0.650, 0.268, 0.246, 0.014),
        (0.500, 0.272, 0.258, 0.013),
        (0.380, 0.262, 0.266, 0.011),
    ]
    sk_rings = []
    for wz, hw, by, th in skill_sections:
        w = cape_skin_weights(wz * s)
        pts = [
            (-hw * s,        (by - 0.016) * s,      wz * s),
            (-hw * 0.45 * s, (by - th) * s,         wz * s),
            ( 0.0,           (by - th * 0.4) * s,   wz * s),
            ( hw * 0.45 * s, (by - th) * s,         wz * s),
            ( hw * s,        (by - 0.016) * s,      wz * s),
            ( hw * 0.50 * s, (by + th) * s,         wz * s),
            ( 0.0,           (by + th * 1.40) * s,  wz * s),
            (-hw * 0.50 * s, (by + th) * s,         wz * s),
        ]
        sk_rings.append((pts, w))
    mb.add_loft(
        sk_rings, color=c_skc,
        ring_colors=[c_skc, c_skc, c_skc, c_skc, c_skc, c_skc, c_skc_tr],
        cap_bottom=True, cap_top=True, smooth=True,
    )
    # Sculpted rolled ceremonial shoulder collar + raised/widened ceremonial shoulder pads clearing Wear_Platebody pauldrons + proud front tassels!
    mb.add_wedge((0.0, 0.132 * s, 1.440 * s), (0.39 * s, 0.084 * s, 0.042 * s), taper_top=(0.88, 0.80), color=c_skc_tr, weights={"Chest": 0.78, "Cape_Back": 0.22}, smooth=True)
    for sx in (-1.0, 1.0):
        sh_b = f"Shoulder_{'L' if sx > 0 else 'R'}"
        pad_w = {"Chest": 0.55, sh_b: 0.25, "Cape_Back": 0.20}
        # Raised (+2.2cm Z) & widened (+1.6cm X) ceremonial shoulder pads resting 100% cleanly OVER Wear_Platebody pauldrons!
        mb.add_wedge(
            (sx * 0.252 * s, 0.024 * s, 1.476 * s), (0.164 * s, 0.186 * s, 0.058 * s),
            taper_top=(0.82, 0.80), color=c_skc_tr, weights=pad_w, rot_euler=(0, sx * math.radians(18), 0), smooth=False,
        )
        mb.add_wedge(
            (sx * 0.258 * s, 0.024 * s, 1.506 * s), (0.132 * s, 0.156 * s, 0.018 * s),
            taper_top=(0.88, 0.86), color=c_skc_em, weights=pad_w, rot_euler=(0, sx * math.radians(18), 0), smooth=False,
        )
        # Front ceremonial skillcape collar tassels anchored 100% to Chest & slightly higher/prouder so tips never dip into plate during emote_jump!
        mb.add_limb([
            ((sx * 0.114 * s, -0.140 * s, 1.438 * s), 0.017 * s, 0.012 * s, {"Chest": 1.0}),
            ((sx * 0.110 * s, -0.194 * s, 1.340 * s), 0.019 * s, 0.012 * s, {"Chest": 1.0}),
            ((sx * 0.108 * s, -0.198 * s, 1.258 * s), 0.023 * s, 0.014 * s, {"Chest": 1.0}),
        ], color=c_skc_tr, ring_colors=[c_skc_tr, c_skc_em], n_sides=6, smooth=False)
        # 100.0% FLUSH 8-station S-curve conforming side trim ribbon skinned identically to the cape panel (ZERO air slit during billow!)
        trim_rings = []
        for wz, hw, by, th in skill_sections:
            w = cape_skin_weights(wz * s)
            x_in = sx * (hw * 0.72) * s
            x_out = sx * (hw + 0.005) * s
            y_front_in = (by - (0.51 * th + 0.49 * 0.016) - 0.003) * s
            y_back_in = (by + (0.56 * th - 0.44 * 0.016) + 0.006) * s
            y_edge_f = (by - 0.016 - 0.004) * s
            y_edge_b = (by - 0.016 + 0.011) * s
            pts = [(x_in, y_front_in, wz * s), (x_out, y_edge_f, wz * s), (x_out, y_edge_b, wz * s), (x_in, y_back_in, wz * s)]
            if sx < 0:
                pts = list(reversed(pts))
            trim_rings.append((pts, w))
        mb.add_loft(trim_rings, color=c_skc_tr, cap_bottom=True, cap_top=True, smooth=True)
    # Sculpted heraldic crest medallion w/ embossed crossed-swords + center diamond boss cleanly framed INSIDE the oval shield!
    crest_w = cape_skin_weights(1.08 * s)
    crest_ang = math.radians(-7)
    ca_c, sa_c = math.cos(crest_ang), math.sin(crest_ang)
    def crest_pt(lx, ly_out, lz):
        return (lx * s, (0.236 + ly_out * ca_c - lz * sa_c) * s, (1.080 + ly_out * sa_c + lz * ca_c) * s)
    mb.add_lobe((0.0, 0.226 * s, 1.080 * s), (0.092 * s, 0.016 * s, 0.110 * s), color=c_skc_tr, weights=crest_w, subdiv=2, smooth=True, rot_euler=(crest_ang, 0, 0), ao_strength=0.35)
    mb.add_lobe((0.0, 0.236 * s, 1.080 * s), (0.072 * s, 0.013 * s, 0.088 * s), color="#686868", weights=crest_w, subdiv=2, smooth=True, rot_euler=(crest_ang, 0, 0), ao_strength=0.22)
    # Twin embossed crossed swords + crossguards + pommels + central boss diamond neatly framed inside the shield field
    for sx in (-1.0, 1.0):
        mb.add_limb([
            (crest_pt(sx * -0.032, 0.011, -0.044), 0.007 * s, 0.005 * s, crest_w),
            (crest_pt(sx * -0.018, 0.013, -0.024), 0.008 * s, 0.005 * s, crest_w),
            (crest_pt(sx *  0.000, 0.015,  0.000), 0.009 * s, 0.006 * s, crest_w),
            (crest_pt(sx *  0.028, 0.013,  0.036), 0.008 * s, 0.005 * s, crest_w),
            (crest_pt(sx *  0.038, 0.011,  0.050), 0.003 * s, 0.003 * s, crest_w),
        ], color=c_skc_em, n_sides=6, smooth=False, ao_strength=0.05)
        # Crossguard bar perpendicular to blade
        mb.add_limb([
            (crest_pt(sx * -0.036, 0.012, -0.017), 0.0045 * s, 0.004 * s, crest_w),
            (crest_pt(sx * -0.013, 0.012, -0.034), 0.0045 * s, 0.004 * s, crest_w),
        ], color="#D6D6D6", n_sides=6, smooth=False, ao_strength=0.08)
        # Pommel orb
        mb.add_lobe(crest_pt(sx * -0.036, 0.011, -0.048), (0.008 * s, 0.005 * s, 0.008 * s), color=c_skc_em, weights=crest_w, subdiv=1, smooth=False, ao_strength=0.06)
    mb.add_lobe(crest_pt(0.0, 0.016, 0.000), (0.014 * s, 0.008 * s, 0.017 * s), color=c_skc_em, weights=crest_w, subdiv=1, smooth=False, rot_euler=(crest_ang, 0, 0), ao_strength=0.05)
    objs["Wear_CapeSkill"] = mb.finalize(wear_mat("Wear_CapeSkill", pbr="matte"), arm_obj)

    # ------------------------------------------------------------------
    # 17. Wear_CapeFire (NEW! High-Res Multi-Bone Skinned Molten Volcanic Fire Cape w/ Organic Lava Rivers & Jagged Obsidian Hem!)
    # ------------------------------------------------------------------
    mb = OSRSMeshBuilder("Wear_CapeFire")
    fire_sections = [
        (1.410, 0.210, 0.158, 0.018,  0.000),
        (1.335, 0.218, 0.168, 0.017,  0.006),
        (1.255, 0.226, 0.178, 0.017, -0.005),
        (1.175, 0.234, 0.189, 0.016,  0.009),
        (1.090, 0.242, 0.200, 0.016, -0.006),
        (1.005, 0.250, 0.211, 0.015,  0.011),
        (0.920, 0.257, 0.221, 0.015, -0.007),
        (0.835, 0.264, 0.230, 0.015,  0.012),
        (0.750, 0.270, 0.239, 0.014, -0.006),
        (0.665, 0.275, 0.247, 0.014,  0.011),
        (0.585, 0.279, 0.254, 0.013, -0.008),
        (0.505, 0.276, 0.260, 0.013,  0.010),
        (0.435, 0.262, 0.265, 0.012, -0.008),
        (0.365, 0.236, 0.268, 0.010,  0.000),
    ]
    f_rings = []
    for ri, (wz, hw, by, th, jag) in enumerate(fire_sections):
        w = cape_skin_weights(wz * s)
        hw_l = (hw + jag) * s
        hw_r = (hw - jag * 0.7) * s
        hem_z = (lambda idx: (wz + (0.028 if idx % 2 == 1 else -0.024)) * s) if ri == len(fire_sections) - 1 else (lambda idx: wz * s)
        pts = [
            (-hw_l,        (by - 0.014) * s,       hem_z(0)),
            (-hw_l * 0.72, (by - th) * s,          hem_z(1)),
            (-hw_l * 0.42, (by - th * 0.8) * s,    hem_z(2)),
            (-hw_l * 0.14, (by - th * 0.4) * s,    hem_z(3)),
            ( hw_r * 0.14, (by - th * 0.4) * s,    hem_z(4)),
            ( hw_r * 0.42, (by - th * 0.8) * s,    hem_z(5)),
            ( hw_r * 0.72, (by - th) * s,          hem_z(6)),
            ( hw_r,        (by - 0.014) * s,       hem_z(7)),
            ( hw_r * 0.72, (by + th) * s,          hem_z(6)),
            ( hw_r * 0.42, (by + th * 1.25) * s,   hem_z(5)),
            ( hw_r * 0.14, (by + th * 1.45) * s,   hem_z(4)),
            (-hw_l * 0.14, (by + th * 1.45) * s,   hem_z(3)),
            (-hw_l * 0.42, (by + th * 1.25) * s,   hem_z(2)),
            (-hw_l * 0.72, (by + th) * s,          hem_z(1)),
        ]
        f_rings.append((pts, w))

    def wear_lava_color_fn(fc, ri, i, n):
        # Smooth organic 7-tone incandescent magma rivers + dark obsidian volcanic edges!
        lz = (fc.z - 1.41 * s) / s
        lx = fc.x / s
        w_val = (
            math.sin(lz * 11.0 + lx * 14.0)
            + 0.65 * math.cos(lz * 17.5 - lx * 12.5)
            + 0.35 * math.sin(lz * 25.0 + lx * 19.0)
        )
        if fc.z < 0.43 * s or abs(lx) > 0.228:
            return "#240604" if w_val < 0.15 else "#7E1404"
        if w_val > 1.05:
            return "#FFF066"   # incandescent white-yellow magma core
        if w_val > 0.60:
            return "#FFB618"   # blazing molten gold
        if w_val > 0.15:
            return "#F25808"   # bright lava orange
        if w_val > -0.25:
            return "#CE2A06"   # rich fiery scarlet
        if w_val > -0.70:
            return "#841204"   # deep volcanic crimson
        return "#2A0805"       # cooled obsidian basalt crust

    mb.add_loft(
        f_rings, color="#F05008", color_fn=wear_lava_color_fn,
        cap_bottom=True, cap_top=True, smooth=True, ao_strength=0.16,
    )
    # Charred volcanic obsidian collar mantle + jagged obsidian shoulder-ridge spikes!
    mb.add_wedge((0.0, 0.132 * s, 1.434 * s), (0.39 * s, 0.084 * s, 0.042 * s), taper_top=(0.86, 0.78), color="#2D0906", weights={"Chest": 0.78, "Cape_Back": 0.22}, smooth=False)
    for sx in (-1.0, 1.0):
        mb.add_wedge(
            (sx * 0.195 * s, 0.120 * s, 1.454 * s), (0.056 * s, 0.092 * s, 0.068 * s),
            taper_top=(0.24, 0.45), color="#3A0B06", weights={"Chest": 0.75, "Cape_Back": 0.25},
            rot_euler=(math.radians(14), sx * math.radians(-22), 0), smooth=False,
        )
    objs["Wear_CapeFire"] = mb.finalize(wear_mat("Wear_CapeFire", pbr="molten", emissive_hex="#B82404"), arm_obj)

    return objs


def build_human_base_glb():
    clear_scene()
    arm_obj = create_armature("HumanRig", make_human_bone_defs(scale=1.0, cape_chain=True))
    build_human_base_meshes(arm_obj, scale=1.0, female=False, tintable_mode=True)
    build_human_wearable_meshes(arm_obj, scale=1.0)
    clips_meta = author_all_29_human_animations(arm_obj, scale=1.0)
    out = CHAR_OUT_DIR / "human_base.glb"
    export_glb(out, has_rig=True, has_anims=True)
    return out, clips_meta


# ==============================================================================
# PART 2: MODULAR HDOS EQUIPMENT & APPEARANCE PACK (37 MESHES — GLEAMING METAL PBR!)
# ==============================================================================
def add_hair_long_geom(mb: OSRSMeshBuilder, z0=0.0, s=1.0, color="#F2F2F2", weights=None):
    """Upgraded HDOS layered shoulder-length flowing hair framing face & cascading smoothly down back!"""
    c_rgb = hex_to_srgb(color) if isinstance(color, str) else color
    c_sh = shade_srgb(c_rgb, 0.88)
    c_hi = shade_srgb(c_rgb, 1.06)
    mb.add_loft([
        {"c": (0,  0.022 * s, z0 + 0.100 * s), "rx": 0.100 * s, "ry": 0.108 * s, "n": 14, "rot": math.pi / 14, "w": weights, "front_y": 0.72, "back_y": 1.18},
        {"c": (0,  0.008 * s, z0 + 0.180 * s), "rx": 0.104 * s, "ry": 0.118 * s, "n": 14, "rot": math.pi / 14, "w": weights},
        {"c": (0,  0.005 * s, z0 + 0.232 * s), "rx": 0.095 * s, "ry": 0.108 * s, "n": 14, "rot": math.pi / 14, "w": weights},
        {"c": (0,  0.006 * s, z0 + 0.268 * s), "rx": 0.056 * s, "ry": 0.068 * s, "n": 14, "rot": math.pi / 14, "w": weights},
    ], color=c_rgb, ring_colors=[c_sh, c_rgb, c_hi], cap_bottom=True, cap_top=True, smooth=True)
    # Layered flowing back cascade locks
    mb.add_loft([
        ([(-0.112 * s, 0.095 * s, z0 - 0.13 * s), ( 0.112 * s, 0.095 * s, z0 - 0.13 * s),
          ( 0.092 * s, 0.132 * s, z0 - 0.13 * s), (-0.092 * s, 0.132 * s, z0 - 0.13 * s)], weights),
        ([(-0.106 * s, 0.065 * s, z0 - 0.02 * s), ( 0.106 * s, 0.065 * s, z0 - 0.02 * s),
          ( 0.098 * s, 0.128 * s, z0 - 0.02 * s), (-0.098 * s, 0.128 * s, z0 - 0.02 * s)], weights),
        ([(-0.098 * s, 0.050 * s, z0 + 0.09 * s), ( 0.098 * s, 0.050 * s, z0 + 0.09 * s),
          ( 0.092 * s, 0.120 * s, z0 + 0.09 * s), (-0.092 * s, 0.120 * s, z0 + 0.09 * s)], weights),
        ([(-0.092 * s, 0.038 * s, z0 + 0.18 * s), ( 0.092 * s, 0.038 * s, z0 + 0.18 * s),
          ( 0.086 * s, 0.112 * s, z0 + 0.18 * s), (-0.086 * s, 0.112 * s, z0 + 0.18 * s)], weights),
    ], color=c_rgb, ring_colors=[c_sh, c_rgb, c_hi], cap_bottom=True, cap_top=True, smooth=True)
    # Face-framing tapered side locks & soft parted forehead sweep
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.094 * s, -0.012 * s, z0 + 0.165 * s), 0.024 * s, 0.036 * s, weights),
            ((sx * 0.102 * s, -0.020 * s, z0 + 0.055 * s), 0.022 * s, 0.032 * s, weights),
            ((sx * 0.098 * s, -0.014 * s, z0 - 0.065 * s), 0.014 * s, 0.020 * s, weights),
        ], color=c_rgb, ring_colors=[c_hi, c_sh], n_sides=8, smooth=True)
        mb.add_wedge(
            (sx * 0.048 * s, -0.094 * s, z0 + 0.194 * s), (0.066 * s, 0.032 * s, 0.036 * s),
            taper_top=(0.75, 0.7), color=c_hi, weights=weights, rot_euler=(math.radians(-16), sx * math.radians(22), 0), smooth=True,
        )


def add_hair_spiky_geom(mb: OSRSMeshBuilder, z0=0.0, s=1.0, color="#F2F2F2", weights=None):
    """Upgraded HDOS heroic layered spiky hair w/ dynamic swept crown & temple spikes!"""
    add_hair_short_geom(mb, z0, s, color, weights)
    c_rgb = hex_to_srgb(color) if isinstance(color, str) else color
    c_hi = shade_srgb(c_rgb, 1.08)
    spikes = [
        (( 0.000, -0.062, 0.278), (0.044, 0.058, 0.092), (-28,  0, 0)),
        (( 0.000,  0.008, 0.296), (0.048, 0.062, 0.104), (  8,  0, 0)),
        (( 0.000,  0.080, 0.272), (0.046, 0.058, 0.092), ( 38,  0, 0)),
        (( 0.064, -0.024, 0.268), (0.040, 0.050, 0.082), (-14, -28, 0)),
        ((-0.064, -0.024, 0.268), (0.040, 0.050, 0.082), (-14,  28, 0)),
        (( 0.068,  0.048, 0.256), (0.040, 0.050, 0.082), ( 20, -34, 0)),
        ((-0.068,  0.048, 0.256), (0.040, 0.050, 0.082), ( 20,  34, 0)),
        (( 0.086,  0.008, 0.214), (0.032, 0.040, 0.064), (  4, -56, 0)),
        ((-0.086,  0.008, 0.214), (0.032, 0.040, 0.064), (  4,  56, 0)),
    ]
    for pos, dim, rot in spikes:
        mb.add_wedge(
            (pos[0] * s, pos[1] * s, z0 + pos[2] * s), (dim[0] * s, dim[1] * s, dim[2] * s),
            taper_top=(0.14, 0.14), color=c_hi, weights=weights,
            rot_euler=tuple(math.radians(a) for a in rot), smooth=False,
        )


def add_hair_ponytail_geom(mb: OSRSMeshBuilder, z0=0.0, s=1.0, color="#F2F2F2", weights=None):
    """Upgraded HDOS swept ponytail w/ sculpted ribbon tie & cascading curved tail!"""
    add_hair_short_geom(mb, z0, s, color, weights)
    c_rgb = hex_to_srgb(color) if isinstance(color, str) else color
    c_tie = shade_srgb(c_rgb, 0.62)
    c_hi = shade_srgb(c_rgb, 1.06)
    mb.add_lobe((0, 0.106 * s, z0 + 0.175 * s), (0.034 * s, 0.024 * s, 0.034 * s), c_tie, weights, subdiv=2, smooth=True)
    mb.add_limb([
        ((0, 0.104 * s, z0 + 0.175 * s), 0.026 * s, 0.026 * s, weights),
        ((0, 0.158 * s, z0 + 0.158 * s), 0.044 * s, 0.040 * s, weights),
        ((0, 0.184 * s, z0 + 0.072 * s), 0.040 * s, 0.036 * s, weights),
        ((0, 0.176 * s, z0 - 0.028 * s), 0.028 * s, 0.025 * s, weights),
        ((0, 0.162 * s, z0 - 0.095 * s), 0.012 * s, 0.012 * s, weights),
    ], color=c_rgb, ring_colors=[c_hi, c_rgb, c_rgb, shade_srgb(c_rgb, 0.88)], n_sides=10, smooth=True)


def add_beard_full_geom(mb: OSRSMeshBuilder, z0=0.0, s=1.0, color="#F2F2F2", weights=None):
    """Thick sculpted medieval full beard wrapping jaw & chin proudly outside 16-sided Body_Skin + layered mustache!"""
    c_rgb = hex_to_srgb(color) if isinstance(color, str) else color
    c_sh = shade_srgb(c_rgb, 0.90)
    mb.add_loft([
        {"c": (0, -0.072 * s, z0 - 0.098 * s), "rx": 0.024 * s, "ry": 0.026 * s, "n": 12, "w": weights},
        {"c": (0, -0.066 * s, z0 - 0.018 * s), "rx": 0.066 * s, "ry": 0.060 * s, "n": 12, "w": weights},
        {"c": (0, -0.052 * s, z0 + 0.042 * s), "rx": 0.084 * s, "ry": 0.076 * s, "n": 12, "w": weights},
        {"c": (0, -0.030 * s, z0 + 0.088 * s), "rx": 0.096 * s, "ry": 0.084 * s, "n": 12, "w": weights, "front_y": 1.14},
    ], color=c_rgb, ring_colors=[c_sh, c_rgb, c_rgb], cap_bottom=True, cap_top=True, smooth=True)
    # Sculpted curved handlebar/medieval mustache sitting +1.5cm proud of upper lip
    for sx in (-1.0, 1.0):
        mb.add_wedge(
            (sx * 0.030 * s, -0.110 * s, z0 + 0.074 * s), (0.060 * s, 0.030 * s, 0.024 * s),
            taper_top=(0.82, 0.78), color=c_sh, weights=weights,
            rot_euler=(0.0, sx * math.radians(-10), sx * math.radians(14)), smooth=True,
        )


def add_beard_trimmed_geom(mb: OSRSMeshBuilder, z0=0.0, s=1.0, color="#F2F2F2", weights=None):
    """Distinct neat sculpted goatee / trimmed chin-beard + crisp mustache & cheek-line strap inflated +1.6cm cleanly outside sculpted Body_Skin!"""
    c_rgb = hex_to_srgb(color) if isinstance(color, str) else color
    c_sh = shade_srgb(c_rgb, 0.90)
    # Neat sculpted goatee proudly enclosing sculpted chin/jaw (ZERO cheek/chin skin bleed!)
    mb.add_loft([
        {"c": (0, -0.078 * s, z0 - 0.022 * s), "rx": 0.028 * s, "ry": 0.028 * s, "n": 12, "w": weights},
        {"c": (0, -0.084 * s, z0 + 0.014 * s), "rx": 0.056 * s, "ry": 0.046 * s, "n": 12, "w": weights, "front_y": 1.14},
        {"c": (0, -0.080 * s, z0 + 0.048 * s), "rx": 0.060 * s, "ry": 0.044 * s, "n": 12, "w": weights},
    ], color=c_rgb, ring_colors=[c_sh, c_rgb], cap_bottom=True, cap_top=True, smooth=True)
    # Crisp neat trimmed mustache + full uninterrupted jaw-line chinstrap inflated cleanly outside lower cheeks!
    for sx in (-1.0, 1.0):
        mb.add_wedge(
            (sx * 0.028 * s, -0.112 * s, z0 + 0.075 * s), (0.056 * s, 0.026 * s, 0.020 * s),
            taper_top=(0.85, 0.80), color=c_sh, weights=weights,
            rot_euler=(0.0, sx * math.radians(-8), sx * math.radians(14)), smooth=True,
        )
        mb.add_limb([
            ((sx * 0.050 * s, -0.084 * s, z0 + 0.026 * s), 0.014 * s, 0.016 * s, weights),
            ((sx * 0.082 * s, -0.054 * s, z0 + 0.058 * s), 0.014 * s, 0.016 * s, weights),
            ((sx * 0.095 * s, -0.018 * s, z0 + 0.098 * s), 0.011 * s, 0.014 * s, weights),
        ], color=c_sh, n_sides=8, smooth=True)


def add_helm_full_geom(mb: OSRSMeshBuilder, z0=0.0, s=1.0, color="#F2F2F2", weights=None):
    """AAA Gleaming HDOS Gothic Full-Helm w/ beveled faceplate keel, framed T-visor, cheek breath-louvers, crown ridge & swept knight plume!"""
    base_rgb = hex_to_srgb(color) if isinstance(color, str) else color
    trim_rgb = shade_srgb(base_rgb, 1.12)
    dark_rgb = shade_srgb(base_rgb, 0.72)
    mb.add_loft([
        {"c": (0, -0.008 * s, z0 - 0.015 * s), "rx": 0.102 * s, "ry": 0.116 * s, "n": 14, "rot": math.pi / 14, "w": weights, "keel_front": 0.020 * s},
        {"c": (0, -0.008 * s, z0 + 0.065 * s), "rx": 0.110 * s, "ry": 0.124 * s, "n": 14, "rot": math.pi / 14, "w": weights, "keel_front": 0.026 * s},
        {"c": (0, -0.004 * s, z0 + 0.155 * s), "rx": 0.114 * s, "ry": 0.128 * s, "n": 14, "rot": math.pi / 14, "w": weights, "keel_front": 0.024 * s},
        {"c": (0,  0.002 * s, z0 + 0.230 * s), "rx": 0.100 * s, "ry": 0.116 * s, "n": 14, "rot": math.pi / 14, "w": weights, "keel_front": 0.014 * s},
        {"c": (0,  0.008 * s, z0 + 0.282 * s), "rx": 0.048 * s, "ry": 0.068 * s, "n": 14, "rot": math.pi / 14, "w": weights},
    ], color=base_rgb, ring_colors=[dark_rgb, base_rgb, trim_rgb, base_rgb], cap_bottom=True, cap_top=True, smooth=True)
    # Raised riveted brow reinforcement band & sharp central crown crest ridge
    mb.add_loft([
        {"c": (0, -0.004 * s, z0 + 0.150 * s), "rx": 0.117 * s, "ry": 0.132 * s, "n": 14, "rot": math.pi / 14, "w": weights, "keel_front": 0.025 * s},
        {"c": (0, -0.003 * s, z0 + 0.172 * s), "rx": 0.116 * s, "ry": 0.130 * s, "n": 14, "rot": math.pi / 14, "w": weights, "keel_front": 0.023 * s},
    ], color=trim_rgb, cap_bottom=True, cap_top=True, smooth=False)
    mb.add_wedge((0.0, 0.008 * s, z0 + 0.282 * s), (0.026 * s, 0.192 * s, 0.044 * s), taper_top=(0.45, 0.78), color=trim_rgb, weights=weights, smooth=False)
    # Iconic swept flowing knight crest plume arching gracefully backward over the crown!
    mb.add_limb([
        ((0.0, -0.042 * s, z0 + 0.296 * s), 0.018 * s, 0.022 * s, weights),
        ((0.0,  0.020 * s, z0 + 0.340 * s), 0.028 * s, 0.036 * s, weights),
        ((0.0,  0.105 * s, z0 + 0.328 * s), 0.026 * s, 0.034 * s, weights),
        ((0.0,  0.168 * s, z0 + 0.260 * s), 0.020 * s, 0.028 * s, weights),
        ((0.0,  0.192 * s, z0 + 0.168 * s), 0.010 * s, 0.014 * s, weights),
    ], color=trim_rgb, ring_colors=[trim_rgb, base_rgb, dark_rgb, dark_rgb], n_sides=8, smooth=True)
    # Deep black curved 4-segment convex-hugging T-visor slit (follows the exact faceplate ellipse — ZERO overhang & ZERO occlusion!)
    visor_c = "#101214"
    visor_pts = [(-0.062 * s, -0.136 * s), (-0.032 * s, -0.154 * s), (0.0, -0.162 * s), (0.032 * s, -0.154 * s), (0.062 * s, -0.136 * s)]
    for i in range(len(visor_pts) - 1):
        x0, y0 = visor_pts[i]
        x1, y1 = visor_pts[i + 1]
        mb.add_quad_patch((x0, y0, z0 + 0.116 * s), (x1, y1, z0 + 0.116 * s), (x1, y1, z0 + 0.141 * s), (x0, y0, z0 + 0.141 * s), visor_c, weights, 0.04)
    # Crisp central vertical T-visor breathing slit hugging the front keel
    mb.add_quad_patch((-0.012 * s, -0.163 * s, z0 + 0.022 * s), (0.012 * s, -0.163 * s, z0 + 0.022 * s), (0.013 * s, -0.163 * s, z0 + 0.132 * s), (-0.013 * s, -0.163 * s, z0 + 0.132 * s), visor_c, weights, 0.04)
    for sx in (-1.0, 1.0):
        for lz in (0.044, 0.068, 0.090):
            mb.add_wedge(
                (sx * 0.056 * s, -0.131 * s, z0 + lz * s), (0.028 * s, 0.009 * s, 0.008 * s),
                taper_top=(0.95, 0.95), color=visor_c, weights=weights,
                rot_euler=(0, 0, sx * math.radians(32)), smooth=False, ao_strength=0.05,
            )


def add_helm_med_geom(mb: OSRSMeshBuilder, z0=0.0, s=1.0, color="#F2F2F2", weights=None):
    """AAA Sculpted HDOS Med-Helm w/ rolled riveted brow band, flush forged nasal bar, cheek plates, lobster-tail neck guard & finial!"""
    base_rgb = hex_to_srgb(color) if isinstance(color, str) else color
    rim_rgb = shade_srgb(base_rgb, 1.12)
    mb.add_loft([
        {"c": (0, 0.002 * s, z0 + 0.144 * s), "rx": 0.112 * s, "ry": 0.122 * s, "n": 14, "rot": math.pi / 14, "w": weights},
        {"c": (0, 0.002 * s, z0 + 0.174 * s), "rx": 0.116 * s, "ry": 0.126 * s, "n": 14, "rot": math.pi / 14, "w": weights},
        {"c": (0, 0.004 * s, z0 + 0.230 * s), "rx": 0.098 * s, "ry": 0.110 * s, "n": 14, "rot": math.pi / 14, "w": weights},
        {"c": (0, 0.006 * s, z0 + 0.278 * s), "rx": 0.044 * s, "ry": 0.054 * s, "n": 14, "rot": math.pi / 14, "w": weights},
    ], color=base_rgb, ring_colors=[rim_rgb, base_rgb, rim_rgb], cap_bottom=True, cap_top=True, smooth=True)
    # Top finial knob + flared neck guard + sleek flush nasal nose-guard
    mb.add_lobe((0.0, 0.006 * s, z0 + 0.292 * s), (0.018 * s, 0.018 * s, 0.022 * s), color=rim_rgb, weights=weights, subdiv=1, smooth=True)
    mb.add_wedge((0.0, 0.098 * s, z0 + 0.096 * s), (0.172 * s, 0.036 * s, 0.120 * s), taper_top=(0.88, 0.78), color=base_rgb, weights=weights, rot_euler=(math.radians(14), 0, 0), smooth=True)
    mb.add_wedge((0.0, 0.110 * s, z0 + 0.044 * s), (0.184 * s, 0.028 * s, 0.034 * s), taper_top=(0.94, 0.90), color=rim_rgb, weights=weights, rot_euler=(math.radians(24), 0, 0), smooth=False)
    for sx in (-1.0, 1.0):
        mb.add_wedge((sx * 0.100 * s, -0.006 * s, z0 + 0.094 * s), (0.024 * s, 0.074 * s, 0.118 * s), taper_top=(0.95, 1.05), color=base_rgb, weights=weights, rot_euler=(0, sx * math.radians(-6), 0), smooth=True)
    mb.add_limb([
        ((0.0, -0.119 * s, z0 + 0.160 * s), 0.012 * s, 0.010 * s, weights),
        ((0.0, -0.120 * s, z0 + 0.114 * s), 0.011 * s, 0.010 * s, weights),
        ((0.0, -0.114 * s, z0 + 0.072 * s), 0.009 * s, 0.009 * s, weights),
    ], color=rim_rgb, n_sides=6, smooth=False)


def add_hat_wizard_geom(mb: OSRSMeshBuilder, z0=0.0, s=1.0, color="#F2F2F2", band_color="#C9A030", weights=None):
    """AAA Iconic Crooked Pointed Wizard Hat w/ wavy curled brim, gold hatband, brass front buckle & spiral bent tip!"""
    base_rgb = hex_to_srgb(color) if isinstance(color, str) else color
    band_rgb = hex_to_srgb(band_color) if isinstance(band_color, str) else band_color
    dark_rgb = shade_srgb(base_rgb, 0.80)
    # Wavy organic curled brim (16 sides with subtle front dip & side curl!)
    n_brim = 16
    brim_rings = []
    for rz, rx, ry, wave_amp in ((0.170, 0.236, 0.246, 0.012), (0.188, 0.228, 0.238, 0.014), (0.198, 0.106, 0.116, 0.002)):
        pts = []
        for k in range(n_brim):
            a = 2.0 * math.pi * k / n_brim
            dz_w = math.cos(2.0 * a) * wave_amp + math.sin(a) * wave_amp * 0.4
            pts.append((math.cos(a) * rx * s, (0.005 + math.sin(a) * ry) * s, z0 + (rz + dz_w) * s))
        brim_rings.append((pts, weights))
    mb.add_loft(brim_rings, color=base_rgb, ring_colors=[dark_rgb, base_rgb], cap_bottom=True, cap_top=False, smooth=True)
    # Crooked crumpled wizard cone curving backward & slightly sideways w/ contrast band & buckle!
    mb.add_loft([
        {"c": (0.000,      0.005 * s, z0 + 0.192 * s), "rx": 0.108 * s, "ry": 0.118 * s, "n": 14, "rot": math.pi / 14, "w": weights},
        {"c": (0.000,      0.012 * s, z0 + 0.238 * s), "rx": 0.100 * s, "ry": 0.108 * s, "n": 14, "rot": math.pi / 14, "w": weights},
        {"c": (0.012 * s,  0.038 * s, z0 + 0.345 * s), "rx": 0.070 * s, "ry": 0.074 * s, "n": 14, "rot": math.pi / 14, "w": weights},
        {"c": (0.036 * s,  0.098 * s, z0 + 0.448 * s), "rx": 0.038 * s, "ry": 0.040 * s, "n": 14, "rot": math.pi / 14, "w": weights},
        {"c": (0.068 * s,  0.172 * s, z0 + 0.515 * s), "rx": 0.018 * s, "ry": 0.018 * s, "n": 14, "rot": math.pi / 14, "w": weights},
        {"c": (0.088 * s,  0.228 * s, z0 + 0.492 * s), "rx": 0.007 * s, "ry": 0.007 * s, "n": 14, "rot": math.pi / 14, "w": weights},
    ], color=base_rgb, ring_colors=[band_rgb, base_rgb, dark_rgb, base_rgb, base_rgb], cap_bottom=False, cap_top=True, smooth=True)
    # Front arcane hatband buckle
    mb.add_wedge((0.0, -0.108 * s, z0 + 0.218 * s), (0.046 * s, 0.018 * s, 0.040 * s), taper_top=(0.90, 0.90), color=shade_srgb(band_rgb, 1.15), weights=weights, smooth=False)


def add_hat_chef_geom(mb: OSRSMeshBuilder, z0=0.0, s=1.0, color="#F7F4ED", weights=None):
    c_main = hex_to_srgb(color) if isinstance(color, str) else color
    c_band = shade_srgb(c_main, 0.90)
    mb.add_loft([
        {"c": (0, 0.002 * s, z0 + 0.165 * s), "rx": 0.105 * s, "ry": 0.115 * s, "n": 12, "rot": math.pi / 12, "w": weights},
        {"c": (0, 0.002 * s, z0 + 0.235 * s), "rx": 0.108 * s, "ry": 0.118 * s, "n": 12, "rot": math.pi / 12, "w": weights},
        {"c": (0, 0.008 * s, z0 + 0.295 * s), "rx": 0.150 * s, "ry": 0.158 * s, "n": 12, "rot": math.pi / 12, "w": weights},
        {"c": (0, 0.014 * s, z0 + 0.375 * s), "rx": 0.158 * s, "ry": 0.165 * s, "n": 12, "rot": math.pi / 12, "w": weights},
        {"c": (0, 0.016 * s, z0 + 0.432 * s), "rx": 0.108 * s, "ry": 0.115 * s, "n": 12, "rot": math.pi / 12, "w": weights},
    ], color=c_main, ring_colors=[c_band, c_main, c_main, c_main], cap_bottom=True, cap_top=True, smooth=True)
    for k in range(5):
        ang = k * (2.0 * math.pi / 5.0)
        mb.add_lobe(
            (math.cos(ang) * 0.065 * s, 0.012 * s + math.sin(ang) * 0.065 * s, z0 + 0.410 * s),
            (0.066 * s, 0.066 * s, 0.054 * s), color=c_main, weights=weights, subdiv=2, smooth=True,
        )


def add_platebody_geom(mb: OSRSMeshBuilder, z0=0.0, s=1.0, color="#F2F2F2", trim_color=None, weights_chest=None, weights_sh_L=None, weights_sh_R=None):
    base_rgb = hex_to_srgb(color) if isinstance(color, str) else color
    trim_rgb = hex_to_srgb(trim_color) if isinstance(trim_color, str) else (trim_color or shade_srgb(base_rgb, 0.72))
    wc = weights_chest
    mb.add_loft([
        {"c": (0, 0.0, z0 - 0.30 * s),      "rx": 0.180 * s, "ry": 0.120 * s, "n": 12, "rot": math.pi / 12, "w": wc},
        {"c": (0, 0.0, z0 - 0.20 * s),      "rx": 0.164 * s, "ry": 0.110 * s, "n": 12, "rot": math.pi / 12, "w": wc},
        {"c": (0, -0.006 * s, z0 - 0.04 * s), "rx": 0.218 * s, "ry": 0.136 * s, "n": 12, "rot": math.pi / 12, "w": wc, "keel_front": 0.032 * s},
        {"c": (0, -0.008 * s, z0 + 0.14 * s), "rx": 0.256 * s, "ry": 0.146 * s, "n": 12, "rot": math.pi / 12, "w": wc, "keel_front": 0.036 * s},
        {"c": (0,  0.002 * s, z0 + 0.23 * s), "rx": 0.186 * s, "ry": 0.110 * s, "n": 12, "rot": math.pi / 12, "w": wc},
    ], color=base_rgb, ring_colors=[trim_rgb, base_rgb, base_rgb, base_rgb], cap_bottom=True, cap_top=True, smooth=True)
    for sx, ws in ((1.0, weights_sh_L or wc), (-1.0, weights_sh_R or wc)):
        # Heroic sculpted HDOS shoulder pauldrons
        mb.add_wedge(
            (sx * 0.246 * s, 0.0, z0 + 0.192 * s), (0.140 * s, 0.168 * s, 0.118 * s),
            taper_top=(0.70, 0.72), color=shade_srgb(base_rgb, 1.08), weights=ws,
            rot_euler=(0, sx * math.radians(24), 0), smooth=False,
        )
        if wc is not None:
            # Skinned NPC platebody: full articulated upper-arm brassards + elbow couters
            mb.add_loft([
                {"c": (sx * 0.242 * s, 0.014 * s, z0 - 0.10 * s), "rx": 0.062 * s, "ry": 0.062 * s, "n": 10, "w": ws},
                {"c": (sx * 0.236 * s, 0.010 * s, z0 + 0.02 * s), "rx": 0.072 * s, "ry": 0.072 * s, "n": 10, "w": ws},
                {"c": (sx * 0.228 * s, 0.004 * s, z0 + 0.15 * s), "rx": 0.080 * s, "ry": 0.080 * s, "n": 10, "w": ws},
            ], color=base_rgb, cap_bottom=True, cap_top=True, smooth=True)
        else:
            # Rigid equipment_pack on Chest: snug curved pauldron skirt stopping cleanly above elbow pivot
            # so ZERO floating rigid stubs appear when arms raise (pairs seamlessly w/ metallic Body_Torso sleeves!)
            mb.add_loft([
                {"c": (sx * 0.232 * s, 0.004 * s, z0 + 0.065 * s), "rx": 0.076 * s, "ry": 0.078 * s, "n": 10, "w": ws},
                {"c": (sx * 0.222 * s, 0.002 * s, z0 + 0.145 * s), "rx": 0.084 * s, "ry": 0.084 * s, "n": 10, "w": ws},
                {"c": (sx * 0.200 * s, 0.000,     z0 + 0.205 * s), "rx": 0.074 * s, "ry": 0.076 * s, "n": 10, "w": ws},
            ], color=base_rgb, cap_bottom=True, cap_top=True, smooth=True)


def add_chainbody_geom(mb: OSRSMeshBuilder, z0=0.0, s=1.0, color="#F2F2F2", weights_chest=None, weights_sh_L=None, weights_sh_R=None):
    base_rgb = hex_to_srgb(color) if isinstance(color, str) else color
    alt_rgb = shade_srgb(base_rgb, 0.80)
    wc = weights_chest
    mb.add_loft([
        {"c": (0, 0.0, z0 - 0.34 * s),      "rx": 0.182 * s, "ry": 0.120 * s, "n": 12, "rot": math.pi / 12, "w": wc},
        {"c": (0, 0.0, z0 - 0.21 * s),      "rx": 0.160 * s, "ry": 0.108 * s, "n": 12, "rot": math.pi / 12, "w": wc},
        {"c": (0, -0.004 * s, z0 - 0.04 * s), "rx": 0.208 * s, "ry": 0.132 * s, "n": 12, "rot": math.pi / 12, "w": wc},
        {"c": (0, -0.004 * s, z0 + 0.14 * s), "rx": 0.244 * s, "ry": 0.140 * s, "n": 12, "rot": math.pi / 12, "w": wc},
        {"c": (0,  0.002 * s, z0 + 0.23 * s), "rx": 0.174 * s, "ry": 0.106 * s, "n": 12, "rot": math.pi / 12, "w": wc},
    ], color=base_rgb, checkered_color=alt_rgb, cap_bottom=True, cap_top=True, smooth=True)
    for sx, ws in ((1.0, weights_sh_L or wc), (-1.0, weights_sh_R or wc)):
        low_z = (z0 - 0.04 * s) if wc is not None else (z0 + 0.065 * s)
        mb.add_loft([
            {"c": (sx * 0.228 * s, 0.005 * s, low_z),          "rx": 0.072 * s, "ry": 0.072 * s, "n": 10, "w": ws},
            {"c": (sx * 0.220 * s, 0.003 * s, z0 + 0.13 * s),  "rx": 0.078 * s, "ry": 0.078 * s, "n": 10, "w": ws},
            {"c": (sx * 0.195 * s, 0.000,     z0 + 0.195 * s), "rx": 0.072 * s, "ry": 0.072 * s, "n": 10, "w": ws},
        ], color=base_rgb, checkered_color=alt_rgb, cap_bottom=True, cap_top=True, smooth=True)


def add_robe_top_geom(mb: OSRSMeshBuilder, z0=0.0, s=1.0, color="#F2F2F2", trim_color="#A0A0A0", weights_chest=None, weights_sh_L=None, weights_sh_R=None, full_length=False):
    base_rgb = hex_to_srgb(color) if isinstance(color, str) else color
    trim_rgb = hex_to_srgb(trim_color) if isinstance(trim_color, str) else trim_color
    wc = weights_chest
    rings = []
    if full_length:
        rings.append({"c": (0, 0.0, z0 - 1.12 * s), "rx": 0.275 * s, "ry": 0.195 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 0.3, "Thigh_L": 0.35, "Thigh_R": 0.35} if wc else None})
        rings.append({"c": (0, 0.0, z0 - 0.72 * s), "rx": 0.225 * s, "ry": 0.155 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 0.6, "Thigh_L": 0.2, "Thigh_R": 0.2} if wc else None})
    rings.extend([
        {"c": (0, 0.0, z0 - 0.36 * s),      "rx": 0.204 * s, "ry": 0.138 * s, "n": 12, "rot": math.pi / 12, "w": wc},
        {"c": (0, 0.0, z0 - 0.22 * s),      "rx": 0.174 * s, "ry": 0.124 * s, "n": 12, "rot": math.pi / 12, "w": wc},
        {"c": (0, 0.0, z0 - 0.16 * s),      "rx": 0.180 * s, "ry": 0.128 * s, "n": 12, "rot": math.pi / 12, "w": wc},
        {"c": (0, -0.004 * s, z0 + 0.04 * s), "rx": 0.228 * s, "ry": 0.146 * s, "n": 12, "rot": math.pi / 12, "w": wc},
        {"c": (0, -0.002 * s, z0 + 0.17 * s), "rx": 0.252 * s, "ry": 0.150 * s, "n": 12, "rot": math.pi / 12, "w": wc},
        {"c": (0,  0.002 * s, z0 + 0.23 * s), "rx": 0.178 * s, "ry": 0.112 * s, "n": 12, "rot": math.pi / 12, "w": wc},
    ])
    rc = [base_rgb] * (len(rings) - 1)
    rc[3 if full_length else 1] = trim_rgb
    mb.add_loft(rings, color=base_rgb, ring_colors=rc, cap_bottom=True, cap_top=True, smooth=True)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        if wc is not None:
            # Skinned NPC robes (dark_wizard, monk): full flowing wizard bell-sleeves!
            ua_w = {f"UpperArm_{side}": 1.0}
            el_w = {f"UpperArm_{side}": 0.5, f"Forearm_{side}": 0.5}
            fa_w = {f"Forearm_{side}": 1.0}
            sh_w = {"Chest": 0.4, f"UpperArm_{side}": 0.6}
            mb.add_loft([
                {"c": (sx * 0.245 * s, -0.016 * s, z0 - 0.30 * s), "rx": 0.082 * s, "ry": 0.086 * s, "n": 10, "w": fa_w},
                {"c": (sx * 0.236 * s,  0.012 * s, z0 - 0.10 * s), "rx": 0.066 * s, "ry": 0.068 * s, "n": 10, "w": el_w},
                {"c": (sx * 0.220 * s,  0.008 * s, z0 + 0.05 * s), "rx": 0.068 * s, "ry": 0.068 * s, "n": 10, "w": ua_w},
                {"c": (sx * 0.205 * s,  0.002 * s, z0 + 0.17 * s), "rx": 0.074 * s, "ry": 0.074 * s, "n": 10, "w": sh_w},
            ], color=base_rgb, ring_colors=[trim_rgb, base_rgb, base_rgb], cap_bottom=True, cap_top=True, smooth=True)
        else:
            # Rigid equipment_pack robe_top on Chest: flared wizard shoulder mantle caps (pairs w/ robe-tinted Body_Torso arms!)
            mb.add_loft([
                {"c": (sx * 0.238 * s,  0.004 * s, z0 + 0.06 * s), "rx": 0.082 * s, "ry": 0.084 * s, "n": 10, "w": None},
                {"c": (sx * 0.224 * s,  0.002 * s, z0 + 0.14 * s), "rx": 0.084 * s, "ry": 0.084 * s, "n": 10, "w": None},
                {"c": (sx * 0.202 * s,  0.000,     z0 + 0.20 * s), "rx": 0.076 * s, "ry": 0.078 * s, "n": 10, "w": None},
            ], color=base_rgb, ring_colors=[trim_rgb, base_rgb], cap_bottom=True, cap_top=True, smooth=True)


def add_cape_geom(mb: OSRSMeshBuilder, origin=(0, 0, 0), s=1.0, color="#F2F2F2", trim_color=None, weights=None):
    """Graceful S-draped HDOS cloth cloak sweeping cleanly behind Wear_Platebody, Wear_LegsSkirt & Wear_RobeBottom (ZERO back/skirt clipping!)."""
    ox, oy, oz = origin
    base_rgb = hex_to_srgb(color) if isinstance(color, str) else color
    trim_rgb = hex_to_srgb(trim_color) if isinstance(trim_color, str) else (trim_color or shade_srgb(base_rgb, 0.85))
    sections = [
        ( 0.00 * s, 0.19 * s, 0.048 * s, 0.017 * s),
        (-0.24 * s, 0.21 * s, 0.072 * s, 0.016 * s),
        (-0.54 * s, 0.24 * s, 0.105 * s, 0.015 * s),
        (-0.82 * s, 0.26 * s, 0.132 * s, 0.014 * s),
        (-1.02 * s, 0.25 * s, 0.145 * s, 0.011 * s),
    ]
    rings = []
    for dz, hw, by, th in sections:
        pts = [
            (ox - hw,        oy + by - 0.016 * s, oz + dz),
            (ox - hw * 0.45, oy + by - th,        oz + dz),
            (ox,             oy + by - th * 0.4,  oz + dz),
            (ox + hw * 0.45, oy + by - th,        oz + dz),
            (ox + hw,        oy + by - 0.016 * s, oz + dz),
            (ox + hw * 0.50, oy + by + th,        oz + dz),
            (ox,             oy + by + th * 1.4,  oz + dz),
            (ox - hw * 0.50, oy + by + th,        oz + dz),
        ]
        rings.append((pts, weights))
    mb.add_loft(rings, color=base_rgb, ring_colors=[base_rgb, base_rgb, base_rgb, trim_rgb], cap_bottom=True, cap_top=True, smooth=True)
    mb.add_wedge((ox, oy + 0.022 * s, oz + 0.020 * s), (0.35 * s, 0.072 * s, 0.036 * s), taper_top=(0.88, 0.8), color=trim_rgb, weights=weights, smooth=True)


def add_shield_geom(mb: OSRSMeshBuilder, kind: str, origin=(0, 0, 0), s=1.0, color="#F2F2F2", weights=None):
    """
    Build iconic OSRS shields at Shield_L origin, angled ~26 deg forward-outward around Z
    so kiteshields/sq/wood/anti-dragon shields read BOLDLY from front, 3/4, AND rear camera angles!
    """
    ox, oy, oz = origin
    # Rotate local shield points by -26 deg around Z so outer face (+X) turns toward front-left (+X, -Y)!
    ang_rad = math.radians(-26.0)
    ca, sa = math.cos(ang_rad), math.sin(ang_rad)
    def tx_pt(lx, ly, lz):
        return (ox + lx * ca - ly * sa, oy + lx * sa + ly * ca, oz + lz)

    if kind == "kite":
        c_face = hex_to_srgb(color) if isinstance(color, str) else color
        c_rim = shade_srgb(c_face, 1.15)
        c_dk = shade_srgb(c_face, 0.78)
        c_back = shade_srgb(c_face, 0.64)
        outline = [
            (-0.245 * s,  0.305 * s), ( 0.000,      0.348 * s), ( 0.245 * s,  0.305 * s),
            ( 0.235 * s,  0.040 * s), ( 0.155 * s, -0.185 * s), ( 0.000,     -0.370 * s),
            (-0.155 * s, -0.185 * s), (-0.235 * s,  0.040 * s),
        ]
        # Curved heraldic kiteshield body + stepped metallic rim border!
        back_ring  = [tx_pt((-0.022 - (py * py) * 0.25) * s, py, pz) for py, pz in outline]
        rim_ring   = [tx_pt(( 0.032 - (py * py) * 0.25) * s, py, pz) for py, pz in outline]
        step_ring  = [tx_pt(( 0.048 - (py * py) * 0.20) * s, py * 0.84, pz * 0.86) for py, pz in outline]
        inner_ring = [tx_pt(( 0.078 - (py * py) * 0.12) * s, py * 0.42, pz * 0.62) for py, pz in outline]
        mb.add_loft([(back_ring, weights), (rim_ring, weights), (step_ring, weights), (inner_ring, weights)],
                    color=c_face, ring_colors=[c_rim, c_dk, c_face], top_color=c_face, bottom_color=c_back,
                    cap_bottom=True, cap_top=True, smooth=False)
        # Beveled central heraldic cross-ridge + raised faceted center boss & corner rivets!
        mb.add_wedge(tx_pt(0.082 * s, 0, -0.01 * s), (0.034 * s, 0.056 * s, 0.56 * s), taper_top=(0.45, 0.45), color=c_rim, weights=weights, rot_euler=(0, 0, ang_rad), smooth=False)
        mb.add_wedge(tx_pt(0.074 * s, 0,  0.06 * s), (0.026 * s, 0.36 * s, 0.046 * s), taper_top=(0.55, 0.55), color=c_rim, weights=weights, rot_euler=(0, 0, ang_rad), smooth=False)
        mb.add_lobe(tx_pt(0.092 * s, 0, 0.06 * s), (0.032 * s, 0.064 * s, 0.076 * s), color=c_rim, weights=weights, subdiv=2, smooth=False, rot_euler=(0, 0, ang_rad))
        for ry, rz in ((-0.19, 0.26), (0.19, 0.26), (0.0, -0.29)):
            mb.add_lobe(tx_pt(0.040 * s, ry * s, rz * s), (0.014 * s, 0.015 * s, 0.015 * s), color=c_rim, weights=weights, subdiv=1, smooth=False)

    elif kind == "sq":
        c_face = hex_to_srgb(color) if isinstance(color, str) else color
        c_rim = shade_srgb(c_face, 1.15)
        c_dk = shade_srgb(c_face, 0.78)
        outline = [
            (-0.245 * s,  0.245 * s), ( 0.245 * s,  0.245 * s), ( 0.245 * s, -0.105 * s),
            ( 0.165 * s, -0.255 * s), (-0.165 * s, -0.255 * s), (-0.245 * s, -0.105 * s),
        ]
        r0 = [tx_pt(-0.024 * s, py, pz) for py, pz in outline]
        r1 = [tx_pt( 0.032 * s, py, pz) for py, pz in outline]
        r2 = [tx_pt( 0.048 * s, py * 0.84, pz * 0.84) for py, pz in outline]
        r3 = [tx_pt( 0.064 * s, py * 0.66, pz * 0.66) for py, pz in outline]
        mb.add_loft([(r0, weights), (r1, weights), (r2, weights), (r3, weights)], color=c_face, ring_colors=[c_rim, c_dk, c_face], cap_bottom=True, cap_top=True, smooth=False)
        mb.add_lobe(tx_pt(0.072 * s, 0, 0), (0.046 * s, 0.096 * s, 0.096 * s), color=c_rim, weights=weights, subdiv=2, smooth=True, rot_euler=(0, 0, ang_rad))
        for ry, rz in ((-0.19, 0.19), (0.19, 0.19), (-0.19, -0.12), (0.19, -0.12)):
            mb.add_lobe(tx_pt(0.046 * s, ry * s, rz * s), (0.015 * s, 0.016 * s, 0.016 * s), color=c_rim, weights=weights, subdiv=1, smooth=False)

    elif kind == "wood":
        c_wood1 = hex_to_srgb("#825830")
        c_wood2 = hex_to_srgb("#664220")
        c_iron = hex_to_srgb("#78808A")
        c_iron_hi = shade_srgb(c_iron, 1.18)
        n = 16
        r = 0.266 * s
        pts0 = [tx_pt(-0.022 * s, math.cos(2 * math.pi * i / n) * r, math.sin(2 * math.pi * i / n) * r) for i in range(n)]
        pts1 = [tx_pt( 0.030 * s, math.cos(2 * math.pi * i / n) * r, math.sin(2 * math.pi * i / n) * r) for i in range(n)]
        pts2 = [tx_pt( 0.036 * s, math.cos(2 * math.pi * i / n) * r * 0.90, math.sin(2 * math.pi * i / n) * r * 0.90) for i in range(n)]
        mb.add_loft([(pts0, weights), (pts1, weights), (pts2, weights)], color=c_iron, ring_colors=[c_iron, c_wood1], top_color=c_wood1, cap_bottom=True, cap_top=True, smooth=True)
        for k, py in enumerate((-0.14, -0.048, 0.048, 0.14)):
            mb.add_wedge(
                tx_pt(0.036 * s, py * s, 0), (0.014 * s, 0.074 * s, 0.43 * s * (1.0 - abs(py) * 1.4)),
                taper_top=(0.95, 0.92), color=(c_wood1 if k % 2 == 0 else c_wood2), weights=weights, rot_euler=(0, 0, ang_rad), smooth=False,
            )
        mb.add_wedge(tx_pt(0.044 * s, 0, 0), (0.016 * s, 0.45 * s, 0.042 * s), taper_top=(0.9, 0.9), color=c_iron, weights=weights, rot_euler=(0, 0, ang_rad), smooth=False)
        mb.add_wedge(tx_pt(0.044 * s, 0, 0), (0.016 * s, 0.042 * s, 0.45 * s), taper_top=(0.9, 0.9), color=c_iron, weights=weights, rot_euler=(0, 0, ang_rad), smooth=False)
        mb.add_lobe(tx_pt(0.060 * s, 0, 0), (0.042 * s, 0.088 * s, 0.088 * s), color=c_iron_hi, weights=weights, subdiv=2, smooth=True, rot_euler=(0, 0, ang_rad))

    elif kind == "anti_dragon":
        c_red = hex_to_srgb("#DC3A16")
        c_gold = hex_to_srgb("#F7C432")
        c_rim = hex_to_srgb("#7A2612")
        c_gem = hex_to_srgb("#FF6A14")
        outline = [
            (-0.245 * s,  0.305 * s), ( 0.000,      0.340 * s), ( 0.245 * s,  0.305 * s),
            ( 0.225 * s,  0.030 * s), ( 0.145 * s, -0.185 * s), ( 0.000,     -0.360 * s),
            (-0.145 * s, -0.185 * s), (-0.225 * s,  0.030 * s),
        ]
        r0 = [tx_pt(-0.022 * s, py, pz) for py, pz in outline]
        r1 = [tx_pt( 0.032 * s, py, pz) for py, pz in outline]
        r2 = [tx_pt( 0.050 * s, py * 0.84, pz * 0.86) for py, pz in outline]
        r3 = [tx_pt( 0.072 * s, py * 0.55, pz * 0.65) for py, pz in outline]
        mb.add_loft([(r0, weights), (r1, weights), (r2, weights), (r3, weights)], color=c_red, ring_colors=[c_gold, c_rim, c_red], top_color=c_red, cap_bottom=True, cap_top=True, smooth=False)
        # Golden sunburst dragon wing crest + glowing central fire boss!
        mb.add_lobe(tx_pt(0.080 * s, 0, 0.02 * s), (0.034 * s, 0.104 * s, 0.124 * s), color=c_gold, weights=weights, subdiv=2, smooth=True, rot_euler=(0, 0, ang_rad))
        mb.add_lobe(tx_pt(0.104 * s, 0, 0.02 * s), (0.020 * s, 0.054 * s, 0.068 * s), color=c_gem, weights=weights, subdiv=2, smooth=True, ao_strength=0.1, rot_euler=(0, 0, ang_rad))
        for sy in (-1.0, 1.0):
            mb.add_limb([
                (tx_pt(0.078 * s, sy * 0.05 * s, 0.04 * s), 0.018 * s, 0.026 * s, weights),
                (tx_pt(0.072 * s, sy * 0.16 * s, 0.14 * s), 0.014 * s, 0.020 * s, weights),
                (tx_pt(0.062 * s, sy * 0.21 * s, 0.24 * s), 0.007 * s, 0.010 * s, weights),
            ], color=c_gold, n_sides=6, smooth=False)
        mb.add_wedge(tx_pt(0.074 * s, 0, -0.02 * s), (0.022 * s, 0.052 * s, 0.46 * s), taper_top=(0.55, 0.55), color=c_gold, weights=weights, rot_euler=(0, 0, ang_rad), smooth=False)


def add_weapon_geom(mb: OSRSMeshBuilder, kind: str, origin=(0, 0, 0), s=1.0, metal_color="#F2F2F2", wood_color="#734E2A", weights=None, fixed_hilt=False):
    ox, oy, oz = origin
    c_m = hex_to_srgb(metal_color) if isinstance(metal_color, str) else metal_color
    c_m_hi = shade_srgb(c_m, 1.08)
    c_m_lo = shade_srgb(c_m, 0.78)
    c_grip = hex_to_srgb(wood_color) if fixed_hilt else hex_to_srgb("#666666")
    c_wood = hex_to_srgb(wood_color)

    def add_hilt(grip_len=0.18, guard_w=0.16, guard_h=0.028, pommel_r=0.026):
        c_wrap = shade_srgb(c_grip, 0.82)
        mb.add_loft([
            {"c": (ox, oy, oz - grip_len * 0.45 * s), "rx": 0.019 * s, "ry": 0.023 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz - grip_len * 0.12 * s), "rx": 0.021 * s, "ry": 0.025 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + grip_len * 0.22 * s), "rx": 0.020 * s, "ry": 0.024 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + grip_len * 0.55 * s), "rx": 0.022 * s, "ry": 0.026 * s, "n": 10, "w": weights},
        ], color=c_grip, ring_colors=[c_wrap, c_grip, c_wrap], cap_bottom=True, cap_top=True, smooth=True)
        mb.add_lobe((ox, oy, oz - (grip_len * 0.52) * s), (pommel_r * s, pommel_r * 1.12 * s, pommel_r * s), color=c_m_lo, weights=weights, subdiv=2, smooth=False)
        if guard_w > 0:
            gz = oz + (grip_len * 0.58) * s
            mb.add_wedge((ox, oy, gz), (0.046 * s, guard_w * s, guard_h * s), taper_top=(0.82, 0.88), color=c_m_lo, weights=weights, smooth=False)
            for sy in (-1.0, 1.0):
                mb.add_lobe((ox, oy + sy * guard_w * 0.50 * s, gz + 0.008 * s), (0.018 * s, 0.018 * s, 0.020 * s), color=c_m_hi, weights=weights, subdiv=1, smooth=False)

    if kind == "wpn_knife":
        # Compact OSRS Fletching / Whittling Knife: short warm walnut handle + brass bolster + sleek 16cm carving blade!
        c_walnut = hex_to_srgb("#6C4424")
        c_bolster = hex_to_srgb("#C9A23C")
        c_steel_hi = hex_to_srgb("#DCE2EA")
        c_steel_lo = hex_to_srgb("#8E96A0")
        mb.add_loft([
            {"c": (ox, oy, oz - 0.070 * s), "rx": 0.013 * s, "ry": 0.016 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.005 * s), "rx": 0.015 * s, "ry": 0.019 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.056 * s), "rx": 0.014 * s, "ry": 0.018 * s, "n": 10, "w": weights},
        ], color=c_walnut, cap_bottom=True, cap_top=True, smooth=True)
        mb.add_loft([
            {"c": (ox, oy, oz + 0.056 * s), "rx": 0.015 * s, "ry": 0.020 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.072 * s), "rx": 0.014 * s, "ry": 0.019 * s, "n": 10, "w": weights},
        ], color=c_bolster, cap_bottom=True, cap_top=True, smooth=False)
        # Compact 16cm single-edged drop-point carving blade (z = +0.072 .. +0.232)
        mb.add_diamond_blade([
            (ox, oy - 0.002 * s, oz + 0.072 * s, 0.028 * s, 0.009 * s),
            (ox, oy - 0.003 * s, oz + 0.155 * s, 0.026 * s, 0.008 * s),
            (ox, oy + 0.002 * s, oz + 0.212 * s, 0.016 * s, 0.006 * s),
            (ox, oy + 0.006 * s, oz + 0.232 * s, 0.004 * s, 0.003 * s),
        ], c_steel_hi, c_steel_lo, weights=weights)
    elif kind == "wpn_dagger":
        add_hilt(0.14, 0.11, 0.022, 0.020)
        mb.add_diamond_blade([(ox, oy, oz + 0.09 * s, 0.052 * s, 0.022 * s), (ox, oy, oz + 0.22 * s, 0.060 * s, 0.020 * s), (ox, oy, oz + 0.34 * s, 0.026 * s, 0.012 * s)], c_m_hi, c_m_lo, weights=weights)
    elif kind == "wpn_sword":
        add_hilt(0.18, 0.18, 0.028, 0.026)
        mb.add_diamond_blade([(ox, oy, oz + 0.11 * s, 0.068 * s, 0.024 * s), (ox, oy, oz + 0.42 * s, 0.060 * s, 0.020 * s), (ox, oy, oz + 0.68 * s, 0.036 * s, 0.014 * s)], c_m_hi, c_m_lo, weights=weights)
    elif kind == "wpn_longsword":
        add_hilt(0.20, 0.22, 0.030, 0.028)
        mb.add_diamond_blade([(ox, oy, oz + 0.12 * s, 0.066 * s, 0.024 * s), (ox, oy, oz + 0.52 * s, 0.058 * s, 0.020 * s), (ox, oy, oz + 0.88 * s, 0.034 * s, 0.014 * s), (ox, oy, oz + 0.98 * s, 0.016 * s, 0.008 * s)], c_m_hi, c_m_lo, weights=weights)
    elif kind == "wpn_scimitar":
        add_hilt(0.18, 0.15, 0.028, 0.027)
        # Ornate curved D-knuckle guard sweeping from crossguard to crescent pommel!
        mb.add_limb([
            ((ox, oy - 0.072 * s, oz + 0.11 * s), 0.011 * s, 0.012 * s, weights),
            ((ox, oy - 0.102 * s, oz + 0.03 * s), 0.011 * s, 0.012 * s, weights),
            ((ox, oy - 0.090 * s, oz - 0.05 * s), 0.010 * s, 0.011 * s, weights),
            ((ox, oy - 0.025 * s, oz - 0.09 * s), 0.010 * s, 0.011 * s, weights),
        ], color=c_m_lo, n_sides=8, smooth=True)
        # Iconic sweeping OSRS curved falchion-scimitar blade w/ fuller spine & razor wide clipped tip!
        mb.add_diamond_blade([
            (ox, oy + 0.000 * s, oz + 0.11 * s, 0.052 * s, 0.020 * s),
            (ox, oy + 0.022 * s, oz + 0.28 * s, 0.064 * s, 0.020 * s),
            (ox, oy + 0.038 * s, oz + 0.48 * s, 0.090 * s, 0.022 * s),
            (ox, oy + 0.024 * s, oz + 0.67 * s, 0.120 * s, 0.021 * s),
            (ox, oy - 0.016 * s, oz + 0.80 * s, 0.108 * s, 0.018 * s),
            (ox, oy - 0.068 * s, oz + 0.89 * s, 0.042 * s, 0.012 * s),
        ], c_m_hi, c_m_lo, weights=weights)
    elif kind == "wpn_2h":
        add_hilt(0.32, 0.36, 0.040, 0.036)
        mb.add_diamond_blade([(ox, oy, oz + 0.18 * s, 0.128 * s, 0.034 * s), (ox, oy, oz + 0.65 * s, 0.122 * s, 0.030 * s), (ox, oy, oz + 1.15 * s, 0.104 * s, 0.026 * s), (ox, oy, oz + 1.38 * s, 0.056 * s, 0.018 * s)], c_m_hi, c_m_lo, weights=weights)
    elif kind == "wpn_battleaxe":
        mb.add_loft([{"c": (ox, oy, oz - 0.24 * s), "rx": 0.022 * s, "ry": 0.024 * s, "n": 10, "w": weights}, {"c": (ox, oy, oz + 0.76 * s), "rx": 0.024 * s, "ry": 0.026 * s, "n": 10, "w": weights}], color=c_grip, cap_bottom=True, cap_top=True, smooth=True)
        for sy in (-1.0, 1.0):
            mb.add_loft([
                ([(ox - 0.022 * s, oy + sy * 0.022 * s, oz + 0.56 * s), (ox + 0.022 * s, oy + sy * 0.022 * s, oz + 0.56 * s), (ox + 0.022 * s, oy + sy * 0.022 * s, oz + 0.72 * s), (ox - 0.022 * s, oy + sy * 0.022 * s, oz + 0.72 * s)], weights),
                ([(ox - 0.016 * s, oy + sy * 0.135 * s, oz + 0.49 * s), (ox + 0.016 * s, oy + sy * 0.135 * s, oz + 0.49 * s), (ox + 0.016 * s, oy + sy * 0.135 * s, oz + 0.79 * s), (ox - 0.016 * s, oy + sy * 0.135 * s, oz + 0.79 * s)], weights),
                ([(ox - 0.004 * s, oy + sy * 0.205 * s, oz + 0.44 * s), (ox + 0.004 * s, oy + sy * 0.205 * s, oz + 0.44 * s), (ox + 0.004 * s, oy + sy * 0.205 * s, oz + 0.84 * s), (ox - 0.004 * s, oy + sy * 0.205 * s, oz + 0.84 * s)], weights),
            ], color=c_m_hi, cap_bottom=True, cap_top=True, smooth=False)
        mb.add_wedge((ox, oy, oz + 0.82 * s), (0.032 * s, 0.044 * s, 0.14 * s), taper_top=(0.15, 0.15), color=c_m_hi, weights=weights, smooth=False)
    elif kind == "wpn_mace":
        mb.add_loft([{"c": (ox, oy, oz - 0.18 * s), "rx": 0.020 * s, "ry": 0.022 * s, "n": 10, "w": weights}, {"c": (ox, oy, oz + 0.56 * s), "rx": 0.024 * s, "ry": 0.024 * s, "n": 10, "w": weights}], color=c_grip, cap_bottom=True, cap_top=True, smooth=True)
        mb.add_lobe((ox, oy, oz + 0.62 * s), (0.082 * s, 0.082 * s, 0.098 * s), color=c_m_lo, weights=weights, subdiv=2, smooth=True)
        for k in range(6):
            ang = k * math.pi / 3
            mb.add_wedge((ox + math.cos(ang) * 0.082 * s, oy + math.sin(ang) * 0.082 * s, oz + 0.62 * s), (0.032 * s, 0.068 * s, 0.135 * s), taper_top=(0.7, 0.65), color=c_m_hi, weights=weights, rot_euler=(0, 0, ang), smooth=False)
    elif kind == "wpn_axe":
        # Polished HDOS Woodcutting Hatchet/Axe: curved hickory shaft, leather grip wrap, forged collar & beveled forward-facing bearded axe head!
        c_shaft = hex_to_srgb("#6C4828") if fixed_hilt else c_grip
        mb.add_limb([
            ((ox, oy + 0.012 * s, oz - 0.22 * s), 0.025 * s, 0.028 * s, weights),
            ((ox, oy,             oz + 0.02 * s), 0.020 * s, 0.024 * s, weights),
            ((ox, oy - 0.012 * s, oz + 0.34 * s), 0.021 * s, 0.026 * s, weights),
            ((ox, oy - 0.004 * s, oz + 0.64 * s), 0.024 * s, 0.032 * s, weights),
        ], color=c_shaft, n_sides=10, smooth=True)
        # Forged axe eye socket collar + thick back poll + forward-swept sharpened bearded blade (-Y)
        mb.add_wedge((ox, oy + 0.018 * s, oz + 0.555 * s), (0.060 * s, 0.074 * s, 0.118 * s), taper_top=(0.92, 0.92), color=c_m_lo, weights=weights, smooth=False)
        mb.add_loft([
            ([(ox - 0.026 * s, oy + 0.025 * s, oz + 0.495 * s), (ox + 0.026 * s, oy + 0.025 * s, oz + 0.495 * s),
              (ox + 0.026 * s, oy + 0.025 * s, oz + 0.610 * s), (ox - 0.026 * s, oy + 0.025 * s, oz + 0.610 * s)], weights),
            ([(ox - 0.020 * s, oy - 0.125 * s, oz + 0.435 * s), (ox + 0.020 * s, oy - 0.125 * s, oz + 0.435 * s),
              (ox + 0.020 * s, oy - 0.125 * s, oz + 0.648 * s), (ox - 0.020 * s, oy - 0.125 * s, oz + 0.648 * s)], weights),
            ([(ox - 0.004 * s, oy - 0.215 * s, oz + 0.388 * s), (ox + 0.004 * s, oy - 0.215 * s, oz + 0.388 * s),
              (ox + 0.004 * s, oy - 0.215 * s, oz + 0.675 * s), (ox - 0.004 * s, oy - 0.215 * s, oz + 0.675 * s)], weights),
        ], color=c_m_hi, ring_colors=[c_m_lo, shade_srgb(c_m_hi, 1.08)], cap_bottom=True, cap_top=True, smooth=False)
    elif kind == "wpn_pickaxe":
        # Polished HDOS Curved Miner's Pickaxe: ringed ash shaft, heavy forged eye collar, arched sharp front pick (-Y) & flat chisel adze (+Y)!
        c_shaft = hex_to_srgb("#6C4828") if fixed_hilt else c_grip
        mb.add_loft([
            {"c": (ox, oy, oz - 0.22 * s), "rx": 0.024 * s, "ry": 0.028 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.00 * s), "rx": 0.020 * s, "ry": 0.024 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.68 * s), "rx": 0.026 * s, "ry": 0.032 * s, "n": 10, "w": weights},
        ], color=c_shaft, cap_bottom=True, cap_top=True, smooth=True)
        # Heavy forged iron pick-eye collar
        mb.add_wedge((ox, oy, oz + 0.625 * s), (0.068 * s, 0.088 * s, 0.092 * s), taper_top=(0.94, 0.94), color=c_m_lo, weights=weights, smooth=False)
        # Dramatic curved dual-ended pickaxe head (long forward sharp pick point at -Y + rear chisel wedge at +Y)
        mb.add_limb([
            ((ox, oy - 0.315 * s, oz + 0.485 * s), 0.005 * s, 0.006 * s, weights),
            ((ox, oy - 0.205 * s, oz + 0.585 * s), 0.018 * s, 0.022 * s, weights),
            ((ox, oy - 0.095 * s, oz + 0.635 * s), 0.026 * s, 0.030 * s, weights),
            ((ox, oy,             oz + 0.650 * s), 0.032 * s, 0.036 * s, weights),
            ((ox, oy + 0.115 * s, oz + 0.630 * s), 0.026 * s, 0.024 * s, weights),
            ((ox, oy + 0.235 * s, oz + 0.560 * s), 0.024 * s, 0.012 * s, weights),
            ((ox, oy + 0.295 * s, oz + 0.505 * s), 0.022 * s, 0.005 * s, weights),
        ], color=c_m_hi, ring_colors=[shade_srgb(c_m_hi, 1.08), c_m_hi, c_m_lo, c_m_lo, c_m_hi, shade_srgb(c_m_hi, 1.06)], n_sides=6, smooth=False)
    elif kind in ("wpn_shortbow", "wpn_longbow"):
        # Socketed on Shield_L (left bow hand)! Upright-outward ranger carry (6, +6, -24 deg) keeps the white
        # bowstring cleanly OUTSIDE Forearm_L/elbow AND keeps the lower bow limb +18cm CLEAR IN FRONT OF capes
        # in idle/walk/run — while Shield_L (82,-6,24) in attack_bow snaps the bow 99.8% DEAD VERTICAL at the target!
        is_long = (kind == "wpn_longbow")
        half_h = 0.70 * s if is_long else 0.55 * s
        belly = 0.20 * s if is_long else 0.17 * s
        c_bow = hex_to_srgb("#845830") if not is_long else hex_to_srgb("#6C4422")
        c_wrap = hex_to_srgb("#3F2A1A")
        c_horn = hex_to_srgb("#DDD2B6")
        c_str = hex_to_srgb("#F0ECDC")
        rmat = Euler((math.radians(6.0), math.radians(6.0), math.radians(-24.0)), "XYZ").to_matrix()
        grip_off = Vector((ox - 0.015 * s, oy - 0.048 * s, oz - 0.095 * s))
        def bp(ly, lz):
            p = rmat @ Vector((0.0, ly, lz)) + grip_off
            return (p.x, p.y, p.z)
        mb.add_limb([
            (bp(belly + 0.03 * s, -half_h),        0.009 * s, 0.011 * s, weights),
            (bp(belly + 0.05 * s, -half_h * 0.84), 0.014 * s, 0.016 * s, weights),
            (bp(belly * 0.25,     -half_h * 0.50), 0.019 * s, 0.021 * s, weights),
            (bp(0.0,               0.0),           0.023 * s, 0.025 * s, weights),
            (bp(belly * 0.25,      half_h * 0.50), 0.019 * s, 0.021 * s, weights),
            (bp(belly + 0.05 * s,  half_h * 0.84), 0.014 * s, 0.016 * s, weights),
            (bp(belly + 0.03 * s,  half_h),        0.009 * s, 0.011 * s, weights),
        ], color=c_bow, ring_colors=[c_horn, c_bow, c_bow, c_bow, c_bow, c_horn], n_sides=10, smooth=True)
        # Wrapped leather archer grip & recurve horn string-nocks
        mb.add_limb([
            (bp(0.0, -0.075 * s), 0.026 * s, 0.028 * s, weights),
            (bp(0.0,  0.075 * s), 0.026 * s, 0.028 * s, weights),
        ], color=c_wrap, n_sides=10, smooth=True)
        mb.add_limb([
            (bp(belly + 0.03 * s, -half_h * 0.98), 0.0045 * s, 0.0045 * s, weights),
            (bp(belly + 0.03 * s,  half_h * 0.98), 0.0045 * s, 0.0045 * s, weights),
        ], color=c_str, n_sides=6, smooth=True)
    elif kind == "wpn_staff":
        c_orb = c_m_hi
        c_band = hex_to_srgb("#D8AF44")
        mb.add_loft([
            {"c": (ox, oy, oz - 0.78 * s), "rx": 0.020 * s, "ry": 0.020 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz - 0.16 * s), "rx": 0.024 * s, "ry": 0.024 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.16 * s), "rx": 0.025 * s, "ry": 0.025 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.90 * s), "rx": 0.030 * s, "ry": 0.030 * s, "n": 10, "w": weights},
        ], color=c_wood, ring_colors=[c_wood, shade_srgb(c_wood, 0.76), c_wood], cap_bottom=True, cap_top=True, smooth=True)
        # Gleaming carved gold staff collars
        for bz in (0.16, 0.85):
            mb.add_loft([
                {"c": (ox, oy, oz + (bz - 0.02) * s), "rx": 0.034 * s, "ry": 0.034 * s, "n": 10, "w": weights},
                {"c": (ox, oy, oz + (bz + 0.02) * s), "rx": 0.034 * s, "ry": 0.034 * s, "n": 10, "w": weights},
            ], color=c_band, cap_bottom=True, cap_top=True, smooth=False)
        for k in range(4):
            ang = k * math.pi / 2 + math.pi / 4
            cx, cy = math.cos(ang), math.sin(ang)
            mb.add_limb([
                ((ox + cx * 0.024 * s, oy + cy * 0.024 * s, oz + 0.88 * s), 0.013 * s, 0.013 * s, weights),
                ((ox + cx * 0.092 * s, oy + cy * 0.092 * s, oz + 0.99 * s), 0.011 * s, 0.011 * s, weights),
                ((ox + cx * 0.056 * s, oy + cy * 0.056 * s, oz + 1.11 * s), 0.007 * s, 0.007 * s, weights),
            ], color=c_band, n_sides=6, smooth=False)
        mb.add_lobe((ox, oy, oz + 1.01 * s), (0.078 * s, 0.078 * s, 0.088 * s), color=c_orb, weights=weights, subdiv=2, smooth=False, ao_strength=0.25)
    elif kind == "wpn_hammer":
        mb.add_loft([{"c": (ox, oy, oz - 0.14 * s), "rx": 0.018 * s, "ry": 0.022 * s, "n": 10, "w": weights}, {"c": (ox, oy, oz + 0.36 * s), "rx": 0.020 * s, "ry": 0.024 * s, "n": 10, "w": weights}], color=c_wood, cap_bottom=True, cap_top=True, smooth=True)
        mb.add_wedge((ox, oy, oz + 0.36 * s), (0.088 * s, 0.195 * s, 0.088 * s), taper_top=(0.90, 0.85), color=hex_to_srgb("#78808A"), weights=weights, smooth=False)
    elif kind == "wpn_net":
        # AUTHENTIC OSRS SMALL FISHING NET (ZERO butterfly net broomstick/hoop!!):
        # Wide draped woven beige-hemp seine/cast net hanging forward (+Z) & downward (-Y) into the water
        # from a wooden cork-floated header rope spanning between BOTH hands (+X reaches across toward Hand_L!)
        # down to a weighted lead-line sinker bottom cord!
        c_hemp = hex_to_srgb("#D6BE8E")
        c_twine = hex_to_srgb("#8C6F42")
        c_rope = hex_to_srgb("#B08C52")
        c_cork = hex_to_srgb("#BD793B")
        c_sinker = hex_to_srgb("#4A525C")

        # Span horizontally across BOTH hands (Weapon_R is at x=0, Hand_L is at x=+0.44)
        cx_net = ox + 0.21 * s
        half_w = 0.30 * s
        nx_cols = 7

        def net_pt(u_norm, v_norm):
            """
            Parametric draped seine net surface in Weapon_R local space:
              u_norm in [-1, +1]: across width (right hand -> left hand)
              v_norm in [0, 1]: header rope (0) -> weighted bottom sinker edge (1)
            In fish_net pose, Weapon_R +Z points forward into water, -Y hangs straight DOWN toward water!
            """
            # Slight graceful horizontal flare toward water + natural catenary belly sag
            w_scale = 1.0 + 0.14 * v_norm
            px = cx_net + u_norm * half_w * w_scale
            # Catenary droop between hands along header + natural gravity curve forward & down into water
            header_sag = (1.0 - u_norm * u_norm) * 0.045 * s
            belly_out = (1.0 - u_norm * u_norm) * math.sin(v_norm * math.pi) * 0.085 * s
            py = oy - header_sag - (v_norm ** 1.15) * 0.54 * s
            pz = oz + 0.03 * s + (v_norm ** 0.72) * 0.34 * s + belly_out
            return (px, py, pz)

        # 1. Twisted hemp header rope spanning between right hand & left hand + 5 carved wooden cork floats!
        header_pts = [(net_pt(-1.0 + 2.0 * i / (nx_cols - 1), 0.0), 0.013 * s, 0.013 * s, weights) for i in range(nx_cols)]
        mb.add_limb(header_pts, color=c_rope, n_sides=8, smooth=True)
        for cf_u in (-0.72, -0.36, 0.0, 0.36, 0.72):
            fp = net_pt(cf_u, 0.0)
            mb.add_lobe(fp, (0.034 * s, 0.022 * s, 0.022 * s), c_cork, weights, subdiv=2, smooth=True)

        # 2. Broad double-sided draped woven beige-hemp seine net sheet (checkered weave pattern!)
        v_steps = 6
        thickness = 0.010 * s
        rings = []
        for vi in range(v_steps):
            vn = vi / (v_steps - 1)
            front_row = []
            back_row = []
            for ui in range(nx_cols):
                un = -1.0 + 2.0 * ui / (nx_cols - 1)
                px, py, pz = net_pt(un, vn)
                front_row.append((px, py - thickness * 0.5, pz + thickness * 0.4))
                back_row.append((px, py + thickness * 0.5, pz - thickness * 0.4))
            rings.append((front_row + list(reversed(back_row)), weights))
        mb.add_loft(
            rings, color=c_hemp, checkered_color=c_twine,
            cap_bottom=True, cap_top=True, smooth=True, ao_strength=0.65,
        )

        # 3. Crisp diagonal criss-cross woven hemp net cords so the seine mesh reads unmistakably from OSRS camera!
        for k in (-2, -1, 0, 1, 2):
            pts_a, pts_b = [], []
            for step in range(5):
                vn = step / 4.0
                ua = max(-1.0, min(1.0, k * 0.38 + vn * 0.58 - 0.25))
                ub = max(-1.0, min(1.0, k * 0.38 - vn * 0.58 + 0.25))
                pa = net_pt(ua, vn)
                pb = net_pt(ub, vn)
                pts_a.append(((pa[0], pa[1] - 0.008 * s, pa[2] + 0.008 * s), 0.0055 * s, 0.0055 * s, weights))
                pts_b.append(((pb[0], pb[1] - 0.008 * s, pb[2] + 0.008 * s), 0.0055 * s, 0.0055 * s, weights))
            mb.add_limb(pts_a, color=c_twine, n_sides=6, smooth=False)
            mb.add_limb(pts_b, color=c_twine, n_sides=6, smooth=False)

        # 4. Side border ropes + weighted lead-line bottom sinker cord w/ 5 dark iron sinker weights!
        for edge_u in (-1.0, 1.0):
            side_pts = [(net_pt(edge_u, vi / (v_steps - 1)), 0.011 * s, 0.011 * s, weights) for vi in range(v_steps)]
            mb.add_limb(side_pts, color=c_rope, n_sides=6, smooth=True)
        bottom_pts = [(net_pt(-1.0 + 2.0 * i / (nx_cols - 1), 1.0), 0.012 * s, 0.012 * s, weights) for i in range(nx_cols)]
        mb.add_limb(bottom_pts, color=c_twine, n_sides=8, smooth=True)
        for sw_u in (-0.80, -0.40, 0.0, 0.40, 0.80):
            sp = net_pt(sw_u, 1.0)
            mb.add_lobe(sp, (0.018 * s, 0.022 * s, 0.018 * s), c_sinker, weights, subdiv=1, smooth=False)

    elif kind == "wpn_rod":
        # Polished HDOS Fishing Rod: cork grip, gleaming brass reel, arched bamboo shaft, white line & red/white bobber!
        c_cork = hex_to_srgb("#C49456")
        c_bamboo = hex_to_srgb("#8C6234")
        c_reel = hex_to_srgb("#C9A23C")
        mb.add_loft([
            {"c": (ox, oy, oz - 0.22 * s), "rx": 0.022 * s, "ry": 0.022 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.14 * s), "rx": 0.021 * s, "ry": 0.021 * s, "n": 10, "w": weights},
        ], color=c_cork, cap_bottom=True, cap_top=True, smooth=True)
        mb.add_limb([
            ((ox, oy,             oz + 0.12 * s), 0.019 * s, 0.019 * s, weights),
            ((ox, oy - 0.015 * s, oz + 0.56 * s), 0.015 * s, 0.015 * s, weights),
            ((ox, oy - 0.065 * s, oz + 1.08 * s), 0.011 * s, 0.011 * s, weights),
            ((ox, oy - 0.185 * s, oz + 1.56 * s), 0.006 * s, 0.006 * s, weights),
            ((ox, oy - 0.285 * s, oz + 1.72 * s), 0.004 * s, 0.004 * s, weights),
        ], color=c_bamboo, n_sides=10, smooth=True)
        # Spinning reel & brass line guide rings
        mb.add_lobe((ox, oy - 0.042 * s, oz + 0.15 * s), (0.026 * s, 0.036 * s, 0.036 * s), color=c_reel, weights=weights, subdiv=2, smooth=True)
        for ry, rz in ((-0.020, 0.56), (-0.072, 1.08)):
            mb.add_lobe((ox, oy + ry * s - 0.012 * s, oz + rz * s), (0.012 * s, 0.014 * s, 0.014 * s), color=c_reel, weights=weights, subdiv=1, smooth=False)
        # Crisp white fishing line dropping cleanly downward toward water surface from flexed rod tip to two-tone red-and-white bobber!
        mb.add_limb([
            ((ox, oy - 0.285 * s, oz + 1.72 * s), 0.0038 * s, 0.0038 * s, weights),
            ((ox, oy - 1.095 * s, oz + 0.64 * s), 0.0038 * s, 0.0038 * s, weights),
        ], color="#F4F2EA", n_sides=6, smooth=True)
        mb.add_lobe((ox, oy - 1.108 * s, oz + 0.625 * s), (0.026 * s, 0.028 * s, 0.026 * s), color="#E62828", weights=weights, subdiv=2, smooth=True)
        mb.add_lobe((ox, oy - 1.136 * s, oz + 0.592 * s), (0.022 * s, 0.022 * s, 0.022 * s), color="#F7F5EE", weights=weights, subdiv=2, smooth=True)
    elif kind == "wpn_spear":
        mb.add_loft([{"c": (ox, oy, oz - 0.65 * s), "rx": 0.020 * s, "ry": 0.020 * s, "n": 10, "w": weights}, {"c": (ox, oy, oz + 0.80 * s), "rx": 0.022 * s, "ry": 0.022 * s, "n": 10, "w": weights}], color=c_grip, cap_bottom=True, cap_top=True, smooth=True)
        mb.add_diamond_blade([(ox, oy, oz + 0.80 * s, 0.056 * s, 0.024 * s), (ox, oy, oz + 0.92 * s, 0.088 * s, 0.022 * s), (ox, oy, oz + 1.08 * s, 0.038 * s, 0.012 * s)], c_m_hi, c_m_lo, weights=weights)
    elif kind == "wpn_warhammer":
        # Heavy bevelled F2P warhammer: long grip shaft, collars, thick octagonal sledge head + back pick!
        mb.add_loft([
            {"c": (ox, oy, oz - 0.24 * s), "rx": 0.020 * s, "ry": 0.022 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.66 * s), "rx": 0.024 * s, "ry": 0.026 * s, "n": 10, "w": weights},
        ], color=c_grip, cap_bottom=True, cap_top=True, smooth=True)
        mb.add_lobe((ox, oy, oz - 0.26 * s), (0.028 * s, 0.028 * s, 0.026 * s), color=c_m_lo, weights=weights, subdiv=2, smooth=True)
        mb.add_wedge((ox, oy, oz + 0.56 * s), (0.072 * s, 0.072 * s, 0.055 * s), taper_top=(0.9, 0.9), color=c_m_lo, weights=weights, smooth=False)
        mb.add_wedge((ox, oy - 0.03 * s, oz + 0.66 * s), (0.125 * s, 0.260 * s, 0.145 * s), taper_top=(0.88, 0.92), color=c_m_hi, weights=weights, smooth=False)
        mb.add_wedge((ox, oy - 0.165 * s, oz + 0.66 * s), (0.140 * s, 0.042 * s, 0.162 * s), taper_top=(0.95, 0.95), color=c_m_lo, weights=weights, smooth=False)
        mb.add_wedge((ox, oy + 0.145 * s, oz + 0.66 * s), (0.055 * s, 0.130 * s, 0.078 * s), taper_top=(0.2, 0.2), color=c_m_hi, weights=weights, rot_euler=(math.radians(90), 0, 0), smooth=False)
        mb.add_wedge((ox, oy, oz + 0.77 * s), (0.046 * s, 0.046 * s, 0.095 * s), taper_top=(0.15, 0.15), color=c_m_hi, weights=weights, smooth=False)
    elif kind == "wpn_club_giant":
        # Obor's massive gnarled oak Hill Giant Club bound with iron bands & steel studs!
        c_bark1, c_bark2 = hex_to_srgb("#6A4728"), hex_to_srgb("#4D321B")
        c_iron = hex_to_srgb("#5E6670")
        mb.add_loft([
            {"c": (ox, oy, oz - 0.22 * s), "rx": 0.026 * s, "ry": 0.026 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.16 * s), "rx": 0.036 * s, "ry": 0.038 * s, "n": 10, "w": weights},
            {"c": (ox, oy - 0.01 * s, oz + 0.52 * s), "rx": 0.072 * s, "ry": 0.078 * s, "n": 10, "w": weights},
            {"c": (ox, oy - 0.015 * s, oz + 0.88 * s), "rx": 0.112 * s, "ry": 0.118 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 1.06 * s), "rx": 0.078 * s, "ry": 0.082 * s, "n": 10, "w": weights},
        ], color=c_bark1, ring_colors=[c_bark2, c_bark1, c_bark2, c_bark1], cap_bottom=True, cap_top=True, smooth=True)
        for bz, br in ((0.44, 0.072), (0.76, 0.106)):
            mb.add_loft([
                {"c": (ox, oy - 0.01 * s, oz + (bz - 0.03) * s), "rx": br * s, "ry": (br + 0.004) * s, "n": 10, "w": weights},
                {"c": (ox, oy - 0.01 * s, oz + (bz + 0.03) * s), "rx": br * s, "ry": (br + 0.004) * s, "n": 10, "w": weights},
            ], color=c_iron, cap_bottom=False, cap_top=False, smooth=False)
            for k in range(5):
                ang = k * (2.0 * math.pi / 5.0)
                mb.add_lobe((ox + math.cos(ang) * (br + 0.018) * s, oy - 0.01 * s + math.sin(ang) * (br + 0.018) * s, oz + bz * s), (0.022 * s, 0.022 * s, 0.022 * s), shade_srgb(c_iron, 1.15), weights=weights, subdiv=1, smooth=False)
    elif kind == "wpn_skull_sceptre":
        # Stronghold of Security Skull Sceptre: dark iron twisted rod + ivory skull + ruby eyes!
        c_rod = hex_to_srgb("#3C404A")
        c_bone = hex_to_srgb("#E6DEC8")
        c_bone_d = hex_to_srgb("#BFB498")
        c_ruby = hex_to_srgb("#E02028")
        mb.add_loft([
            {"c": (ox, oy, oz - 0.24 * s), "rx": 0.018 * s, "ry": 0.018 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.46 * s), "rx": 0.022 * s, "ry": 0.022 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.56 * s), "rx": 0.044 * s, "ry": 0.044 * s, "n": 10, "w": weights},
        ], color=c_rod, cap_bottom=True, cap_top=True, smooth=True)
        # Crowned skull
        mb.add_lobe((ox, oy, oz + 0.67 * s), (0.072 * s, 0.082 * s, 0.082 * s), color=c_bone, weights=weights, subdiv=2, smooth=True)
        mb.add_wedge((ox, oy - 0.036 * s, oz + 0.59 * s), (0.082 * s, 0.068 * s, 0.054 * s), taper_top=(1.05, 1.0), color=c_bone_d, weights=weights, smooth=False)
        for sx in (-1.0, 1.0):
            mb.add_lobe((ox + sx * 0.028 * s, oy - 0.074 * s, oz + 0.675 * s), (0.016 * s, 0.014 * s, 0.018 * s), color=c_ruby, weights=weights, subdiv=1, smooth=True, ao_strength=0.1)
        mb.add_wedge((ox, oy - 0.072 * s, oz + 0.635 * s), (0.016 * s, 0.014 * s, 0.022 * s), taper_top=(0.4, 0.8), color="#1A1816", weights=weights, smooth=False)
    elif kind == "wpn_abyssal_whip":
        # AAA Iconic Abyssal Whip: thorny demon-bone handle + spiked guard ring -> 12 crimson-and-obsidian articulated spinal lash segments w/ dorsal barbs!
        c_whip1 = hex_to_srgb("#C41824")
        c_whip2 = hex_to_srgb("#420E14")
        c_bone = hex_to_srgb("#28242C")
        c_barb = hex_to_srgb("#E22834")
        mb.add_loft([
            {"c": (ox, oy, oz - 0.14 * s), "rx": 0.018 * s, "ry": 0.020 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.10 * s), "rx": 0.023 * s, "ry": 0.025 * s, "n": 10, "w": weights},
        ], color=c_bone, cap_bottom=True, cap_top=True, smooth=True)
        mb.add_lobe((ox, oy, oz - 0.155 * s), (0.028 * s, 0.028 * s, 0.026 * s), color=c_whip1, weights=weights, subdiv=2, smooth=False)
        mb.add_wedge((ox, oy, oz + 0.10 * s), (0.056 * s, 0.076 * s, 0.026 * s), taper_top=(0.85, 0.85), color=c_bone, weights=weights, smooth=False)
        spine_pts = [
            ((ox, oy,            oz + 0.11 * s), 0.028 * s, 0.028 * s, weights),
            ((ox, oy - 0.02 * s, oz + 0.24 * s), 0.027 * s, 0.027 * s, weights),
            ((ox, oy - 0.07 * s, oz + 0.37 * s), 0.026 * s, 0.026 * s, weights),
            ((ox, oy - 0.16 * s, oz + 0.48 * s), 0.024 * s, 0.024 * s, weights),
            ((ox, oy - 0.28 * s, oz + 0.54 * s), 0.022 * s, 0.022 * s, weights),
            ((ox, oy - 0.41 * s, oz + 0.53 * s), 0.021 * s, 0.021 * s, weights),
            ((ox, oy - 0.52 * s, oz + 0.45 * s), 0.019 * s, 0.019 * s, weights),
            ((ox, oy - 0.60 * s, oz + 0.34 * s), 0.016 * s, 0.016 * s, weights),
            ((ox, oy - 0.65 * s, oz + 0.22 * s), 0.013 * s, 0.013 * s, weights),
            ((ox, oy - 0.66 * s, oz + 0.10 * s), 0.010 * s, 0.010 * s, weights),
            ((ox, oy - 0.62 * s, oz + 0.00 * s), 0.006 * s, 0.006 * s, weights),
            ((ox, oy - 0.56 * s, oz - 0.06 * s), 0.003 * s, 0.003 * s, weights),
        ]
        mb.add_limb(spine_pts, color=c_whip1, ring_colors=[c_whip1, c_whip2] * 6, n_sides=8, smooth=True)
        for idx in range(1, len(spine_pts) - 1):
            p, r, _, _ = spine_pts[idx]
            mb.add_lobe(p, (r * 1.55, r * 1.55, r * 1.55), color=(c_whip1 if idx % 2 else c_whip2), weights=weights, subdiv=1, smooth=False)
            if idx <= 9:
                mb.add_wedge(
                    (p[0], p[1] - r * 0.9, p[2] + r * 1.1),
                    (r * 0.9, r * 1.6, r * 2.2),
                    taper_top=(0.15, 0.15), color=c_barb if idx % 2 else c_bone, weights=weights,
                    rot_euler=(math.radians(-30 - idx * 8), 0, 0), smooth=False,
                )
    elif kind == "wpn_granite_maul":
        # AAA Colossal chiseled Granite Maul: faceted boulder block w/ chiseled bevels, crossed riveted iron straps & ringed haft!
        c_g1, c_g2, c_g3 = hex_to_srgb("#94969C"), hex_to_srgb("#6C6E76"), hex_to_srgb("#AEB0B6")
        c_strap = hex_to_srgb("#383A42")
        c_rivet = hex_to_srgb("#C2C8D0")
        mb.add_loft([
            {"c": (ox, oy, oz - 0.28 * s), "rx": 0.024 * s, "ry": 0.026 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.72 * s), "rx": 0.028 * s, "ry": 0.030 * s, "n": 10, "w": weights},
        ], color=c_wood, cap_bottom=True, cap_top=True, smooth=True)
        mb.add_lobe((ox, oy, oz - 0.30 * s), (0.036 * s, 0.036 * s, 0.032 * s), color=c_strap, weights=weights, subdiv=2, smooth=False)
        mb.add_wedge((ox, oy - 0.01 * s, oz + 0.72 * s), (0.220 * s, 0.335 * s, 0.225 * s), taper_top=(0.86, 0.88), color=c_g1, weights=weights, smooth=False)
        for sy in (-1.0, 1.0):
            mb.add_wedge((ox, oy + sy * 0.178 * s, oz + 0.72 * s), (0.190 * s, 0.052 * s, 0.195 * s), taper_top=(0.88, 0.88), color=c_g2, weights=weights, smooth=False)
            mb.add_wedge((ox, oy + sy * 0.205 * s, oz + 0.72 * s), (0.145 * s, 0.026 * s, 0.150 * s), taper_top=(0.92, 0.92), color=c_g3, weights=weights, smooth=False)
        mb.add_wedge((ox, oy - 0.01 * s, oz + 0.72 * s), (0.234 * s, 0.058 * s, 0.242 * s), taper_top=(0.95, 0.95), color=c_strap, weights=weights, smooth=False)
        mb.add_wedge((ox, oy - 0.01 * s, oz + 0.72 * s), (0.234 * s, 0.344 * s, 0.046 * s), taper_top=(0.95, 0.95), color=c_strap, weights=weights, smooth=False)
        for sx in (-1.0, 1.0):
            for sz in (-0.075, 0.075):
                mb.add_lobe((ox + sx * 0.122 * s, oy - 0.01 * s, oz + (0.72 + sz) * s), (0.016 * s, 0.016 * s, 0.016 * s), color=c_rivet, weights=weights, subdiv=1, smooth=False)
    elif kind == "wpn_dds":
        # Iconic Dragon Dagger (p++): gleaming crimson wavy flamberge blade w/ venomous bright-green poisoned tip!
        c_drg = hex_to_srgb("#B81C22")
        c_drg_d = hex_to_srgb("#781016")
        c_gold = hex_to_srgb("#E8B82C")
        c_pois = hex_to_srgb("#34E22A")
        mb.add_loft([
            {"c": (ox, oy, oz - 0.10 * s), "rx": 0.017 * s, "ry": 0.020 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.08 * s), "rx": 0.019 * s, "ry": 0.022 * s, "n": 10, "w": weights},
        ], color="#2A2628", cap_bottom=True, cap_top=True, smooth=True)
        mb.add_lobe((ox, oy, oz - 0.115 * s), (0.024 * s, 0.024 * s, 0.024 * s), color=c_gold, weights=weights, subdiv=2, smooth=True)
        mb.add_wedge((ox, oy, oz + 0.092 * s), (0.042 * s, 0.145 * s, 0.024 * s), taper_top=(0.82, 0.85), color=c_gold, weights=weights, smooth=False)
        # Wavy kris/flamberge crimson blade + venomous bright emerald poisoned tip!
        mb.add_diamond_blade([
            (ox, oy + 0.000 * s, oz + 0.10 * s, 0.056 * s, 0.022 * s),
            (ox, oy - 0.026 * s, oz + 0.19 * s, 0.062 * s, 0.020 * s),
            (ox, oy + 0.024 * s, oz + 0.28 * s, 0.056 * s, 0.018 * s),
            (ox, oy - 0.018 * s, oz + 0.36 * s, 0.044 * s, 0.015 * s),
        ], c_drg, c_drg_d, weights=weights)
        mb.add_diamond_blade([
            (ox, oy - 0.018 * s, oz + 0.35 * s, 0.046 * s, 0.016 * s),
            (ox, oy + 0.012 * s, oz + 0.43 * s, 0.028 * s, 0.012 * s),
            (ox, oy + 0.000 * s, oz + 0.49 * s, 0.008 * s, 0.006 * s),
        ], c_pois, shade_srgb(c_pois, 0.72), weights=weights)
    elif kind == "wpn_dharok_axe":
        # Colossal weathered Barrows Dharok's Greataxe: massive sweeping notched executioner's cleaver blade!
        c_bar1 = hex_to_srgb("#5E6660")
        c_bar2 = hex_to_srgb("#3C423E")
        c_haft = hex_to_srgb("#3E2E22")
        mb.add_loft([
            {"c": (ox, oy, oz - 0.38 * s), "rx": 0.024 * s, "ry": 0.026 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.96 * s), "rx": 0.028 * s, "ry": 0.030 * s, "n": 10, "w": weights},
        ], color=c_haft, cap_bottom=True, cap_top=True, smooth=True)
        mb.add_lobe((ox, oy, oz - 0.40 * s), (0.034 * s, 0.034 * s, 0.032 * s), color=c_bar2, weights=weights, subdiv=2, smooth=True)
        # Sweeping massive single-sided executioner crescent blade pointing forward (-Y)
        mb.add_loft([
            ([(ox - 0.028 * s, oy + 0.025 * s, oz + 0.56 * s), (ox + 0.028 * s, oy + 0.025 * s, oz + 0.56 * s),
              (ox + 0.028 * s, oy + 0.025 * s, oz + 0.92 * s), (ox - 0.028 * s, oy + 0.025 * s, oz + 0.92 * s)], weights),
            ([(ox - 0.020 * s, oy - 0.220 * s, oz + 0.42 * s), (ox + 0.020 * s, oy - 0.220 * s, oz + 0.42 * s),
              (ox + 0.020 * s, oy - 0.220 * s, oz + 1.06 * s), (ox - 0.020 * s, oy - 0.220 * s, oz + 1.06 * s)], weights),
            ([(ox - 0.005 * s, oy - 0.360 * s, oz + 0.32 * s), (ox + 0.005 * s, oy - 0.360 * s, oz + 0.32 * s),
              (ox + 0.005 * s, oy - 0.360 * s, oz + 1.16 * s), (ox - 0.005 * s, oy - 0.360 * s, oz + 1.16 * s)], weights),
        ], color=c_bar1, ring_colors=[c_bar2, c_bar1], cap_bottom=True, cap_top=True, smooth=False)
        # Reinforced iron blade collar wrapping shaft + weathered fuller rib + rear counter-spike + top crown spike
        mb.add_loft([
            {"c": (ox, oy, oz + 0.55 * s), "rx": 0.036 * s, "ry": 0.038 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.93 * s), "rx": 0.038 * s, "ry": 0.040 * s, "n": 10, "w": weights},
        ], color=c_bar2, cap_bottom=True, cap_top=True, smooth=False)
        for sx in (-1.0, 1.0):
            mb.add_limb([
                ((ox + sx * 0.022 * s, oy - 0.05 * s, oz + 0.74 * s), 0.008 * s, 0.012 * s, weights),
                ((ox + sx * 0.018 * s, oy - 0.21 * s, oz + 0.74 * s), 0.008 * s, 0.014 * s, weights),
            ], color=c_bar2, n_sides=6, smooth=False)
        mb.add_loft([
            ([(ox - 0.026 * s, oy + 0.005 * s, oz + 0.65 * s), (ox + 0.026 * s, oy + 0.005 * s, oz + 0.65 * s),
              (ox + 0.026 * s, oy + 0.005 * s, oz + 0.83 * s), (ox - 0.026 * s, oy + 0.005 * s, oz + 0.83 * s)], weights),
            ([(ox - 0.018 * s, oy + 0.095 * s, oz + 0.69 * s), (ox + 0.018 * s, oy + 0.095 * s, oz + 0.69 * s),
              (ox + 0.018 * s, oy + 0.095 * s, oz + 0.79 * s), (ox - 0.018 * s, oy + 0.095 * s, oz + 0.79 * s)], weights),
            ([(ox - 0.005 * s, oy + 0.215 * s, oz + 0.73 * s), (ox + 0.005 * s, oy + 0.215 * s, oz + 0.73 * s),
              (ox + 0.005 * s, oy + 0.215 * s, oz + 0.75 * s), (ox - 0.005 * s, oy + 0.215 * s, oz + 0.75 * s)], weights),
        ], color=c_bar2, ring_colors=[c_bar2, c_bar1], cap_bottom=True, cap_top=True, smooth=False)
        mb.add_wedge((ox, oy, oz + 1.02 * s), (0.042 * s, 0.058 * s, 0.18 * s), taper_top=(0.15, 0.15), color=c_bar1, weights=weights, smooth=False)
    elif kind == "wpn_godsword":
        # Colossal iconic OSRS Godsword greatsword: two-handed grip, sweeping ornate winged crossguard, serrated ricasso & massive broad bevelled blade!
        c_blade = hex_to_srgb("#F6F8FC")
        c_fuller = hex_to_srgb("#C4CCD8")
        c_wing = hex_to_srgb("#FFF2CC")
        c_hilt = hex_to_srgb("#3A302C")
        # Long two-handed wrapped grip & faceted flared pommel
        mb.add_loft([
            {"c": (ox, oy, oz - 0.34 * s), "rx": 0.022 * s, "ry": 0.026 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.10 * s), "rx": 0.026 * s, "ry": 0.030 * s, "n": 10, "w": weights},
        ], color=c_hilt, cap_bottom=True, cap_top=True, smooth=True)
        mb.add_lobe((ox, oy, oz - 0.37 * s), (0.044 * s, 0.048 * s, 0.046 * s), color=c_wing, weights=weights, subdiv=2, smooth=False)
        # Central ornate god-medallion collar & sweeping twin feathered god-wings crossguard!
        mb.add_wedge((ox, oy, oz + 0.125 * s), (0.068 * s, 0.18 * s, 0.078 * s), taper_top=(0.90, 0.90), color=c_wing, weights=weights, smooth=False)
        mb.add_lobe((ox, oy, oz + 0.13 * s), (0.048 * s, 0.064 * s, 0.064 * s), color=c_blade, weights=weights, subdiv=2, smooth=True)
        for sy in (-1.0, 1.0):
            # Sweeping ornate crossguard wing flaring outward & curling sharply upward!
            mb.add_limb([
                ((ox, oy + sy * 0.07 * s, oz + 0.12 * s), 0.030 * s, 0.034 * s, weights),
                ((ox, oy + sy * 0.19 * s, oz + 0.15 * s), 0.026 * s, 0.032 * s, weights),
                ((ox, oy + sy * 0.29 * s, oz + 0.24 * s), 0.018 * s, 0.022 * s, weights),
                ((ox, oy + sy * 0.33 * s, oz + 0.34 * s), 0.006 * s, 0.008 * s, weights),
            ], color=c_wing, n_sides=6, smooth=False)
            # Lower swept wing feather barb
            mb.add_limb([
                ((ox, oy + sy * 0.12 * s, oz + 0.11 * s), 0.018 * s, 0.022 * s, weights),
                ((ox, oy + sy * 0.25 * s, oz + 0.12 * s), 0.008 * s, 0.010 * s, weights),
            ], color=c_fuller, n_sides=6, smooth=False)
        # Colossal broad bevelled Godsword blade w/ iconic notched ricasso & sweeping flared fuller!
        mb.add_diamond_blade([
            (ox, oy, oz + 0.16 * s, 0.105 * s, 0.034 * s),
            (ox, oy, oz + 0.30 * s, 0.122 * s, 0.032 * s),
            (ox, oy, oz + 0.38 * s, 0.088 * s, 0.030 * s),
            (ox, oy, oz + 0.56 * s, 0.138 * s, 0.030 * s),
            (ox, oy, oz + 0.96 * s, 0.128 * s, 0.026 * s),
            (ox, oy, oz + 1.22 * s, 0.088 * s, 0.020 * s),
            (ox, oy, oz + 1.38 * s, 0.012 * s, 0.008 * s),
        ], c_blade, c_fuller, weights=weights)
    elif kind == "wpn_dragon_claws":
        # Iconic gleaming crimson 3-pronged Dragon Claws gauntlet blades mounted over Hand_R!
        c_drg = hex_to_srgb("#C61820")
        c_drg_hi = hex_to_srgb("#E82830")
        c_drg_d = hex_to_srgb("#6C0C12")
        c_gold = hex_to_srgb("#ECB828")
        c_dark = hex_to_srgb("#281A1C")
        # Armored crimson & obsidian wrist cuff + dorsal knuckle housing wrapping Hand_R
        mb.add_loft([
            {"c": (ox, oy, oz - 0.12 * s), "rx": 0.056 * s, "ry": 0.058 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.04 * s), "rx": 0.068 * s, "ry": 0.070 * s, "n": 10, "w": weights},
            {"c": (ox, oy, oz + 0.11 * s), "rx": 0.072 * s, "ry": 0.054 * s, "n": 10, "w": weights},
        ], color=c_drg_d, ring_colors=[c_dark, c_drg], cap_bottom=True, cap_top=True, smooth=False)
        # Golden knuckle mounting bar & studs
        mb.add_wedge((ox, oy - 0.01 * s, oz + 0.11 * s), (0.148 * s, 0.052 * s, 0.036 * s), taper_top=(0.9, 0.9), color=c_gold, weights=weights, smooth=False)
        # THREE iconic curved gleaming crimson raptor-talon claw blades fanning boldly forward!
        for cx, length_m, spread_y in ((-0.052, 0.94, 0.01), (0.000, 1.06, -0.01), (0.052, 0.94, 0.01)):
            mb.add_limb([
                ((ox + cx * s, oy + spread_y * s,          oz + 0.11 * s),                0.015 * s, 0.026 * s, weights),
                ((ox + cx * 1.08 * s, oy - 0.035 * s,      oz + (0.11 + 0.15 * length_m) * s), 0.012 * s, 0.024 * s, weights),
                ((ox + cx * 1.14 * s, oy - 0.095 * s,      oz + (0.11 + 0.29 * length_m) * s), 0.008 * s, 0.018 * s, weights),
                ((ox + cx * 1.16 * s, oy - 0.165 * s,      oz + (0.11 + 0.37 * length_m) * s), 0.003 * s, 0.005 * s, weights),
            ], color=c_drg_hi, ring_colors=[c_drg_d, c_drg, c_drg_hi], n_sides=6, smooth=False)
    elif kind == "wpn_dark_bow":
        # Sleek midnight-obsidian double-recurve Dark Bow w/ glowing crimson-violet energy horns & crimson twin string!
        # Socketed on Shield_L using exact upright-outward ranger carry (identical to wpn_shortbow/wpn_longbow for flawless attack_bow & zero cape/arm clipping!)
        half_h = 0.74 * s
        belly = 0.22 * s
        c_obs = hex_to_srgb("#221C2B")
        c_obs_hi = hex_to_srgb("#423254")
        c_crim = hex_to_srgb("#D81C48")
        c_viol = hex_to_srgb("#942CE6")
        c_str = hex_to_srgb("#F05478")
        rmat = Euler((math.radians(6.0), math.radians(6.0), math.radians(-24.0)), "XYZ").to_matrix()
        grip_off = Vector((ox - 0.015 * s, oy - 0.048 * s, oz - 0.095 * s))
        def bp(lx, ly, lz):
            p = rmat @ Vector((lx, ly, lz)) + grip_off
            return (p.x, p.y, p.z)
        # Dramatic double-recurve midnight obsidian bow limbs
        mb.add_limb([
            (bp(0, belly - 0.05 * s, -half_h),        0.008 * s, 0.010 * s, weights),
            (bp(0, belly + 0.07 * s, -half_h * 0.72), 0.018 * s, 0.022 * s, weights),
            (bp(0, belly * 0.30,     -half_h * 0.38), 0.024 * s, 0.028 * s, weights),
            (bp(0, 0.0,               0.0),           0.026 * s, 0.030 * s, weights),
            (bp(0, belly * 0.30,      half_h * 0.38), 0.024 * s, 0.028 * s, weights),
            (bp(0, belly + 0.07 * s,  half_h * 0.72), 0.018 * s, 0.022 * s, weights),
            (bp(0, belly - 0.05 * s,  half_h),        0.008 * s, 0.010 * s, weights),
        ], color=c_obs, ring_colors=[c_crim, c_obs_hi, c_obs, c_obs, c_obs_hi, c_crim], n_sides=8, smooth=False)
        # Jagged obsidian shadow-fins & glowing crimson-violet energy nodes on both recurve shoulders!
        for sz in (-1.0, 1.0):
            mb.add_lobe(bp(0, belly + 0.08 * s, sz * half_h * 0.74), (0.022 * s, 0.028 * s, 0.032 * s), color=c_viol, weights=weights, subdiv=1, smooth=False, ao_strength=0.1)
            mb.add_limb([
                (bp(0, belly * 0.28,       sz * half_h * 0.35), 0.016 * s, 0.024 * s, weights),
                (bp(0, belly * 0.02 - 0.09 * s, sz * half_h * 0.56), 0.006 * s, 0.010 * s, weights),
            ], color=c_crim, n_sides=6, smooth=False)
        # Crimson-glow grip wrap + luminous taut bowstring
        mb.add_lobe(bp(0, -0.012 * s, 0.0), (0.030 * s, 0.034 * s, 0.078 * s), color=c_crim, weights=weights, subdiv=1, smooth=False)
        mb.add_limb([
            (bp(0, belly - 0.04 * s, -half_h * 0.96), 0.005 * s, 0.005 * s, weights),
            (bp(0, belly + 0.04 * s,  0.0),           0.005 * s, 0.005 * s, weights),
            (bp(0, belly - 0.04 * s,  half_h * 0.96), 0.005 * s, 0.005 * s, weights),
        ], color=c_str, n_sides=6, smooth=True)


def build_equipment_pack_glb():
    """
    Build public/assets/models/characters/equipment_pack.glb containing ALL 37 smooth HDOS
    equipment & appearance meshes with authentic metallic PBR on armor/shields/weapons!
    """
    clear_scene()
    equip_meta = []

    def add_equip(name, socket, tintable, pbr, build_fn, default_hex=None, emissive_hex=None):
        mb = OSRSMeshBuilder(name)
        build_fn(mb)
        mat = make_hdos_material(f"Mat_{name}", pbr=pbr, base_tint_hex=default_hex, emissive_hex=emissive_hex)
        obj = mb.finalize(mat, arm_obj=None)
        tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
        equip_meta.append({"name": name, "socket": socket, "tintable": tintable, "pbr": pbr, "tris": tris})

    # Headgear & Hair
    add_equip("hair_short",    "Head", True,  "matte", lambda mb: add_hair_short_geom(mb, 0.0, 1.0, "#F2F2F2"))
    add_equip("hair_long",     "Head", True,  "matte", lambda mb: add_hair_long_geom(mb, 0.0, 1.0, "#F2F2F2"))
    add_equip("hair_spiky",    "Head", True,  "matte", lambda mb: add_hair_spiky_geom(mb, 0.0, 1.0, "#F2F2F2"))
    add_equip("hair_ponytail", "Head", True,  "matte", lambda mb: add_hair_ponytail_geom(mb, 0.0, 1.0, "#F2F2F2"))
    add_equip("hair_bald",     "Head", True,  "matte", lambda mb: mb.add_lobe((0, 0.004, 0.225), (0.042, 0.048, 0.018), "#F2F2F2", subdiv=1))
    add_equip("beard_full",    "Head", True,  "matte", lambda mb: add_beard_full_geom(mb, 0.0, 1.0, "#F2F2F2"))
    add_equip("beard_trimmed", "Head", True,  "matte", lambda mb: add_beard_trimmed_geom(mb, 0.0, 1.0, "#F2F2F2"))
    add_equip("helm_full",     "Head", True,  "metal", lambda mb: add_helm_full_geom(mb, 0.0, 1.0, "#F2F2F2"))
    add_equip("helm_med",      "Head", True,  "metal", lambda mb: add_helm_med_geom(mb, 0.0, 1.0, "#F2F2F2"))
    add_equip("hat_wizard",    "Head", True,  "matte", lambda mb: add_hat_wizard_geom(mb, 0.0, 1.0, "#F2F2F2", band_color="#C8C8C8"))
    add_equip("hat_chef",      "Head", False, "matte", lambda mb: add_hat_chef_geom(mb, 0.0, 1.0, "#F7F4ED"))

    def build_coif(mb):
        """AAA Stitched medieval leather coif w/ neck capelet, crown center seam, brow rim & chin-tie straps!"""
        c_l, c_s, c_hi = "#845B34", "#4A2F16", "#A67848"
        mb.add_loft([
            {"c": (0, 0.022, -0.025), "rx": 0.120, "ry": 0.114, "n": 14, "rot": math.pi / 14, "front_y": 0.54, "back_y": 1.16},
            {"c": (0, 0.018,  0.090), "rx": 0.106, "ry": 0.116, "n": 14, "rot": math.pi / 14, "front_y": 0.72, "back_y": 1.16},
            {"c": (0, 0.006,  0.192), "rx": 0.105, "ry": 0.118, "n": 14, "rot": math.pi / 14},
            {"c": (0, 0.008,  0.268), "rx": 0.056, "ry": 0.072, "n": 14, "rot": math.pi / 14},
        ], color=c_l, ring_colors=[c_s, c_l, c_hi], cap_bottom=True, cap_top=True, smooth=True)
        mb.add_wedge((0, 0.005, 0.262), (0.022, 0.162, 0.024), taper_top=(0.55, 0.80), color=c_s, smooth=False)
        for sx in (-1.0, 1.0):
            mb.add_limb([
                ((sx * 0.088, -0.052, 0.068), 0.010, 0.012, None),
                ((sx * 0.060, -0.076, -0.010), 0.009, 0.010, None),
            ], color=c_s, n_sides=6, smooth=False)
    add_equip("coif_leather",  "Head", False, "matte", build_coif)

    def build_tiara_rc(mb):
        """AAA Sleek sculpted metallic Runecrafting Tiara circlet w/ filigree side wings & faceted diamond runic emblem!"""
        c_m, c_hi, c_dk = "#F2F2F2", "#FFFFFF", "#B8B8B8"
        n = 20
        r_in, r_out = 0.098, 0.115
        pts_b_in, pts_b_out, pts_t_in, pts_t_out = [], [], [], []
        for i in range(n):
            a = 2.0 * math.pi * i / n
            ca, sa = math.cos(a), math.sin(a)
            front_boost = max(0.0, -sa) ** 3 * 0.064
            side_wing = (abs(ca) ** 4) * 0.018
            z_bot = 0.168
            z_top = 0.196 + front_boost + side_wing
            pts_b_in.append((ca * r_in, sa * (r_in + 0.010), z_bot))
            pts_b_out.append((ca * r_out, sa * (r_out + 0.010), z_bot))
            pts_t_in.append((ca * r_in, sa * (r_in + 0.010), z_top))
            pts_t_out.append((ca * r_out, sa * (r_out + 0.010), z_top))
        mb.add_loft([(pts_b_out, None), (pts_t_out, None), (pts_t_in, None), (pts_b_in, None)], color=c_m, ring_colors=[c_m, c_hi, c_dk], cap_bottom=False, cap_top=False, smooth=True)
        # Faceted diamond runic emblem gem & bezel setting on brow peak
        mb.add_lobe((0.0, -0.125, 0.218), (0.028, 0.016, 0.036), color=c_dk, subdiv=1, smooth=False)
        mb.add_lobe((0.0, -0.132, 0.218), (0.020, 0.015, 0.028), color=c_hi, subdiv=1, smooth=False, ao_strength=0.18)
    add_equip("tiara_rc",      "Head", True,  "metal", build_tiara_rc)

    def build_helm_barrows(mb):
        """AAA Iconic weathered Barrows Knight Great-Helm: tall beveled crown crest, riveted brow, barred grate visor & ridged curving battle-horns!"""
        c_m, c_d, c_hi, c_horn, c_htip = "#E6EBE6", "#9AA49C", "#F6FAF6", "#DDD4BE", "#6A6252"
        mb.add_loft([
            {"c": (0, -0.008, -0.022), "rx": 0.108, "ry": 0.122, "n": 14, "rot": math.pi / 14, "keel_front": 0.026},
            {"c": (0, -0.006,  0.140), "rx": 0.119, "ry": 0.133, "n": 14, "rot": math.pi / 14, "keel_front": 0.028},
            {"c": (0,  0.002,  0.252), "rx": 0.102, "ry": 0.120, "n": 14, "rot": math.pi / 14, "keel_front": 0.020},
            {"c": (0,  0.006,  0.314), "rx": 0.048, "ry": 0.064, "n": 14, "rot": math.pi / 14},
        ], color=c_m, ring_colors=[c_d, c_m, c_hi], cap_bottom=True, cap_top=True, smooth=True)
        # Crown battle-crest fin + riveted brow band
        mb.add_wedge((0.0, 0.006, 0.318), (0.028, 0.190, 0.046), taper_top=(0.35, 0.72), color=c_hi, smooth=False)
        mb.add_loft([
            {"c": (0, -0.005, 0.150), "rx": 0.122, "ry": 0.136, "n": 14, "rot": math.pi / 14, "keel_front": 0.028},
            {"c": (0, -0.004, 0.174), "rx": 0.121, "ry": 0.135, "n": 14, "rot": math.pi / 14, "keel_front": 0.026},
        ], color=c_d, cap_bottom=True, cap_top=True, smooth=False)
        # Recessed black eye-slit & vertical barred visor grate slits
        mb.add_quad_patch((-0.078, -0.158, 0.110), (0.078, -0.158, 0.110), (0.080, -0.158, 0.142), (-0.080, -0.158, 0.142), "#0E1210", None, 0.05)
        for vx in (-0.044, 0.0, 0.044):
            mb.add_quad_patch((vx - 0.009, -0.160, 0.024), (vx + 0.009, -0.160, 0.024), (vx + 0.009, -0.160, 0.118), (vx - 0.009, -0.160, 0.118), "#0E1210", None, 0.05)
        # Ridged sweeping twin Barrows battle-horns!
        for sx in (-1.0, 1.0):
            mb.add_limb([
                ((sx * 0.095, -0.010, 0.205), 0.038, 0.038, None),
                ((sx * 0.162, -0.018, 0.232), 0.031, 0.031, None),
                ((sx * 0.216, -0.042, 0.285), 0.023, 0.023, None),
                ((sx * 0.246, -0.095, 0.352), 0.014, 0.014, None),
                ((sx * 0.242, -0.138, 0.402), 0.006, 0.006, None),
            ], color=c_horn, ring_colors=[c_d, c_horn, c_horn, c_htip], n_sides=10, smooth=True)
    add_equip("helm_barrows",  "Head", True,  "metal", build_helm_barrows)

    def build_helm_slayer(mb):
        """AAA Iconic OSRS Slayer Helmet: faceted gunmetal dome, spined crest, earmuff cups, ribbed respirator, glowing cyan goggles & Black Mask horns!"""
        c_iron, c_dark, c_hi = "#545C68", "#282D36", "#828C9A"
        c_horn, c_horn_tip, c_cyan = "#E2D8C0", "#645C4E", "#28F4EA"
        mb.add_loft([
            {"c": (0, -0.006, -0.022), "rx": 0.112, "ry": 0.126, "n": 14, "rot": math.pi / 14, "keel_front": 0.024},
            {"c": (0, -0.008,  0.090), "rx": 0.119, "ry": 0.133, "n": 14, "rot": math.pi / 14, "keel_front": 0.030},
            {"c": (0, -0.004,  0.190), "rx": 0.115, "ry": 0.129, "n": 14, "rot": math.pi / 14, "keel_front": 0.024},
            {"c": (0,  0.004,  0.278), "rx": 0.068, "ry": 0.084, "n": 14, "rot": math.pi / 14},
        ], color=c_iron, ring_colors=[c_dark, c_iron, c_hi], cap_bottom=True, cap_top=True, smooth=True)
        # Spined dorsal helmet ridge crest + articulated side earmuff cups w/ acoustic rings
        mb.add_wedge((0.0, 0.006, 0.280), (0.034, 0.205, 0.052), taper_top=(0.40, 0.72), color=c_hi, smooth=False)
        for sy in (-0.055, 0.015, 0.080):
            mb.add_wedge((0.0, sy, 0.312), (0.022, 0.038, 0.036), taper_top=(0.18, 0.25), color=c_hi, smooth=False)
        for sx in (-1.0, 1.0):
            mb.add_lobe((sx * 0.124, 0.002, 0.105), (0.032, 0.060, 0.060), color=c_dark, subdiv=2, smooth=True)
            mb.add_lobe((sx * 0.146, 0.002, 0.105), (0.014, 0.036, 0.036), color=c_hi, subdiv=1, smooth=False)
        # Sculpted ribbed dark respirator faceguard & nose-peg + side breathing filters!
        mb.add_wedge((0.0, -0.150, 0.044), (0.122, 0.068, 0.102), taper_top=(0.82, 0.72), color=c_dark, smooth=False)
        for rz in (0.018, 0.044, 0.070, 0.094):
            mb.add_wedge((0.0, -0.178, rz), (0.092, 0.022, 0.013), taper_top=(0.92, 0.90), color=c_hi, smooth=False)
        for sx in (-1.0, 1.0):
            mb.add_lobe((sx * 0.072, -0.154, 0.044), (0.022, 0.024, 0.026), color=c_iron, subdiv=1, smooth=False)
        # Recessed black visor housing gleaming cyan slayer goggles + sweeping ridged Black Mask horns!
        mb.add_quad_patch((-0.080, -0.158, 0.112), (0.080, -0.158, 0.112), (0.084, -0.158, 0.150), (-0.084, -0.158, 0.150), "#0A0E12", None, 0.05)
        for sx in (-1.0, 1.0):
            mb.add_lobe((sx * 0.042, -0.162, 0.130), (0.028, 0.014, 0.015), color=c_cyan, subdiv=1, smooth=True, ao_strength=0.04)
            mb.add_limb([
                ((sx * 0.096, -0.022, 0.195), 0.036, 0.036, None),
                ((sx * 0.156, -0.042, 0.225), 0.029, 0.029, None),
                ((sx * 0.208, -0.076, 0.278), 0.021, 0.021, None),
                ((sx * 0.236, -0.136, 0.354), 0.008, 0.008, None),
            ], color=c_horn, ring_colors=[c_horn, c_horn, c_horn_tip], n_sides=10, smooth=True)
    add_equip("helm_slayer",   "Head", False, "metal", build_helm_slayer)

    # Armor & Body (gleaming metal PBR on platebody, chainbody, platelegs, amulet!)
    add_equip("armor_platebody", "Chest", True, "metal", lambda mb: add_platebody_geom(mb, 0.0, 1.0, "#F2F2F2"))
    add_equip("armor_chainbody", "Chest", True, "metal", lambda mb: add_chainbody_geom(mb, 0.0, 1.0, "#F2F2F2"))
    add_equip("robe_top",        "Chest", True, "matte", lambda mb: add_robe_top_geom(mb, 0.0, 1.0, "#F2F2F2", trim_color="#C4C4C4"))

    def build_armor_dhide(mb):
        """Fitted sculpted HDOS Ranger Dragonhide / Studded Leather Body w/ layered scale plates & cross-straps!"""
        c_main, c_strap, c_stud = "#F0F0F0", "#827868", "#D6CEB8"
        mb.add_loft([
            {"c": (0, 0.0, -0.32),      "rx": 0.178, "ry": 0.118, "n": 12, "rot": math.pi / 12},
            {"c": (0, 0.0, -0.20),      "rx": 0.162, "ry": 0.110, "n": 12, "rot": math.pi / 12},
            {"c": (0, -0.004, -0.02),   "rx": 0.212, "ry": 0.132, "n": 12, "rot": math.pi / 12, "keel_front": 0.016},
            {"c": (0, -0.005,  0.15),   "rx": 0.244, "ry": 0.140, "n": 12, "rot": math.pi / 12, "keel_front": 0.018},
            {"c": (0,  0.002,  0.23),   "rx": 0.176, "ry": 0.106, "n": 12, "rot": math.pi / 12},
        ], color=c_main, ring_colors=[c_strap, c_main, c_main, c_main], cap_bottom=True, cap_top=True, smooth=True)
        # Diagonal ranger chest bandolier strap + studs
        mb.add_wedge((0.0, -0.142, 0.04), (0.34, 0.024, 0.042), taper_top=(0.92, 0.9), color=c_strap, rot_euler=(0, math.radians(-38), 0), smooth=False)
        for sx in (-1.0, 1.0):
            # Fitted leather shoulder guards stopping cleanly above elbow
            mb.add_loft([
                {"c": (sx * 0.228, 0.004, 0.08), "rx": 0.072, "ry": 0.074, "n": 10},
                {"c": (sx * 0.220, 0.002, 0.15), "rx": 0.080, "ry": 0.080, "n": 10},
                {"c": (sx * 0.196, 0.000, 0.21), "rx": 0.072, "ry": 0.072, "n": 10},
            ], color=c_main, ring_colors=[c_strap, c_main], cap_bottom=True, cap_top=True, smooth=True)
            for row_z in (-0.06, 0.08):
                mb.add_lobe((sx * 0.105, -0.144, row_z), (0.014, 0.012, 0.014), color=c_stud, subdiv=1, smooth=False)
    add_equip("armor_dhide",     "Chest", True, "matte", build_armor_dhide)

    def build_platelegs(mb):
        c_m, c_trim = "#F2F2F2", "#C6C6C6"
        mb.add_loft([
            {"c": (0, 0.0, -0.10), "rx": 0.188, "ry": 0.124, "n": 12, "rot": math.pi / 12},
            {"c": (0, 0.0,  0.04), "rx": 0.176, "ry": 0.116, "n": 12, "rot": math.pi / 12},
            {"c": (0, 0.0,  0.11), "rx": 0.170, "ry": 0.110, "n": 12, "rot": math.pi / 12},
        ], color=c_m, ring_colors=[c_m, c_trim], cap_bottom=True, cap_top=True, smooth=True)
        for sx in (-1.0, 1.0):
            lx = sx * 0.102
            mb.add_loft([
                {"c": (lx, 0.008, -0.66), "rx": 0.056, "ry": 0.058, "n": 10},
                {"c": (lx, 0.000, -0.40), "rx": 0.072, "ry": 0.076, "n": 10},
                {"c": (lx, -0.006, -0.18), "rx": 0.088, "ry": 0.090, "n": 10},
                {"c": (lx, 0.000, -0.02), "rx": 0.092, "ry": 0.094, "n": 10},
            ], color=c_m, cap_bottom=True, cap_top=True, smooth=True)
            mb.add_lobe((lx, -0.076, -0.40), (0.046, 0.032, 0.056), color=c_trim, subdiv=2, smooth=True)
    add_equip("armor_platelegs", "Pelvis",    True, "metal", build_platelegs)

    # ==========================================================================
    # MAKEOVER TORSO & LEG STYLE OVERLAYS (Chest / Pelvis sockets, tintable #F2F2F2!)
    # ==========================================================================
    def build_torso_vest(mb):
        """Tailored sleeveless medieval doublet vest w/ raised sculpted shoulder straps (ZERO female shoulder horns!) & crisp level hem +1.5cm above legs_skirt!"""
        c_main, c_trim, c_btn = "#F2F2F2", "#B8B8B8", "#FFFFFF"
        mb.add_loft([
            {"c": (0, -0.004, -0.245), "rx": 0.202, "ry": 0.140, "n": 14, "rot": math.pi / 14, "back_y": 0.96},  # Clean level hem +1.5cm ABOVE legs_skirt top rim (0.960) -> ZERO waist notch/clip!
            {"c": (0, -0.005, -0.185), "rx": 0.194, "ry": 0.136, "n": 14, "rot": math.pi / 14, "back_y": 0.96},
            {"c": (0, -0.008, -0.015), "rx": 0.234, "ry": 0.146, "n": 14, "rot": math.pi / 14, "keel_front": 0.010},
            {"c": (0, -0.006,  0.145), "rx": 0.238, "ry": 0.146, "n": 14, "rot": math.pi / 14, "keel_front": 0.010},
            {"c": (0,  0.000,  0.214), "rx": 0.212, "ry": 0.122, "n": 14, "rot": math.pi / 14},  # Sleek continuous shoulder-strap yoke covering deltoid root!
            {"c": (0,  0.002,  0.238), "rx": 0.154, "ry": 0.098, "n": 14, "rot": math.pi / 14},  # Snug neckline finish
        ], color=c_main, ring_colors=[c_trim, c_main, c_main, c_main, c_trim], cap_bottom=True, cap_top=True, smooth=True)
        # Flush contoured armhole shoulder-strap blend (ZERO bare-skin horns AND ZERO raised nubs in Female & Male inhale!)
        for sx in (-1.0, 1.0):
            mb.add_lobe(
                (sx * 0.184, 0.000, 0.192), (0.052, 0.066, 0.032),
                color=c_main, subdiv=2, smooth=True,
            )
            mb.add_limb([
                ((sx * 0.088, -0.124, 0.224), 0.020, 0.014, None),
                ((sx * 0.054, -0.168, 0.145), 0.022, 0.015, None),
                ((sx * 0.016, -0.172, 0.078), 0.019, 0.014, None),
            ], color=c_trim, n_sides=6, smooth=False)
        mb.add_limb([
            ((0.0, -0.148, -0.235), 0.018, 0.012, None),
            ((0.0, -0.150, -0.160), 0.018, 0.012, None),
            ((0.0, -0.168, -0.015), 0.018, 0.012, None),
            ((0.0, -0.172,  0.090), 0.018, 0.012, None),
        ], color=c_trim, n_sides=6, smooth=False)
        for by, bz in ((-0.156, -0.20), (-0.164, -0.11), (-0.176, -0.02), (-0.180, 0.07)):
            mb.add_lobe((0.0, by, bz), (0.015, 0.011, 0.015), color=c_btn, subdiv=1, smooth=False)
    add_equip("torso_vest",   "Chest", True, "matte", build_torso_vest)

    def build_torso_shirt(mb):
        """Tailored collared medieval tunic-shirt w/ open folded V-collar, cross-laced chest ties & clean flared hem!"""
        c_main, c_fold, c_lace = "#F4F4F4", "#C8C8C8", "#949494"
        mb.add_loft([
            {"c": (0, -0.002, -0.340), "rx": 0.220, "ry": 0.156, "n": 14, "rot": math.pi / 14},
            {"c": (0, -0.004, -0.210), "rx": 0.198, "ry": 0.142, "n": 14, "rot": math.pi / 14},
            {"c": (0, -0.008, -0.010), "rx": 0.238, "ry": 0.146, "n": 14, "rot": math.pi / 14},
            {"c": (0, -0.008,  0.140), "rx": 0.256, "ry": 0.150, "n": 14, "rot": math.pi / 14},
            {"c": (0,  0.002,  0.228), "rx": 0.188, "ry": 0.116, "n": 14, "rot": math.pi / 14},
        ], color=c_main, ring_colors=[c_fold, c_main, c_main, c_fold], cap_bottom=True, cap_top=True, smooth=True)
        # Folded open Renaissance shirt collar + 3 crisp chest cross-laces
        for sx in (-1.0, 1.0):
            mb.add_wedge(
                (sx * 0.084, -0.114, 0.205), (0.082, 0.090, 0.042),
                taper_top=(0.8, 0.7), color=c_fold, rot_euler=(math.radians(20), sx * math.radians(18), sx * math.radians(-18)), smooth=True,
            )
            mb.add_lobe((sx * 0.220, 0.000, 0.152), (0.064, 0.064, 0.064), color=c_main, subdiv=2, smooth=True)
        for ly, lz in ((-0.162, 0.04), (-0.164, 0.10), (-0.160, 0.15)):
            mb.add_wedge((0.0, ly, lz), (0.056, 0.016, 0.012), taper_top=(0.95, 0.9), color=c_lace, rot_euler=(0, math.radians(16), 0), smooth=False)
            mb.add_wedge((0.0, ly, lz), (0.056, 0.016, 0.012), taper_top=(0.95, 0.9), color=c_lace, rot_euler=(0, math.radians(-16), 0), smooth=False)
    add_equip("torso_shirt",  "Chest", True, "matte", build_torso_shirt)

    def build_torso_jerkin(mb):
        """Belted adventurer jerkin w/ upturned collar, layered shoulder caps, contoured diagonal strap & +1.8cm flared level 360° hem (ZERO Z-fighting w/ legs_breeches!)."""
        c_main, c_trim, c_dark, c_hi = "#EBEBEB", "#B0B0B0", "#828282", "#FFFFFF"
        mb.add_loft([
            {"c": (0,  0.000, -0.355), "rx": 0.228, "ry": 0.164, "n": 14, "rot": math.pi / 14},  # +1.8cm flared clean level 360° hem clearing inset legs_breeches by +4.8cm across ALL idle frames!
            {"c": (0, -0.002, -0.285), "rx": 0.214, "ry": 0.154, "n": 14, "rot": math.pi / 14},
            {"c": (0, -0.004, -0.205), "rx": 0.198, "ry": 0.144, "n": 14, "rot": math.pi / 14},
            {"c": (0, -0.008, -0.020), "rx": 0.242, "ry": 0.148, "n": 14, "rot": math.pi / 14, "keel_front": 0.010},
            {"c": (0, -0.009,  0.140), "rx": 0.262, "ry": 0.152, "n": 14, "rot": math.pi / 14, "keel_front": 0.012},
            {"c": (0,  0.002,  0.228), "rx": 0.188, "ry": 0.114, "n": 14, "rot": math.pi / 14},
        ], color=c_main, ring_colors=[c_trim, c_trim, c_dark, c_main, c_trim], cap_bottom=True, cap_top=True, smooth=True)
        # Upturned adventurer collar + contoured diagonal bandolier strap hugging outer chest + bold waist belt & buckle!
        mb.add_loft([
            {"c": (0, 0.008, 0.215), "rx": 0.114, "ry": 0.100, "n": 12, "front_y": 0.80},
            {"c": (0, 0.016, 0.266), "rx": 0.124, "ry": 0.106, "n": 12, "front_y": 0.72},
        ], color=c_dark, cap_bottom=False, cap_top=True, smooth=True)
        mb.add_limb([
            (( 0.160, -0.118,  0.210), 0.024, 0.014, None),
            (( 0.088, -0.168,  0.125), 0.024, 0.014, None),
            (( 0.000, -0.178,  0.020), 0.024, 0.014, None),
            ((-0.095, -0.160, -0.095), 0.024, 0.014, None),
            ((-0.162, -0.126, -0.205), 0.024, 0.014, None),
        ], color=c_dark, n_sides=6, smooth=False)
        mb.add_loft([
            {"c": (0, -0.004, -0.244), "rx": 0.206, "ry": 0.150, "n": 14, "rot": math.pi / 14},
            {"c": (0, -0.004, -0.182), "rx": 0.206, "ry": 0.150, "n": 14, "rot": math.pi / 14},
        ], color=c_dark, cap_bottom=True, cap_top=True, smooth=False)
        mb.add_wedge((0.0, -0.158, -0.214), (0.068, 0.024, 0.064), taper_top=(0.92, 0.9), color=c_hi, smooth=False)
        # Layered angled leather shoulder-cap flaps (stop cleanly above elbow pivot!)
        for sx in (-1.0, 1.0):
            mb.add_wedge(
                (sx * 0.240, 0.000, 0.174), (0.122, 0.154, 0.084),
                taper_top=(0.72, 0.76), color=c_trim, rot_euler=(0, sx * math.radians(24), 0), smooth=False,
            )
            mb.add_wedge(
                (sx * 0.256, 0.000, 0.128), (0.126, 0.158, 0.022),
                taper_top=(0.95, 0.95), color=c_dark, rot_euler=(0, sx * math.radians(24), 0), smooth=False,
            )
    add_equip("torso_jerkin", "Chest", True, "matte", build_torso_jerkin)

    def build_legs_flared(mb):
        """Medieval flared-hem traveler trousers w/ inset upper waist cleanly inside torso hems & wide bell-cuff hems!"""
        c_main, c_trim = "#F2F2F2", "#C4C4C4"
        mb.add_loft([
            {"c": (0, -0.002, -0.10), "rx": 0.194, "ry": 0.128, "n": 14, "rot": math.pi / 14},
            {"c": (0,  0.000, -0.01), "rx": 0.180, "ry": 0.116, "n": 14, "rot": math.pi / 14},
            {"c": (0,  0.000,  0.065), "rx": 0.160, "ry": 0.104, "n": 14, "rot": math.pi / 14},
        ], color=c_main, ring_colors=[c_main, c_trim], cap_bottom=True, cap_top=True, smooth=True)
        for sx in (-1.0, 1.0):
            lx = sx * 0.106
            mb.add_loft([
                {"c": (lx, -0.006, -0.62), "rx": 0.116, "ry": 0.118, "n": 12},  # Wide stylized flared bell-cuff!
                {"c": (lx, -0.020, -0.42), "rx": 0.094, "ry": 0.098, "n": 12},  # Clean knee clearance during idle pose!
                {"c": (lx, -0.014, -0.22), "rx": 0.104, "ry": 0.106, "n": 12},
                {"c": (lx, -0.002, -0.04), "rx": 0.090, "ry": 0.092, "n": 12},
            ], color=c_main, ring_colors=[c_trim, c_main, c_main], cap_bottom=True, cap_top=True, smooth=True)
    add_equip("legs_flared",   "Pelvis", True, "matte", build_legs_flared)

    def build_legs_breeches(mb):
        """Tailored puffy Renaissance breeches w/ -2.5cm inset & lowered upper pelvis cleanly inside torso_jerkin flared hem (ZERO 360° Z-fighting!) & banded knee cuffs!"""
        c_main, c_cuff = "#F2F2F2", "#B0B0B0"
        mb.add_loft([
            {"c": (0, -0.002, -0.100), "rx": 0.196, "ry": 0.130, "n": 14, "rot": math.pi / 14},
            {"c": (0,  0.000, -0.010), "rx": 0.180, "ry": 0.116, "n": 14, "rot": math.pi / 14},  # Cleanly inset inside torso_jerkin flared hem (0.228/0.164)!
            {"c": (0,  0.000,  0.065), "rx": 0.160, "ry": 0.104, "n": 14, "rot": math.pi / 14},  # -2.5cm radial inset & -2.5cm lowered top Z -> ZERO idle breathing Z-fight!
        ], color=c_main, ring_colors=[c_main, c_cuff], cap_bottom=True, cap_top=True, smooth=True)
        for sx in (-1.0, 1.0):
            lx = sx * 0.106
            # Voluminous bloused Renaissance breeches starting cleanly below torso_jerkin hem (z=-0.045) down to crisp knee garter cuff!
            mb.add_loft([
                {"c": (lx, -0.022, -0.40), "rx": 0.088, "ry": 0.092, "n": 12},  # Clean knee garter cuff outside Body_Legs!
                {"c": (lx, -0.020, -0.34), "rx": 0.098, "ry": 0.102, "n": 12},
                {"c": (lx, -0.014, -0.20), "rx": 0.122, "ry": 0.126, "n": 12},  # Puffy bloused thigh volume!
                {"c": (lx, -0.006, -0.11), "rx": 0.112, "ry": 0.116, "n": 12},
                {"c": (lx, -0.002, -0.04), "rx": 0.088, "ry": 0.090, "n": 12},  # Cleanly tucked inside torso_jerkin hem!
            ], color=c_main, ring_colors=[c_cuff, c_main, c_main, c_main], cap_bottom=True, cap_top=True, smooth=True)
    add_equip("legs_breeches", "Pelvis", True, "matte", build_legs_breeches)

    def build_legs_skirt(mb):
        """Authentic OSRS knee-length pleated medieval skirt / kilt w/ full-wrap waistband sitting cleanly -1.5cm below torso_vest level hem (ZERO 360° notch/clip)!"""
        c_main, c_pleat, c_trim = "#F2F2F2", "#D4D4D4", "#B8B8B8"
        n_seg = 16
        # Top waistband rim at Pelvis +0.100 (world 0.960) sits cleanly -1.5cm below torso_vest bottom hem (world 0.975), while enclosing Body_Torso hem (0.845, 0.192/0.120) on all 360 deg!
        levels = [
            (-0.46, 0.252, 0.192, 0.016),  # Flared pleated hem
            (-0.34, 0.238, 0.176, 0.014),
            (-0.18, 0.220, 0.156, 0.010),
            (-0.04, 0.212, 0.146, 0.004),  # Encloses Body_Torso hem (0.192/0.120) w/ +2.0cm all-around clearance!
            ( 0.03, 0.202, 0.138, 0.000),
            ( 0.100, 0.186, 0.128, 0.000), # Clean level waistband rim -1.5cm below torso_vest bottom hem!
        ]
        rings = []
        for pz, rx, ry, pleat_amp in levels:
            pts = []
            for k in range(n_seg):
                a = 2.0 * math.pi * k / n_seg
                wave = pleat_amp if (k % 2 == 0) else -pleat_amp * 0.65
                pts.append((math.cos(a) * (rx + wave), math.sin(a) * (ry + wave * 0.8), pz))
            rings.append((pts, None))
        mb.add_loft(
            rings, color=c_main, checkered_color=c_pleat,
            ring_colors=[c_trim, c_main, c_main, c_main, c_trim],
            cap_bottom=True, cap_top=True, smooth=True,
        )
    add_equip("legs_skirt",    "Pelvis", True, "matte", build_legs_skirt)

    def build_stronghold_boots(mb, fancy=True):
        """Paired Stronghold of Security boots authored at Pelvis origin (feet at z = -0.86..-0.60)."""
        for sx in (-1.0, 1.0):
            bx = sx * 0.102
            if fancy:
                # Iconic rainbow-banded Fancy Boots w/ sculpted golden side wings!
                mb.add_loft([
                    {"c": (bx, 0.008, -0.78), "rx": 0.056, "ry": 0.062, "n": 10},
                    {"c": (bx, 0.008, -0.71), "rx": 0.058, "ry": 0.062, "n": 10},
                    {"c": (bx, 0.006, -0.64), "rx": 0.066, "ry": 0.068, "n": 10},
                    {"c": (bx, 0.006, -0.59), "rx": 0.072, "ry": 0.074, "n": 10},
                ], color="#D62E68", ring_colors=["#F0BA2A", "#2EA852", "#2D6ED6"], cap_bottom=False, cap_top=True, smooth=True)
                mb.add_loft([
                    ([(bx - 0.054,  0.066, -0.860), (bx + 0.054,  0.066, -0.860),
                      (bx + 0.058, -0.055, -0.860), (bx + 0.042, -0.175, -0.854),
                      (bx - 0.042, -0.175, -0.854), (bx - 0.058, -0.055, -0.860)], None),
                    ([(bx - 0.050,  0.058, -0.768), (bx + 0.050,  0.058, -0.768),
                      (bx + 0.052, -0.046, -0.782), (bx + 0.034, -0.164, -0.812),
                      (bx - 0.034, -0.164, -0.812), (bx - 0.052, -0.046, -0.782)], None),
                ], color="#E02848", cap_bottom=True, cap_top=True, smooth=True)
                mb.add_wedge((bx + sx * 0.068, 0.025, -0.64), (0.022, 0.095, 0.078), taper_top=(0.5, 0.35), color="#F5CE38", rot_euler=(math.radians(18), sx * math.radians(14), 0), smooth=False)
            else:
                # Iconic rugged steel-plated spiked Fighting Boots!
                mb.add_loft([
                    {"c": (bx, 0.008, -0.78), "rx": 0.058, "ry": 0.064, "n": 10},
                    {"c": (bx, 0.008, -0.70), "rx": 0.062, "ry": 0.065, "n": 10},
                    {"c": (bx, 0.006, -0.60), "rx": 0.070, "ry": 0.072, "n": 10},
                ], color="#525864", ring_colors=["#7C2420", "#68707E"], cap_bottom=False, cap_top=True, smooth=True)
                mb.add_loft([
                    ([(bx - 0.056,  0.068, -0.860), (bx + 0.056,  0.068, -0.860),
                      (bx + 0.060, -0.055, -0.860), (bx + 0.044, -0.180, -0.854),
                      (bx - 0.044, -0.180, -0.854), (bx - 0.060, -0.055, -0.860)], None),
                    ([(bx - 0.052,  0.058, -0.766), (bx + 0.052,  0.058, -0.766),
                      (bx + 0.054, -0.046, -0.780), (bx + 0.036, -0.168, -0.810),
                      (bx - 0.036, -0.168, -0.810), (bx - 0.054, -0.046, -0.780)], None),
                ], color="#424752", cap_bottom=True, cap_top=True, smooth=True)
                # Steel spikes on ankle guard & toe!
                mb.add_wedge((bx + sx * 0.068, 0.015, -0.65), (0.045, 0.026, 0.026), taper_top=(0.15, 0.15), color="#B8C2CE", rot_euler=(0, sx * math.radians(-85), 0), smooth=False)
                mb.add_wedge((bx, -0.172, -0.830), (0.040, 0.044, 0.032), taper_top=(0.25, 0.25), color="#B8C2CE", rot_euler=(math.radians(-70), 0, 0), smooth=False)
    add_equip("boots_fancy",     "Pelvis",    False, "matte", lambda mb: build_stronghold_boots(mb, fancy=True))
    add_equip("boots_fighting",  "Pelvis",    False, "metal", lambda mb: build_stronghold_boots(mb, fancy=False))

    add_equip("cape_classic",    "Cape_Back", True, "matte", lambda mb: add_cape_geom(mb, (0, 0, 0), 1.0, "#F2F2F2"))

    def build_cape_skill(mb):
        """Grand broad-shouldered ceremonial Skillcape w/ 100% flush S-curve conforming side trim stripes (ZERO air slit during billow!)."""
        add_cape_geom(mb, (0, 0, 0), 1.0, "#F2F2F2", trim_color="#C2C2C2")
        c_trim = "#C8C8C8"
        # Exact S-curve stations matching add_cape_geom so trim stripes hug the cape with 0.0mm air gap!
        cape_sections = [
            ( 0.00, 0.19, 0.048, 0.017),
            (-0.24, 0.21, 0.072, 0.016),
            (-0.54, 0.24, 0.105, 0.015),
            (-0.82, 0.26, 0.132, 0.014),
            (-1.02, 0.25, 0.145, 0.011),
        ]
        for sx in (-1.0, 1.0):
            # Raised ceremonial shoulder mantle pads
            mb.add_wedge((sx * 0.23, -0.020, 0.045), (0.145, 0.155, 0.062), taper_top=(0.82, 0.80), color=c_trim, rot_euler=(0, sx * math.radians(16), 0), smooth=False)
            # Flush S-curve conforming side trim ribbon wrapping the exact add_cape_geom wing edge (0.0mm gap & zero hem split!)
            trim_rings = []
            for dz, hw, by, th in cape_sections:
                x_in = sx * (hw * 0.72)
                x_out = sx * (hw + 0.005)
                # Exact add_cape_geom front & back surface Y interpolated at x = 0.72*hw, and outer edge at y = by - 0.016
                y_front_in = by - (0.51 * th + 0.49 * 0.016) - 0.003
                y_back_in = by + (0.56 * th - 0.44 * 0.016) + 0.006
                y_edge_f = by - 0.016 - 0.004
                y_edge_b = by - 0.016 + 0.011
                pts = [(x_in, y_front_in, dz), (x_out, y_edge_f, dz), (x_out, y_edge_b, dz), (x_in, y_back_in, dz)]
                if sx < 0:
                    pts = list(reversed(pts))
                trim_rings.append((pts, None))
            mb.add_loft(trim_rings, color=c_trim, cap_bottom=True, cap_top=True, smooth=True)
        # Central sculpted crest medallion seated 100% flush onto the S-curve back surface (by=0.083 + th=0.016 -> y=0.099)
        mb.add_lobe((0.0, 0.098, -0.34), (0.075, 0.018, 0.095), color="#FFFFFF", subdiv=2, smooth=True, ao_strength=0.35)
    add_equip("cape_skill",      "Cape_Back", True, "matte", build_cape_skill)

    def build_cape_fire(mb):
        """Iconic Glowing Molten Lava Fire Cape clearing Wear_Platebody, Wear_LegsSkirt & Wear_RobeBottom cleanly!"""
        sections = [
            ( 0.00, 0.20, 0.048, 0.018),
            (-0.14, 0.21, 0.064, 0.017),
            (-0.29, 0.22, 0.082, 0.016),
            (-0.44, 0.23, 0.098, 0.015),
            (-0.60, 0.24, 0.114, 0.015),
            (-0.75, 0.25, 0.128, 0.014),
            (-0.90, 0.26, 0.140, 0.013),
            (-1.04, 0.24, 0.148, 0.011),
        ]
        rings = []
        for dz, hw, by, th in sections:
            pts = [
                (-hw,        by - 0.014, dz),
                (-hw * 0.65, by - th,    dz),
                (-hw * 0.28, by - th * 0.6, dz),
                ( 0.0,       by - th * 0.3, dz),
                ( hw * 0.28, by - th * 0.6, dz),
                ( hw * 0.65, by - th,    dz),
                ( hw,        by - 0.014, dz),
                ( hw * 0.65, by + th,    dz),
                ( hw * 0.25, by + th * 1.35, dz),
                (-hw * 0.25, by + th * 1.35, dz),
                (-hw * 0.65, by + th,    dz),
            ]
            rings.append((pts, None))

        def lava_color_fn(fc, ri, i, n):
            # Organic flowing molten lava veins + hot yellow-gold cores + dark basalt islands!
            w = math.sin(fc.z * 9.5 + fc.x * 13.0) + 0.65 * math.cos(fc.z * 16.0 - fc.x * 11.0)
            if fc.z < -0.92 or abs(fc.x) > 0.21:
                return "#3C0A04" if w < 0.2 else "#9E1A04"
            if w > 0.72:
                return "#FFBA16"   # incandescent molten gold river
            if w > 0.12:
                return "#EC4C06"   # vivid blazing lava orange
            if w > -0.52:
                return "#A41806"   # deep glowing volcanic crimson
            return "#320A06"       # cooled obsidian magma crust

        mb.add_loft(
            rings, color="#EC4C06", color_fn=lava_color_fn,
            cap_bottom=True, cap_top=True, smooth=True, ao_strength=0.18,
        )
        # Charred volcanic obsidian-red collar mantle
        mb.add_wedge((0.0, 0.024, 0.022), (0.38, 0.074, 0.038), taper_top=(0.88, 0.8), color="#3A0B06", smooth=True)
    add_equip("cape_fire",       "Cape_Back", False, "molten", build_cape_fire, emissive_hex="#B82404")

    def build_amulet(mb):
        """AAA Golden chain & ornate bezel-set teardrop gemstone sitting proudly IN FRONT OF Wear_Platebody, Wear_RobeTop & Body_Torso!"""
        c_gold, c_gold_d, c_gem = "#F2C438", "#BA8C1C", "#FFFFFF"
        for sx in (-1.0, 1.0):
            mb.add_limb([
                ((sx * 0.080, -0.056, 0.236), 0.009, 0.009, None),
                ((sx * 0.064, -0.150, 0.186), 0.009, 0.009, None),
                ((0.0,        -0.194, 0.122), 0.009, 0.009, None),
            ], color=c_gold, n_sides=8, smooth=True)
        # Ornate sculpted golden bezel housing cradling faceted teardrop gem!
        mb.add_lobe((0.0, -0.194, 0.098), (0.044, 0.018, 0.054), color=c_gold_d, subdiv=2, smooth=False)
        mb.add_lobe((0.0, -0.204, 0.098), (0.032, 0.018, 0.040), color=c_gem, subdiv=1, smooth=False, ao_strength=0.20)
    add_equip("amulet", "Chest", True, "metal", build_amulet)

    # Shields
    add_equip("shield_kite",        "Shield_L", True,  "metal", lambda mb: add_shield_geom(mb, "kite",        (0, 0, 0), 1.0, "#F2F2F2"))
    add_equip("shield_sq",          "Shield_L", True,  "metal", lambda mb: add_shield_geom(mb, "sq",          (0, 0, 0), 1.0, "#F2F2F2"))
    add_equip("shield_wood",        "Shield_L", False, "matte", lambda mb: add_shield_geom(mb, "wood",        (0, 0, 0), 1.0))
    add_equip("shield_anti_dragon", "Shield_L", False, "metal", lambda mb: add_shield_geom(mb, "anti_dragon", (0, 0, 0), 1.0))

    def build_shield_defender(mb):
        """Iconic Warriors' Guild Off-Hand Parrying Defender Dagger (Bronze -> Dragon tintable, centered in Hand_L pointing boldly forward-upward!)."""
        c_m, c_lo = "#F2F2F2", "#B2B2B2"
        # Build exact orthonormal basis in Shield_L local space:
        # Shield_L local -Y points forward+upward in idle, so z_ax=(0.24, -0.94, -0.24) points boldly FORWARD-UPWARD-SLIGHT-OUTWARD!
        z_ax = Vector((0.24, -0.94, -0.24)).normalized()
        up_ref = Vector((0.0, 0.0, 1.0))
        x_ax = z_ax.cross(up_ref).normalized()
        y_ax = z_ax.cross(x_ax).normalized()
        off = Vector((-0.055, -0.020, -0.080))
        def dp(lx, ly, lz):
            p = off + x_ax * lx + y_ax * ly + z_ax * lz
            return (p.x, p.y, p.z)
        # Wrapped leather grip, flanged pommel & iconic curved twin-prong parrying hand-guard
        mb.add_limb([(dp(0, 0, -0.11), 0.017, 0.019, None), (dp(0, 0, 0.08), 0.019, 0.021, None)], color="#3A3634", n_sides=8, smooth=True)
        mb.add_lobe(dp(0, 0, -0.125), (0.026, 0.026, 0.026), color=c_lo, subdiv=2, smooth=True)
        mb.add_limb([
            (dp(0, -0.15, 0.16), 0.014, 0.018, None),
            (dp(0, -0.09, 0.09), 0.022, 0.024, None),
            (dp(0,  0.00, 0.09), 0.026, 0.028, None),
            (dp(0,  0.09, 0.09), 0.022, 0.024, None),
            (dp(0,  0.15, 0.16), 0.014, 0.018, None),
        ], color=c_lo, n_sides=8, smooth=False)
        # Broad bevelled diamond defender parrying blade
        mb.add_limb([
            (dp(0, 0, 0.10), 0.020, 0.052, None),
            (dp(0, 0, 0.28), 0.016, 0.046, None),
            (dp(0, 0, 0.45), 0.009, 0.024, None),
            (dp(0, 0, 0.55), 0.003, 0.004, None),
        ], color=c_m, n_sides=4, smooth=False)
    add_equip("shield_defender",    "Shield_L", True,  "metal", build_shield_defender)

    def build_shield_dfs(mb):
        """AAA Legendary Dragonfire Shield (DFS): riveted dark-obsidian kite frame w/ sculpted 3D roaring dragon visage, fanged jaw, glowing molten throat, blazing eyes & sweeping ivory horns!"""
        c_obs, c_rim, c_vis, c_vis_d, c_horn, c_fire, c_maw = "#282A32", "#626A7A", "#862024", "#541216", "#E8DCB8", "#FF9A18", "#FF4C08"
        ang = math.radians(-26.0)
        ca, sa = math.cos(ang), math.sin(ang)
        tx = lambda lx, ly, lz: (lx * ca - ly * sa, lx * sa + ly * ca, lz)
        outline = [
            (-0.255,  0.295), ( 0.000,  0.350), ( 0.255,  0.295),
            ( 0.255, -0.040), ( 0.165, -0.245), ( 0.000, -0.355),
            (-0.165, -0.245), (-0.255, -0.040),
        ]
        r0 = [tx(-0.026, py, pz) for py, pz in outline]
        r1 = [tx( 0.034, py, pz) for py, pz in outline]
        r2 = [tx( 0.052, py * 0.85, pz * 0.86) for py, pz in outline]
        r3 = [tx( 0.072, py * 0.56, pz * 0.68) for py, pz in outline]
        mb.add_loft([(r0, None), (r1, None), (r2, None), (r3, None)], color=c_obs, ring_colors=[c_rim, "#3E4452", c_obs], cap_bottom=True, cap_top=True, smooth=False)
        # Sculpted 3D roaring dragon visage (cranium, fierce brow ridges, bridged snout, open fanged lower jaw w/ molten glow!)
        mb.add_lobe(tx(0.092, 0.0, 0.035), (0.068, 0.122, 0.132), color=c_vis, subdiv=2, smooth=True, rot_euler=(0, 0, ang))
        mb.add_wedge(tx(0.152, 0.0, 0.005), (0.082, 0.096, 0.066), taper_top=(0.74, 0.72), color=c_vis, rot_euler=(0, 0, ang), smooth=False)
        # Open lower roaring jaw & glowing molten dragonfire mouth!
        mb.add_wedge(tx(0.138, 0.0, -0.078), (0.068, 0.084, 0.044), taper_top=(0.82, 0.78), color=c_vis_d, rot_euler=(0, math.radians(14), ang), smooth=False)
        mb.add_lobe(tx(0.132, 0.0, -0.040), (0.044, 0.058, 0.032), color=c_maw, subdiv=1, smooth=True, ao_strength=0.04)
        for sy in (-1.0, 1.0):
            # Sculpted fierce brow ridge + blazing molten orange-gold dragon eyes!
            mb.add_wedge(tx(0.128, sy * 0.058, 0.098), (0.036, 0.056, 0.022), taper_top=(0.8, 0.7), color=c_vis_d, rot_euler=(0, 0, ang), smooth=False)
            mb.add_lobe(tx(0.138, sy * 0.054, 0.068), (0.024, 0.028, 0.024), color=c_fire, subdiv=1, smooth=True, ao_strength=0.04)
            # Upper ivory fangs
            mb.add_wedge(tx(0.172, sy * 0.034, -0.038), (0.016, 0.016, 0.034), taper_top=(0.15, 0.15), color=c_horn, rot_euler=(math.radians(180), 0, ang), smooth=False)
            # Sweeping ridged ivory dragon horns arching dramatically above the shield rim!
            mb.add_limb([
                (tx(0.095, sy * 0.075, 0.115), 0.028, 0.028, None),
                (tx(0.118, sy * 0.155, 0.195), 0.020, 0.020, None),
                (tx(0.106, sy * 0.215, 0.280), 0.012, 0.012, None),
                (tx(0.084, sy * 0.232, 0.340), 0.005, 0.005, None),
            ], color=c_horn, n_sides=10, smooth=True)
            # Corner rim rivets
            mb.add_lobe(tx(0.046, sy * 0.20, 0.24), (0.014, 0.016, 0.016), color=c_rim, subdiv=1, smooth=False)
    add_equip("shield_dfs",         "Shield_L", False, "metal", build_shield_dfs)

    def build_shield_obsidian(mb):
        """Iconic Toktz-ket-xil (Obsidian Shield): jagged volcanic black-glass shield w/ protruding obsidian shards & glowing molten crimson core ridges!"""
        c_obs, c_obs_hi, c_lava, c_core = "#1E1926", "#382E46", "#C82008", "#FF7814"
        ang = math.radians(-26.0)
        ca, sa = math.cos(ang), math.sin(ang)
        tx = lambda lx, ly, lz: (lx * ca - ly * sa, lx * sa + ly * ca, lz)
        # Jagged volcanic octagonal obsidian shield profile
        outline = [
            (-0.18,  0.33), ( 0.00,  0.37), ( 0.18,  0.33),
            ( 0.29,  0.14), ( 0.26, -0.14), ( 0.14, -0.32),
            ( 0.00, -0.38), (-0.14, -0.32), (-0.26, -0.14), (-0.29,  0.14),
        ]
        r0 = [tx(-0.024, py, pz) for py, pz in outline]
        r1 = [tx( 0.030, py, pz) for py, pz in outline]
        r2 = [tx( 0.066, py * 0.54, pz * 0.62) for py, pz in outline]
        mb.add_loft([(r0, None), (r1, None), (r2, None)], color=c_obs, ring_colors=[c_obs_hi, c_obs], cap_bottom=True, cap_top=True, smooth=False)
        # 6 jagged razor obsidian shards jutting outward around the volcanic rim!
        for py, pz, dy, dz in (
            ( 0.00,  0.34,  0.00,  0.13),
            ( 0.26,  0.16,  0.11,  0.08),
            (-0.26,  0.16, -0.11,  0.08),
            ( 0.24, -0.16,  0.11, -0.07),
            (-0.24, -0.16, -0.11, -0.07),
            ( 0.00, -0.35,  0.00, -0.13),
        ):
            mb.add_limb([
                (tx(0.015, py, pz), 0.022, 0.034, None),
                (tx(0.032, py + dy, pz + dz), 0.006, 0.008, None),
            ], color=c_obs_hi, n_sides=6, smooth=False)
        # Bold glowing molten crimson lava fissures & fiery volcanic core crystal!
        mb.add_wedge(tx(0.074, 0.0, 0.0), (0.022, 0.058, 0.44), taper_top=(0.45, 0.5), color=c_lava, rot_euler=(0, 0, ang), smooth=False)
        mb.add_wedge(tx(0.074, 0.0, 0.02), (0.022, 0.34, 0.056), taper_top=(0.5, 0.45), color=c_lava, rot_euler=(0, 0, ang), smooth=False)
        mb.add_lobe(tx(0.086, 0.0, 0.01), (0.034, 0.084, 0.098), color=c_core, subdiv=2, smooth=False, ao_strength=0.05, rot_euler=(0, 0, ang))
    add_equip("shield_obsidian",    "Shield_L", False, "metal", build_shield_obsidian)

    def build_dragon_claws_l(mb):
        """Matching left-hand Dragon Claws gauntlet blades centered squarely over Hand_L (Shield_L) so Dragon Claws render TWIN gauntlets on BOTH hands!"""
        c_drg = hex_to_srgb("#C61820")
        c_drg_hi = hex_to_srgb("#E82830")
        c_drg_d = hex_to_srgb("#6C0C12")
        c_gold = hex_to_srgb("#ECB828")
        c_dark = hex_to_srgb("#281A1C")
        # Verified Shield_L orthonormal basis pointing boldly FORWARD & SLIGHTLY UPWARD out of Hand_L fist!
        z_ax = Vector((0.18, -0.96, -0.22)).normalized()
        up_ref = Vector((0.0, 0.0, 1.0))
        x_ax = z_ax.cross(up_ref).normalized()
        y_ax = z_ax.cross(x_ax).normalized()
        off = Vector((-0.055, -0.020, -0.080))
        def lp(lx, ly, lz):
            p = off + x_ax * lx + y_ax * ly + z_ax * lz
            return (p.x, p.y, p.z)
        # Armored crimson & obsidian wrist cuff + knuckle housing wrapping Hand_L
        mb.add_limb([
            (lp(0, 0, -0.12), 0.056, 0.058, None),
            (lp(0, 0,  0.04), 0.068, 0.070, None),
            (lp(0, 0,  0.11), 0.072, 0.054, None),
        ], color=c_drg_d, ring_colors=[c_dark, c_drg], n_sides=10, smooth=False)
        mb.add_limb([
            (lp(-0.072, 0, 0.11), 0.022, 0.024, None),
            (lp( 0.072, 0, 0.11), 0.022, 0.024, None),
        ], color=c_gold, n_sides=6, smooth=False)
        # THREE mirrored gleaming curved crimson raptor talons projecting boldly forward!
        for cx, length_m, spread_y in ((-0.052, 0.94, 0.01), (0.000, 1.06, -0.01), (0.052, 0.94, 0.01)):
            mb.add_limb([
                (lp(cx,        spread_y, 0.11),                0.015, 0.026, None),
                (lp(cx * 1.08, -0.035,   0.11 + 0.15 * length_m), 0.012, 0.024, None),
                (lp(cx * 1.14, -0.095,   0.11 + 0.29 * length_m), 0.008, 0.018, None),
                (lp(cx * 1.16, -0.165,   0.11 + 0.37 * length_m), 0.003, 0.005, None),
            ], color=c_drg_hi, ring_colors=[c_drg_d, c_drg, c_drg_hi], n_sides=6, smooth=False)
    add_equip("wpn_dragon_claws_l", "Shield_L", False, "metal", build_dragon_claws_l)

    # Weapons & Tools
    metal_wpns = [
        "wpn_dagger", "wpn_sword", "wpn_longsword", "wpn_scimitar",
        "wpn_battleaxe", "wpn_2h", "wpn_mace", "wpn_warhammer",
        "wpn_axe", "wpn_pickaxe", "wpn_spear",
    ]
    for wname in metal_wpns:
        add_equip(wname, "Weapon_R", True, "metal", lambda mb, wn=wname: add_weapon_geom(mb, wn, (0, 0, 0), 1.0, "#F2F2F2"))

    add_equip("wpn_knife",         "Weapon_R", False, "metal", lambda mb: add_weapon_geom(mb, "wpn_knife",         (0, 0, 0), 1.0, "#F2F2F2", fixed_hilt=True))
    add_equip("wpn_hammer",        "Weapon_R", False, "metal", lambda mb: add_weapon_geom(mb, "wpn_hammer",        (0, 0, 0), 1.0, "#F2F2F2", fixed_hilt=True))
    add_equip("wpn_club_giant",    "Weapon_R", False, "matte", lambda mb: add_weapon_geom(mb, "wpn_club_giant",    (0, 0, 0), 1.0, "#F2F2F2", fixed_hilt=True))
    add_equip("wpn_skull_sceptre", "Weapon_R", False, "metal", lambda mb: add_weapon_geom(mb, "wpn_skull_sceptre", (0, 0, 0), 1.0, "#F2F2F2", fixed_hilt=True))
    add_equip("wpn_abyssal_whip",  "Weapon_R", False, "matte", lambda mb: add_weapon_geom(mb, "wpn_abyssal_whip",  (0, 0, 0), 1.0, "#F2F2F2", fixed_hilt=True))
    add_equip("wpn_granite_maul",  "Weapon_R", False, "matte", lambda mb: add_weapon_geom(mb, "wpn_granite_maul",  (0, 0, 0), 1.0, "#F2F2F2", fixed_hilt=True))
    add_equip("wpn_dds",           "Weapon_R", False, "metal", lambda mb: add_weapon_geom(mb, "wpn_dds",           (0, 0, 0), 1.0, "#F2F2F2", fixed_hilt=True))
    add_equip("wpn_dharok_axe",    "Weapon_R", False, "metal", lambda mb: add_weapon_geom(mb, "wpn_dharok_axe",    (0, 0, 0), 1.0, "#F2F2F2", fixed_hilt=True))
    add_equip("wpn_godsword",      "Weapon_R", True,  "metal", lambda mb: add_weapon_geom(mb, "wpn_godsword",      (0, 0, 0), 1.0, "#F2F2F2", fixed_hilt=True))
    add_equip("wpn_dragon_claws",  "Weapon_R", False, "metal", lambda mb: add_weapon_geom(mb, "wpn_dragon_claws",  (0, 0, 0), 1.0, "#F2F2F2", fixed_hilt=True))
    # Bows attach to Shield_L (left bow hand!) matching authentic OSRS archery & attack_bow!
    add_equip("wpn_shortbow", "Shield_L", False, "matte", lambda mb: add_weapon_geom(mb, "wpn_shortbow", (0, 0, 0), 1.0, "#F2F2F2", fixed_hilt=True))
    add_equip("wpn_longbow",  "Shield_L", False, "matte", lambda mb: add_weapon_geom(mb, "wpn_longbow",  (0, 0, 0), 1.0, "#F2F2F2", fixed_hilt=True))
    add_equip("wpn_dark_bow", "Shield_L", False, "metal", lambda mb: add_weapon_geom(mb, "wpn_dark_bow", (0, 0, 0), 1.0, "#F2F2F2", fixed_hilt=True))
    add_equip("wpn_staff",    "Weapon_R", True,  "matte", lambda mb: add_weapon_geom(mb, "wpn_staff",    (0, 0, 0), 1.0, "#F2F2F2", fixed_hilt=True))
    add_equip("wpn_net",      "Weapon_R", False, "matte", lambda mb: add_weapon_geom(mb, "wpn_net",      (0, 0, 0), 1.0, "#F2F2F2", fixed_hilt=True))
    add_equip("wpn_rod",      "Weapon_R", False, "matte", lambda mb: add_weapon_geom(mb, "wpn_rod",      (0, 0, 0), 1.0, "#F2F2F2", fixed_hilt=True))

    out = CHAR_OUT_DIR / "equipment_pack.glb"
    export_glb(out, has_rig=False, has_anims=False)
    return out, equip_meta


# ==============================================================================
# PART 3: HDOS SMOOTH NON-HUMANOID MONSTERS (COW W/ COWBELL, CHICKEN, SHEEP,
#         GIANT RAT, GIANT SPIDER, SCORPION) — 4 CLIPS EACH
# ==============================================================================
def _quad_leg_rot(fwd_deg=0.0):
    return (-fwd_deg, 0.0, 0.0)


def _neck_rot(pitch_down=0.0, yaw_L=0.0):
    return (-pitch_down, 0.0, yaw_L)


def build_cow_glb():
    """Smooth HDOS Spotted Holstein Cow (1.18m H x 1.55m L) w/ gleaming brass COWBELL & leather collar!"""
    clear_scene()
    bones = [
        ("Root",    (0.0,  0.00, 0.00), (0.0,  0.00, 0.15), None,     None),
        ("Body",    (0.0,  0.05, 0.78), (0.0, -0.45, 0.80), "Root",   None),
        ("Neck",    (0.0, -0.45, 0.82), (0.0, -0.68, 0.90), "Body",   None),
        ("Head",    (0.0, -0.68, 0.90), (0.0, -0.96, 0.86), "Neck",   None),
        ("Tail_1",  (0.0,  0.56, 0.88), (0.0,  0.66, 0.62), "Body",   None),
        ("Tail_2",  (0.0,  0.66, 0.62), (0.0,  0.68, 0.34), "Tail_1", None),
        ("Leg_FL",  ( 0.19, -0.36, 0.66), ( 0.19, -0.36, 0.34), "Body",   None),
        ("Shin_FL", ( 0.19, -0.36, 0.34), ( 0.19, -0.36, 0.00), "Leg_FL", None),
        ("Leg_FR",  (-0.19, -0.36, 0.66), (-0.19, -0.36, 0.34), "Body",   None),
        ("Shin_FR", (-0.19, -0.36, 0.34), (-0.19, -0.36, 0.00), "Leg_FR", None),
        ("Leg_BL",  ( 0.19,  0.40, 0.68), ( 0.19,  0.44, 0.34), "Body",   None),
        ("Shin_BL", ( 0.19,  0.44, 0.34), ( 0.19,  0.42, 0.00), "Leg_BL", None),
        ("Leg_BR",  (-0.19,  0.40, 0.68), (-0.19,  0.44, 0.34), "Body",   None),
        ("Shin_BR", (-0.19,  0.44, 0.34), (-0.19,  0.42, 0.00), "Leg_BR", None),
    ]
    arm_obj = create_armature("CowRig", bones)
    mb = OSRSMeshBuilder("Cow")

    c_white = "#EFEBE0"
    c_spot = "#282422"
    c_pink = "#E5A0A4"
    c_horn = "#DBD0AC"
    c_hoof = "#2E2A28"
    c_collar = "#5E3A1E"
    bw = {"Body": 1.0}

    # Smooth 12-sided contoured Holstein cow barrel torso
    torso_pts = [
        ((0.0,  0.56, 0.80), 0.24, 0.24, bw),
        ((0.0,  0.34, 0.81), 0.31, 0.31, bw),
        ((0.0,  0.02, 0.78), 0.32, 0.32, bw),
        ((0.0, -0.30, 0.82), 0.30, 0.33, bw),
        ((0.0, -0.50, 0.85), 0.22, 0.25, {"Body": 0.7, "Neck": 0.3}),
    ]
    faces_body, _ = mb.add_limb(torso_pts, color=c_white, n_sides=12, smooth=True)
    spot_rgb = hex_to_srgb(c_spot)
    for f in faces_body:
        fc = f.calc_center_median()
        if (fc.x > 0.04 and -0.10 < fc.y < 0.36 and fc.z > 0.60) or \
           (fc.x < -0.06 and -0.44 < fc.y < -0.06 and fc.z > 0.66) or \
           (fc.y > 0.35 and fc.z > 0.76):
            mb.face_colors[f] = spot_rgb

    # Neck + leather cowbell collar
    mb.add_limb([
        ((0.0, -0.46, 0.84), 0.16, 0.20, {"Body": 0.35, "Neck": 0.65}),
        ((0.0, -0.68, 0.90), 0.14, 0.17, {"Neck": 0.5, "Head": 0.5}),
    ], color=c_white, n_sides=10, smooth=True)
    mb.add_limb([
        ((0.0, -0.56, 0.86), 0.165, 0.195, {"Neck": 1.0}),
        ((0.0, -0.61, 0.88), 0.160, 0.190, {"Neck": 1.0}),
    ], color=c_collar, n_sides=10, smooth=True)

    # Smooth sculpted cow head + pink muzzle
    hw = {"Head": 1.0}
    faces_head, _ = mb.add_limb([
        ((0.0, -0.66, 0.93), 0.145, 0.165, hw),
        ((0.0, -0.84, 0.88), 0.130, 0.140, hw),
        ((0.0, -1.00, 0.81), 0.115, 0.100, hw),
    ], color=c_white, n_sides=10, ring_colors=[c_white, c_pink], smooth=True)
    for f in faces_head:
        fc = f.calc_center_median()
        if fc.x > 0.04 and fc.y > -0.86:
            mb.face_colors[f] = spot_rgb

    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.125, -0.80, 0.96), (0.022, 0.024, 0.024), "#141414", hw, subdiv=2, smooth=True, ao_strength=0.1)
        mb.add_wedge(
            (sx * 0.185, -0.71, 0.99), (0.115, 0.045, 0.055),
            taper_top=(0.55, 0.7), color=(c_spot if sx > 0 else c_white), weights=hw,
            rot_euler=(0, sx * math.radians(-22), sx * math.radians(15)), smooth=True,
        )
        mb.add_limb([
            ((sx * 0.105, -0.68, 1.05), 0.030, 0.030, hw),
            ((sx * 0.185, -0.70, 1.12), 0.022, 0.022, hw),
            ((sx * 0.215, -0.73, 1.22), 0.008, 0.008, hw),
        ], color=c_horn, n_sides=8, smooth=True)

    # Pink udder with 4 teats
    mb.add_lobe((0.0, 0.22, 0.50), (0.13, 0.14, 0.095), c_pink, bw, subdiv=2, smooth=True)
    for tx in (-0.055, 0.055):
        for ty in (0.17, 0.27):
            mb.add_wedge((tx, ty, 0.40), (0.022, 0.022, 0.055), taper_top=(0.7, 0.7), color=shade_srgb(hex_to_srgb(c_pink), 0.90), weights=bw, smooth=True)

    # Swishing tufted tail
    mb.add_limb([
        ((0.0, 0.55, 0.88), 0.032, 0.032, {"Body": 0.4, "Tail_1": 0.6}),
        ((0.0, 0.65, 0.62), 0.022, 0.022, {"Tail_1": 0.5, "Tail_2": 0.5}),
        ((0.0, 0.68, 0.36), 0.018, 0.018, {"Tail_2": 1.0}),
    ], color=c_white, n_sides=8, smooth=True)
    mb.add_lobe((0.0, 0.68, 0.30), (0.044, 0.044, 0.075), c_spot, {"Tail_2": 1.0}, subdiv=2, smooth=True)

    # 4 smooth jointed cow legs w/ white ankle socks & dark hooves
    for tag, lx, ly in (("FL", 0.19, -0.36), ("FR", -0.19, -0.36), ("BL", 0.19, 0.40), ("BR", -0.19, 0.40)):
        ub, lb = f"Leg_{tag}", f"Shin_{tag}"
        c_top = c_spot if tag in ("FR", "BL") else c_white
        mb.add_limb([
            ((lx, ly, 0.66), 0.088, 0.092, {"Body": 0.35, ub: 0.65}),
            ((lx, ly + (0.03 if ly > 0 else 0.0), 0.34), 0.058, 0.062, {ub: 0.5, lb: 0.5}),
            ((lx, ly, 0.10), 0.046, 0.050, {lb: 1.0}),
            ((lx, ly - 0.01, 0.00), 0.054, 0.062, {lb: 1.0}),
        ], color=c_white, n_sides=10, ring_colors=[c_top, c_white, c_hoof], smooth=True)
    mb.finalize(make_hdos_material("HDOS_Cow", pbr="matte"), arm_obj)

    # Gleaming brass COWBELL on Neck (matches ref-lumbridge-cows.png!)
    mb_bell = OSRSMeshBuilder("Cow_Bell")
    mb_bell.add_loft([
        {"c": (0.0, -0.60, 0.62), "rx": 0.058, "ry": 0.045, "n": 10, "w": {"Neck": 1.0}},
        {"c": (0.0, -0.60, 0.72), "rx": 0.034, "ry": 0.028, "n": 10, "w": {"Neck": 1.0}},
    ], color="#DFB030", cap_bottom=True, cap_top=True, smooth=True)
    mb_bell.finalize(make_hdos_material("HDOS_Cow_Bell_Metal", pbr="metal"), arm_obj)

    author_action(arm_obj, "idle", 72, [
        (0,  {"Body": (0, 0, 0),    "Neck": _neck_rot(10, 0),  "Head": _neck_rot(8, 0),   "Tail_1": (0, 18, 0),  "Tail_2": (0, 26, 0)}, {"Body": (0, 0,  0.012)}),
        (18, {"Body": (3, 3, 0),    "Neck": _neck_rot(52, 8),  "Head": _neck_rot(32, 10), "Tail_1": (0, -22, 0), "Tail_2": (0, -32, 0)}, {"Body": (0, 0, -0.018)}),
        (36, {"Body": (4, -3, 0),   "Neck": _neck_rot(56, -8), "Head": _neck_rot(26, -12),"Tail_1": (0, 24, 0),  "Tail_2": (0, 34, 0)}, {"Body": (0, 0, -0.014)}),
        (54, {"Body": (-2, 2, 0),   "Neck": _neck_rot(18, 12), "Head": _neck_rot(10, 14), "Tail_1": (0, -16, 0), "Tail_2": (0, -24, 0)}, {"Body": (0, 0,  0.018)}),
        (72, {"Body": (0, 0, 0),    "Neck": _neck_rot(10, 0),  "Head": _neck_rot(8, 0),   "Tail_1": (0, 18, 0),  "Tail_2": (0, 26, 0)}, {"Body": (0, 0,  0.012)}),
    ])
    author_action(arm_obj, "walk", 36, [
        (0,  {"Body": (2, 2, 0), "Neck": _neck_rot(8, 0), "Leg_FL": _quad_leg_rot(24), "Shin_FL": _quad_leg_rot(-12), "Leg_BR": _quad_leg_rot(22), "Shin_BR": _quad_leg_rot(-10), "Leg_FR": _quad_leg_rot(-22), "Shin_FR": _quad_leg_rot(-22), "Leg_BL": _quad_leg_rot(-20), "Shin_BL": _quad_leg_rot(-20), "Tail_1": (8, 12, 0)}, {"Body": (0, 0, -0.02)}),
        (9,  {"Body": (0, 0, 0), "Neck": _neck_rot(12, 0), "Leg_FL": _quad_leg_rot(4), "Shin_FL": _quad_leg_rot(-4), "Leg_BR": _quad_leg_rot(4), "Shin_BR": _quad_leg_rot(-4), "Leg_FR": _quad_leg_rot(6), "Shin_FR": _quad_leg_rot(-38), "Leg_BL": _quad_leg_rot(6), "Shin_BL": _quad_leg_rot(-38), "Tail_1": (6, 0, 0)}, {"Body": (0, 0, 0.025)}),
        (18, {"Body": (2, -2, 0), "Neck": _neck_rot(8, 0), "Leg_FR": _quad_leg_rot(24), "Shin_FR": _quad_leg_rot(-12), "Leg_BL": _quad_leg_rot(22), "Shin_BL": _quad_leg_rot(-10), "Leg_FL": _quad_leg_rot(-22), "Shin_FL": _quad_leg_rot(-22), "Leg_BR": _quad_leg_rot(-20), "Shin_BR": _quad_leg_rot(-20), "Tail_1": (8, -12, 0)}, {"Body": (0, 0, -0.02)}),
        (27, {"Body": (0, 0, 0), "Neck": _neck_rot(12, 0), "Leg_FR": _quad_leg_rot(4), "Shin_FR": _quad_leg_rot(-4), "Leg_BL": _quad_leg_rot(4), "Shin_BL": _quad_leg_rot(-4), "Leg_FL": _quad_leg_rot(6), "Shin_FL": _quad_leg_rot(-38), "Leg_BR": _quad_leg_rot(6), "Shin_BR": _quad_leg_rot(-38), "Tail_1": (6, 0, 0)}, {"Body": (0, 0, 0.025)}),
        (36, {"Body": (2, 2, 0), "Neck": _neck_rot(8, 0), "Leg_FL": _quad_leg_rot(24), "Shin_FL": _quad_leg_rot(-12), "Leg_BR": _quad_leg_rot(22), "Shin_BR": _quad_leg_rot(-10), "Leg_FR": _quad_leg_rot(-22), "Shin_FR": _quad_leg_rot(-22), "Leg_BL": _quad_leg_rot(-20), "Shin_BL": _quad_leg_rot(-20), "Tail_1": (8, 12, 0)}, {"Body": (0, 0, -0.02)}),
    ])
    author_action(arm_obj, "attack", 24, [
        (0,  {"Neck": _neck_rot(10, 0)}, {"Body": (0, 0, 0)}),
        (6,  {"Body": (-8, 0, 0), "Neck": _neck_rot(42, 0), "Head": _neck_rot(24, 0), "Leg_FL": _quad_leg_rot(-18), "Leg_FR": _quad_leg_rot(-18)}, {"Body": (0, 0.08, -0.04)}),
        (11, {"Body": (12, 0, 0), "Neck": _neck_rot(-22, 0), "Head": _neck_rot(-25, 0), "Leg_FL": _quad_leg_rot(26), "Leg_FR": _quad_leg_rot(26)}, {"Body": (0, -0.18, 0.04)}),
        (24, {"Neck": _neck_rot(10, 0)}, {"Body": (0, 0, 0)}),
    ])
    author_action(arm_obj, "death", 48, [
        (0,  {"Root": (0, 0, 0)}, {"Root": (0, 0, 0)}),
        (14, {"Body": (12, 16, 0), "Neck": _neck_rot(35, 10), "Leg_FL": _quad_leg_rot(40), "Shin_FL": _quad_leg_rot(-80), "Leg_FR": _quad_leg_rot(35), "Shin_FR": _quad_leg_rot(-75)}, {"Body": (0, 0, -0.22)}),
        (32, {"Root": (0, 86, 0), "Neck": _neck_rot(20, 0), "Leg_FL": _quad_leg_rot(24), "Leg_FR": _quad_leg_rot(-15), "Leg_BL": _quad_leg_rot(20), "Leg_BR": _quad_leg_rot(-12)}, {"Root": (0.28, 0, 0.28)}),
        (48, {"Root": (0, 86, 0), "Neck": _neck_rot(20, 0), "Leg_FL": _quad_leg_rot(24), "Leg_FR": _quad_leg_rot(-15), "Leg_BL": _quad_leg_rot(20), "Leg_BR": _quad_leg_rot(-12)}, {"Root": (0.28, 0, 0.28)}),
    ])

    out = NPC_OUT_DIR / "cow.glb"
    export_glb(out, has_rig=True, has_anims=True)
    return out


def build_chicken_glb():
    clear_scene()
    bones = [
        ("Root",   (0.0,  0.00, 0.00), (0.0,  0.00, 0.10), None,   None),
        ("Body",   (0.0,  0.02, 0.26), (0.0, -0.14, 0.30), "Root", None),
        ("Neck",   (0.0, -0.14, 0.34), (0.0, -0.18, 0.45), "Body", None),
        ("Head",   (0.0, -0.18, 0.45), (0.0, -0.24, 0.54), "Neck", None),
        ("Tail",   (0.0,  0.18, 0.34), (0.0,  0.30, 0.48), "Body", None),
        ("Wing_L", ( 0.14, 0.00, 0.30), ( 0.18, 0.06, 0.24), "Body", None),
        ("Wing_R", (-0.14, 0.00, 0.30), (-0.18, 0.06, 0.24), "Body", None),
        ("Leg_L",  ( 0.07, 0.00, 0.20), ( 0.07, 0.01, 0.02), "Body", None),
        ("Leg_R",  (-0.07, 0.00, 0.20), (-0.07, 0.01, 0.02), "Body", None),
    ]
    arm_obj = create_armature("ChickenRig", bones)
    mb = OSRSMeshBuilder("Chicken")

    c_white, c_shade, c_red, c_beak = "#F4F1E8", "#E0DACB", "#DC2424", "#EAA82B"
    bw, hw, tw = {"Body": 1.0}, {"Head": 1.0}, {"Tail": 1.0}

    mb.add_limb([
        ((0.0,  0.22, 0.31), 0.085, 0.095, bw),
        ((0.0,  0.08, 0.28), 0.155, 0.145, bw),
        ((0.0, -0.08, 0.28), 0.145, 0.155, bw),
        ((0.0, -0.18, 0.34), 0.092, 0.102, {"Body": 0.4, "Neck": 0.6}),
    ], color=c_white, n_sides=12, smooth=True)
    for ang, dz in ((-16, 0.0), (0, 0.03), (16, 0.0)):
        mb.add_wedge((math.sin(math.radians(ang)) * 0.06, 0.27, 0.41 + dz), (0.035, 0.13, 0.18), taper_top=(0.55, 0.45), color=c_shade, weights=tw, rot_euler=(math.radians(38), 0, math.radians(ang)), smooth=True)
    for sx, wn in ((1.0, "Wing_L"), (-1.0, "Wing_R")):
        mb.add_wedge((sx * 0.158, 0.02, 0.29), (0.042, 0.22, 0.13), taper_top=(0.6, 0.65), color=c_shade, weights={wn: 1.0}, rot_euler=(math.radians(-14), sx * math.radians(-12), 0), smooth=True)

    mb.add_loft([{"c": (0, -0.16, 0.34), "rx": 0.072, "ry": 0.074, "n": 10, "w": {"Neck": 1.0}}, {"c": (0, -0.18, 0.44), "rx": 0.056, "ry": 0.060, "n": 10, "w": {"Neck": 0.4, "Head": 0.6}}], color=c_white, smooth=True)
    mb.add_lobe((0.0, -0.20, 0.48), (0.068, 0.078, 0.072), c_white, hw, subdiv=2, smooth=True)
    mb.add_wedge((0.0, -0.30, 0.47), (0.042, 0.088, 0.040), taper_top=(0.2, 0.2), color=c_beak, weights=hw, rot_euler=(math.radians(-92), 0, 0), smooth=True)
    for py, pz, h in ((-0.22, 0.565, 0.055), (-0.19, 0.578, 0.068), (-0.155, 0.562, 0.052)):
        mb.add_wedge((0.0, py, pz), (0.020, 0.032, h), taper_top=(0.25, 0.25), color=c_red, weights=hw, smooth=True)
    mb.add_lobe((0.0, -0.26, 0.42), (0.024, 0.024, 0.036), c_red, hw, subdiv=2, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.058, -0.24, 0.50), (0.014, 0.014, 0.014), "#141414", hw, subdiv=1, ao_strength=0.1)

    for sx, ln in ((1.0, "Leg_L"), (-1.0, "Leg_R")):
        lw = {ln: 1.0}
        lx = sx * 0.072
        mb.add_limb([((lx, 0.01, 0.19), 0.016, 0.016, {"Body": 0.25, ln: 0.75}), ((lx, 0.01, 0.012), 0.013, 0.013, lw)], color=c_beak, n_sides=8, smooth=True)
        for ang in (-28, 0, 28):
            rad = math.radians(ang)
            mb.add_limb([((lx, 0.01, 0.012), 0.010, 0.010, lw), ((lx + math.sin(rad) * 0.075, 0.01 - math.cos(rad) * 0.085, 0.008), 0.006, 0.006, lw)], color=c_beak, n_sides=6, smooth=True)
    mb.finalize(make_hdos_material("HDOS_Chicken", pbr="matte"), arm_obj)

    author_action(arm_obj, "idle", 54, [
        (0,  {"Body": (0, 0, 0),  "Neck": (0, 0, 0),   "Head": (0, 0, 0),   "Wing_L": (0, -4, 0),  "Wing_R": (0, 4, 0)},  {"Body": (0, 0,  0.008)}),
        (14, {"Body": (28, 0, 0), "Neck": (50, 0, 0),  "Head": (34, 0, 0),  "Tail": (-22, 0, 0), "Wing_L": (0, -18, 0), "Wing_R": (0, 18, 0)}, {"Body": (0, 0, -0.028)}),
        (20, {"Body": (16, 0, 0), "Neck": (26, 0, 0),  "Head": (18, 0, 0),  "Wing_L": (0, -6, 0),  "Wing_R": (0, 6, 0)},  {"Body": (0, 0, -0.012)}),
        (26, {"Body": (30, 0, 0), "Neck": (54, 0, 0),  "Head": (38, 0, 0),  "Tail": (-26, 0, 0), "Wing_L": (0, -24, 0), "Wing_R": (0, 24, 0)}, {"Body": (0, 0, -0.028)}),
        (38, {"Body": (-6, 0, 0), "Neck": (-10, 0, 24),"Head": (0, 0, 22),  "Wing_L": (0, -12, 0), "Wing_R": (0, 12, 0)}, {"Body": (0, 0,  0.016)}),
        (54, {"Body": (0, 0, 0),  "Neck": (0, 0, 0),   "Head": (0, 0, 0),   "Wing_L": (0, -4, 0),  "Wing_R": (0, 4, 0)},  {"Body": (0, 0,  0.008)}),
    ])
    author_action(arm_obj, "walk", 18, [
        (0,  {"Body": (6, 8, 0),  "Neck": (14, 0, 0), "Leg_L": _quad_leg_rot(32), "Leg_R": _quad_leg_rot(-26), "Wing_L": (0, -10, 0), "Wing_R": (0, 10, 0)}, {"Body": (0, 0, -0.015)}),
        (5,  {"Body": (2, 0, 0),  "Neck": (-8, 0, 0), "Leg_L": _quad_leg_rot(4),  "Leg_R": _quad_leg_rot(8)},   {"Body": (0, 0, 0.02)}),
        (9,  {"Body": (6, -8, 0), "Neck": (14, 0, 0), "Leg_R": _quad_leg_rot(32), "Leg_L": _quad_leg_rot(-26), "Wing_L": (0, -10, 0), "Wing_R": (0, 10, 0)}, {"Body": (0, 0, -0.015)}),
        (14, {"Body": (2, 0, 0),  "Neck": (-8, 0, 0), "Leg_R": _quad_leg_rot(4),  "Leg_L": _quad_leg_rot(8)},   {"Body": (0, 0, 0.02)}),
        (18, {"Body": (6, 8, 0),  "Neck": (14, 0, 0), "Leg_L": _quad_leg_rot(32), "Leg_R": _quad_leg_rot(-26), "Wing_L": (0, -10, 0), "Wing_R": (0, 10, 0)}, {"Body": (0, 0, -0.015)}),
    ])
    author_action(arm_obj, "attack", 21, [
        (0,  {"Body": (0, 0, 0), "Wing_L": (0, 0, 0), "Wing_R": (0, 0, 0)}, {"Body": (0, 0, 0)}),
        (6,  {"Body": (-18, 0, 0), "Neck": (-22, 0, 0), "Wing_L": (0, -68, 0), "Wing_R": (0, 68, 0)}, {"Body": (0, 0.04, 0.09)}),
        (11, {"Body": (26, 0, 0), "Neck": (38, 0, 0), "Head": (24, 0, 0), "Wing_L": (0, -24, 0), "Wing_R": (0, 24, 0)}, {"Body": (0, -0.14, 0.03)}),
        (16, {"Body": (-8, 0, 0), "Wing_L": (0, -56, 0), "Wing_R": (0, 56, 0)}, {"Body": (0, -0.04, 0.05)}),
        (21, {"Body": (0, 0, 0), "Wing_L": (0, 0, 0), "Wing_R": (0, 0, 0)}, {"Body": (0, 0, 0)}),
    ])
    author_action(arm_obj, "death", 42, [
        (0,  {"Root": (0, 0, 0)}, {"Root": (0, 0, 0)}),
        (12, {"Root": (-30, 45, 0), "Wing_L": (0, -75, 0), "Wing_R": (0, 75, 0)}, {"Root": (0, 0.05, 0.22)}),
        (26, {"Root": (0, 172, 0), "Leg_L": _quad_leg_rot(30), "Leg_R": _quad_leg_rot(-25), "Wing_L": (0, -45, 0), "Wing_R": (0, 45, 0)}, {"Root": (0, 0.08, 0.42)}),
        (42, {"Root": (0, 172, 0), "Leg_L": _quad_leg_rot(30), "Leg_R": _quad_leg_rot(-25), "Wing_L": (0, -45, 0), "Wing_R": (0, 45, 0)}, {"Root": (0, 0.08, 0.42)}),
    ])

    out = NPC_OUT_DIR / "chicken.glb"
    export_glb(out, has_rig=True, has_anims=True)
    return out


def build_sheep_glb(woolly: bool):
    clear_scene()
    bones = [
        ("Root",   (0.0,  0.00, 0.00), (0.0,  0.00, 0.12), None,   None),
        ("Body",   (0.0,  0.04, 0.56), (0.0, -0.32, 0.58), "Root", None),
        ("Head",   (0.0, -0.36, 0.64), (0.0, -0.58, 0.62), "Body", None),
        ("Tail",   (0.0,  0.38, 0.60), (0.0,  0.48, 0.50), "Body", None),
        ("Leg_FL", ( 0.15, -0.22, 0.42), ( 0.15, -0.22, 0.00), "Body", None),
        ("Leg_FR", (-0.15, -0.22, 0.42), (-0.15, -0.22, 0.00), "Body", None),
        ("Leg_BL", ( 0.15,  0.26, 0.42), ( 0.15,  0.26, 0.00), "Body", None),
        ("Leg_BR", (-0.15,  0.26, 0.42), (-0.15,  0.26, 0.00), "Body", None),
    ]
    arm_obj = create_armature("SheepRig", bones)
    mb = OSRSMeshBuilder("SheepWoolly" if woolly else "SheepSheared")

    c_wool, c_wool2, c_bare, c_dark = "#F2EFE5", "#DCD7C9", "#DEBAA8", "#2B2A28"
    bw, hw = {"Body": 1.0}, {"Head": 1.0}

    if woolly:
        mb.add_lobe((0.0,  0.02, 0.58), (0.33, 0.43, 0.29), c_wool, bw, subdiv=2, jitter=0.06, seed=11, smooth=True)
        mb.add_lobe((0.0, -0.22, 0.62), (0.27, 0.23, 0.25), c_wool, bw, subdiv=2, jitter=0.05, seed=12, smooth=True)
        mb.add_lobe((0.0,  0.26, 0.60), (0.29, 0.23, 0.25), c_wool2, bw, subdiv=2, jitter=0.05, seed=13, smooth=True)
        mb.add_lobe((0.0, -0.44, 0.78), (0.10, 0.10, 0.08), c_wool, hw, subdiv=2, smooth=True)
        mb.add_lobe((0.0,  0.44, 0.56), (0.09, 0.11, 0.09), c_wool2, {"Tail": 1.0}, subdiv=2, smooth=True)
    else:
        mb.add_limb([
            ((0.0,  0.34, 0.56), 0.13, 0.15, bw),
            ((0.0,  0.14, 0.55), 0.16, 0.17, bw),
            ((0.0, -0.06, 0.55), 0.15, 0.16, bw),
            ((0.0, -0.24, 0.58), 0.16, 0.18, bw),
            ((0.0, -0.38, 0.62), 0.10, 0.12, {"Body": 0.5, "Head": 0.5}),
        ], color=c_bare, n_sides=12, checkered_color=shade_srgb(hex_to_srgb(c_bare), 0.93), smooth=True)
        mb.add_lobe((0.0, -0.44, 0.75), (0.06, 0.06, 0.045), c_wool, hw, subdiv=2, smooth=True)
        mb.add_limb([((0, 0.34, 0.58), 0.032, 0.032, {"Tail": 1.0}), ((0, 0.44, 0.46), 0.020, 0.020, {"Tail": 1.0})], color=c_bare, n_sides=8, smooth=True)

    mb.add_limb([
        ((0.0, -0.36, 0.68), 0.105, 0.115, hw),
        ((0.0, -0.52, 0.64), 0.092, 0.096, hw),
        ((0.0, -0.64, 0.58), 0.066, 0.062, hw),
    ], color=c_dark, n_sides=10, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_wedge((sx * 0.135, -0.44, 0.68), (0.095, 0.038, 0.052), taper_top=(0.6, 0.6), color=c_dark, weights=hw, rot_euler=(0, sx * math.radians(-30), 0), smooth=True)
        mb.add_lobe((sx * 0.088, -0.52, 0.68), (0.020, 0.022, 0.022), ("#F5F5F0" if not woolly else "#D8D4C4"), hw, subdiv=2, smooth=True, ao_strength=0.1)
        mb.add_lobe((sx * 0.098, -0.53, 0.68), (0.012, 0.012, 0.012), "#0C0C0C", hw, subdiv=1, ao_strength=0.1)

    for tag, lx, ly in (("FL", 0.15, -0.22), ("FR", -0.15, -0.22), ("BL", 0.15, 0.26), ("BR", -0.15, 0.26)):
        ln = f"Leg_{tag}"
        mb.add_limb([((lx, ly, 0.42), 0.052, 0.054, {"Body": 0.35, ln: 0.65}), ((lx, ly, 0.18), 0.042, 0.044, {ln: 1.0}), ((lx, ly, 0.00), 0.046, 0.050, {ln: 1.0})], color=c_dark, n_sides=10, smooth=True)
    mb.finalize(make_hdos_material("HDOS_Sheep", pbr="matte"), arm_obj)

    author_action(arm_obj, "idle", 72, [
        (0,  {"Body": (-2, 3, 0),  "Head": _neck_rot(10, 0),   "Tail": (0, 22, 0)},  {"Body": (0, 0,  0.012)}),
        (22, {"Body": (5, -4, 0),  "Head": _neck_rot(52, 10),  "Tail": (0, -24, 0)}, {"Body": (0, 0, -0.028)}),
        (44, {"Body": (4, 4, 0),   "Head": _neck_rot(44, -12), "Tail": (0, 28, 0)},  {"Body": (0, 0, -0.018)}),
        (72, {"Body": (-2, 3, 0),  "Head": _neck_rot(10, 0),   "Tail": (0, 22, 0)},  {"Body": (0, 0,  0.012)}),
    ])
    author_action(arm_obj, "walk", 30, [
        (0,  {"Body": (3, 4, 0), "Leg_FL": _quad_leg_rot(28), "Leg_BR": _quad_leg_rot(26), "Leg_FR": _quad_leg_rot(-24), "Leg_BL": _quad_leg_rot(-24)}, {"Body": (0, 0, -0.02)}),
        (8,  {"Body": (0, 0, 0), "Leg_FL": _quad_leg_rot(4),  "Leg_BR": _quad_leg_rot(4),  "Leg_FR": _quad_leg_rot(4),   "Leg_BL": _quad_leg_rot(4)},   {"Body": (0, 0, 0.035)}),
        (15, {"Body": (3, -4, 0), "Leg_FR": _quad_leg_rot(28), "Leg_BL": _quad_leg_rot(26), "Leg_FL": _quad_leg_rot(-24), "Leg_BR": _quad_leg_rot(-24)}, {"Body": (0, 0, -0.02)}),
        (23, {"Body": (0, 0, 0), "Leg_FR": _quad_leg_rot(4),  "Leg_BL": _quad_leg_rot(4),  "Leg_FL": _quad_leg_rot(4),   "Leg_BR": _quad_leg_rot(4)},   {"Body": (0, 0, 0.035)}),
        (30, {"Body": (3, 4, 0), "Leg_FL": _quad_leg_rot(28), "Leg_BR": _quad_leg_rot(26), "Leg_FR": _quad_leg_rot(-24), "Leg_BL": _quad_leg_rot(-24)}, {"Body": (0, 0, -0.02)}),
    ])
    author_action(arm_obj, "attack", 24, [
        (0,  {"Head": _neck_rot(6, 0)}, {"Body": (0, 0, 0)}),
        (7,  {"Body": (-8, 0, 0), "Head": _neck_rot(32, 0)}, {"Body": (0, 0.07, 0.02)}),
        (12, {"Body": (12, 0, 0), "Head": _neck_rot(-12, 0)}, {"Body": (0, -0.15, 0.05)}),
        (24, {"Head": _neck_rot(6, 0)}, {"Body": (0, 0, 0)}),
    ])
    author_action(arm_obj, "death", 45, [
        (0,  {"Root": (0, 0, 0)}, {"Root": (0, 0, 0)}),
        (28, {"Root": (0, 88, 0), "Leg_FL": _quad_leg_rot(28), "Leg_BR": _quad_leg_rot(-22)}, {"Root": (0.24, 0, 0.24)}),
        (45, {"Root": (0, 88, 0), "Leg_FL": _quad_leg_rot(28), "Leg_BR": _quad_leg_rot(-22)}, {"Root": (0.24, 0, 0.24)}),
    ])

    out = NPC_OUT_DIR / ("sheep_woolly.glb" if woolly else "sheep_sheared.glb")
    export_glb(out, has_rig=True, has_anims=True)
    return out


def build_giant_rat_glb():
    clear_scene()
    bones = [
        ("Root",   (0.0,  0.00, 0.00), (0.0,  0.00, 0.10), None,     None),
        ("Body",   (0.0,  0.08, 0.26), (0.0, -0.26, 0.24), "Root",   None),
        ("Head",   (0.0, -0.26, 0.24), (0.0, -0.52, 0.20), "Body",   None),
        ("Tail_1", (0.0,  0.34, 0.22), (0.0,  0.58, 0.14), "Body",   None),
        ("Tail_2", (0.0,  0.58, 0.14), (0.0,  0.80, 0.10), "Tail_1", None),
        ("Tail_3", (0.0,  0.80, 0.10), (0.0,  0.98, 0.14), "Tail_2", None),
        ("Leg_FL", ( 0.13, -0.18, 0.20), ( 0.15, -0.20, 0.00), "Body", None),
        ("Leg_FR", (-0.13, -0.18, 0.20), (-0.15, -0.20, 0.00), "Body", None),
        ("Leg_BL", ( 0.15,  0.22, 0.22), ( 0.16,  0.24, 0.00), "Body", None),
        ("Leg_BR", (-0.15,  0.22, 0.22), (-0.16,  0.24, 0.00), "Body", None),
    ]
    arm_obj = create_armature("RatRig", bones)
    mb = OSRSMeshBuilder("GiantRat")

    c_fur, c_fur_d, c_pink, c_tooth = "#5C4E44", "#40362F", "#D09294", "#F0EEE8"
    bw, hw = {"Body": 1.0}, {"Head": 1.0}

    mb.add_limb([
        ((0.0,  0.36, 0.22), 0.14, 0.13, bw),
        ((0.0,  0.14, 0.30), 0.21, 0.20, bw),
        ((0.0, -0.10, 0.27), 0.18, 0.17, bw),
        ((0.0, -0.28, 0.23), 0.12, 0.12, {"Body": 0.4, "Head": 0.6}),
    ], color=c_fur, n_sides=12, smooth=True)
    mb.add_limb([
        ((0.0, -0.26, 0.24), 0.12, 0.11, hw),
        ((0.0, -0.44, 0.21), 0.075, 0.070, hw),
        ((0.0, -0.56, 0.18), 0.032, 0.028, hw),
    ], color=c_fur, n_sides=10, ring_colors=[c_fur, c_fur_d], smooth=True)
    mb.add_lobe((0.0, -0.57, 0.185), (0.028, 0.026, 0.024), c_pink, hw, subdiv=2, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_wedge((sx * 0.016, -0.52, 0.145), (0.014, 0.014, 0.044), taper_top=(0.5, 0.5), color=c_tooth, weights=hw)
        mb.add_lobe((sx * 0.115, -0.30, 0.34), (0.055, 0.026, 0.062), c_pink, hw, subdiv=2, smooth=True)
        mb.add_lobe((sx * 0.088, -0.40, 0.26), (0.020, 0.020, 0.020), "#C41818", hw, subdiv=2, smooth=True, ao_strength=0.1)

    mb.add_limb([
        ((0.0, 0.34, 0.22), 0.042, 0.042, {"Body": 0.3, "Tail_1": 0.7}),
        ((0.0, 0.56, 0.14), 0.030, 0.030, {"Tail_1": 0.5, "Tail_2": 0.5}),
        ((0.0, 0.78, 0.10), 0.020, 0.020, {"Tail_2": 0.5, "Tail_3": 0.5}),
        ((0.0, 0.98, 0.15), 0.010, 0.010, {"Tail_3": 1.0}),
    ], color=c_pink, n_sides=10, smooth=True)
    for tag, lx, ly in (("FL", 0.14, -0.18), ("FR", -0.14, -0.18), ("BL", 0.16, 0.22), ("BR", -0.16, 0.22)):
        ln = f"Leg_{tag}"
        mb.add_limb([
            ((lx, ly, 0.20), 0.056, 0.062, {"Body": 0.35, ln: 0.65}),
            ((lx * 1.15, ly - 0.02, 0.09), 0.036, 0.040, {ln: 1.0}),
            ((lx * 1.12, ly - 0.04, 0.035), 0.030, 0.034, {ln: 1.0}),
        ], color=c_fur_d, n_sides=8, ring_colors=[c_fur_d, c_pink], smooth=True)
        mb.add_wedge((lx * 1.12, ly - 0.065, 0.018), (0.062, 0.095, 0.036), taper_top=(0.8, 0.72), color=c_pink, weights={ln: 1.0}, smooth=True)
    mb.finalize(make_hdos_material("HDOS_GiantRat", pbr="matte"), arm_obj)

    author_action(arm_obj, "idle", 54, [
        (0,  {"Head": _neck_rot(0, 0),    "Tail_1": (0, 0, 12),  "Tail_2": (0, 0, 16),  "Tail_3": (0, 0, 20)}, None),
        (14, {"Head": _neck_rot(-12, 10), "Tail_1": (0, 0, -14), "Tail_2": (0, 0, -18), "Tail_3": (0, 0, -24)}, None),
        (28, {"Head": _neck_rot(8, -12),  "Tail_1": (0, 0, 14),  "Tail_2": (0, 0, 20),  "Tail_3": (0, 0, 24)}, None),
        (54, {"Head": _neck_rot(0, 0),    "Tail_1": (0, 0, 12),  "Tail_2": (0, 0, 16),  "Tail_3": (0, 0, 20)}, None),
    ])
    author_action(arm_obj, "walk", 18, [
        (0,  {"Body": (6, 0, 6),  "Leg_FL": _quad_leg_rot(38), "Leg_FR": _quad_leg_rot(34), "Leg_BL": _quad_leg_rot(-34), "Leg_BR": _quad_leg_rot(-30), "Tail_1": (0, 0, 18), "Tail_2": (0, 0, -18)}, {"Body": (0, 0, 0.03)}),
        (9,  {"Body": (-8, 0, -6), "Leg_FL": _quad_leg_rot(-30), "Leg_FR": _quad_leg_rot(-28), "Leg_BL": _quad_leg_rot(36), "Leg_BR": _quad_leg_rot(34), "Tail_1": (0, 0, -18), "Tail_2": (0, 0, 18)}, {"Body": (0, 0, -0.02)}),
        (18, {"Body": (6, 0, 6),  "Leg_FL": _quad_leg_rot(38), "Leg_FR": _quad_leg_rot(34), "Leg_BL": _quad_leg_rot(-34), "Leg_BR": _quad_leg_rot(-30), "Tail_1": (0, 0, 18), "Tail_2": (0, 0, -18)}, {"Body": (0, 0, 0.03)}),
    ])
    author_action(arm_obj, "attack", 24, [
        (0,  {"Body": (0, 0, 0)}, {"Body": (0, 0, 0)}),
        (6,  {"Body": (-14, 0, 0), "Head": _neck_rot(-16, 0)}, {"Body": (0, 0.08, -0.03)}),
        (11, {"Body": (18, 0, 0), "Head": _neck_rot(18, 0), "Leg_FL": _quad_leg_rot(48), "Leg_FR": _quad_leg_rot(48)}, {"Body": (0, -0.22, 0.14)}),
        (24, {"Body": (0, 0, 0)}, {"Body": (0, 0, 0)}),
    ])
    author_action(arm_obj, "death", 42, [
        (0,  {"Root": (0, 0, 0)}, {"Root": (0, 0, 0)}),
        (24, {"Root": (0, 168, 0), "Leg_FL": _quad_leg_rot(35), "Leg_FR": _quad_leg_rot(-20), "Tail_1": (0, 0, 28)}, {"Root": (0, 0, 0.26)}),
        (42, {"Root": (0, 168, 0), "Leg_FL": _quad_leg_rot(35), "Leg_FR": _quad_leg_rot(-20), "Tail_1": (0, 0, 28)}, {"Root": (0, 0, 0.26)}),
    ])

    out = NPC_OUT_DIR / "giant_rat.glb"
    export_glb(out, has_rig=True, has_anims=True)
    return out


def build_giant_spider_glb():
    clear_scene()
    bones = [
        ("Root",    (0.0,  0.00, 0.00), (0.0,  0.00, 0.10), None,     None),
        ("Thorax",  (0.0, -0.08, 0.26), (0.0, -0.26, 0.26), "Root",   None),
        ("Abdomen", (0.0,  0.04, 0.28), (0.0,  0.48, 0.36), "Thorax", None),
    ]
    leg_angles = [(-44, -0.22), (-16, -0.12), (16, -0.02), (46, 0.08)]
    leg_coords = []
    for side, sx in (("L", 1.0), ("R", -1.0)):
        for i, (deg, y0) in enumerate(leg_angles, 1):
            ang = math.radians(deg)
            p0 = (sx * 0.14, y0, 0.26)
            p_knee = (sx * (0.14 + math.cos(ang) * 0.28), y0 + math.sin(ang) * 0.28, 0.50)
            p_tip = (sx * (0.14 + math.cos(ang) * 0.54), y0 + math.sin(ang) * 0.54, 0.00)
            u_name, l_name = f"Leg_{side}{i}_U", f"Leg_{side}{i}_L"
            bones.append((u_name, p0, p_knee, "Thorax", None))
            bones.append((l_name, p_knee, p_tip, u_name, None))
            leg_coords.append((side, i, sx, p0, p_knee, p_tip, u_name, l_name))

    arm_obj = create_armature("SpiderRig", bones)
    mb = OSRSMeshBuilder("GiantSpider")
    c_abd, c_abd_d, c_thx, c_leg = "#88221C", "#4E120E", "#521A16", "#36201C"
    tw, aw = {"Thorax": 1.0}, {"Abdomen": 1.0}

    mb.add_lobe((0.0, -0.14, 0.27), (0.17, 0.19, 0.13), c_thx, tw, subdiv=2, smooth=True)
    faces_abd = mb.add_lobe((0.0, 0.30, 0.34), (0.26, 0.33, 0.23), c_abd, aw, subdiv=2, smooth=True)
    for f in faces_abd:
        fc = f.calc_center_median()
        if abs(fc.x) < 0.08 and fc.z > 0.42:
            mb.face_colors[f] = hex_to_srgb(c_abd_d)
    for sx in (-1.0, 1.0):
        mb.add_limb([((sx * 0.065, -0.29, 0.22), 0.030, 0.030, tw), ((sx * 0.085, -0.39, 0.18), 0.022, 0.022, tw), ((sx * 0.045, -0.43, 0.11), 0.008, 0.008, tw)], color="#1C1616", n_sides=8, smooth=True)
    for side, i, sx, p0, pk, pt, un, ln in leg_coords:
        mb.add_limb([
            (p0, 0.034, 0.034, {"Thorax": 0.3, un: 0.7}),
            (pk, 0.028, 0.028, {un: 0.5, ln: 0.5}),
            (((pk[0] + pt[0]) * 0.52, (pk[1] + pt[1]) * 0.52, 0.25), 0.020, 0.020, {ln: 1.0}),
            (pt, 0.009, 0.009, {ln: 1.0}),
        ], color=c_leg, n_sides=8, smooth=True)
    mb.finalize(make_hdos_material("HDOS_GiantSpider", pbr="matte"), arm_obj)

    # Emissive cluster of 6 glowing crimson spider eyes!
    mb_eye = OSRSMeshBuilder("Spider_Eyes")
    for ex, ey, ez, er in ((-0.045, -0.32, 0.31, 0.026), (0.045, -0.32, 0.31, 0.026), (-0.095, -0.29, 0.30, 0.018), (0.095, -0.29, 0.30, 0.018), (-0.030, -0.31, 0.35, 0.016), (0.030, -0.31, 0.35, 0.016)):
        mb_eye.add_lobe((ex, ey, ez), (er, er, er), "#FF2626", tw, subdiv=1, smooth=True, ao_strength=0.02)
    mb_eye.finalize(make_hdos_material("HDOS_Spider_Eyes", pbr="emissive", emissive_hex="#FF2626"), arm_obj)

    # Creepy alive arachnid idle: pulsing abdomen, crouching/rising thorax & all 8 legs flexing menacingly!
    sp_i0 = {
        "Abdomen": (-6, 0, -6), "Thorax": (4, -3, -4),
        "Leg_L1_U": (0, -6, -8),  "Leg_R1_U": (0, 6, 8),
        "Leg_L2_U": (0, 8, 6),    "Leg_R2_U": (0, -8, -6),
        "Leg_L3_U": (0, -6, -4),  "Leg_R3_U": (0, 6, 4),
        "Leg_L4_U": (0, 6, 6),    "Leg_R4_U": (0, -6, -6),
    }
    sp_i1 = {
        "Abdomen": (20, 0, 8), "Thorax": (-8, 4, 6),
        "Leg_L1_U": (0, 22, 18),  "Leg_R1_U": (0, -22, -18),
        "Leg_L2_U": (0, -12, -10),"Leg_R2_U": (0, 12, 10),
        "Leg_L3_U": (0, 14, 10),  "Leg_R3_U": (0, -14, -10),
        "Leg_L4_U": (0, -10, -8), "Leg_R4_U": (0, 10, 8),
    }
    author_action(arm_obj, "idle", 54, [
        (0,  sp_i0, {"Thorax": (0, 0, -0.022)}),
        (27, sp_i1, {"Thorax": (0, 0,  0.048)}),
        (54, sp_i0, {"Thorax": (0, 0, -0.022)}),
    ])
    w_a, w_b = {"Thorax": (0, 4, 4), "Abdomen": (4, -4, -6)}, {"Thorax": (0, -4, -4), "Abdomen": (4, 4, 6)}
    for side, i in (("L", 1), ("R", 2), ("L", 3), ("R", 4)):
        sx = 1.0 if side == "L" else -1.0
        w_a[f"Leg_{side}{i}_U"], w_b[f"Leg_{side}{i}_U"] = (0, sx * 16, sx * 16), (0, -sx * 8, -sx * 14)
    for side, i in (("R", 1), ("L", 2), ("R", 3), ("L", 4)):
        sx = 1.0 if side == "L" else -1.0
        w_b[f"Leg_{side}{i}_U"], w_a[f"Leg_{side}{i}_U"] = (0, sx * 16, sx * 16), (0, -sx * 8, -sx * 14)
    author_action(arm_obj, "walk", 24, [(0, w_a, {"Thorax": (0, 0, 0.02)}), (12, w_b, {"Thorax": (0, 0, -0.015)}), (24, w_a, {"Thorax": (0, 0, 0.02)})])
    author_action(arm_obj, "attack", 24, [
        (0,  {"Thorax": (0, 0, 0)}, {"Thorax": (0, 0, 0)}),
        (7,  {"Thorax": (-24, 0, 0), "Abdomen": (16, 0, 0), "Leg_L1_U": (-36, 24, 24), "Leg_R1_U": (-36, -24, -24)}, {"Thorax": (0, 0.06, 0.08)}),
        (12, {"Thorax": (18, 0, 0),  "Abdomen": (-10, 0, 0), "Leg_L1_U": (22, -10, -24), "Leg_R1_U": (22, 10, 24)}, {"Thorax": (0, -0.22, 0.02)}),
        (24, {"Thorax": (0, 0, 0)}, {"Thorax": (0, 0, 0)}),
    ])
    d_curl = {"Root": (0, 175, 0), "Abdomen": (22, 0, 0)}
    for side, sx in (("L", 1.0), ("R", -1.0)):
        for i in range(1, 5):
            d_curl[f"Leg_{side}{i}_U"], d_curl[f"Leg_{side}{i}_L"] = (0, -sx * 48, 0), (0, -sx * 55, 0)
    author_action(arm_obj, "death", 45, [(0, {"Root": (0, 0, 0)}, {"Root": (0, 0, 0)}), (26, d_curl, {"Root": (0, 0, 0.36)}), (45, d_curl, {"Root": (0, 0, 0.36)})])

    out = NPC_OUT_DIR / "giant_spider.glb"
    export_glb(out, has_rig=True, has_anims=True)
    return out


def build_scorpion_glb():
    clear_scene()
    bones = [
        ("Root",     (0.0,  0.00, 0.00), (0.0,  0.00, 0.10), None,     None),
        ("Body",     (0.0,  0.00, 0.20), (0.0, -0.34, 0.20), "Root",   None),
        ("Pincer_L", ( 0.14, -0.30, 0.20), ( 0.24, -0.58, 0.24), "Body", None),
        ("Pincer_R", (-0.14, -0.30, 0.20), (-0.24, -0.58, 0.24), "Body", None),
        ("Tail_1",   (0.0,  0.26, 0.22), (0.0,  0.46, 0.32), "Body",   None),
        ("Tail_2",   (0.0,  0.46, 0.32), (0.0,  0.54, 0.50), "Tail_1", None),
        ("Tail_3",   (0.0,  0.54, 0.50), (0.0,  0.44, 0.66), "Tail_2", None),
        ("Tail_4",   (0.0,  0.44, 0.66), (0.0,  0.22, 0.72), "Tail_3", None),
        ("Tail_5",   (0.0,  0.22, 0.72), (0.0,  0.00, 0.64), "Tail_4", None),
    ]
    leg_specs = []
    for side, sx in (("L", 1.0), ("R", -1.0)):
        for i, (deg, y0) in enumerate(((-28, -0.14), (2, 0.02), (32, 0.16)), 1):
            ang = math.radians(deg)
            p0 = (sx * 0.15, y0, 0.18)
            pk = (sx * (0.15 + math.cos(ang) * 0.20), y0 + math.sin(ang) * 0.20, 0.30)
            pt = (sx * (0.15 + math.cos(ang) * 0.36), y0 + math.sin(ang) * 0.36, 0.00)
            ln = f"Leg_{side}{i}"
            bones.append((ln, p0, pt, "Body", None))
            leg_specs.append((side, i, sx, p0, pk, pt, ln))

    arm_obj = create_armature("ScorpionRig", bones)
    mb = OSRSMeshBuilder("Scorpion")
    c_shell, c_shell_d, c_sting = "#C2924C", "#8E662F", "#2B1D14"
    bw = {"Body": 1.0}

    mb.add_limb([
        ((0.0,  0.28, 0.22), 0.12, 0.08, bw),
        ((0.0,  0.14, 0.23), 0.19, 0.11, bw),
        ((0.0, -0.02, 0.22), 0.21, 0.12, bw),
        ((0.0, -0.18, 0.21), 0.19, 0.11, bw),
        ((0.0, -0.34, 0.19), 0.14, 0.09, bw),
    ], color=c_shell, n_sides=10, checkered_color=c_shell_d, smooth=True)
    for sx, pn in ((1.0, "Pincer_L"), (-1.0, "Pincer_R")):
        pw = {pn: 1.0}
        mb.add_limb([((sx * 0.14, -0.30, 0.20), 0.044, 0.036, {"Body": 0.3, pn: 0.7}), ((sx * 0.28, -0.44, 0.22), 0.048, 0.040, pw), ((sx * 0.22, -0.58, 0.24), 0.068, 0.052, pw)], color=c_shell, n_sides=10, smooth=True)
        mb.add_wedge((sx * 0.25, -0.70, 0.24), (0.040, 0.16, 0.044), taper_top=(0.3, 0.3), color=c_shell_d, weights=pw, rot_euler=(math.radians(-90), 0, sx * math.radians(18)), smooth=True)
        mb.add_wedge((sx * 0.15, -0.68, 0.24), (0.034, 0.14, 0.038), taper_top=(0.3, 0.3), color=c_sting, weights=pw, rot_euler=(math.radians(-90), 0, sx * math.radians(-16)), smooth=True)
    mb.add_limb([
        ((0.0, 0.26, 0.22), 0.088, 0.072, {"Body": 0.3, "Tail_1": 0.7}),
        ((0.0, 0.46, 0.32), 0.076, 0.068, {"Tail_1": 0.5, "Tail_2": 0.5}),
        ((0.0, 0.54, 0.50), 0.066, 0.062, {"Tail_2": 0.5, "Tail_3": 0.5}),
        ((0.0, 0.44, 0.66), 0.056, 0.056, {"Tail_3": 0.5, "Tail_4": 0.5}),
        ((0.0, 0.22, 0.72), 0.046, 0.046, {"Tail_4": 0.5, "Tail_5": 0.5}),
    ], color=c_shell, n_sides=10, ring_colors=[c_shell_d, c_shell, c_shell_d, c_shell], smooth=True)
    mb.add_lobe((0.0, 0.12, 0.70), (0.062, 0.074, 0.058), c_shell_d, {"Tail_5": 1.0}, subdiv=2, smooth=True)
    mb.add_limb([((0.0, 0.07, 0.68), 0.030, 0.030, {"Tail_5": 1.0}), ((0.0, -0.04, 0.61), 0.008, 0.008, {"Tail_5": 1.0})], color=c_sting, n_sides=8, smooth=True)
    for side, i, sx, p0, pk, pt, ln in leg_specs:
        mb.add_limb([(p0, 0.028, 0.028, {"Body": 0.3, ln: 0.7}), (pk, 0.024, 0.024, {ln: 1.0}), (pt, 0.010, 0.010, {ln: 1.0})], color=c_shell_d, n_sides=8, smooth=True)
    mb.finalize(make_hdos_material("HDOS_Scorpion", pbr="matte"), arm_obj)

    author_action(arm_obj, "idle", 54, [
        (0,  {"Tail_2": (0, 0, 0),  "Tail_4": (6, 0, 0),  "Pincer_L": (0, 0, 8),  "Pincer_R": (0, 0, -8)}, None),
        (27, {"Tail_2": (10, 0, 8), "Tail_4": (14, 0, 8), "Pincer_L": (0, 0, -10), "Pincer_R": (0, 0, 10)}, None),
        (54, {"Tail_2": (0, 0, 0),  "Tail_4": (6, 0, 0),  "Pincer_L": (0, 0, 8),  "Pincer_R": (0, 0, -8)}, None),
    ])
    w_a = {"Body": (0, 3, 4), "Tail_1": (0, 0, -8), "Leg_L1": (0, 14, 16), "Leg_R2": (0, -14, -16), "Leg_L3": (0, 14, 16), "Leg_R1": (0, 8, 12), "Leg_L2": (0, -8, -12), "Leg_R3": (0, 8, 12)}
    w_b = {"Body": (0, -3, -4), "Tail_1": (0, 0, 8), "Leg_R1": (0, -14, -16), "Leg_L2": (0, 14, 16), "Leg_R3": (0, -14, -16), "Leg_L1": (0, -8, -12), "Leg_R2": (0, 8, 12), "Leg_L3": (0, -8, -12)}
    author_action(arm_obj, "walk", 24, [(0, w_a, None), (12, w_b, None), (24, w_a, None)])
    author_action(arm_obj, "attack", 24, [
        (0,  {"Tail_1": (0, 0, 0)}, {"Body": (0, 0, 0)}),
        (7,  {"Tail_1": (-16, 0, 0), "Tail_2": (-18, 0, 0), "Pincer_L": (0, 0, 26), "Pincer_R": (0, 0, -26)}, {"Body": (0, 0.06, 0)}),
        (12, {"Tail_1": (26, 0, 0), "Tail_2": (28, 0, 0), "Tail_3": (24, 0, 0), "Tail_4": (24, 0, 0), "Pincer_L": (0, 0, -24), "Pincer_R": (0, 0, 24)}, {"Body": (0, -0.14, 0.03)}),
        (24, {"Tail_1": (0, 0, 0)}, {"Body": (0, 0, 0)}),
    ])
    author_action(arm_obj, "death", 45, [
        (0,  {"Root": (0, 0, 0)}, {"Root": (0, 0, 0)}),
        (26, {"Root": (0, 172, 0), "Tail_1": (20, 0, 0), "Tail_2": (25, 0, 0), "Pincer_L": (0, 0, -30), "Pincer_R": (0, 0, 30)}, {"Root": (0, 0, 0.24)}),
        (45, {"Root": (0, 172, 0), "Tail_1": (20, 0, 0), "Tail_2": (25, 0, 0), "Pincer_L": (0, 0, -30), "Pincer_R": (0, 0, 30)}, {"Root": (0, 0, 0.24)}),
    ])

    out = NPC_OUT_DIR / "scorpion.glb"
    export_glb(out, has_rig=True, has_anims=True)
    return out


# ==============================================================================
# PART 4: HUMANOID & HIGH-LEVEL MONSTERS + ICONIC HDOS NPCS (16 MODELS)
# Includes rebuilt stout Goblin, Moss Giant, Winged Greater Demon, and gleaming NPCs!
# ==============================================================================
def add_socket_attachment_to_mb(target_mb: OSRSMeshBuilder, arm_obj, bone_name: str, build_fn):
    tmp_mb = OSRSMeshBuilder("_tmp_attach")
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


def author_npc_4_clips(arm_obj, scale=1.0, attack_style="slash", hunch_pitch=0.0, heavy=False, has_tail=False, has_wings=False):
    s = scale
    hp = hunch_pitch
    t_idle_a = {"Tail_1": (-10, 0, 18), "Tail_2": (18, 0, 24)} if has_tail else {}
    t_idle_b = {"Tail_1": (-14, 0, -18), "Tail_2": (22, 0, -24)} if has_tail else {}
    t_walk_a = {"Tail_1": (-16, 0, 22), "Tail_2": (16, 0, -18)} if has_tail else {}
    t_walk_b = {"Tail_1": (-16, 0, -22), "Tail_2": (16, 0, 18)} if has_tail else {}
    wg_idle_a = {"Wing_L": (0, -8, -14), "Wing_R": (0, 8, 14)} if has_wings else {}
    wg_idle_b = {"Wing_L": (0, 16, 10),  "Wing_R": (0, -16, -10)} if has_wings else {}
    wg_atk_up = {"Wing_L": (0, -26, -32), "Wing_R": (0, 26, 32)} if has_wings else {}
    wg_atk_dn = {"Wing_L": (0, 24, 24),   "Wing_R": (0, -24, -24)} if has_wings else {}

    # Natural relaxed arms hanging down at sides + lively breathing, shoulder rise & alert head glance (ZERO zombie arms!)
    idle_a = {
        "Pelvis": up_rot(1 + hp * 0.15, -2, -3),
        "Spine": up_rot(2 + hp * 0.55, 1, 2),
        "Chest": up_rot(2 + hp * 0.25, 0, 2),
        "Head": up_rot(-hp * 0.65 - 1, 0, 6),
        "Shoulder_L": up_rot(0, 0, 0), "Shoulder_R": up_rot(0, 0, 0),
        "UpperArm_R": limb_R(2, 4, 0), "Forearm_R": limb_R(10, -2, 0),
        "UpperArm_L": limb_L(2, 4, 0), "Forearm_L": limb_L(10, -2, 0),
        "Thigh_L": limb_L(6 if hp > 0 else 4, 2, 0), "Shin_L": limb_L(-10 if hp > 0 else -7, 0, 0),
        "Thigh_R": limb_R(4 if hp > 0 else 2, 2, 0), "Shin_R": limb_R(-7 if hp > 0 else -4, 0, 0),
        "Cape_Back": cape_rot(3, -3),
        **t_idle_a, **wg_idle_a,
    }
    idle_b = dict(idle_a)
    idle_b.update({
        "Pelvis": up_rot(-1 + hp * 0.15, 2, 3),
        "Spine": up_rot(-4 + hp * 0.55, -2, -4),
        "Chest": up_rot(-5 + hp * 0.25, 0, -2),
        "Head": up_rot(-hp * 0.65 - 4, 2, -12),
        "Shoulder_L": up_rot(0, 5, 0), "Shoulder_R": up_rot(0, -5, 0),
        "UpperArm_R": limb_R(5, 6, 0), "Forearm_R": limb_R(15, -2, 0),
        "UpperArm_L": limb_L(5, 6, 0), "Forearm_L": limb_L(15, -2, 0),
        "Thigh_L": limb_L(4 if hp > 0 else 2, 2, 0), "Shin_L": limb_L(-7 if hp > 0 else -4, 0, 0),
        "Thigh_R": limb_R(7 if hp > 0 else 5, 2, 0), "Shin_R": limb_R(-10 if hp > 0 else -8, 0, 0),
        "Cape_Back": cape_rot(8, 4),
        **t_idle_b, **wg_idle_b,
    })
    author_action(arm_obj, "idle", 72, [
        (0,  idle_a, {"Pelvis": (-0.010 * s, 0, -0.012 * s)}),
        (36, idle_b, {"Pelvis": ( 0.012 * s, 0,  0.022 * s)}),
        (72, idle_a, {"Pelvis": (-0.010 * s, 0, -0.012 * s)}),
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
        "Cape_Back": cape_rot(7, -3),
        **t_walk_a, **wg_idle_a,
    }
    wP1 = {
        "Pelvis": up_rot(2 + hp * 0.2, 0, 0), "Spine": up_rot(3 + hp * 0.55, 0, 0), "Head": up_rot(-hp * 0.65, 0, 0),
        "Thigh_L": limb_L(5, 3, 0), "Shin_L": limb_L(-6, 0, 0),
        "Thigh_R": limb_R(10, 3, 0), "Shin_R": limb_R(-46, 0, 0),
        "UpperArm_R": limb_R(6, 7, 0), "Forearm_R": limb_R(30, -5, 0),
        "UpperArm_L": limb_L(6, 7, 0), "Forearm_L": limb_L(32, -8, 0),
        "Cape_Back": cape_rot(5, 0), **wg_idle_b,
    }
    wR = {
        "Pelvis": up_rot(3 + hp * 0.2, -4 if heavy else -2, -9),
        "Spine": up_rot(4 + hp * 0.55, 2, 7),
        "Head": up_rot(-hp * 0.65, 0, 0),
        "Thigh_R": limb_R(sw_l, 3, 0), "Shin_R": limb_R(-10, 0, 0), "Foot_R": limb_R(12, 0, 0),
        "Thigh_L": limb_L(-sw_l * 0.85, 3, 0), "Shin_L": limb_L(-20, 0, 0), "Foot_L": limb_L(-16, 0, 0),
        "UpperArm_L": limb_L(28, 7, 0), "Forearm_L": limb_L(36, -8, 0),
        "UpperArm_R": limb_R(-18, 7, 0), "Forearm_R": limb_R(26, -5, 0),
        "Cape_Back": cape_rot(7, 3),
        **t_walk_b, **wg_idle_a,
    }
    wP2 = {
        "Pelvis": up_rot(2 + hp * 0.2, 0, 0), "Spine": up_rot(3 + hp * 0.55, 0, 0), "Head": up_rot(-hp * 0.65, 0, 0),
        "Thigh_R": limb_R(5, 3, 0), "Shin_R": limb_R(-6, 0, 0),
        "Thigh_L": limb_L(10, 3, 0), "Shin_L": limb_L(-46, 0, 0),
        "UpperArm_R": limb_R(6, 7, 0), "Forearm_R": limb_R(30, -5, 0),
        "UpperArm_L": limb_L(6, 7, 0), "Forearm_L": limb_L(32, -8, 0),
        "Cape_Back": cape_rot(5, 0), **wg_idle_b,
    }
    author_action(arm_obj, "walk", wf, [
        (0,  wL,  {"Pelvis": ( 0.015 * s, 0, -0.025 * s)}),
        (q1, wP1, {"Pelvis": ( 0.000,     0,  0.030 * s)}),
        (q2, wR,  {"Pelvis": (-0.015 * s, 0, -0.025 * s)}),
        (q3, wP2, {"Pelvis": ( 0.000,     0,  0.030 * s)}),
        (wf, wL,  {"Pelvis": ( 0.015 * s, 0, -0.025 * s)}),
    ])

    if attack_style == "crush":
        a_up = {"Spine": up_rot(-12 + hp * 0.4, 0, -10), "Head": up_rot(-10, 0, 10), "UpperArm_R": limb_R(152, 22, 0), "Forearm_R": limb_R(28, -10, 0), "UpperArm_L": limb_L(112, 10, 0), "Forearm_L": limb_L(48, -16, 0), "Thigh_L": limb_L(14, 8, 0), "Shin_L": limb_L(-18, 0, 0)}
        a_hit = {"Pelvis": up_rot(14, 0, 10), "Spine": up_rot(32 + hp * 0.5, 0, 14), "Head": up_rot(-16, 0, -10), "UpperArm_R": limb_R(26, 6, 0), "Forearm_R": limb_R(14, 0, 0), "Hand_R": limb_R(-30, 0, 0), "UpperArm_L": limb_L(-14, 24, 0), "Forearm_L": limb_L(36, 0, 0), "Thigh_L": limb_L(32, 10, 0), "Shin_L": limb_L(-42, 0, 0), "Thigh_R": limb_R(20, 10, 0), "Shin_R": limb_R(-34, 0, 0)}
        author_action(arm_obj, "attack", 36, [(0, idle_a, {"Pelvis": (0, 0, 0)}), (12, a_up, {"Pelvis": (0, 0.06 * s, 0.04 * s)}), (18, a_hit, {"Pelvis": (0, -0.14 * s, -0.12 * s)}), (24, a_hit, {"Pelvis": (0, -0.10 * s, -0.10 * s)}), (36, idle_a, {"Pelvis": (0, 0, 0)})])
    elif attack_style == "dual_claw":
        a_rear = {"Spine": up_rot(-16, 0, -14), "Head": up_rot(-22, 0, 0), "UpperArm_R": limb_R(124, 58, 0), "Forearm_R": limb_R(46, -12, 0), "UpperArm_L": limb_L(118, 56, 0), "Forearm_L": limb_L(46, -12, 0), **({"Tail_1": (-28, 0, 32), "Tail_2": (30, 0, 38)} if has_tail else {}), **wg_atk_up}
        a_swipe = {"Pelvis": up_rot(12, 0, 12), "Spine": up_rot(28, 0, 16), "Head": up_rot(-12, 0, -10), "UpperArm_R": limb_R(52, -36, 0), "Forearm_R": limb_R(28, -22, 0), "UpperArm_L": limb_L(56, -32, 0), "Forearm_L": limb_L(28, -22, 0), "Thigh_L": limb_L(28, 10, 0), "Shin_L": limb_L(-34, 0, 0), **({"Tail_1": (16, 0, -34), "Tail_2": (-12, 0, -40)} if has_tail else {}), **wg_atk_dn}
        author_action(arm_obj, "attack", 30, [(0, idle_a, {"Pelvis": (0, 0, 0)}), (9, a_rear, {"Pelvis": (0, 0.08 * s, 0.08 * s if has_wings else 0.05 * s)}), (15, a_swipe, {"Pelvis": (0, -0.18 * s, -0.09 * s)}), (21, a_swipe, {"Pelvis": (0, -0.14 * s, -0.07 * s)}), (30, idle_a, {"Pelvis": (0, 0, 0)})])
    elif attack_style == "magic":
        a_up = {"Spine": up_rot(-8, 0, -14), "UpperArm_R": limb_R(128, 22, 0), "Forearm_R": limb_R(26, -8, 0), "UpperArm_L": limb_L(56, 16, 0), "Forearm_L": limb_L(82, -32, 0)}
        a_cast = {"Spine": up_rot(16, 0, 14), "UpperArm_R": limb_R(84, 8, 0), "Forearm_R": limb_R(14, 0, 0), "UpperArm_L": limb_L(94, 4, 0), "Forearm_L": limb_L(10, 0, 0)}
        author_action(arm_obj, "attack", 30, [(0, idle_a, {"Pelvis": (0, 0, 0)}), (9, a_up, {"Pelvis": (0, 0.03 * s, 0.02 * s)}), (15, a_cast, {"Pelvis": (0, -0.09 * s, -0.03 * s)}), (21, a_cast, {"Pelvis": (0, -0.06 * s, -0.02 * s)}), (30, idle_a, {"Pelvis": (0, 0, 0)})])
    elif attack_style == "stab":
        a_coil = {"Spine": up_rot(hp * 0.7, 0, -24), "Head": up_rot(-hp * 0.6, 0, 24), "UpperArm_R": limb_R(-32, 22, 0), "Forearm_R": limb_R(92, -8, 0), "Hand_R": limb_R(-45, 0, 0), "UpperArm_L": limb_L(46, 12, 0), "Forearm_L": limb_L(64, -22, 0)}
        a_poke = {"Spine": up_rot(hp * 0.8 + 16, 0, 22), "Head": up_rot(-hp * 0.6, 0, -20), "UpperArm_R": limb_R(90, 4, 0), "Forearm_R": limb_R(8, 0, 0), "Hand_R": limb_R(-68, 0, 0), "UpperArm_L": limb_L(-20, 24, 0), "Forearm_L": limb_L(40, 0, 0), "Thigh_L": limb_L(30, 8, 0), "Shin_L": limb_L(-32, 0, 0)}
        author_action(arm_obj, "attack", 24, [(0, idle_a, {"Pelvis": (0, 0, 0)}), (6, a_coil, {"Pelvis": (0, 0.05 * s, -0.02 * s)}), (10, a_poke, {"Pelvis": (0, -0.14 * s, -0.05 * s)}), (14, a_poke, {"Pelvis": (0, -0.11 * s, -0.04 * s)}), (24, idle_a, {"Pelvis": (0, 0, 0)})])
    else:
        a_w = {"Spine": up_rot(-6, -4, -26), "Head": up_rot(4, 0, 26), "UpperArm_R": limb_R(118, 42, 0), "Forearm_R": limb_R(32, -10, 0), "UpperArm_L": limb_L(36, 14, 0), "Forearm_L": limb_L(60, -24, 0)}
        a_h = {"Spine": up_rot(16, 6, 32), "Head": up_rot(-8, 0, -28), "UpperArm_R": limb_R(38, -32, 0), "Forearm_R": limb_R(18, -20, 0), "Hand_R": limb_R(-24, 0, 0), "UpperArm_L": limb_L(-18, 24, 0), "Forearm_L": limb_L(44, 0, 0), "Thigh_L": limb_L(26, 6, 0), "Shin_L": limb_L(-26, 0, 0), "Cape_Back": cape_rot(12, -8)}
        author_action(arm_obj, "attack", 27, [(0, idle_a, {"Pelvis": (0, 0, 0)}), (7, a_w, {"Pelvis": (0, 0.04 * s, -0.02 * s)}), (12, a_h, {"Pelvis": (0, -0.10 * s, -0.05 * s)}), (17, a_h, {"Pelvis": (0, -0.08 * s, -0.04 * s)}), (27, idle_a, {"Pelvis": (0, 0, 0)})])

    d_stag = {"Spine": up_rot(-22, 6, 0), "Head": up_rot(-26, -12, 0), "UpperArm_R": limb_R(46, 32, 0), "UpperArm_L": limb_L(46, 32, 0), **wg_atk_up}
    d_flat = {"Root": up_rot(86, 14, 0), "Head": up_rot(-12, 20, 14), "UpperArm_R": limb_R(32, 62, 0), "UpperArm_L": limb_L(38, 56, 0), "Thigh_L": limb_L(10, 14, 0), "Thigh_R": limb_R(6, 12, 0), **({"Wing_L": (0, 42, 0), "Wing_R": (0, -42, 0)} if has_wings else {})}
    author_action(arm_obj, "death", 54, [
        (0,  idle_a, {"Root": (0, 0, 0), "Pelvis": (0, 0, 0)}),
        (12, d_stag, {"Root": (0, 0, 0), "Pelvis": (0, 0.10 * s, -0.06 * s)}),
        (36, d_flat, {"Root": (0, 0.34 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
        (54, d_flat, {"Root": (0, 0.34 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
    ])


def build_goblin_glb():
    """
    REBUILT HDOS STOUT POT-BELLIED GOBLIN (1.18m, matches frame-goblins-02.png!):
    Broad hunched torso, round pot-belly, large bright olive head, swept-back ears,
    mischievous yellow eyes, bronze-studded leather armor vest, chunky bow-legs, buckler & spear!
    """
    clear_scene()
    s = 0.72
    arm_obj = create_armature("GoblinRig", make_human_bone_defs(scale=s, shoulder_w=0.31, hunch_y=-0.12))
    mb = OSRSMeshBuilder("Goblin")

    c_skin = "#78A030"   # Vibrant HDOS olive-chartreuse green (matches frame-goblins-02.png!)
    c_skin_d = "#52741E"
    c_tunic = "#7A4C2A"
    c_mail = "#565B64"
    c_strap = "#422A16"
    hy = -0.12 * s

    # STOUT POT-BELLIED BROAD TORSO & ARMOR VEST (~1.55x wider than before!)
    mb.add_loft([
        {"c": (0, 0.00,           0.70 * s), "rx": 0.28 * s, "ry": 0.21 * s, "n": 12, "w": {"Pelvis": 1.0}},
        {"c": (0, -0.05 * s,      0.94 * s), "rx": 0.31 * s, "ry": 0.25 * s, "n": 12, "w": {"Pelvis": 0.4, "Spine": 0.6}, "front_y": 1.25},  # Pot-belly!
        {"c": (0, hy * 0.6,       1.16 * s), "rx": 0.32 * s, "ry": 0.23 * s, "n": 12, "w": {"Spine": 0.4, "Chest": 0.6}},
        {"c": (0, hy * 0.95,      1.36 * s), "rx": 0.33 * s, "ry": 0.21 * s, "n": 12, "w": {"Chest": 1.0}},
        {"c": (0, hy,             1.47 * s), "rx": 0.21 * s, "ry": 0.16 * s, "n": 12, "w": {"Chest": 0.8, "Neck": 0.2}},
    ], color=c_tunic, ring_colors=[c_tunic, c_strap, c_mail, c_tunic], cap_bottom=True, cap_top=True, smooth=True)

    # LARGE EXPRESSIVE BULBOUS GOBLIN HEAD (x1.4 larger so instantly readable from OSRS camera!)
    hw = {"Head": 1.0}
    hz = 1.48 * s
    mb.add_loft([
        {"c": (0, hy * 1.15 - 0.04 * s, hz),           "rx": 0.105 * s, "ry": 0.120 * s, "n": 12, "w": hw},
        {"c": (0, hy * 1.15 - 0.02 * s, hz + 0.13 * s), "rx": 0.168 * s, "ry": 0.180 * s, "n": 12, "w": hw, "front_y": 1.12},
        {"c": (0, hy * 1.15,            hz + 0.26 * s), "rx": 0.160 * s, "ry": 0.170 * s, "n": 12, "w": hw},
        {"c": (0, hy * 1.15 + 0.02 * s, hz + 0.35 * s), "rx": 0.090 * s, "ry": 0.100 * s, "n": 12, "w": hw},
    ], color=c_skin, cap_bottom=True, cap_top=True, smooth=True)
    # Big hooked goblin nose + wide mischievous grin
    mb.add_limb([
        ((0, hy * 1.15 - 0.16 * s, hz + 0.17 * s), 0.056 * s, 0.052 * s, hw),
        ((0, hy * 1.15 - 0.29 * s, hz + 0.12 * s), 0.048 * s, 0.044 * s, hw),
        ((0, hy * 1.15 - 0.32 * s, hz + 0.05 * s), 0.026 * s, 0.024 * s, hw),
    ], color=c_skin_d, n_sides=8, smooth=True)
    # Long swept-back pointed goblin ears!
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.15 * s, hy * 1.15 + 0.01 * s, hz + 0.18 * s), 0.050 * s, 0.054 * s, hw),
            ((sx * 0.34 * s, hy * 1.15 + 0.08 * s, hz + 0.23 * s), 0.036 * s, 0.034 * s, hw),
            ((sx * 0.52 * s, hy * 1.15 + 0.16 * s, hz + 0.26 * s), 0.010 * s, 0.010 * s, hw),
        ], color=c_skin, n_sides=8, smooth=True)
        mb.add_lobe((sx * 0.068 * s, hy * 1.15 - 0.175 * s, hz + 0.205 * s), (0.034 * s, 0.024 * s, 0.024 * s), "#FFE028", hw, subdiv=2, smooth=True, ao_strength=0.05)
        mb.add_wedge((sx * 0.072 * s, hy * 1.15 - 0.182 * s, hz + 0.242 * s), (0.078 * s, 0.034 * s, 0.028 * s), color=c_skin_d, weights=hw, rot_euler=(0, sx * math.radians(18), 0), smooth=True)

    # CHUNKY MUSCULAR ARMS & STOUT BOW-LEGS!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        mb.add_lobe((sx * 0.31 * s, hy, 1.38 * s), (0.105 * s, 0.100 * s, 0.095 * s), c_tunic, {"Chest": 0.4, f"UpperArm_{side}": 0.6}, subdiv=2, smooth=True)
        mb.add_limb([
            ((sx * 0.31 * s, hy, 1.38 * s),            0.095 * s, 0.095 * s, {f"UpperArm_{side}": 1.0}),
            ((sx * 0.34 * s, hy + 0.015 * s, 1.12 * s), 0.078 * s, 0.078 * s, {f"UpperArm_{side}": 0.5, f"Forearm_{side}": 0.5}),
            ((sx * 0.35 * s, hy - 0.02 * s, 0.87 * s),  0.068 * s, 0.068 * s, {f"Forearm_{side}": 0.8, f"Hand_{side}": 0.2}),
            ((sx * 0.35 * s, hy - 0.04 * s, 0.77 * s),  0.072 * s, 0.078 * s, {f"Hand_{side}": 1.0}),
        ], color=c_skin, n_sides=10, ring_colors=[c_tunic, c_skin, c_skin], smooth=True)
        mb.add_limb([
            ((sx * 0.14 * s, 0.0, 0.84 * s),       0.112 * s, 0.112 * s, {f"Thigh_{side}": 1.0}),
            ((sx * 0.17 * s, -0.02 * s, 0.46 * s), 0.088 * s, 0.090 * s, {f"Thigh_{side}": 0.5, f"Shin_{side}": 0.5}),
            ((sx * 0.13 * s,  0.01 * s, 0.11 * s), 0.072 * s, 0.074 * s, {f"Shin_{side}": 1.0}),
            ((sx * 0.13 * s,  0.00 * s, 0.06 * s), 0.068 * s, 0.070 * s, {f"Shin_{side}": 0.5, f"Foot_{side}": 0.5}),
        ], color=c_skin, n_sides=10, ring_colors=[c_skin, c_skin, c_strap], smooth=True)
        # Grounded flat-sole leather goblin boot (exact minY = 0.000!)
        fx = sx * 0.13 * s
        mb.add_wedge((fx, -0.055 * s, 0.042 * s), (0.142 * s, 0.240 * s, 0.084 * s), taper_top=(0.82, 0.78), color=c_strap, weights={f"Foot_{side}": 1.0}, smooth=True)

    # Chunky Round Banded Wooden Buckler
    add_socket_attachment_to_mb(mb, arm_obj, "Shield_L", lambda m: add_shield_geom(m, "wood", (0, 0, 0), 0.82))
    mb.finalize(make_hdos_material("HDOS_Goblin", pbr="matte"), arm_obj)

    # Gleaming metal Goblin Spear & Bronze Armor Shoulder Studs
    mb_m = OSRSMeshBuilder("Goblin_Metal")
    add_socket_attachment_to_mb(mb_m, arm_obj, "Weapon_R", lambda m: add_weapon_geom(m, "wpn_spear", (0, 0, 0), 0.82, "#8A929C", "#543922", fixed_hilt=True))
    for sx in (-1.0, 1.0):
        mb_m.add_lobe((sx * 0.32 * s, hy - 0.06 * s, 1.38 * s), (0.048 * s, 0.048 * s, 0.048 * s), "#A87038", {"Chest": 1.0}, subdiv=2, smooth=True)
    mb_m.finalize(make_hdos_material("HDOS_Goblin_Metal", pbr="metal"), arm_obj)

    author_npc_4_clips(arm_obj, scale=s, attack_style="stab", hunch_pitch=16.0)
    out = NPC_OUT_DIR / "goblin.glb"
    export_glb(out, has_rig=True, has_anims=True)
    return out


def build_goblin_lvl5_glb():
    """
    DISTINCT ARMORED LEVEL-5 GOBLIN WARRIOR (~1.26m):
    Clearly differentiated from Level-2 Goblin: dark bronze-trimmed chestplate & layered pauldrons,
    bronze-crested battle helm (pointed ears poking proudly out sides!), gleaming bronze spear,
    and bronze-bossed wooden war shield!
    """
    clear_scene()
    s = 0.77
    arm_obj = create_armature("GoblinLvl5Rig", make_human_bone_defs(scale=s, shoulder_w=0.32, hunch_y=-0.12))
    mb = OSRSMeshBuilder("GoblinLvl5")
    mb_m = OSRSMeshBuilder("GoblinLvl5_Metal")

    c_skin = "#648C26"     # Deeper battle-hardened olive goblin skin
    c_skin_d = "#456318"
    c_tunic = "#3B281B"    # Dark leather under-jerkin
    c_plate = "#3A3942"    # Dark iron-charcoal cuirass
    c_plate_hi = "#555460"
    c_bronze = "#C48234"   # Gleaming bronze trim, helmet crest & spearhead
    c_bronze_hi = "#E09E4A"
    c_strap = "#2D1E13"
    hy = -0.12 * s

    # Leather under-torso + belt skirts
    mb.add_loft([
        {"c": (0, 0.00,      0.66 * s), "rx": 0.27 * s, "ry": 0.20 * s, "n": 12, "w": {"Pelvis": 1.0}},
        {"c": (0, -0.04 * s, 0.90 * s), "rx": 0.30 * s, "ry": 0.23 * s, "n": 12, "w": {"Pelvis": 0.4, "Spine": 0.6}, "front_y": 1.20},
        {"c": (0, hy * 0.6,  1.14 * s), "rx": 0.30 * s, "ry": 0.21 * s, "n": 12, "w": {"Spine": 0.4, "Chest": 0.6}},
        {"c": (0, hy,        1.45 * s), "rx": 0.20 * s, "ry": 0.15 * s, "n": 12, "w": {"Chest": 0.8, "Neck": 0.2}},
    ], color=c_tunic, ring_colors=[c_strap, c_tunic, c_tunic], cap_bottom=True, cap_top=True, smooth=True)

    # Dark Bronze-Trimmed Goblin Chestplate Cuirass + Bronze Belt Buckle & Center Breastplate Ridge
    mb_m.add_loft([
        {"c": (0, -0.045 * s, 0.92 * s), "rx": 0.325 * s, "ry": 0.255 * s, "n": 12, "w": {"Pelvis": 0.35, "Spine": 0.65}, "front_y": 1.24},
        {"c": (0, hy * 0.60,  1.15 * s), "rx": 0.345 * s, "ry": 0.242 * s, "n": 12, "w": {"Spine": 0.35, "Chest": 0.65}, "keel_front": 0.032 * s},
        {"c": (0, hy * 0.95,  1.36 * s), "rx": 0.355 * s, "ry": 0.225 * s, "n": 12, "w": {"Chest": 1.0}, "keel_front": 0.036 * s},
        {"c": (0, hy * 0.98,  1.45 * s), "rx": 0.245 * s, "ry": 0.175 * s, "n": 12, "w": {"Chest": 0.85, "Neck": 0.15}},
    ], color=c_plate, ring_colors=[c_bronze, c_plate, c_bronze_hi], cap_bottom=True, cap_top=True, smooth=True)
    # Bronze chest chevron trim & waist buckle
    mb_m.add_wedge((0, hy * 0.82 - 0.255 * s, 1.22 * s), (0.055 * s, 0.045 * s, 0.28 * s), taper_top=(0.6, 0.6), color=c_bronze_hi, weights={"Chest": 1.0}, smooth=False)
    mb_m.add_wedge((0, -0.27 * s, 0.91 * s), (0.12 * s, 0.05 * s, 0.08 * s), taper_top=(0.9, 0.9), color=c_bronze, weights={"Pelvis": 0.5, "Spine": 0.5}, smooth=False)

    # Expressive Goblin Head w/ Fierce Amber Eyes + Swept Pointed Ears
    hw = {"Head": 1.0}
    hz = 1.48 * s
    mb.add_loft([
        {"c": (0, hy * 1.15 - 0.04 * s, hz),           "rx": 0.105 * s, "ry": 0.120 * s, "n": 12, "w": hw},
        {"c": (0, hy * 1.15 - 0.02 * s, hz + 0.13 * s), "rx": 0.168 * s, "ry": 0.180 * s, "n": 12, "w": hw, "front_y": 1.12},
        {"c": (0, hy * 1.15,            hz + 0.25 * s), "rx": 0.158 * s, "ry": 0.168 * s, "n": 12, "w": hw},
        {"c": (0, hy * 1.15 + 0.02 * s, hz + 0.34 * s), "rx": 0.090 * s, "ry": 0.100 * s, "n": 12, "w": hw},
    ], color=c_skin, cap_bottom=True, cap_top=True, smooth=True)
    # Hooked goblin nose
    mb.add_limb([
        ((0, hy * 1.15 - 0.16 * s, hz + 0.16 * s), 0.056 * s, 0.052 * s, hw),
        ((0, hy * 1.15 - 0.29 * s, hz + 0.11 * s), 0.048 * s, 0.044 * s, hw),
        ((0, hy * 1.15 - 0.32 * s, hz + 0.04 * s), 0.026 * s, 0.024 * s, hw),
    ], color=c_skin_d, n_sides=8, smooth=True)
    # Long swept-back pointed ears poking cleanly out below helmet rim!
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.15 * s, hy * 1.15 + 0.01 * s, hz + 0.15 * s), 0.048 * s, 0.050 * s, hw),
            ((sx * 0.35 * s, hy * 1.15 + 0.09 * s, hz + 0.20 * s), 0.034 * s, 0.032 * s, hw),
            ((sx * 0.53 * s, hy * 1.15 + 0.17 * s, hz + 0.23 * s), 0.010 * s, 0.010 * s, hw),
        ], color=c_skin, n_sides=8, smooth=True)
        mb.add_lobe((sx * 0.068 * s, hy * 1.15 - 0.175 * s, hz + 0.195 * s), (0.034 * s, 0.024 * s, 0.024 * s), "#FFB818", hw, subdiv=2, smooth=True, ao_strength=0.05)

    # BRONZE-CRESTED GOBLIN BATTLE HELM (dark iron bowl + bronze brow guard + prominent Mohawk bronze crest!)
    mb_m.add_loft([
        {"c": (0, hy * 1.15 - 0.01 * s, hz + 0.21 * s), "rx": 0.184 * s, "ry": 0.196 * s, "n": 12, "w": hw, "front_y": 1.08},
        {"c": (0, hy * 1.15 + 0.00 * s, hz + 0.29 * s), "rx": 0.176 * s, "ry": 0.188 * s, "n": 12, "w": hw},
        {"c": (0, hy * 1.15 + 0.01 * s, hz + 0.37 * s), "rx": 0.125 * s, "ry": 0.135 * s, "n": 12, "w": hw},
        {"c": (0, hy * 1.15 + 0.02 * s, hz + 0.41 * s), "rx": 0.055 * s, "ry": 0.065 * s, "n": 12, "w": hw},
    ], color=c_plate_hi, ring_colors=[c_bronze, c_plate, c_bronze_hi], cap_bottom=True, cap_top=True, smooth=True)
    # Prominent bronze nasal guard & tall curved Mohawk battle-crest fin!
    mb_m.add_wedge((0, hy * 1.15 - 0.205 * s, hz + 0.19 * s), (0.044 * s, 0.034 * s, 0.125 * s), taper_top=(0.9, 0.7), color=c_bronze_hi, weights=hw, smooth=False)
    mb_m.add_wedge((0, hy * 1.15 + 0.00 * s, hz + 0.43 * s), (0.042 * s, 0.31 * s, 0.155 * s), taper_top=(0.35, 0.78), color=c_bronze_hi, weights=hw, rot_euler=(math.radians(8), 0, 0), smooth=False)
    mb_m.add_wedge((0, hy * 1.15 + 0.14 * s, hz + 0.34 * s), (0.036 * s, 0.14 * s, 0.16 * s), taper_top=(0.35, 0.65), color=c_bronze, weights=hw, rot_euler=(math.radians(48), 0, 0), smooth=False)

    # Chunky muscular arms + armored bronze pauldrons + bracers + sturdy legs + bronze shin greaves!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha, th, sh, ft = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}", f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        mb.add_limb([
            ((sx * 0.32 * s, hy, 1.38 * s),            0.095 * s, 0.095 * s, {ua: 1.0}),
            ((sx * 0.35 * s, hy + 0.015 * s, 1.12 * s), 0.078 * s, 0.078 * s, {ua: 0.5, fa: 0.5}),
            ((sx * 0.36 * s, hy - 0.02 * s, 0.87 * s),  0.068 * s, 0.068 * s, {fa: 0.8, ha: 0.2}),
            ((sx * 0.36 * s, hy - 0.04 * s, 0.77 * s),  0.072 * s, 0.078 * s, {ha: 1.0}),
        ], color=c_skin, n_sides=10, ring_colors=[c_tunic, c_skin, c_skin], smooth=True)
        # Bold layered dark-plate + bronze-rimmed war pauldrons!
        mb_m.add_wedge(
            (sx * 0.355 * s, hy, 1.41 * s), (0.21 * s, 0.24 * s, 0.16 * s),
            taper_top=(0.62, 0.68), color=c_plate_hi, weights={"Chest": 0.45, ua: 0.55},
            rot_euler=(0, sx * math.radians(26), 0), smooth=False,
        )
        mb_m.add_wedge(
            (sx * 0.385 * s, hy, 1.335 * s), (0.22 * s, 0.25 * s, 0.036 * s),
            taper_top=(0.95, 0.95), color=c_bronze_hi, weights={"Chest": 0.4, ua: 0.6},
            rot_euler=(0, sx * math.radians(26), 0), smooth=False,
        )
        # Bronze forearm vambrace cuff
        mb_m.add_loft([
            {"c": (sx * 0.355 * s, hy - 0.015 * s, 0.90 * s), "rx": 0.078 * s, "ry": 0.078 * s, "n": 10, "w": {fa: 0.85, ha: 0.15}},
            {"c": (sx * 0.350 * s, hy + 0.005 * s, 1.05 * s), "rx": 0.084 * s, "ry": 0.084 * s, "n": 10, "w": {fa: 1.0}},
        ], color=c_bronze, cap_bottom=True, cap_top=True, smooth=True)

        # Stout bow-legs + bronze shin greaves & grounded leather boots (minY = +0.000!)
        mb.add_limb([
            ((sx * 0.14 * s, 0.0, 0.84 * s),       0.114 * s, 0.114 * s, {th: 1.0}),
            ((sx * 0.17 * s, -0.02 * s, 0.46 * s), 0.090 * s, 0.092 * s, {th: 0.5, sh: 0.5}),
            ((sx * 0.13 * s,  0.01 * s, 0.12 * s), 0.074 * s, 0.076 * s, {sh: 1.0}),
        ], color=c_skin, n_sides=10, ring_colors=[c_strap, c_skin], smooth=True)
        mb.add_wedge(
            (sx * 0.13 * s, -0.055 * s, 0.052 * s), (0.145 * s, 0.255 * s, 0.104 * s),
            taper_top=(0.82, 0.78), color=c_strap, weights={ft: 1.0}, smooth=True,
        )
        mb_m.add_loft([
            {"c": (sx * 0.135 * s,  0.005 * s, 0.14 * s), "rx": 0.082 * s, "ry": 0.084 * s, "n": 10, "w": {sh: 1.0}},
            {"c": (sx * 0.160 * s, -0.014 * s, 0.40 * s), "rx": 0.095 * s, "ry": 0.098 * s, "n": 10, "w": {sh: 0.8, th: 0.2}},
        ], color=c_plate, ring_colors=[c_bronze], cap_bottom=True, cap_top=True, smooth=True)

    # Reinforced Wooden & Bronze-Bossed Shield in Shield_L (flush bronze boss & cross-straps inside wood buckler rim!)
    add_socket_attachment_to_mb(mb, arm_obj, "Shield_L", lambda m: add_shield_geom(m, "wood", (0, 0, 0), 0.88, "#6A4220"))
    def add_bronze_shield_trim(m):
        m.add_lobe((0.036, 0.0, 0.0), (0.032, 0.076, 0.076), c_bronze_hi, None, subdiv=2, smooth=True)
        m.add_wedge((0.028, 0.0, 0.0), (0.018, 0.30, 0.036), taper_top=(0.88, 0.88), color=c_bronze, smooth=False)
        m.add_wedge((0.028, 0.0, 0.0), (0.018, 0.036, 0.30), taper_top=(0.88, 0.88), color=c_bronze, smooth=False)
    add_socket_attachment_to_mb(mb_m, arm_obj, "Shield_L", add_bronze_shield_trim)

    # Gleaming Bronze Spear in Weapon_R
    add_socket_attachment_to_mb(mb_m, arm_obj, "Weapon_R", lambda m: add_weapon_geom(m, "wpn_spear", (0, 0, 0), 0.90, c_bronze_hi, "#4A2E18", fixed_hilt=True))

    mb.finalize(make_hdos_material("HDOS_GoblinLvl5", pbr="matte"), arm_obj)
    mb_m.finalize(make_hdos_material("HDOS_GoblinLvl5_Metal", pbr="metal"), arm_obj)

    author_npc_4_clips(arm_obj, scale=s, attack_style="stab", hunch_pitch=16.0)
    out = NPC_OUT_DIR / "goblin_lvl5.glb"
    export_glb(out, has_rig=True, has_anims=True)
    return out


def build_skeleton_glb():
    clear_scene()
    s = 0.98
    arm_obj = create_armature("SkeletonRig", make_human_bone_defs(scale=s))
    mb = OSRSMeshBuilder("Skeleton")

    c_bone, c_bone_d, c_dark = "#E4DEC8", "#B2AB98", "#181615"
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}

    mb.add_loft([
        {"c": (0, -0.025 * s, 1.52 * s), "rx": 0.048 * s, "ry": 0.062 * s, "n": 12, "rot": math.pi / 12, "w": hw},
        {"c": (0, -0.015 * s, 1.57 * s), "rx": 0.066 * s, "ry": 0.080 * s, "n": 12, "rot": math.pi / 12, "w": hw},
        {"c": (0, -0.004 * s, 1.63 * s), "rx": 0.088 * s, "ry": 0.104 * s, "n": 12, "rot": math.pi / 12, "w": hw},
        {"c": (0,  0.004 * s, 1.70 * s), "rx": 0.090 * s, "ry": 0.106 * s, "n": 12, "rot": math.pi / 12, "w": hw},
        {"c": (0,  0.008 * s, 1.75 * s), "rx": 0.056 * s, "ry": 0.068 * s, "n": 12, "rot": math.pi / 12, "w": hw},
    ], color=c_bone, cap_bottom=True, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.036 * s, -0.098 * s, 1.635 * s), (0.024 * s, 0.016 * s, 0.022 * s), c_dark, hw, subdiv=2, smooth=True, ao_strength=0.05)
    mb.add_wedge((0.0, -0.098 * s, 1.600 * s), (0.022 * s, 0.018 * s, 0.026 * s), taper_top=(0.2, 0.5), color=c_dark, weights=hw, ao_strength=0.05)
    mb.add_quad_patch((-0.038 * s, -0.094 * s, 1.554 * s), (0.038 * s, -0.094 * s, 1.554 * s), (0.038 * s, -0.094 * s, 1.574 * s), (-0.038 * s, -0.094 * s, 1.574 * s), c_dark, hw, 0.05)

    mb.add_limb([((0, 0.03 * s, 0.88 * s), 0.036 * s, 0.036 * s, {"Pelvis": 1.0}), ((0, 0.04 * s, 1.08 * s), 0.032 * s, 0.032 * s, {"Spine": 1.0}), ((0, 0.04 * s, 1.32 * s), 0.034 * s, 0.034 * s, cw), ((0, 0.01 * s, 1.51 * s), 0.028 * s, 0.028 * s, {"Neck": 1.0})], color=c_bone_d, n_sides=10, smooth=True)
    mb.add_wedge((0.0, -0.092 * s, 1.29 * s), (0.048 * s, 0.024 * s, 0.24 * s), taper_top=(1.1, 0.9), color=c_bone, weights=cw, smooth=True)
    for rz, rx in ((1.39, 0.175), (1.32, 0.182), (1.25, 0.168), (1.18, 0.145)):
        for sx in (-1.0, 1.0):
            mb.add_limb([((0.0, 0.04 * s, rz * s), 0.018 * s, 0.016 * s, cw), ((sx * rx * s, 0.00, rz * s), 0.017 * s, 0.015 * s, cw), ((sx * 0.03 * s, -0.092 * s, rz * s), 0.016 * s, 0.015 * s, cw)], color=c_bone, n_sides=8, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_limb([((0.0, -0.05 * s, 1.42 * s), 0.018 * s, 0.018 * s, cw), ((sx * 0.21 * s, 0.0, 1.40 * s), 0.024 * s, 0.024 * s, {f"Shoulder_{'L' if sx > 0 else 'R'}": 1.0})], color=c_bone, n_sides=8, smooth=True)

    mb.add_loft([{"c": (0, 0.0, 0.82 * s), "rx": 0.13 * s, "ry": 0.072 * s, "n": 10, "w": {"Pelvis": 1.0}}, {"c": (0, 0.0, 0.92 * s), "rx": 0.16 * s, "ry": 0.088 * s, "n": 10, "w": {"Pelvis": 1.0}}], color=c_bone_d, cap_bottom=True, cap_top=True, smooth=True)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha, th, sh, ft = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}", f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        mb.add_lobe((sx * 0.21 * s, 0.0, 1.39 * s), (0.040 * s, 0.040 * s, 0.040 * s), c_bone, {ua: 1.0}, subdiv=2, smooth=True)
        mb.add_limb([((sx * 0.21 * s, 0.0, 1.39 * s), 0.024 * s, 0.024 * s, {ua: 1.0}), ((sx * 0.235 * s, 0.015 * s, 1.12 * s), 0.022 * s, 0.022 * s, {ua: 0.5, fa: 0.5})], c_bone, 8, smooth=True)
        mb.add_lobe((sx * 0.235 * s, 0.015 * s, 1.12 * s), (0.032 * s, 0.032 * s, 0.032 * s), c_bone_d, {ua: 0.5, fa: 0.5}, subdiv=2, smooth=True)
        mb.add_limb([((sx * 0.235 * s, 0.015 * s, 1.12 * s), 0.020 * s, 0.020 * s, {fa: 1.0}), ((sx * 0.245 * s, -0.02 * s, 0.87 * s), 0.018 * s, 0.018 * s, {fa: 0.7, ha: 0.3})], c_bone, 8, smooth=True)
        mb.add_lobe((sx * 0.245 * s, -0.03 * s, 0.81 * s), (0.028 * s, 0.036 * s, 0.045 * s), c_bone_d, {ha: 1.0}, subdiv=2, smooth=True)
        mb.add_limb([((sx * 0.10 * s, 0.0, 0.86 * s), 0.032 * s, 0.032 * s, {th: 1.0}), ((sx * 0.10 * s, -0.01 * s, 0.46 * s), 0.028 * s, 0.028 * s, {th: 0.5, sh: 0.5})], c_bone, 8, smooth=True)
        mb.add_lobe((sx * 0.10 * s, -0.01 * s, 0.46 * s), (0.040 * s, 0.040 * s, 0.040 * s), c_bone_d, {th: 0.5, sh: 0.5}, subdiv=2, smooth=True)
        mb.add_limb([((sx * 0.10 * s, -0.01 * s, 0.46 * s), 0.025 * s, 0.025 * s, {sh: 1.0}), ((sx * 0.10 * s, 0.01 * s, 0.08 * s), 0.022 * s, 0.022 * s, {sh: 1.0})], c_bone, 8, smooth=True)
        mb.add_wedge((sx * 0.10 * s, -0.05 * s, 0.035 * s), (0.068 * s, 0.165 * s, 0.055 * s), taper_top=(0.8, 0.7), color=c_bone_d, weights={ft: 1.0}, smooth=True)

    add_socket_attachment_to_mb(mb, arm_obj, "Shield_L", lambda m: add_shield_geom(m, "wood", (0, 0, 0), 0.90))
    mb.finalize(make_hdos_material("HDOS_Skeleton", pbr="matte"), arm_obj)

    mb_m = OSRSMeshBuilder("Skeleton_Metal")
    add_socket_attachment_to_mb(mb_m, arm_obj, "Weapon_R", lambda m: add_weapon_geom(m, "wpn_scimitar", (0, 0, 0), 0.95, "#8E7A6E", "#4A321C", fixed_hilt=True))
    mb_m.finalize(make_hdos_material("HDOS_Skeleton_Metal", pbr="metal"), arm_obj)

    author_npc_4_clips(arm_obj, scale=s, attack_style="slash")
    out = NPC_OUT_DIR / "skeleton.glb"
    export_glb(out, has_rig=True, has_anims=True)
    return out


def build_hill_giant_glb():
    clear_scene()
    s = 1.52
    arm_obj = create_armature("HillGiantRig", make_human_bone_defs(scale=s, shoulder_w=0.26, hunch_y=-0.06))
    mb = OSRSMeshBuilder("HillGiant")

    c_skin, c_skin_d, c_hair, c_cloth, c_club = "#8C8364", "#645D46", "#3D2B1C", "#A05D2C", "#623F22"
    hy = -0.06 * s

    mb.add_loft([
        {"c": (0, 0.0, 0.74 * s),      "rx": 0.21 * s, "ry": 0.14 * s, "n": 12, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.94 * s),      "rx": 0.20 * s, "ry": 0.13 * s, "n": 12, "w": {"Pelvis": 0.6, "Spine": 0.4}},
        {"c": (0, hy * 0.5, 1.18 * s), "rx": 0.25 * s, "ry": 0.16 * s, "n": 12, "w": {"Spine": 0.4, "Chest": 0.6}},
        {"c": (0, hy, 1.38 * s),       "rx": 0.31 * s, "ry": 0.18 * s, "n": 12, "w": {"Chest": 1.0}, "keel_front": 0.025 * s},
        {"c": (0, hy, 1.48 * s),       "rx": 0.20 * s, "ry": 0.13 * s, "n": 12, "w": {"Chest": 0.7, "Neck": 0.3}},
    ], color=c_skin, ring_colors=[c_cloth, c_cloth, c_skin, c_skin], cap_bottom=True, cap_top=True, smooth=True)
    for sy in (-1.0, 1.0):
        mb.add_wedge((0, sy * 0.14 * s, 0.70 * s), (0.26 * s, 0.04 * s, 0.34 * s), taper_top=(1.1, 0.9), color=c_cloth, weights={"Pelvis": 1.0}, smooth=True)

    hw, hz = {"Head": 1.0}, 1.50 * s
    mb.add_loft([
        {"c": (0, hy * 1.15 - 0.03 * s, hz),           "rx": 0.088 * s, "ry": 0.105 * s, "n": 12, "w": hw, "front_y": 1.15},
        {"c": (0, hy * 1.15 - 0.01 * s, hz + 0.12 * s), "rx": 0.102 * s, "ry": 0.116 * s, "n": 12, "w": hw},
        {"c": (0, hy * 1.15,            hz + 0.22 * s), "rx": 0.096 * s, "ry": 0.110 * s, "n": 12, "w": hw},
    ], color=c_skin, cap_bottom=True, cap_top=True, smooth=True)
    mb.add_wedge((0, hy * 1.15 - 0.115 * s, hz + 0.145 * s), (0.18 * s, 0.055 * s, 0.038 * s), color=c_skin_d, weights=hw, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.042 * s, hy * 1.15 - 0.108 * s, hz + 0.120 * s), (0.018 * s, 0.015 * s, 0.014 * s), "#141210", hw, subdiv=1, ao_strength=0.1)
    add_hair_long_geom(mb, z0=hz - 0.01 * s, s=s * 1.08, color=c_hair, weights=hw)

    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha, th, sh, ft = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}", f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        mb.add_lobe((sx * 0.26 * s, hy, 1.39 * s), (0.115 * s, 0.110 * s, 0.105 * s), c_skin, {"Chest": 0.4, ua: 0.6}, subdiv=2, smooth=True)
        mb.add_limb([((sx * 0.25 * s, hy, 1.40 * s), 0.105 * s, 0.105 * s, {"Chest": 0.3, ua: 0.7}), ((sx * 0.285 * s, hy + 0.015 * s, 1.12 * s), 0.084 * s, 0.084 * s, {ua: 0.5, fa: 0.5}), ((sx * 0.295 * s, hy - 0.02 * s, 0.87 * s), 0.078 * s, 0.078 * s, {fa: 0.8, ha: 0.2}), ((sx * 0.295 * s, hy - 0.04 * s, 0.75 * s), 0.076 * s, 0.082 * s, {ha: 1.0})], color=c_skin, n_sides=10, smooth=True)
        mb.add_limb([((sx * 0.12 * s, 0.0, 0.86 * s), 0.115 * s, 0.115 * s, {th: 1.0}), ((sx * 0.12 * s, -0.01 * s, 0.46 * s), 0.092 * s, 0.094 * s, {th: 0.5, sh: 0.5}), ((sx * 0.12 * s, 0.01 * s, 0.10 * s), 0.078 * s, 0.082 * s, {sh: 1.0})], color=c_skin, n_sides=10, smooth=True)
        mb.add_wedge((sx * 0.12 * s, -0.06 * s, 0.05 * s), (0.135 * s, 0.26 * s, 0.10 * s), taper_top=(0.82, 0.78), color=c_skin_d, weights={ft: 1.0}, smooth=True)

    def build_giant_club(m):
        m.add_loft([{"c": (0, 0, -0.22), "rx": 0.042, "ry": 0.042, "n": 10}, {"c": (0, 0, 0.35), "rx": 0.056, "ry": 0.056, "n": 10}, {"c": (0, 0, 0.95), "rx": 0.125, "ry": 0.125, "n": 10}, {"c": (0, 0, 1.28), "rx": 0.145, "ry": 0.145, "n": 10}, {"c": (0, 0, 1.42), "rx": 0.085, "ry": 0.085, "n": 10}], color=c_club, cap_bottom=True, cap_top=True, smooth=True)
        for ang, cz in ((0.4, 1.05), (2.2, 1.18), (4.1, 1.10)):
            m.add_lobe((math.cos(ang) * 0.14, math.sin(ang) * 0.14, cz), (0.045, 0.045, 0.055), "#422A14", subdiv=2, smooth=True)
    add_socket_attachment_to_mb(mb, arm_obj, "Weapon_R", build_giant_club)

    mb.finalize(make_hdos_material("HDOS_HillGiant", pbr="matte"), arm_obj)
    author_npc_4_clips(arm_obj, scale=s, attack_style="crush", hunch_pitch=10.0, heavy=True)
    out = NPC_OUT_DIR / "hill_giant.glb"
    export_glb(out, has_rig=True, has_anims=True)
    return out


def build_moss_giant_glb():
    """
    NEW ICONIC F2P MONSTER: Towering Moss Giant (2.70m, Edgeville Dungeon)!
    Bark-like woodland giant overgrown with lush emerald moss shoulders/mane, hanging vines,
    glowing pale woodland eyes, leafy loincloth & moss-wrapped gnarled STONE-AND-WOOD CLUB!
    """
    clear_scene()
    s = 1.54  # ~2.70m towering woodland giant!
    arm_obj = create_armature("MossGiantRig", make_human_bone_defs(scale=s, shoulder_w=0.28, hunch_y=-0.07))
    mb = OSRSMeshBuilder("MossGiant")

    c_bark = "#5A543E"
    c_bark_d = "#3E3B2B"
    c_moss = "#3D7E2A"
    c_moss_hi = "#5EA33E"
    c_vine = "#295C1E"
    c_stone = "#747874"
    hy = -0.07 * s

    # Gnarled muscular bark torso + leafy moss loincloth
    mb.add_loft([
        {"c": (0, 0.0, 0.74 * s),      "rx": 0.22 * s, "ry": 0.15 * s, "n": 12, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.95 * s),      "rx": 0.21 * s, "ry": 0.14 * s, "n": 12, "w": {"Pelvis": 0.6, "Spine": 0.4}},
        {"c": (0, hy * 0.5, 1.18 * s), "rx": 0.26 * s, "ry": 0.17 * s, "n": 12, "w": {"Spine": 0.4, "Chest": 0.6}},
        {"c": (0, hy, 1.38 * s),       "rx": 0.33 * s, "ry": 0.19 * s, "n": 12, "w": {"Chest": 1.0}, "keel_front": 0.025 * s},
        {"c": (0, hy, 1.49 * s),       "rx": 0.21 * s, "ry": 0.14 * s, "n": 12, "w": {"Chest": 0.7, "Neck": 0.3}},
    ], color=c_bark, ring_colors=[c_moss, c_vine, c_bark, c_bark], cap_bottom=True, cap_top=True, smooth=True)

    # Lush overgrown emerald moss pads blanketing massive hunched shoulders, upper back & loincloth!
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.26 * s, hy + 0.03 * s, 1.45 * s), (0.16 * s, 0.16 * s, 0.12 * s), c_moss_hi, {"Chest": 0.6, f"UpperArm_{'L' if sx > 0 else 'R'}": 0.4}, subdiv=2, jitter=0.10, seed=31, smooth=True)
        mb.add_lobe((sx * 0.15 * s, hy + 0.14 * s, 1.38 * s), (0.15 * s, 0.13 * s, 0.14 * s), c_moss, {"Chest": 1.0}, subdiv=2, jitter=0.10, seed=32, smooth=True)
    mb.add_lobe((0.0, hy + 0.16 * s, 1.44 * s), (0.20 * s, 0.14 * s, 0.13 * s), c_moss_hi, {"Chest": 1.0}, subdiv=2, jitter=0.10, seed=33, smooth=True)
    # Tattered vine & moss loincloth flaps
    for sy in (-1.0, 1.0):
        mb.add_wedge((0, sy * 0.15 * s, 0.68 * s), (0.28 * s, 0.045 * s, 0.36 * s), taper_top=(1.1, 0.9), color=c_moss, weights={"Pelvis": 1.0}, smooth=True)

    # Moss-bearded gnarled giant head
    hw, hz = {"Head": 1.0}, 1.51 * s
    mb.add_loft([
        {"c": (0, hy * 1.15 - 0.03 * s, hz),           "rx": 0.092 * s, "ry": 0.110 * s, "n": 12, "w": hw},
        {"c": (0, hy * 1.15 - 0.01 * s, hz + 0.13 * s), "rx": 0.108 * s, "ry": 0.120 * s, "n": 12, "w": hw},
        {"c": (0, hy * 1.15,            hz + 0.23 * s), "rx": 0.100 * s, "ry": 0.114 * s, "n": 12, "w": hw},
    ], color=c_bark, cap_bottom=True, cap_top=True, smooth=True)
    # Lush mossy hair crown & overgrown mossy beard
    mb.add_lobe((0, hy * 1.15 + 0.02 * s, hz + 0.24 * s), (0.145 * s, 0.150 * s, 0.095 * s), c_moss_hi, hw, subdiv=2, jitter=0.12, seed=34, smooth=True)
    add_beard_full_geom(mb, z0=hz, s=s * 1.15, color=c_moss, weights=hw)

    # Thick bark arms & moss-covered shins/roots
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha, th, sh, ft = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}", f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        mb.add_limb([((sx * 0.27 * s, hy, 1.40 * s), 0.110 * s, 0.110 * s, {"Chest": 0.3, ua: 0.7}), ((sx * 0.305 * s, hy + 0.015 * s, 1.12 * s), 0.088 * s, 0.088 * s, {ua: 0.5, fa: 0.5}), ((sx * 0.315 * s, hy - 0.02 * s, 0.87 * s), 0.082 * s, 0.082 * s, {fa: 0.8, ha: 0.2}), ((sx * 0.315 * s, hy - 0.04 * s, 0.75 * s), 0.080 * s, 0.086 * s, {ha: 1.0})], color=c_bark, n_sides=10, smooth=True)
        # Moss tuft on forearm
        mb.add_lobe((sx * 0.33 * s, hy + 0.03 * s, 1.00 * s), (0.065 * s, 0.065 * s, 0.095 * s), c_moss, {fa: 1.0}, subdiv=2, jitter=0.10, seed=35, smooth=True)
        mb.add_limb([((sx * 0.12 * s, 0.0, 0.86 * s), 0.118 * s, 0.118 * s, {th: 1.0}), ((sx * 0.12 * s, -0.01 * s, 0.46 * s), 0.096 * s, 0.098 * s, {th: 0.5, sh: 0.5}), ((sx * 0.12 * s, 0.01 * s, 0.10 * s), 0.082 * s, 0.086 * s, {sh: 1.0})], color=c_bark, n_sides=10, ring_colors=[c_bark, c_moss], smooth=True)
        mb.add_wedge((sx * 0.12 * s, -0.06 * s, 0.05 * s), (0.145 * s, 0.27 * s, 0.10 * s), taper_top=(0.82, 0.78), color=c_bark_d, weights={ft: 1.0}, smooth=True)

    # Massive Moss-Wrapped Stone-and-Wood Club in right hand!
    def build_moss_club(m):
        m.add_loft([{"c": (0, 0, -0.25), "rx": 0.044, "ry": 0.044, "n": 10}, {"c": (0, 0, 0.70), "rx": 0.068, "ry": 0.068, "n": 10}, {"c": (0, 0, 1.25), "rx": 0.105, "ry": 0.105, "n": 10}], color=c_bark_d, cap_bottom=True, cap_top=True, smooth=True)
        # Heavy stone boulder strapped to club head + moss patches
        m.add_lobe((0, 0, 1.22), (0.19, 0.18, 0.24), c_stone, subdiv=2, jitter=0.12, seed=41, smooth=True)
        m.add_lobe((0.08, -0.08, 1.32), (0.10, 0.10, 0.09), c_moss_hi, subdiv=2, jitter=0.10, seed=42, smooth=True)
        m.add_lobe((-0.09, 0.06, 1.12), (0.10, 0.09, 0.10), c_vine, subdiv=2, jitter=0.10, seed=43, smooth=True)
    add_socket_attachment_to_mb(mb, arm_obj, "Weapon_R", build_moss_club)
    mb.finalize(make_hdos_material("HDOS_MossGiant", pbr="matte"), arm_obj)

    # Eerie glowing pale-amber woodland eyes!
    mb_eye = OSRSMeshBuilder("MossGiant_Eyes")
    for sx in (-1.0, 1.0):
        mb_eye.add_lobe((sx * 0.045 * s, hy * 1.15 - 0.118 * s, hz + 0.130 * s), (0.022 * s, 0.016 * s, 0.016 * s), "#E8F550", hw, subdiv=1, smooth=True, ao_strength=0.02)
    mb_eye.finalize(make_hdos_material("HDOS_MossGiant_Eyes", pbr="emissive", emissive_hex="#E8F550"), arm_obj)

    author_npc_4_clips(arm_obj, scale=s, attack_style="crush", hunch_pitch=11.0, heavy=True)
    out = NPC_OUT_DIR / "moss_giant.glb"
    export_glb(out, has_rig=True, has_anims=True)
    return out


def _build_demon_common(name: str, scale: float, c_red: str, c_red_d: str, has_wings: bool):
    """Shared HDOS smooth muscular horned demon builder (Lesser Demon 2.8m & Winged Greater Demon 3.1m!)."""
    clear_scene()
    s = scale
    arm_obj = create_armature(f"{name}Rig", make_human_bone_defs(scale=s, shoulder_w=(0.29 if has_wings else 0.27), hunch_y=-0.04, tail_bones=True, wing_bones=has_wings))
    mb = OSRSMeshBuilder(name)

    c_horn = "#222026"
    c_fang = "#EFEADC"
    c_wing_mem = "#4A0E12"
    hy = -0.04 * s

    # Smooth muscular angular crimson torso
    mb.add_loft([
        {"c": (0, 0.0, 0.80 * s),      "rx": 0.18 * s, "ry": 0.12 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 1.02 * s),      "rx": 0.16 * s, "ry": 0.11 * s, "n": 12, "rot": math.pi / 12, "w": {"Spine": 1.0}},
        {"c": (0, hy * 0.5, 1.24 * s), "rx": 0.26 * s, "ry": 0.16 * s, "n": 12, "rot": math.pi / 12, "w": {"Chest": 1.0}, "keel_front": 0.03 * s},
        {"c": (0, hy, 1.40 * s),       "rx": 0.34 * s, "ry": 0.18 * s, "n": 12, "rot": math.pi / 12, "w": {"Chest": 1.0}, "keel_front": 0.038 * s},
        {"c": (0, hy, 1.49 * s),       "rx": 0.19 * s, "ry": 0.12 * s, "n": 12, "rot": math.pi / 12, "w": {"Chest": 0.7, "Neck": 0.3}},
    ], color=c_red, cap_bottom=True, cap_top=True, smooth=True)
    # Dark obsidian dorsal spine ridges
    for sz in (1.04, 1.16, 1.28, 1.40):
        mb.add_wedge((0, 0.15 * s, sz * s), (0.046 * s, 0.105 * s, 0.095 * s), taper_top=(0.18, 0.18), color=c_horn, weights={"Chest" if sz > 1.15 else "Spine": 1.0}, rot_euler=(math.radians(65), 0, 0), smooth=False)

    # Fierce horned demonic head + sweeping curved bull horns
    hw, hz = {"Head": 1.0}, 1.50 * s
    mb.add_loft([
        {"c": (0, hy - 0.04 * s, hz),           "rx": 0.078 * s, "ry": 0.102 * s, "n": 12, "w": hw, "front_y": 1.15},
        {"c": (0, hy - 0.02 * s, hz + 0.12 * s), "rx": 0.108 * s, "ry": 0.122 * s, "n": 12, "w": hw},
        {"c": (0, hy,            hz + 0.23 * s), "rx": 0.100 * s, "ry": 0.114 * s, "n": 12, "w": hw},
    ], color=c_red, cap_bottom=True, cap_top=True, smooth=True)
    h_span = 1.25 if has_wings else 1.0
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.08 * s, hy - 0.01 * s, hz + 0.20 * s), 0.046 * s, 0.046 * s, hw),
            ((sx * 0.23 * h_span * s, hy + 0.06 * s, hz + 0.30 * s), 0.038 * s, 0.038 * s, hw),
            ((sx * 0.32 * h_span * s, hy + 0.04 * s, hz + 0.46 * s), 0.024 * s, 0.024 * s, hw),
            ((sx * 0.25 * h_span * s, hy - 0.05 * s, hz + 0.60 * s), 0.008 * s, 0.008 * s, hw),
        ], color=c_horn, n_sides=10, smooth=True)
        mb.add_wedge((sx * 0.038 * s, hy - 0.126 * s, hz + 0.055 * s), (0.018 * s, 0.018 * s, 0.052 * s), taper_top=(0.18, 0.18), color=c_fang, weights=hw, smooth=False)

    # Muscular clawed arms & cloven-hoof legs
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha, th, sh, ft = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}", f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        mb.add_lobe((sx * 0.28 * s, hy, 1.40 * s), (0.132 * s, 0.125 * s, 0.120 * s), c_red_d, {"Chest": 0.4, ua: 0.6}, subdiv=2, smooth=True)
        mb.add_limb([
            ((sx * 0.27 * s, hy, 1.40 * s),           0.108 * s, 0.108 * s, {"Chest": 0.3, ua: 0.7}),
            ((sx * 0.305 * s, hy + 0.015 * s, 1.12 * s), 0.088 * s, 0.088 * s, {ua: 0.5, fa: 0.5}),
            ((sx * 0.315 * s, hy - 0.02 * s, 0.87 * s), 0.078 * s, 0.078 * s, {fa: 0.8, ha: 0.2}),
            ((sx * 0.315 * s, hy - 0.05 * s, 0.77 * s), 0.072 * s, 0.078 * s, {ha: 1.0}),
        ], color=c_red, n_sides=10, smooth=True)
        for oy in (-0.03, 0.0, 0.03):
            mb.add_wedge((sx * 0.315 * s, hy - (0.06 + oy) * s, 0.68 * s), (0.016 * s, 0.022 * s, 0.10 * s), taper_top=(0.15, 0.15), color=c_horn, weights={ha: 1.0}, rot_euler=(math.radians(170), 0, 0), smooth=False)
        mb.add_limb([((sx * 0.11 * s, 0.0, 0.86 * s), 0.110 * s, 0.114 * s, {th: 1.0}), ((sx * 0.11 * s, -0.02 * s, 0.46 * s), 0.084 * s, 0.088 * s, {th: 0.5, sh: 0.5}), ((sx * 0.11 * s, 0.02 * s, 0.12 * s), 0.064 * s, 0.070 * s, {sh: 1.0})], color=c_red, n_sides=10, smooth=True)
        mb.add_wedge((sx * 0.11 * s, -0.04 * s, 0.055 * s), (0.118 * s, 0.185 * s, 0.11 * s), taper_top=(0.8, 0.8), color=c_horn, weights={ft: 1.0}, smooth=True)

    # Curved spade-tipped Demon Tail
    mb.add_limb([((0, 0.12 * s, 0.84 * s), 0.048 * s, 0.048 * s, {"Pelvis": 0.3, "Tail_1": 0.7}), ((0, 0.38 * s, 0.72 * s), 0.034 * s, 0.034 * s, {"Tail_1": 0.5, "Tail_2": 0.5}), ((0, 0.66 * s, 0.82 * s), 0.022 * s, 0.022 * s, {"Tail_2": 1.0})], color=c_red_d, n_sides=10, smooth=True)
    mb.add_wedge((0, 0.74 * s, 0.88 * s), (0.105 * s, 0.15 * s, 0.042 * s), taper_top=(0.2, 0.2), color=c_horn, weights={"Tail_2": 1.0}, rot_euler=(math.radians(40), 0, 0), smooth=False)

    # MASSIVE ARTICULATED BAT-LIKE DEMONIC WINGS for Greater Demon (2.6m wingspan!)
    if has_wings:
        for side, sx in (("L", 1.0), ("R", -1.0)):
            wn = f"Wing_{side}"
            ww = {wn: 1.0}
            p_root = (sx * 0.14 * s, hy + 0.15 * s, 1.36 * s)
            p_elbow = (sx * 0.52 * s, hy + 0.28 * s, 1.72 * s)
            p_tip = (sx * 0.88 * s, hy + 0.36 * s, 1.48 * s)
            p_low1 = (sx * 0.68 * s, hy + 0.32 * s, 0.98 * s)
            p_low2 = (sx * 0.36 * s, hy + 0.24 * s, 1.02 * s)
            p_base = (sx * 0.14 * s, hy + 0.16 * s, 1.08 * s)
            # Bony black wing leading arm & thumb claw
            mb.add_limb([(p_root, 0.042 * s, 0.042 * s, {"Chest": 0.3, wn: 0.7}), (p_elbow, 0.034 * s, 0.034 * s, ww), (p_tip, 0.016 * s, 0.016 * s, ww)], color=c_horn, n_sides=8, smooth=True)
            # Wing finger struts
            for p_end in (p_low1, p_low2):
                mb.add_limb([(p_elbow, 0.022 * s, 0.022 * s, ww), (p_end, 0.010 * s, 0.010 * s, ww)], color=c_horn, n_sides=6, smooth=True)
            # Thin double-sided sculpted leathery wing membrane panels
            def add_wing_panel(a, b, c):
                off = Vector((0, 0.012 * s, 0))
                pts_f = [Vector(a) - off, Vector(b) - off, Vector(c) - off]
                pts_b = [Vector(a) + off, Vector(b) + off, Vector(c) + off]
                mb.add_loft([(pts_f, ww), (pts_b, ww)], color=c_wing_mem, cap_bottom=True, cap_top=True, smooth=True)
            add_wing_panel(p_root, p_elbow, p_base)
            add_wing_panel(p_elbow, p_low2, p_base)
            add_wing_panel(p_elbow, p_low1, p_low2)
            add_wing_panel(p_elbow, p_tip, p_low1)

    mb.finalize(make_hdos_material(f"HDOS_{name}", pbr="matte"), arm_obj)

    # EMISSIVE glowing fiery golden-yellow eyes!
    mb_eye = OSRSMeshBuilder(f"{name}_Eyes")
    eye_hex = "#FFCC22" if has_wings else "#FFE838"
    for sx in (-1.0, 1.0):
        mb_eye.add_lobe((sx * 0.046 * s, hy - 0.128 * s, hz + 0.145 * s), (0.025 * s, 0.018 * s, 0.017 * s), eye_hex, hw, subdiv=2, smooth=True, ao_strength=0.02)
    mb_eye.finalize(make_hdos_material(f"HDOS_{name}_Eyes", pbr="emissive", emissive_hex=eye_hex), arm_obj)

    author_npc_4_clips(arm_obj, scale=s, attack_style="dual_claw", hunch_pitch=6.0, heavy=True, has_tail=True, has_wings=has_wings)
    return arm_obj


def build_lesser_demon_glb():
    _build_demon_common("LesserDemon", scale=1.60, c_red="#A61E1E", c_red_d="#6C1010", has_wings=False)
    out = NPC_OUT_DIR / "lesser_demon.glb"
    export_glb(out, has_rig=True, has_anims=True)
    return out


def build_greater_demon_glb():
    """NEW ICONIC F2P BOSS: Towering 3.1m Winged Wilderness Greater Demon!"""
    _build_demon_common("GreaterDemon", scale=1.76, c_red="#821418", c_red_d="#480A0E", has_wings=True)
    out = NPC_OUT_DIR / "greater_demon.glb"
    export_glb(out, has_rig=True, has_anims=True)
    return out


def build_humanoid_npc_glb(
    npc_id: str,
    skin="#DFA984",
    torso="#3064A4",
    legs="#826A4A",
    boots="#523A24",
    hair="#4E341E",
    scale=1.0,
    female=False,
    hair_style="short",
    beard=False,
    mustache=False,
    helm=None,       # ('med', hex) | ('full', hex) | ('wizard', hex, band_hex) | ('chef', hex) | ('crown', hex)
    armor=None,      # ('chain', hex) | ('plate', hex) | ('robe', hex, trim_hex, full_len) | ('apron', hex) | ('doublet', hex, trim_hex) | ('banker', collar_hex, btn_hex)
    cape=None,       # (hex, trim_hex)
    skirt_color=None,
    weapon=None,     # (wpn_kind, metal_hex, wood_hex)
    shield=None,     # (shield_kind, hex)
    scroll_prop=False,
    glow_orb_hex=None,
    attack_style="slash",
):
    """Unified HDOS smooth-shaded Humanoid NPC generator w/ separate gleaming PBR Metal & Emissive sub-meshes!"""
    clear_scene()
    s = scale
    arm_obj = create_armature(f"{npc_id}_Rig", make_human_bone_defs(scale=s, shoulder_w=(0.18 if female else 0.21)))
    colors = {"Body_Skin": skin, "Body_Torso": torso, "Body_Arms": torso, "Body_Legs": legs, "Body_Boots": boots, "Body_Hands": skin, "Body_Hair": hair}
    build_human_base_meshes(arm_obj, scale=s, female=female, tintable_mode=False, colors=colors, include_hair=False)

    mb_matte = OSRSMeshBuilder("NPC_Gear")
    mb_metal = OSRSMeshBuilder("NPC_Metal")
    mb_glow = OSRSMeshBuilder("NPC_Glow")
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz, cz = 1.51 * s, 1.22 * s

    if hair_style == "short":
        add_hair_short_geom(mb_matte, hz, s, hair, hw)
    elif hair_style == "long":
        add_hair_long_geom(mb_matte, hz, s, hair, hw)
    elif hair_style == "spiky":
        add_hair_spiky_geom(mb_matte, hz, s, hair, hw)
    elif hair_style == "tonsure":
        mb_matte.add_loft([
            {"c": (0, 0.006 * s, hz + 0.135 * s), "rx": 0.095 * s, "ry": 0.106 * s, "n": 12, "rot": math.pi / 12, "w": hw, "front_y": 0.90},
            {"c": (0, 0.006 * s, hz + 0.195 * s), "rx": 0.094 * s, "ry": 0.106 * s, "n": 12, "rot": math.pi / 12, "w": hw, "front_y": 0.90},
        ], color=hair, cap_bottom=True, cap_top=False, smooth=True)

    if beard:
        add_beard_full_geom(mb_matte, hz, s, hair, hw)
    elif mustache:
        mb_matte.add_wedge((0, -0.094 * s, hz + 0.072 * s), (0.088 * s, 0.024 * s, 0.022 * s), taper_top=(0.82, 0.8), color=hair, weights=hw, smooth=True)

    # Headgear (Metal helms & Duke crown go to mb_metal for gleaming PBR reflections!)
    if helm is not None:
        htype = helm[0]
        if htype == "med":
            add_helm_med_geom(mb_metal, hz, s, helm[1], hw)
        elif htype == "full":
            add_helm_full_geom(mb_metal, hz, s, helm[1], hw)
        elif htype == "wizard":
            add_hat_wizard_geom(mb_matte, hz, s, helm[1], helm[2], hw)
        elif htype == "chef":
            add_hat_chef_geom(mb_matte, hz, s, helm[1], hw)
        elif htype == "crown":
            c_gold = helm[1]
            mb_metal.add_loft([
                {"c": (0, 0.004 * s, hz + 0.175 * s), "rx": 0.102 * s, "ry": 0.112 * s, "n": 12, "rot": math.pi / 12, "w": hw},
                {"c": (0, 0.004 * s, hz + 0.220 * s), "rx": 0.106 * s, "ry": 0.116 * s, "n": 12, "rot": math.pi / 12, "w": hw},
            ], color=c_gold, cap_bottom=False, cap_top=False, smooth=True)
            for k in range(6):
                ang = k * math.pi / 3
                mb_metal.add_wedge((math.cos(ang) * 0.098 * s, math.sin(ang) * 0.108 * s, hz + 0.242 * s), (0.026 * s, 0.024 * s, 0.052 * s), taper_top=(0.2, 0.2), color=c_gold, weights=hw, smooth=False)

    # Armor / Robe / Apron / Sleek Fitted Banker & Guide Collar!
    if armor is not None:
        atype = armor[0]
        if atype == "chain":
            add_chainbody_geom(mb_metal, cz, s, armor[1], cw, {"UpperArm_L": 1.0}, {"UpperArm_R": 1.0})
        elif atype == "plate":
            add_platebody_geom(mb_metal, cz, s, armor[1], None, cw, {"UpperArm_L": 1.0}, {"UpperArm_R": 1.0})
        elif atype == "robe":
            add_robe_top_geom(mb_matte, cz, s, armor[1], armor[2], cw, {"UpperArm_L": 0.6, "Forearm_L": 0.4}, {"UpperArm_R": 0.6, "Forearm_R": 0.4}, full_length=armor[3])
            if npc_id == "monk":
                mb_matte.add_wedge((0, 0.115 * s, 1.43 * s), (0.24 * s, 0.10 * s, 0.12 * s), taper_top=(0.8, 0.75), color=shade_srgb(hex_to_srgb(armor[1]), 0.88), weights=cw, smooth=True)
        elif atype == "apron":
            c_ap = armor[1]
            mb_matte.add_loft([
                ([(-0.15 * s, -0.128 * s, 0.48 * s), (0.15 * s, -0.128 * s, 0.48 * s), (0.14 * s, -0.105 * s, 0.48 * s), (-0.14 * s, -0.105 * s, 0.48 * s)], {"Pelvis": 1.0}),
                ([(-0.15 * s, -0.118 * s, 0.98 * s), (0.15 * s, -0.118 * s, 0.98 * s), (0.14 * s, -0.095 * s, 0.98 * s), (-0.14 * s, -0.095 * s, 0.98 * s)], {"Spine": 1.0}),
                ([(-0.12 * s, -0.132 * s, 1.36 * s), (0.12 * s, -0.132 * s, 1.36 * s), (0.11 * s, -0.110 * s, 1.36 * s), (-0.11 * s, -0.110 * s, 1.36 * s)], cw),
            ], color=c_ap, cap_bottom=True, cap_top=True, smooth=True)
            mb_matte.add_loft([{"c": (0, 0.0, 0.98 * s), "rx": 0.164 * s, "ry": 0.110 * s, "n": 12, "w": {"Spine": 1.0}}, {"c": (0, 0.0, 1.04 * s), "rx": 0.164 * s, "ry": 0.110 * s, "n": 12, "w": {"Spine": 1.0}}], color=c_ap, cap_bottom=False, cap_top=False, smooth=True)
        elif atype == "banker":
            # FIXED (QA #149 P1): Sleek fitted flat collar ring hugging the neck cleanly — ZERO protruding chest brick!
            _, c_collar, c_btn = armor
            mb_matte.add_loft([
                {"c": (0, -0.002 * s, 1.422 * s), "rx": 0.088 * s, "ry": 0.078 * s, "n": 12, "w": cw},
                {"c": (0, -0.002 * s, 1.456 * s), "rx": 0.072 * s, "ry": 0.068 * s, "n": 12, "w": {"Chest": 0.7, "Neck": 0.3}},
            ], color=c_collar, cap_bottom=False, cap_top=False, smooth=True)
            # Gleaming brass coat buttons on mb_metal!
            for bz in (1.06, 1.16, 1.26, 1.35):
                for sx in (-0.042, 0.042):
                    mb_metal.add_lobe((sx * s, -0.126 * s, bz * s), (0.014 * s, 0.011 * s, 0.014 * s), c_btn, cw, subdiv=2, smooth=True, ao_strength=0.2)
        elif atype == "doublet":
            # Gleaming royal gold brocade trim & padded gold shoulders for Duke Horacio!
            _, c_trim = armor
            mb_metal.add_wedge((0, -0.124 * s, 1.24 * s), (0.052 * s, 0.022 * s, 0.36 * s), color=c_trim, weights=cw, smooth=False)
            mb_metal.add_loft([{"c": (0, 0.0, 0.99 * s), "rx": 0.166 * s, "ry": 0.112 * s, "n": 12, "w": {"Spine": 1.0}}, {"c": (0, 0.0, 1.06 * s), "rx": 0.166 * s, "ry": 0.112 * s, "n": 12, "w": {"Spine": 1.0}}], color=c_trim, cap_bottom=False, cap_top=False, smooth=True)
            for sx in (-1.0, 1.0):
                mb_metal.add_lobe((sx * 0.22 * s, 0.0, 1.39 * s), (0.085 * s, 0.085 * s, 0.072 * s), c_trim, cw, subdiv=2, smooth=True)

    if skirt_color is not None:
        mb_matte.add_loft([
            {"c": (0, 0.0, 0.14 * s), "rx": 0.265 * s, "ry": 0.195 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 0.25, "Thigh_L": 0.375, "Thigh_R": 0.375}},
            {"c": (0, 0.0, 0.52 * s), "rx": 0.220 * s, "ry": 0.155 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 0.55, "Thigh_L": 0.225, "Thigh_R": 0.225}},
            {"c": (0, 0.0, 0.96 * s), "rx": 0.165 * s, "ry": 0.112 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 1.0}},
        ], color=skirt_color, cap_bottom=True, cap_top=True, smooth=True)
        # Fitted curved dress collar
        mb_matte.add_loft([
            {"c": (0, -0.002 * s, 1.425 * s), "rx": 0.086 * s, "ry": 0.076 * s, "n": 12, "w": cw},
            {"c": (0, -0.002 * s, 1.454 * s), "rx": 0.070 * s, "ry": 0.064 * s, "n": 12, "w": {"Chest": 0.7, "Neck": 0.3}},
        ], color="#F0E9D8", cap_bottom=False, cap_top=False, smooth=True)

    if cape is not None:
        add_socket_attachment_to_mb(mb_matte, arm_obj, "Cape_Back", lambda m: add_cape_geom(m, (0, 0, 0), s, cape[0], cape[1]))

    if weapon is not None:
        wkind, wm_col, ww_col = weapon
        target_mb = mb_matte if wkind in ("wpn_staff", "wpn_shortbow", "wpn_longbow", "wpn_net", "wpn_rod") else mb_metal
        add_socket_attachment_to_mb(target_mb, arm_obj, "Weapon_R", lambda m: add_weapon_geom(m, wkind, (0, 0, 0), s, wm_col, ww_col, fixed_hilt=True))
        if glow_orb_hex is not None and wkind == "wpn_staff":
            # Add emissive glowing orb halo cleanly around staff crystal!
            add_socket_attachment_to_mb(mb_glow, arm_obj, "Weapon_R", lambda m: m.add_lobe((0, 0, 1.01 * s), (0.080 * s, 0.080 * s, 0.080 * s), glow_orb_hex, subdiv=2, smooth=True, ao_strength=0.05))
    elif scroll_prop:
        def build_scroll(m):
            m.add_loft([{"c": (0, 0, -0.14), "rx": 0.032, "ry": 0.032, "n": 10}, {"c": (0, 0, 0.22), "rx": 0.032, "ry": 0.032, "n": 10}], color="#EDE0BE", cap_bottom=True, cap_top=True, smooth=True)
            m.add_loft([{"c": (0, 0, 0.02), "rx": 0.036, "ry": 0.036, "n": 10}, {"c": (0, 0, 0.06), "rx": 0.036, "ry": 0.036, "n": 10}], color="#B82424", cap_bottom=False, cap_top=False, smooth=True)
        add_socket_attachment_to_mb(mb_matte, arm_obj, "Weapon_R", build_scroll)

    if shield is not None:
        skind, scol = shield
        target_mb = mb_matte if skind == "wood" else mb_metal
        add_socket_attachment_to_mb(target_mb, arm_obj, "Shield_L", lambda m: add_shield_geom(m, skind, (0, 0, 0), s, scol))

    mb_matte.finalize(make_hdos_material(f"HDOS_{npc_id}_Gear", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material(f"HDOS_{npc_id}_Metal", pbr="metal"), arm_obj)
    mb_glow.finalize(make_hdos_material(f"HDOS_{npc_id}_Glow", pbr="emissive", emissive_hex=glow_orb_hex or "#FFFFFF"), arm_obj)

    author_npc_4_clips(arm_obj, scale=s, attack_style=attack_style)
    out = NPC_OUT_DIR / f"{npc_id}.glb"
    export_glb(out, has_rig=True, has_anims=True)
    return out


# ==============================================================================
# PART 5: STRICT HDOS GLB VALIDATOR & MANIFEST GENERATOR
# ==============================================================================
TYPE_COUNT = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT2": 4, "MAT3": 9, "MAT4": 16}


def validate_glb(path: Path, expect_skin: bool, expect_clips: list, expect_meshes: list = None):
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
    for m in gltf.get("meshes", []):
        mesh_names.append(m.get("name", ""))
        for prim in m.get("primitives", []):
            attrs = prim.get("attributes", {})
            assert "POSITION" in attrs and "NORMAL" in attrs and "COLOR_0" in attrs, f"{path.name}: mesh {m.get('name')} missing required attributes"
            total_verts += accessors[attrs["POSITION"]]["count"]
            total_tris += (accessors[prim["indices"]]["count"] if "indices" in prim else accessors[attrs["POSITION"]]["count"]) // 3

    skins = gltf.get("skins", [])
    joint_names = []
    if expect_skin:
        assert len(skins) >= 1, f"{path.name}: expected rigged skin!"
        nodes = gltf.get("nodes", [])
        joint_names = [nodes[ji].get("name", "") for ji in skins[0].get("joints", [])]
        assert len(joint_names) >= 5, f"{path.name}: too few joints"

    anim_names = [a.get("name", "") for a in gltf.get("animations", [])]
    for cname in expect_clips:
        assert cname in anim_names, f"{path.name}: missing clip '{cname}'"

    if expect_meshes:
        node_names = {n.get("name", "") for n in gltf.get("nodes", [])} | set(mesh_names)
        for em in expect_meshes:
            assert em in node_names, f"{path.name}: missing expected mesh '{em}'"

    return {
        "file": str(path.relative_to(REPO_ROOT / "public")),
        "bytes": len(data),
        "tris": total_tris,
        "verts": total_verts,
        "joints": joint_names,
        "clips": anim_names,
        "meshes": mesh_names,
    }


def build_all():
    CHAR_OUT_DIR.mkdir(parents=True, exist_ok=True)
    NPC_OUT_DIR.mkdir(parents=True, exist_ok=True)

    manifest = {
        "version": 2,
        "style": "HDOS (2008-2010 Smooth-Shaded PBR + Gleaming Metal)",
        "fps": FPS,
        "tickFrames": TICK_FRAMES,
        "worldScale": "1 OSRS tile = 1.0m, human height = 1.75m, glTF +Y up / +Z forward / +X left",
        "materialConvention": {
            "vertexColors": "COLOR_0 sRGB (BYTE_COLOR CORNER)",
            "threeMaterial": "MeshStandardMaterial({ vertexColors: true }) preserving GLTF metalness/roughness/emissive & smooth normals",
            "metalPbr": {"metalness": 0.72, "roughness": 0.28},
            "mattePbr": {"metalness": 0.0, "roughness": 0.84},
            "makeoverRecolorNote": "Body_* sub-meshes have neutral shaded COLOR_0 + default Bob baseColorFactor; set material.color.setHex(...) to recolor cleanly.",
        },
        "humanBase": {},
        "equipmentPack": {},
        "npcs": {},
    }

    if "--equip-only" in sys.argv:
        print("=== Building HDOS Equipment & Appearance Pack ONLY (equipment_pack.glb, 53 meshes) ===")
        eq_path, equip_meta = build_equipment_pack_glb()
        eq_names = [e["name"] for e in equip_meta]
        eq_stats = validate_glb(eq_path, expect_skin=False, expect_clips=[], expect_meshes=eq_names)
        manifest_path = CHAR_OUT_DIR / "manifest.json"
        if manifest_path.exists():
            existing = json.loads(manifest_path.read_text(encoding="utf-8"))
            existing["equipmentPack"] = {
                "path": "/" + eq_stats["file"],
                "bytes": eq_stats["bytes"],
                "totalTris": eq_stats["tris"],
                "count": len(equip_meta),
                "items": {e["name"]: {"socket": e["socket"], "tintable": e["tintable"], "pbr": e["pbr"], "tris": e["tris"]} for e in equip_meta},
            }
            manifest_path.write_text(json.dumps(existing, indent=2) + "\n", encoding="utf-8")
        print(f"  OK equipment_pack.glb: {len(equip_meta)} items, {eq_stats['tris']} total tris, {eq_stats['bytes']//1024} KB")
        return

    print("=== 1/3 Building AAA HDOS Smooth Rigged Humanoid (human_base.glb, 25 bones, 24 skinned meshes, 47 BEZIER clips) ===")
    hb_path, clips_meta = build_human_base_glb()
    expected_29 = [c["name"] for c in clips_meta]
    makeover_meshes = ["Body_Skin", "Body_Torso", "Body_Arms", "Body_Legs", "Body_Boots", "Body_Hands", "Body_Hair"]
    hb_stats = validate_glb(
        hb_path, expect_skin=True, expect_clips=expected_29,
        expect_meshes=makeover_meshes + WEARABLE_MESH_NAMES,
    )
    for b in HUMAN_BONES:
        assert b in hb_stats["joints"], f"human_base.glb missing bone {b}"
    manifest["humanBase"] = {
        "path": "/" + hb_stats["file"],
        "bytes": hb_stats["bytes"],
        "tris": hb_stats["tris"],
        "bones": HUMAN_BONES,
        "socketBones": {"head": "Head", "chest": "Chest", "pelvis": "Pelvis", "weapon": "Weapon_R", "shield": "Shield_L", "cape": "Cape_Back"},
        "makeoverMeshes": makeover_meshes,
        "wearableMeshes": WEARABLE_MESH_NAMES,
        "defaultColors": BOB_DEFAULTS,
        "clips": clips_meta,
    }
    print(f"  OK human_base.glb: {hb_stats['tris']} tris, {len(hb_stats['meshes'])} meshes, {len(hb_stats['joints'])} bones, {len(hb_stats['clips'])} clips, {hb_stats['bytes']//1024} KB")

    if "--human-only" in sys.argv:
        manifest_path = CHAR_OUT_DIR / "manifest.json"
        if manifest_path.exists():
            existing = json.loads(manifest_path.read_text(encoding="utf-8"))
            existing["humanBase"] = manifest["humanBase"]
            manifest_path.write_text(json.dumps(existing, indent=2) + "\n", encoding="utf-8")
        print(f"=== HUMAN-ONLY REBUILD COMPLETE! ({hb_path}) ===")
        return

    if "--wave14-only" in sys.argv:
        p = build_goblin_lvl5_glb()
        st = validate_glb(p, expect_skin=True, expect_clips=["idle", "walk", "attack", "death"])
        print(f"  OK goblin_lvl5   .glb: {st['tris']:4d} tris, {len(st['joints']):2d} bones, {len(st['clips'])} clips, {st['bytes']//1024:3d} KB")
        manifest_path = CHAR_OUT_DIR / "manifest.json"
        if manifest_path.exists():
            existing = json.loads(manifest_path.read_text(encoding="utf-8"))
            existing["humanBase"] = manifest["humanBase"]
            existing.setdefault("npcs", {})["goblin_lvl5"] = {
                "path": "/" + st["file"],
                "bytes": st["bytes"],
                "tris": st["tris"],
                "bones": st["joints"],
                "clips": st["clips"],
            }
            manifest_path.write_text(json.dumps(existing, indent=2) + "\n", encoding="utf-8")
        print(f"=== WAVE 14 REBUILD COMPLETE! ({hb_path}, {p}) ===")
        return

    print("=== 2/3 Building AAA HDOS Equipment & Appearance Pack (equipment_pack.glb, 67 meshes) ===")
    eq_path, equip_meta = build_equipment_pack_glb()
    eq_names = [e["name"] for e in equip_meta]
    eq_stats = validate_glb(eq_path, expect_skin=False, expect_clips=[], expect_meshes=eq_names)
    manifest["equipmentPack"] = {
        "path": "/" + eq_stats["file"],
        "bytes": eq_stats["bytes"],
        "totalTris": eq_stats["tris"],
        "count": len(equip_meta),
        "items": {e["name"]: {"socket": e["socket"], "tintable": e["tintable"], "pbr": e["pbr"], "tris": e["tris"]} for e in equip_meta},
    }
    print(f"  OK equipment_pack.glb: {len(equip_meta)} items, {eq_stats['tris']} total tris, {eq_stats['bytes']//1024} KB")

    def sync_all_disk_npcs(target_manifest):
        """Scan ALL public/assets/models/npcs/*.glb on disk so pack_monsters.py NPCs NEVER drop out of manifest.json!"""
        for p in sorted(NPC_OUT_DIR.glob("*.glb")):
            nid = p.stem
            if nid not in target_manifest["npcs"]:
                st = validate_glb(p, expect_skin=True, expect_clips=["idle", "walk", "attack", "death"])
                target_manifest["npcs"][nid] = {
                    "path": "/" + st["file"],
                    "bytes": st["bytes"],
                    "tris": st["tris"],
                    "bones": st["joints"],
                    "clips": st["clips"],
                }

    if "--human-equip-only" in sys.argv or "--wave20-only" in sys.argv:
        manifest_path = CHAR_OUT_DIR / "manifest.json"
        if manifest_path.exists():
            existing = json.loads(manifest_path.read_text(encoding="utf-8"))
            manifest["npcs"] = existing.get("npcs", {})
        if "--wave20-only" in sys.argv:
            for nid, fn in (("goblin", build_goblin_glb), ("giant_rat", build_giant_rat_glb)):
                p = fn()
                st = validate_glb(p, expect_skin=True, expect_clips=["idle", "walk", "attack", "death"])
                manifest["npcs"][nid] = {
                    "path": "/" + st["file"],
                    "bytes": st["bytes"],
                    "tris": st["tris"],
                    "bones": st["joints"],
                    "clips": st["clips"],
                }
                print(f"  OK {nid:14s}.glb: {st['tris']:4d} tris, {len(st['joints']):2d} bones, {len(st['clips'])} clips, {st['bytes']//1024:3d} KB")
        sync_all_disk_npcs(manifest)
        manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        print(f"=== HUMAN + EQUIP + SYNCED MANIFEST ({len(manifest['npcs'])} NPCs) COMPLETE! ===")
        return

    print("=== 3/3 Building 23 Smooth HDOS Rigged & Animated Monsters & NPCs ===")
    npc_builders = [
        ("goblin",        build_goblin_glb),
        ("goblin_lvl5",   build_goblin_lvl5_glb),
        ("cow",           build_cow_glb),
        ("chicken",       build_chicken_glb),
        ("sheep_woolly",  lambda: build_sheep_glb(True)),
        ("sheep_sheared", lambda: build_sheep_glb(False)),
        ("giant_rat",     build_giant_rat_glb),
        ("giant_spider",  build_giant_spider_glb),
        ("scorpion",      build_scorpion_glb),
        ("skeleton",      build_skeleton_glb),
        ("guard",         lambda: build_humanoid_npc_glb(
            "guard", skin="#DCA782", torso="#646B75", legs="#524D45", boots="#45301E", hair="#442B16",
            hair_style="short", mustache=True, helm=("med", "#A46B34"), armor=("chain", "#7D8590"),
            weapon=("wpn_sword", "#96A0AC", "#644224"), shield=("wood", "#80562E"), attack_style="slash",
        )),
        ("dark_wizard",   lambda: build_humanoid_npc_glb(
            "dark_wizard", skin="#E2C8B4", torso="#22212B", legs="#181720", boots="#16151C", hair="#2E2C36",
            hair_style="short", beard=True, helm=("wizard", "#22212B", "#94222C"),
            armor=("robe", "#22212B", "#94222C", True),
            weapon=("wpn_staff", "#DC2A3E", "#4A321E"), glow_orb_hex="#FF3044", attack_style="magic",
        )),
        ("hill_giant",    build_hill_giant_glb),
        ("moss_giant",    build_moss_giant_glb),
        ("lesser_demon",  build_lesser_demon_glb),
        ("greater_demon", build_greater_demon_glb),
        ("man",           lambda: build_humanoid_npc_glb(
            "man", skin="#DCA782", torso="#3468AA", legs="#846B4A", boots="#523A24", hair="#764D2A",
            hair_style="short", mustache=True,
        )),
        ("woman",         lambda: build_humanoid_npc_glb(
            "woman", skin="#E4BA98", torso="#90343E", legs="#742630", boots="#4E3420", hair="#764D2A",
            female=True, hair_style="long", skirt_color="#90343E",
        )),
        ("banker",        lambda: build_humanoid_npc_glb(
            "banker", skin="#E4BA98", torso="#3C4252", legs="#2A2E3B", boots="#22201E", hair="#422B16",
            hair_style="short", armor=("banker", "#DDDAD2", "#E2B23E"),
        )),
        ("shopkeeper",    lambda: build_humanoid_npc_glb(
            "shopkeeper", skin="#DCA782", torso="#427B3A", legs="#66503A", boots="#4E3420", hair="#764D2A",
            hair_style="short", armor=("apron", "#ECE8DE"),
        )),
        ("monk",          lambda: build_humanoid_npc_glb(
            "monk", skin="#E4BA98", torso="#8C663F", legs="#6A4B2E", boots="#46301C", hair="#644E3C",
            hair_style="tonsure", armor=("robe", "#8C663F", "#DED0AA", True),
        )),
        ("cook",          lambda: build_humanoid_npc_glb(
            "cook", skin="#E4BA98", torso="#F5F2EA", legs="#523E2D", boots="#422D1E", hair="#4E341E",
            hair_style="short", mustache=True, helm=("chef", "#FAF7F0"), armor=("apron", "#FAF7F0"),
        )),
        ("duke",          lambda: build_humanoid_npc_glb(
            "duke", skin="#E4BA98", torso="#82284A", legs="#461C2E", boots="#342016", hair="#563922",
            scale=1.02, hair_style="short", beard=True, helm=("crown", "#ECC032"),
            armor=("doublet", "#ECC032"), cape=("#A6222E", "#ECC032"),
        )),
        ("guide",         lambda: build_humanoid_npc_glb(
            "guide", skin="#DCA782", torso="#327A8C", legs="#5A534A", boots="#4B3420", hair="#644022",
            hair_style="short", armor=("banker", "#EFE9DA", "#D8A840"), scroll_prop=True,
        )),
    ]

    for npc_id, fn in npc_builders:
        p = fn()
        st = validate_glb(p, expect_skin=True, expect_clips=["idle", "walk", "attack", "death"])
        manifest["npcs"][npc_id] = {
            "path": "/" + st["file"],
            "bytes": st["bytes"],
            "tris": st["tris"],
            "bones": st["joints"],
            "clips": st["clips"],
        }
        print(f"  OK {npc_id:14s}.glb: {st['tris']:4d} tris, {len(st['joints']):2d} bones, {len(st['clips'])} clips, {st['bytes']//1024:3d} KB")

    sync_all_disk_npcs(manifest)
    manifest_path = CHAR_OUT_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"\n=== HDOS OVERHAUL COMPLETE! Manifest written to {manifest_path} ===")
    print(f"Summary: 1 human_base ({hb_stats['tris']} tris, {len(hb_stats['clips'])} clips), "
          f"1 equipment_pack ({len(equip_meta)} meshes, {eq_stats['tris']} tris), "
          f"{len(manifest['npcs'])} total NPC/monster GLBs — ALL VALIDATED ZERO ERRORS!")


if __name__ == "__main__":
    build_all()
