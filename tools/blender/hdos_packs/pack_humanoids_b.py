#!/usr/bin/env python3
"""
Open OldRune (HDOS Studio Edition) — Wave 21 Humanoid Mage, Merchant, Citizen & Fairy Pack
(Blender 4.5.9 LTS headless -> exact 18 rigged & animated GLBs in public/assets/models/npcs/)

Run all 18 + strict validation:
  blender --background --python tools/blender/hdos_packs/pack_humanoids_b.py

Optional fast subset rebuild:
  blender --background --python tools/blender/hdos_packs/pack_humanoids_b.py -- --only man,fairy

Optional Cycles QA renders:
  blender --background --python tools/blender/hdos_packs/pack_humanoids_b.py -- --preview /tmp/w21_humanoids_b_qa

Strict Studio Quality Targets:
  - Exact 18 GLBs: man, woman, shopkeeper, banker, ge_clerk, cook, guide,
    monk, monk_of_zamorak, druid, chaos_druid, dark_wizard, wizard_blue,
    archmage, witch, farmer, sailor, fairy
  - 2,600 - 4,400 tris each, <= 3 materials per GLB
  - Sculpted faces, expressive hair/hats/hoods/robes/props
  - Smooth per-vertex lateral-split L/R skirt/robe/apron/coat-tail skinning (0 frozen leg tubes!)
  - Smooth BEZIER AUTO_CLAMPED 4 clips: idle, walk, attack, death (30 FPS)
  - 0 NaNs, 0 zero-weights, <= 4 bone influences/vert, grounded minY +/-0.015m (hovering fairy allow_float=True)
"""

import bpy
from mathutils import Vector, Euler
import math
import sys
from pathlib import Path

# Ensure hdos_packs directory is importable regardless of Blender cwd
THIS_DIR = Path(__file__).resolve().parent
if str(THIS_DIR) not in sys.path:
    sys.path.insert(0, str(THIS_DIR))

from hdos_sculpt import (
    NPC_OUT_DIR,
    HdosMeshBuilder,
    clear_scene,
    make_hdos_material,
    create_armature,
    author_action,
    make_human_bone_defs,
    author_humanoid_4_clips,
    up_rot,
    limb_L,
    limb_R,
    cape_rot,
    to_srgb,
    shade_srgb,
    lerp_srgb,
    export_glb,
    validate_npc_glb,
    render_quick_preview,
)

# ==============================================================================
# SKINNING & PER-VERTEX LOFT HELPERS (ZERO FROZEN LEG TUBES!)
# ==============================================================================
def make_skirt_weights(pelvis_w: float, thigh_w: float, shin_w: float, scale: float = 1.0, spread: float = 0.112):
    """
    Per-vertex lateral-split L/R weight evaluator for flowing skirts, robes, aprons & coat-tails.
    Strictly <= 4 bones per vertex (keep either pelvis_w==0 or shin_w==0 on any single ring).
    """
    def _w(p):
        u = max(-1.0, min(1.0, p[0] / (spread * scale)))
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
    return _w


def add_skinned_loft(
    mb: HdosMeshBuilder,
    rings,
    color,
    cap_bottom=False,
    cap_top=True,
    smooth=True,
    ao_strength=1.0,
    ring_colors=None,
    checkered_color=None,
    top_color=None,
    bottom_color=None,
    color_fn=None,
):
    """
    Drop-in loft builder for HdosMeshBuilder supporting callable per-vertex weights `w(p)`
    so skirts, robes, aprons, and split coat-tails track Thigh_L/R and Shin_L/R smoothly!
    """
    rgb_default = to_srgb(color)
    rgb_alt = to_srgb(checkered_color) if checkered_color else None
    bm_rings = []
    centers = []
    for r in rings:
        if isinstance(r, dict):
            c = Vector(r["c"])
            rx = r["rx"]
            ry = r["ry"]
            n = r.get("n", 14)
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
            bm_rings.append([mb._add_vert(p, w(p) if callable(w) else w) for p in pts])
            centers.append(c)
        else:
            pts, w = r
            bm_rings.append([mb._add_vert(p, w(p) if callable(w) else w) for p in pts])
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
            f = mb._add_face([r0[i], r0[j], r1[j], r1[i]], f_rgb, ao_strength, smooth)
            if f:
                if color_fn is not None:
                    override = color_fn(f.calc_center_median(), ri, i, n)
                    if override is not None:
                        mb.face_colors[f] = to_srgb(override)
                created.append(f)

    if cap_bottom and len(bm_rings[0]) >= 3:
        bc = to_srgb(bottom_color) if bottom_color is not None else rgb_default
        rev = list(reversed(bm_rings[0]))
        for i in range(1, len(rev) - 1):
            f = mb._add_face([rev[0], rev[i], rev[i + 1]], bc, ao_strength, smooth=False)
            if f:
                created.append(f)
    if cap_top and len(bm_rings[-1]) >= 3:
        tc = to_srgb(top_color) if top_color is not None else rgb_default
        top_v = list(bm_rings[-1])
        for i in range(1, len(top_v) - 1):
            f = mb._add_face([top_v[0], top_v[i], top_v[i + 1]], tc, ao_strength, smooth=False)
            if f:
                created.append(f)

    mid_c = sum(centers, Vector()) / max(1, len(centers))
    mb._ensure_outward(created, mid_c)
    return created, bm_rings


def add_curved_panel_grid(mb: HdosMeshBuilder, rows_spec, color, color_fn=None, smooth=True, ao_strength=0.95):
    """
    Build a solid two-sided cloth panel (apron, tabard, coat-tail flap, petal, stole) from
    rows_spec = list of (row_pts, thickness, normal_hint_vec, weight_or_fn).
    All rows must have identical point counts.
    """
    c_main = to_srgb(color)
    c_back = shade_srgb(c_main, 0.78)
    f_grid = []
    b_grid = []
    all_pts = []
    for pts, thick, nh, w_spec in rows_spec:
        nvec = Vector(nh).normalized() * (thick * 0.5)
        rf, rb = [], []
        for p in pts:
            pv = Vector(p)
            all_pts.append(pv)
            w = w_spec(p) if callable(w_spec) else w_spec
            rf.append(mb._add_vert(pv + nvec, w))
            rb.append(mb._add_vert(pv - nvec, w))
        f_grid.append(rf)
        b_grid.append(rb)

    n_rows = len(f_grid)
    n_cols = len(f_grid[0])
    faces = []
    for r in range(n_rows - 1):
        for k in range(n_cols - 1):
            f1 = mb._add_face([f_grid[r][k], f_grid[r][k + 1], f_grid[r + 1][k + 1], f_grid[r + 1][k]], c_main, ao_strength, smooth)
            f2 = mb._add_face([b_grid[r][k + 1], b_grid[r][k], b_grid[r + 1][k], b_grid[r + 1][k + 1]], c_back, ao_strength, smooth)
            if f1:
                if color_fn is not None:
                    ov = color_fn(f1.calc_center_median(), r, k, n_rows - 1, n_cols - 1)
                    if ov is not None:
                        mb.face_colors[f1] = to_srgb(ov)
                faces.append(f1)
            if f2:
                faces.append(f2)
    # Close perimeter edges cleanly
    for k in range(n_cols - 1):
        ft = mb._add_face([b_grid[0][k], b_grid[0][k + 1], f_grid[0][k + 1], f_grid[0][k]], c_back, ao_strength, False)
        fb = mb._add_face([f_grid[-1][k], f_grid[-1][k + 1], b_grid[-1][k + 1], b_grid[-1][k]], c_back, ao_strength, False)
        if ft:
            faces.append(ft)
        if fb:
            faces.append(fb)
    for r in range(n_rows - 1):
        fl = mb._add_face([b_grid[r][0], f_grid[r][0], f_grid[r + 1][0], b_grid[r + 1][0]], c_back, ao_strength, False)
        fr = mb._add_face([f_grid[r][-1], b_grid[r][-1], b_grid[r + 1][-1], f_grid[r + 1][-1]], c_back, ao_strength, False)
        if fl:
            faces.append(fl)
        if fr:
            faces.append(fr)
    if all_pts:
        mb._ensure_outward(faces, sum(all_pts, Vector()) / len(all_pts))
    return faces


# ==============================================================================
# SHARED ANATOMICAL HDOS STUDIO SCULPTING MODULES
# ==============================================================================
class RigMetrics:
    """Exact bone-matched coordinates for any humanoid scale/hunch/hover/gender."""
    def __init__(self, scale=1.0, shoulder_w=0.205, hip_x=0.098, hunch_y=0.0, z_hover=0.0, female=False, build="normal"):
        self.s = scale
        self.sw = shoulder_w * scale
        self.hx = hip_x * scale
        self.hy = hunch_y * scale
        self.zh = z_hover
        self.female = female
        self.build = build

        s = scale
        self.z_hip = 0.86 * s + z_hover
        self.z_knee = 0.46 * s + z_hover
        self.z_ankle = 0.10 * s + z_hover
        self.z_spine = self.z_hip + 0.16 * s
        self.z_chest = self.z_spine + 0.20 * s
        self.z_neck = self.z_chest + 0.22 * s
        self.z_head0 = self.z_neck + 0.07 * s
        self.z_head1 = self.z_head0 + 0.24 * s
        self.z_sh = self.z_neck - 0.04 * s
        self.z_elb = self.z_sh - 0.27 * s
        self.z_wri = self.z_elb - 0.25 * s
        self.z_hand = self.z_wri - 0.10 * s
        self.hy_head = self.hy * 1.15

        if female:
            self.hip_w = 0.162 * s
            self.waist_w = 0.116 * s
            self.chest_w = 0.188 * s
            self.arm_r = 0.84
        elif build == "hearty":
            self.hip_w = 0.172 * s
            self.waist_w = 0.164 * s
            self.chest_w = 0.236 * s
            self.arm_r = 1.06
        elif build == "broad":
            self.hip_w = 0.164 * s
            self.waist_w = 0.150 * s
            self.chest_w = 0.244 * s
            self.arm_r = 1.08
        elif build == "slender":
            self.hip_w = 0.150 * s
            self.waist_w = 0.104 * s
            self.chest_w = 0.172 * s
            self.arm_r = 0.78
        else:
            self.hip_w = 0.158 * s
            self.waist_w = 0.144 * s
            self.chest_w = 0.226 * s
            self.arm_r = 0.98

    def hand_grip_pos(self, side="R"):
        sx = -1.0 if side == "R" else 1.0
        return Vector((sx * (self.sw + 0.035 * self.s), self.hy - 0.044 * self.s, self.z_hand + 0.042 * self.s))


def build_human_armature(name: str, m: RigMetrics, cape_chain=False, fairy_wings=False):
    defs = make_human_bone_defs(
        scale=m.s,
        shoulder_w=m.sw / m.s,
        hip_x=m.hx / m.s,
        hunch_y=m.hy / m.s,
        cape_chain=cape_chain,
    )
    if abs(m.zh) > 1e-5:
        shifted = []
        for bname, head, tail, parent, align_z in defs:
            if bname == "Root":
                shifted.append((bname, head, tail, parent, align_z))
            else:
                shifted.append((
                    bname,
                    (head[0], head[1], head[2] + m.zh),
                    (tail[0], tail[1], tail[2] + m.zh),
                    parent,
                    align_z,
                ))
        defs = shifted
    if fairy_wings:
        s = m.s
        hy = m.hy
        defs.extend([
            ("Wing_L", ( 0.055 * s, hy + 0.088 * s, m.z_sh - 0.04 * s), ( 0.56 * s, hy + 0.26 * s, m.z_sh + 0.24 * s), "Chest", None),
            ("Wing_R", (-0.055 * s, hy + 0.088 * s, m.z_sh - 0.04 * s), (-0.56 * s, hy + 0.26 * s, m.z_sh + 0.24 * s), "Chest", None),
        ])
    return create_armature(name, defs)


def sculpt_head_and_face(
    mb_matte: HdosMeshBuilder,
    mb_glow: HdosMeshBuilder,
    m: RigMetrics,
    skin_hex="#E2B692",
    eye_hex="#2E4A66",
    brow_hex="#4A321F",
    lip_hex="#8A5248",
    glow_eye_hex=None,
    shadowed_face=False,
    fae_ears=False,
    rosy_cheeks=False,
    nose_scale=1.0,
    stern_brows=False,
):
    """
    Sculpt expressive HDOS character head, neck, cheekbones, chin, nose bridge, anatomical ears,
    contoured eyelids/sclera/iris/catchlight (or sinister glowing eyes), arched brows & lips.
    """
    s = m.s
    hy = m.hy
    hyh = m.hy_head
    z0 = m.z_head0
    hw = {"Head": 1.0}

    skin_rgb = to_srgb(skin_hex if not shadowed_face else "#1B1720")
    skin_sh = shade_srgb(skin_rgb, 0.88)
    skin_deep = shade_srgb(skin_rgb, 0.78)
    skin_hi = shade_srgb(skin_rgb, 1.06)

    # Neck smoothly blending Chest -> Neck -> Head
    mb_matte.add_loft([
        {"c": (0, hy - 0.004 * s, m.z_chest + 0.165 * s), "rx": 0.084 * s, "ry": 0.068 * s, "n": 12, "w": {"Chest": 0.75, "Neck": 0.25}},
        {"c": (0, hy + 0.000 * s, m.z_neck - 0.008 * s),  "rx": 0.052 * s, "ry": 0.052 * s, "n": 12, "w": {"Chest": 0.30, "Neck": 0.70}},
        {"c": (0, hyh - 0.004 * s, z0 - 0.018 * s),       "rx": 0.044 * s, "ry": 0.046 * s, "n": 12, "w": {"Neck": 0.65, "Head": 0.35}},
        {"c": (0, hyh - 0.006 * s, z0 + 0.028 * s),       "rx": 0.042 * s, "ry": 0.045 * s, "n": 12, "w": hw},
    ], color=skin_rgb, ring_colors=[skin_sh, skin_rgb, skin_rgb], cap_bottom=True, cap_top=False, smooth=True)

    # Sculpted 14-sided head with tapered feminine or heroic jawline
    jaw_rx = 0.052 if m.female else 0.060
    cheek_rx = 0.078 if m.female else 0.084
    brow_rx = 0.084 if m.female else 0.091
    mb_matte.add_loft([
        {"c": (0, hyh - 0.040 * s, z0 - 0.003 * s), "rx": 0.025 * s,    "ry": 0.038 * s, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 1.24},
        {"c": (0, hyh - 0.023 * s, z0 + 0.030 * s), "rx": jaw_rx * s,   "ry": 0.074 * s, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 1.14},
        {"c": (0, hyh - 0.011 * s, z0 + 0.076 * s), "rx": cheek_rx * s, "ry": 0.092 * s, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 1.09},
        {"c": (0, hyh - 0.009 * s, z0 + 0.118 * s), "rx": (cheek_rx + 0.003) * s, "ry": 0.094 * s, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 1.01},
        {"c": (0, hyh - 0.006 * s, z0 + 0.152 * s), "rx": brow_rx * s,  "ry": 0.103 * s, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 1.08},
        {"c": (0, hyh + 0.002 * s, z0 + 0.205 * s), "rx": (brow_rx - 0.006) * s, "ry": 0.098 * s, "n": 14, "rot": math.pi / 14, "w": hw},
        {"c": (0, hyh + 0.006 * s, z0 + 0.244 * s), "rx": 0.044 * s,    "ry": 0.056 * s, "n": 14, "rot": math.pi / 14, "w": hw},
    ], color=skin_rgb, ring_colors=[skin_sh, skin_rgb, skin_hi, skin_rgb, skin_hi, skin_rgb], cap_bottom=True, cap_top=True, smooth=True)

    # Sculpted nose bridge & tip
    ns = nose_scale
    mb_matte.add_loft([
        {"c": (0, hyh - 0.096 * s, z0 + 0.079 * s),             "rx": 0.011 * s * ns, "ry": 0.012 * s * ns, "n": 8, "w": hw},
        {"c": (0, hyh - (0.111 + 0.008 * (ns - 1.0)) * s, z0 + 0.088 * s), "rx": 0.010 * s * ns, "ry": 0.012 * s * ns, "n": 8, "w": hw},
        {"c": (0, hyh - 0.108 * s, z0 + 0.105 * s),             "rx": 0.009 * s,      "ry": 0.010 * s,      "n": 8, "w": hw},
        {"c": (0, hyh - 0.098 * s, z0 + 0.130 * s),             "rx": 0.007 * s,      "ry": 0.008 * s,      "n": 8, "w": hw},
    ], color=skin_hi, ring_colors=[skin_sh, skin_hi, skin_hi], cap_bottom=True, cap_top=True, smooth=True)

    # Subtle sculpted chin & rosy cheeks if requested
    if not shadowed_face:
        mb_matte.add_lobe((0.0, hyh - 0.073 * s, z0 + 0.010 * s), (0.018 * s, 0.017 * s, 0.013 * s), skin_hi, hw, subdiv=1, smooth=True)
        if rosy_cheeks:
            cheek_col = lerp_srgb(skin_rgb, "#D96A64", 0.34)
            for sx in (-1.0, 1.0):
                mb_matte.add_lobe((sx * 0.050 * s, hyh - 0.084 * s, z0 + 0.078 * s), (0.020 * s, 0.012 * s, 0.014 * s), cheek_col, hw, subdiv=1, smooth=True, ao_strength=0.4)

    # Anatomical ears (or delicate pointed fae ears for fairy)
    for sx in (-1.0, 1.0):
        if fae_ears:
            mb_matte.add_horn([
                ((sx * 0.076 * s, hyh + 0.004 * s, z0 + 0.104 * s), 0.014 * s, 0.020 * s, hw),
                ((sx * 0.114 * s, hyh + 0.022 * s, z0 + 0.118 * s), 0.010 * s, 0.012 * s, hw),
                ((sx * 0.146 * s, hyh + 0.044 * s, z0 + 0.134 * s), 0.002 * s, 0.002 * s, hw),
            ], color=skin_rgb, tip_color=skin_hi, n_sides=6, smooth=True)
        elif not shadowed_face:
            mb_matte.add_lobe(
                (sx * (cheek_rx + 0.006) * s, hyh + 0.005 * s, z0 + 0.106 * s),
                (0.013 * s, 0.020 * s, 0.029 * s), skin_rgb, hw, subdiv=1, smooth=True,
                rot_euler=(0.0, sx * math.radians(10), sx * math.radians(-14)),
            )

    # Expressive eyes + brows
    for sx in (-1.0, 1.0):
        ex = sx * 0.032 * s
        ey = hyh - 0.097 * s
        ez = z0 + 0.118 * s
        ew = 0.013 * s
        eh = 0.0085 * s
        if glow_eye_hex is not None:
            # Sinister gleaming glowing eyes in emissive submesh
            mb_glow.add_lobe(
                (ex, ey - 0.004 * s, ez), (ew * 1.15, 0.006 * s, eh * 0.82),
                glow_eye_hex, hw, subdiv=1, smooth=True, ao_strength=0.0,
                rot_euler=(0.0, sx * math.radians(12), sx * math.radians(-10)),
            )
            if not shadowed_face:
                mb_matte.add_wedge(
                    (ex, ey - 0.004 * s, ez + eh * 1.85), (ew * 2.6, 0.008 * s, 0.008 * s),
                    taper_top=(0.85, 0.78), color=brow_hex, weights=hw,
                    rot_euler=(0.0, sx * math.radians(16), sx * math.radians(10)), smooth=False, ao_strength=0.1,
                )
        else:
            dy_out = 0.004 * s
            # Sclera strip curved subtly around face
            pts_sc = [
                (ex - sx * ew * 1.15, ey,          ez - eh * 0.85),
                (ex + sx * ew * 1.15, ey + dy_out, ez - eh * 0.85),
                (ex + sx * ew * 1.15, ey + dy_out, ez + eh * 0.85),
                (ex - sx * ew * 1.15, ey,          ez + eh * 0.85),
            ]
            if sx < 0:
                pts_sc = [pts_sc[1], pts_sc[0], pts_sc[3], pts_sc[2]]
            mb_matte.add_quad_patch(*pts_sc, color="#F0EEE8", weights=hw, ao_strength=0.04)
            # Colored iris
            mb_matte.add_quad_patch(
                (ex - ew * 0.72, ey - 0.0014 * s, ez - eh * 0.88),
                (ex + ew * 0.72, ey - 0.0014 * s, ez - eh * 0.88),
                (ex + ew * 0.72, ey - 0.0014 * s, ez + eh * 0.88),
                (ex - ew * 0.72, ey - 0.0014 * s, ez + eh * 0.88),
                color=eye_hex, weights=hw, ao_strength=0.04,
            )
            # Pupil
            mb_matte.add_quad_patch(
                (ex - ew * 0.36, ey - 0.0020 * s, ez - eh * 0.48),
                (ex + ew * 0.36, ey - 0.0020 * s, ez - eh * 0.48),
                (ex + ew * 0.36, ey - 0.0020 * s, ez + eh * 0.48),
                (ex - ew * 0.36, ey - 0.0020 * s, ez + eh * 0.48),
                color="#100E12", weights=hw, ao_strength=0.02,
            )
            # Crisp catchlight glint
            mb_matte.add_quad_patch(
                (ex + ew * 0.12, ey - 0.0026 * s, ez + eh * 0.12),
                (ex + ew * 0.50, ey - 0.0026 * s, ez + eh * 0.12),
                (ex + ew * 0.50, ey - 0.0026 * s, ez + eh * 0.56),
                (ex + ew * 0.12, ey - 0.0026 * s, ez + eh * 0.56),
                color="#FFFFFF", weights=hw, ao_strength=0.0,
            )
            # Upper lash line (extra refined for feminine characters)
            lash_h = 0.0042 * s if m.female else 0.0028 * s
            mb_matte.add_quad_patch(
                (ex - ew * 1.10, ey - 0.0018 * s, ez + eh * 0.76),
                (ex + ew * 1.10, ey - 0.0018 * s, ez + eh * 0.76),
                (ex + ew * 1.16, ey - 0.0018 * s, ez + eh * 0.76 + lash_h),
                (ex - ew * 1.16, ey - 0.0018 * s, ez + eh * 0.76 + lash_h),
                color="#1E1816", weights=hw, ao_strength=0.05,
            )
            # Contoured sculpted eyebrow
            brow_tilt = (14 if stern_brows else (-8 if m.female else -5))
            brow_h = 0.0055 * s if m.female else 0.0075 * s
            mb_matte.add_wedge(
                (ex, ey - 0.002 * s, ez + eh * 2.0), (ew * 2.55, 0.007 * s, brow_h),
                taper_top=(0.86, 0.78), color=brow_hex, weights=hw,
                rot_euler=(0.0, sx * math.radians(brow_tilt), sx * math.radians(10)), smooth=False, ao_strength=0.08,
            )

    # Sculpted mouth & lower lip contour
    if not shadowed_face:
        mw = 0.018 * s if m.female else 0.021 * s
        mb_matte.add_quad_patch(
            (-mw, hyh - 0.095 * s, z0 + 0.050 * s), (mw, hyh - 0.095 * s, z0 + 0.050 * s),
            (mw * 0.85, hyh - 0.095 * s, z0 + 0.057 * s), (-mw * 0.85, hyh - 0.095 * s, z0 + 0.057 * s),
            color=lip_hex, weights=hw, ao_strength=0.08,
        )
        mb_matte.add_lobe((0.0, hyh - 0.091 * s, z0 + 0.044 * s), (0.014 * s, 0.007 * s, 0.005 * s), skin_hi, hw, subdiv=1, smooth=True)


def sculpt_arms_and_hands(
    mb_matte: HdosMeshBuilder,
    m: RigMetrics,
    upper_color="#3468A6",
    lower_color=None,
    cuff_color=None,
    hand_color="#E2B692",
    sleeve_style="fitted",  # "fitted" | "rolled" | "bell" | "puffed_short" | "bare"
    ring_color_fn=None,
    upper_ring_colors=None,
):
    """
    Sculpt smooth anatomical arms (fitted sleeves, rolled sleeves showing bare forearms,
    flowing bell wizard/monk sleeves, feminine puffed sleeves, or bare fae arms) + sculpted hands.
    """
    s = m.s
    hy = m.hy
    sw = m.sw
    ar = m.arm_r
    c_up = to_srgb(upper_color)
    c_lo = to_srgb(lower_color if lower_color is not None else upper_color)
    c_cf = to_srgb(cuff_color if cuff_color is not None else shade_srgb(c_lo, 0.86))
    c_ha = to_srgb(hand_color)
    c_ha_hi = shade_srgb(c_ha, 1.04)
    c_ha_sh = shade_srgb(c_ha, 0.92)

    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh_b, ua_b, fa_b, ha_b = f"Shoulder_{side}", f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        x_sh = sx * (sw - 0.040 * s)
        x_dl = sx * (sw - 0.004 * s)
        x_bi = sx * (sw + 0.016 * s)
        x_el = sx * (sw + 0.025 * s)
        x_uf = sx * (sw + 0.029 * s)
        x_lf = sx * (sw + 0.033 * s)
        x_wr = sx * (sw + 0.035 * s)

        if sleeve_style == "bell":
            # Flowing wizard / monk / druid / witch bell sleeves with contrasting trim cuff
            pts = [
                ((x_sh, hy + 0.000,      m.z_sh - 0.008 * s), 0.062 * ar * s, 0.062 * ar * s, {"Chest": 0.60, sh_b: 0.40}),
                ((x_dl, hy + 0.002 * s,  m.z_sh - 0.042 * s), 0.068 * ar * s, 0.068 * ar * s, {"Chest": 0.24, sh_b: 0.36, ua_b: 0.40}),
                ((x_bi, hy + 0.009 * s,  m.z_sh - 0.165 * s), 0.064 * ar * s, 0.064 * ar * s, {ua_b: 1.0}),
                ((x_el, hy + 0.015 * s,  m.z_elb),            0.066 * ar * s, 0.068 * ar * s, {ua_b: 0.50, fa_b: 0.50}),
                ((x_uf, hy + 0.004 * s,  m.z_elb - 0.082 * s), 0.074 * ar * s, 0.076 * ar * s, {fa_b: 1.0}),
                ((x_lf, hy - 0.010 * s,  m.z_wri + 0.052 * s), 0.086 * ar * s, 0.090 * ar * s, {fa_b: 0.90, ha_b: 0.10}),
                ((x_wr, hy - 0.018 * s,  m.z_wri + 0.012 * s), 0.088 * ar * s, 0.092 * ar * s, {fa_b: 0.80, ha_b: 0.20}),
                ((x_wr, hy - 0.018 * s,  m.z_wri + 0.034 * s), 0.038 * ar * s, 0.038 * ar * s, {fa_b: 0.80, ha_b: 0.20}),
            ]
            rcols = [c_up, c_up, c_up, c_lo, c_lo, c_cf, shade_srgb(c_up, 0.52)]
            mb_matte.add_limb(pts, color=c_up, ring_colors=rcols, n_sides=12, cap_start=True, cap_end=True, smooth=True)
        elif sleeve_style == "rolled":
            # Rolled linen shirt upper sleeve + crisp folded cuff roll + bare forearm!
            pts_up = [
                ((x_sh, hy + 0.000,      m.z_sh - 0.008 * s), 0.056 * ar * s, 0.056 * ar * s, {"Chest": 0.62, sh_b: 0.38}),
                ((x_dl, hy + 0.002 * s,  m.z_sh - 0.042 * s), 0.062 * ar * s, 0.060 * ar * s, {"Chest": 0.25, sh_b: 0.35, ua_b: 0.40}),
                ((x_bi, hy + 0.009 * s,  m.z_sh - 0.165 * s), 0.058 * ar * s, 0.057 * ar * s, {ua_b: 1.0}),
                ((x_el, hy + 0.014 * s,  m.z_elb + 0.012 * s), 0.054 * ar * s, 0.054 * ar * s, {ua_b: 0.65, fa_b: 0.35}),
                ((x_el, hy + 0.014 * s,  m.z_elb - 0.018 * s), 0.061 * ar * s, 0.061 * ar * s, {ua_b: 0.45, fa_b: 0.55}),
                ((x_uf, hy + 0.008 * s,  m.z_elb - 0.042 * s), 0.058 * ar * s, 0.058 * ar * s, {ua_b: 0.25, fa_b: 0.75}),
            ]
            r_up = upper_ring_colors if upper_ring_colors is not None else [c_up, c_up, c_up, c_cf, c_cf]
            mb_matte.add_limb(pts_up, color=c_up, ring_colors=r_up, n_sides=12, cap_start=True, cap_end=True, smooth=True, color_fn=ring_color_fn)
            pts_lo = [
                ((x_el, hy + 0.012 * s,  m.z_elb - 0.015 * s), 0.046 * ar * s, 0.046 * ar * s, {ua_b: 0.40, fa_b: 0.60}),
                ((x_uf, hy + 0.004 * s,  m.z_elb - 0.085 * s), 0.048 * ar * s, 0.047 * ar * s, {fa_b: 1.0}),
                ((x_lf, hy - 0.010 * s,  m.z_wri + 0.065 * s), 0.039 * ar * s, 0.038 * ar * s, {fa_b: 0.90, ha_b: 0.10}),
                ((x_wr, hy - 0.020 * s,  m.z_wri - 0.005 * s), 0.034 * ar * s, 0.033 * ar * s, {fa_b: 0.72, ha_b: 0.28}),
            ]
            mb_matte.add_limb(pts_lo, color=c_lo, n_sides=10, cap_start=True, cap_end=True, smooth=True)
        elif sleeve_style == "puffed_short":
            # Graceful feminine puffed upper sleeve + sleek fitted forearm sleeve
            pts = [
                ((x_sh, hy + 0.000,      m.z_sh - 0.006 * s), 0.052 * ar * s, 0.052 * ar * s, {"Chest": 0.62, sh_b: 0.38}),
                ((x_dl, hy + 0.002 * s,  m.z_sh - 0.044 * s), 0.072 * ar * s, 0.072 * ar * s, {"Chest": 0.24, sh_b: 0.36, ua_b: 0.40}),
                ((x_bi, hy + 0.008 * s,  m.z_sh - 0.135 * s), 0.068 * ar * s, 0.068 * ar * s, {ua_b: 1.0}),
                ((x_el, hy + 0.013 * s,  m.z_elb + 0.028 * s), 0.044 * ar * s, 0.044 * ar * s, {ua_b: 0.70, fa_b: 0.30}),
                ((x_el, hy + 0.014 * s,  m.z_elb - 0.010 * s), 0.043 * ar * s, 0.044 * ar * s, {ua_b: 0.45, fa_b: 0.55}),
                ((x_uf, hy + 0.004 * s,  m.z_elb - 0.088 * s), 0.044 * ar * s, 0.042 * ar * s, {fa_b: 1.0}),
                ((x_lf, hy - 0.010 * s,  m.z_wri + 0.062 * s), 0.037 * ar * s, 0.036 * ar * s, {fa_b: 0.90, ha_b: 0.10}),
                ((x_wr, hy - 0.020 * s,  m.z_wri),             0.036 * ar * s, 0.035 * ar * s, {fa_b: 0.75, ha_b: 0.25}),
            ]
            rcols = [c_up, c_up, c_up, shade_srgb(c_up, 0.94), c_lo, c_lo, c_cf]
            mb_matte.add_limb(pts, color=c_up, ring_colors=rcols, n_sides=12, cap_start=True, cap_end=True, smooth=True)
        else:  # fitted or bare
            pts = [
                ((x_sh, hy + 0.000,      m.z_sh - 0.008 * s), 0.054 * ar * s, 0.054 * ar * s, {"Chest": 0.64, sh_b: 0.36}),
                ((x_dl, hy + 0.002 * s,  m.z_sh - 0.042 * s), 0.059 * ar * s, 0.058 * ar * s, {"Chest": 0.26, sh_b: 0.34, ua_b: 0.40}),
                ((x_bi, hy + 0.009 * s,  m.z_sh - 0.165 * s), 0.054 * ar * s, 0.053 * ar * s, {ua_b: 1.0}),
                ((x_el, hy + 0.015 * s,  m.z_elb),            0.045 * ar * s, 0.046 * ar * s, {ua_b: 0.50, fa_b: 0.50}),
                ((x_uf, hy + 0.005 * s,  m.z_elb - 0.080 * s), 0.049 * ar * s, 0.047 * ar * s, {fa_b: 1.0}),
                ((x_lf, hy - 0.010 * s,  m.z_wri + 0.062 * s), 0.040 * ar * s, 0.039 * ar * s, {fa_b: 0.90, ha_b: 0.10}),
                ((x_wr, hy - 0.020 * s,  m.z_wri),             0.037 * ar * s, 0.036 * ar * s, {fa_b: 0.75, ha_b: 0.25}),
            ]
            rcols = [c_up, c_up, c_up, c_lo, c_lo, c_cf]
            mb_matte.add_limb(pts, color=c_up, ring_colors=rcols, n_sides=12, cap_start=True, cap_end=True, smooth=True, color_fn=ring_color_fn)

        # Sculpted metacarpal hand + fingers + opposable thumb
        hw = {ha_b: 1.0}
        hx = x_wr
        hs = 0.88 if m.female else 1.0
        mb_matte.add_loft([
            {"c": (hx,                    hy - 0.020 * s, m.z_wri),             "rx": 0.030 * hs * s, "ry": 0.033 * hs * s, "n": 10, "w": hw},
            {"c": (hx + sx * 0.002 * s,   hy - 0.030 * s, m.z_wri - 0.038 * s), "rx": 0.032 * hs * s, "ry": 0.042 * hs * s, "n": 10, "w": hw},
            {"c": (hx + sx * 0.001 * s,   hy - 0.038 * s, m.z_wri - 0.074 * s), "rx": 0.025 * hs * s, "ry": 0.037 * hs * s, "n": 10, "w": hw},
            {"c": (hx - sx * 0.004 * s,   hy - 0.042 * s, m.z_hand - 0.004 * s), "rx": 0.017 * hs * s, "ry": 0.024 * hs * s, "n": 10, "w": hw},
        ], color=c_ha, ring_colors=[c_ha, c_ha_hi, c_ha_sh], cap_bottom=True, cap_top=True, smooth=True)
        # Opposable thumb
        mb_matte.add_limb([
            ((hx - sx * 0.016 * s, hy - 0.040 * s, m.z_wri - 0.022 * s), 0.015 * hs * s, 0.015 * hs * s, hw),
            ((hx - sx * 0.030 * s, hy - 0.058 * s, m.z_wri - 0.050 * s), 0.012 * hs * s, 0.013 * hs * s, hw),
            ((hx - sx * 0.026 * s, hy - 0.066 * s, m.z_wri - 0.076 * s), 0.008 * hs * s, 0.009 * hs * s, hw),
        ], color=c_ha_sh, n_sides=6, smooth=True)


def sculpt_torso_core(
    mb_matte: HdosMeshBuilder,
    m: RigMetrics,
    torso_color="#3468A6",
    trim_color=None,
    belt_color="#5A3B22",
    collar_color=None,
    include_belt=True,
    color_fn=None,
    hem_z_off=0.0,
    extra_rx=0.0,
    extra_ry=0.0,
    feminine_bust=False,
):
    """Sculpt tailored 14-sided medieval torso (tunic, coat, bodice, robe upper) with collar & optional belt."""
    s = m.s
    hy = m.hy
    tc = to_srgb(torso_color)
    tc_trim = to_srgb(trim_color if trim_color is not None else shade_srgb(tc, 0.85))
    tc_col = to_srgb(collar_color if collar_color is not None else tc_trim)
    bc = to_srgb(belt_color) if belt_color else tc_trim
    bust_keel = 0.024 * s if (feminine_bust or m.female) else 0.012 * s

    mb_matte.add_loft([
        {"c": (0, hy * 0.00,           m.z_hip - 0.020 * s + hem_z_off), "rx": m.hip_w + 0.022 * s + extra_rx, "ry": 0.116 * s + extra_ry, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 1.0}},
        {"c": (0, hy * 0.15,           m.z_hip + 0.055 * s),             "rx": m.hip_w + 0.012 * s + extra_rx, "ry": 0.110 * s + extra_ry, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.72, "Spine": 0.28}},
        {"c": (0, hy * 0.35,           m.z_spine - 0.028 * s),           "rx": m.waist_w + 0.006 * s + extra_rx, "ry": 0.098 * s + extra_ry, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.25, "Spine": 0.75}},
        {"c": (0, hy * 0.55,           m.z_spine + 0.042 * s),           "rx": m.waist_w + 0.018 * s + extra_rx, "ry": 0.104 * s + extra_ry, "n": 14, "rot": math.pi / 14, "w": {"Spine": 0.80, "Chest": 0.20}},
        {"c": (0, hy * 0.78 - 0.006 * s, m.z_chest + 0.010 * s),         "rx": m.chest_w * 0.90 + extra_rx,      "ry": 0.118 * s + extra_ry, "n": 14, "rot": math.pi / 14, "w": {"Spine": 0.22, "Chest": 0.78}, "keel_front": bust_keel},
        {"c": (0, hy * 0.95 - 0.007 * s, m.z_chest + 0.135 * s),         "rx": m.chest_w + extra_rx,             "ry": 0.122 * s + extra_ry, "n": 14, "rot": math.pi / 14, "w": {"Chest": 1.0}, "keel_front": bust_keel * 0.85},
        {"c": (0, hy + 0.002 * s,      m.z_neck - 0.004 * s),            "rx": m.chest_w * 0.68 + extra_rx * 0.5, "ry": 0.090 * s + extra_ry * 0.5, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.88, "Neck": 0.12}},
    ], color=tc, ring_colors=[tc_trim, tc, bc if include_belt else tc, tc, tc, tc], cap_bottom=True, cap_top=True, smooth=True, color_fn=color_fn)

    # Raised tailored collar ring
    mb_matte.add_loft([
        {"c": (0, hy + 0.002 * s, m.z_neck - 0.020 * s), "rx": 0.092 * s, "ry": 0.078 * s, "n": 12, "w": {"Chest": 0.80, "Neck": 0.20}},
        {"c": (0, hy + 0.004 * s, m.z_neck + 0.016 * s), "rx": 0.076 * s, "ry": 0.068 * s, "n": 12, "w": {"Chest": 0.42, "Neck": 0.58}},
    ], color=tc_col, cap_bottom=False, cap_top=True, smooth=True)


def sculpt_belt_and_buckle(mb_matte: HdosMeshBuilder, mb_metal: HdosMeshBuilder, m: RigMetrics, belt_hex="#5A3B22", buckle_hex="#D8AF44", z_off=0.0, rope=False):
    s = m.s
    hy = m.hy * 0.35
    zb = m.z_spine - 0.025 * s + z_off
    rx = m.waist_w + 0.016 * s
    ry = 0.106 * s
    if rope:
        # Twisted/knotted monastic hemp rope cord
        mb_matte.add_loft([
            {"c": (0, hy, zb - 0.024 * s), "rx": rx + 0.004 * s, "ry": ry + 0.004 * s, "n": 14, "w": {"Pelvis": 0.42, "Spine": 0.58}, "flute_amp": 0.04, "flute_freq": 7},
            {"c": (0, hy, zb),             "rx": rx + 0.012 * s, "ry": ry + 0.012 * s, "n": 14, "w": {"Pelvis": 0.30, "Spine": 0.70}, "flute_amp": 0.05, "flute_freq": 7},
            {"c": (0, hy, zb + 0.024 * s), "rx": rx + 0.004 * s, "ry": ry + 0.004 * s, "n": 14, "w": {"Pelvis": 0.20, "Spine": 0.80}, "flute_amp": 0.04, "flute_freq": 7},
        ], color=belt_hex, cap_bottom=True, cap_top=True, smooth=True)
        # Rope knot + two hanging tasseled cord tails on left-front hip
        kw = {"Pelvis": 0.75, "Spine": 0.25}
        mb_matte.add_lobe((0.068 * s, hy - ry * 0.96, zb), (0.024 * s, 0.022 * s, 0.024 * s), shade_srgb(belt_hex, 0.90), kw, subdiv=1, smooth=True)
        for dx, dz_end in ((0.056, -0.34), (0.088, -0.27)):
            tw = make_skirt_weights(0.35, 0.65, 0.0, s)
            p_top = (dx * s, hy - ry * 0.98, zb - 0.01 * s)
            p_mid = ((dx + 0.012) * s, hy - ry * 1.12, zb + dz_end * 0.5 * s)
            p_bot = ((dx + 0.018) * s, hy - ry * 1.24, zb + dz_end * s)
            mb_matte.add_limb([
                (p_top, 0.013 * s, 0.012 * s, kw),
                (p_mid, 0.012 * s, 0.011 * s, tw(p_mid)),
                (p_bot, 0.017 * s, 0.015 * s, tw(p_bot)),
            ], color=belt_hex, n_sides=6, smooth=True)
    else:
        b_edge = shade_srgb(belt_hex, 0.78)
        mb_matte.add_loft([
            {"c": (0, hy, zb - 0.028 * s), "rx": rx,            "ry": ry,            "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.42, "Spine": 0.58}},
            {"c": (0, hy, zb),             "rx": rx + 0.004 * s, "ry": ry + 0.004 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.30, "Spine": 0.70}},
            {"c": (0, hy, zb + 0.028 * s), "rx": rx,            "ry": ry,            "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.20, "Spine": 0.80}},
        ], color=belt_hex, ring_colors=[b_edge, belt_hex], cap_bottom=True, cap_top=True, smooth=False)
        if buckle_hex is not None and mb_metal is not None:
            bw = {"Pelvis": 0.30, "Spine": 0.70}
            mb_metal.add_box((0.0, hy - ry - 0.008 * s, zb), (0.056 * s, 0.020 * s, 0.052 * s), color=buckle_hex, bevel=0.004 * s, weights=bw, smooth=False)
            mb_matte.add_box((0.0, hy - ry - 0.015 * s, zb), (0.028 * s, 0.012 * s, 0.026 * s), color=b_edge, weights=bw, smooth=False)


def sculpt_trousers_and_boots(
    mb_matte: HdosMeshBuilder,
    mb_metal: HdosMeshBuilder,
    m: RigMetrics,
    leg_color="#826A4A",
    boot_color="#4E341F",
    boot_style="cuffed",  # "cuffed" | "slipper" | "sandal" | "pointed" | "bare_shins"
    skin_color="#E2B692",
    include_upper_legs=True,
    ankle_start_z=None,
    flared_cuff=False,
    buckle_hex=None,
    leg_color_fn=None,
):
    """
    Sculpt articulated legs/trousers + grounded boots/slippers/sandals (EXACT minZ = m.zh!).
    For full-length robed NPCs, pass include_upper_legs=False to avoid hidden thigh tris & clipping.
    """
    s = m.s
    zh = m.zh
    lc = to_srgb(leg_color)
    lc_hi = shade_srgb(lc, 1.04)
    lc_sh = shade_srgb(lc, 0.88)
    bc = to_srgb(boot_color)
    bc_cuff = shade_srgb(bc, 1.15)
    bc_sole = shade_srgb(bc, 0.54)

    if include_upper_legs:
        mb_matte.add_loft([
            {"c": (0, 0.0, m.z_hip - 0.080 * s), "rx": m.hip_w - 0.004 * s, "ry": 0.098 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 1.0}},
            {"c": (0, 0.0, m.z_hip - 0.018 * s), "rx": m.hip_w - 0.010 * s, "ry": 0.092 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 1.0}},
            {"c": (0, 0.0, m.z_hip + 0.070 * s), "rx": m.hip_w - 0.024 * s, "ry": 0.082 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 0.72, "Spine": 0.28}},
        ], color=lc, cap_bottom=True, cap_top=True, smooth=True)

    for side, sx in (("L", 1.0), ("R", -1.0)):
        th_b, sh_b, ft_b = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        bx = sx * m.hx
        lr = 0.88 if m.female else 1.0

        if include_upper_legs:
            calf_r = 0.072 * s if flared_cuff else 0.062 * lr * s
            ank_r = 0.076 * s if flared_cuff else 0.044 * lr * s
            mb_matte.add_limb([
                ((bx * 0.96,  0.000,      m.z_hip - 0.025 * s),  0.068 * lr * s, 0.070 * lr * s, {"Pelvis": 0.65, th_b: 0.35}),
                ((bx,        -0.006 * s,  m.z_hip - 0.165 * s),  0.078 * lr * s, 0.080 * lr * s, {th_b: 1.0}),
                ((bx,        -0.014 * s,  m.z_knee + 0.055 * s), 0.064 * lr * s, 0.066 * lr * s, {th_b: 0.75, sh_b: 0.25}),
                ((bx,        -0.013 * s,  m.z_knee),             0.060 * lr * s, 0.063 * lr * s, {th_b: 0.50, sh_b: 0.50}),
                ((bx,         0.007 * s,  m.z_knee - 0.120 * s), calf_r,         calf_r * 1.03,  {sh_b: 1.0}),
                ((bx,         0.008 * s,  m.z_ankle + 0.095 * s), ank_r,         ank_r * 1.03,   {sh_b: 1.0}),
            ], color=lc, ring_colors=[lc, lc_hi, lc_sh, lc_hi, lc_sh], n_sides=12, cap_start=True, cap_end=True, smooth=True, color_fn=leg_color_fn)
        else:
            # Lower calves/ankles only (for skirted/robed NPCs — zero thigh poke-through!)
            z_top = ankle_start_z if ankle_start_z is not None else (m.z_knee - 0.06 * s)
            col_sh = to_srgb(skin_color) if boot_style in ("sandal", "bare_shins") else lc
            mb_matte.add_limb([
                ((bx, 0.002 * s, z_top),                  0.052 * lr * s, 0.054 * lr * s, {th_b: 0.35, sh_b: 0.65} if z_top > m.z_knee - 0.04 * s else {sh_b: 1.0}),
                ((bx, 0.006 * s, m.z_ankle + 0.180 * s),  0.052 * lr * s, 0.054 * lr * s, {sh_b: 1.0}),
                ((bx, 0.008 * s, m.z_ankle + 0.065 * s),  0.040 * lr * s, 0.042 * lr * s, {sh_b: 0.85, ft_b: 0.15}),
                ((bx, 0.008 * s, m.z_ankle - 0.008 * s),  0.038 * lr * s, 0.042 * lr * s, {sh_b: 0.35, ft_b: 0.65}),
            ], color=col_sh, n_sides=10, cap_start=True, cap_end=True, smooth=True)

        fw = {ft_b: 1.0}
        if boot_style == "cuffed":
            # Turned-down cuffed medieval leather boots
            mb_matte.add_loft([
                {"c": (bx, 0.008 * s, zh + 0.078 * s), "rx": 0.048 * lr * s, "ry": 0.054 * lr * s, "n": 12, "w": {sh_b: 0.30, ft_b: 0.70}},
                {"c": (bx, 0.008 * s, zh + 0.175 * s), "rx": 0.050 * lr * s, "ry": 0.053 * lr * s, "n": 12, "w": {sh_b: 0.90, ft_b: 0.10}},
                {"c": (bx, 0.006 * s, zh + 0.200 * s), "rx": 0.061 * lr * s, "ry": 0.063 * lr * s, "n": 12, "w": {sh_b: 1.0}},
                {"c": (bx, 0.006 * s, zh + 0.238 * s), "rx": 0.059 * lr * s, "ry": 0.061 * lr * s, "n": 12, "w": {sh_b: 1.0}},
            ], color=bc, ring_colors=[bc, bc_cuff, bc_cuff], cap_bottom=False, cap_top=True, smooth=True)
            mb_matte.add_loft([
                ([(bx - 0.048 * s,  0.062 * s, zh + 0.000),     (bx + 0.048 * s,  0.062 * s, zh + 0.000),
                  (bx + 0.052 * s, -0.052 * s, zh + 0.000),     (bx + 0.036 * s, -0.164 * s, zh + 0.002 * s),
                  (bx - 0.036 * s, -0.164 * s, zh + 0.002 * s), (bx - 0.052 * s, -0.052 * s, zh + 0.000)], fw),
                ([(bx - 0.050 * s,  0.064 * s, zh + 0.022 * s), (bx + 0.050 * s,  0.064 * s, zh + 0.022 * s),
                  (bx + 0.053 * s, -0.052 * s, zh + 0.018 * s), (bx + 0.037 * s, -0.166 * s, zh + 0.018 * s),
                  (bx - 0.037 * s, -0.166 * s, zh + 0.018 * s), (bx - 0.053 * s, -0.052 * s, zh + 0.018 * s)], fw),
                ([(bx - 0.044 * s,  0.054 * s, zh + 0.084 * s), (bx + 0.044 * s,  0.054 * s, zh + 0.084 * s),
                  (bx + 0.046 * s, -0.044 * s, zh + 0.072 * s), (bx + 0.026 * s, -0.152 * s, zh + 0.044 * s),
                  (bx - 0.026 * s, -0.152 * s, zh + 0.044 * s), (bx - 0.046 * s, -0.044 * s, zh + 0.072 * s)], fw),
            ], color=bc, ring_colors=[bc_sole, bc], cap_bottom=True, cap_top=True, smooth=True)
            if buckle_hex and mb_metal is not None:
                mb_metal.add_box((bx + sx * 0.054 * s, 0.004 * s, zh + 0.152 * s), (0.012 * s, 0.022 * s, 0.024 * s), color=buckle_hex, weights={sh_b: 0.85, ft_b: 0.15})
        elif boot_style == "pointed":
            # Pointed witch / wizard shoes with brass buckle
            mb_matte.add_loft([
                {"c": (bx, 0.008 * s, zh + 0.065 * s), "rx": 0.044 * lr * s, "ry": 0.048 * lr * s, "n": 10, "w": {sh_b: 0.45, ft_b: 0.55}},
                {"c": (bx, 0.008 * s, zh + 0.145 * s), "rx": 0.048 * lr * s, "ry": 0.052 * lr * s, "n": 10, "w": {sh_b: 0.90, ft_b: 0.10}},
            ], color=bc, cap_bottom=False, cap_top=True, smooth=True)
            mb_matte.add_loft([
                ([(bx - 0.042 * s,  0.056 * s, zh + 0.000),     (bx + 0.042 * s,  0.056 * s, zh + 0.000),
                  (bx + 0.044 * s, -0.048 * s, zh + 0.000),     (bx + 0.014 * s, -0.190 * s, zh + 0.012 * s),
                  (bx - 0.014 * s, -0.190 * s, zh + 0.012 * s), (bx - 0.044 * s, -0.048 * s, zh + 0.000)], fw),
                ([(bx - 0.043 * s,  0.058 * s, zh + 0.020 * s), (bx + 0.043 * s,  0.058 * s, zh + 0.020 * s),
                  (bx + 0.045 * s, -0.048 * s, zh + 0.018 * s), (bx + 0.012 * s, -0.198 * s, zh + 0.028 * s),
                  (bx - 0.012 * s, -0.198 * s, zh + 0.028 * s), (bx - 0.045 * s, -0.048 * s, zh + 0.018 * s)], fw),
                ([(bx - 0.038 * s,  0.048 * s, zh + 0.072 * s), (bx + 0.038 * s,  0.048 * s, zh + 0.072 * s),
                  (bx + 0.038 * s, -0.042 * s, zh + 0.062 * s), (bx + 0.008 * s, -0.176 * s, zh + 0.042 * s),
                  (bx - 0.008 * s, -0.176 * s, zh + 0.042 * s), (bx - 0.038 * s, -0.042 * s, zh + 0.062 * s)], fw),
            ], color=bc, ring_colors=[bc_sole, bc], cap_bottom=True, cap_top=True, smooth=True)
            if buckle_hex and mb_metal is not None:
                mb_metal.add_box((bx, -0.072 * s, zh + 0.064 * s), (0.034 * s, 0.022 * s, 0.018 * s), color=buckle_hex, weights=fw)
        elif boot_style == "sandal":
            # Monastic / druidic strapped leather sandals over bare foot
            sk = to_srgb(skin_color)
            mb_matte.add_loft([
                ([(bx - 0.044 * s,  0.058 * s, zh + 0.000),     (bx + 0.044 * s,  0.058 * s, zh + 0.000),
                  (bx + 0.048 * s, -0.048 * s, zh + 0.000),     (bx + 0.034 * s, -0.158 * s, zh + 0.000),
                  (bx - 0.034 * s, -0.158 * s, zh + 0.000),     (bx - 0.048 * s, -0.048 * s, zh + 0.000)], fw),
                ([(bx - 0.045 * s,  0.059 * s, zh + 0.018 * s), (bx + 0.045 * s,  0.059 * s, zh + 0.018 * s),
                  (bx + 0.049 * s, -0.048 * s, zh + 0.018 * s), (bx + 0.035 * s, -0.158 * s, zh + 0.016 * s),
                  (bx - 0.035 * s, -0.158 * s, zh + 0.016 * s), (bx - 0.049 * s, -0.048 * s, zh + 0.018 * s)], fw),
                ([(bx - 0.038 * s,  0.046 * s, zh + 0.074 * s), (bx + 0.038 * s,  0.046 * s, zh + 0.074 * s),
                  (bx + 0.040 * s, -0.042 * s, zh + 0.056 * s), (bx + 0.028 * s, -0.148 * s, zh + 0.034 * s),
                  (bx - 0.028 * s, -0.148 * s, zh + 0.034 * s), (bx - 0.040 * s, -0.042 * s, zh + 0.056 * s)], fw),
            ], color=sk, ring_colors=[bc_sole, sk], cap_bottom=True, cap_top=True, smooth=True)
            # Crisscross leather sandal straps
            mb_matte.add_box((bx, -0.088 * s, zh + 0.046 * s), (0.088 * s, 0.026 * s, 0.022 * s), color=bc, weights=fw)
            mb_matte.add_box((bx, -0.020 * s, zh + 0.068 * s), (0.086 * s, 0.024 * s, 0.022 * s), color=bc, weights=fw)
        else:  # "slipper" or "bare_shins" (graceful dainty leather/fae slippers!)
            mb_matte.add_loft([
                ([(bx - 0.038 * s,  0.054 * s, zh + 0.000),     (bx + 0.038 * s,  0.054 * s, zh + 0.000),
                  (bx + 0.040 * s, -0.044 * s, zh + 0.000),     (bx + 0.024 * s, -0.150 * s, zh + 0.002 * s),
                  (bx - 0.024 * s, -0.150 * s, zh + 0.002 * s), (bx - 0.040 * s, -0.044 * s, zh + 0.000)], fw),
                ([(bx - 0.039 * s,  0.055 * s, zh + 0.016 * s), (bx + 0.039 * s,  0.055 * s, zh + 0.016 * s),
                  (bx + 0.041 * s, -0.044 * s, zh + 0.016 * s), (bx + 0.025 * s, -0.152 * s, zh + 0.015 * s),
                  (bx - 0.025 * s, -0.152 * s, zh + 0.015 * s), (bx - 0.041 * s, -0.044 * s, zh + 0.016 * s)], fw),
                ([(bx - 0.034 * s,  0.046 * s, zh + 0.062 * s), (bx + 0.034 * s,  0.046 * s, zh + 0.062 * s),
                  (bx + 0.034 * s, -0.038 * s, zh + 0.054 * s), (bx + 0.018 * s, -0.140 * s, zh + 0.034 * s),
                  (bx - 0.018 * s, -0.140 * s, zh + 0.034 * s), (bx - 0.034 * s, -0.038 * s, zh + 0.054 * s)], fw),
            ], color=bc, ring_colors=[bc_sole, bc], cap_bottom=True, cap_top=True, smooth=True)
            if buckle_hex and mb_metal is not None:
                mb_metal.add_box((bx, -0.056 * s, zh + 0.054 * s), (0.024 * s, 0.018 * s, 0.014 * s), color=buckle_hex, weights=fw)


def sculpt_flowing_robe_skirt(
    mb_matte: HdosMeshBuilder,
    m: RigMetrics,
    color="#224EA8",
    trim_color=None,
    length="full",  # "full" (ankle) | "knee" (woman skirt) | "petal" (fairy underskirt)
    pleat_amp=0.013,
    n_sides=18,
    color_fn=None,
    hem_trim_band=True,
):
    """
    Smoothly skinned pleated skirt or full-length robe with per-vertex lateral-split L/R
    Thigh & Shin weighting, silky vertical pleat shading, solid hem border & inner lining
    (ZERO frozen leg tubes, ZERO checkerboard!).
    """
    s = m.s
    zh = m.zh
    c_main = to_srgb(color)
    c_fold = shade_srgb(c_main, 0.90)
    c_trim = to_srgb(trim_color if trim_color is not None else shade_srgb(c_main, 0.78))
    c_trim_fold = shade_srgb(c_trim, 0.93)
    c_in = shade_srgb(c_main, 0.56)

    if length == "knee":
        levels = [
            (0.415, 0.228, 0.168, 0.006, make_skirt_weights(0.00, 0.55, 0.45, s)),
            (0.390, 0.264, 0.198, pleat_amp, make_skirt_weights(0.00, 0.55, 0.45, s)),
            (0.460, 0.256, 0.190, pleat_amp * 0.92, make_skirt_weights(0.00, 0.68, 0.32, s)),
            (0.555, 0.242, 0.178, pleat_amp * 0.80, make_skirt_weights(0.00, 0.86, 0.14, s)),
            (0.675, 0.224, 0.164, pleat_amp * 0.52, make_skirt_weights(0.16, 0.84, 0.00, s)),
            (0.778, 0.198, 0.138, pleat_amp * 0.24, make_skirt_weights(0.38, 0.62, 0.00, s)),
            (0.850, m.hip_w / s + 0.014, 0.114, 0.000, make_skirt_weights(0.88, 0.12, 0.00, s)),
            (0.955, m.waist_w / s + 0.008, 0.098, 0.000, {"Pelvis": 0.72, "Spine": 0.28}),
        ]
    elif length == "petal":
        levels = [
            (0.445, 0.215, 0.160, 0.008, make_skirt_weights(0.00, 0.58, 0.42, s)),
            (0.420, 0.254, 0.194, pleat_amp, make_skirt_weights(0.00, 0.58, 0.42, s)),
            (0.495, 0.242, 0.184, pleat_amp * 0.88, make_skirt_weights(0.00, 0.74, 0.26, s)),
            (0.590, 0.226, 0.170, pleat_amp * 0.72, make_skirt_weights(0.00, 0.88, 0.12, s)),
            (0.705, 0.205, 0.150, pleat_amp * 0.44, make_skirt_weights(0.22, 0.78, 0.00, s)),
            (0.835, m.hip_w / s + 0.010, 0.106, 0.000, make_skirt_weights(0.88, 0.12, 0.00, s)),
            (0.950, m.waist_w / s + 0.005, 0.092, 0.000, {"Pelvis": 0.72, "Spine": 0.28}),
        ]
    else:  # full ankle-length robe
        levels = [
            (0.148, 0.258, 0.192, 0.006, make_skirt_weights(0.00, 0.00, 1.00, s)),
            (0.122, 0.292, 0.222, pleat_amp, make_skirt_weights(0.00, 0.00, 1.00, s)),
            (0.205, 0.284, 0.214, pleat_amp * 0.94, make_skirt_weights(0.00, 0.10, 0.90, s)),
            (0.320, 0.270, 0.202, pleat_amp * 0.85, make_skirt_weights(0.00, 0.30, 0.70, s)),
            (0.455, 0.254, 0.188, pleat_amp * 0.74, make_skirt_weights(0.00, 0.62, 0.38, s)),
            (0.590, 0.238, 0.174, pleat_amp * 0.58, make_skirt_weights(0.06, 0.94, 0.00, s)),
            (0.715, 0.220, 0.158, pleat_amp * 0.38, make_skirt_weights(0.22, 0.78, 0.00, s)),
            (0.815, 0.198, 0.136, pleat_amp * 0.15, make_skirt_weights(0.55, 0.45, 0.00, s)),
            (0.870, m.hip_w / s + 0.022, 0.118, 0.000, make_skirt_weights(0.90, 0.10, 0.00, s)),
            (0.960, m.waist_w / s + 0.010, 0.104, 0.000, {"Pelvis": 0.65, "Spine": 0.35}),
        ]

    rings = []
    for pz, rx, ry, amp, w_spec in levels:
        pts = []
        for k in range(n_sides):
            a = (2.0 * math.pi * k / n_sides) + (math.pi / n_sides)
            wave = amp if (k % 2 == 0) else -amp * 0.60
            pts.append((math.cos(a) * (rx + wave) * s, math.sin(a) * (ry + wave * 0.80) * s, pz * s + zh))
        rings.append((pts, w_spec))

    def _vertical_pleat_col(fc, ri, i, n):
        if color_fn is not None:
            ov = color_fn(fc, ri, i, n)
            if ov is not None:
                return ov
        if ri == 0:
            return c_in
        if ri == 1 and hem_trim_band:
            return c_trim_fold if (i % 2 == 1) else c_trim
        return c_fold if (i % 2 == 1) else c_main

    add_skinned_loft(
        mb_matte, rings, color=c_main,
        cap_bottom=False, cap_top=True, smooth=True, color_fn=_vertical_pleat_col,
    )


def sculpt_open_coat_tails(mb_matte: HdosMeshBuilder, m: RigMetrics, coat_hex="#363C4A", trim_hex="#6D2230", hem_z=0.38):
    """
    Tailored gentleman's guild/exchange coat-tails with clean OPEN FRONT VENT showing dark
    formal trousers underneath, smoothly skinned per-vertex across Thigh_L/R & Shin_L/R!
    """
    s = m.s
    c_main = to_srgb(coat_hex)
    c_trim = to_srgb(trim_hex)
    c_fold = shade_srgb(c_main, 0.90)
    n_arc = 13
    # Sweep from -52 deg (front-right vent) around right side, back, left side to +232 deg (front-left vent)
    a0 = math.radians(-52.0)
    a1 = math.radians(232.0)
    rows_spec = []
    for pz, rx, ry, w_spec in (
        (m.z_spine - 0.020 * s, m.waist_w + 0.016 * s, 0.112 * s, {"Pelvis": 0.40, "Spine": 0.60}),
        (m.z_hip + 0.020 * s,   m.hip_w + 0.026 * s,   0.130 * s, make_skirt_weights(0.80, 0.20, 0.0, s)),
        (m.z_hip - 0.110 * s,   m.hip_w + 0.046 * s,   0.154 * s, make_skirt_weights(0.28, 0.72, 0.0, s)),
        (m.z_knee + 0.110 * s,  m.hip_w + 0.068 * s,   0.172 * s, make_skirt_weights(0.00, 0.82, 0.18, s)),
        (hem_z * s + 0.055 * s, m.hip_w + 0.082 * s,   0.186 * s, make_skirt_weights(0.00, 0.60, 0.40, s)),
        (hem_z * s,             m.hip_w + 0.088 * s,   0.194 * s, make_skirt_weights(0.00, 0.55, 0.45, s)),
    ):
        pts = []
        for k in range(n_arc):
            t = k / (n_arc - 1)
            a = a0 + (a1 - a0) * t
            pts.append((math.cos(a) * rx, math.sin(a) * ry, pz))
        rows_spec.append((pts, 0.018 * s, (0.0, 0.25, 0.0), w_spec))

    def _coat_col(fc, r, k, nr, nc):
        if r == nr - 1 or k == 0 or k == nc - 1:
            return c_trim
        return c_fold if (k % 2 == 1) else c_main

    add_curved_panel_grid(mb_matte, rows_spec, color=c_main, color_fn=_coat_col, smooth=True)


def add_tailored_stole(mb: HdosMeshBuilder, m: RigMetrics, color="#A01B28"):
    """Flat, chest-hugging unbroken tailored V-stole/lapel trim cleanly clearing torso keel."""
    s, hy = m.s, m.hy
    c = to_srgb(color)
    for sx in (-1.0, 1.0):
        rows = []
        for rz, x_in, x_out, y_c, w in (
            (m.z_neck - 0.012 * s,  sx * 0.056 * s, sx * 0.102 * s, hy - 0.104 * s, {"Chest": 0.85, "Neck": 0.15}),
            (m.z_chest + 0.112 * s, sx * 0.044 * s, sx * 0.092 * s, hy - 0.146 * s, {"Chest": 1.0}),
            (m.z_chest + 0.015 * s, sx * 0.022 * s, sx * 0.068 * s, hy - 0.144 * s, {"Chest": 0.85, "Spine": 0.15}),
            (m.z_spine + 0.018 * s, sx * 0.008 * s, sx * 0.048 * s, hy - 0.124 * s, {"Spine": 0.78, "Pelvis": 0.22}),
        ):
            p_a = (x_in, y_c, rz)
            p_b = (x_out, y_c + 0.014 * s, rz)
            pts = [p_a, p_b] if sx > 0 else [p_b, p_a]
            rows.append((pts, 0.014 * s, (0.0, -1.0, 0.0), w))
        add_curved_panel_grid(mb, rows, color=c, smooth=True)


# ==============================================================================
# HAIR, BEARDS, HATS & HOODS
# ==============================================================================
def add_hair_short(mb: HdosMeshBuilder, m: RigMetrics, color="#5E3C20", parted=False):
    s, hy, z0 = m.s, m.hy_head, m.z_head0
    hw = {"Head": 1.0}
    c = to_srgb(color)
    c_sh, c_hi = shade_srgb(c, 0.86), shade_srgb(c, 1.07)
    mb.add_loft([
        {"c": (0, hy + 0.026 * s, z0 + 0.095 * s), "rx": 0.089 * s, "ry": 0.088 * s, "n": 12, "rot": math.pi / 12, "w": hw, "front_y": 0.60, "back_y": 1.18},
        {"c": (0, hy + 0.014 * s, z0 + 0.145 * s), "rx": 0.095 * s, "ry": 0.103 * s, "n": 12, "rot": math.pi / 12, "w": hw, "front_y": 0.86, "back_y": 1.14},
        {"c": (0, hy + 0.006 * s, z0 + 0.188 * s), "rx": 0.100 * s, "ry": 0.114 * s, "n": 12, "rot": math.pi / 12, "w": hw, "front_y": 1.04, "back_y": 1.08},
        {"c": (0, hy + 0.004 * s, z0 + 0.232 * s), "rx": 0.092 * s, "ry": 0.105 * s, "n": 12, "rot": math.pi / 12, "w": hw},
        {"c": (0, hy + 0.006 * s, z0 + 0.264 * s), "rx": 0.054 * s, "ry": 0.066 * s, "n": 12, "rot": math.pi / 12, "w": hw},
    ], color=c, ring_colors=[c_sh, c, c_hi, c_hi], cap_bottom=True, cap_top=True, smooth=True)
    # Swept sculpted bangs
    if parted:
        mb.add_wedge((-0.036 * s, hy - 0.092 * s, z0 + 0.188 * s), (0.072 * s, 0.030 * s, 0.034 * s), taper_top=(0.8, 0.72), color=c_hi, weights=hw, rot_euler=(math.radians(-16), math.radians(-18), 0), smooth=True)
        mb.add_wedge(( 0.044 * s, hy - 0.088 * s, z0 + 0.184 * s), (0.068 * s, 0.030 * s, 0.032 * s), taper_top=(0.8, 0.72), color=c, weights=hw, rot_euler=(math.radians(-14), math.radians(20), 0), smooth=True)
    else:
        mb.add_wedge((-0.020 * s, hy - 0.094 * s, z0 + 0.184 * s), (0.088 * s, 0.034 * s, 0.036 * s), taper_top=(0.82, 0.72), color=c_hi, weights=hw, rot_euler=(math.radians(-18), math.radians(-8), 0), smooth=True)
        mb.add_wedge(( 0.042 * s, hy - 0.088 * s, z0 + 0.180 * s), (0.060 * s, 0.030 * s, 0.032 * s), taper_top=(0.78, 0.70), color=c, weights=hw, rot_euler=(math.radians(-14), math.radians(14), 0), smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.086 * s, hy - 0.008 * s, z0 + 0.150 * s), 0.012 * s, 0.017 * s, hw),
            ((sx * 0.082 * s, hy - 0.015 * s, z0 + 0.115 * s), 0.009 * s, 0.013 * s, hw),
            ((sx * 0.078 * s, hy - 0.016 * s, z0 + 0.090 * s), 0.005 * s, 0.007 * s, hw),
        ], color=c_sh, n_sides=6, smooth=True)


def add_hair_braided_wavy(mb: HdosMeshBuilder, m: RigMetrics, color="#7A4626", ribbon_color="#EFE6D0", braided=True):
    """Graceful feminine waved hair with side-swept bangs, face-framing locks & optional sculpted braid."""
    s, hy, z0 = m.s, m.hy_head, m.z_head0
    hw = {"Head": 1.0}
    c = to_srgb(color)
    c_sh, c_hi = shade_srgb(c, 0.85), shade_srgb(c, 1.08)
    # Full feminine crown & back wave
    mb.add_loft([
        {"c": (0, hy + 0.022 * s, z0 + 0.095 * s), "rx": 0.092 * s, "ry": 0.100 * s, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 0.65, "back_y": 1.18},
        {"c": (0, hy + 0.008 * s, z0 + 0.176 * s), "rx": 0.098 * s, "ry": 0.112 * s, "n": 14, "rot": math.pi / 14, "w": hw},
        {"c": (0, hy + 0.005 * s, z0 + 0.228 * s), "rx": 0.090 * s, "ry": 0.102 * s, "n": 14, "rot": math.pi / 14, "w": hw},
        {"c": (0, hy + 0.006 * s, z0 + 0.262 * s), "rx": 0.052 * s, "ry": 0.064 * s, "n": 14, "rot": math.pi / 14, "w": hw},
    ], color=c, ring_colors=[c_sh, c, c_hi], cap_bottom=True, cap_top=True, smooth=True)
    # Soft parted forehead bangs & cascading face-framing tendrils
    for sx in (-1.0, 1.0):
        mb.add_wedge(
            (sx * 0.044 * s, hy - 0.088 * s, z0 + 0.188 * s), (0.062 * s, 0.028 * s, 0.034 * s),
            taper_top=(0.76, 0.70), color=c_hi, weights=hw,
            rot_euler=(math.radians(-16), sx * math.radians(22), 0), smooth=True,
        )
        mb.add_limb([
            ((sx * 0.086 * s, hy - 0.010 * s, z0 + 0.160 * s), 0.022 * s, 0.032 * s, hw),
            ((sx * 0.092 * s, hy - 0.016 * s, z0 + 0.055 * s), 0.020 * s, 0.028 * s, {"Head": 0.75, "Neck": 0.25}),
            ((sx * 0.086 * s, hy - 0.010 * s, z0 - 0.045 * s), 0.012 * s, 0.016 * s, {"Head": 0.35, "Chest": 0.65}),
        ], color=c, ring_colors=[c_hi, c_sh], n_sides=8, smooth=True)
    if braided:
        # Sculpted thick back braid (overlapping woven braid lobes + ribbon tie!)
        braid_pts = [
            (0.0, hy + 0.118 * s, z0 + 0.095 * s, 0.040 * s, {"Head": 0.85, "Neck": 0.15}),
            (0.0, hy + 0.128 * s, z0 + 0.030 * s, 0.038 * s, {"Head": 0.55, "Neck": 0.30, "Chest": 0.15}),
            (0.0, hy + 0.132 * s, z0 - 0.036 * s, 0.035 * s, {"Neck": 0.30, "Chest": 0.70}),
            (0.0, hy + 0.136 * s, z0 - 0.100 * s, 0.030 * s, {"Chest": 1.0}),
            (0.0, hy + 0.138 * s, z0 - 0.160 * s, 0.024 * s, {"Chest": 1.0}),
        ]
        for idx, (bx, by, bz, br, bw) in enumerate(braid_pts):
            mb.add_lobe((bx, by, bz), (br * 1.15, br * 0.82, br * 1.08), c_hi if idx % 2 == 0 else c_sh, bw, subdiv=1, smooth=True)
        # Ribbon tie & tapered hair tassel
        mb.add_ring((0.0, hy + 0.138 * s, z0 - 0.186 * s), 0.020 * s, 0.007 * s, color=ribbon_color, major_seg=10, minor_seg=6, weights={"Chest": 1.0})
        mb.add_horn([
            ((0.0, hy + 0.138 * s, z0 - 0.188 * s), 0.020 * s, 0.016 * s, {"Chest": 1.0}),
            ((0.0, hy + 0.142 * s, z0 - 0.258 * s), 0.003 * s, 0.003 * s, {"Chest": 1.0}),
        ], color=c, tip_color=c_sh, n_sides=6, smooth=True)
    else:
        # Flowing wavy fairy/witch cascade down back
        mb.add_loft([
            ([(-0.106 * s, hy + 0.105 * s, z0 - 0.165 * s), ( 0.106 * s, hy + 0.105 * s, z0 - 0.165 * s),
              ( 0.088 * s, hy + 0.142 * s, z0 - 0.165 * s), (-0.088 * s, hy + 0.142 * s, z0 - 0.165 * s)], {"Chest": 1.0}),
            ([(-0.104 * s, hy + 0.078 * s, z0 - 0.040 * s), ( 0.104 * s, hy + 0.078 * s, z0 - 0.040 * s),
              ( 0.096 * s, hy + 0.136 * s, z0 - 0.040 * s), (-0.096 * s, hy + 0.136 * s, z0 - 0.040 * s)], {"Head": 0.45, "Chest": 0.55}),
            ([(-0.094 * s, hy + 0.052 * s, z0 + 0.088 * s), ( 0.094 * s, hy + 0.052 * s, z0 + 0.088 * s),
              ( 0.088 * s, hy + 0.122 * s, z0 + 0.088 * s), (-0.088 * s, hy + 0.122 * s, z0 + 0.088 * s)], hw),
            ([(-0.086 * s, hy + 0.036 * s, z0 + 0.172 * s), ( 0.086 * s, hy + 0.036 * s, z0 + 0.172 * s),
              ( 0.082 * s, hy + 0.110 * s, z0 + 0.172 * s), (-0.082 * s, hy + 0.110 * s, z0 + 0.172 * s)], hw),
        ], color=c, ring_colors=[c_sh, c, c_hi], cap_bottom=True, cap_top=True, smooth=True)


def add_mustache(mb: HdosMeshBuilder, m: RigMetrics, color="#5E3C20", style="neat"):
    s, hy, z0 = m.s, m.hy_head, m.z_head0
    hw = {"Head": 1.0}
    c = to_srgb(color)
    c_sh = shade_srgb(c, 0.88)
    for sx in (-1.0, 1.0):
        if style == "chef":
            # Grand curled handlebar chef mustache!
            mb.add_horn([
                ((sx * 0.008 * s, hy - 0.102 * s, z0 + 0.068 * s), 0.016 * s, 0.014 * s, hw),
                ((sx * 0.038 * s, hy - 0.098 * s, z0 + 0.062 * s), 0.015 * s, 0.013 * s, hw),
                ((sx * 0.068 * s, hy - 0.084 * s, z0 + 0.072 * s), 0.010 * s, 0.009 * s, hw),
                ((sx * 0.080 * s, hy - 0.074 * s, z0 + 0.092 * s), 0.003 * s, 0.003 * s, hw),
            ], color=c, tip_color=c_sh, n_sides=6, smooth=True)
        elif style == "handlebar":
            mb.add_horn([
                ((sx * 0.006 * s, hy - 0.100 * s, z0 + 0.066 * s), 0.014 * s, 0.012 * s, hw),
                ((sx * 0.036 * s, hy - 0.094 * s, z0 + 0.058 * s), 0.012 * s, 0.010 * s, hw),
                ((sx * 0.058 * s, hy - 0.080 * s, z0 + 0.052 * s), 0.004 * s, 0.004 * s, hw),
            ], color=c, tip_color=c_sh, n_sides=6, smooth=True)
        else:
            mb.add_wedge(
                (sx * 0.022 * s, hy - 0.096 * s, z0 + 0.066 * s), (0.044 * s, 0.018 * s, 0.016 * s),
                taper_top=(0.84, 0.80), color=c_sh, weights=hw,
                rot_euler=(0.0, sx * math.radians(-8), sx * math.radians(12)), smooth=True,
            )


def add_beard(mb: HdosMeshBuilder, m: RigMetrics, color="#5C3B1E", style="trimmed"):
    """Beard styles: 'trimmed', 'full', 'archmage_long', 'goatee'."""
    s, hy, z0 = m.s, m.hy_head, m.z_head0
    hw = {"Head": 1.0}
    c = to_srgb(color)
    c_sh, c_hi = shade_srgb(c, 0.86), shade_srgb(c, 1.05)

    if style == "archmage_long":
        # Long flowing silver archmage beard cascading down upper chest!
        mb.add_loft([
            {"c": (0, hy - 0.105 * s, z0 - 0.255 * s), "rx": 0.016 * s, "ry": 0.016 * s, "n": 10, "w": {"Head": 0.25, "Chest": 0.75}},
            {"c": (0, hy - 0.104 * s, z0 - 0.155 * s), "rx": 0.048 * s, "ry": 0.036 * s, "n": 10, "w": {"Head": 0.45, "Chest": 0.55}},
            {"c": (0, hy - 0.082 * s, z0 - 0.045 * s), "rx": 0.070 * s, "ry": 0.054 * s, "n": 10, "w": {"Head": 0.80, "Neck": 0.20}},
            {"c": (0, hy - 0.054 * s, z0 + 0.036 * s), "rx": 0.082 * s, "ry": 0.064 * s, "n": 10, "w": hw},
            {"c": (0, hy - 0.026 * s, z0 + 0.084 * s), "rx": 0.090 * s, "ry": 0.074 * s, "n": 10, "w": hw, "front_y": 1.12},
        ], color=c, ring_colors=[c_sh, c, c_hi, c], cap_bottom=True, cap_top=True, smooth=True)
        for sx in (-1.0, 1.0):
            mb.add_horn([
                ((sx * 0.010 * s, hy - 0.104 * s, z0 + 0.068 * s), 0.018 * s, 0.015 * s, hw),
                ((sx * 0.046 * s, hy - 0.098 * s, z0 + 0.050 * s), 0.015 * s, 0.012 * s, hw),
                ((sx * 0.066 * s, hy - 0.082 * s, z0 + 0.022 * s), 0.005 * s, 0.005 * s, hw),
            ], color=c_hi, tip_color=c_sh, n_sides=6, smooth=True)
    elif style == "full":
        mb.add_loft([
            {"c": (0, hy - 0.066 * s, z0 - 0.082 * s), "rx": 0.024 * s, "ry": 0.024 * s, "n": 10, "w": hw},
            {"c": (0, hy - 0.058 * s, z0 - 0.014 * s), "rx": 0.060 * s, "ry": 0.052 * s, "n": 10, "w": hw},
            {"c": (0, hy - 0.044 * s, z0 + 0.040 * s), "rx": 0.078 * s, "ry": 0.066 * s, "n": 10, "w": hw},
            {"c": (0, hy - 0.024 * s, z0 + 0.086 * s), "rx": 0.088 * s, "ry": 0.074 * s, "n": 10, "w": hw, "front_y": 1.10},
        ], color=c, ring_colors=[c_sh, c, c], cap_bottom=True, cap_top=True, smooth=True)
        add_mustache(mb, m, color, style="handlebar")
    elif style == "goatee":
        mb.add_loft([
            {"c": (0, hy - 0.066 * s, z0 - 0.040 * s), "rx": 0.014 * s, "ry": 0.016 * s, "n": 8, "w": hw},
            {"c": (0, hy - 0.068 * s, z0 + 0.008 * s), "rx": 0.036 * s, "ry": 0.030 * s, "n": 8, "w": hw},
            {"c": (0, hy - 0.062 * s, z0 + 0.044 * s), "rx": 0.040 * s, "ry": 0.028 * s, "n": 8, "w": hw},
        ], color=c, ring_colors=[c_sh, c], cap_bottom=True, cap_top=True, smooth=True)
    else:  # trimmed warm beard
        mb.add_loft([
            {"c": (0, hy - 0.064 * s, z0 - 0.022 * s), "rx": 0.026 * s, "ry": 0.024 * s, "n": 10, "w": hw},
            {"c": (0, hy - 0.062 * s, z0 + 0.016 * s), "rx": 0.054 * s, "ry": 0.046 * s, "n": 10, "w": hw, "front_y": 1.10},
            {"c": (0, hy - 0.046 * s, z0 + 0.056 * s), "rx": 0.076 * s, "ry": 0.064 * s, "n": 10, "w": hw},
        ], color=c, ring_colors=[c_sh, c], cap_bottom=True, cap_top=True, smooth=True)
        add_mustache(mb, m, color, style="neat")


def add_wizard_hat(
    mb_matte: HdosMeshBuilder,
    mb_metal: HdosMeshBuilder,
    m: RigMetrics,
    hat_hex="#1D1C24",
    band_hex="#A01B28",
    buckle_hex=None,
    stars_gold=False,
    wide_brim=1.0,
    crook_x=0.045,
    brim_z_off=0.0,
):
    """Iconic tall crooked pointed wizard/witch hat with wide sculpted brim, band, buckle & optional gold stars."""
    s, hy, z0 = m.s, m.hy_head, m.z_head0 + brim_z_off * m.s
    hw = {"Head": 1.0}
    c_hat = to_srgb(hat_hex)
    c_sh = shade_srgb(c_hat, 0.78)
    c_band = to_srgb(band_hex)

    # Sculpted curved brim (subtle downward dip at front/back for classic HDOS silhouette!)
    brx = 0.235 * wide_brim * s
    bry = 0.245 * wide_brim * s
    mb_matte.add_loft([
        {"c": (0, hy + 0.005 * s, z0 + 0.168 * s), "rx": brx,        "ry": bry,        "n": 14, "rot": math.pi / 14, "w": hw, "flute_amp": 0.03, "flute_freq": 3},
        {"c": (0, hy + 0.005 * s, z0 + 0.184 * s), "rx": brx * 0.96, "ry": bry * 0.96, "n": 14, "rot": math.pi / 14, "w": hw, "flute_amp": 0.02, "flute_freq": 3},
        {"c": (0, hy + 0.005 * s, z0 + 0.194 * s), "rx": 0.104 * s,  "ry": 0.114 * s,  "n": 14, "rot": math.pi / 14, "w": hw},
    ], color=c_hat, ring_colors=[c_sh, c_hat], cap_bottom=True, cap_top=False, smooth=True)

    # Tall crooked spire with organic bent tip
    cx = crook_x * s
    mb_matte.add_loft([
        {"c": (0.0,        hy + 0.005 * s, z0 + 0.188 * s), "rx": 0.104 * s, "ry": 0.114 * s, "n": 12, "rot": math.pi / 12, "w": hw},
        {"c": (0.0,        hy + 0.012 * s, z0 + 0.232 * s), "rx": 0.096 * s, "ry": 0.104 * s, "n": 12, "rot": math.pi / 12, "w": hw},
        {"c": (cx * 0.30,  hy + 0.036 * s, z0 + 0.342 * s), "rx": 0.068 * s, "ry": 0.072 * s, "n": 12, "rot": math.pi / 12, "w": hw},
        {"c": (cx * 0.85,  hy + 0.092 * s, z0 + 0.452 * s), "rx": 0.036 * s, "ry": 0.038 * s, "n": 12, "rot": math.pi / 12, "w": hw},
        {"c": (cx * 1.45,  hy + 0.182 * s, z0 + 0.525 * s), "rx": 0.008 * s, "ry": 0.008 * s, "n": 12, "rot": math.pi / 12, "w": hw},
    ], color=c_hat, ring_colors=[c_band, c_hat, c_hat, shade_srgb(c_hat, 1.08)], cap_bottom=False, cap_top=True, smooth=True)

    if buckle_hex and mb_metal is not None:
        mb_metal.add_box((0.0, hy - 0.108 * s, z0 + 0.212 * s), (0.042 * s, 0.018 * s, 0.038 * s), color=buckle_hex, bevel=0.003 * s, weights=hw)
    if stars_gold and mb_metal is not None:
        # Gleaming golden hatband rim + embossed golden stars & moons around cone!
        mb_metal.add_ring((0.0, hy + 0.008 * s, z0 + 0.210 * s), 0.104 * s, 0.009 * s, color="#ECC238", major_seg=14, minor_seg=6, weights=hw)
        star_spots = [
            (0.000, hy - 0.082 * s, z0 + 0.310 * s),
            (0.066 * s, hy - 0.036 * s, z0 + 0.285 * s),
            (-0.062 * s, hy - 0.032 * s, z0 + 0.340 * s),
            (0.036 * s, hy + 0.088 * s, z0 + 0.335 * s),
            (-0.044 * s, hy + 0.082 * s, z0 + 0.295 * s),
        ]
        for sp in star_spots:
            mb_metal.add_lobe(sp, (0.016 * s, 0.016 * s, 0.016 * s), "#F2CC42", hw, subdiv=1, smooth=False)


def add_raised_hood(mb: HdosMeshBuilder, m: RigMetrics, hood_hex="#8E1722", trim_hex="#1B191E", deep_overhang=False):
    """Sculpted overhanging medieval/arcane hood enveloping crown, sides & nape seamlessly into shoulders."""
    s, hy, z0 = m.s, m.hy_head, m.z_head0
    hw = {"Head": 1.0}
    c = to_srgb(hood_hex)
    c_sh = shade_srgb(c, 0.78)
    c_tr = to_srgb(trim_hex)
    ov = 0.032 * s if deep_overhang else 0.012 * s

    # Shoulder cowl collar draping cleanly over chest/shoulders
    mb.add_loft([
        {"c": (0, m.hy + 0.016 * s, m.z_chest + 0.085 * s), "rx": m.chest_w + 0.022 * s, "ry": 0.150 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 1.0}},
        {"c": (0, m.hy + 0.014 * s, m.z_neck - 0.005 * s),  "rx": 0.148 * s,             "ry": 0.132 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.65, "Neck": 0.35}},
        {"c": (0, hy + 0.022 * s,   z0 + 0.020 * s),        "rx": 0.118 * s,             "ry": 0.124 * s, "n": 14, "rot": math.pi / 14, "w": {"Neck": 0.45, "Head": 0.55}},
    ], color=c, ring_colors=[c_tr, c], cap_bottom=True, cap_top=False, smooth=True)

    # Hood arch shell wrapping back, sides & top of head (open in front for face!)
    n_arc = 11
    # Angles around head in XY where -Y is front (angle = -pi/2). Sweep from -72 deg (front-right) around back to +252 deg (front-left)
    a_start = math.radians(-58 if deep_overhang else -44)
    a_end = math.radians(238 if deep_overhang else 224)
    rows_spec = []
    ring_defs = [
        (z0 + 0.020 * s, 0.118 * s, 0.126 * s, 0.012 * s, {"Neck": 0.40, "Head": 0.60}),
        (z0 + 0.115 * s, 0.122 * s, 0.136 * s, 0.008 * s, hw),
        (z0 + 0.195 * s, 0.118 * s, 0.134 * s, -ov * 0.6, hw),
        (z0 + 0.258 * s, 0.084 * s, 0.112 * s, -ov,       hw),
    ]
    for rz, rx, ry, y_off, rw in ring_defs:
        pts = []
        for k in range(n_arc):
            t = k / (n_arc - 1)
            a = a_start + (a_end - a_start) * t
            pts.append((math.cos(a) * rx, hy + y_off + math.sin(a) * ry, rz))
        rows_spec.append((pts, 0.018 * s, (0.0, 0.35, 0.45), rw))

    def _hood_col(fc, r, k, nr, nc):
        if k == 0 or k == nc - 1 or (r == nr - 1 and fc.y < hy):
            return c_tr
        return c

    add_curved_panel_grid(mb, rows_spec, color=c, color_fn=_hood_col, smooth=True)
    # Closed pointed top/back hood tail peaking gracefully behind skull!
    mb.add_loft([
        {"c": (0, hy + 0.025 * s - ov * 0.5, z0 + 0.236 * s), "rx": 0.096 * s, "ry": 0.122 * s, "n": 10, "w": hw},
        {"c": (0, hy + 0.085 * s,            z0 + 0.278 * s), "rx": 0.068 * s, "ry": 0.092 * s, "n": 10, "w": hw},
        {"c": (0, hy + 0.178 * s,            z0 + 0.238 * s), "rx": 0.018 * s, "ry": 0.024 * s, "n": 10, "w": hw},
    ], color=c, ring_colors=[c, c_sh], cap_bottom=True, cap_top=True, smooth=True)


def add_dropped_cowl(mb: HdosMeshBuilder, m: RigMetrics, cowl_hex="#7A5634"):
    """Dropped monk cowl / folded hood resting warmly around shoulders & upper back."""
    s, hy = m.s, m.hy
    c = to_srgb(cowl_hex)
    c_sh = shade_srgb(c, 0.82)
    mb.add_loft([
        {"c": (0, hy + 0.012 * s, m.z_chest + 0.095 * s), "rx": m.chest_w + 0.020 * s, "ry": 0.146 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 1.0}},
        {"c": (0, hy + 0.022 * s, m.z_neck - 0.005 * s),  "rx": 0.145 * s,             "ry": 0.126 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.72, "Neck": 0.28}},
    ], color=c, cap_bottom=True, cap_top=True, smooth=True)
    # Folded hood pocket draping behind nape
    mb.add_loft([
        {"c": (0, hy + 0.145 * s, m.z_chest + 0.045 * s), "rx": 0.105 * s, "ry": 0.048 * s, "n": 10, "w": {"Chest": 1.0}},
        {"c": (0, hy + 0.128 * s, m.z_neck - 0.032 * s),  "rx": 0.125 * s, "ry": 0.062 * s, "n": 10, "w": {"Chest": 0.85, "Neck": 0.15}},
        {"c": (0, hy + 0.095 * s, m.z_neck + 0.024 * s),  "rx": 0.102 * s, "ry": 0.052 * s, "n": 10, "w": {"Chest": 0.60, "Neck": 0.40}},
    ], color=c_sh, ring_colors=[c_sh, c], cap_bottom=True, cap_top=True, smooth=True)


# ==============================================================================
# PROPS, STAVES, POUCHES, LEDGERS, TOOLS & ACCESSORIES
# ==============================================================================
def add_hip_pouch(mb_matte: HdosMeshBuilder, mb_metal: HdosMeshBuilder, m: RigMetrics, side=1.0, pouch_hex="#5A3A20", clasp_hex="#D8AF44", coin_purse=False, herb_sprigs=False):
    s = m.s
    pw = {"Pelvis": 0.85, "Spine": 0.15}
    px = side * (m.hip_w + 0.024 * s)
    py = -0.028 * s
    pz = m.z_hip + 0.045 * s
    c = to_srgb(pouch_hex)
    c_flap = shade_srgb(c, 0.82)
    # Sculpted leather satchel pouch
    mb_matte.add_box((px, py, pz), (0.044 * s, 0.096 * s, 0.112 * s), color=c, bevel=0.008 * s, weights=pw, rot_euler=(0, side * math.radians(-8), 0), smooth=True)
    mb_matte.add_wedge((px + side * 0.006 * s, py, pz + 0.034 * s), (0.046 * s, 0.100 * s, 0.050 * s), taper_top=(0.95, 0.92), color=c_flap, weights=pw, rot_euler=(0, side * math.radians(-8), 0), smooth=True)
    if clasp_hex and mb_metal is not None:
        mb_metal.add_lobe((px + side * 0.026 * s, py, pz + 0.012 * s), (0.008 * s, 0.012 * s, 0.014 * s), clasp_hex, pw, subdiv=1, smooth=False)
    if coin_purse:
        # Rounded cinched coin purse dangling beside pouch
        cx = -side * (m.hip_w + 0.026 * s)
        mb_matte.add_lobe((cx, -0.046 * s, pz - 0.022 * s), (0.034 * s, 0.036 * s, 0.044 * s), "#8E6434", pw, subdiv=2, smooth=True)
        mb_matte.add_cone((cx, -0.046 * s, pz + 0.014 * s), 0.016 * s, 0.026 * s, 0.028 * s, color="#A87A42", n_sides=8, weights=pw)
        if mb_metal is not None:
            mb_metal.add_ring((cx, -0.046 * s, pz + 0.016 * s), 0.018 * s, 0.005 * s, color="#ECC238", major_seg=10, minor_seg=6, weights=pw)
    if herb_sprigs:
        # Fresh green druidic herb leaves peeking out of satchel
        for dx, dy, rot_y in ((0.004, -0.022, 18), (0.008, 0.010, -16), (0.002, 0.026, 26)):
            mb_matte.add_wedge(
                (px + side * dx * s, py + dy * s, pz + 0.072 * s), (0.014 * s, 0.026 * s, 0.068 * s),
                taper_top=(0.18, 0.25), color="#3AA24E", weights=pw,
                rot_euler=(math.radians(rot_y), side * math.radians(14), 0), smooth=True,
            )


def add_crossbody_satchel_and_scroll(mb_matte: HdosMeshBuilder, mb_metal: HdosMeshBuilder, m: RigMetrics):
    """Seasoned Gielinor Guide diagonal leather strap, map satchel & brass-capped scroll tube."""
    s, hy = m.s, m.hy
    strap_c = "#5C3C20"
    # Diagonal shoulder strap from right shoulder across chest to left hip
    mb_matte.add_limb([
        ((-0.145 * s, hy - 0.098 * s, m.z_neck - 0.022 * s), 0.022 * s, 0.011 * s, {"Chest": 1.0}),
        ((-0.070 * s, hy - 0.136 * s, m.z_chest + 0.105 * s), 0.022 * s, 0.011 * s, {"Chest": 0.90, "Spine": 0.10}),
        (( 0.010 * s, hy - 0.138 * s, m.z_chest - 0.005 * s), 0.022 * s, 0.011 * s, {"Chest": 0.55, "Spine": 0.45}),
        (( 0.095 * s, hy - 0.122 * s, m.z_spine + 0.025 * s), 0.022 * s, 0.011 * s, {"Spine": 0.80, "Pelvis": 0.20}),
        (( 0.168 * s, hy - 0.068 * s, m.z_hip + 0.068 * s),   0.022 * s, 0.011 * s, {"Pelvis": 0.85, "Spine": 0.15}),
    ], color=strap_c, n_sides=6, smooth=False)
    # Back strap continuation
    mb_matte.add_limb([
        ((-0.145 * s, hy + 0.092 * s, m.z_neck - 0.022 * s), 0.022 * s, 0.011 * s, {"Chest": 1.0}),
        (( 0.010 * s, hy + 0.124 * s, m.z_chest - 0.005 * s), 0.022 * s, 0.011 * s, {"Chest": 0.55, "Spine": 0.45}),
        (( 0.168 * s, hy + 0.056 * s, m.z_hip + 0.068 * s),   0.022 * s, 0.011 * s, {"Pelvis": 0.85, "Spine": 0.15}),
    ], color=strap_c, n_sides=6, smooth=False)
    # Map satchel at left hip + peeking rolled parchment map
    pw = {"Pelvis": 0.85, "Spine": 0.15}
    sx_p = m.hip_w + 0.030 * s
    mb_matte.add_box((sx_p, 0.005 * s, m.z_hip + 0.015 * s), (0.062 * s, 0.155 * s, 0.168 * s), color="#754D29", bevel=0.010 * s, weights=pw, smooth=True)
    mb_matte.add_box((sx_p + 0.012 * s, 0.005 * s, m.z_hip + 0.062 * s), (0.058 * s, 0.160 * s, 0.072 * s), color="#5C3B1E", bevel=0.006 * s, weights=pw, smooth=True)
    mb_metal.add_box((sx_p + 0.036 * s, 0.005 * s, m.z_hip + 0.026 * s), (0.014 * s, 0.026 * s, 0.028 * s), color="#DFB442", weights=pw)
    # Cylindrical leather scroll case strapped diagonally across back + gleaming brass endcaps
    cw = {"Chest": 0.75, "Spine": 0.25}
    p0 = Vector((-0.125 * s, hy + 0.148 * s, m.z_chest + 0.165 * s))
    p1 = Vector(( 0.115 * s, hy + 0.142 * s, m.z_spine + 0.035 * s))
    mb_matte.add_limb([(p0, 0.034 * s, 0.034 * s, cw), (p1, 0.034 * s, 0.034 * s, cw)], color="#6C4524", n_sides=10, smooth=True)
    d = (p1 - p0).normalized()
    mb_metal.add_limb([(p0 - d * 0.018 * s, 0.038 * s, 0.038 * s, cw), (p0 + d * 0.024 * s, 0.038 * s, 0.038 * s, cw)], color="#E0B440", n_sides=10, smooth=True)
    mb_metal.add_limb([(p1 - d * 0.024 * s, 0.038 * s, 0.038 * s, cw), (p1 + d * 0.018 * s, 0.038 * s, 0.038 * s, cw)], color="#E0B440", n_sides=10, smooth=True)
    # Peeking ivory parchment roll
    mb_matte.add_limb([(p0 - d * 0.048 * s, 0.024 * s, 0.024 * s, cw), (p0 - d * 0.010 * s, 0.024 * s, 0.024 * s, cw)], color="#EFE3C2", n_sides=8, smooth=True)


def add_magic_staff(
    mb_matte: HdosMeshBuilder,
    mb_metal: HdosMeshBuilder,
    mb_glow: HdosMeshBuilder,
    m: RigMetrics,
    style="wizard_blue",  # "dark_wizard" | "wizard_blue" | "archmage" | "zamorak" | "druid" | "witch"
):
    """Sculpted iconic staff held upright in Weapon_R, clearing ground cleanly (>= 0.08m)."""
    s = m.s
    gp = m.hand_grip_pos("R")
    ww = {"Weapon_R": 1.0}
    x, y = gp.x, gp.y - 0.018 * s
    z_bot = max(0.08 * s, gp.z - 0.72 * s)
    z_top = gp.z + 0.88 * s

    if style == "dark_wizard":
        wood, metal, glow = "#2B2220", "#8A929E", "#E00814"
        mb_matte.add_limb([
            ((x, y, z_bot),                0.016 * s, 0.016 * s, ww),
            ((x, y, gp.z),                 0.019 * s, 0.019 * s, ww),
            ((x, y - 0.008 * s, z_top - 0.14 * s), 0.022 * s, 0.022 * s, ww),
            ((x, y - 0.012 * s, z_top - 0.04 * s), 0.030 * s, 0.030 * s, ww),
        ], color=wood, n_sides=8, smooth=True)
        # Iron claw prongs cradling glowing crimson orb!
        orb_c = Vector((x, y - 0.012 * s, z_top + 0.048 * s))
        mb_glow.add_lobe(orb_c, (0.062 * s, 0.062 * s, 0.068 * s), glow, ww, subdiv=2, smooth=True, ao_strength=0.02)
        for k in range(3):
            a = k * (2.0 * math.pi / 3.0)
            ca, sa = math.cos(a), math.sin(a)
            mb_metal.add_horn([
                ((x + ca * 0.024 * s, y - 0.012 * s + sa * 0.024 * s, z_top - 0.05 * s), 0.010 * s, 0.010 * s, ww),
                ((x + ca * 0.072 * s, y - 0.012 * s + sa * 0.072 * s, z_top + 0.04 * s), 0.008 * s, 0.008 * s, ww),
                ((x + ca * 0.052 * s, y - 0.012 * s + sa * 0.052 * s, z_top + 0.125 * s), 0.003 * s, 0.003 * s, ww),
            ], color=metal, tip_color="#C0C8D4", n_sides=5, smooth=False)
        mb_metal.add_ring((x, y - 0.012 * s, z_top - 0.045 * s), 0.032 * s, 0.009 * s, color=metal, major_seg=10, minor_seg=5, weights=ww)
    elif style == "wizard_blue":
        wood, metal, glow = "#6A482A", "#C4D0E0", "#0C7CFF"
        mb_matte.add_limb([
            ((x, y, z_bot),                0.016 * s, 0.016 * s, ww),
            ((x, y, gp.z),                 0.019 * s, 0.019 * s, ww),
            ((x, y - 0.006 * s, z_top - 0.04 * s), 0.025 * s, 0.025 * s, ww),
        ], color=wood, n_sides=8, smooth=True)
        mb_metal.add_ring((x, y - 0.006 * s, z_top - 0.045 * s), 0.028 * s, 0.010 * s, color=metal, major_seg=10, minor_seg=5, weights=ww)
        mb_metal.add_ring((x, y, z_bot + 0.03 * s), 0.019 * s, 0.007 * s, color=metal, major_seg=8, minor_seg=5, weights=ww)
        # Faceted glowing sapphire crystal nested in silver collar
        mb_glow.add_loft([
            {"c": (x, y - 0.006 * s, z_top - 0.010 * s), "rx": 0.022 * s, "ry": 0.022 * s, "n": 6, "w": ww},
            {"c": (x, y - 0.006 * s, z_top + 0.060 * s), "rx": 0.056 * s, "ry": 0.056 * s, "n": 6, "w": ww},
            {"c": (x, y - 0.006 * s, z_top + 0.148 * s), "rx": 0.004 * s, "ry": 0.004 * s, "n": 6, "w": ww},
        ], color=glow, cap_bottom=True, cap_top=True, smooth=False, ao_strength=0.02)
        for sx_p in (-1.0, 1.0):
            mb_metal.add_horn([
                ((x + sx_p * 0.024 * s, y - 0.006 * s, z_top - 0.04 * s), 0.009 * s, 0.009 * s, ww),
                ((x + sx_p * 0.068 * s, y - 0.006 * s, z_top + 0.04 * s), 0.008 * s, 0.008 * s, ww),
                ((x + sx_p * 0.046 * s, y - 0.006 * s, z_top + 0.11 * s), 0.003 * s, 0.003 * s, ww),
            ], color=metal, tip_color="#EEF4FA", n_sides=5, smooth=False)
    elif style == "archmage":
        wood, gold, glow = "#2A2438", "#ECC238", "#0EC6FF"
        z_top = gp.z + 0.94 * s
        mb_matte.add_limb([
            ((x, y, z_bot),                0.017 * s, 0.017 * s, ww),
            ((x, y, gp.z),                 0.021 * s, 0.021 * s, ww),
            ((x, y - 0.008 * s, z_top - 0.06 * s), 0.028 * s, 0.028 * s, ww),
        ], color=wood, n_sides=8, smooth=True)
        # Ornate gilded rings & crescent cradle around levitating radiant arcane crystal!
        for rz in (z_bot + 0.04 * s, gp.z - 0.14 * s, gp.z + 0.14 * s, z_top - 0.065 * s):
            mb_metal.add_ring((x, y - (0.008 * s if rz > gp.z + 0.2 * s else 0.0), rz), 0.028 * s if rz > gp.z + 0.2 * s else 0.023 * s, 0.009 * s, color=gold, major_seg=10, minor_seg=5, weights=ww)
        # Golden twin arched halo cradling crystal
        for sx_p in (-1.0, 1.0):
            mb_metal.add_horn([
                ((x + sx_p * 0.024 * s, y - 0.008 * s, z_top - 0.06 * s), 0.012 * s, 0.012 * s, ww),
                ((x + sx_p * 0.092 * s, y - 0.008 * s, z_top + 0.04 * s), 0.010 * s, 0.010 * s, ww),
                ((x + sx_p * 0.064 * s, y - 0.008 * s, z_top + 0.16 * s), 0.007 * s, 0.007 * s, ww),
                ((x + sx_p * 0.022 * s, y - 0.008 * s, z_top + 0.21 * s), 0.003 * s, 0.003 * s, ww),
            ], color=gold, tip_color="#FFF0A0", n_sides=6, smooth=True)
        # Radiant diamond crystal
        mb_glow.add_loft([
            {"c": (x, y - 0.008 * s, z_top - 0.008 * s), "rx": 0.004 * s, "ry": 0.004 * s, "n": 6, "w": ww},
            {"c": (x, y - 0.008 * s, z_top + 0.072 * s), "rx": 0.052 * s, "ry": 0.052 * s, "n": 6, "w": ww},
            {"c": (x, y - 0.008 * s, z_top + 0.168 * s), "rx": 0.004 * s, "ry": 0.004 * s, "n": 6, "w": ww},
        ], color=glow, cap_bottom=True, cap_top=True, smooth=False, ao_strength=0.02)
    elif style == "zamorak":
        # Dark gnarled Zamorakian prayer staff with forked chaotic finial & crimson rune core
        wood = "#2A1F1E"
        mb_matte.add_limb([
            ((x, y, z_bot),                         0.016 * s, 0.016 * s, ww),
            ((x + 0.014 * s, y + 0.006 * s, gp.z),  0.020 * s, 0.020 * s, ww),
            ((x - 0.016 * s, y - 0.012 * s, gp.z + 0.44 * s), 0.022 * s, 0.022 * s, ww),
            ((x + 0.004 * s, y - 0.018 * s, z_top - 0.06 * s), 0.026 * s, 0.026 * s, ww),
        ], color=wood, n_sides=7, smooth=True)
        # Jagged forked Zamorakian horns at staff head
        for sx_p in (-1.0, 1.0):
            mb_matte.add_horn([
                ((x + 0.004 * s, y - 0.018 * s, z_top - 0.06 * s), 0.018 * s, 0.016 * s, ww),
                ((x + sx_p * 0.076 * s, y - 0.022 * s, z_top + 0.05 * s), 0.013 * s, 0.012 * s, ww),
                ((x + sx_p * 0.044 * s, y - 0.026 * s, z_top + 0.16 * s), 0.003 * s, 0.003 * s, ww),
            ], color="#1C181C", tip_color="#8E1722", n_sides=6, smooth=False)
        mb_metal.add_ring((x + 0.004 * s, y - 0.018 * s, z_top - 0.06 * s), 0.030 * s, 0.009 * s, color="#4A4652", major_seg=8, minor_seg=5, weights=ww)
        mb_glow.add_lobe((x + 0.004 * s, y - 0.020 * s, z_top + 0.05 * s), (0.028 * s, 0.028 * s, 0.042 * s), "#E01014", ww, subdiv=1, smooth=False, ao_strength=0.02)
    elif style == "druid":
        # Living gnarled oak druidic staff with curving branch fork & verdant leaf cluster
        oak = "#6C4A2A"
        oak_hi = "#845E38"
        mb_matte.add_limb([
            ((x, y, z_bot),                         0.017 * s, 0.017 * s, ww),
            ((x + 0.012 * s, y + 0.005 * s, gp.z),  0.021 * s, 0.021 * s, ww),
            ((x - 0.014 * s, y - 0.010 * s, gp.z + 0.42 * s), 0.022 * s, 0.022 * s, ww),
            ((x + 0.010 * s, y - 0.018 * s, z_top - 0.08 * s), 0.024 * s, 0.024 * s, ww),
            ((x + 0.048 * s, y - 0.024 * s, z_top + 0.05 * s), 0.016 * s, 0.016 * s, ww),
            ((x + 0.016 * s, y - 0.028 * s, z_top + 0.14 * s), 0.008 * s, 0.008 * s, ww),
        ], color=oak, ring_colors=[oak, oak_hi, oak, oak_hi, oak], n_sides=8, smooth=True)
        # Side living twig shoot & emerald druidic leaves!
        mb_matte.add_horn([
            ((x + 0.002 * s, y - 0.016 * s, z_top - 0.08 * s), 0.014 * s, 0.014 * s, ww),
            ((x - 0.056 * s, y - 0.024 * s, z_top + 0.02 * s), 0.009 * s, 0.009 * s, ww),
            ((x - 0.072 * s, y - 0.028 * s, z_top + 0.09 * s), 0.003 * s, 0.003 * s, ww),
        ], color=oak_hi, tip_color="#4E7A38", n_sides=6, smooth=True)
        for lp, lr in (
            ((x + 0.056 * s, y - 0.024 * s, z_top + 0.08 * s), (22, 24, 15)),
            ((x + 0.024 * s, y - 0.032 * s, z_top + 0.15 * s), (-14, -20, 0)),
            ((x - 0.064 * s, y - 0.028 * s, z_top + 0.07 * s), (16, -28, -12)),
        ):
            mb_matte.add_lobe(lp, (0.022 * s, 0.012 * s, 0.044 * s), "#349A4B", ww, subdiv=1, smooth=True, rot_euler=tuple(math.radians(a) for a in lr))
    else:  # witch crooked stirring staff
        wood = "#543822"
        mb_matte.add_limb([
            ((x, y, z_bot),                         0.015 * s, 0.015 * s, ww),
            ((x - 0.010 * s, y, gp.z),              0.018 * s, 0.018 * s, ww),
            ((x + 0.018 * s, y - 0.014 * s, gp.z + 0.44 * s), 0.019 * s, 0.019 * s, ww),
            ((x - 0.018 * s, y - 0.022 * s, z_top - 0.10 * s), 0.022 * s, 0.022 * s, ww),
            ((x - 0.058 * s, y - 0.026 * s, z_top + 0.02 * s), 0.014 * s, 0.014 * s, ww),
            ((x - 0.022 * s, y - 0.028 * s, z_top + 0.08 * s), 0.007 * s, 0.007 * s, ww),
        ], color=wood, n_sides=7, smooth=True)
        # Purple cloth charm ribbon & dangling talisman bead
        mb_matte.add_ring((x - 0.028 * s, y - 0.024 * s, z_top - 0.05 * s), 0.022 * s, 0.008 * s, color="#7B2CA8", major_seg=8, minor_seg=5, weights=ww)
        mb_glow.add_lobe((x - 0.032 * s, y - 0.036 * s, z_top - 0.10 * s), (0.016 * s, 0.016 * s, 0.022 * s), "#48EE7A", ww, subdiv=1, smooth=True, ao_strength=0.05)


# ==============================================================================
# CUSTOM EXPRESSIVE ANIMATION OVERRIDES
# ==============================================================================
def author_monk_serene_clips(arm_obj, scale=1.0):
    """Serene clasped-hand monastic idle + calm walk + open-palm martial attack + death."""
    author_humanoid_4_clips(arm_obj, scale=scale, attack_style="slash")
    # Replace idle with iconic serene clasped-hand meditation stance!
    act_old = bpy.data.actions.get("idle")
    if act_old:
        bpy.data.actions.remove(act_old)
    s = scale
    idle_a = {
        "Pelvis": up_rot(1, -1, -2), "Spine": up_rot(2, 1, 1), "Chest": up_rot(2, 0, 1), "Head": up_rot(4, 0, 3),
        "Shoulder_L": up_rot(0, -4, -6), "Shoulder_R": up_rot(0, 4, 6),
        "UpperArm_L": limb_L(26, -6, 18), "Forearm_L": limb_L(74, -42, 0), "Hand_L": limb_L(8, -14, 0),
        "UpperArm_R": limb_R(26, -6, 18), "Forearm_R": limb_R(74, -42, 0), "Hand_R": limb_R(8, -14, 0),
        "Thigh_L": limb_L(3, 2, 0), "Shin_L": limb_L(-5, 0, 0),
        "Thigh_R": limb_R(2, 2, 0), "Shin_R": limb_R(-4, 0, 0),
    }
    idle_b = dict(idle_a)
    idle_b.update({
        "Pelvis": up_rot(-1, 1, 2), "Spine": up_rot(-2, -1, -1), "Chest": up_rot(-3, 0, -1), "Head": up_rot(0, 1, -4),
        "UpperArm_L": limb_L(28, -5, 18), "Forearm_L": limb_L(78, -42, 0),
        "UpperArm_R": limb_R(28, -5, 18), "Forearm_R": limb_R(78, -42, 0),
    })
    author_action(arm_obj, "idle", 72, [
        (0,  idle_a, {"Pelvis": (0, 0, -0.010 * s)}),
        (36, idle_b, {"Pelvis": (0, 0,  0.014 * s)}),
        (72, idle_a, {"Pelvis": (0, 0, -0.010 * s)}),
    ])


def author_staff_caster_clips(arm_obj, scale=1.0, hunch_pitch=0.0, has_cape_chain=False):
    """Mage / Druid / Witch animations holding staff poised forward in right hand."""
    author_humanoid_4_clips(arm_obj, scale=scale, attack_style="magic", hunch_pitch=hunch_pitch, has_cape_chain=has_cape_chain)
    act_old = bpy.data.actions.get("idle")
    if act_old:
        bpy.data.actions.remove(act_old)
    s, hp = scale, hunch_pitch

    def _cape(b, sw):
        d = {"Cape_Back": cape_rot(b, sw)}
        if has_cape_chain:
            d["Cape_Mid"] = cape_rot(b * 0.65, sw * 1.15)
            d["Cape_Hem"] = cape_rot(b * 0.50, sw * 1.35)
        return d

    idle_a = {
        "Pelvis": up_rot(1 + hp * 0.15, -2, -4), "Spine": up_rot(2 + hp * 0.55, 1, 2),
        "Chest": up_rot(2 + hp * 0.25, 0, 2), "Head": up_rot(-hp * 0.65 - 1, 0, 6),
        "UpperArm_R": limb_R(22, 8, 0), "Forearm_R": limb_R(32, -6, 0), "Hand_R": limb_R(-14, 0, 0),
        "UpperArm_L": limb_L(6, 6, 0), "Forearm_L": limb_L(18, -8, 0),
        "Thigh_L": limb_L(5, 3, 0), "Shin_L": limb_L(-8, 0, 0),
        "Thigh_R": limb_R(3, 3, 0), "Shin_R": limb_R(-5, 0, 0),
        **_cape(4, -3),
    }
    idle_b = dict(idle_a)
    idle_b.update({
        "Pelvis": up_rot(-1 + hp * 0.15, 2, 4), "Spine": up_rot(-3 + hp * 0.55, -1, -3),
        "Chest": up_rot(-4 + hp * 0.25, 0, -2), "Head": up_rot(-hp * 0.65 - 4, 2, -9),
        "UpperArm_R": limb_R(26, 10, 0), "Forearm_R": limb_R(36, -6, 0), "Hand_R": limb_R(-16, 0, 0),
        "UpperArm_L": limb_L(10, 8, 0), "Forearm_L": limb_L(24, -10, 0),
        **_cape(9, 4),
    })
    author_action(arm_obj, "idle", 72, [
        (0,  idle_a, {"Pelvis": (-0.008 * s, 0, -0.012 * s)}),
        (36, idle_b, {"Pelvis": ( 0.010 * s, 0,  0.018 * s)}),
        (72, idle_a, {"Pelvis": (-0.008 * s, 0, -0.012 * s)}),
    ])


def author_fairy_4_clips(arm_obj, scale=1.0, z_hover=0.18):
    """Graceful hovering fae animations with rapid smooth Wing_L/Wing_R butterfly flutter!"""
    s = scale

    def _w(flap_deg, tilt_deg=0.0):
        # Positive rz swings Wing_L (+X) backward toward +Y; negative rz swings Wing_R (-X) backward toward +Y
        return {
            "Wing_L": (0.0, -tilt_deg,  flap_deg),
            "Wing_R": (0.0,  tilt_deg, -flap_deg),
        }

    base_hover = {
        "Pelvis": up_rot(-4, 0, 0), "Spine": up_rot(4, 0, 0), "Chest": up_rot(3, 0, 0), "Head": up_rot(-3, 2, 4),
        "UpperArm_L": limb_L(10, 18, 0), "Forearm_L": limb_L(26, -10, 0),
        "UpperArm_R": limb_R(20, 14, 0), "Forearm_R": limb_R(34, -8, 0),
        "Thigh_L": limb_L(10, 4, 0), "Shin_L": limb_L(-24, 0, 0), "Foot_L": limb_L(-34, 0, 0),
        "Thigh_R": limb_R(-6, 4, 0), "Shin_R": limb_R(-18, 0, 0), "Foot_R": limb_R(-30, 0, 0),
    }
    hover_hi = dict(base_hover)
    hover_hi.update({
        "Pelvis": up_rot(-2, 2, 3), "Spine": up_rot(1, -2, -2), "Head": up_rot(-5, -2, -6),
        "UpperArm_L": limb_L(14, 24, 0), "Forearm_L": limb_L(32, -12, 0),
        "UpperArm_R": limb_R(26, 20, 0), "Forearm_R": limb_R(40, -10, 0),
        "Thigh_L": limb_L(6, 4, 0), "Shin_L": limb_L(-18, 0, 0),
        "Thigh_R": limb_R(-2, 4, 0), "Shin_R": limb_R(-26, 0, 0),
    })

    # 48-frame idle: 4 smooth butterfly wing beats (starting wide & majestic!) + dreamy hover bob
    idle_kfs = []
    for f in range(0, 49, 6):
        phase = f / 48.0
        bob = math.sin(phase * 2.0 * math.pi) * 0.048 * s
        pose = dict(hover_hi if (12 <= f <= 36) else base_hover)
        flap = -22.0 if ((f // 6) % 2 == 0) else 24.0
        tilt = -7.0 if ((f // 6) % 2 == 0) else 8.0
        pose.update(_w(flap, tilt))
        idle_kfs.append((f, pose, {"Pelvis": (math.sin(phase * 2.0 * math.pi) * 0.015 * s, 0.0, bob)}))
    author_action(arm_obj, "idle", 48, idle_kfs)

    # 24-frame walk: graceful forward fairy glide with brisk wide butterfly wing flutter
    glide_base = {
        "Pelvis": up_rot(14, 0, 0), "Spine": up_rot(10, 0, 0), "Chest": up_rot(6, 0, 0), "Head": up_rot(-20, 0, 0),
        "UpperArm_L": limb_L(-16, 24, 0), "Forearm_L": limb_L(18, -6, 0),
        "UpperArm_R": limb_R(28, 16, 0), "Forearm_R": limb_R(32, -8, 0),
        "Thigh_L": limb_L(-14, 4, 0), "Shin_L": limb_L(-24, 0, 0), "Foot_L": limb_L(-38, 0, 0),
        "Thigh_R": limb_R(-22, 4, 0), "Shin_R": limb_R(-18, 0, 0), "Foot_R": limb_R(-38, 0, 0),
    }
    walk_kfs = []
    for f in range(0, 25, 4):
        phase = f / 24.0
        bob = math.sin(phase * 2.0 * math.pi) * 0.040 * s
        pose = dict(glide_base)
        flap = -24.0 if ((f // 4) % 2 == 0) else 30.0
        pose.update(_w(flap, -8.0 if flap < 0 else 10.0))
        walk_kfs.append((f, pose, {"Pelvis": (0.0, 0.0, bob)}))
    author_action(arm_obj, "walk", 24, walk_kfs)

    # 30-frame attack: fairy wand sparkle wave with wide wing burst
    a_rise = dict(base_hover)
    a_rise.update({
        "Spine": up_rot(-12, 0, -14), "Head": up_rot(-6, 0, 10),
        "UpperArm_R": limb_R(118, 28, 0), "Forearm_R": limb_R(24, -8, 0),
        "UpperArm_L": limb_L(64, 34, 0), "Forearm_L": limb_L(28, -10, 0),
        **_w(-22, -10),
    })
    a_cast = dict(base_hover)
    a_cast.update({
        "Spine": up_rot(16, 0, 18), "Head": up_rot(-8, 0, -12),
        "UpperArm_R": limb_R(62, -16, 0), "Forearm_R": limb_R(12, -4, 0), "Hand_R": limb_R(-24, 0, 0),
        "UpperArm_L": limb_L(-12, 34, 0), "Forearm_L": limb_L(26, -8, 0),
        **_w(48, 12),
    })
    author_action(arm_obj, "attack", 30, [
        (0,  {**base_hover, **_w(36, 6)}, {"Pelvis": (0, 0, 0)}),
        (10, a_rise, {"Pelvis": (0, 0.04 * s, 0.09 * s)}),
        (17, a_cast, {"Pelvis": (0, -0.10 * s, 0.02 * s)}),
        (23, {**a_cast, **_w(-14, -6)}, {"Pelvis": (0, -0.06 * s, 0.01 * s)}),
        (30, {**base_hover, **_w(36, 6)}, {"Pelvis": (0, 0, 0)}),
    ])

    # 48-frame death: gently floats down onto the ground with folded drooping wings
    d_drop = {
        "Root": up_rot(-84, 0, 8), "Spine": up_rot(-6, 4, 0), "Head": up_rot(10, 8, 12),
        "UpperArm_R": limb_R(14, 52, 0), "Forearm_R": limb_R(20, 0, 0),
        "UpperArm_L": limb_L(12, 48, 0), "Forearm_L": limb_L(22, 0, 0),
        "Thigh_L": limb_L(10, 12, 0), "Shin_L": limb_L(-16, 0, 0),
        "Thigh_R": limb_R(6, 10, 0), "Shin_R": limb_R(-12, 0, 0),
        **_w(54, 14),
    }
    author_action(arm_obj, "death", 48, [
        (0,  {**base_hover, **_w(36, 6)}, {"Root": (0, 0, 0), "Pelvis": (0, 0, 0)}),
        (14, {**base_hover, "Spine": up_rot(-16, 6, -8), **_w(12, 0)}, {"Root": (0, 0.05 * s, 0), "Pelvis": (0, 0, -z_hover * 0.55)}),
        (32, d_drop, {"Root": (0, 0.42 * s, 0.12 * s), "Pelvis": (0, 0, -z_hover)}),
        (48, d_drop, {"Root": (0, 0.42 * s, 0.12 * s), "Pelvis": (0, 0, -z_hover)}),
    ])


# ==============================================================================
# FINALIZER HELPER (<= 3 MATERIALS STRICTLY ENFORCED!)
# ==============================================================================
def finalize_and_export(
    npc_id: str,
    arm_obj,
    mb_matte: HdosMeshBuilder,
    mb_metal: HdosMeshBuilder = None,
    mb_glow: HdosMeshBuilder = None,
    metal_pbr: str = "metal",
    glow_pbr: str = "emissive",
    glow_strength: float = 1.75,
    glow_alpha: float = None,
):
    if mb_matte is not None and len(mb_matte.bm.faces) > 0:
        mb_matte.finalize(make_hdos_material(f"HDOS_{npc_id}_Matte", pbr="matte"), arm_obj)
    elif mb_matte is not None:
        mb_matte.bm.free()

    if mb_metal is not None and len(mb_metal.bm.faces) > 0:
        mb_metal.finalize(make_hdos_material(f"HDOS_{npc_id}_{metal_pbr.title()}", pbr=metal_pbr), arm_obj)
    elif mb_metal is not None:
        mb_metal.bm.free()

    if mb_glow is not None and len(mb_glow.bm.faces) > 0:
        mb_glow.finalize(
            make_hdos_material(
                f"HDOS_{npc_id}_{glow_pbr.title()}",
                pbr=glow_pbr,
                emissive_hex=None,
                emissive_strength=glow_strength,
                alpha=glow_alpha,
            ),
            arm_obj,
        )
    elif mb_glow is not None:
        mb_glow.bm.free()

    out_path = NPC_OUT_DIR / f"{npc_id}.glb"
    export_glb(out_path)
    return out_path


# ==============================================================================
# THE 18 BESPOKE WAVE 21 HDOS HUMANOID SCULPTS
# ==============================================================================

# 1. MAN (Iconic Medieval Gielinor Citizen)
def build_man():
    clear_scene()
    m = RigMetrics(scale=1.0, shoulder_w=0.206, hip_x=0.098)
    s = m.s
    arm = build_human_armature("man_Rig", m)
    mb = HdosMeshBuilder("Man_Body")
    mb_met = HdosMeshBuilder("Man_Metal")

    sculpt_head_and_face(mb, None, m, skin_hex="#DFAA84", eye_hex="#3D5642", brow_hex="#5A391E", lip_hex="#8C594B")
    add_hair_short(mb, m, color="#6B4423", parted=False)
    add_mustache(mb, m, color="#6B4423", style="neat")

    # Tailored medieval linen tunic with folded open collar lapels, V-neck lacing & belted hip gear
    sculpt_torso_core(mb, m, torso_color="#3468A6", trim_color="#285082", belt_color="#5A3B22", collar_color="#DDD3BE")
    # V-neck open linen placket, folded tunic lapels & crisscrossed leather cord laces
    mb.add_wedge((0.0, -0.120 * s, m.z_chest + 0.140 * s), (0.056 * s, 0.022 * s, 0.125 * s), taper_top=(1.35, 1.0), color="#DFAA84", weights={"Chest": 1.0}, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_wedge(
            (sx * 0.068 * s, -0.098 * s, m.z_neck - 0.015 * s), (0.068 * s, 0.072 * s, 0.026 * s),
            taper_top=(0.82, 0.76), color="#DDD3BE", weights={"Chest": 0.85, "Neck": 0.15},
            rot_euler=(math.radians(22), sx * math.radians(16), sx * math.radians(-18)), smooth=True,
        )
    for lz in (m.z_chest + 0.115 * s, m.z_chest + 0.145 * s, m.z_chest + 0.172 * s):
        mb.add_wedge((0.0, -0.132 * s, lz), (0.046 * s, 0.012 * s, 0.008 * s), color="#5C3D22", weights={"Chest": 1.0}, rot_euler=(0, math.radians(15), 0))
        mb.add_wedge((0.0, -0.132 * s, lz), (0.046 * s, 0.012 * s, 0.008 * s), color="#5C3D22", weights={"Chest": 1.0}, rot_euler=(0, math.radians(-15), 0))

    # Tailored tunic lower peplum skirt hem (smoothly skinned over upper hips)
    add_skinned_loft(mb, [
        {"c": (0, 0.0, m.z_hip - 0.125 * s), "rx": m.hip_w + 0.036 * s, "ry": 0.136 * s, "n": 16, "rot": math.pi / 16, "w": make_skirt_weights(0.30, 0.70, 0.0, s)},
        {"c": (0, 0.0, m.z_hip - 0.065 * s), "rx": m.hip_w + 0.028 * s, "ry": 0.126 * s, "n": 16, "rot": math.pi / 16, "w": make_skirt_weights(0.65, 0.35, 0.0, s)},
        {"c": (0, 0.0, m.z_hip - 0.015 * s), "rx": m.hip_w + 0.022 * s, "ry": 0.118 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 1.0}},
    ], color="#3468A6", ring_colors=["#264E80", "#3468A6"], cap_bottom=False, cap_top=False, smooth=True)

    sculpt_belt_and_buckle(mb, mb_met, m, belt_hex="#5A3B22", buckle_hex="#DFB442")
    # Leather belt keeper loops + belted leather pouch (right hip) + medieval leather water-flask (left hip!)
    for sx in (-1.0, 1.0):
        mb.add_box((sx * 0.072 * s, -0.104 * s, m.z_spine - 0.025 * s), (0.016 * s, 0.024 * s, 0.064 * s), color="#462C18", weights={"Pelvis": 0.35, "Spine": 0.65}, rot_euler=(0, 0, sx * math.radians(-18)))
    add_hip_pouch(mb, mb_met, m, side=-1.0, pouch_hex="#684324", clasp_hex="#DFB442")
    pw_l = {"Pelvis": 0.85, "Spine": 0.15}
    fx, fy, fz = m.hip_w + 0.034 * s, -0.020 * s, m.z_hip + 0.025 * s
    mb.add_lobe((fx, fy, fz - 0.015 * s), (0.028 * s, 0.048 * s, 0.056 * s), "#6E4728", pw_l, subdiv=2, smooth=True)
    mb.add_cone((fx, fy, fz + 0.036 * s), 0.016 * s, 0.012 * s, 0.030 * s, color="#52341C", n_sides=8, weights=pw_l)
    mb.add_cone((fx, fy, fz + 0.064 * s), 0.011 * s, 0.013 * s, 0.016 * s, color="#B28A56", n_sides=8, weights=pw_l)
    mb_met.add_ring((fx, fy, fz + 0.048 * s), 0.018 * s, 0.005 * s, color="#DFB442", major_seg=10, minor_seg=5, weights=pw_l)

    sculpt_arms_and_hands(mb, m, upper_color="#3468A6", lower_color="#3468A6", cuff_color="#DDD3BE", hand_color="#DFAA84", sleeve_style="fitted")
    # Sculpted leather wrist bracer bands + cuffed ankle-strap boots
    for side, sx in (("L", 1.0), ("R", -1.0)):
        mb.add_ring((sx * (m.sw + 0.034 * s), -0.016 * s, m.z_wri + 0.025 * s), 0.040 * s, 0.008 * s, color="#DDD3BE", major_seg=10, minor_seg=5, weights={f"Forearm_{side}": 0.85, f"Hand_{side}": 0.15})
    sculpt_trousers_and_boots(mb, mb_met, m, leg_color="#826A4A", boot_color="#4E341F", boot_style="cuffed", buckle_hex="#DFB442")

    author_humanoid_4_clips(arm, scale=s, attack_style="slash")
    return finalize_and_export("man", arm, mb, mb_met, metal_pbr="gold")


# 2. WOMAN (Graceful Medieval Gielinor Townswoman)
def build_woman():
    clear_scene()
    m = RigMetrics(scale=0.96, shoulder_w=0.175, hip_x=0.092, female=True)
    s = m.s
    arm = build_human_armature("woman_Rig", m)
    mb = HdosMeshBuilder("Woman_Body")
    mb_met = HdosMeshBuilder("Woman_Metal")

    sculpt_head_and_face(mb, None, m, skin_hex="#E6BC9A", eye_hex="#3A6478", brow_hex="#6A3C22", lip_hex="#B45258", rosy_cheeks=True)
    add_hair_braided_wavy(mb, m, color="#7A4626", ribbon_color="#F0E6CE", braided=True)

    # Tailored laced crimson bodice over cream chemise neckline
    sculpt_torso_core(mb, m, torso_color="#8E2E3B", trim_color="#6E202B", belt_color="#4E301E", collar_color="#F2E9D8", feminine_bust=True)
    # Ruffled cream chemise scoop-neckline collar inset
    mb.add_loft([
        {"c": (0, -0.010 * s, m.z_chest + 0.148 * s), "rx": 0.104 * s, "ry": 0.094 * s, "n": 14, "w": {"Chest": 0.88, "Neck": 0.12}, "flute_amp": 0.03, "flute_freq": 7},
        {"c": (0, -0.004 * s, m.z_neck - 0.012 * s),  "rx": 0.088 * s, "ry": 0.080 * s, "n": 14, "w": {"Chest": 0.65, "Neck": 0.35}},
    ], color="#F2E9D8", cap_bottom=False, cap_top=True, smooth=True)
    # Front laced bodice stays + metallic eyelets
    for lz in (m.z_spine + 0.055 * s, m.z_chest - 0.025 * s, m.z_chest + 0.040 * s, m.z_chest + 0.100 * s):
        ly = -0.116 * s if lz < m.z_chest else -0.130 * s
        w_l = {"Spine": 0.65, "Chest": 0.35} if lz < m.z_chest else {"Chest": 1.0}
        mb.add_wedge((0.0, ly, lz), (0.058 * s, 0.012 * s, 0.008 * s), color="#EADBC0", weights=w_l, rot_euler=(0, math.radians(16), 0))
        mb.add_wedge((0.0, ly, lz), (0.058 * s, 0.012 * s, 0.008 * s), color="#EADBC0", weights=w_l, rot_euler=(0, math.radians(-16), 0))
        for sx in (-1.0, 1.0):
            mb_met.add_lobe((sx * 0.030 * s, ly - 0.004 * s, lz), (0.006 * s, 0.005 * s, 0.006 * s), "#E0B642", w_l, subdiv=1)

    sculpt_belt_and_buckle(mb, mb_met, m, belt_hex="#4E301E", buckle_hex="#E0B642")

    # Flowing knee-length vertically pleated medieval skirt smoothly skinned across Thigh_L/R & Shin_L/R!
    sculpt_flowing_robe_skirt(mb, m, color="#8E2E3B", trim_color="#D8C49E", length="knee", pleat_amp=0.016, n_sides=18)

    sculpt_arms_and_hands(mb, m, upper_color="#F2E9D8", lower_color="#F2E9D8", cuff_color="#8E2E3B", hand_color="#E6BC9A", sleeve_style="puffed_short")
    sculpt_trousers_and_boots(
        mb, mb_met, m, leg_color="#EAE2D2", boot_color="#4A2F1E", boot_style="slipper",
        include_upper_legs=False, ankle_start_z=m.z_knee + 0.04 * s, buckle_hex="#D8AF44",
    )

    author_humanoid_4_clips(arm, scale=s, attack_style="slash")
    return finalize_and_export("woman", arm, mb, mb_met, metal_pbr="gold")


# 3. SHOPKEEPER (Warm Gielinor General Store Merchant)
def build_shopkeeper():
    clear_scene()
    m = RigMetrics(scale=1.0, shoulder_w=0.208, hip_x=0.100, build="hearty")
    s = m.s
    arm = build_human_armature("shopkeeper_Rig", m)
    mb = HdosMeshBuilder("Shopkeeper_Body")
    mb_met = HdosMeshBuilder("Shopkeeper_Gold")

    sculpt_head_and_face(mb, None, m, skin_hex="#DDA782", eye_hex="#4A3A28", brow_hex="#5A391E", lip_hex="#8A5548", rosy_cheeks=True)
    add_hair_short(mb, m, color="#5E3C20", parted=True)
    add_mustache(mb, m, color="#5E3C20", style="handlebar")

    # Forest-green tailored merchant vest over rolled-sleeve ivory linen shirt
    sculpt_torso_core(mb, m, torso_color="#3D7335", trim_color="#2C5626", belt_color="#5B3C22", collar_color="#EFE9DB")
    # Cream linen shirt chest V-peek + brass vest buttons
    mb.add_wedge((0.0, -0.128 * s, m.z_chest + 0.128 * s), (0.072 * s, 0.022 * s, 0.145 * s), taper_top=(1.3, 1.0), color="#EFE9DB", weights={"Chest": 1.0}, smooth=True)
    for bz in (m.z_spine + 0.08 * s, m.z_chest - 0.01 * s, m.z_chest + 0.07 * s):
        bw = {"Chest": 1.0} if bz > m.z_chest - 0.02 * s else {"Spine": 0.6, "Chest": 0.4}
        mb_met.add_lobe((0.0, -0.136 * s, bz), (0.011 * s, 0.008 * s, 0.011 * s), "#E6BC42", bw, subdiv=1)

    # Rugged tan leather shopkeeper apron smoothly skinned over legs (zero leg clipping!)
    apron_rows = []
    for rz, hw_a, y_a, w_a in (
        (m.z_chest + 0.085 * s, 0.120 * s, -0.144 * s, {"Chest": 1.0}),
        (m.z_spine + 0.035 * s, 0.150 * s, -0.132 * s, {"Spine": 0.75, "Chest": 0.25}),
        (m.z_hip + 0.055 * s,   0.168 * s, -0.132 * s, {"Pelvis": 0.85, "Spine": 0.15}),
        (m.z_hip - 0.110 * s,   0.184 * s, -0.138 * s, make_skirt_weights(0.28, 0.72, 0.0, s)),
        (m.z_knee + 0.025 * s,  0.194 * s, -0.142 * s, make_skirt_weights(0.00, 0.75, 0.25, s)),
    ):
        pts = [(-hw_a, y_a + 0.024 * s, rz), (-hw_a * 0.45, y_a, rz), (hw_a * 0.45, y_a, rz), (hw_a, y_a + 0.024 * s, rz)]
        apron_rows.append((pts, 0.018 * s, (0.0, -1.0, 0.0), w_a))
    add_curved_panel_grid(mb, apron_rows, color="#B99262", smooth=True)
    # Apron front pocket + leather neck/waist tie straps
    mb.add_box((0.0, -0.144 * s, m.z_hip + 0.005 * s), (0.145 * s, 0.022 * s, 0.096 * s), color="#987246", bevel=0.005 * s, weights={"Pelvis": 0.90, "Spine": 0.10})
    sculpt_belt_and_buckle(mb, mb_met, m, belt_hex="#5A3B22", buckle_hex="#E6BC42")
    add_hip_pouch(mb, mb_met, m, side=1.0, pouch_hex="#684324", clasp_hex="#E6BC42", coin_purse=True)

    # Rolled ivory shirt sleeves exposing warm merchant forearms!
    sculpt_arms_and_hands(mb, m, upper_color="#EFE9DB", lower_color="#DDA782", cuff_color="#DDD4C0", hand_color="#DDA782", sleeve_style="rolled")
    sculpt_trousers_and_boots(mb, mb_met, m, leg_color="#5E4936", boot_color="#47311E", boot_style="cuffed")

    author_humanoid_4_clips(arm, scale=s, attack_style="slash")
    return finalize_and_export("shopkeeper", arm, mb, mb_met, metal_pbr="gold")


# 4. BANKER (Iconic Bank of Gielinor Officer)
def build_banker():
    clear_scene()
    m = RigMetrics(scale=1.01, shoulder_w=0.206, hip_x=0.098)
    s = m.s
    arm = build_human_armature("banker_Rig", m)
    mb = HdosMeshBuilder("Banker_Body")
    mb_met = HdosMeshBuilder("Banker_Gold")

    sculpt_head_and_face(mb, None, m, skin_hex="#E4BA98", eye_hex="#34465A", brow_hex="#382518", lip_hex="#8A584E")
    add_hair_short(mb, m, color="#382518", parted=True)

    # Gleaming brass-rimmed spectacles perched cleanly on nose bridge!
    hw = {"Head": 1.0}
    ey = m.hy_head - 0.109 * s
    ez = m.z_head0 + 0.118 * s
    for sx in (-1.0, 1.0):
        mb_met.add_ring((sx * 0.032 * s, ey, ez), 0.019 * s, 0.0032 * s, color="#DFB442", major_seg=12, minor_seg=5, weights=hw, rot_euler=(math.radians(90), 0, 0))
        # Spectacle ear temple arm
        mb_met.add_limb([
            ((sx * 0.052 * s, ey, ez), 0.003 * s, 0.003 * s, hw),
            ((sx * 0.088 * s, m.hy_head + 0.002 * s, ez + 0.004 * s), 0.003 * s, 0.003 * s, hw),
        ], color="#DFB442", n_sides=5, smooth=False)
    mb_met.add_limb([((-0.013 * s, ey - 0.002 * s, ez + 0.002 * s), 0.003 * s, 0.003 * s, hw), ((0.013 * s, ey - 0.002 * s, ez + 0.002 * s), 0.003 * s, 0.003 * s, hw)], color="#DFB442", n_sides=5)

    # Tailored dark charcoal-slate & burgundy guild coat with crisp high collar
    sculpt_torso_core(mb, m, torso_color="#363C4A", trim_color="#6D2230", belt_color="#2A2426", collar_color="#ECE8DF", extra_rx=0.008 * s, extra_ry=0.006 * s)
    # High stiff official collar & burgundy lapels + cravat tie
    mb.add_loft([
        {"c": (0, 0.004 * s, m.z_neck - 0.015 * s), "rx": 0.106 * s, "ry": 0.092 * s, "n": 12, "w": {"Chest": 0.72, "Neck": 0.28}, "front_y": 0.80},
        {"c": (0, 0.008 * s, m.z_neck + 0.032 * s), "rx": 0.112 * s, "ry": 0.098 * s, "n": 12, "w": {"Chest": 0.40, "Neck": 0.60}, "front_y": 0.72},
    ], color="#6D2230", cap_bottom=False, cap_top=True, smooth=True)
    mb.add_wedge((0.0, -0.116 * s, m.z_chest + 0.145 * s), (0.044 * s, 0.020 * s, 0.118 * s), taper_top=(1.15, 0.9), color="#ECE8DF", weights={"Chest": 1.0}, smooth=True)
    add_tailored_stole(mb, m, color="#6D2230")
    # Double-breasted gleaming brass guild buttons!
    for bz in (m.z_spine + 0.045 * s, m.z_chest - 0.030 * s, m.z_chest + 0.045 * s, m.z_chest + 0.115 * s):
        bw = {"Chest": 1.0} if bz >= m.z_chest - 0.02 * s else {"Spine": 0.65, "Chest": 0.35}
        for sx in (-1.0, 1.0):
            mb_met.add_lobe((sx * 0.044 * s, -0.136 * s, bz), (0.011 * s, 0.008 * s, 0.011 * s), "#E5BA40", bw, subdiv=1)

    # Tailored OPEN-FRONT burgundy-trimmed guild coat-tails over full charcoal formal trousers!
    sculpt_open_coat_tails(mb, m, coat_hex="#363C4A", trim_hex="#6D2230", hem_z=0.40)
    sculpt_belt_and_buckle(mb, mb_met, m, belt_hex="#262022", buckle_hex="#E5BA40")
    # Embossed leather ledger book pouch hanging at left hip
    pw = {"Pelvis": 0.85, "Spine": 0.15}
    mb.add_box((m.hip_w + 0.034 * s, -0.015 * s, m.z_hip - 0.010 * s), (0.052 * s, 0.145 * s, 0.185 * s), color="#5C282C", bevel=0.007 * s, weights=pw)
    mb.add_box((m.hip_w + 0.034 * s, -0.026 * s, m.z_hip - 0.010 * s), (0.036 * s, 0.148 * s, 0.168 * s), color="#EFE4CA", weights=pw)
    mb_met.add_box((m.hip_w + 0.058 * s, -0.015 * s, m.z_hip - 0.010 * s), (0.010 * s, 0.042 * s, 0.034 * s), color="#E5BA40", weights=pw)

    sculpt_arms_and_hands(mb, m, upper_color="#363C4A", lower_color="#363C4A", cuff_color="#6D2230", hand_color="#E4BA98", sleeve_style="fitted")
    sculpt_trousers_and_boots(mb, mb_met, m, leg_color="#262A34", boot_color="#1E1C1E", boot_style="cuffed", include_upper_legs=True, buckle_hex="#E5BA40")

    author_humanoid_4_clips(arm, scale=s, attack_style="slash")
    return finalize_and_export("banker", arm, mb, mb_met, metal_pbr="gold")


# 5. GE_CLERK (Iconic Grand Exchange Clerk)
def build_ge_clerk():
    clear_scene()
    m = RigMetrics(scale=1.01, shoulder_w=0.204, hip_x=0.098)
    s = m.s
    arm = build_human_armature("ge_clerk_Rig", m)
    mb = HdosMeshBuilder("GEClerk_Body")
    mb_gold = HdosMeshBuilder("GEClerk_Gold")

    sculpt_head_and_face(mb, None, m, skin_hex="#E5BC9A", eye_hex="#3A5068", brow_hex="#4A2E1C", lip_hex="#8E5850")
    add_hair_short(mb, m, color="#4A2E1C", parted=True)

    # Distinguished burgundy-and-gold trimmed royal exchange coat
    sculpt_torso_core(mb, m, torso_color="#6E1B2B", trim_color="#C99A2E", belt_color="#32161E", collar_color="#F6F3EC", extra_rx=0.008 * s, extra_ry=0.006 * s)
    # Crisp ruffled white silk cravat cascading down front chest!
    mb.add_loft([
        {"c": (0, -0.122 * s, m.z_chest + 0.045 * s), "rx": 0.034 * s, "ry": 0.018 * s, "n": 10, "w": {"Chest": 1.0}, "flute_amp": 0.14, "flute_freq": 5},
        {"c": (0, -0.126 * s, m.z_chest + 0.115 * s), "rx": 0.044 * s, "ry": 0.022 * s, "n": 10, "w": {"Chest": 1.0}, "flute_amp": 0.16, "flute_freq": 5},
        {"c": (0, -0.096 * s, m.z_neck - 0.006 * s),  "rx": 0.056 * s, "ry": 0.046 * s, "n": 10, "w": {"Chest": 0.65, "Neck": 0.35}},
    ], color="#F6F3EC", cap_bottom=True, cap_top=True, smooth=True)
    # Ornate gleaming brass/gold shoulder braiding epaulettes & chest aiguillette cord!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        pw = {"Chest": 0.35, f"Shoulder_{side}": 0.50, f"UpperArm_{side}": 0.15}
        mb_gold.add_box((sx * (m.sw + 0.006 * s), 0.0, m.z_sh + 0.036 * s), (0.112 * s, 0.088 * s, 0.024 * s), color="#ECC238", bevel=0.006 * s, weights=pw, rot_euler=(0, sx * math.radians(18), 0), smooth=True)
        # Fringed epaulette trim roll
        mb_gold.add_limb([
            ((sx * (m.sw + 0.048 * s), -0.042 * s, m.z_sh + 0.016 * s), 0.016 * s, 0.014 * s, pw),
            ((sx * (m.sw + 0.048 * s),  0.042 * s, m.z_sh + 0.016 * s), 0.016 * s, 0.014 * s, pw),
        ], color="#F5D252", n_sides=6, smooth=True)
    # Draped golden aiguillette cord loop across right chest!
    mb_gold.add_limb([
        ((-0.185 * s, -0.088 * s, m.z_sh + 0.024 * s), 0.010 * s, 0.010 * s, {"Chest": 0.7, "Shoulder_R": 0.3}),
        ((-0.115 * s, -0.146 * s, m.z_chest + 0.065 * s), 0.010 * s, 0.010 * s, {"Chest": 1.0}),
        ((-0.035 * s, -0.148 * s, m.z_chest + 0.092 * s), 0.010 * s, 0.010 * s, {"Chest": 1.0}),
    ], color="#F2CC42", n_sides=6, smooth=True)
    # Gold buttons & coat lapel gold piping
    for bz in (m.z_spine + 0.05 * s, m.z_chest - 0.025 * s, m.z_chest + 0.048 * s, m.z_chest + 0.115 * s):
        bw = {"Chest": 1.0} if bz >= m.z_chest - 0.02 * s else {"Spine": 0.65, "Chest": 0.35}
        for sx in (-1.0, 1.0):
            mb_gold.add_lobe((sx * 0.048 * s, -0.136 * s, bz), (0.011 * s, 0.008 * s, 0.011 * s), "#ECC238", bw, subdiv=1)

    # Tailored OPEN-FRONT royal burgundy & gold-trimmed exchange coat tails over formal trousers!
    add_tailored_stole(mb, m, color="#D8AA34")
    sculpt_open_coat_tails(mb, m, coat_hex="#6E1B2B", trim_hex="#D8AA34", hem_z=0.38)
    sculpt_belt_and_buckle(mb, mb_gold, m, belt_hex="#34141D", buckle_hex="#ECC238")

    # Sculpted arms + gilded burgundy cuffs
    sculpt_arms_and_hands(mb, m, upper_color="#6E1B2B", lower_color="#6E1B2B", cuff_color="#D8AA34", hand_color="#E5BC9A", sleeve_style="fitted")

    # Ornate Royal Exchange Ledger in Hand_L + White Plume Quill Pen in Weapon_R!
    gl = m.hand_grip_pos("L")
    hw_l = {"Hand_L": 1.0}
    mb.add_box((gl.x - 0.018 * s, gl.y - 0.055 * s, gl.z + 0.035 * s), (0.044 * s, 0.165 * s, 0.210 * s), color="#481822", bevel=0.006 * s, weights=hw_l, rot_euler=(math.radians(18), 0, math.radians(-14)))
    mb.add_box((gl.x - 0.018 * s, gl.y - 0.064 * s, gl.z + 0.035 * s), (0.030 * s, 0.160 * s, 0.194 * s), color="#F4EBD2", weights=hw_l, rot_euler=(math.radians(18), 0, math.radians(-14)))
    mb_gold.add_box((gl.x - 0.042 * s, gl.y - 0.055 * s, gl.z + 0.035 * s), (0.010 * s, 0.068 * s, 0.068 * s), color="#ECC238", weights=hw_l, rot_euler=(math.radians(18), 0, math.radians(-14)))

    gr = m.hand_grip_pos("R")
    ww_r = {"Weapon_R": 1.0}
    mb_gold.add_horn([
        ((gr.x, gr.y - 0.015 * s, gr.z - 0.02 * s), 0.006 * s, 0.006 * s, ww_r),
        ((gr.x, gr.y - 0.075 * s, gr.z - 0.04 * s), 0.002 * s, 0.002 * s, ww_r),
    ], color="#ECC238", tip_color="#FFF2A8", n_sides=5)
    mb.add_limb([
        ((gr.x, gr.y - 0.010 * s, gr.z - 0.015 * s), 0.006 * s, 0.006 * s, ww_r),
        ((gr.x - 0.015 * s, gr.y + 0.055 * s, gr.z + 0.115 * s), 0.024 * s, 0.008 * s, ww_r),
        ((gr.x - 0.025 * s, gr.y + 0.095 * s, gr.z + 0.215 * s), 0.018 * s, 0.006 * s, ww_r),
        ((gr.x - 0.030 * s, gr.y + 0.115 * s, gr.z + 0.265 * s), 0.005 * s, 0.003 * s, ww_r),
    ], color="#FAF8F2", n_sides=6, smooth=True)

    sculpt_trousers_and_boots(mb, mb_gold, m, leg_color="#252936", boot_color="#1D1B20", boot_style="cuffed", include_upper_legs=True, buckle_hex="#ECC238")

    # Dignified attentive idle (ledger raised politely, quill poised!)
    author_humanoid_4_clips(arm, scale=s, attack_style="slash")
    act_old = bpy.data.actions.get("idle")
    if act_old:
        bpy.data.actions.remove(act_old)
    id_a = {
        "Pelvis": up_rot(1, -1, -3), "Spine": up_rot(1, 1, 2), "Chest": up_rot(1, 0, 2), "Head": up_rot(-1, 0, 5),
        "UpperArm_L": limb_L(24, 6, 0), "Forearm_L": limb_L(64, -22, 0),
        "UpperArm_R": limb_R(20, 8, 0), "Forearm_R": limb_R(56, -18, 0),
        "Thigh_L": limb_L(3, 2, 0), "Shin_L": limb_L(-5, 0, 0),
        "Thigh_R": limb_R(2, 2, 0), "Shin_R": limb_R(-4, 0, 0),
    }
    id_b = dict(id_a)
    id_b.update({
        "Pelvis": up_rot(-1, 1, 3), "Spine": up_rot(-2, -1, -2), "Head": up_rot(-3, 2, -8),
        "Forearm_R": limb_R(62, -24, 0), "Forearm_L": limb_L(60, -20, 0),
    })
    author_action(arm, "idle", 72, [
        (0,  id_a, {"Pelvis": (0, 0, -0.010 * s)}),
        (36, id_b, {"Pelvis": (0, 0,  0.014 * s)}),
        (72, id_a, {"Pelvis": (0, 0, -0.010 * s)}),
    ])
    return finalize_and_export("ge_clerk", arm, mb, mb_gold, metal_pbr="gold")


# 6. COOK (Iconic Lumbridge Castle Cook / Master Chef)
def build_cook():
    clear_scene()
    m = RigMetrics(scale=1.0, shoulder_w=0.212, hip_x=0.102, build="hearty")
    s = m.s
    arm = build_human_armature("cook_Rig", m)
    mb = HdosMeshBuilder("Cook_Body")
    mb_met = HdosMeshBuilder("Cook_Gold")

    sculpt_head_and_face(mb, None, m, skin_hex="#E6B692", eye_hex="#3A4B38", brow_hex="#4E341E", lip_hex="#925448", rosy_cheeks=True)
    # Neat hair peeking beneath tall chef toque + grand curled chef mustache!
    add_hair_short(mb, m, color="#52361E")
    add_mustache(mb, m, color="#52361E", style="chef")

    # Tall puffed pleated white toque chef hat!
    hw = {"Head": 1.0}
    z0 = m.z_head0
    mb.add_loft([
        {"c": (0, 0.002 * s, z0 + 0.165 * s), "rx": 0.105 * s, "ry": 0.115 * s, "n": 14, "rot": math.pi / 14, "w": hw},
        {"c": (0, 0.002 * s, z0 + 0.245 * s), "rx": 0.108 * s, "ry": 0.118 * s, "n": 14, "rot": math.pi / 14, "w": hw, "flute_amp": 0.03, "flute_freq": 7},
        {"c": (0, 0.008 * s, z0 + 0.315 * s), "rx": 0.154 * s, "ry": 0.162 * s, "n": 14, "rot": math.pi / 14, "w": hw, "flute_amp": 0.06, "flute_freq": 7},
        {"c": (0, 0.014 * s, z0 + 0.405 * s), "rx": 0.164 * s, "ry": 0.172 * s, "n": 14, "rot": math.pi / 14, "w": hw, "flute_amp": 0.07, "flute_freq": 7},
        {"c": (0, 0.016 * s, z0 + 0.468 * s), "rx": 0.110 * s, "ry": 0.118 * s, "n": 14, "rot": math.pi / 14, "w": hw},
    ], color="#FAF8F2", ring_colors=["#EAE5DA", "#FAF8F2", "#FFFFFF", "#FAF8F2"], cap_bottom=True, cap_top=True, smooth=True)
    for k in range(5):
        ang = k * (2.0 * math.pi / 5.0)
        mb.add_lobe((math.cos(ang) * 0.068 * s, 0.012 * s + math.sin(ang) * 0.068 * s, z0 + 0.448 * s), (0.068 * s, 0.068 * s, 0.056 * s), "#FFFFFF", hw, subdiv=1, smooth=True)

    # Double-breasted crisp white chef coat with brass buttons + vibrant crimson neckerchief!
    sculpt_torso_core(mb, m, torso_color="#F6F3EB", trim_color="#E4DFD2", belt_color="#DCD5C6", collar_color="#B8222B", include_belt=False, extra_rx=0.008 * s, extra_ry=0.012 * s)
    # Crimson knotted neckerchief & dangling knot tails
    mb.add_ring((0, -0.004 * s, m.z_neck - 0.006 * s), 0.088 * s, 0.022 * s, color="#B8222B", major_seg=12, minor_seg=6, weights={"Chest": 0.70, "Neck": 0.30})
    mb.add_lobe((0.0, -0.104 * s, m.z_neck - 0.024 * s), (0.028 * s, 0.022 * s, 0.026 * s), "#9C1A22", {"Chest": 0.85, "Neck": 0.15}, subdiv=1)
    for sx in (-1.0, 1.0):
        mb.add_wedge((sx * 0.024 * s, -0.122 * s, m.z_chest + 0.115 * s), (0.032 * s, 0.014 * s, 0.105 * s), taper_top=(0.65, 0.8), color="#C42630", weights={"Chest": 1.0}, rot_euler=(math.radians(8), 0, sx * math.radians(16)))
    # Double-breasted brass buttons
    for bz in (m.z_spine + 0.075 * s, m.z_chest + 0.000 * s, m.z_chest + 0.075 * s, m.z_chest + 0.135 * s):
        bw = {"Chest": 1.0} if bz >= m.z_chest else {"Spine": 0.60, "Chest": 0.40}
        for sx in (-1.0, 1.0):
            mb_met.add_lobe((sx * 0.056 * s, -0.146 * s, bz), (0.012 * s, 0.009 * s, 0.012 * s), "#E5BA40", bw, subdiv=1)

    # Flour-dusted cream apron skinned smoothly across legs!
    apron_rows = []
    for rz, hw_a, y_a, w_a in (
        (m.z_spine - 0.015 * s, 0.172 * s, -0.132 * s, {"Pelvis": 0.45, "Spine": 0.55}),
        (m.z_hip + 0.030 * s,   0.184 * s, -0.138 * s, {"Pelvis": 0.85, "Spine": 0.15}),
        (m.z_hip - 0.125 * s,   0.198 * s, -0.146 * s, make_skirt_weights(0.25, 0.75, 0.0, s)),
        (m.z_knee - 0.015 * s,  0.208 * s, -0.152 * s, make_skirt_weights(0.00, 0.65, 0.35, s)),
    ):
        pts = [(-hw_a, y_a + 0.032 * s, rz), (-hw_a * 0.45, y_a, rz), (hw_a * 0.45, y_a, rz), (hw_a, y_a + 0.032 * s, rz)]
        apron_rows.append((pts, 0.018 * s, (0.0, -1.0, 0.0), w_a))

    def _flour_dust(fc, r, k, nr, nc):
        if (r == 1 and k == 0) or (r == 2 and k == 2) or (r == 0 and k == 1):
            return "#FFFFFF"
        return "#ECE6D8"

    add_curved_panel_grid(mb, apron_rows, color="#ECE6D8", color_fn=_flour_dust, smooth=True)
    # Waist apron sash band
    mb.add_loft([
        {"c": (0, 0.0, m.z_spine - 0.048 * s), "rx": m.waist_w + 0.022 * s, "ry": 0.122 * s, "n": 14, "w": {"Pelvis": 0.45, "Spine": 0.55}},
        {"c": (0, 0.0, m.z_spine + 0.008 * s), "rx": m.waist_w + 0.022 * s, "ry": 0.122 * s, "n": 14, "w": {"Pelvis": 0.25, "Spine": 0.75}},
    ], color="#FAF8F2", cap_bottom=True, cap_top=True, smooth=True)

    # Rolled white chef sleeves + carved wooden stirring ladle in Weapon_R!
    sculpt_arms_and_hands(mb, m, upper_color="#F6F3EB", lower_color="#E6B692", cuff_color="#E4DFD2", hand_color="#E6B692", sleeve_style="rolled")
    gp = m.hand_grip_pos("R")
    ww = {"Weapon_R": 1.0}
    mb.add_limb([
        ((gp.x, gp.y + 0.040 * s, gp.z - 0.085 * s), 0.013 * s, 0.013 * s, ww),
        ((gp.x, gp.y - 0.015 * s, gp.z),             0.015 * s, 0.015 * s, ww),
        ((gp.x, gp.y - 0.145 * s, gp.z + 0.295 * s), 0.014 * s, 0.014 * s, ww),
        ((gp.x, gp.y - 0.215 * s, gp.z + 0.435 * s), 0.012 * s, 0.012 * s, ww),
    ], color="#8E5E32", n_sides=8, smooth=True)
    # Carved wooden ladle scoop bowl
    mb.add_loft([
        {"c": (gp.x, gp.y - 0.245 * s, gp.z + 0.455 * s), "rx": 0.046 * s, "ry": 0.056 * s, "n": 10, "w": ww},
        {"c": (gp.x, gp.y - 0.265 * s, gp.z + 0.495 * s), "rx": 0.064 * s, "ry": 0.074 * s, "n": 10, "w": ww},
        {"c": (gp.x, gp.y - 0.258 * s, gp.z + 0.502 * s), "rx": 0.044 * s, "ry": 0.052 * s, "n": 10, "w": ww},
    ], color="#A4703E", ring_colors=["#8A5A2E", "#5C3A1C"], cap_bottom=True, cap_top=True, smooth=True)

    sculpt_trousers_and_boots(mb, mb_met, m, leg_color="#4E3B2B", boot_color="#342419", boot_style="cuffed")

    # Lively chef idle holding ladle ready to stir!
    author_humanoid_4_clips(arm, scale=s, attack_style="crush")
    act_old = bpy.data.actions.get("idle")
    if act_old:
        bpy.data.actions.remove(act_old)
    id_a = {
        "Pelvis": up_rot(1, -2, -4), "Spine": up_rot(2, 1, 2), "Chest": up_rot(2, 0, 2), "Head": up_rot(-2, 0, 6),
        "UpperArm_R": limb_R(28, 10, 0), "Forearm_R": limb_R(46, -12, 0),
        "UpperArm_L": limb_L(6, 8, 0), "Forearm_L": limb_L(22, -10, 0),
        "Thigh_L": limb_L(4, 3, 0), "Shin_L": limb_L(-7, 0, 0),
        "Thigh_R": limb_R(3, 3, 0), "Shin_R": limb_R(-5, 0, 0),
    }
    id_b = dict(id_a)
    id_b.update({
        "Pelvis": up_rot(-1, 2, 4), "Spine": up_rot(-3, -2, -4), "Head": up_rot(-5, 2, -10),
        "UpperArm_R": limb_R(36, 14, 0), "Forearm_R": limb_R(58, -18, 0),
        "UpperArm_L": limb_L(10, 12, 0), "Forearm_L": limb_L(28, -12, 0),
    })
    author_action(arm, "idle", 72, [
        (0,  id_a, {"Pelvis": (-0.010 * s, 0, -0.012 * s)}),
        (36, id_b, {"Pelvis": ( 0.010 * s, 0,  0.020 * s)}),
        (72, id_a, {"Pelvis": (-0.010 * s, 0, -0.012 * s)}),
    ])
    return finalize_and_export("cook", arm, mb, mb_met, metal_pbr="gold")


# 7. GUIDE (Iconic Gielinor Guide / Mentor)
def build_guide():
    clear_scene()
    m = RigMetrics(scale=1.01, shoulder_w=0.210, hip_x=0.098)
    s = m.s
    arm = build_human_armature("guide_Rig", m)
    mb = HdosMeshBuilder("Guide_Body")
    mb_met = HdosMeshBuilder("Guide_Gold")

    sculpt_head_and_face(mb, None, m, skin_hex="#DDA680", eye_hex="#3E5C48", brow_hex="#5C3B1E", lip_hex="#865548")
    add_hair_short(mb, m, color="#5C3B1E", parted=True)
    add_beard(mb, m, color="#5C3B1E", style="trimmed")

    # Seasoned adventurer vest over olive-brown tunic!
    sculpt_torso_core(mb, m, torso_color="#6E4E2E", trim_color="#4E341D", belt_color="#482F1A", collar_color="#5C6838")
    # Olive-brown inner tunic collar & open front shirt strip under leather vest lapels
    mb.add_wedge((0.0, -0.122 * s, m.z_chest + 0.075 * s), (0.064 * s, 0.024 * s, 0.250 * s), taper_top=(1.15, 0.95), color="#5C6838", weights={"Chest": 0.80, "Spine": 0.20}, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.056 * s, -0.124 * s, m.z_neck - 0.012 * s), 0.022 * s, 0.014 * s, {"Chest": 0.90, "Neck": 0.10}),
            ((sx * 0.044 * s, -0.136 * s, m.z_chest + 0.045 * s), 0.024 * s, 0.014 * s, {"Chest": 1.0}),
            ((sx * 0.042 * s, -0.122 * s, m.z_spine + 0.015 * s), 0.022 * s, 0.014 * s, {"Spine": 0.85, "Pelvis": 0.15}),
        ], color="#52371E", n_sides=6, smooth=False)
        # Shoulder leather vest trim tabs & brass clasps
        mb_met.add_lobe((sx * 0.042 * s, -0.144 * s, m.z_chest + 0.085 * s), (0.010 * s, 0.008 * s, 0.010 * s), "#E0B440", {"Chest": 1.0}, subdiv=1)
        mb_met.add_lobe((sx * 0.042 * s, -0.138 * s, m.z_chest - 0.010 * s), (0.010 * s, 0.008 * s, 0.010 * s), "#E0B440", {"Chest": 0.5, "Spine": 0.5}, subdiv=1)

    sculpt_belt_and_buckle(mb, mb_met, m, belt_hex="#482F1A", buckle_hex="#E0B440")
    add_crossbody_satchel_and_scroll(mb, mb_met, m)

    # Olive-brown tunic sleeves with leather wrist cuffs
    sculpt_arms_and_hands(mb, m, upper_color="#5C6838", lower_color="#5C6838", cuff_color="#5A3C20", hand_color="#DDA680", sleeve_style="fitted")
    sculpt_trousers_and_boots(mb, mb_met, m, leg_color="#544C42", boot_color="#442E1B", boot_style="cuffed", buckle_hex="#D6A83A")

    # Welcoming mentor stance idle!
    author_humanoid_4_clips(arm, scale=s, attack_style="slash")
    act_old = bpy.data.actions.get("idle")
    if act_old:
        bpy.data.actions.remove(act_old)
    id_a = {
        "Pelvis": up_rot(1, -2, -5), "Spine": up_rot(1, 1, 3), "Chest": up_rot(1, 0, 3), "Head": up_rot(-2, 0, 6),
        "UpperArm_R": limb_R(18, 12, 0), "Forearm_R": limb_R(36, -12, 0),
        "UpperArm_L": limb_L(10, 10, 0), "Forearm_L": limb_L(28, -14, 0),
        "Thigh_L": limb_L(5, 3, 0), "Shin_L": limb_L(-7, 0, 0),
        "Thigh_R": limb_R(2, 3, 0), "Shin_R": limb_R(-4, 0, 0),
    }
    id_b = dict(id_a)
    id_b.update({
        "Pelvis": up_rot(-1, 2, 4), "Spine": up_rot(-3, -2, -3), "Head": up_rot(-4, 2, -9),
        "UpperArm_R": limb_R(28, 18, 0), "Forearm_R": limb_R(46, -16, 0),
        "UpperArm_L": limb_L(14, 14, 0), "Forearm_L": limb_L(32, -16, 0),
    })
    author_action(arm, "idle", 72, [
        (0,  id_a, {"Pelvis": (-0.008 * s, 0, -0.012 * s)}),
        (36, id_b, {"Pelvis": ( 0.010 * s, 0,  0.018 * s)}),
        (72, id_a, {"Pelvis": (-0.008 * s, 0, -0.012 * s)}),
    ])
    return finalize_and_export("guide", arm, mb, mb_met, metal_pbr="gold")


# 8. MONK (Edgeville Monastery Friar)
def build_monk():
    clear_scene()
    m = RigMetrics(scale=1.0, shoulder_w=0.200, hip_x=0.096)
    s = m.s
    arm = build_human_armature("monk_Rig", m)
    mb = HdosMeshBuilder("Monk_Body")

    sculpt_head_and_face(mb, None, m, skin_hex="#E3B896", eye_hex="#4A4238", brow_hex="#644B36", lip_hex="#8E5D50")
    # Iconic monastic tonsure hair ring (smooth bare scalp dome + thick monk hair halo!)
    hw = {"Head": 1.0}
    z0 = m.z_head0
    mb.add_loft([
        {"c": (0, 0.018 * s, z0 + 0.095 * s), "rx": 0.088 * s, "ry": 0.092 * s, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 0.52, "back_y": 1.15},
        {"c": (0, 0.008 * s, z0 + 0.145 * s), "rx": 0.095 * s, "ry": 0.106 * s, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 0.88, "back_y": 1.12},
        {"c": (0, 0.006 * s, z0 + 0.188 * s), "rx": 0.096 * s, "ry": 0.108 * s, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 0.96, "back_y": 1.08},
        {"c": (0, 0.006 * s, z0 + 0.194 * s), "rx": 0.084 * s, "ry": 0.094 * s, "n": 14, "rot": math.pi / 14, "w": hw},
    ], color="#644B36", ring_colors=["#543D2B", "#644B36", "#543D2B"], cap_bottom=True, cap_top=False, smooth=True)

    # Draped brown hooded monk robes with dropped cowl, scapular stole, rope belt & wooden prayer beads!
    sculpt_torso_core(mb, m, torso_color="#85603C", trim_color="#6E4E30", belt_color="#D8C89E", collar_color="#755333", include_belt=False, extra_rx=0.010 * s, extra_ry=0.010 * s)
    add_dropped_cowl(mb, m, cowl_hex="#755333")
    # Monastic front & back scapular cloth panel draping calmly over chest & robe front
    scap_rows = []
    for rz, hw_s, y_s, w_s in (
        (m.z_chest + 0.120 * s, 0.092 * s, -0.138 * s, {"Chest": 1.0}),
        (m.z_spine + 0.010 * s, 0.088 * s, -0.120 * s, {"Spine": 0.70, "Pelvis": 0.30}),
        (m.z_hip - 0.110 * s,   0.096 * s, -0.164 * s, make_skirt_weights(0.30, 0.70, 0.0, s)),
        (m.z_knee + 0.010 * s,  0.102 * s, -0.194 * s, make_skirt_weights(0.00, 0.65, 0.35, s)),
        (m.z_ankle + 0.180 * s, 0.106 * s, -0.222 * s, make_skirt_weights(0.00, 0.15, 0.85, s)),
    ):
        pts = [(-hw_s, y_s + 0.010 * s, rz), (0.0, y_s, rz), (hw_s, y_s + 0.010 * s, rz)]
        scap_rows.append((pts, 0.015 * s, (0.0, -1.0, 0.0), w_s))
    add_curved_panel_grid(mb, scap_rows, color="#735132", smooth=True)

    sculpt_flowing_robe_skirt(mb, m, color="#85603C", trim_color="#6A4A2D", length="full", pleat_amp=0.013, n_sides=20)
    sculpt_belt_and_buckle(mb, None, m, belt_hex="#D8C89E", buckle_hex=None, rope=True)
    # Extra monastic wooden prayer-scroll case tucked at left waist cord + carved rosary beads
    mb.add_limb([
        ((0.154 * s, -0.025 * s, m.z_hip + 0.025 * s), 0.024 * s, 0.024 * s, {"Pelvis": 0.85, "Spine": 0.15}),
        ((0.160 * s, -0.025 * s, m.z_hip + 0.148 * s), 0.024 * s, 0.024 * s, {"Pelvis": 0.65, "Spine": 0.35}),
    ], color="#6C492A", n_sides=10, smooth=True)
    mb.add_limb([
        ((0.160 * s, -0.025 * s, m.z_hip + 0.145 * s), 0.018 * s, 0.018 * s, {"Pelvis": 0.65, "Spine": 0.35}),
        ((0.162 * s, -0.025 * s, m.z_hip + 0.188 * s), 0.018 * s, 0.018 * s, {"Pelvis": 0.65, "Spine": 0.35}),
    ], color="#EFE4C4", n_sides=8, smooth=True)

    # Wooden prayer beads (13 sculpted rosary beads + carved cross) hanging from right side of rope belt!
    bw_r = make_skirt_weights(0.55, 0.45, 0.0, s)
    for k in range(13):
        t = k / 12.0
        ang = t * math.pi
        bx = (-0.116 - math.sin(ang) * 0.042) * s
        by = (-0.108 - math.sin(ang) * 0.024) * s
        bz = (m.z_spine - 0.042 - math.sin(ang) * 0.245) * s
        pt = (bx, by, bz)
        mb.add_lobe(pt, (0.013 * s, 0.013 * s, 0.013 * s), "#5A361C" if k % 2 == 0 else "#784A28", bw_r(pt), subdiv=1, smooth=True)
    # Small carved wooden cross charm at bottom of prayer beads
    p_cr = (-0.160 * s, -0.134 * s, m.z_spine - 0.312 * s)
    mb.add_box(p_cr, (0.011 * s, 0.011 * s, 0.054 * s), color="#4C2B14", weights=bw_r(p_cr))
    mb.add_box((p_cr[0], p_cr[1], p_cr[2] + 0.012 * s), (0.036 * s, 0.011 * s, 0.011 * s), color="#4C2B14", weights=bw_r(p_cr))

    sculpt_arms_and_hands(mb, m, upper_color="#85603C", lower_color="#85603C", cuff_color="#6E4E30", hand_color="#E3B896", sleeve_style="bell")
    sculpt_trousers_and_boots(mb, None, m, leg_color="#6A4A2D", boot_color="#4B321E", boot_style="sandal", skin_color="#E3B896", include_upper_legs=False, ankle_start_z=m.z_ankle + 0.16 * s)

    author_monk_serene_clips(arm, scale=s)
    return finalize_and_export("monk", arm, mb)


# 9. MONK_OF_ZAMORAK (Sinister Monk of Zamorak)
def build_monk_of_zamorak():
    clear_scene()
    m = RigMetrics(scale=1.02, shoulder_w=0.204, hip_x=0.098, hunch_y=-0.024)
    s = m.s
    arm = build_human_armature("monk_of_zamorak_Rig", m)
    mb = HdosMeshBuilder("ZamorakMonk_Body")
    mb_met = HdosMeshBuilder("ZamorakMonk_Metal")
    mb_glow = HdosMeshBuilder("ZamorakMonk_Glow")

    sculpt_head_and_face(mb, mb_glow, m, skin_hex="#C6A496", brow_hex="#1C181C", lip_hex="#683838", glow_eye_hex="#FF1814", stern_brows=True)
    add_raised_hood(mb, m, hood_hex="#8E1722", trim_hex="#1B191E", deep_overhang=True)

    # Crimson-and-black hooded Zamorakian robes with tailored black chaotic V-stole & iron sigil!
    sculpt_torso_core(mb, m, torso_color="#8E1722", trim_color="#1B191E", belt_color="#1B191E", collar_color="#1B191E", include_belt=False, extra_rx=0.010 * s, extra_ry=0.010 * s)
    add_tailored_stole(mb, m, color="#1B191E")
    # Forged dark-iron Zamorak chaotic chest sigil & spiky shoulder clasps
    mb_met.add_ring((0.0, m.hy - 0.138 * s, m.z_chest + 0.088 * s), 0.030 * s, 0.007 * s, color="#5A5C68", major_seg=10, minor_seg=5, weights={"Chest": 1.0}, rot_euler=(math.radians(82), 0, 0))
    for sx in (-1.0, 1.0):
        mb_met.add_horn([
            ((sx * 0.155 * s, m.hy - 0.068 * s, m.z_sh + 0.032 * s), 0.016 * s, 0.014 * s, {"Chest": 0.7, f"Shoulder_{'L' if sx > 0 else 'R'}": 0.3}),
            ((sx * 0.215 * s, m.hy - 0.072 * s, m.z_sh + 0.068 * s), 0.003 * s, 0.003 * s, {"Chest": 0.7, f"Shoulder_{'L' if sx > 0 else 'R'}": 0.3}),
        ], color="#3A3844", tip_color="#8E1722", n_sides=5, smooth=False)
    # Hanging black-and-crimson chaotic waist tabard sash down front of robes!
    tab_rows = []
    for rz, hw_t, y_t, w_t in (
        (m.z_spine - 0.025 * s, 0.072 * s, -0.126 * s, {"Pelvis": 0.45, "Spine": 0.55}),
        (m.z_hip - 0.080 * s,   0.078 * s, -0.156 * s, make_skirt_weights(0.35, 0.65, 0.0, s)),
        (m.z_knee + 0.020 * s,  0.084 * s, -0.184 * s, make_skirt_weights(0.00, 0.65, 0.35, s)),
        (m.z_ankle + 0.160 * s, 0.068 * s, -0.214 * s, make_skirt_weights(0.00, 0.15, 0.85, s)),
    ):
        pts = [(-hw_t, y_t + 0.010 * s, rz), (0.0, y_t, rz), (hw_t, y_t + 0.010 * s, rz)]
        tab_rows.append((pts, 0.016 * s, (0.0, -1.0, 0.0), w_t))
    add_curved_panel_grid(mb, tab_rows, color="#1B191E", smooth=True)

    sculpt_flowing_robe_skirt(mb, m, color="#8E1722", trim_color="#1B191E", length="full", pleat_amp=0.013, n_sides=18)
    sculpt_belt_and_buckle(mb, mb_met, m, belt_hex="#1B191E", buckle_hex="#7A7E8A")

    sculpt_arms_and_hands(mb, m, upper_color="#8E1722", lower_color="#8E1722", cuff_color="#1B191E", hand_color="#C6A496", sleeve_style="bell")
    add_magic_staff(mb, mb_met, mb_glow, m, style="zamorak")
    sculpt_trousers_and_boots(mb, mb_met, m, leg_color="#1B191E", boot_color="#1B191E", boot_style="pointed", include_upper_legs=False, ankle_start_z=m.z_ankle + 0.16 * s, buckle_hex="#686C78")

    author_staff_caster_clips(arm, scale=s, hunch_pitch=6.0)
    return finalize_and_export("monk_of_zamorak", arm, mb, mb_met, mb_glow, metal_pbr="metal", glow_pbr="emissive", glow_strength=0.95)


# 10. DRUID (Taverley Kaqemeex / Sanfew)
def build_druid():
    clear_scene()
    m = RigMetrics(scale=1.01, shoulder_w=0.202, hip_x=0.098)
    s = m.s
    arm = build_human_armature("druid_Rig", m)
    mb = HdosMeshBuilder("Druid_Body")
    mb_met = HdosMeshBuilder("Druid_Gold")

    sculpt_head_and_face(mb, None, m, skin_hex="#E2B998", eye_hex="#327A48", brow_hex="#C4C0B6", lip_hex="#8C5D52")
    add_beard(mb, m, color="#D4D0C6", style="full")
    # Pure ivory-white druidic hood framing wise elder face with emerald botanical border trim!
    add_raised_hood(mb, m, hood_hex="#F0ECE2", trim_hex="#2D8A46", deep_overhang=False)

    # Pure ivory-white draped druidic robes with tailored emerald stole & braided green cord belt
    sculpt_torso_core(mb, m, torso_color="#F0ECE2", trim_color="#2D8A46", belt_color="#2D8A46", collar_color="#2D8A46", include_belt=False, extra_rx=0.010 * s, extra_ry=0.010 * s)
    add_tailored_stole(mb, m, color="#2D8A46")
    mb_met.add_ring((0.0, -0.138 * s, m.z_chest + 0.115 * s), 0.024 * s, 0.006 * s, color="#D4A842", major_seg=10, minor_seg=5, weights={"Chest": 1.0}, rot_euler=(math.radians(82), 0, 0))

    # Full smoothly skinned ivory-white robes with lush emerald botanical border hem!
    def _druid_hem(fc, ri, i, n):
        if ri == 1:
            return "#2D8A46" if (i % 2 == 0) else "#3CA256"
        if ri == 2 and (i % 3 == 0):
            return "#2D8A46"
        return None

    sculpt_flowing_robe_skirt(mb, m, color="#F0ECE2", trim_color="#2D8A46", length="full", pleat_amp=0.012, n_sides=18, color_fn=_druid_hem)
    sculpt_belt_and_buckle(mb, None, m, belt_hex="#2D8A46", buckle_hex=None, rope=True)
    # Wooden & leather herb satchel with fresh emerald herbs peeking out!
    add_hip_pouch(mb, mb_met, m, side=1.0, pouch_hex="#764F2C", clasp_hex="#D4A842", herb_sprigs=True)

    sculpt_arms_and_hands(mb, m, upper_color="#F0ECE2", lower_color="#F0ECE2", cuff_color="#2D8A46", hand_color="#E2B998", sleeve_style="bell")
    add_magic_staff(mb, mb_met, None, m, style="druid")
    sculpt_trousers_and_boots(mb, None, m, leg_color="#DDD6C6", boot_color="#5A3E24", boot_style="sandal", skin_color="#E2B998", include_upper_legs=False, ankle_start_z=m.z_ankle + 0.16 * s)

    author_staff_caster_clips(arm, scale=s)
    return finalize_and_export("druid", arm, mb, mb_met, metal_pbr="gold")


# 11. CHAOS_DRUID (Dark-Hooded Chaos Druid)
def build_chaos_druid():
    clear_scene()
    m = RigMetrics(scale=1.0, shoulder_w=0.198, hip_x=0.096, hunch_y=-0.030)
    s = m.s
    arm = build_human_armature("chaos_druid_Rig", m)
    mb = HdosMeshBuilder("ChaosDruid_Body")
    mb_met = HdosMeshBuilder("ChaosDruid_Metal")
    mb_glow = HdosMeshBuilder("ChaosDruid_Glow")

    # Deeply shadowed hood face with piercing glowing amber eyes!
    sculpt_head_and_face(mb, mb_glow, m, skin_hex="#18141A", shadowed_face=True, glow_eye_hex="#FF7800")
    add_raised_hood(mb, m, hood_hex="#2B2830", trim_hex="#6B1E28", deep_overhang=True)

    # Deep charcoal-and-maroon stained hooded robes
    def _chaos_stain(fc, ri, i, n):
        if ri == 1:
            return "#6B1E28"
        if ri in (2, 3) and (i % 3 == 0):
            return "#5E1A24"
        return None

    sculpt_torso_core(mb, m, torso_color="#2B2830", trim_color="#6B1E28", belt_color="#4A2C20", collar_color="#6B1E28", include_belt=False, extra_rx=0.010 * s, extra_ry=0.010 * s)
    add_tailored_stole(mb, m, color="#6B1E28")
    # Weathered ragged mantle shoulder cowl over shoulders
    mb.add_loft([
        {"c": (0, m.hy + 0.006 * s, m.z_chest + 0.048 * s), "rx": m.chest_w + 0.036 * s, "ry": 0.148 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 1.0}, "flute_amp": 0.05, "flute_freq": 7},
        {"c": (0, m.hy + 0.006 * s, m.z_sh + 0.012 * s),    "rx": m.chest_w + 0.016 * s, "ry": 0.136 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.85, "Neck": 0.15}},
    ], color="#26232B", ring_colors=["#5E1A24"], cap_bottom=True, cap_top=True, smooth=True)

    sculpt_flowing_robe_skirt(mb, m, color="#2B2830", trim_color="#6B1E28", length="full", pleat_amp=0.014, n_sides=18, color_fn=_chaos_stain)
    sculpt_belt_and_buckle(mb, mb_met, m, belt_hex="#3E251C", buckle_hex="#7A7E8A")
    # Dark herb & reagent pouch at left hip + 3 glowing alchemical reagent vials strapped on right hip!
    add_hip_pouch(mb, mb_met, m, side=1.0, pouch_hex="#462A22", clasp_hex="#8A8E98", herb_sprigs=True)
    pw_v = {"Pelvis": 0.85, "Spine": 0.15}
    for k, dy_v in enumerate((-0.042, 0.0, 0.042)):
        vx, vy, vz = -(m.hip_w + 0.030 * s), dy_v * s, m.z_hip + 0.042 * s
        mb_glow.add_cone((vx, vy, vz - 0.035 * s), 0.013 * s, 0.013 * s, 0.048 * s, color="#FF8810" if k != 1 else "#D82230", n_sides=8, weights=pw_v)
        mb.add_cone((vx, vy, vz + 0.012 * s), 0.011 * s, 0.012 * s, 0.016 * s, color="#7A5434", n_sides=8, weights=pw_v)

    sculpt_arms_and_hands(mb, m, upper_color="#2B2830", lower_color="#2B2830", cuff_color="#6B1E28", hand_color="#C2A496", sleeve_style="bell")

    # Gleaming curved arcane dagger held in Weapon_R!
    gp = m.hand_grip_pos("R")
    ww = {"Weapon_R": 1.0}
    mb.add_limb([((gp.x, gp.y + 0.03 * s, gp.z), 0.014 * s, 0.014 * s, ww), ((gp.x, gp.y - 0.05 * s, gp.z + 0.01 * s), 0.015 * s, 0.015 * s, ww)], color="#462A1C", n_sides=7)
    mb_met.add_lobe((gp.x, gp.y + 0.042 * s, gp.z), (0.018 * s, 0.018 * s, 0.018 * s), "#B8963A", ww, subdiv=1)
    mb_met.add_box((gp.x, gp.y - 0.055 * s, gp.z + 0.012 * s), (0.072 * s, 0.016 * s, 0.022 * s), color="#B8963A", weights=ww)
    mb_met.add_blade([
        (gp.x, gp.y - 0.065 * s, gp.z + 0.012 * s, 0.036 * s, 0.010 * s),
        (gp.x, gp.y - 0.165 * s, gp.z + 0.035 * s, 0.032 * s, 0.009 * s),
        (gp.x, gp.y - 0.275 * s, gp.z + 0.072 * s, 0.022 * s, 0.007 * s),
        (gp.x, gp.y - 0.355 * s, gp.z + 0.118 * s, 0.006 * s, 0.004 * s),
    ], color_edge="#CDD6E2", color_spine="#7E8896", weights=ww)

    sculpt_trousers_and_boots(mb, mb_met, m, leg_color="#221D24", boot_color="#221D22", boot_style="pointed", include_upper_legs=False, ankle_start_z=m.z_ankle + 0.16 * s, buckle_hex="#7A7E8A")

    author_humanoid_4_clips(arm, scale=s, attack_style="slash", hunch_pitch=8.0)
    return finalize_and_export("chaos_druid", arm, mb, mb_met, mb_glow, metal_pbr="metal", glow_pbr="emissive", glow_strength=0.95)


# 12. DARK_WIZARD (Iconic Varrock Stone Circle Dark Wizard)
def build_dark_wizard():
    clear_scene()
    m = RigMetrics(scale=1.02, shoulder_w=0.205, hip_x=0.098)
    s = m.s
    arm = build_human_armature("dark_wizard_Rig", m, cape_chain=True)
    mb = HdosMeshBuilder("DarkWizard_Body")
    mb_met = HdosMeshBuilder("DarkWizard_Metal")
    mb_glow = HdosMeshBuilder("DarkWizard_Glow")

    # Deep shadowed face + vivid glowing crimson eyes + brooding lowered wizard hat + high flared arcane collar!
    sculpt_head_and_face(mb, mb_glow, m, skin_hex="#18151E", shadowed_face=True, glow_eye_hex="#E80812")
    add_beard(mb, m, color="#1A1820", style="goatee")
    add_wizard_hat(mb, mb_met, m, hat_hex="#1D1C24", band_hex="#A01B28", buckle_hex="#A8B2BE", wide_brim=1.08, crook_x=0.055, brim_z_off=-0.020)

    # High flared arcane collar sweeping tall behind head while dipping cleanly open in front!
    mb.add_loft([
        {"c": (0, 0.008 * s, m.z_chest + 0.105 * s), "rx": m.chest_w + 0.024 * s, "ry": 0.144 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 1.0}},
        {"c": (0, 0.014 * s, m.z_neck + 0.008 * s),  "rx": 0.130 * s,             "ry": 0.118 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.65, "Neck": 0.35}},
        {"c": (0, 0.028 * s, m.z_head0 + 0.068 * s), "rx": 0.142 * s,             "ry": 0.128 * s, "n": 14, "rot": math.pi / 14, "w": {"Neck": 0.45, "Head": 0.55}, "front_y": 0.55, "tilt_y": 0.32},
    ], color="#1D1C24", ring_colors=["#1D1C24", "#A01B28"], cap_bottom=True, cap_top=False, smooth=True)

    # Crimson-trimmed jet-black arcane robes + tailored stole + flowing dark cape chain!
    sculpt_torso_core(mb, m, torso_color="#1D1C24", trim_color="#A01B28", belt_color="#A01B28", collar_color="#A01B28", include_belt=False, extra_rx=0.010 * s, extra_ry=0.010 * s)
    add_tailored_stole(mb, m, color="#A01B28")

    sculpt_flowing_robe_skirt(mb, m, color="#1D1C24", trim_color="#A01B28", length="full", pleat_amp=0.013, n_sides=18)
    sculpt_belt_and_buckle(mb, mb_met, m, belt_hex="#A01B28", buckle_hex="#A8B2BE")
    # Dark grimoire spellbook hanging at left hip!
    pw_b = {"Pelvis": 0.85, "Spine": 0.15}
    mb.add_box((m.hip_w + 0.044 * s, -0.012 * s, m.z_hip - 0.010 * s), (0.048 * s, 0.132 * s, 0.168 * s), color="#2A161E", bevel=0.006 * s, weights=pw_b)
    mb.add_box((m.hip_w + 0.044 * s, -0.022 * s, m.z_hip - 0.010 * s), (0.032 * s, 0.136 * s, 0.152 * s), color="#D8CCB2", weights=pw_b)
    mb_met.add_box((m.hip_w + 0.068 * s, -0.012 * s, m.z_hip - 0.010 * s), (0.010 * s, 0.040 * s, 0.040 * s), color="#A8B2BE", weights=pw_b)

    mb.add_cape(
        origin=(0.0, 0.135 * s, m.z_sh + 0.02 * s), length=1.02 * s, width_top=0.20 * s, width_bot=0.29 * s,
        color="#18171F", inner_color="#781420", trim_color="#A01B28",
        weights_top={"Cape_Back": 1.0}, weights_mid={"Cape_Mid": 1.0}, weights_hem={"Cape_Hem": 1.0},
        flare_back=0.14 * s,
    )

    sculpt_arms_and_hands(mb, m, upper_color="#1D1C24", lower_color="#1D1C24", cuff_color="#A01B28", hand_color="#CDB6A8", sleeve_style="bell")
    add_magic_staff(mb, mb_met, mb_glow, m, style="dark_wizard")
    sculpt_trousers_and_boots(mb, mb_met, m, leg_color="#16151C", boot_color="#16151C", boot_style="pointed", include_upper_legs=False, ankle_start_z=m.z_ankle + 0.16 * s, buckle_hex="#9AA4B0")

    author_staff_caster_clips(arm, scale=s, has_cape_chain=True)
    return finalize_and_export("dark_wizard", arm, mb, mb_met, mb_glow, metal_pbr="metal", glow_pbr="emissive", glow_strength=0.95)


# 13. WIZARD_BLUE (Iconic Wizards' Tower Blue Wizard)
def build_wizard_blue():
    clear_scene()
    m = RigMetrics(scale=1.0, shoulder_w=0.202, hip_x=0.098)
    s = m.s
    arm = build_human_armature("wizard_blue_Rig", m, cape_chain=True)
    mb = HdosMeshBuilder("BlueWizard_Body")
    mb_met = HdosMeshBuilder("BlueWizard_Metal")
    mb_glow = HdosMeshBuilder("BlueWizard_Glow")

    sculpt_head_and_face(mb, None, m, skin_hex="#E3BA96", eye_hex="#2672C8", brow_hex="#766B62", lip_hex="#8E5B50")
    add_beard(mb, m, color="#786D64", style="trimmed")
    add_wizard_hat(mb, mb_met, m, hat_hex="#224EA8", band_hex="#C8D4E4", buckle_hex="#D6E0EE", wide_brim=1.02, crook_x=-0.048)

    # Bright cobalt-blue wizard robes with tailored silver-white stole & flowing blue cape
    sculpt_torso_core(mb, m, torso_color="#2658BC", trim_color="#C8D4E4", belt_color="#3E2A1C", collar_color="#C8D4E4", include_belt=False, extra_rx=0.010 * s, extra_ry=0.010 * s)
    add_tailored_stole(mb, m, color="#C8D4E4")

    sculpt_flowing_robe_skirt(mb, m, color="#2658BC", trim_color="#C8D4E4", length="full", pleat_amp=0.013, n_sides=18)
    sculpt_belt_and_buckle(mb, mb_met, m, belt_hex="#4A3222", buckle_hex="#D6E0EE")
    mb.add_cape(
        origin=(0.0, 0.134 * s, m.z_sh + 0.02 * s), length=0.96 * s, width_top=0.19 * s, width_bot=0.27 * s,
        color="#1D4494", inner_color="#14306E", trim_color="#C8D4E4",
        weights_top={"Cape_Back": 1.0}, weights_mid={"Cape_Mid": 1.0}, weights_hem={"Cape_Hem": 1.0},
        flare_back=0.13 * s,
    )

    sculpt_arms_and_hands(mb, m, upper_color="#2658BC", lower_color="#2658BC", cuff_color="#C8D4E4", hand_color="#E3BA96", sleeve_style="bell")
    add_magic_staff(mb, mb_met, mb_glow, m, style="wizard_blue")
    sculpt_trousers_and_boots(mb, mb_met, m, leg_color="#1C3468", boot_color="#2B2838", boot_style="pointed", include_upper_legs=False, ankle_start_z=m.z_ankle + 0.16 * s, buckle_hex="#D6E0EE")

    author_staff_caster_clips(arm, scale=s, has_cape_chain=True)
    return finalize_and_export("wizard_blue", arm, mb, mb_met, mb_glow, metal_pbr="metal", glow_pbr="emissive", glow_strength=0.95)


# 14. ARCHMAGE (Archmage Sedridor / Wizard Mizgog / Makeover Mage)
def build_archmage():
    clear_scene()
    m = RigMetrics(scale=1.04, shoulder_w=0.214, hip_x=0.100)
    s = m.s
    arm = build_human_armature("archmage_Rig", m, cape_chain=True)
    mb = HdosMeshBuilder("Archmage_Body")
    mb_gold = HdosMeshBuilder("Archmage_Gold")
    mb_glow = HdosMeshBuilder("Archmage_Glow")

    sculpt_head_and_face(mb, None, m, skin_hex="#E5BEA0", eye_hex="#3A96E0", brow_hex="#E4E8F0", lip_hex="#926458")
    # Silver locks peeking around temples + long flowing silver archmage beard!
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.092 * s, 0.015 * s, m.z_head0 + 0.160 * s), 0.022 * s, 0.032 * s, {"Head": 1.0}),
            ((sx * 0.098 * s, 0.024 * s, m.z_head0 + 0.055 * s), 0.020 * s, 0.028 * s, {"Head": 0.70, "Neck": 0.30}),
            ((sx * 0.092 * s, 0.032 * s, m.z_head0 - 0.045 * s), 0.012 * s, 0.016 * s, {"Head": 0.30, "Chest": 0.70}),
        ], color="#E4E8F0", n_sides=7, smooth=True)
    add_beard(mb, m, color="#E8ECF2", style="archmage_long")

    # Regal ornate navy-and-gold wizard hat with gleaming golden stars!
    add_wizard_hat(mb, mb_gold, m, hat_hex="#192854", band_hex="#D4A62E", buckle_hex="#F5D248", stars_gold=True, wide_brim=1.10, crook_x=0.055)

    # Grand midnight-navy & gold robes with gilded shoulder mantle!
    sculpt_torso_core(mb, m, torso_color="#1C2E62", trim_color="#D4A62E", belt_color="#481C4A", collar_color="#D4A62E", include_belt=False, extra_rx=0.012 * s, extra_ry=0.012 * s)
    # Gilded regal shoulder mantle draping cleanly over Chest & Shoulders!
    mb.add_loft([
        {"c": (0, 0.006 * s, m.z_chest + 0.055 * s), "rx": m.chest_w + 0.048 * s, "ry": 0.160 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 1.0}},
        {"c": (0, 0.005 * s, m.z_sh + 0.018 * s),    "rx": m.chest_w + 0.022 * s, "ry": 0.146 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.88, "Neck": 0.12}},
        {"c": (0, 0.006 * s, m.z_neck + 0.008 * s),  "rx": 0.118 * s,             "ry": 0.106 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.55, "Neck": 0.45}},
    ], color="#281E4C", ring_colors=["#D8AA30", "#281E4C"], cap_bottom=True, cap_top=True, smooth=True)
    # Ornate gold mantle clasps + arcane chest medallion
    for sx in (-1.0, 1.0):
        mb_gold.add_lobe((sx * 0.088 * s, -0.126 * s, m.z_chest + 0.150 * s), (0.022 * s, 0.014 * s, 0.022 * s), "#F2CC42", {"Chest": 1.0}, subdiv=1)
    mb_gold.add_limb([((-0.088 * s, -0.132 * s, m.z_chest + 0.150 * s), 0.008 * s, 0.008 * s, {"Chest": 1.0}), ((0.0, -0.148 * s, m.z_chest + 0.112 * s), 0.008 * s, 0.008 * s, {"Chest": 1.0}), ((0.088 * s, -0.132 * s, m.z_chest + 0.150 * s), 0.008 * s, 0.008 * s, {"Chest": 1.0})], color="#F2CC42", n_sides=5)
    # Regal midnight-navy & gold-bordered cape chain
    mb.add_cape(
        origin=(0.0, 0.145 * s, m.z_sh + 0.02 * s), length=1.08 * s, width_top=0.22 * s, width_bot=0.33 * s,
        color="#17244E", inner_color="#4E1C52", trim_color="#E0B438",
        weights_top={"Cape_Back": 1.0}, weights_mid={"Cape_Mid": 1.0}, weights_hem={"Cape_Hem": 1.0},
        flare_back=0.15 * s,
    )

    def _archmage_trim(fc, ri, i, n):
        if ri == 1:
            return "#E0B438"
        if ri == 2 and (i % 2 == 0):
            return "#C8982A"
        return None

    sculpt_flowing_robe_skirt(mb, m, color="#1C2E62", trim_color="#E0B438", length="full", pleat_amp=0.014, n_sides=16, color_fn=_archmage_trim)
    sculpt_belt_and_buckle(mb, mb_gold, m, belt_hex="#4A1D52", buckle_hex="#F2CC42")

    sculpt_arms_and_hands(mb, m, upper_color="#1C2E62", lower_color="#1C2E62", cuff_color="#E0B438", hand_color="#E5BEA0", sleeve_style="bell")
    add_magic_staff(mb, mb_gold, mb_glow, m, style="archmage")
    sculpt_trousers_and_boots(mb, mb_gold, m, leg_color="#141F42", boot_color="#1C1A2A", boot_style="pointed", include_upper_legs=False, ankle_start_z=m.z_ankle + 0.16 * s, buckle_hex="#F2CC42")

    author_staff_caster_clips(arm, scale=s, has_cape_chain=True)
    return finalize_and_export("archmage", arm, mb, mb_gold, mb_glow, metal_pbr="gold", glow_pbr="emissive", glow_strength=0.95)


# 15. WITCH (Aggie / Betty / Hetty)
def build_witch():
    clear_scene()
    m = RigMetrics(scale=0.97, shoulder_w=0.178, hip_x=0.092, hunch_y=-0.022, female=True)
    s = m.s
    arm = build_human_armature("witch_Rig", m)
    mb = HdosMeshBuilder("Witch_Body")
    mb_gold = HdosMeshBuilder("Witch_Gold")
    mb_glow = HdosMeshBuilder("Witch_Glow")

    # Classic witch sculpted expressive face (slightly sharper nose, emerald eyes, mischievous brows)
    sculpt_head_and_face(mb, None, m, skin_hex="#D6C4A8", eye_hex="#2EA654", brow_hex="#26202C", lip_hex="#683854", nose_scale=1.22, stern_brows=True)
    # Wild wavy silver-streaked dark witch hair spilling from under wide black hat!
    add_hair_braided_wavy(mb, m, color="#2D2834", braided=False)
    add_wizard_hat(mb, mb_gold, m, hat_hex="#1E1B24", band_hex="#7B2CA8", buckle_hex="#E0B440", wide_brim=1.14, crook_x=-0.062)

    # Dark violet-black witch dress bodice + draped dark plum knitted shawl!
    sculpt_torso_core(mb, m, torso_color="#261E30", trim_color="#6E2894", belt_color="#3E2A22", collar_color="#4E2460", include_belt=False, feminine_bust=True)
    # Draped scalloped plum-violet witch shoulder shawl
    mb.add_loft([
        {"c": (0, m.hy + 0.008 * s, m.z_chest + 0.040 * s), "rx": m.chest_w + 0.044 * s, "ry": 0.148 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 1.0}, "flute_amp": 0.04, "flute_freq": 7},
        {"c": (0, m.hy + 0.006 * s, m.z_sh + 0.010 * s),    "rx": m.chest_w + 0.018 * s, "ry": 0.132 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.85, "Neck": 0.15}},
        {"c": (0, m.hy + 0.006 * s, m.z_neck + 0.005 * s),  "rx": 0.104 * s,             "ry": 0.094 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.50, "Neck": 0.50}},
    ], color="#4E2460", ring_colors=["#7B2CA8", "#4E2460"], cap_bottom=True, cap_top=True, smooth=True)

    # Layered dark violet-black witch dress skirt (full smoothly skinned skirt + tiered violet peplum overskirt!)
    sculpt_flowing_robe_skirt(mb, m, color="#261E30", trim_color="#6E2894", length="full", pleat_amp=0.015, n_sides=16)
    # Scalloped upper overskirt layer flaring around hips
    add_skinned_loft(mb, [
        {"c": (0, 0.0, m.z_hip - 0.180 * s), "rx": 0.242 * s, "ry": 0.180 * s, "n": 14, "rot": math.pi / 14, "w": make_skirt_weights(0.15, 0.85, 0.0, s), "flute_amp": 0.05, "flute_freq": 7},
        {"c": (0, 0.0, m.z_hip - 0.040 * s), "rx": 0.212 * s, "ry": 0.148 * s, "n": 14, "rot": math.pi / 14, "w": make_skirt_weights(0.55, 0.45, 0.0, s)},
        {"c": (0, 0.0, m.z_spine - 0.025 * s), "rx": m.waist_w + 0.016 * s, "ry": 0.106 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.40, "Spine": 0.60}},
    ], color="#3A2048", ring_colors=["#7B2CA8", "#3A2048"], cap_bottom=False, cap_top=True, smooth=True)

    sculpt_belt_and_buckle(mb, mb_gold, m, belt_hex="#3A281E", buckle_hex="#E0B440")
    # Glowing emerald potion bottle hanging at left hip!
    pw = {"Pelvis": 0.85, "Spine": 0.15}
    px, py, pz = m.hip_w + 0.044 * s, -0.025 * s, m.z_hip + 0.015 * s
    mb_glow.add_lobe((px, py, pz - 0.022 * s), (0.030 * s, 0.030 * s, 0.038 * s), "#44EE77", pw, subdiv=1, smooth=True, ao_strength=0.05)
    mb.add_cone((px, py, pz + 0.010 * s), 0.014 * s, 0.012 * s, 0.032 * s, color="#B2DCC2", n_sides=8, weights=pw)
    mb.add_cone((px, py, pz + 0.040 * s), 0.012 * s, 0.014 * s, 0.018 * s, color="#8E6036", n_sides=8, weights=pw)
    mb_gold.add_ring((px, py, pz + 0.022 * s), 0.016 * s, 0.004 * s, color="#E0B440", major_seg=8, minor_seg=4, weights=pw)

    sculpt_arms_and_hands(mb, m, upper_color="#261E30", lower_color="#261E30", cuff_color="#7B2CA8", hand_color="#D6C4A8", sleeve_style="bell")
    add_magic_staff(mb, mb_gold, mb_glow, m, style="witch")
    sculpt_trousers_and_boots(mb, mb_gold, m, leg_color="#221A2A", boot_color="#18151C", boot_style="pointed", include_upper_legs=False, ankle_start_z=m.z_ankle + 0.16 * s, buckle_hex="#E0B440")

    author_staff_caster_clips(arm, scale=s, hunch_pitch=5.0)
    return finalize_and_export("witch", arm, mb, mb_gold, mb_glow, metal_pbr="gold", glow_pbr="emissive", glow_strength=1.25)


# 16. FARMER (Fred the Farmer / Wyson / Martin Master Gardener)
def build_farmer():
    clear_scene()
    m = RigMetrics(scale=1.02, shoulder_w=0.214, hip_x=0.102, build="broad")
    s = m.s
    arm = build_human_armature("farmer_Rig", m)
    mb = HdosMeshBuilder("Farmer_Body")
    mb_met = HdosMeshBuilder("Farmer_Metal")

    sculpt_head_and_face(mb, None, m, skin_hex="#DC9E78", eye_hex="#445A38", brow_hex="#7A542E", lip_hex="#8E5646", rosy_cheeks=True)
    add_beard(mb, m, color="#7A542E", style="trimmed")

    # Wide-brimmed woven straw sunhat with golden-ochre crown bands & rustic ribbon!
    hw = {"Head": 1.0}
    z0 = m.z_head0
    mb.add_loft([
        {"c": (0, 0.004 * s, z0 + 0.168 * s), "rx": 0.258 * s, "ry": 0.268 * s, "n": 16, "rot": math.pi / 16, "w": hw, "flute_amp": 0.025, "flute_freq": 4},
        {"c": (0, 0.004 * s, z0 + 0.184 * s), "rx": 0.248 * s, "ry": 0.258 * s, "n": 16, "rot": math.pi / 16, "w": hw, "flute_amp": 0.020, "flute_freq": 4},
        {"c": (0, 0.004 * s, z0 + 0.194 * s), "rx": 0.108 * s, "ry": 0.118 * s, "n": 16, "rot": math.pi / 16, "w": hw},
    ], color="#DFC26E", ring_colors=["#C4A24E", "#DFC26E"], cap_bottom=True, cap_top=False, smooth=True)
    mb.add_loft([
        {"c": (0, 0.004 * s, z0 + 0.190 * s), "rx": 0.108 * s, "ry": 0.118 * s, "n": 14, "w": hw},
        {"c": (0, 0.004 * s, z0 + 0.228 * s), "rx": 0.106 * s, "ry": 0.116 * s, "n": 14, "w": hw},
        {"c": (0, 0.004 * s, z0 + 0.295 * s), "rx": 0.094 * s, "ry": 0.104 * s, "n": 14, "w": hw},
        {"c": (0, 0.004 * s, z0 + 0.312 * s), "rx": 0.068 * s, "ry": 0.076 * s, "n": 14, "w": hw},
    ], color="#DFC26E", ring_colors=["#7C3A26", "#D6B55E", "#DFC26E"], cap_bottom=False, cap_top=True, smooth=True)

    # Rugged olive-cream work tunic + patched brown bib overalls!
    sculpt_torso_core(mb, m, torso_color="#8F9E60", trim_color="#6E4C2E", belt_color="#5A3C22", collar_color="#D6CAA6", include_belt=False)
    # Brown overall chest bib, front patch pocket, shoulder straps & brass buttons!
    mb.add_box((0.0, -0.128 * s, m.z_chest + 0.005 * s), (0.205 * s, 0.028 * s, 0.235 * s), color="#6E4C2E", bevel=0.008 * s, weights={"Chest": 0.65, "Spine": 0.35})
    mb.add_box((0.016 * s, -0.144 * s, m.z_chest + 0.022 * s), (0.098 * s, 0.016 * s, 0.088 * s), color="#967652", weights={"Chest": 0.80, "Spine": 0.20})  # Stitched chest patch pocket!
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.082 * s, -0.130 * s, m.z_chest + 0.108 * s), 0.020 * s, 0.011 * s, {"Chest": 1.0}),
            ((sx * 0.108 * s, -0.075 * s, m.z_neck - 0.012 * s),  0.020 * s, 0.011 * s, {"Chest": 0.90, "Neck": 0.10}),
            ((sx * 0.092 * s,  0.108 * s, m.z_chest + 0.105 * s), 0.020 * s, 0.011 * s, {"Chest": 1.0}),
            ((sx * 0.078 * s,  0.118 * s, m.z_spine + 0.015 * s), 0.020 * s, 0.011 * s, {"Spine": 0.80, "Pelvis": 0.20}),
        ], color="#6E4C2E", n_sides=6, smooth=False)
        mb_met.add_lobe((sx * 0.082 * s, -0.144 * s, m.z_chest + 0.102 * s), (0.012 * s, 0.009 * s, 0.012 * s), "#D8A838", {"Chest": 1.0}, subdiv=1)

    sculpt_belt_and_buckle(mb, mb_met, m, belt_hex="#5A3C22", buckle_hex="#C8A038")

    # Rolled work sleeves + rugged leather gardening gloves!
    sculpt_arms_and_hands(mb, m, upper_color="#8F9E60", lower_color="#DC9E78", cuff_color="#D6CAA6", hand_color="#4E341F", sleeve_style="rolled")
    # Leather gardening glove cuffs around wrists
    for side, sx in (("L", 1.0), ("R", -1.0)):
        gx = sx * (m.sw + 0.035 * s)
        mb.add_loft([
            {"c": (gx, -0.020 * s, m.z_wri),            "rx": 0.044 * s, "ry": 0.044 * s, "n": 10, "w": {f"Forearm_{side}": 0.70, f"Hand_{side}": 0.30}},
            {"c": (gx, -0.010 * s, m.z_wri + 0.068 * s), "rx": 0.052 * s, "ry": 0.052 * s, "n": 10, "w": {f"Forearm_{side}": 1.0}},
        ], color="#4E341F", cap_bottom=False, cap_top=True, smooth=True)

    # Patched brown overall trousers (distinct stitched cloth patch on right knee!)
    def _overall_patches(fc, ri, i, n):
        if fc.x < -0.02 and 0.42 * s <= fc.z <= 0.62 * s and fc.y < 0.0:
            return "#546848"  # Olive cloth knee patch!
        if fc.x > 0.02 and 0.62 * s <= fc.z <= 0.76 * s and fc.y < 0.0:
            return "#967652"  # Tan thigh patch!
        return None

    sculpt_trousers_and_boots(mb, mb_met, m, leg_color="#6E4C2E", boot_color="#3E2A1A", boot_style="cuffed", leg_color_fn=_overall_patches)

    # Sculpted wooden pitchfork with forged 3-tine iron fork head in Weapon_R!
    gp = m.hand_grip_pos("R")
    ww = {"Weapon_R": 1.0}
    x, y = gp.x, gp.y - 0.018 * s
    z_bot = max(0.08 * s, gp.z - 0.72 * s)
    z_fork = gp.z + 0.72 * s
    mb.add_limb([
        ((x, y, z_bot),  0.016 * s, 0.016 * s, ww),
        ((x, y, gp.z),   0.018 * s, 0.018 * s, ww),
        ((x, y, z_fork), 0.018 * s, 0.018 * s, ww),
    ], color="#7D5732", n_sides=8, smooth=True)
    # Iron ferrule socket, crossbar & 3 sharp curved iron pitchfork tines!
    mb_met.add_cone((x, y, z_fork - 0.04 * s), 0.022 * s, 0.024 * s, 0.075 * s, color="#6A727E", n_sides=8, weights=ww)
    mb_met.add_box((x, y, z_fork + 0.045 * s), (0.215 * s, 0.022 * s, 0.022 * s), color="#78808C", weights=ww)
    for tx in (-0.095 * s, 0.0, 0.095 * s):
        mb_met.add_horn([
            ((x + tx, y,           z_fork + 0.048 * s), 0.010 * s, 0.010 * s, ww),
            ((x + tx, y - 0.018 * s, z_fork + 0.195 * s), 0.008 * s, 0.008 * s, ww),
            ((x + tx, y - 0.010 * s, z_fork + 0.345 * s), 0.002 * s, 0.002 * s, ww),
        ], color="#8E98A6", tip_color="#CFD8E4", n_sides=5, smooth=False)

    author_staff_caster_clips(arm, scale=s)
    # Swap attack to a punchy pitchfork thrust!
    act_a = bpy.data.actions.get("attack")
    if act_a:
        bpy.data.actions.remove(act_a)
    author_action(arm, "attack", 28, [
        (0,  {"Spine": up_rot(0, 0, 0), "UpperArm_R": limb_R(22, 8, 0), "Forearm_R": limb_R(32, -6, 0)}, {"Pelvis": (0, 0, 0)}),
        (9,  {"Spine": up_rot(-6, 0, -24), "UpperArm_R": limb_R(-18, 16, 0), "Forearm_R": limb_R(56, -8, 0), "UpperArm_L": limb_L(38, 14, 0), "Forearm_L": limb_L(52, -18, 0)}, {"Pelvis": (0, 0.06 * s, -0.02 * s)}),
        (15, {"Spine": up_rot(18, 0, 22), "UpperArm_R": limb_R(84, 4, 0), "Forearm_R": limb_R(12, -4, 0), "Hand_R": limb_R(-38, 0, 0), "UpperArm_L": limb_L(22, 18, 0), "Thigh_L": limb_L(24, 6, 0), "Shin_L": limb_L(-26, 0, 0)}, {"Pelvis": (0, -0.14 * s, -0.05 * s)}),
        (28, {"Spine": up_rot(0, 0, 0), "UpperArm_R": limb_R(22, 8, 0), "Forearm_R": limb_R(32, -6, 0)}, {"Pelvis": (0, 0, 0)}),
    ])
    return finalize_and_export("farmer", arm, mb, mb_met, metal_pbr="metal")


# 17. SAILOR (Seaman Lorris / Captain Ned / Veos / Barfy Bill)
def build_sailor():
    clear_scene()
    m = RigMetrics(scale=1.02, shoulder_w=0.218, hip_x=0.100, build="broad")
    s = m.s
    arm = build_human_armature("sailor_Rig", m)
    mb = HdosMeshBuilder("Sailor_Body")
    mb_gold = HdosMeshBuilder("Sailor_Gold")

    sculpt_head_and_face(mb, None, m, skin_hex="#D89D76", eye_hex="#2E5674", brow_hex="#5A3C22", lip_hex="#8A5648")
    add_hair_short(mb, m, color="#5A3C22")
    add_beard(mb, m, color="#5A3C22", style="full")

    # Peaked navy mariner cap with glossy dark visor, golden cap band & anchor emblem!
    hw = {"Head": 1.0}
    z0 = m.z_head0
    mb.add_loft([
        {"c": (0, 0.002 * s, z0 + 0.165 * s), "rx": 0.104 * s, "ry": 0.114 * s, "n": 14, "rot": math.pi / 14, "w": hw},
        {"c": (0, 0.002 * s, z0 + 0.205 * s), "rx": 0.108 * s, "ry": 0.118 * s, "n": 14, "rot": math.pi / 14, "w": hw},
        {"c": (0, 0.006 * s, z0 + 0.256 * s), "rx": 0.132 * s, "ry": 0.142 * s, "n": 14, "rot": math.pi / 14, "w": hw},
        {"c": (0, 0.006 * s, z0 + 0.272 * s), "rx": 0.118 * s, "ry": 0.128 * s, "n": 14, "rot": math.pi / 14, "w": hw},
    ], color="#1D2E4E", ring_colors=["#142038", "#1D2E4E", "#263B64"], cap_bottom=True, cap_top=True, smooth=True)
    # Peaked black visor brim jutting cleanly over brows
    mb.add_wedge((0.0, -0.136 * s, z0 + 0.172 * s), (0.168 * s, 0.098 * s, 0.016 * s), taper_top=(0.82, 0.72), color="#181A20", weights=hw, rot_euler=(math.radians(16), 0, 0), smooth=True)
    # Gleaming gold mariner band & front anchor badge
    mb_gold.add_ring((0.0, 0.002 * s, z0 + 0.194 * s), 0.109 * s, 0.007 * s, color="#ECC238", major_seg=14, minor_seg=5, weights=hw)
    mb_gold.add_lobe((0.0, -0.122 * s, z0 + 0.228 * s), (0.022 * s, 0.012 * s, 0.026 * s), "#F5D248", hw, subdiv=1, smooth=False)

    # Crisp multi-band navy-and-white horizontal striped sailor jersey!
    jersey_rings = [
        {"c": (0,  0.000,     m.z_hip - 0.020 * s),    "rx": m.hip_w + 0.022 * s, "ry": 0.118 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 1.0}},
        {"c": (0,  0.000,     m.z_hip + 0.055 * s),    "rx": m.hip_w + 0.012 * s, "ry": 0.112 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.72, "Spine": 0.28}},
        {"c": (0,  0.000,     m.z_spine - 0.028 * s),  "rx": m.waist_w + 0.008 * s, "ry": 0.100 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.25, "Spine": 0.75}},
        {"c": (0,  0.000,     m.z_spine + 0.036 * s),  "rx": m.waist_w + 0.018 * s, "ry": 0.106 * s, "n": 14, "rot": math.pi / 14, "w": {"Spine": 0.80, "Chest": 0.20}},
        {"c": (0, -0.003 * s, m.z_spine + 0.102 * s),  "rx": m.chest_w * 0.82,    "ry": 0.114 * s, "n": 14, "rot": math.pi / 14, "w": {"Spine": 0.50, "Chest": 0.50}},
        {"c": (0, -0.005 * s, m.z_chest - 0.015 * s),  "rx": m.chest_w * 0.88,    "ry": 0.118 * s, "n": 14, "rot": math.pi / 14, "w": {"Spine": 0.22, "Chest": 0.78}},
        {"c": (0, -0.006 * s, m.z_chest + 0.055 * s),  "rx": m.chest_w * 0.96,    "ry": 0.122 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 1.0}, "keel_front": 0.012 * s},
        {"c": (0, -0.007 * s, m.z_chest + 0.128 * s),  "rx": m.chest_w,           "ry": 0.124 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 1.0}, "keel_front": 0.010 * s},
        {"c": (0, -0.002 * s, m.z_chest + 0.185 * s),  "rx": m.chest_w * 0.84,    "ry": 0.106 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.92, "Neck": 0.08}},
        {"c": (0,  0.002 * s, m.z_neck - 0.004 * s),   "rx": m.chest_w * 0.66,    "ry": 0.090 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.84, "Neck": 0.16}},
    ]
    stripe_cols = ["#1E3A6E" if (k % 2 == 0) else "#F4F2EC" for k in range(len(jersey_rings) - 1)]
    mb.add_loft(jersey_rings, color="#F4F2EC", ring_colors=stripe_cols, cap_bottom=True, cap_top=True, smooth=True)
    # Navy neck collar rim + square sailor collar flap across back + crimson neckerchief tie in front!
    mb.add_loft([
        {"c": (0, 0.002 * s, m.z_neck - 0.020 * s), "rx": 0.094 * s, "ry": 0.080 * s, "n": 12, "w": {"Chest": 0.80, "Neck": 0.20}},
        {"c": (0, 0.004 * s, m.z_neck + 0.016 * s), "rx": 0.078 * s, "ry": 0.070 * s, "n": 12, "w": {"Chest": 0.42, "Neck": 0.58}},
    ], color="#1D2E4E", cap_bottom=False, cap_top=True, smooth=True)
    mb.add_box((0.0, 0.126 * s, m.z_chest + 0.120 * s), (0.245 * s, 0.022 * s, 0.148 * s), color="#1D2E4E", bevel=0.005 * s, weights={"Chest": 1.0})
    mb.add_box((0.0, 0.138 * s, m.z_chest + 0.058 * s), (0.228 * s, 0.010 * s, 0.016 * s), color="#F4F2EC", weights={"Chest": 1.0})
    mb.add_lobe((0.0, -0.118 * s, m.z_neck - 0.032 * s), (0.026 * s, 0.020 * s, 0.024 * s), "#B8262E", {"Chest": 0.85, "Neck": 0.15}, subdiv=1)
    for sx in (-1.0, 1.0):
        mb.add_wedge((sx * 0.020 * s, -0.132 * s, m.z_chest + 0.105 * s), (0.028 * s, 0.012 * s, 0.088 * s), taper_top=(0.6, 0.8), color="#C62A32", weights={"Chest": 1.0}, rot_euler=(math.radians(8), 0, sx * math.radians(18)))

    sculpt_belt_and_buckle(mb, mb_gold, m, belt_hex="#3E2A1C", buckle_hex="#ECC238")

    # Thick coiled hemp rope slung heroically over left shoulder!
    rw_c = {"Chest": 0.72, "Shoulder_L": 0.28}
    for k in range(3):
        off = (k - 1) * 0.024 * s
        mb.add_ring(
            (0.145 * s + off * 0.4, 0.002 * s, m.z_chest + 0.055 * s + off * 0.25),
            major_radius=0.148 * s, minor_radius=0.016 * s, color="#C8A86B" if k != 1 else "#B49254",
            major_seg=14, minor_seg=6, weights=rw_c,
            rot_euler=(math.radians(8), math.radians(68), math.radians(14)),
        )

    # Crisp striped rolled jersey sleeves + rugged weathered forearms
    sculpt_arms_and_hands(
        mb, m, upper_color="#F4F2EC", lower_color="#D89D76", cuff_color="#1E3A6E",
        hand_color="#D89D76", sleeve_style="rolled",
        upper_ring_colors=["#1E3A6E", "#F4F2EC", "#1E3A6E", "#F4F2EC", "#1E3A6E"],
    )
    # Rugged dark canvas flared sailor trousers & deck boots
    sculpt_trousers_and_boots(mb, mb_gold, m, leg_color="#2D323E", boot_color="#221E1C", boot_style="cuffed", flared_cuff=True)

    author_humanoid_4_clips(arm, scale=s, attack_style="slash")
    return finalize_and_export("sailor", arm, mb, mb_gold, metal_pbr="gold")


# 18. FAIRY (Zanaris Fairy Shopkeeper — Hovering + Iridescent Butterfly Wings!)
def build_fairy():
    clear_scene()
    z_hover = 0.18
    m = RigMetrics(scale=0.90, shoulder_w=0.162, hip_x=0.082, z_hover=z_hover, female=True, build="slender")
    s = m.s
    arm = build_human_armature("fairy_Rig", m, fairy_wings=True)
    mb = HdosMeshBuilder("Fairy_Body")
    mb_gold = HdosMeshBuilder("Fairy_Gold")
    mb_wings = HdosMeshBuilder("Fairy_Wings")

    # Luminous fae face, pointed elven/fae ears, flowing golden-honey wavy hair & floral circlet!
    sculpt_head_and_face(mb, None, m, skin_hex="#F2D4C4", eye_hex="#7A48C8", brow_hex="#C69E4E", lip_hex="#D26E84", fae_ears=True, rosy_cheeks=True)
    add_hair_braided_wavy(mb, m, color="#E8C66E", braided=False)

    # Delicate floral circlet (emerald vine wreath + lavender & rose fae blossoms around crown!)
    hw = {"Head": 1.0}
    z0 = m.z_head0
    mb.add_ring((0.0, 0.004 * s, z0 + 0.194 * s), 0.100 * s, 0.010 * s, color="#2EA664", major_seg=14, minor_seg=5, weights=hw, rot_euler=(math.radians(8), 0, 0))
    for k in range(7):
        ang = math.radians(-155 + k * 28)
        fx = math.cos(ang) * 0.105 * s
        fy = math.sin(ang) * 0.112 * s
        fz = z0 + 0.196 * s + (0.010 * s if k == 3 else 0.0)
        fcol = "#D488F4" if k % 2 == 0 else "#FF9EC4"
        mb.add_lobe((fx, fy, fz), (0.018 * s, 0.018 * s, 0.014 * s), fcol, hw, subdiv=1, smooth=True)
        mb_gold.add_lobe((fx, fy - 0.008 * s, fz), (0.007 * s, 0.007 * s, 0.007 * s), "#FFE26A", hw, subdiv=1)

    # Shimmering emerald-and-lavender fitted petal bodice!
    sculpt_torso_core(mb, m, torso_color="#2EA66B", trim_color="#B27CE8", belt_color="#D4A642", collar_color="#B27CE8", include_belt=False, feminine_bust=True)
    # Delicate golden bodice filigree waist cinch
    mb_gold.add_ring((0.0, 0.0, m.z_spine - 0.025 * s), m.waist_w + 0.012 * s, 0.009 * s, color="#F0CA52", major_seg=14, minor_seg=5, weights={"Pelvis": 0.40, "Spine": 0.60})

    # Smoothly skinned flowing lavender-emerald underskirt + overlapping sculpted flower-petal overskirt!
    sculpt_flowing_robe_skirt(mb, m, color="#B27CE8", trim_color="#56D496", length="petal", pleat_amp=0.016, n_sides=16)
    # 8 overlapping curved emerald & lavender flower petals flaring around waist/hips!
    n_petals = 8
    for k in range(n_petals):
        a = (2.0 * math.pi * k / n_petals) + (math.pi / n_petals)
        ca, sa = math.cos(a), math.sin(a)
        tx, ty = -sa, ca
        p_col = "#2AA068" if (k % 2 == 0) else "#C28CF4"
        p_rows = []
        for pz, rad, half_w, w_fn in (
            (m.z_spine - 0.028 * s, m.waist_w + 0.014 * s, 0.036 * s, {"Pelvis": 0.60, "Spine": 0.40}),
            (m.z_hip - 0.040 * s,   0.205 * s,             0.056 * s, make_skirt_weights(0.35, 0.65, 0.0, s)),
            (m.z_hip - 0.195 * s,   0.268 * s,             0.048 * s, make_skirt_weights(0.05, 0.95, 0.0, s)),
            (m.z_knee + 0.070 * s,  0.295 * s,             0.014 * s, make_skirt_weights(0.00, 0.68, 0.32, s)),
        ):
            cx, cy = ca * rad, sa * rad
            pts = [
                (cx - tx * half_w, cy - ty * half_w, pz),
                (cx + ca * 0.010 * s, cy + sa * 0.010 * s, pz),
                (cx + tx * half_w, cy + ty * half_w, pz),
            ]
            p_rows.append((pts, 0.012 * s, (ca, sa, 0.15), w_fn))
        add_curved_panel_grid(mb, p_rows, color=p_col, smooth=True)

    # Slender bare fae arms with emerald petal shoulder caps + dainty fae wand in Weapon_R!
    sculpt_arms_and_hands(mb, m, upper_color="#F2D4C4", lower_color="#F2D4C4", cuff_color="#F2D4C4", hand_color="#F2D4C4", sleeve_style="fitted")
    for side, sx in (("L", 1.0), ("R", -1.0)):
        mb.add_lobe((sx * (m.sw + 0.008 * s), 0.0, m.z_sh + 0.006 * s), (0.042 * s, 0.056 * s, 0.024 * s), "#38C27E", {"Chest": 0.35, f"Shoulder_{side}": 0.50, f"UpperArm_{side}": 0.15}, subdiv=1, rot_euler=(0, sx * math.radians(24), 0))
    # Dainty golden star-tipped fairy wand in Weapon_R
    gp = m.hand_grip_pos("R")
    ww = {"Weapon_R": 1.0}
    mb_gold.add_limb([
        ((gp.x, gp.y + 0.03 * s, gp.z - 0.02 * s), 0.007 * s, 0.007 * s, ww),
        ((gp.x, gp.y - 0.16 * s, gp.z + 0.24 * s), 0.005 * s, 0.005 * s, ww),
    ], color="#F2CC42", n_sides=6)
    mb_wings.add_lobe((gp.x, gp.y - 0.18 * s, gp.z + 0.265 * s), (0.032 * s, 0.018 * s, 0.036 * s), "#FFEE7A", ww, subdiv=1, smooth=False, ao_strength=0.0)

    # Slender legs & delicate emerald ribboned fairy slippers (hovering at z = z_hover!)
    sculpt_trousers_and_boots(
        mb, mb_gold, m, leg_color="#F2D4C4", boot_color="#258A58", boot_style="bare_shins",
        skin_color="#F2D4C4", include_upper_legs=False, ankle_start_z=m.z_knee + 0.08 * s, buckle_hex="#F0CA52",
    )

    # GLOWING IRIDESCENT TRANSLUCENT BUTTERFLY WINGS (Wing_L / Wing_R)!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        w_bone = {f"Wing_{side}": 1.0}
        ox, oy, oz = sx * 0.052 * s, 0.095 * s, m.z_sh - 0.045 * s

        # Upper sweeping forewing (organic curved butterfly silhouette)
        fore_outline = [
            (0.00, 0.00,  0.02),
            (0.16, 0.06,  0.22),
            (0.38, 0.15,  0.40),
            (0.58, 0.23,  0.44),
            (0.64, 0.26,  0.30),
            (0.54, 0.23,  0.10),
            (0.32, 0.14, -0.02),
            (0.08, 0.04, -0.04),
        ]
        # Build multi-ring radial/grid wing panel so vertex colors shimmer from cyan-emerald root to lavender-magenta tip!
        f_rows = []
        for t_row in (0.0, 0.50, 1.0):
            pts = []
            for k in range(5):
                u = k / 4.0
                # Span outward along X & back along Y; vary Z from upper leading edge to lower trailing edge
                span_x = (0.04 + 0.58 * u) * s
                sweep_y = (0.02 + 0.24 * u) * s
                z_top = (0.04 + 0.44 * math.sin(u * math.pi * 0.72)) * s
                z_bot = (-0.04 + 0.14 * (u ** 1.2)) * s
                pz = z_bot + (z_top - z_bot) * t_row
                pts.append((ox + sx * span_x, oy + sweep_y, oz + pz))
            f_rows.append((pts, 0.010 * s, (0.0, -1.0, 0.15), w_bone))

        def _wing_iridescent(fc, r, k, nr, nc):
            frac = k / max(1, nc)
            if frac < 0.34:
                return "#78F8EE"  # Luminous aqua-cyan inner glow
            elif frac < 0.68:
                return "#5AE8A2" if r == 0 else "#A892FF"  # Emerald -> Lavender iridescent transition!
            return "#E48CFF" if r == 1 else "#B86CE8"      # Shimmering magenta-lavender wingtip!

        add_curved_panel_grid(mb_wings, f_rows, color="#86F0EA", color_fn=_wing_iridescent, smooth=True, ao_strength=0.12)

        # Lower scalloped butterfly hindwing (graceful fuller swallowtail drop!)
        h_rows = []
        for t_row in (0.0, 0.50, 1.0):
            pts = []
            for k in range(4):
                u = k / 3.0
                span_x = (0.03 + 0.44 * u) * s
                sweep_y = (0.03 + 0.19 * u) * s
                z_top = (-0.02 - 0.02 * u) * s
                z_bot = (-0.14 - 0.34 * math.sin(u * math.pi * 0.84)) * s
                pz = z_bot + (z_top - z_bot) * t_row
                pts.append((ox + sx * span_x, oy + sweep_y, oz + pz))
            h_rows.append((pts, 0.010 * s, (0.0, -1.0, 0.12), w_bone))
        add_curved_panel_grid(mb_wings, h_rows, color="#B284FF", color_fn=_wing_iridescent, smooth=True, ao_strength=0.12)

        # Delicate iridescent wing leading-edge vein spar
        mb_gold.add_horn([
            ((ox, oy, oz + 0.02 * s), 0.008 * s, 0.008 * s, w_bone),
            ((ox + sx * 0.32 * s, oy + 0.13 * s, oz + 0.38 * s), 0.006 * s, 0.006 * s, w_bone),
            ((ox + sx * 0.60 * s, oy + 0.25 * s, oz + 0.42 * s), 0.002 * s, 0.002 * s, w_bone),
        ], color="#E8D882", tip_color="#FFF6C4", n_sides=5, smooth=True)

    author_fairy_4_clips(arm, scale=s, z_hover=z_hover)
    return finalize_and_export(
        "fairy", arm, mb, mb_gold, mb_wings,
        metal_pbr="gold", glow_pbr="spectral", glow_strength=0.68, glow_alpha=0.76,
    )


# ==============================================================================
# REGISTRY, VALIDATION GATE & OPTIONAL QA PREVIEW RENDERER
# ==============================================================================
BUILDERS = [
    ("man",             build_man,             False),
    ("woman",           build_woman,           False),
    ("shopkeeper",      build_shopkeeper,      False),
    ("banker",          build_banker,          False),
    ("ge_clerk",        build_ge_clerk,        False),
    ("cook",            build_cook,            False),
    ("guide",           build_guide,           False),
    ("monk",            build_monk,            False),
    ("monk_of_zamorak", build_monk_of_zamorak, False),
    ("druid",           build_druid,           False),
    ("chaos_druid",     build_chaos_druid,     False),
    ("dark_wizard",     build_dark_wizard,     False),
    ("wizard_blue",     build_wizard_blue,     False),
    ("archmage",        build_archmage,        False),
    ("witch",           build_witch,           False),
    ("farmer",          build_farmer,          False),
    ("sailor",          build_sailor,          False),
    ("fairy",           build_fairy,           True),
]

MIN_TRIS = 2600
MAX_TRIS = 4400
MAX_MATS = 3


def render_preview_safe(glb_path, out_png, yaw_deg=26.0, clip="idle", frame=0, res=(512, 512), samples=12, allow_float=False):
    """Cycles preview renderer supporting BOTH grounded & hovering (allow_float=True) GLBs."""
    if not allow_float:
        return render_quick_preview(glb_path, out_png, yaw_deg=yaw_deg, clip=clip, frame=frame, res=res, samples=samples)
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

    stats = validate_npc_glb(glb_path, expected_min_tris=1, allow_float=True, min_joints=1)
    b = stats["boundsMeters"]
    h = max(0.5, b["maxY"])
    radius = max(h, b["width"], b["depth"]) * 1.45

    cam_d = bpy.data.cameras.new("StudioCam")
    cam_d.lens = 45.0
    cam_o = bpy.data.objects.new("StudioCam", cam_d)
    sc.collection.objects.link(cam_o)
    sc.camera = cam_o
    cam_o.location = Vector((0.0, -radius * 1.55, h * 0.65))
    direction = Vector((0.0, 0.0, h * 0.52)) - cam_o.location
    cam_o.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    out_png = Path(out_png)
    out_png.parent.mkdir(parents=True, exist_ok=True)
    sc.render.filepath = str(out_png)
    bpy.ops.render.render(write_still=True)
    return out_png


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    only_set = None
    preview_dir = None
    preview_only = False
    i = 0
    while i < len(args):
        if args[i] == "--only" and i + 1 < len(args):
            only_set = set(x.strip() for x in args[i + 1].split(",") if x.strip())
            i += 2
        elif args[i] == "--preview" and i + 1 < len(args):
            preview_dir = Path(args[i + 1])
            i += 2
        elif args[i] == "--preview-only":
            preview_only = True
            i += 1
        else:
            i += 1

    print("=" * 94)
    print("  Open OldRune Wave 21 — Humanoid Mage, Merchant, Citizen & Fairy Pack (18 Studio GLBs)")
    print("=" * 94)
    all_ok = True
    results = []

    for npc_id, fn, allow_float in BUILDERS:
        if only_set is not None and npc_id not in only_set:
            continue
        out_path = NPC_OUT_DIR / f"{npc_id}.glb"
        if not preview_only:
            out_path = fn()

        st = validate_npc_glb(
            out_path,
            expected_min_tris=MIN_TRIS,
            allow_float=allow_float,
            min_joints=20,
        )
        tris = st["tris"]
        n_mats = len(st["materials"])
        bounds = st["boundsMeters"]
        issues = []
        if tris < MIN_TRIS or tris > MAX_TRIS:
            issues.append(f"tris={tris} outside [{MIN_TRIS},{MAX_TRIS}]")
        if n_mats > MAX_MATS:
            issues.append(f"materials={n_mats} > {MAX_MATS}")
        if npc_id == "fairy":
            if "Wing_L" not in st["joints"] or "Wing_R" not in st["joints"]:
                issues.append("missing Wing_L/Wing_R bones")
        if issues:
            all_ok = False
        flag = "OK" if not issues else f"WARN({'; '.join(issues)})"
        print(
            f"  {flag:6s} {npc_id:16s}.glb | {tris:4d} tris | {st['verts']:4d} verts | "
            f"{n_mats} mats | {len(st['joints']):2d} bones | minY={bounds['minY']:+.3f}m H={bounds['height']:.2f}m | "
            f"{st['bytes']//1024:3d} KB"
        )
        results.append((npc_id, out_path, st))

        if preview_dir is not None:
            preview_dir.mkdir(parents=True, exist_ok=True)
            render_preview_safe(out_path, preview_dir / f"{npc_id}_idle.png", yaw_deg=26.0, clip="idle", frame=0, res=(512, 512), samples=12, allow_float=allow_float)
            # Also render mid-stride walk check for skirted/robed/winged showcase models
            if npc_id in ("woman", "monk", "dark_wizard", "archmage", "witch", "fairy"):
                render_preview_safe(out_path, preview_dir / f"{npc_id}_walk.png", yaw_deg=42.0, clip="walk", frame=0, res=(512, 512), samples=12, allow_float=allow_float)
            if npc_id == "fairy":
                render_preview_safe(out_path, preview_dir / "fairy_back.png", yaw_deg=148.0, clip="idle", frame=6, res=(512, 512), samples=12, allow_float=True)

    print("=" * 94)
    if not all_ok:
        raise SystemExit("Validation issues detected — check polycount / material budget above!")
    print(f"  ALL {len(results)} GLBs BUILT & VALIDATED 100% CLEAN!")


if __name__ == "__main__":
    main()
