#!/usr/bin/env python3
"""
Open OldRune (HDOS Studio Edition) — Shared Blender 4.5.9 LTS Sculpting,
Armature, Smooth BEZIER Animation & Strict GLB Validation Library.

Imported by all parallel Wave 21 NPC/Boss sculptor packs under `tools/blender/hdos_packs/`.

Conventions (matched 100% to engine-3d / build_characters.py / AssetLoader.ts):
  - 1 OSRS Tile = 1.0m, Human height = 1.75m, Origin (0,0,0) on ground between feet soles.
  - Blender Z-up (+Z Up, -Y Forward, +X Character Left, -X Character Right)
    -> glTF export_yup=True (+Y Up, +Z Forward, +X Character Left, -X Character Right).
  - Vertex Colors: BYTE_COLOR CORNER written via `.color_srgb` (NEVER linear `.color`).
  - Smooth Shading: organic multi-ring lofts + 38 deg BMesh crease edge-split with
    100% preserved per-vertex bone weights (<= 4 influences/vert, 0 zero-weights).
  - Animations: 30 FPS (18 frames = 600ms OSRS tick), BEZIER AUTO_CLAMPED easing,
    `export_animation_mode='ACTIONS'`, exact 4 clips: `['idle', 'walk', 'attack', 'death']`.
"""

import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import json
import math
import random
import struct
from pathlib import Path

# ==============================================================================
# PATHS & GLOBAL CONSTANTS
# ==============================================================================
PACKS_DIR = Path(__file__).resolve().parent
BLENDER_TOOLS_DIR = PACKS_DIR.parent
REPO_ROOT = BLENDER_TOOLS_DIR.parent.parent
NPC_OUT_DIR = REPO_ROOT / "public" / "assets" / "models" / "npcs"

FPS = 30
TICK_FRAMES = 18  # 600ms OSRS tick @ 30 FPS
CREASE_ANGLE_DEG = 38.0
REQUIRED_CLIPS = ("idle", "walk", "attack", "death")
REQUIRED_CLIPS_SORTED = ("attack", "death", "idle", "walk")

UPRIGHT_BONES = {
    "Root",
    "Pelvis",
    "Spine",
    "Spine_1",
    "Spine_2",
    "Chest",
    "Neck",
    "Neck_1",
    "Neck_2",
    "Head",
    "Head_L",
    "Head_R",
    "Cape_Back",
    "Cape_Mid",
    "Cape_Hem",
}

# ==============================================================================
# COLOR & HDOS PBR MATERIAL HELPERS (Blender 4.5.9 LTS)
# ==============================================================================
def hex_to_srgb(h: str):
    h = h.lstrip("#")
    return (
        int(h[0:2], 16) / 255.0,
        int(h[2:4], 16) / 255.0,
        int(h[4:6], 16) / 255.0,
    )


def srgb_ch_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear(h: str):
    r, g, b = hex_to_srgb(h)
    return (srgb_ch_to_linear(r), srgb_ch_to_linear(g), srgb_ch_to_linear(b), 1.0)


def clamp01(v: float) -> float:
    return 0.0 if v < 0.0 else (1.0 if v > 1.0 else v)


def to_srgb(color):
    return hex_to_srgb(color) if isinstance(color, str) else (float(color[0]), float(color[1]), float(color[2]))


def shade_srgb(rgb, factor: float):
    c = to_srgb(rgb)
    return (clamp01(c[0] * factor), clamp01(c[1] * factor), clamp01(c[2] * factor))


def lerp_srgb(c0, c1, t: float):
    a = to_srgb(c0)
    b = to_srgb(c1)
    t = clamp01(t)
    return (
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
    )


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.render.fps_base = 1.0


def _set_bsdf(bsdf, name: str, value):
    inp = bsdf.inputs.get(name)
    if inp is not None:
        inp.default_value = value


def make_hdos_material(
    name: str,
    pbr: str = "matte",
    emissive_hex: str = None,
    emissive_strength: float = 1.75,
    alpha: float = None,
):
    """
    Create HDOS studio PBR vertex-colored material for Blender 4.5.9 LTS & @pixi/3d.

    Supported `pbr` presets:
      - 'matte':     skin, cloth, leather, wood (metallic 0.00, roughness 0.84)
      - 'metal':     steel, iron, gleaming plate armor (metallic 0.78, roughness 0.26)
      - 'gold':      gilded trim, crowns, royal crests (metallic 0.84, roughness 0.22)
      - 'scales':    reptilian / dragon hide (metallic 0.06, roughness 0.48)
      - 'amphibian': wet swamp frog / toad hide (metallic 0.04, roughness 0.40)
      - 'fur':       soft directional wool / fur / mane sheen (metallic 0.00, roughness 0.90)
      - 'chitin':    glossy dark insect / spider / scorpion carapace (metallic 0.14, roughness 0.28)
      - 'stone':     matte rough granite / gargoyle / rock (metallic 0.00, roughness 0.92)
      - 'ice':       translucent / glossy frost crystal (metallic 0.08, roughness 0.16)
      - 'emissive':  glowing eyes, magic runes, dragonfire (emission strength 1.75)
      - 'spectral':  ethereal ghostly sheen & soft glow (roughness 0.32, emission 0.55)
    """
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")

    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"
    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])

    if pbr == "metal":
        _set_bsdf(bsdf, "Metallic", 0.78)
        _set_bsdf(bsdf, "Roughness", 0.26)
        _set_bsdf(bsdf, "Specular IOR Level", 0.55)
    elif pbr == "gold":
        _set_bsdf(bsdf, "Metallic", 0.84)
        _set_bsdf(bsdf, "Roughness", 0.22)
        _set_bsdf(bsdf, "Specular IOR Level", 0.55)
    elif pbr == "scales":
        _set_bsdf(bsdf, "Metallic", 0.06)
        _set_bsdf(bsdf, "Roughness", 0.48)
        _set_bsdf(bsdf, "Specular IOR Level", 0.48)
    elif pbr == "amphibian":
        _set_bsdf(bsdf, "Metallic", 0.04)
        _set_bsdf(bsdf, "Roughness", 0.40)
        _set_bsdf(bsdf, "Specular IOR Level", 0.52)
    elif pbr == "fur":
        _set_bsdf(bsdf, "Metallic", 0.00)
        _set_bsdf(bsdf, "Roughness", 0.90)
        _set_bsdf(bsdf, "Specular IOR Level", 0.28)
        _set_bsdf(bsdf, "Sheen Weight", 0.65)
        _set_bsdf(bsdf, "Sheen Roughness", 0.55)
    elif pbr == "chitin":
        _set_bsdf(bsdf, "Metallic", 0.14)
        _set_bsdf(bsdf, "Roughness", 0.28)
        _set_bsdf(bsdf, "Specular IOR Level", 0.60)
        _set_bsdf(bsdf, "Coat Weight", 0.25)
        _set_bsdf(bsdf, "Coat Roughness", 0.20)
    elif pbr == "stone":
        _set_bsdf(bsdf, "Metallic", 0.00)
        _set_bsdf(bsdf, "Roughness", 0.92)
        _set_bsdf(bsdf, "Specular IOR Level", 0.25)
    elif pbr == "ice":
        _set_bsdf(bsdf, "Metallic", 0.08)
        _set_bsdf(bsdf, "Roughness", 0.16)
        _set_bsdf(bsdf, "Specular IOR Level", 0.68)
        _set_bsdf(bsdf, "Coat Weight", 0.55)
        _set_bsdf(bsdf, "Coat Roughness", 0.12)
        _set_bsdf(bsdf, "Emission Strength", 0.10 if emissive_hex is None else emissive_strength)
        if emissive_hex is not None:
            _set_bsdf(bsdf, "Emission Color", hex_to_linear(emissive_hex))
        else:
            nt.links.new(vc.outputs["Color"], bsdf.inputs["Emission Color"])
        if alpha is not None and alpha < 0.99:
            _set_bsdf(bsdf, "Alpha", float(alpha))
    elif pbr == "spectral":
        _set_bsdf(bsdf, "Metallic", 0.00)
        _set_bsdf(bsdf, "Roughness", 0.32)
        _set_bsdf(bsdf, "Specular IOR Level", 0.42)
        _set_bsdf(bsdf, "Emission Strength", 0.55 if emissive_strength == 1.75 else emissive_strength)
        if emissive_hex is not None:
            _set_bsdf(bsdf, "Emission Color", hex_to_linear(emissive_hex))
        else:
            nt.links.new(vc.outputs["Color"], bsdf.inputs["Emission Color"])
        if alpha is not None and alpha < 0.99:
            _set_bsdf(bsdf, "Alpha", float(alpha))
    elif pbr == "emissive":
        _set_bsdf(bsdf, "Metallic", 0.00)
        _set_bsdf(bsdf, "Roughness", 0.30)
        _set_bsdf(bsdf, "Specular IOR Level", 0.40)
        _set_bsdf(bsdf, "Emission Strength", emissive_strength)
        if emissive_hex is not None:
            _set_bsdf(bsdf, "Emission Color", hex_to_linear(emissive_hex))
        else:
            nt.links.new(vc.outputs["Color"], bsdf.inputs["Emission Color"])
    else:  # matte
        _set_bsdf(bsdf, "Metallic", 0.00)
        _set_bsdf(bsdf, "Roughness", 0.84)
        _set_bsdf(bsdf, "Specular IOR Level", 0.35)

    if alpha is not None and alpha < 0.99 and pbr not in ("ice", "spectral"):
        _set_bsdf(bsdf, "Alpha", float(alpha))

    return mat


def export_glb(filepath: Path):
    filepath = Path(filepath)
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
# HDOS STUDIO SCULPTING ENGINE (HdosMeshBuilder)
# ==============================================================================
class HdosMeshBuilder:
    """
    Studio-grade HDOS BMesh sculptor:
      - Full superset of MonsterMeshBuilder (`add_loft`, `add_limb`, `add_lobe`, `add_wedge`,
        `add_diamond_blade`, `add_thick_sheet`, `add_quad_patch`, `finalize`)
      - Expanded sculpting primitives: `add_cone`, `add_ring`, `add_horn`, `add_blade`,
        `add_shield`, `add_wing`, `add_cape`, `add_armor_plate`, `add_fur_tuft`, `add_box`
      - 38 deg BMesh crease edge-split preserving 100% of bone weights via custom int layer
      - Strict <= 4 bone influences per vertex (top-4 normalized, zero unweighted vertices)
      - Multi-tone vertex AO + vertical top/bottom shading gradient written via `.color_srgb`
    """

    def __init__(self, name: str):
        self.name = name
        self.bm = bmesh.new()
        self.face_colors = {}      # BMFace -> (r, g, b) sRGB
        self.face_shade_mode = {}  # BMFace -> float AO strength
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
        if len(verts) < 3:
            return None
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
        self.face_colors[f] = to_srgb(color_srgb)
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
        rgb_default = to_srgb(color)
        rgb_alt = to_srgb(checkered_color) if checkered_color else None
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
                flute = r.get("flute_amp", 0.0)
                flute_freq = r.get("flute_freq", n // 2)
                pts = []
                for i in range(n):
                    a = rot + (2.0 * math.pi * i / n)
                    ca = math.cos(a)
                    sa = math.sin(a)
                    mod = 1.0 + flute * math.cos(a * flute_freq) if flute != 0.0 else 1.0
                    lx = ca * rx * mod
                    ly = sa * ry * mod * (fy if sa < 0 else by)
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
                seg_rgb = to_srgb(ring_colors[ri])
            elif bottom_color is not None and top_color is not None and n_rings > 2:
                seg_rgb = lerp_srgb(bottom_color, top_color, ri / max(1, n_rings - 2))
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
                            self.face_colors[f] = to_srgb(override)
                    created.append(f)

        if cap_bottom and len(bm_rings[0]) >= 3:
            bc = to_srgb(bottom_color) if bottom_color is not None else rgb_default
            rev = list(reversed(bm_rings[0]))
            for i in range(1, len(rev) - 1):
                f = self._add_face([rev[0], rev[i], rev[i + 1]], bc, ao_strength, smooth=False)
                if f:
                    created.append(f)
        if cap_top and len(bm_rings[-1]) >= 3:
            tc = to_srgb(top_color) if top_color is not None else rgb_default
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
            rings,
            color=color,
            cap_bottom=cap_start,
            cap_top=cap_end,
            smooth=smooth,
            ao_strength=ao_strength,
            ring_colors=ring_colors,
            checkered_color=checkered_color,
            color_fn=color_fn,
        )

    def add_lobe(
        self,
        center,
        radii,
        color,
        weights=None,
        subdiv=2,
        jitter=0.0,
        seed=0,
        smooth=True,
        ao_strength=1.0,
        rot_euler=(0.0, 0.0, 0.0),
        color_fn=None,
    ):
        rgb = to_srgb(color)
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
                co *= 1.0 + rng.uniform(-jitter, jitter)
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
                        self.face_colors[f] = to_srgb(ov)
                faces.append(f)
        tmp.free()
        self._ensure_outward(faces, c)
        return faces

    def add_wedge(
        self,
        center,
        dims,
        taper_top=(0.6, 0.6),
        color="#FFFFFF",
        weights=None,
        rot_euler=(0.0, 0.0, 0.0),
        smooth=False,
        ao_strength=1.0,
    ):
        rgb = to_srgb(color)
        dx, dy, dz = dims[0] * 0.5, dims[1] * 0.5, dims[2] * 0.5
        tx, ty = taper_top
        rmat = Euler(rot_euler, "XYZ").to_matrix()
        c = Vector(center)
        local_bot = [(-dx, -dy, -dz), (dx, -dy, -dz), (dx, dy, -dz), (-dx, dy, -dz)]
        local_top = [
            (-dx * tx, -dy * ty, dz),
            (dx * tx, -dy * ty, dz),
            (dx * tx, dy * ty, dz),
            (-dx * tx, dy * ty, dz),
        ]
        bot = [rmat @ Vector(p) + c for p in local_bot]
        top = [rmat @ Vector(p) + c for p in local_top]
        return self.add_loft([(bot, weights), (top, weights)], rgb, True, True, smooth, ao_strength)

    def add_box(
        self,
        center,
        dims,
        color="#FFFFFF",
        bevel=0.0,
        weights=None,
        rot_euler=(0.0, 0.0, 0.0),
        smooth=False,
        ao_strength=1.0,
    ):
        """Clean crisp or softly beveled box (buckles, satchels, gauntlets, stone blocks)."""
        dx, dy, dz = dims[0] * 0.5, dims[1] * 0.5, dims[2] * 0.5
        b = max(0.0, min(bevel, min(dx, dy, dz) * 0.42))
        if b <= 1e-5:
            return self.add_wedge(
                center=center,
                dims=dims,
                taper_top=(1.0, 1.0),
                color=color,
                weights=weights,
                rot_euler=rot_euler,
                smooth=smooth,
                ao_strength=ao_strength,
            )
        rmat = Euler(rot_euler, "XYZ").to_matrix()
        c = Vector(center)
        ix, iy = dx - b, dy - b

        def _ring(sx, sy, z):
            pts = [
                (-sx, -sy, z),
                (sx, -sy, z),
                (sx, sy, z),
                (-sx, sy, z),
            ]
            return ([rmat @ Vector(p) + c for p in pts], weights)

        rings = [
            _ring(ix, iy, -dz),
            _ring(dx, dy, -dz + b),
            _ring(dx, dy, dz - b),
            _ring(ix, iy, dz),
        ]
        return self.add_loft(rings, color=color, cap_bottom=True, cap_top=True, smooth=smooth, ao_strength=ao_strength)

    def add_cone(
        self,
        base_center,
        radius_bottom: float,
        radius_top: float,
        height: float,
        color="#FFFFFF",
        n_sides: int = 10,
        weights=None,
        rot_euler=(0.0, 0.0, 0.0),
        smooth: bool = True,
        ao_strength: float = 1.0,
        top_color=None,
        bottom_color=None,
        cap_bottom: bool = True,
    ):
        """Tapered cone / frustum / spike / beak / wizard hat."""
        rmat = Euler(rot_euler, "XYZ").to_matrix()
        c = Vector(base_center)
        rgb = to_srgb(color)
        bc = to_srgb(bottom_color) if bottom_color is not None else rgb
        tc = to_srgb(top_color) if top_color is not None else rgb
        if radius_top <= 1e-4:
            base_verts = []
            for i in range(n_sides):
                a = 2.0 * math.pi * i / n_sides
                p = rmat @ Vector((math.cos(a) * radius_bottom, math.sin(a) * radius_bottom, 0.0)) + c
                base_verts.append(self._add_vert(p, weights))
            apex = self._add_vert(rmat @ Vector((0.0, 0.0, height)) + c, weights)
            faces = []
            side_col = lerp_srgb(bc, tc, 0.5)
            for i in range(n_sides):
                j = (i + 1) % n_sides
                f = self._add_face([base_verts[i], base_verts[j], apex], side_col, ao_strength, smooth)
                if f:
                    faces.append(f)
            if cap_bottom:
                rev = list(reversed(base_verts))
                for i in range(1, len(rev) - 1):
                    f = self._add_face([rev[0], rev[i], rev[i + 1]], bc, ao_strength, smooth=False)
                    if f:
                        faces.append(f)
            self._ensure_outward(faces, rmat @ Vector((0.0, 0.0, height * 0.35)) + c)
            return faces
        ring0 = [
            rmat @ Vector((math.cos(2.0 * math.pi * i / n_sides) * radius_bottom,
                           math.sin(2.0 * math.pi * i / n_sides) * radius_bottom, 0.0)) + c
            for i in range(n_sides)
        ]
        ring1 = [
            rmat @ Vector((math.cos(2.0 * math.pi * i / n_sides) * radius_top,
                           math.sin(2.0 * math.pi * i / n_sides) * radius_top, height)) + c
            for i in range(n_sides)
        ]
        created, _ = self.add_loft(
            [(ring0, weights), (ring1, weights)],
            color=rgb,
            cap_bottom=cap_bottom,
            cap_top=True,
            smooth=smooth,
            ao_strength=ao_strength,
            top_color=tc,
            bottom_color=bc,
        )
        return created

    def add_ring(
        self,
        center,
        major_radius: float,
        minor_radius: float,
        color="#D4AF37",
        major_seg: int = 14,
        minor_seg: int = 8,
        weights=None,
        rot_euler=(0.0, 0.0, 0.0),
        smooth: bool = True,
        ao_strength: float = 1.0,
    ):
        """Torus ring (collars, crowns, belts, bracers, bracelets, eye rims)."""
        rmat = Euler(rot_euler, "XYZ").to_matrix()
        c = Vector(center)
        rgb = to_srgb(color)
        rings = []
        for i in range(major_seg):
            theta = 2.0 * math.pi * i / major_seg
            ct, st = math.cos(theta), math.sin(theta)
            tube = []
            for j in range(minor_seg):
                phi = 2.0 * math.pi * j / minor_seg
                cp, sp = math.cos(phi), math.sin(phi)
                r = major_radius + minor_radius * cp
                p_loc = Vector((r * ct, r * st, minor_radius * sp))
                tube.append(self._add_vert(rmat @ p_loc + c, weights))
            rings.append(tube)
        faces = []
        for i in range(major_seg):
            ni = (i + 1) % major_seg
            r0, r1 = rings[i], rings[ni]
            for j in range(minor_seg):
                nj = (j + 1) % minor_seg
                f = self._add_face([r0[j], r1[j], r1[nj], r0[nj]], rgb, ao_strength, smooth)
                if f:
                    faces.append(f)
        if faces:
            bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        return faces

    def add_horn(
        self,
        points_radii,
        color="#DDD4C2",
        tip_color=None,
        n_sides: int = 8,
        weights=None,
        smooth: bool = True,
        ao_strength: float = 1.0,
    ):
        """
        Curved, smoothly tapered horn / fang / tusk / claw with apex closure & root-to-tip gradient.
        points_radii: list of (pos_3tuple, radius) OR (pos_3tuple, rx, ry) OR (pos_3tuple, rx, ry, weights)
        """
        if len(points_radii) < 2:
            return []
        norm_pts = []
        for item in points_radii:
            if len(item) == 2:
                pos, rad = item
                norm_pts.append((pos, rad, rad, weights))
            elif len(item) == 3:
                pos, rx, ry = item
                norm_pts.append((pos, rx, ry, weights))
            else:
                norm_pts.append(item)

        c0 = to_srgb(color)
        c1 = to_srgb(tip_color) if tip_color is not None else shade_srgb(c0, 0.58)
        n_seg = len(norm_pts) - 1
        seg_colors = [lerp_srgb(c0, c1, i / max(1, n_seg)) for i in range(n_seg)]

        # If final radius is near zero, close smoothly to a sharp tip vertex
        tip_pos, tip_rx, tip_ry, tip_w = norm_pts[-1]
        if max(tip_rx, tip_ry) <= 0.004 and len(norm_pts) >= 3:
            body_pts = norm_pts[:-1]
            created, bm_rings = self.add_limb(
                body_pts,
                color=c0,
                n_sides=n_sides,
                cap_start=True,
                cap_end=False,
                smooth=smooth,
                ao_strength=ao_strength,
                ring_colors=seg_colors[:-1],
            )
            apex = self._add_vert(tip_pos, tip_w)
            last_ring = bm_rings[-1]
            for i in range(len(last_ring)):
                j = (i + 1) % len(last_ring)
                f = self._add_face([last_ring[i], last_ring[j], apex], c1, ao_strength, smooth)
                if f:
                    created.append(f)
            mid_c = sum((Vector(p[0]) for p in norm_pts), Vector()) / len(norm_pts)
            self._ensure_outward(created, mid_c)
            return created

        created, _ = self.add_limb(
            norm_pts,
            color=c0,
            n_sides=n_sides,
            cap_start=True,
            cap_end=True,
            smooth=smooth,
            ao_strength=ao_strength,
            ring_colors=seg_colors,
        )
        return created

    def add_diamond_blade(self, sections, color_edge, color_spine=None, weights=None, ao_strength=1.0, curved_tip=0.0):
        rgb_e = to_srgb(color_edge)
        rgb_s = to_srgb(color_spine) if color_spine else shade_srgb(rgb_e, 0.86)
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
            tip_v = self._add_vert((top_c.x, top_c.y - 0.008 - curved_tip, top_c.z + 0.048), weights)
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

    def add_blade(self, sections, color_edge, color_spine=None, weights=None, ao_strength=1.0, curved_tip=0.0):
        """Sculpted beveled sword/scimitar/axe/spear blade."""
        return self.add_diamond_blade(
            sections=sections,
            color_edge=color_edge,
            color_spine=color_spine,
            weights=weights,
            ao_strength=ao_strength,
            curved_tip=curved_tip,
        )

    def add_shield(
        self,
        center,
        width: float = 0.44,
        height: float = 0.56,
        thickness: float = 0.036,
        color_face="#7E8690",
        color_rim=None,
        color_boss=None,
        style: str = "kite",
        weights=None,
        rot_euler=(0.0, 0.0, 0.0),
        ao_strength: float = 1.0,
    ):
        """Curved heraldic shield (kite, round, square, tower) with outer rim & boss."""
        rmat = Euler(rot_euler, "XYZ").to_matrix()
        c = Vector(center)
        hw, hh = width * 0.5, height * 0.5
        rim_col = color_rim if color_rim is not None else shade_srgb(color_face, 0.72)
        boss_col = color_boss if color_boss is not None else rim_col

        if style == "round":
            n = 12
            outline = [
                (math.cos(2.0 * math.pi * i / n) * hw, math.sin(2.0 * math.pi * i / n) * hh)
                for i in range(n)
            ]
        elif style in ("square", "tower"):
            outline = [
                (-hw, hh),
                (hw, hh),
                (hw * 0.96, -hh),
                (-hw * 0.96, -hh),
            ]
        else:  # kite
            outline = [
                (-hw * 0.88, hh),
                (0.0, hh * 1.04),
                (hw * 0.88, hh),
                (hw, hh * 0.25),
                (hw * 0.68, -hh * 0.48),
                (0.0, -hh),
                (-hw * 0.68, -hh * 0.48),
                (-hw, hh * 0.25),
            ]

        def _curve_pt(lx, lz, dy_off):
            # Subtle convex bow forward (-Y in Blender)
            bow = -0.055 * width * (1.0 - min(1.0, (lx / max(1e-4, hw)) ** 2))
            return rmat @ Vector((lx, bow + dy_off, lz)) + c

        poly = [(_curve_pt(lx, lz, 0.0), weights) for lx, lz in outline]
        nh = rmat @ Vector((0.0, -1.0, 0.0))
        faces = list(
            self.add_thick_sheet(
                poly,
                thickness=thickness,
                normal_hint=nh,
                color_front=color_face,
                color_back=shade_srgb(color_face, 0.65),
                smooth=False,
                ao_strength=ao_strength,
            )
        )
        # Raised outer rim trim along front perimeter
        rim_pts = [(_curve_pt(lx * 0.98, lz * 0.98, -thickness * 0.62), thickness * 0.45, thickness * 0.45, weights) for lx, lz in outline]
        rim_pts.append(rim_pts[0])
        rf, _ = self.add_limb(rim_pts, color=rim_col, n_sides=6, cap_start=False, cap_end=False, smooth=False, ao_strength=ao_strength)
        faces.extend(rf)
        # Central shield boss
        boss_pos = _curve_pt(0.0, hh * 0.08, -thickness * 0.72)
        faces.extend(
            self.add_lobe(
                center=boss_pos,
                radii=(width * 0.16, thickness * 0.95, height * 0.14),
                color=boss_col,
                weights=weights,
                subdiv=1,
                rot_euler=rot_euler,
                smooth=True,
                ao_strength=ao_strength,
            )
        )
        return faces

    def add_wing(
        self,
        origin,
        side: float = 1.0,
        span: float = 1.4,
        chord: float = 0.75,
        membrane_color="#2E5E36",
        bone_color=None,
        weights_root=None,
        weights_mid=None,
        weights_tip=None,
        style: str = "bat",
        ao_strength: float = 1.0,
    ):
        """
        Articulated dragon / demon / bat / feathered wing (`side = +1.0` left, `-1.0` right)
        with leading arm spar, radiating finger ribs, and solid closed membrane panels.
        """
        o = Vector(origin)
        w0 = weights_root
        w1 = weights_mid if weights_mid is not None else w0
        w2 = weights_tip if weights_tip is not None else w1
        bcol = bone_color if bone_color is not None else shade_srgb(membrane_color, 0.68)

        p_root = o
        p_elbow = o + Vector((side * span * 0.34, chord * 0.18, span * 0.24))
        p_wrist = o + Vector((side * span * 0.68, -chord * 0.04, span * 0.44))
        p_tip = o + Vector((side * span * 1.02, chord * 0.22, span * 0.22))

        faces = []
        # Leading structural wing arm
        r_arm = max(0.018, span * 0.032)
        arm_faces, _ = self.add_limb(
            [
                (p_root, r_arm * 1.25, r_arm * 1.25, w0),
                (p_elbow, r_arm * 1.0, r_arm * 1.0, w1),
                (p_wrist, r_arm * 0.85, r_arm * 0.85, w1),
                (p_tip, r_arm * 0.35, r_arm * 0.35, w2),
            ],
            color=bcol,
            n_sides=8,
            smooth=True,
            ao_strength=ao_strength,
        )
        faces.extend(arm_faces)

        # Radiating trailing finger ribs & membrane webs
        p_tail0 = o + Vector((side * span * 0.08, chord * 0.44, -chord * 0.56))
        p_f1 = o + Vector((side * span * 0.44, chord * 0.50, -chord * 0.44))
        p_f2 = o + Vector((side * span * 0.76, chord * 0.46, -chord * 0.24))
        p_f3 = o + Vector((side * span * 0.96, chord * 0.36, -chord * 0.04))

        if style == "feathered":
            p_f1.z -= chord * 0.06
            p_f2.z -= chord * 0.04
        else:
            for rib_end, rw in ((p_f1, w1), (p_f2, w2), (p_f3, w2)):
                rf, _ = self.add_limb(
                    [
                        (p_wrist, r_arm * 0.45, r_arm * 0.45, w1),
                        (rib_end, r_arm * 0.16, r_arm * 0.16, rw),
                    ],
                    color=bcol,
                    n_sides=6,
                    smooth=True,
                    ao_strength=ao_strength,
                )
                faces.extend(rf)

        nh = Vector((0.0, -1.0, 0.25)).normalized()
        thick = max(0.014, span * 0.015)
        panels = [
            [(p_root, w0), (p_elbow, w1), (p_f1, w1), (p_tail0, w0)],
            [(p_elbow, w1), (p_wrist, w1), (p_f2, w2), (p_f1, w1)],
            [(p_wrist, w1), (p_tip, w2), (p_f3, w2), (p_f2, w2)],
        ]
        for panel in panels:
            faces.extend(
                self.add_thick_sheet(
                    panel,
                    thickness=thick,
                    normal_hint=nh,
                    color_front=membrane_color,
                    color_back=shade_srgb(membrane_color, 0.82),
                    smooth=True,
                    ao_strength=ao_strength * 0.85,
                )
            )
        return faces

    def add_cape(
        self,
        origin,
        length: float = 1.02,
        width_top: float = 0.21,
        width_bot: float = 0.30,
        color="#22242C",
        inner_color=None,
        trim_color=None,
        weights_top=None,
        weights_mid=None,
        weights_hem=None,
        thickness: float = 0.024,
        flare_back: float = 0.11,
        ao_strength: float = 0.9,
    ):
        """
        Multi-segment curved solid cape with optional inner lining & border trim,
        smoothly weighted across top/mid/hem bones for zero-clipping cloth billow.
        """
        ox, oy, oz = origin
        c_out = to_srgb(color)
        c_in = to_srgb(inner_color) if inner_color is not None else shade_srgb(c_out, 0.72)
        c_trim = to_srgb(trim_color) if trim_color is not None else None
        w0 = weights_top
        w1 = weights_mid if weights_mid is not None else w0
        w2 = weights_hem if weights_hem is not None else w1

        rows = 5
        cols = 5
        grid_front = []
        grid_back = []
        for r in range(rows):
            t = r / (rows - 1)
            z = oz - length * t
            hw = width_top + (width_bot - width_top) * (t ** 0.85)
            y_base = oy + flare_back * (t ** 1.15)
            if t <= 0.35:
                w = w0
            elif t <= 0.72:
                w = w1
            else:
                w = w2
            rf = []
            rb = []
            for k in range(cols):
                u = (k / (cols - 1)) * 2.0 - 1.0
                x = ox + u * hw
                # Gentle cylindrical wrap around shoulders/back
                y_arch = y_base - 0.022 * (u * u)
                rf.append(self._add_vert((x, y_arch + thickness * 0.5, z), w))
                rb.append(self._add_vert((x, y_arch - thickness * 0.5, z), w))
            grid_front.append(rf)
            grid_back.append(rb)

        faces = []
        for r in range(rows - 1):
            for k in range(cols - 1):
                is_border = (k == 0 or k == cols - 2 or r == rows - 2)
                fc_out = c_trim if (c_trim is not None and is_border) else c_out
                f1 = self._add_face(
                    [grid_front[r][k], grid_front[r][k + 1], grid_front[r + 1][k + 1], grid_front[r + 1][k]],
                    fc_out,
                    ao_strength,
                    smooth=True,
                )
                f2 = self._add_face(
                    [grid_back[r][k + 1], grid_back[r][k], grid_back[r + 1][k], grid_back[r + 1][k + 1]],
                    c_in,
                    ao_strength,
                    smooth=True,
                )
                if f1:
                    faces.append(f1)
                if f2:
                    faces.append(f2)
        # Close top, bottom, and side seams so cape is a solid manifold
        for k in range(cols - 1):
            ft = self._add_face([grid_back[0][k], grid_back[0][k + 1], grid_front[0][k + 1], grid_front[0][k]], c_out, ao_strength, False)
            fb = self._add_face([grid_front[-1][k], grid_front[-1][k + 1], grid_back[-1][k + 1], grid_back[-1][k]], c_trim or c_out, ao_strength, False)
            if ft:
                faces.append(ft)
            if fb:
                faces.append(fb)
        for r in range(rows - 1):
            fl = self._add_face([grid_back[r][0], grid_front[r][0], grid_front[r + 1][0], grid_back[r + 1][0]], c_trim or c_out, ao_strength, False)
            fr = self._add_face([grid_front[r][-1], grid_back[r][-1], grid_back[r + 1][-1], grid_front[r + 1][-1]], c_trim or c_out, ao_strength, False)
            if fl:
                faces.append(fl)
            if fr:
                faces.append(fr)
        mid_c = Vector((ox, oy + flare_back * 0.4, oz - length * 0.5))
        self._ensure_outward(faces, mid_c)
        return faces

    def add_armor_plate(
        self,
        center,
        width: float,
        height: float,
        depth: float,
        color="#8A929C",
        trim_color=None,
        curvature: float = 0.22,
        bevel: float = 0.014,
        weights=None,
        rot_euler=(0.0, 0.0, 0.0),
        ao_strength: float = 1.0,
    ):
        """Curved, beveled armor plate (pauldrons, cuirass plates, tassets, greaves)."""
        rmat = Euler(rot_euler, "XYZ").to_matrix()
        c = Vector(center)
        hw, hh, hd = width * 0.5, height * 0.5, depth * 0.5
        cols = 5
        rows = 3
        front_g = []
        back_g = []
        for r in range(rows):
            v = (r / (rows - 1)) * 2.0 - 1.0
            z = v * hh
            row_f = []
            row_b = []
            for k in range(cols):
                u = (k / (cols - 1)) * 2.0 - 1.0
                x = u * hw
                bow = -curvature * width * (1.0 - u * u) - (bevel * 0.5 if abs(v) > 0.9 or abs(u) > 0.9 else 0.0)
                row_f.append(self._add_vert(rmat @ Vector((x, bow - hd, z)) + c, weights))
                row_b.append(self._add_vert(rmat @ Vector((x, bow + hd, z)) + c, weights))
            front_g.append(row_f)
            back_g.append(row_b)

        c_main = to_srgb(color)
        c_trim = to_srgb(trim_color) if trim_color is not None else shade_srgb(c_main, 0.82)
        faces = []
        for r in range(rows - 1):
            for k in range(cols - 1):
                f1 = self._add_face([front_g[r][k], front_g[r][k + 1], front_g[r + 1][k + 1], front_g[r + 1][k]], c_main, ao_strength, True)
                f2 = self._add_face([back_g[r][k + 1], back_g[r][k], back_g[r + 1][k], back_g[r + 1][k + 1]], shade_srgb(c_main, 0.74), ao_strength, True)
                if f1:
                    faces.append(f1)
                if f2:
                    faces.append(f2)
        for k in range(cols - 1):
            ft = self._add_face([front_g[-1][k], front_g[-1][k + 1], back_g[-1][k + 1], back_g[-1][k]], c_trim, ao_strength, False)
            fb = self._add_face([back_g[0][k], back_g[0][k + 1], front_g[0][k + 1], front_g[0][k]], c_trim, ao_strength, False)
            if ft:
                faces.append(ft)
            if fb:
                faces.append(fb)
        for r in range(rows - 1):
            fl = self._add_face([back_g[r][0], front_g[r][0], front_g[r + 1][0], back_g[r + 1][0]], c_trim, ao_strength, False)
            fr = self._add_face([front_g[r][-1], back_g[r][-1], back_g[r + 1][-1], front_g[r + 1][-1]], c_trim, ao_strength, False)
            if fl:
                faces.append(fl)
            if fr:
                faces.append(fr)
        self._ensure_outward(faces, c)
        return faces

    def add_fur_tuft(
        self,
        origin,
        direction=(0.0, 0.4, -1.0),
        length: float = 0.16,
        width: float = 0.055,
        color="#6E5238",
        tip_color=None,
        weights=None,
        ao_strength: float = 1.0,
    ):
        """Tapered organic fur / feather / mane / beard tuft with soft root-to-tip shading."""
        o = Vector(origin)
        d = Vector(direction)
        if d.length < 1e-5:
            d = Vector((0.0, 0.0, -1.0))
        d = d.normalized()
        mid = o + d * (length * 0.55)
        tip = o + d * length
        c0 = to_srgb(color)
        c1 = to_srgb(tip_color) if tip_color is not None else shade_srgb(c0, 0.78)
        return self.add_horn(
            [
                (o, width * 0.55, width * 0.38, weights),
                (mid, width * 0.42, width * 0.28, weights),
                (tip, 0.002, 0.002, weights),
            ],
            color=c0,
            tip_color=c1,
            n_sides=5,
            weights=weights,
            smooth=True,
            ao_strength=ao_strength,
        )

    def add_thick_sheet(
        self,
        poly_pts_weights,
        thickness: float,
        normal_hint,
        color_front,
        color_back=None,
        smooth=True,
        ao_strength=1.0,
    ):
        c_f = to_srgb(color_front)
        c_b = to_srgb(color_back) if color_back else shade_srgb(c_f, 0.86)
        nh = Vector(normal_hint).normalized()
        off = nh * (thickness * 0.5)
        vf = [self._add_vert(Vector(p) + off, w) for p, w in poly_pts_weights]
        vb = [self._add_vert(Vector(p) - off, w) for p, w in poly_pts_weights]
        n = len(vf)
        faces = []
        f_front = self._add_face(vf, c_f, ao_strength, smooth)
        if f_front:
            faces.append(f_front)
        f_back = self._add_face(list(reversed(vb)), c_b, ao_strength, smooth)
        if f_back:
            faces.append(f_back)
        for i in range(n):
            j = (i + 1) % n
            fe = self._add_face([vf[i], vb[i], vb[j], vf[j]], c_b, ao_strength, smooth=False)
            if fe:
                faces.append(fe)
        mid = sum((Vector(p) for p, _ in poly_pts_weights), Vector()) / max(1, n)
        self._ensure_outward(faces, mid)
        return faces

    def add_quad_patch(self, p0, p1, p2, p3, color, weights=None, ao_strength=0.15):
        rgb = to_srgb(color)
        vs = [self._add_vert(p, weights) for p in (p0, p1, p2, p3)]
        return self._add_face(vs, rgb, ao_strength, smooth=False)

    def finalize(
        self,
        material,
        arm_obj=None,
        collection=None,
        crease_angle_deg: float = CREASE_ANGLE_DEG,
        fallback_bone: str = "Root",
        ao_vertical_strength: float = 0.08,
        ao_cavity_strength: float = 0.04,
    ):
        """
        Finalize BMesh into Blender Mesh Object:
          - Triangulates N-gons preserving face colors
          - Applies 38 deg crease edge-split while preserving bone weights via `_wid_layer`
          - Enforces strict <= 4 normalized bone influences/vert (0 zero-weight vertices)
          - Writes rich multi-tone vertex AO + top/bottom gradient via `.color_srgb`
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

        # Pre-split subtle concavity metric per face for crisp HDOS crevice AO
        self.bm.normal_update()
        face_cavity = {}
        if ao_cavity_strength > 0.0:
            for f in self.bm.faces:
                concave = 0.0
                cnt = 0
                fn = f.normal
                fc = f.calc_center_median()
                for e in f.edges:
                    if len(e.link_faces) == 2:
                        other = e.link_faces[0] if e.link_faces[1] is f else e.link_faces[1]
                        to_other = other.calc_center_median() - fc
                        if to_other.dot(fn) > 0.002:
                            ang = e.calc_face_angle(0.0)
                            concave += min(1.0, ang / 1.57)
                        cnt += 1
                face_cavity[f] = (concave / max(1, cnt)) if cnt > 0 else 0.0

        # Exact 38 deg BMesh crease edge-split (preserves _wid_layer on split verts!)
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

        # Resolve <= 4 normalized bone weights per vertex BEFORE removing temp int layer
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
                    valid = []
                    for bn, wt in wdict.items():
                        if wt > 1e-6:
                            if bn in bone_name_set:
                                valid.append((bn, float(wt)))
                            else:
                                unknown_bones.add(bn)
                    if valid:
                        if len(valid) > 4:
                            valid.sort(key=lambda kv: kv[1], reverse=True)
                            valid = valid[:4]
                        total = sum(wt for _, wt in valid)
                        v_weights_by_idx[i] = {bn: wt / total for bn, wt in valid}
                        continue
                if fb_bone is not None:
                    v_weights_by_idx[i] = {fb_bone: 1.0}
            if unknown_bones:
                print(f"[WARN] {self.name}: unknown bone weights ignored: {sorted(unknown_bones)}")
        self.bm.verts.layers.int.remove(self._wid_layer)

        # Multi-tone HDOS directional + vertical gradient + crevice AO shading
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
            vert_grad = ((fc_z - z_min) / z_span - 0.5) * ao_vertical_strength
            crevice = face_cavity.get(f, 0.0) * ao_cavity_strength
            light_mod = 1.0 + ao * (nz * 0.095 + (-ny) * 0.032 + vert_grad - crevice)
            face_meta.append(shade_srgb(rgb, light_mod))

        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()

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
                for bn, wt in wdict.items():
                    vgroups[bn].add([vi], wt, "REPLACE")

        return obj


# Backwards-compatible alias for porting existing pack_monsters sculpts cleanly
MonsterMeshBuilder = HdosMeshBuilder


def add_socket_attachment_to_mb(target_mb: HdosMeshBuilder, arm_obj, bone_name: str, build_fn):
    """Build local-space weapon/shield/prop geometry and attach rigidly to a socket bone."""
    tmp_mb = HdosMeshBuilder("_tmp_attach")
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
# ARMATURE & SMOOTH BEZIER ANIMATION ENGINE (Blender 4.5.9 Slotted Actions Safe)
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
    return (billow, sway_L, 0.0)


def quad_leg(fwd_deg=0.0, out_deg=0.0):
    return (-fwd_deg, out_deg, 0.0)


def reset_pose(arm_obj):
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def _iter_action_fcurves(act):
    """Iterate all F-curves across Blender 4.4+/4.5 slotted actions and legacy actions."""
    found = False
    layers = getattr(act, "layers", None)
    if layers:
        for layer in layers:
            for strip in getattr(layer, "strips", ()):
                for cb in getattr(strip, "channelbags", ()):
                    for fc in getattr(cb, "fcurves", ()):
                        found = True
                        yield fc
    if not found:
        for fc in getattr(act, "fcurves", ()):
            yield fc


def author_action(
    arm_obj,
    clip_name: str,
    frame_end: int,
    keyframes,
    interpolation: str = "BEZIER",
    handle_type: str = "AUTO_CLAMPED",
):
    """
    Author an action with smooth organic BEZIER AUTO_CLAMPED easing (zero robotic linear snaps).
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

    for fc in _iter_action_fcurves(act):
        for kp in fc.keyframe_points:
            kp.interpolation = interpolation
            if interpolation == "BEZIER":
                kp.handle_left_type = handle_type
                kp.handle_right_type = handle_type
        fc.update()

    act.frame_start = 0
    act.frame_end = frame_end
    act.use_frame_range = True
    bpy.ops.object.mode_set(mode="OBJECT")
    return act


# ==============================================================================
# REUSABLE ARMATURE & 4-CLIP TEMPLATES
# (Humanoid, Quadruped, Dragon, Arachnid, Avian)
# ==============================================================================
def make_human_bone_defs(
    scale: float = 1.0,
    shoulder_w: float = 0.21,
    hip_x: float = 0.10,
    hunch_y: float = 0.0,
    leg_ratio: float = 1.0,
    torso_ratio: float = 1.0,
    tail_bones: bool = False,
    cloak_wings: bool = False,
    cape_chain: bool = False,
):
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
        ("Root",       (0.0, 0.0, 0.0),                          (0.0, 0.0, 0.14 * s),                        None,         None),
        ("Pelvis",     (0.0, 0.0, z_hip),                        (0.0, 0.0, z_spine),                         "Root",       None),
        ("Spine",      (0.0, 0.0, z_spine),                      (0.0, hy * 0.5, z_chest),                    "Pelvis",     None),
        ("Chest",      (0.0, hy * 0.5, z_chest),                 (0.0, hy, z_neck),                           "Spine",      None),
        ("Neck",       (0.0, hy, z_neck),                        (0.0, hy * 1.15, z_head0),                   "Chest",      None),
        ("Head",       (0.0, hy * 1.15, z_head0),                (0.0, hy * 1.15, z_head1),                   "Neck",       None),

        ("Shoulder_L", ( 0.05 * s, hy, z_sh),                    ( sw, hy, z_sh - 0.01 * s),                  "Chest",      None),
        ("UpperArm_L", ( sw, hy, z_sh - 0.01 * s),               ( sw + 0.025 * s, hy + 0.015 * s, z_elb),    "Shoulder_L", None),
        ("Forearm_L",  ( sw + 0.025 * s, hy + 0.015 * s, z_elb), ( sw + 0.035 * s, hy - 0.02 * s, z_wri),     "UpperArm_L", None),
        ("Hand_L",     ( sw + 0.035 * s, hy - 0.02 * s, z_wri),  ( sw + 0.035 * s, hy - 0.04 * s, z_hand),    "Forearm_L",  None),

        ("Shoulder_R", (-0.05 * s, hy, z_sh),                    (-sw, hy, z_sh - 0.01 * s),                  "Chest",      None),
        ("UpperArm_R", (-sw, hy, z_sh - 0.01 * s),               (-sw - 0.025 * s, hy + 0.015 * s, z_elb),    "Shoulder_R", None),
        ("Forearm_R",  (-sw - 0.025 * s, hy + 0.015 * s, z_elb), (-sw - 0.035 * s, hy - 0.02 * s, z_wri),     "UpperArm_R", None),
        ("Hand_R",     (-sw - 0.035 * s, hy - 0.02 * s, z_wri),  (-sw - 0.035 * s, hy - 0.04 * s, z_hand),    "Forearm_R",  None),

        ("Thigh_L",    ( hx, 0.0, z_hip),                        ( hx, -0.01 * s, z_knee),                    "Pelvis",     None),
        ("Shin_L",     ( hx, -0.01 * s, z_knee),                 ( hx,  0.01 * s, z_ankle),                   "Thigh_L",    None),
        ("Foot_L",     ( hx,  0.01 * s, z_ankle),                ( hx, -0.14 * s, 0.02 * s),                  "Shin_L",     None),

        ("Thigh_R",    (-hx, 0.0, z_hip),                        (-hx, -0.01 * s, z_knee),                    "Pelvis",     None),
        ("Shin_R",     (-hx, -0.01 * s, z_knee),                 (-hx,  0.01 * s, z_ankle),                   "Thigh_R",    None),
        ("Foot_R",     (-hx,  0.01 * s, z_ankle),                (-hx, -0.14 * s, 0.02 * s),                  "Shin_R",     None),

        ("Weapon_R",   (-sw - 0.035 * s, hy - 0.04 * s, z_hand + 0.04 * s), (-sw - 0.035 * s, hy - 0.15 * s, z_hand + 0.08 * s), "Hand_R", (0.0, -0.34, -0.94)),
        ("Shield_L",   ( sw + 0.085 * s, hy - 0.01 * s, z_wri + 0.07 * s),  ( sw + 0.085 * s, hy - 0.01 * s, z_wri + 0.19 * s),  "Forearm_L", None),
        ("Cape_Back",  ( 0.0, hy + 0.125 * s, z_sh + 0.01 * s),             ( 0.0, hy + 0.145 * s, z_sh - 0.34 * s),             "Chest", None),
    ]
    if cape_chain:
        defs.extend([
            ("Cape_Mid", (0.0, hy + 0.145 * s, z_sh - 0.34 * s), (0.0, hy + 0.175 * s, z_sh - 0.68 * s), "Cape_Back", None),
            ("Cape_Hem", (0.0, hy + 0.175 * s, z_sh - 0.68 * s), (0.0, hy + 0.210 * s, z_sh - 1.00 * s), "Cape_Mid",  None),
        ])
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
        ])
    return defs


def author_humanoid_4_clips(
    arm_obj,
    scale: float = 1.0,
    attack_style: str = "slash",
    hunch_pitch: float = 0.0,
    heavy: bool = False,
    has_tail: bool = False,
    has_cloak_wings: bool = False,
    has_cape_chain: bool = False,
):
    """Smooth BEZIER 30 FPS idle, walk, attack & death clips for humanoid NPCs & bosses."""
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

    def _cape(b, sw):
        d = {"Cape_Back": cape_rot(b, sw)}
        if has_cape_chain:
            d["Cape_Mid"] = cape_rot(b * 0.65, sw * 1.15)
            d["Cape_Hem"] = cape_rot(b * 0.50, sw * 1.35)
        return d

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
        **_cape(3, -3), **t_idle_a, **cw_rest,
    }
    idle_b = dict(idle_a)
    idle_b.update({
        "Pelvis": up_rot(-1 + hp * 0.15, 2, 4),
        "Spine": up_rot(-4 + hp * 0.55, -2, -4),
        "Chest": up_rot(-5 + hp * 0.25, 0, -3),
        "Head": up_rot(-hp * 0.65 - 5, 2, -11),
        "Shoulder_L": up_rot(0, 5, 0), "Shoulder_R": up_rot(0, -5, 0),
        "UpperArm_R": limb_R(6, 7, 0), "Forearm_R": limb_R(17, -4, 0),
        "UpperArm_L": limb_L(6, 7, 0), "Forearm_L": limb_L(17, -4, 0),
        "Thigh_L": limb_L(4 if hp > 0 else 2, 3, 0), "Shin_L": limb_L(-7 if hp > 0 else -4, 0, 0),
        "Thigh_R": limb_R(7 if hp > 0 else 5, 3, 0), "Shin_R": limb_R(-11 if hp > 0 else -8, 0, 0),
        **_cape(8, 4), **t_idle_b, **cw_breathe,
    })
    author_action(arm_obj, "idle", 72, [
        (0,  idle_a, {"Pelvis": (-0.010 * s, 0, -0.014 * s)}),
        (36, idle_b, {"Pelvis": ( 0.012 * s, 0,  0.022 * s)}),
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
        **_cape(10, -4), **t_walk_a, **cw_rest,
    }
    wP1 = {
        "Pelvis": up_rot(2 + hp * 0.2, 0, 0), "Spine": up_rot(3 + hp * 0.55, 0, 0), "Head": up_rot(-hp * 0.65, 0, 0),
        "Thigh_L": limb_L(5, 3, 0), "Shin_L": limb_L(-6, 0, 0),
        "Thigh_R": limb_R(10, 3, 0), "Shin_R": limb_R(-46, 0, 0),
        "UpperArm_R": limb_R(6, 7, 0), "Forearm_R": limb_R(30, -5, 0),
        "UpperArm_L": limb_L(6, 7, 0), "Forearm_L": limb_L(32, -8, 0),
        **_cape(7, 0), **cw_breathe,
    }
    wR = {
        "Pelvis": up_rot(3 + hp * 0.2, -4 if heavy else -2, -9),
        "Spine": up_rot(4 + hp * 0.55, 2, 7),
        "Head": up_rot(-hp * 0.65, 0, 0),
        "Thigh_R": limb_R(sw_l, 3, 0), "Shin_R": limb_R(-10, 0, 0), "Foot_R": limb_R(12, 0, 0),
        "Thigh_L": limb_L(-sw_l * 0.85, 3, 0), "Shin_L": limb_L(-20, 0, 0), "Foot_L": limb_L(-16, 0, 0),
        "UpperArm_L": limb_L(28, 7, 0), "Forearm_L": limb_L(36, -8, 0),
        "UpperArm_R": limb_R(-18, 7, 0), "Forearm_R": limb_R(26, -5, 0),
        **_cape(10, 4), **t_walk_b, **cw_rest,
    }
    wP2 = {
        "Pelvis": up_rot(2 + hp * 0.2, 0, 0), "Spine": up_rot(3 + hp * 0.55, 0, 0), "Head": up_rot(-hp * 0.65, 0, 0),
        "Thigh_R": limb_R(5, 3, 0), "Shin_R": limb_R(-6, 0, 0),
        "Thigh_L": limb_L(10, 3, 0), "Shin_L": limb_L(-46, 0, 0),
        "UpperArm_R": limb_R(6, 7, 0), "Forearm_R": limb_R(30, -5, 0),
        "UpperArm_L": limb_L(6, 7, 0), "Forearm_L": limb_L(32, -8, 0),
        **_cape(7, 0), **cw_breathe,
    }
    author_action(arm_obj, "walk", wf, [
        (0,  wL,  {"Pelvis": ( 0.015 * s, 0, -0.024 * s)}),
        (q1, wP1, {"Pelvis": ( 0.000,     0,  0.026 * s)}),
        (q2, wR,  {"Pelvis": (-0.015 * s, 0, -0.024 * s)}),
        (q3, wP2, {"Pelvis": ( 0.000,     0,  0.026 * s)}),
        (wf, wL,  {"Pelvis": ( 0.015 * s, 0, -0.024 * s)}),
    ])

    if attack_style == "crush":
        a_up = {
            "Spine": up_rot(-14 + hp * 0.4, 0, -10), "Head": up_rot(-8, 0, 10),
            "UpperArm_R": limb_R(152, 22, 0), "Forearm_R": limb_R(28, -10, 0),
            "UpperArm_L": limb_L(118, 12, 0), "Forearm_L": limb_L(48, -16, 0),
            "Thigh_L": limb_L(14, 8, 0), "Shin_L": limb_L(-18, 0, 0),
            **_cape(12, 0),
        }
        a_hit = {
            "Pelvis": up_rot(14, 0, 10), "Spine": up_rot(32 + hp * 0.5, 0, 14), "Head": up_rot(-16, 0, -10),
            "UpperArm_R": limb_R(24, 4, 0), "Forearm_R": limb_R(14, 0, 0), "Hand_R": limb_R(-30, 0, 0),
            "UpperArm_L": limb_L(-14, 24, 0), "Forearm_L": limb_L(36, 0, 0),
            "Thigh_L": limb_L(32, 10, 0), "Shin_L": limb_L(-42, 0, 0),
            "Thigh_R": limb_R(20, 10, 0), "Shin_R": limb_R(-34, 0, 0),
            **_cape(16, 0),
        }
        author_action(arm_obj, "attack", 30, [
            (0,  idle_a, {"Pelvis": (0, 0, 0)}),
            (10, a_up,   {"Pelvis": (0, 0.06 * s, 0.04 * s)}),
            (16, a_hit,  {"Pelvis": (0, -0.14 * s, -0.11 * s)}),
            (21, a_hit,  {"Pelvis": (0, -0.10 * s, -0.09 * s)}),
            (30, idle_a, {"Pelvis": (0, 0, 0)}),
        ])
    elif attack_style == "magic":
        a_charge = {
            "Spine": up_rot(-10 + hp * 0.4, 0, -12), "Head": up_rot(-6, 0, 8),
            "UpperArm_R": limb_R(112, 22, 0), "Forearm_R": limb_R(32, -8, 0),
            "UpperArm_L": limb_L(86, 26, 0), "Forearm_L": limb_L(40, -12, 0),
            **_cape(12, 4),
        }
        a_cast = {
            "Spine": up_rot(14 + hp * 0.4, 0, 16), "Head": up_rot(-4, 0, -10),
            "UpperArm_R": limb_R(88, 6, 0), "Forearm_R": limb_R(10, -4, 0),
            "UpperArm_L": limb_L(74, 8, 0), "Forearm_L": limb_L(14, -6, 0),
            "Thigh_L": limb_L(18, 6, 0), "Shin_L": limb_L(-20, 0, 0),
            **_cape(15, -6),
        }
        author_action(arm_obj, "attack", 30, [
            (0,  idle_a,   {"Pelvis": (0, 0, 0)}),
            (10, a_charge, {"Pelvis": (0, 0.04 * s, 0.03 * s)}),
            (17, a_cast,   {"Pelvis": (0, -0.10 * s, -0.04 * s)}),
            (22, a_cast,   {"Pelvis": (0, -0.07 * s, -0.03 * s)}),
            (30, idle_a,   {"Pelvis": (0, 0, 0)}),
        ])
    elif attack_style == "ranged":
        a_draw = {
            "Pelvis": up_rot(2, 0, -34), "Spine": up_rot(0, 0, -28), "Head": up_rot(0, 0, 56),
            "UpperArm_L": limb_L(86, 46, 0), "Forearm_L": limb_L(8, 0, 0),
            "UpperArm_R": limb_R(82, 58, 0), "Forearm_R": limb_R(76, -34, 0),
            **_cape(8, 6),
        }
        a_rel = {
            "Pelvis": up_rot(2, 0, -30), "Spine": up_rot(0, 0, -24), "Head": up_rot(0, 0, 50),
            "UpperArm_L": limb_L(88, 44, 0), "Forearm_L": limb_L(8, 0, 0),
            "UpperArm_R": limb_R(46, 72, 0), "Forearm_R": limb_R(32, -18, 0),
            **_cape(12, -4),
        }
        author_action(arm_obj, "attack", 30, [
            (0,  idle_a, {"Pelvis": (0, 0, 0)}),
            (12, a_draw, {"Pelvis": (0, 0.03 * s, -0.02 * s)}),
            (18, a_rel,  {"Pelvis": (0, 0.05 * s, -0.02 * s)}),
            (30, idle_a, {"Pelvis": (0, 0, 0)}),
        ])
    elif attack_style == "vampire_claw":
        a_rear = {
            "Spine": up_rot(-16, 0, -8), "Head": up_rot(-18, 0, 6),
            "UpperArm_R": limb_R(118, 62, 0), "Forearm_R": limb_R(46, -12, 0),
            "UpperArm_L": limb_L(118, 62, 0), "Forearm_L": limb_L(46, -12, 0),
            **_cape(14, 0), **cw_flare,
        }
        a_swipe = {
            "Pelvis": up_rot(12, 0, 8), "Spine": up_rot(30, 0, 14), "Head": up_rot(-10, 0, -8),
            "UpperArm_R": limb_R(64, -38, 0), "Forearm_R": limb_R(24, -22, 0),
            "UpperArm_L": limb_L(64, -38, 0), "Forearm_L": limb_L(24, -22, 0),
            "Thigh_L": limb_L(28, 8, 0), "Shin_L": limb_L(-32, 0, 0),
            **_cape(12, 0), **cw_flare,
        }
        author_action(arm_obj, "attack", 30, [
            (0,  idle_a,  {"Pelvis": (0, 0, 0)}),
            (9,  a_rear,  {"Pelvis": (0, 0.07 * s, 0.08 * s)}),
            (15, a_swipe, {"Pelvis": (0, -0.18 * s, -0.06 * s)}),
            (21, a_swipe, {"Pelvis": (0, -0.12 * s, -0.04 * s)}),
            (30, idle_a,  {"Pelvis": (0, 0, 0)}),
        ])
    else:  # slash / stab / unarmed
        a_w = {
            "Spine": up_rot(-6, -4, -28), "Head": up_rot(4, 0, 26),
            "UpperArm_R": limb_R(122, 44, 0), "Forearm_R": limb_R(32, -10, 0),
            "UpperArm_L": limb_L(42, 16, 0), "Forearm_L": limb_L(66, -24, 0),
            **_cape(9, 6),
        }
        a_h = {
            "Spine": up_rot(18, 6, 34), "Head": up_rot(-8, 0, -28),
            "UpperArm_R": limb_R(36, -34, 0), "Forearm_R": limb_R(18, -20, 0), "Hand_R": limb_R(-26, 0, 0),
            "UpperArm_L": limb_L(-14, 26, 0), "Forearm_L": limb_L(48, -10, 0),
            "Thigh_L": limb_L(26, 6, 0), "Shin_L": limb_L(-26, 0, 0),
            **_cape(14, -8),
        }
        author_action(arm_obj, "attack", 27, [
            (0,  idle_a, {"Pelvis": (0, 0, 0)}),
            (8,  a_w,    {"Pelvis": (0, 0.05 * s, -0.02 * s)}),
            (13, a_h,    {"Pelvis": (0, -0.14 * s, -0.06 * s)}),
            (18, a_h,    {"Pelvis": (0, -0.10 * s, -0.04 * s)}),
            (27, idle_a, {"Pelvis": (0, 0, 0)}),
        ])

    d_stagger = {
        "Pelvis": up_rot(-12, 6, -8), "Spine": up_rot(-22, 10, -10), "Head": up_rot(-26, 0, 0),
        "UpperArm_R": limb_R(46, 38, 0), "Forearm_R": limb_R(56, 0, 0),
        "UpperArm_L": limb_L(42, 34, 0), "Forearm_L": limb_L(60, 0, 0),
        "Thigh_L": limb_L(28, 8, 0), "Shin_L": limb_L(-42, 0, 0),
        "Thigh_R": limb_R(16, 8, 0), "Shin_R": limb_R(-30, 0, 0),
        **_cape(10, 6), **cw_wrap,
    }
    d_flat = {
        "Root": up_rot(-88, 0, 8),
        "Spine": up_rot(-6, 4, 0), "Head": up_rot(12, 8, 12),
        "UpperArm_R": limb_R(16, 66, 0), "Forearm_R": limb_R(18, 0, 0),
        "UpperArm_L": limb_L(12, 58, 0), "Forearm_L": limb_L(22, 0, 0),
        "Thigh_L": limb_L(8, 14, 0), "Shin_L": limb_L(-14, 0, 0),
        "Thigh_R": limb_R(4, 10, 0), "Shin_R": limb_R(-10, 0, 0),
        **_cape(4, 0), **cw_wrap,
    }
    author_action(arm_obj, "death", 48, [
        (0,  idle_a,    {"Root": (0, 0, 0), "Pelvis": (0, 0, 0)}),
        (12, d_stagger, {"Root": (0, 0.08 * s, 0), "Pelvis": (0, 0, -0.14 * s)}),
        (30, d_flat,    {"Root": (0, 0.45 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
        (48, d_flat,    {"Root": (0, 0.45 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
    ])


def make_quadruped_bone_defs(
    scale: float = 1.0,
    body_len: float = 1.05,
    leg_h: float = 0.62,
    hip_x: float = 0.22,
    neck_len: float = 0.34,
    has_tail: bool = True,
    has_jaw: bool = False,
):
    s = scale
    bl = body_len * s
    lh = leg_h * s
    hx = hip_x * s
    nl = neck_len * s
    y_back = bl * 0.46
    y_front = -bl * 0.44
    z_knee = lh * 0.50

    defs = [
        ("Root",    (0.0, 0.0, 0.0),                (0.0, 0.0, 0.14 * s),                 None,     None),
        ("Pelvis",  (0.0, y_back * 0.55, lh),       (0.0, 0.0, lh + 0.02 * s),            "Root",   None),
        ("Spine",   (0.0, 0.0, lh + 0.02 * s),      (0.0, y_front, lh + 0.04 * s),        "Pelvis", None),
        ("Neck",    (0.0, y_front, lh + 0.04 * s),  (0.0, y_front - nl * 0.72, lh + nl),  "Spine",  None),
        ("Head",    (0.0, y_front - nl * 0.72, lh + nl), (0.0, y_front - nl * 1.35, lh + nl * 0.92), "Neck", None),

        ("LegFL_U", ( hx, y_front, lh),             ( hx, y_front, z_knee),               "Spine",   None),
        ("LegFL_L", ( hx, y_front, z_knee),         ( hx, y_front, 0.03 * s),             "LegFL_U", None),
        ("LegFR_U", (-hx, y_front, lh),             (-hx, y_front, z_knee),               "Spine",   None),
        ("LegFR_L", (-hx, y_front, z_knee),         (-hx, y_front, 0.03 * s),             "LegFR_U", None),

        ("LegBL_U", ( hx, y_back, lh),              ( hx, y_back + 0.04 * s, z_knee),     "Pelvis",  None),
        ("LegBL_L", ( hx, y_back + 0.04 * s, z_knee), (hx, y_back, 0.03 * s),             "LegBL_U", None),
        ("LegBR_U", (-hx, y_back, lh),              (-hx, y_back + 0.04 * s, z_knee),     "Pelvis",  None),
        ("LegBR_L", (-hx, y_back + 0.04 * s, z_knee), (-hx, y_back, 0.03 * s),            "LegBR_U", None),
    ]
    if has_tail:
        defs.extend([
            ("Tail_1", (0.0, y_back, lh),               (0.0, y_back + 0.28 * s, lh - 0.12 * s), "Pelvis", None),
            ("Tail_2", (0.0, y_back + 0.28 * s, lh - 0.12 * s), (0.0, y_back + 0.54 * s, lh - 0.24 * s), "Tail_1", None),
        ])
    if has_jaw:
        defs.append(("Jaw", (0.0, y_front - nl * 0.92, lh + nl * 0.80), (0.0, y_front - nl * 1.35, lh + nl * 0.72), "Head", None))
    return defs


def author_quadruped_4_clips(
    arm_obj,
    scale: float = 1.0,
    rear_attack: bool = False,
    head_gore: bool = False,
    has_tail: bool = True,
    has_jaw: bool = False,
):
    s = scale
    t_a = {"Tail_1": (-8, 0, 14), "Tail_2": (-10, 0, 20)} if has_tail else {}
    t_b = {"Tail_1": (-10, 0, -14), "Tail_2": (-12, 0, -20)} if has_tail else {}
    j_open = {"Jaw": (28, 0, 0)} if has_jaw else {}
    j_shut = {"Jaw": (0, 0, 0)} if has_jaw else {}

    idle_a = {"Spine": (2, 0, 2), "Neck": (4, 0, 5), "Head": (-2, 0, 5), **t_a, **j_shut}
    idle_b = {"Spine": (-2, 0, -2), "Neck": (-4, 0, -5), "Head": (-6, 0, -8), **t_b, **j_shut}
    author_action(arm_obj, "idle", 72, [
        (0,  idle_a, {"Pelvis": (0, 0, -0.012 * s)}),
        (36, idle_b, {"Pelvis": (0, 0,  0.016 * s)}),
        (72, idle_a, {"Pelvis": (0, 0, -0.012 * s)}),
    ])

    w1 = {
        "Spine": (2, 2, -4), "Neck": (-3, 0, 3),
        "LegFL_U": quad_leg(26), "LegFL_L": quad_leg(-14),
        "LegBR_U": quad_leg(22), "LegBR_L": quad_leg(-12),
        "LegFR_U": quad_leg(-22), "LegFR_L": quad_leg(-26),
        "LegBL_U": quad_leg(-20), "LegBL_L": quad_leg(-24),
        **t_a,
    }
    w2 = {
        "Spine": (2, -2, 4), "Neck": (-3, 0, -3),
        "LegFR_U": quad_leg(26), "LegFR_L": quad_leg(-14),
        "LegBL_U": quad_leg(22), "LegBL_L": quad_leg(-12),
        "LegFL_U": quad_leg(-22), "LegFL_L": quad_leg(-26),
        "LegBR_U": quad_leg(-20), "LegBR_L": quad_leg(-24),
        **t_b,
    }
    author_action(arm_obj, "walk", 36, [
        (0,  w1, {"Pelvis": (0, 0, -0.018 * s)}),
        (9,  idle_b, {"Pelvis": (0, 0, 0.018 * s)}),
        (18, w2, {"Pelvis": (0, 0, -0.018 * s)}),
        (27, idle_a, {"Pelvis": (0, 0, 0.018 * s)}),
        (36, w1, {"Pelvis": (0, 0, -0.018 * s)}),
    ])

    if rear_attack:
        a1 = {
            "Pelvis": (-32, 0, 0), "Spine": (-16, 0, 0), "Neck": (-10, 0, 0), "Head": (12, 0, 0),
            "LegFL_U": quad_leg(58, -14), "LegFL_L": quad_leg(-48),
            "LegFR_U": quad_leg(58, 14), "LegFR_L": quad_leg(-48),
            **j_open,
        }
        a2 = {
            "Pelvis": (10, 0, 0), "Spine": (14, 0, 0), "Neck": (16, 0, 0), "Head": (10, 0, 0),
            "LegFL_U": quad_leg(32, -8), "LegFL_L": quad_leg(-10),
            "LegFR_U": quad_leg(32, 8), "LegFR_L": quad_leg(-10),
            **j_shut,
        }
    elif head_gore:
        a1 = {"Spine": (-8, 0, 0), "Neck": (26, 0, 0), "Head": (32, 0, 0), **t_a}
        a2 = {"Spine": (10, 0, 0), "Neck": (-28, 0, 6), "Head": (-24, 0, 8), **t_b}
    else:
        a1 = {"Spine": (-6, 0, 0), "Neck": (-14, 0, 0), "Head": (-14, 0, 0), **j_open}
        a2 = {"Spine": (12, 0, 0), "Neck": (22, 0, 0), "Head": (16, 0, 0), **j_shut}

    author_action(arm_obj, "attack", 30, [
        (0,  idle_a, {"Pelvis": (0, 0, 0)}),
        (10, a1,     {"Pelvis": (0, 0.08 * s, 0.06 * s if rear_attack else 0.02 * s)}),
        (16, a2,     {"Pelvis": (0, -0.14 * s, -0.04 * s)}),
        (30, idle_a, {"Pelvis": (0, 0, 0)}),
    ])

    d1 = {"Root": (0, 35, 0), "Neck": (18, 14, 0), "Head": (12, 10, 0), **j_open}
    d2 = {
        "Root": (0, 86, 6), "Neck": (14, 10, 0), "Head": (18, 6, 0),
        "LegFL_U": quad_leg(18, -16), "LegFR_U": quad_leg(-10, 14),
        "LegBL_U": quad_leg(12, -12), "LegBR_U": quad_leg(-8, 12),
        **j_shut,
    }
    author_action(arm_obj, "death", 45, [
        (0,  idle_a, {"Root": (0, 0, 0)}),
        (14, d1,     {"Root": (0, 0, -0.06 * s)}),
        (30, d2,     {"Root": (0.28 * s, 0, 0.22 * s)}),
        (45, d2,     {"Root": (0.28 * s, 0, 0.22 * s)}),
    ])


def make_dragon_bone_defs(scale: float = 1.0, multi_head: int = 1):
    """Dragon armature supporting single-head dragons and 3-head King Black Dragon."""
    s = scale
    defs = [
        ("Root",     (0.0, 0.0, 0.0),              (0.0, 0.0, 0.20 * s),            None,       None),
        ("Pelvis",   (0.0, 0.55 * s, 0.95 * s),    (0.0, 0.05 * s, 1.05 * s),       "Root",     None),
        ("Spine",    (0.0, 0.05 * s, 1.05 * s),    (0.0, -0.62 * s, 1.18 * s),      "Pelvis",   None),
        ("Chest",    (0.0, -0.62 * s, 1.18 * s),   (0.0, -1.05 * s, 1.38 * s),      "Spine",    None),

        ("LegFL_U",  ( 0.42 * s, -0.78 * s, 1.05 * s), ( 0.46 * s, -0.82 * s, 0.52 * s), "Chest",   None),
        ("LegFL_L",  ( 0.46 * s, -0.82 * s, 0.52 * s), ( 0.46 * s, -0.88 * s, 0.04 * s), "LegFL_U", None),
        ("LegFR_U",  (-0.42 * s, -0.78 * s, 1.05 * s), (-0.46 * s, -0.82 * s, 0.52 * s), "Chest",   None),
        ("LegFR_L",  (-0.46 * s, -0.82 * s, 0.52 * s), (-0.46 * s, -0.88 * s, 0.04 * s), "LegFR_U", None),

        ("LegBL_U",  ( 0.44 * s, 0.56 * s, 0.98 * s),  ( 0.48 * s, 0.64 * s, 0.48 * s),  "Pelvis",  None),
        ("LegBL_L",  ( 0.48 * s, 0.64 * s, 0.48 * s),  ( 0.46 * s, 0.56 * s, 0.04 * s),  "LegBL_U", None),
        ("LegBR_U",  (-0.44 * s, 0.56 * s, 0.98 * s),  (-0.48 * s, 0.64 * s, 0.48 * s),  "Pelvis",  None),
        ("LegBR_L",  (-0.48 * s, 0.64 * s, 0.48 * s),  (-0.46 * s, 0.56 * s, 0.04 * s),  "LegBR_U", None),

        ("WingL_1",  ( 0.34 * s, -0.58 * s, 1.48 * s), ( 1.05 * s, -0.35 * s, 1.98 * s), "Chest",   None),
        ("WingL_2",  ( 1.05 * s, -0.35 * s, 1.98 * s), ( 1.95 * s,  0.05 * s, 1.65 * s), "WingL_1", None),
        ("WingR_1",  (-0.34 * s, -0.58 * s, 1.48 * s), (-1.05 * s, -0.35 * s, 1.98 * s), "Chest",   None),
        ("WingR_2",  (-1.05 * s, -0.35 * s, 1.98 * s), (-1.95 * s,  0.05 * s, 1.65 * s), "WingR_1", None),

        ("Tail_1",   (0.0, 0.68 * s, 0.96 * s),    (0.0, 1.38 * s, 0.78 * s),       "Pelvis",   None),
        ("Tail_2",   (0.0, 1.38 * s, 0.78 * s),    (0.0, 2.08 * s, 0.64 * s),       "Tail_1",   None),
        ("Tail_3",   (0.0, 2.08 * s, 0.64 * s),    (0.0, 2.72 * s, 0.72 * s),       "Tail_2",   None),
    ]
    if multi_head >= 3:
        for suf, x_off in (("", 0.0), ("_L", 0.34 * s), ("_R", -0.34 * s)):
            defs.extend([
                (f"Neck_1{suf}", (x_off * 0.5, -1.02 * s, 1.38 * s), (x_off * 1.15, -1.52 * s, 1.82 * s), "Chest", None),
                (f"Head{suf}",   (x_off * 1.15, -1.52 * s, 1.82 * s), (x_off * 1.25, -2.08 * s, 1.76 * s), f"Neck_1{suf}", None),
                (f"Jaw{suf}",    (x_off * 1.15, -1.60 * s, 1.68 * s), (x_off * 1.25, -2.05 * s, 1.60 * s), f"Head{suf}", None),
            ])
    else:
        defs.extend([
            ("Neck_1", (0.0, -1.02 * s, 1.38 * s), (0.0, -1.38 * s, 1.78 * s), "Chest",  None),
            ("Neck_2", (0.0, -1.38 * s, 1.78 * s), (0.0, -1.66 * s, 2.04 * s), "Neck_1", None),
            ("Head",   (0.0, -1.66 * s, 2.04 * s), (0.0, -2.24 * s, 1.98 * s), "Neck_2", None),
            ("Jaw",    (0.0, -1.72 * s, 1.88 * s), (0.0, -2.20 * s, 1.80 * s), "Head",   None),
        ])
    return defs


def author_dragon_4_clips(arm_obj, scale: float = 1.0, multi_head: int = 1):
    s = scale
    extra_heads_idle_a = {"Neck_1_L": (4, 0, 12), "Neck_1_R": (-4, 0, -12), "Jaw_L": (6, 0, 0), "Jaw_R": (4, 0, 0)} if multi_head >= 3 else {}
    extra_heads_idle_b = {"Neck_1_L": (-6, 0, 6), "Neck_1_R": (6, 0, -6), "Jaw_L": (2, 0, 0), "Jaw_R": (8, 0, 0)} if multi_head >= 3 else {}
    extra_heads_roar = {"Neck_1_L": (-14, 0, 16), "Neck_1_R": (-14, 0, -16), "Jaw_L": (34, 0, 0), "Jaw_R": (34, 0, 0)} if multi_head >= 3 else {}

    idle_a = {
        "Spine": (2, 0, 2), "Chest": (3, 0, 2), "Neck_1": (4, 0, 4), "Head": (-4, 0, 4), "Jaw": (4, 0, 0),
        "WingL_1": (0, 8, -10), "WingL_2": (0, 12, 0),
        "WingR_1": (0, -8, 10), "WingR_2": (0, -12, 0),
        "Tail_1": (-6, 0, 14), "Tail_2": (4, 0, 18), "Tail_3": (6, 0, 14),
        **extra_heads_idle_a,
    }
    idle_b = {
        "Spine": (-3, 0, -2), "Chest": (-4, 0, -2), "Neck_1": (-6, 0, -5), "Head": (-8, 0, -6), "Jaw": (10, 0, 0),
        "WingL_1": (0, -12, -4), "WingL_2": (0, -8, 0),
        "WingR_1": (0, 12, 4), "WingR_2": (0, 8, 0),
        "Tail_1": (-8, 0, -14), "Tail_2": (4, 0, -18), "Tail_3": (6, 0, -14),
        **extra_heads_idle_b,
    }
    author_action(arm_obj, "idle", 72, [
        (0,  idle_a, {"Pelvis": (0, 0, -0.02 * s)}),
        (36, idle_b, {"Pelvis": (0, 0,  0.03 * s)}),
        (72, idle_a, {"Pelvis": (0, 0, -0.02 * s)}),
    ])

    w1 = {
        "Spine": (2, 3, -5), "Chest": (2, -2, 4), "Neck_1": (2, 0, 4),
        "LegFL_U": quad_leg(24), "LegFL_L": quad_leg(-14),
        "LegBR_U": quad_leg(22), "LegBR_L": quad_leg(-12),
        "LegFR_U": quad_leg(-20), "LegFR_L": quad_leg(-24),
        "LegBL_U": quad_leg(-18), "LegBL_L": quad_leg(-22),
        "WingL_1": (0, -16, -8), "WingR_1": (0, 16, 8),
        "Tail_1": (-4, 0, 16), "Tail_2": (2, 0, -14), "Tail_3": (4, 0, 16),
    }
    w2 = {
        "Spine": (2, -3, 5), "Chest": (2, 2, -4), "Neck_1": (2, 0, -4),
        "LegFR_U": quad_leg(24), "LegFR_L": quad_leg(-14),
        "LegBL_U": quad_leg(22), "LegBL_L": quad_leg(-12),
        "LegFL_U": quad_leg(-20), "LegFL_L": quad_leg(-24),
        "LegBR_U": quad_leg(-18), "LegBR_L": quad_leg(-22),
        "WingL_1": (0, 10, -12), "WingR_1": (0, -10, 12),
        "Tail_1": (-4, 0, -16), "Tail_2": (2, 0, 14), "Tail_3": (4, 0, -16),
    }
    author_action(arm_obj, "walk", 42, [
        (0,  w1, {"Pelvis": (0, 0, -0.03 * s)}),
        (11, idle_b, {"Pelvis": (0, 0, 0.03 * s)}),
        (21, w2, {"Pelvis": (0, 0, -0.03 * s)}),
        (32, idle_a, {"Pelvis": (0, 0, 0.03 * s)}),
        (42, w1, {"Pelvis": (0, 0, -0.03 * s)}),
    ])

    a_inhale = {
        "Spine": (-12, 0, 0), "Chest": (-14, 0, 0), "Neck_1": (-16, 0, 0), "Head": (-14, 0, 0), "Jaw": (18, 0, 0),
        "WingL_1": (0, -28, 12), "WingL_2": (0, -18, 0),
        "WingR_1": (0, 28, -12), "WingR_2": (0, 18, 0),
        "Tail_1": (12, 0, 0),
    }
    a_breath = {
        "Spine": (10, 0, 0), "Chest": (12, 0, 0), "Neck_1": (16, 0, 0), "Head": (12, 0, 0), "Jaw": (42, 0, 0),
        "WingL_1": (0, -34, -18), "WingL_2": (0, -12, 0),
        "WingR_1": (0, 34, 18), "WingR_2": (0, 12, 0),
        "Tail_1": (-12, 0, 0),
        **extra_heads_roar,
    }
    author_action(arm_obj, "attack", 36, [
        (0,  idle_a,   {"Pelvis": (0, 0, 0)}),
        (11, a_inhale, {"Pelvis": (0, 0.14 * s, 0.08 * s)}),
        (18, a_breath, {"Pelvis": (0, -0.18 * s, -0.05 * s)}),
        (26, a_breath, {"Pelvis": (0, -0.14 * s, -0.04 * s)}),
        (36, idle_a,   {"Pelvis": (0, 0, 0)}),
    ])

    d_fall = {
        "Root": (0, 0, 0), "Pelvis": (8, 12, 0), "Spine": (14, 8, 0), "Chest": (18, 6, 0),
        "Neck_1": (36, 12, 14), "Head": (24, 10, 10), "Jaw": (22, 0, 0),
        "WingL_1": (0, 42, -24), "WingL_2": (0, 28, 0),
        "WingR_1": (0, -42, 24), "WingR_2": (0, -28, 0),
        "LegFL_U": quad_leg(34, -36), "LegFR_U": quad_leg(34, 36),
        "LegBL_U": quad_leg(-28, -32), "LegBR_U": quad_leg(-28, 32),
    }
    author_action(arm_obj, "death", 54, [
        (0,  idle_a,   {"Pelvis": (0, 0, 0)}),
        (16, a_inhale, {"Pelvis": (0, 0.06 * s, -0.12 * s)}),
        (36, d_fall,   {"Pelvis": (0, 0, -0.62 * s)}),
        (54, d_fall,   {"Pelvis": (0, 0, -0.62 * s)}),
    ])


def make_arachnid_bone_defs(
    scale: float = 1.0,
    n_pairs: int = 4,
    has_tail: bool = False,
    has_claws: bool = False,
):
    """Arachnid / scorpion / insect multi-legged armature."""
    s = scale
    z_body = 0.34 * s
    defs = [
        ("Root",    (0.0, 0.0, 0.0),               (0.0, 0.0, 0.12 * s),            None,    None),
        ("Body",    (0.0, 0.0, z_body),            (0.0, -0.34 * s, z_body),        "Root",  None),
        ("Abdomen", (0.0, 0.12 * s, z_body),       (0.0, 0.68 * s, z_body + 0.08 * s), "Body", None),
        ("Head",    (0.0, -0.30 * s, z_body),      (0.0, -0.54 * s, z_body - 0.04 * s), "Body", None),
    ]
    for i in range(n_pairs):
        t = i / max(1, n_pairs - 1)
        y_hip = (-0.24 + 0.44 * t) * s
        y_tip = (-0.42 + 0.84 * t) * s
        for side, suf in ((1.0, "L"), (-1.0, "R")):
            b_u = f"Leg{i + 1}{suf}_U"
            b_l = f"Leg{i + 1}{suf}_L"
            defs.append((b_u, (side * 0.18 * s, y_hip, z_body), (side * 0.48 * s, y_tip * 0.7, z_body + 0.22 * s), "Body", None))
            defs.append((b_l, (side * 0.48 * s, y_tip * 0.7, z_body + 0.22 * s), (side * 0.70 * s, y_tip, 0.02 * s), b_u, None))
    if has_claws:
        for side, suf in ((1.0, "L"), (-1.0, "R")):
            defs.append((f"Claw{suf}_U", (side * 0.16 * s, -0.34 * s, z_body), (side * 0.36 * s, -0.66 * s, z_body + 0.04 * s), "Body", None))
            defs.append((f"Claw{suf}_L", (side * 0.36 * s, -0.66 * s, z_body + 0.04 * s), (side * 0.22 * s, -0.94 * s, z_body + 0.02 * s), f"Claw{suf}_U", None))
    if has_tail:
        defs.extend([
            ("Tail_1", (0.0, 0.56 * s, z_body + 0.06 * s), (0.0, 0.84 * s, z_body + 0.36 * s), "Abdomen", None),
            ("Tail_2", (0.0, 0.84 * s, z_body + 0.36 * s), (0.0, 0.58 * s, z_body + 0.74 * s), "Tail_1",  None),
            ("Tail_3", (0.0, 0.58 * s, z_body + 0.74 * s), (0.0, 0.14 * s, z_body + 0.78 * s), "Tail_2",  None),
        ])
    return defs


def author_arachnid_4_clips(arm_obj, scale: float = 1.0, n_pairs: int = 4, has_tail: bool = False, has_claws: bool = False):
    s = scale
    tail_a = {"Tail_1": (-6, 0, 8), "Tail_2": (8, 0, 0), "Tail_3": (6, 0, 0)} if has_tail else {}
    tail_b = {"Tail_1": (6, 0, -8), "Tail_2": (-6, 0, 0), "Tail_3": (-8, 0, 0)} if has_tail else {}
    tail_hit = {"Tail_1": (26, 0, 0), "Tail_2": (32, 0, 0), "Tail_3": (34, 0, 0)} if has_tail else {}

    idle_a = {"Body": (2, 0, 0), "Abdomen": (-4, 0, 4), **tail_a}
    idle_b = {"Body": (-3, 0, 0), "Abdomen": (4, 0, -4), **tail_b}
    author_action(arm_obj, "idle", 54, [
        (0,  idle_a, {"Body": (0, 0, -0.015 * s)}),
        (27, idle_b, {"Body": (0, 0,  0.018 * s)}),
        (54, idle_a, {"Body": (0, 0, -0.015 * s)}),
    ])

    w1, w2 = {"Body": (2, 2, -4)}, {"Body": (2, -2, 4)}
    for i in range(n_pairs):
        odd = i % 2 == 1
        a_l, a_r = (18, -14) if odd else (-14, 18)
        w1[f"Leg{i + 1}L_U"] = (0, -a_l * 0.4, a_l)
        w1[f"Leg{i + 1}R_U"] = (0, a_r * 0.4, -a_r)
        w2[f"Leg{i + 1}L_U"] = (0, -a_r * 0.4, a_r)
        w2[f"Leg{i + 1}R_U"] = (0, a_l * 0.4, -a_l)
    author_action(arm_obj, "walk", 24, [
        (0,  w1, {"Body": (0, 0, -0.012 * s)}),
        (12, w2, {"Body": (0, 0,  0.014 * s)}),
        (24, w1, {"Body": (0, 0, -0.012 * s)}),
    ])

    a1 = {"Body": (-22, 0, 0), "Abdomen": (12, 0, 0), "Leg1L_U": (0, -28, 22), "Leg1R_U": (0, 28, -22), **tail_a}
    a2 = {"Body": (16, 0, 0), "Abdomen": (-8, 0, 0), "Leg1L_U": (0, 12, -16), "Leg1R_U": (0, -12, 16), **tail_hit}
    if has_claws:
        a1.update({"ClawL_U": (-14, -22, 24), "ClawR_U": (-14, 22, -24)})
        a2.update({"ClawL_U": (12, 14, -18), "ClawR_U": (12, -14, 18)})
    author_action(arm_obj, "attack", 27, [
        (0,  idle_a, {"Body": (0, 0, 0)}),
        (9,  a1,     {"Body": (0, 0.08 * s, 0.07 * s)}),
        (15, a2,     {"Body": (0, -0.14 * s, -0.02 * s)}),
        (27, idle_a, {"Body": (0, 0, 0)}),
    ])

    d_curl = {"Root": (0, 175, 0), "Body": (0, 0, 0)}
    for i in range(n_pairs):
        d_curl[f"Leg{i + 1}L_U"] = (0, 38, 0)
        d_curl[f"Leg{i + 1}L_L"] = (0, 48, 0)
        d_curl[f"Leg{i + 1}R_U"] = (0, -38, 0)
        d_curl[f"Leg{i + 1}R_L"] = (0, -48, 0)
    author_action(arm_obj, "death", 42, [
        (0,  idle_a, {"Root": (0, 0, 0)}),
        (12, a1,     {"Root": (0, 0, 0.08 * s)}),
        (28, d_curl, {"Root": (0, 0, 0.42 * s)}),
        (42, d_curl, {"Root": (0, 0, 0.42 * s)}),
    ])


def make_avian_bone_defs(scale: float = 1.0, swimming: bool = False, winged: bool = True):
    """Avian armature supporting swimming ducks, grounded birds (chickens/seagulls), and flyers (bats)."""
    s = scale
    z_body = (0.14 if swimming else 0.34) * s
    defs = [
        ("Root", (0.0, 0.0, 0.0),               (0.0, 0.0, 0.10 * s),               None,   None),
        ("Body", (0.0, 0.0, z_body),            (0.0, -0.26 * s, z_body + 0.06 * s), "Root", None),
        ("Neck", (0.0, -0.22 * s, z_body + 0.06 * s), (0.0, -0.26 * s, z_body + 0.28 * s), "Body", None),
        ("Head", (0.0, -0.26 * s, z_body + 0.28 * s), (0.0, -0.44 * s, z_body + 0.30 * s), "Neck", None),
        ("Tail", (0.0, 0.24 * s, z_body + 0.04 * s),  (0.0, 0.46 * s, z_body + 0.14 * s),  "Body", None),
    ]
    if winged:
        defs.extend([
            ("WingL_1", ( 0.14 * s, -0.04 * s, z_body + 0.05 * s), ( 0.44 * s, 0.04 * s, z_body + 0.10 * s), "Body",    None),
            ("WingL_2", ( 0.44 * s,  0.04 * s, z_body + 0.10 * s), ( 0.74 * s, 0.12 * s, z_body + 0.06 * s), "WingL_1", None),
            ("WingR_1", (-0.14 * s, -0.04 * s, z_body + 0.05 * s), (-0.44 * s, 0.04 * s, z_body + 0.10 * s), "Body",    None),
            ("WingR_2", (-0.44 * s,  0.04 * s, z_body + 0.10 * s), (-0.74 * s, 0.12 * s, z_body + 0.06 * s), "WingR_1", None),
        ])
    if not swimming:
        defs.extend([
            ("LegL_U", ( 0.09 * s, 0.0, z_body - 0.04 * s), ( 0.09 * s, 0.02 * s, z_body * 0.45), "Body",   None),
            ("LegL_L", ( 0.09 * s, 0.02 * s, z_body * 0.45), ( 0.09 * s, -0.04 * s, 0.02 * s),    "LegL_U", None),
            ("LegR_U", (-0.09 * s, 0.0, z_body - 0.04 * s), (-0.09 * s, 0.02 * s, z_body * 0.45), "Body",   None),
            ("LegR_L", (-0.09 * s, 0.02 * s, z_body * 0.45), (-0.09 * s, -0.04 * s, 0.02 * s),    "LegR_U", None),
        ])
    return defs


def author_avian_4_clips(arm_obj, scale: float = 1.0, swimming: bool = False, flying: bool = False):
    s = scale
    if flying:
        f_up = {"Body": (4, 0, 0), "WingL_1": (0, -38, 0), "WingL_2": (0, -24, 0), "WingR_1": (0, 38, 0), "WingR_2": (0, 24, 0), "Tail": (-8, 0, 0)}
        f_dn = {"Body": (-4, 0, 0), "WingL_1": (0, 32, 0), "WingL_2": (0, 18, 0), "WingR_1": (0, -32, 0), "WingR_2": (0, -18, 0), "Tail": (6, 0, 0)}
        author_action(arm_obj, "idle", 24, [
            (0,  f_up, {"Body": (0, 0, -0.04 * s)}),
            (12, f_dn, {"Body": (0, 0,  0.05 * s)}),
            (24, f_up, {"Body": (0, 0, -0.04 * s)}),
        ])
        author_action(arm_obj, "walk", 18, [
            (0,  {**f_up, "Body": (12, 0, 0)}, {"Body": (0, 0, -0.05 * s)}),
            (9,  {**f_dn, "Body": (6, 0, 0)},  {"Body": (0, 0,  0.06 * s)}),
            (18, {**f_up, "Body": (12, 0, 0)}, {"Body": (0, 0, -0.05 * s)}),
        ])
    else:
        idle_a = {"Body": (2, 1, 2), "Neck": (-4, 0, 6), "Head": (4, 0, 8), "Tail": (6, 0, 4)}
        idle_b = {"Body": (-2, -1, -2), "Neck": (4, 0, -6), "Head": (-2, 0, -8), "Tail": (-4, 0, -4)}
        author_action(arm_obj, "idle", 60, [
            (0,  idle_a, {"Body": (0, 0, -0.008 * s)}),
            (30, idle_b, {"Body": (0, 0,  0.010 * s)}),
            (60, idle_a, {"Body": (0, 0, -0.008 * s)}),
        ])
        if swimming:
            w1 = {"Body": (3, 4, -5), "Neck": (-4, 0, 5), "Head": (6, 0, 4), "Tail": (8, 0, 12)}
            w2 = {"Body": (-2, -4, 5), "Neck": (4, 0, -5), "Head": (-4, 0, -4), "Tail": (-6, 0, -12)}
        else:
            w1 = {"Body": (3, 5, -6), "Neck": (-6, 0, 4), "LegL_U": quad_leg(24), "LegR_U": quad_leg(-20), "Tail": (6, 0, 8)}
            w2 = {"Body": (3, -5, 6), "Neck": (4, 0, -4), "LegR_U": quad_leg(24), "LegL_U": quad_leg(-20), "Tail": (6, 0, -8)}
        author_action(arm_obj, "walk", 30, [
            (0,  w1, {"Body": (0, 0, -0.010 * s)}),
            (15, w2, {"Body": (0, 0,  0.010 * s)}),
            (30, w1, {"Body": (0, 0, -0.010 * s)}),
        ])

    a1 = {"Body": (-12, 0, 0), "Neck": (-16, 0, 0), "Head": (-14, 0, 0), "WingL_1": (0, -28, 0), "WingR_1": (0, 28, 0)}
    a2 = {"Body": (16, 0, 0), "Neck": (26, 0, 0), "Head": (24, 0, 0), "WingL_1": (0, 10, 0), "WingR_1": (0, -10, 0)}
    author_action(arm_obj, "attack", 24, [
        (0,  {"Body": (0, 0, 0)}, {"Body": (0, 0, 0)}),
        (8,  a1, {"Body": (0, 0.04 * s, 0.03 * s)}),
        (14, a2, {"Body": (0, -0.10 * s, -0.01 * s)}),
        (24, {"Body": (0, 0, 0)}, {"Body": (0, 0, 0)}),
    ])

    d_pose = {"Root": (0, 84, 0), "Neck": (22, 12, 0), "Head": (14, 8, 0), "WingL_1": (0, 18, 0), "WingR_1": (0, -18, 0)}
    author_action(arm_obj, "death", 36, [
        (0,  {"Root": (0, 0, 0)}, {"Root": (0, 0, 0)}),
        (22, d_pose, {"Root": (0.12 * s, 0, 0.12 * s)}),
        (36, d_pose, {"Root": (0.12 * s, 0, 0.12 * s)}),
    ])


# ==============================================================================
# STRICT BINARY GLB VALIDATOR (Zero NaNs, Zero Unweighted Verts, <= 4 Bones)
# ==============================================================================
_COMP_INFO = {
    5120: ("b", 1),  # BYTE
    5121: ("B", 1),  # UNSIGNED_BYTE
    5122: ("h", 2),  # SHORT
    5123: ("H", 2),  # UNSIGNED_SHORT
    5125: ("I", 4),  # UNSIGNED_INT
    5126: ("f", 4),  # FLOAT
}
_TYPE_COMPS = {
    "SCALAR": 1,
    "VEC2": 2,
    "VEC3": 3,
    "VEC4": 4,
    "MAT2": 4,
    "MAT3": 9,
    "MAT4": 16,
}


def _read_accessor_values(gltf: dict, bin_chunk: bytes, acc_idx: int):
    acc = gltf["accessors"][acc_idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    fmt_char, comp_sz = _COMP_INFO[acc["componentType"]]
    n_comp = _TYPE_COMPS[acc["type"]]
    count = acc["count"]
    elem_bytes = comp_sz * n_comp
    stride = bv.get("byteStride", elem_bytes)
    base_off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    elem_fmt = "<" + (fmt_char * n_comp)
    out = []
    for i in range(count):
        off = base_off + i * stride
        vals = struct.unpack_from(elem_fmt, bin_chunk, off)
        out.append(vals[0] if n_comp == 1 else vals)
    return out


def validate_npc_glb(
    path,
    expected_min_tris: int = 1200,
    allow_submerged: bool = False,
    allow_float: bool = False,
    min_joints: int = 4,
):
    """
    Strictly inspect a rigged NPC/Boss GLB:
      - Valid glTF 2.0 binary header & chunks
      - 0 NaN / Inf values across ALL float accessors (geometry, weights, skins, animations)
      - 0 zero-weight vertices (every vertex weight sum in [0.98, 1.02])
      - <= 4 bone influences per vertex (no JOINTS_1/WEIGHTS_1, all joint indices in bounds)
      - Exact 4 clips: ['attack', 'death', 'idle', 'walk'] with >0 channels & >0 duration
      - Triangle count >= expected_min_tris
      - Valid minY ground contact (±0.015m grounded, [-0.12, +0.01] submerged, [-0.02, 1.20] floating)
    """
    path = Path(path)
    assert path.exists(), f"Missing GLB: {path}"
    data = path.read_bytes()
    magic, version, total_len = struct.unpack_from("<III", data, 0)
    assert magic == 0x46546C67 and version == 2, f"{path.name}: invalid glTF2 header"
    assert total_len == len(data), f"{path.name}: GLB length mismatch ({total_len} != {len(data)})"

    off = 12
    gltf = None
    bin_chunk = b""
    while off < total_len:
        clen, ctype = struct.unpack_from("<II", data, off)
        off += 8
        chunk = data[off : off + clen]
        off += clen
        if ctype == 0x4E4F534A:
            gltf = json.loads(chunk.decode("utf-8"))
        elif ctype == 0x004E4942:
            bin_chunk = chunk
    assert gltf is not None, f"{path.name}: missing JSON chunk"

    accessors = gltf.get("accessors", [])
    nan_count = 0
    for acc_i, acc in enumerate(accessors):
        if acc.get("componentType") == 5126 and "bufferView" in acc:
            vals = _read_accessor_values(gltf, bin_chunk, acc_i)
            for item in vals:
                if isinstance(item, tuple):
                    for v in item:
                        if not math.isfinite(v):
                            nan_count += 1
                elif not math.isfinite(item):
                    nan_count += 1
    assert nan_count == 0, f"{path.name}: found {nan_count} NaN/Inf floats!"

    skins = gltf.get("skins", [])
    assert len(skins) >= 1, f"{path.name}: expected rigged skin!"
    nodes = gltf.get("nodes", [])
    joint_indices = skins[0].get("joints", [])
    joint_names = [nodes[ji].get("name", "") for ji in joint_indices]
    n_joints = len(joint_names)
    assert n_joints >= min_joints, f"{path.name}: too few joints ({n_joints} < {min_joints})"

    total_tris = 0
    total_verts = 0
    zero_weight_verts = 0
    max_influences = 0
    mesh_names = []
    min_xyz = [1e9, 1e9, 1e9]
    max_xyz = [-1e9, -1e9, -1e9]

    required_attrs = ("POSITION", "NORMAL", "COLOR_0", "JOINTS_0", "WEIGHTS_0")
    for m in gltf.get("meshes", []):
        mesh_names.append(m.get("name", ""))
        for prim in m.get("primitives", []):
            attrs = prim.get("attributes", {})
            for req in required_attrs:
                assert req in attrs, f"{path.name}: mesh '{m.get('name')}' missing '{req}' (got {list(attrs.keys())})"
            assert "WEIGHTS_1" not in attrs and "JOINTS_1" not in attrs, (
                f"{path.name}: mesh '{m.get('name')}' exceeds 4 bone influences per vertex!"
            )

            pos_acc = accessors[attrs["POSITION"]]
            total_verts += pos_acc["count"]
            if "min" in pos_acc and "max" in pos_acc:
                for k in range(3):
                    min_xyz[k] = min(min_xyz[k], pos_acc["min"][k])
                    max_xyz[k] = max(max_xyz[k], pos_acc["max"][k])
            total_tris += (accessors[prim["indices"]]["count"] if "indices" in prim else pos_acc["count"]) // 3

            w_vals = _read_accessor_values(gltf, bin_chunk, attrs["WEIGHTS_0"])
            j_vals = _read_accessor_values(gltf, bin_chunk, attrs["JOINTS_0"])
            w_acc = accessors[attrs["WEIGHTS_0"]]
            w_scale = 255.0 if w_acc["componentType"] == 5121 else (65535.0 if w_acc["componentType"] == 5123 else 1.0)
            for ws, js in zip(w_vals, j_vals):
                norm_ws = [w / w_scale for w in ws]
                w_sum = sum(norm_ws)
                if w_sum < 0.98 or w_sum > 1.02:
                    zero_weight_verts += 1
                nz = 0
                for w, j in zip(norm_ws, js):
                    if w > 1e-4:
                        nz += 1
                        assert 0 <= j < n_joints, f"{path.name}: joint index {j} out of range [0, {n_joints})"
                if nz > max_influences:
                    max_influences = nz

    assert zero_weight_verts == 0, f"{path.name}: {zero_weight_verts} unweighted/unnormalized vertices!"
    assert max_influences <= 4, f"{path.name}: max bone influences {max_influences} > 4!"
    assert total_tris >= expected_min_tris, (
        f"{path.name}: triangle count {total_tris} < expected_min_tris={expected_min_tris}"
    )

    min_y = round(min_xyz[1], 4)
    if allow_submerged:
        assert -0.14 <= min_y <= 0.015, f"{path.name}: submerged minY={min_y:+.4f} outside [-0.14, +0.015]"
    elif allow_float:
        assert -0.02 <= min_y <= 1.25, f"{path.name}: floating minY={min_y:+.4f} outside [-0.02, +1.25]"
    else:
        assert -0.015 <= min_y <= 0.015, f"{path.name}: grounded minY={min_y:+.4f} outside ±0.015m!"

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

    assert tuple(sorted(anim_names)) == REQUIRED_CLIPS_SORTED, (
        f"{path.name}: expected exact clips {list(REQUIRED_CLIPS_SORTED)}, got {sorted(anim_names)}"
    )
    for cname in REQUIRED_CLIPS_SORTED:
        assert clip_durations.get(cname, 0.0) > 0.0, f"{path.name}: clip '{cname}' has 0 duration"

    mat_names = [m.get("name", "") for m in gltf.get("materials", [])]
    rel_file = str(path.relative_to(REPO_ROOT / "public")) if (REPO_ROOT / "public") in path.parents else path.name

    return {
        "file": rel_file,
        "bytes": len(data),
        "tris": total_tris,
        "verts": total_verts,
        "joints": joint_names,
        "clips": sorted(anim_names),
        "clipDurationsSec": clip_durations,
        "meshes": mesh_names,
        "materials": mat_names,
        "maxInfluences": max_influences,
        "zeroWeightVerts": zero_weight_verts,
        "nanCount": nan_count,
        "boundsMeters": {
            "width": round(max_xyz[0] - min_xyz[0], 3),
            "height": round(max_xyz[1] - min_xyz[1], 3),
            "depth": round(max_xyz[2] - min_xyz[2], 3),
            "minY": round(min_xyz[1], 3),
            "maxY": round(max_xyz[1], 3),
        },
    }


# ==============================================================================
# STUDIO CYCLES QUICK TURNAROUND RENDER HELPER
# ==============================================================================
def render_quick_preview(glb_path, out_png, yaw_deg: float = 28.0, clip: str = "idle", frame: int = 0, res=(640, 640), samples: int = 16):
    """Render a quick sunlit Cycles preview PNG of a single GLB for visual QA."""
    clear_scene()
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.max_bounces = 4
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.image_settings.file_format = "PNG"
    sc.view_settings.view_transform = "AgX"

    w = bpy.data.worlds.new("StudioWorld")
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.36, 0.44, 0.56, 1.0)
    bg.inputs["Strength"].default_value = 0.75

    bpy.ops.mesh.primitive_plane_add(size=24.0, location=(0, 0, 0))
    fl = bpy.context.active_object
    fl_mat = bpy.data.materials.new("StudioFloor")
    fl_mat.use_nodes = True
    bsdf = fl_mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.28, 0.30, 0.27, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.90
    fl.data.materials.append(fl_mat)

    for nm, energy, col, rot in (
        ("KeySun", 3.4, (1.0, 0.95, 0.86), (48, -18, 32)),
        ("FillSun", 1.1, (0.76, 0.88, 1.0), (55, 22, -130)),
        ("RimSun", 1.3, (1.0, 0.92, 0.80), (35, 0, 180)),
    ):
        ld = bpy.data.lights.new(nm, type="SUN")
        ld.energy = energy
        ld.color = col
        ld.angle = math.radians(3.0)
        lo = bpy.data.objects.new(nm, ld)
        lo.rotation_euler = tuple(math.radians(a) for a in rot)
        sc.collection.objects.link(lo)

    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    arm = next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
    if arm is not None:
        arm.rotation_euler = (0.0, 0.0, math.radians(yaw_deg))
        act = bpy.data.actions.get(clip)
        if act is not None:
            if arm.animation_data is None:
                arm.animation_data_create()
            arm.animation_data.action = act
            sc.frame_set(frame)

    stats = validate_npc_glb(glb_path, expected_min_tris=1, allow_submerged=True, allow_float=True, min_joints=1)
    h = max(0.5, stats["boundsMeters"]["height"])
    w_m = max(0.5, stats["boundsMeters"]["width"])
    d_m = max(0.5, stats["boundsMeters"]["depth"])
    radius = max(h, w_m, d_m) * 1.45

    cam_d = bpy.data.cameras.new("StudioCam")
    cam_d.lens = 45.0
    cam_o = bpy.data.objects.new("StudioCam", cam_d)
    sc.collection.objects.link(cam_o)
    sc.camera = cam_o
    cam_o.location = Vector((0.0, -radius * 1.55, h * 0.65))
    direction = Vector((0.0, 0.0, h * 0.48)) - cam_o.location
    cam_o.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    out_png = Path(out_png)
    out_png.parent.mkdir(parents=True, exist_ok=True)
    sc.render.filepath = str(out_png)
    bpy.ops.render.render(write_still=True)
    return out_png
