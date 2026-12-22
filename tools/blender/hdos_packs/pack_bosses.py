#!/usr/bin/env python3
"""
Open OldRune (HDOS Studio Edition — Wave 21) — Iconic Bosses & Dragons Pack.

Generates 12 studio-grade rigged, smooth-BEZIER animated GLB bosses in
`public/assets/models/npcs/` using Blender 4.5.9 LTS and `hdos_sculpt.py`:
  1. king_black_dragon.glb  (4,500-6,500 tris)
  2. elvarg_dragon.glb      (3,800-5,500 tris)
  3. blue_dragon.glb        (3,600-5,000 tris)
  4. red_dragon.glb         (3,600-5,000 tris)
  5. tztok_jad.glb          (4,000-5,800 tris)
  6. general_graardor.glb   (3,800-5,400 tris)
  7. giant_mole.glb         (3,200-4,600 tris)
  8. obor.glb               (3,600-5,000 tris)
  9. bryophyta.glb          (3,600-5,000 tris)
 10. tree_spirit.glb        (3,200-4,600 tris)
 11. count_draynor.glb      (3,200-4,600 tris)
 12. death_reaper.glb       (3,400-4,800 tris, hovering allow_float=True)

Run via:
  blender --background --python tools/blender/hdos_packs/pack_bosses.py
  blender --background --python tools/blender/hdos_packs/pack_bosses.py -- --only king_black_dragon obor
  blender --background --python tools/blender/hdos_packs/pack_bosses.py -- --qa-dir /tmp/w21_bosses_qa
"""

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Vector

PACKS_DIR = Path(__file__).resolve().parent
if str(PACKS_DIR) not in sys.path:
    sys.path.insert(0, str(PACKS_DIR))

from hdos_sculpt import (  # noqa: E402
    NPC_OUT_DIR,
    HdosMeshBuilder,
    add_socket_attachment_to_mb,
    author_action,
    author_humanoid_4_clips,
    cape_rot,
    clear_scene,
    create_armature,
    export_glb,
    lerp_srgb,
    limb_L,
    limb_R,
    make_hdos_material,
    make_human_bone_defs,
    quad_leg,
    render_quick_preview,
    shade_srgb,
    to_srgb,
    up_rot,
    validate_npc_glb,
)


# ==============================================================================
# SHARED STUDIO BOSS SCULPTING UTILITIES
# ==============================================================================
def add_chain_links(
    mb: HdosMeshBuilder,
    p_start,
    p_end,
    n_links: int = 6,
    link_r: float = 0.032,
    tube_r: float = 0.011,
    color: str = "#525A62",
    weights_start=None,
    weights_end=None,
    sag: float = 0.03,
):
    """Sculpt interlocking 3D oval chain links draped along a gentle catenary."""
    a = Vector(p_start)
    b = Vector(p_end)
    w0 = weights_start or {}
    w1 = weights_end if weights_end is not None else w0
    span = b - a
    if span.length < 1e-4:
        return
    tang = span.normalized()
    up = Vector((0.0, 0.0, 1.0))
    if abs(tang.dot(up)) > 0.92:
        up = Vector((1.0, 0.0, 0.0))
    side_x = tang.cross(up).normalized()
    side_y = side_x.cross(tang).normalized()

    for i in range(n_links):
        t = (i + 0.5) / n_links
        c = a.lerp(b, t)
        c.z -= sag * 4.0 * t * (1.0 - t)
        # Blend weights smoothly along chain
        w = {}
        for k, v in w0.items():
            w[k] = w.get(k, 0.0) + v * (1.0 - t)
        for k, v in w1.items():
            w[k] = w.get(k, 0.0) + v * t
        # Alternate link planes by 90 degrees
        n1 = side_x if (i % 2 == 0) else side_y
        n2 = side_y if (i % 2 == 0) else side_x
        pts = []
        n_seg = 6
        for j in range(n_seg + 1):
            ang = 2.0 * math.pi * j / n_seg
            p = c + tang * (math.cos(ang) * link_r * 1.25) + n1 * (math.sin(ang) * link_r * 0.78)
            pts.append((p, tube_r, tube_r, w))
        mb.add_limb(pts, color=color, n_sides=4, cap_start=False, cap_end=False, smooth=False)


def add_sculpted_skull(
    mb_bone: HdosMeshBuilder,
    mb_dark: HdosMeshBuilder,
    center,
    scale: float = 1.0,
    rot_euler=(0.0, 0.0, 0.0),
    bone_col: str = "#E6DCC4",
    bone_d: str = "#9E9076",
    dark_col: str = "#161214",
    weights=None,
    mb_eye: HdosMeshBuilder = None,
    eye_col: str = "#28E8FF",
    include_jaw: bool = True,
    jaw_weights=None,
    cranium_subdiv: int = 2,
):
    """
    Studio anatomical skull facing local -Y, +Z up:
      cranium, brow ridge, zygomatic cheekbones, hollowed dark sockets,
      nasal cavity, upper tooth arch, and optional articulated lower jawbone.
    """
    c = Vector(center)
    rmat = Euler(rot_euler, "XYZ").to_matrix()
    s = scale
    w = weights
    jw = jaw_weights if jaw_weights is not None else w

    def xf(lx, ly, lz):
        return rmat @ Vector((lx * s, ly * s, lz * s)) + c

    # Main cranium dome
    mb_bone.add_lobe(
        xf(0.0, 0.015, 0.045), (0.088 * s, 0.104 * s, 0.095 * s),
        bone_col, w, subdiv=cranium_subdiv, rot_euler=rot_euler, smooth=True,
    )
    # Recessed lower face / maxilla block
    mb_bone.add_lobe(
        xf(0.0, -0.045, -0.028), (0.056 * s, 0.058 * s, 0.048 * s),
        bone_col, w, subdiv=1, rot_euler=rot_euler, smooth=True,
    )
    # Pronounced overhanging brow ridge
    mb_bone.add_wedge(
        xf(0.0, -0.082, 0.042), (0.145 * s, 0.048 * s, 0.028 * s),
        taper_top=(0.90, 0.78), color=bone_col, weights=w, rot_euler=rot_euler, smooth=True,
    )
    # Zygomatic arches / sculpted cheekbones & recessed dark eye sockets
    for sx in (-1.0, 1.0):
        mb_bone.add_lobe(
            xf(sx * 0.068, -0.056, -0.008), (0.028 * s, 0.036 * s, 0.024 * s),
            bone_d, w, subdiv=1, rot_euler=rot_euler, smooth=True,
        )
        # Hollow dark eye socket recessed under brow
        mb_dark.add_lobe(
            xf(sx * 0.036, -0.086, 0.015), (0.024 * s, 0.018 * s, 0.022 * s),
            dark_col, w, subdiv=1, rot_euler=rot_euler, smooth=False, ao_strength=0.1,
        )
        if mb_eye is not None:
            mb_eye.add_lobe(
                xf(sx * 0.036, -0.095, 0.015), (0.012 * s, 0.012 * s, 0.010 * s),
                eye_col, w, subdiv=1, rot_euler=rot_euler, smooth=True, ao_strength=0.02,
            )

    # Dark triangular nasal cavity
    mb_dark.add_wedge(
        xf(0.0, -0.096, -0.018), (0.024 * s, 0.018 * s, 0.030 * s),
        taper_top=(0.25, 0.45), color=dark_col, weights=w, rot_euler=rot_euler, smooth=False, ao_strength=0.1,
    )
    # Upper dental arch (4 sculpted teeth)
    for tx in (-0.032, -0.011, 0.011, 0.032):
        mb_bone.add_box(
            xf(tx, -0.088, -0.058), (0.016 * s, 0.014 * s, 0.024 * s),
            color=shade_srgb(bone_col, 1.05), weights=w, rot_euler=rot_euler, smooth=False,
        )

    if include_jaw:
        # Articulated bony mandible (chin + side rami)
        mb_bone.add_wedge(
            xf(0.0, -0.066, -0.096), (0.096 * s, 0.062 * s, 0.034 * s),
            taper_top=(0.86, 0.90), color=bone_d, weights=jw, rot_euler=rot_euler, smooth=True,
        )
        for sx in (-1.0, 1.0):
            mb_bone.add_limb([
                (xf(sx * 0.056, -0.032, -0.020), 0.014 * s, 0.018 * s, jw),
                (xf(sx * 0.048, -0.054, -0.086), 0.015 * s, 0.018 * s, jw),
            ], color=bone_d, n_sides=6, smooth=True)
        for tx in (-0.026, -0.008, 0.008, 0.026):
            mb_bone.add_box(
                xf(tx, -0.084, -0.078), (0.013 * s, 0.012 * s, 0.016 * s),
                color=bone_col, weights=jw, rot_euler=rot_euler, smooth=False,
            )


def add_blossom_flower(
    mb: HdosMeshBuilder,
    center,
    normal_dir=(0.0, -1.0, 0.3),
    radius: float = 0.085,
    petal_col: str = "#F06A98",
    petal_tip: str = "#FFA8C8",
    core_col: str = "#FFD23C",
    n_petals: int = 5,
    weights=None,
):
    """Multi-petal sculpted 3D woodland blossom with glowing pollen center."""
    c = Vector(center)
    n = Vector(normal_dir).normalized()
    ref = Vector((0.0, 0.0, 1.0)) if abs(n.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    u = n.cross(ref).normalized()
    v = n.cross(u).normalized()
    for i in range(n_petals):
        a = 2.0 * math.pi * i / n_petals
        d = (u * math.cos(a) + v * math.sin(a)).normalized()
        p0 = c + n * (radius * 0.06)
        p1 = c + d * (radius * 0.62) + n * (radius * 0.24)
        p2 = c + d * (radius * 1.08) + n * (radius * 0.10)
        mb.add_horn(
            [(p0, radius * 0.24, radius * 0.11, weights),
             (p1, radius * 0.34, radius * 0.09, weights),
             (p2, 0.003, 0.003, weights)],
            color=petal_col, tip_color=petal_tip, n_sides=4, weights=weights, smooth=True,
        )
    mb.add_lobe(c + n * (radius * 0.16), (radius * 0.28, radius * 0.28, radius * 0.22), core_col, weights, subdiv=1, smooth=True)


def build_boss_humanoid_anatomy(
    mb: HdosMeshBuilder,
    s: float = 1.0,
    skin: str = "#8C7D60",
    skin_d: str = None,
    torso: str = None,
    sleeves: str = None,
    legs: str = None,
    boots: str = None,
    hands: str = None,
    shoulder_w: float = 0.24,
    hip_w: float = 0.175,
    waist_w: float = 0.160,
    chest_w: float = 0.265,
    arm_r: float = 1.15,
    leg_r: float = 1.12,
    hip_x: float = 0.115,
    hunch_y: float = 0.0,
    leg_ratio: float = 1.0,
    torso_ratio: float = 1.0,
    head_scale: float = 1.0,
    bare_chest: bool = False,
    muscular: bool = True,
    feminine: bool = False,
    include_boots: bool = True,
    boot_cuff: bool = True,
    belt_color: str = None,
    skin_color_fn=None,
):
    """
    High-fidelity HDOS Boss Humanoid Anatomy (multi-ring torso, deltoid/bicep/forearm
    sculpting, contoured thighs/calves, beveled head/jaw, grounded flat soles Z=0.000).
    Returns joint-coordinate dict matching `make_human_bone_defs`.
    """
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

    sd = skin_d if skin_d is not None else shade_srgb(skin, 0.78)
    t_col = skin if bare_chest else (torso or skin)
    sl_col = sleeves if sleeves is not None else t_col
    leg_col = legs if legs is not None else t_col
    boot_col = boots if boots is not None else shade_srgb(leg_col, 0.65)
    ha_col = hands if hands is not None else skin
    belt_c = belt_color if belt_color is not None else shade_srgb(t_col, 0.60)

    # Neck (4 rings with sternocleidomastoid taper)
    nr = 0.068 if muscular else (0.046 if feminine else 0.056)
    mb.add_loft([
        {"c": (0, hy * 0.90, z_neck - 0.04 * s), "rx": nr * 1.25 * s, "ry": nr * 1.10 * s, "n": 12, "w": {"Chest": 0.55, "Neck": 0.45}},
        {"c": (0, hy * 1.05, z_neck + 0.02 * s), "rx": nr * 0.96 * s, "ry": nr * 0.92 * s, "n": 12, "w": {"Neck": 0.85, "Head": 0.15}},
        {"c": (0, hy * 1.15, z_head0 + 0.02 * s), "rx": nr * 0.86 * s, "ry": nr * 0.86 * s, "n": 12, "w": {"Neck": 0.25, "Head": 0.75}},
    ], color=skin, cap_bottom=True, cap_top=False, smooth=True)

    # Head (7-ring sculpted jaw, cheekbones, brow & cranium)
    hw = {"Head": 1.0}
    hy_h = hy * 1.15
    jaw_w = 0.046 if feminine else (0.064 if muscular else 0.050)
    mb.add_loft([
        {"c": (0, hy_h - 0.032 * hs, z_head0 - 0.005 * hs), "rx": jaw_w * 0.76 * hs, "ry": 0.052 * hs, "n": 14, "rot": math.pi / 14, "w": hw},
        {"c": (0, hy_h - 0.020 * hs, z_head0 + 0.036 * hs), "rx": jaw_w * 1.22 * hs, "ry": 0.084 * hs, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 1.10},
        {"c": (0, hy_h - 0.010 * hs, z_head0 + 0.082 * hs), "rx": 0.088 * hs,        "ry": 0.098 * hs, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 1.08},
        {"c": (0, hy_h - 0.006 * hs, z_head0 + 0.126 * hs), "rx": 0.092 * hs,        "ry": 0.104 * hs, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 1.06},
        {"c": (0, hy_h - 0.002 * hs, z_head0 + 0.168 * hs), "rx": 0.093 * hs,        "ry": 0.106 * hs, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 1.05},
        {"c": (0, hy_h + 0.004 * hs, z_head0 + 0.212 * hs), "rx": 0.082 * hs,        "ry": 0.096 * hs, "n": 14, "rot": math.pi / 14, "w": hw},
        {"c": (0, hy_h + 0.008 * hs, z_head0 + 0.244 * hs), "rx": 0.044 * hs,        "ry": 0.056 * hs, "n": 14, "rot": math.pi / 14, "w": hw},
    ], color=skin, cap_bottom=True, cap_top=True, smooth=True, color_fn=skin_color_fn)

    # Sculpted nose bridge
    mb.add_wedge(
        (0.0, hy_h - 0.106 * hs, z_head0 + 0.096 * hs), (0.026 * hs, 0.034 * hs, 0.046 * hs),
        taper_top=(0.50, 0.40), color=shade_srgb(skin, 0.94),
        weights=hw, rot_euler=(math.radians(15), 0.0, 0.0), smooth=True,
    )

    # Torso (7-ring organic V-taper + sternum keel + ribcage fullness)
    ry_base = 0.135 if muscular else (0.105 if feminine else 0.115)
    mb.add_loft([
        {"c": (0, 0.0, z_hip + 0.02 * s * torso_ratio),           "rx": (hip_w + 0.010) * s,  "ry": ry_base * 0.95 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.80, "Spine": 0.20}},
        {"c": (0, 0.0, z_spine - 0.03 * s * torso_ratio),         "rx": waist_w * s,          "ry": ry_base * 0.88 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.30, "Spine": 0.70}},
        {"c": (0, hy * 0.20, z_spine + 0.05 * s * torso_ratio),   "rx": (waist_w + 0.012) * s,"ry": ry_base * 0.94 * s, "n": 14, "rot": math.pi / 14, "w": {"Spine": 0.80, "Chest": 0.20}},
        {"c": (0, hy * 0.50 - 0.006 * s, z_chest),                "rx": (chest_w * 0.88) * s, "ry": ry_base * 1.12 * s, "n": 14, "rot": math.pi / 14, "w": {"Spine": 0.25, "Chest": 0.75}, "keel_front": 0.018 * s},
        {"c": (0, hy * 0.85 - 0.008 * s, z_chest + 0.11 * s * torso_ratio), "rx": chest_w * s, "ry": ry_base * 1.22 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 1.0}, "keel_front": 0.022 * s},
        {"c": (0, hy - 0.004 * s, z_neck - 0.05 * s * torso_ratio), "rx": (chest_w * 0.92) * s, "ry": ry_base * 1.05 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.92, "Neck": 0.08}},
        {"c": (0, hy + 0.004 * s, z_neck + 0.01 * s),             "rx": (chest_w * 0.62) * s, "ry": ry_base * 0.76 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.75, "Neck": 0.25}},
    ], color=t_col, ring_colors=[t_col, belt_c, t_col, t_col, t_col, t_col], cap_bottom=True, cap_top=True, smooth=True)

    # Extra sculpted pectorals & abdominal muscle definition for bare-chest titans
    if muscular and bare_chest:
        cw = {"Chest": 1.0}
        for sx in (-1.0, 1.0):
            mb.add_wedge(
                (sx * chest_w * 0.44 * s, hy - ry_base * 1.05 * s, z_chest + 0.095 * s * torso_ratio),
                (chest_w * 0.66 * s, 0.068 * s, 0.145 * s * torso_ratio),
                taper_top=(0.86, 0.60), color=t_col, weights=cw,
                rot_euler=(math.radians(-6), sx * math.radians(-8), sx * math.radians(14)), smooth=True,
            )
            # Oblique / rib flanges
            mb.add_lobe(
                (sx * waist_w * 0.68 * s, hy * 0.3 - ry_base * 0.65 * s, z_spine + 0.06 * s * torso_ratio),
                (0.068 * s, 0.052 * s, 0.082 * s), sd, {"Spine": 0.75, "Chest": 0.25}, subdiv=1, smooth=True,
            )
        # 2 pairs of defined abdominal blocks
        for rz_off, w_ab in ((0.08, {"Spine": 0.7, "Chest": 0.3}), (-0.01, {"Spine": 0.85, "Pelvis": 0.15})):
            for sx in (-1.0, 1.0):
                mb.add_lobe(
                    (sx * 0.058 * s, hy * 0.25 - ry_base * 0.86 * s, z_spine + rz_off * s * torso_ratio),
                    (0.048 * s, 0.036 * s, 0.042 * s), shade_srgb(t_col, 0.96), w_ab, subdiv=1, smooth=True,
                )

    # Arms & Hands (8-ring contoured deltoid -> bicep -> elbow -> forearm -> wrist -> palm)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh_b, ua_b, fa_b, ha_b = f"Shoulder_{side}", f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        arm_fore_col = skin if bare_chest else sl_col
        mb.add_lobe(
            (sx * (sw - 0.010 * s), hy, z_sh - 0.016 * s),
            (0.072 * arm_r * s, 0.068 * arm_r * s, 0.064 * arm_r * s),
            sl_col, {"Chest": 0.42, sh_b: 0.30, ua_b: 0.28}, subdiv=2, smooth=True,
        )
        mb.add_limb([
            ((sx * (sw - 0.030 * s), hy, z_sh - 0.008 * s),                               0.068 * arm_r * s, 0.066 * arm_r * s, {"Chest": 0.50, sh_b: 0.50}),
            ((sx * (sw + 0.006 * s), hy + 0.006 * s, z_sh - 0.070 * s * torso_ratio),     0.065 * arm_r * s, 0.063 * arm_r * s, {sh_b: 0.22, ua_b: 0.78}),
            ((sx * (sw + 0.018 * s), hy + 0.010 * s, (z_sh + z_elb) * 0.50),              0.062 * arm_r * s, 0.064 * arm_r * s, {ua_b: 1.0}),
            ((sx * (sw + 0.024 * s), hy + 0.014 * s, z_elb + 0.03 * s),                   0.052 * arm_r * s, 0.052 * arm_r * s, {ua_b: 0.70, fa_b: 0.30}),
            ((sx * (sw + 0.026 * s), hy + 0.014 * s, z_elb - 0.02 * s),                   0.054 * arm_r * s, 0.054 * arm_r * s, {ua_b: 0.25, fa_b: 0.75}),
            ((sx * (sw + 0.031 * s), hy - 0.002 * s, (z_elb + z_wri) * 0.52),             0.054 * arm_r * s, 0.052 * arm_r * s, {fa_b: 1.0}),
            ((sx * (sw + 0.035 * s), hy - 0.020 * s, z_wri),                              0.041 * arm_r * s, 0.039 * arm_r * s, {fa_b: 0.70, ha_b: 0.30}),
        ], color=sl_col, ring_colors=[sl_col, sl_col, arm_fore_col, arm_fore_col, arm_fore_col, arm_fore_col], n_sides=12, smooth=True)

        hw_m = {ha_b: 1.0}
        hand_x = sx * (sw + 0.035 * s)
        mb.add_loft([
            {"c": (hand_x, hy - 0.020 * s, z_wri),                "rx": 0.040 * arm_r * s, "ry": 0.040 * arm_r * s, "n": 10, "w": hw_m},
            {"c": (hand_x, hy - 0.034 * s, (z_wri + z_hand) * 0.5), "rx": 0.044 * arm_r * s, "ry": 0.048 * arm_r * s, "n": 10, "w": hw_m},
            {"c": (hand_x, hy - 0.042 * s, z_hand),               "rx": 0.030 * arm_r * s, "ry": 0.034 * arm_r * s, "n": 10, "w": hw_m},
        ], color=ha_col, cap_bottom=True, cap_top=True, smooth=True)
        mb.add_lobe(
            (hand_x - sx * 0.028 * arm_r * s, hy - 0.054 * s, (z_wri + z_hand) * 0.52),
            (0.017 * arm_r * s, 0.020 * arm_r * s, 0.028 * s),
            shade_srgb(ha_col, 0.92), hw_m, subdiv=1, smooth=True,
        )

    # Pelvis
    mb.add_loft([
        {"c": (0, 0.0, z_hip - 0.07 * s * leg_ratio), "rx": hip_w * s,           "ry": ry_base * 0.92 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, z_hip + 0.02 * s * leg_ratio), "rx": (hip_w + 0.010) * s, "ry": ry_base * 0.98 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, z_hip + 0.09 * s * leg_ratio), "rx": (hip_w - 0.004) * s, "ry": ry_base * 0.90 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.80, "Spine": 0.20}},
    ], color=leg_col, cap_bottom=True, cap_top=True, smooth=True)

    # Legs & Grounded Boots (flat soles flush at Z = 0.000!)
    cuff_c = shade_srgb(boot_col, 1.14)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        th_b, sh_b, ft_b = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        bx = sx * hx
        mb.add_limb([
            ((bx, 0.0, z_hip),                               0.094 * leg_r * s, 0.096 * leg_r * s, {"Pelvis": 0.35, th_b: 0.65}),
            ((bx, -0.008 * s, z_hip * 0.72 + z_knee * 0.28), 0.088 * leg_r * s, 0.092 * leg_r * s, {th_b: 1.0}),
            ((bx, -0.012 * s, z_knee + 0.02 * s),            0.068 * leg_r * s, 0.070 * leg_r * s, {th_b: 0.65, sh_b: 0.35}),
            ((bx, -0.004 * s, z_knee - 0.02 * s),            0.066 * leg_r * s, 0.068 * leg_r * s, {th_b: 0.25, sh_b: 0.75}),
            ((bx,  0.008 * s, z_knee * 0.66 + z_ankle * 0.34), 0.070 * leg_r * s, 0.074 * leg_r * s, {sh_b: 1.0}),
            ((bx,  0.008 * s, z_ankle + 0.06 * s * leg_ratio), 0.050 * leg_r * s, 0.052 * leg_r * s, {sh_b: 0.85, ft_b: 0.15}),
        ], color=leg_col, n_sides=12, smooth=True)

        if include_boots:
            mb.add_loft([
                {"c": (bx, 0.008 * s, z_ankle - 0.02 * s * leg_ratio), "rx": 0.054 * leg_r * s, "ry": 0.058 * leg_r * s, "n": 10, "w": {sh_b: 0.30, ft_b: 0.70}},
                {"c": (bx, 0.008 * s, z_ankle + 0.09 * s * leg_ratio), "rx": 0.058 * leg_r * s, "ry": 0.060 * leg_r * s, "n": 10, "w": {sh_b: 0.90, ft_b: 0.10}},
                {"c": (bx, 0.006 * s, z_ankle + 0.14 * s * leg_ratio), "rx": (0.068 if boot_cuff else 0.058) * leg_r * s, "ry": (0.070 if boot_cuff else 0.060) * leg_r * s, "n": 10, "w": {sh_b: 1.0}},
            ], color=boot_col, ring_colors=[boot_col, cuff_c if boot_cuff else boot_col], cap_bottom=False, cap_top=True, smooth=True)

        fw = {ft_b: 1.0}
        fw_x = 0.054 * leg_r * s
        ft_c = boot_col if include_boots else sd
        mb.add_loft([
            ([(bx - fw_x,        0.070 * s, 0.000), (bx + fw_x,        0.070 * s, 0.000),
              (bx + fw_x * 1.08, -0.058 * s, 0.000), (bx + fw_x * 0.74, -0.175 * s, 0.002 * s),
              (bx - fw_x * 0.74, -0.175 * s, 0.002 * s), (bx - fw_x * 1.08, -0.058 * s, 0.000)], fw),
            ([(bx - fw_x * 0.92,  0.060 * s, 0.090 * s * leg_ratio), (bx + fw_x * 0.92,  0.060 * s, 0.090 * s * leg_ratio),
              (bx + fw_x * 0.96, -0.048 * s, 0.074 * s * leg_ratio), (bx + fw_x * 0.56, -0.160 * s, 0.044 * s * leg_ratio),
              (bx - fw_x * 0.56, -0.160 * s, 0.044 * s * leg_ratio), (bx - fw_x * 0.96, -0.048 * s, 0.074 * s * leg_ratio)], fw),
        ], color=ft_c, cap_bottom=True, cap_top=True, smooth=True)

    return {
        "s": s, "sw": sw, "hx": hx, "hy": hy, "hs": hs,
        "z_hip": z_hip, "z_knee": z_knee, "z_ankle": z_ankle,
        "z_spine": z_spine, "z_chest": z_chest, "z_neck": z_neck,
        "z_head0": z_head0, "z_sh": z_sh, "z_elb": z_elb,
        "z_wri": z_wri, "z_hand": z_hand,
    }


# ==============================================================================
# SHARED STUDIO DRAGON SCULPTING ENGINE (4 Distinct Dragons: KBD, Elvarg, Blue, Red)
# ==============================================================================
def _add_dragon_head_sculpt(
    mb_scale: HdosMeshBuilder,
    mb_wing: HdosMeshBuilder,
    mb_fire: HdosMeshBuilder,
    p_head,
    head_b: str,
    jaw_b: str,
    fire_b: str,
    s: float,
    h_scale: float,
    yaw_rad: float,
    pal: dict,
    style: str = "elvarg",
    eye_hex: str = None,
    crown_horns: bool = False,
):
    """
    Sculpt a detailed dragon cranium, armored brow ridges, nostrils, snout horn,
    sweeping curved horns (style-specific!), cheek spikes, hinged fanged jaw,
    blazing eyes, and tucked Fire_Breath flame core.
    """
    hw = {head_b: 1.0}
    jw = {jaw_b: 1.0}
    fw = {fire_b: 1.0}
    hs = s * h_scale
    ca, sa = math.cos(yaw_rad), math.sin(yaw_rad)

    def hp(lx, ly, lz):
        return (
            p_head[0] + (lx * ca - ly * sa) * hs,
            p_head[1] + (lx * sa + ly * ca) * hs,
            p_head[2] + lz * hs,
        )

    c_main = pal["scale"]
    c_hi = pal["scale_hi"]
    c_dark = pal["scale_d"]
    c_belly = pal["belly"]
    c_belly_d = pal["belly_d"]
    c_horn = pal["horn"]
    c_horn_d = pal["horn_d"]
    c_fang = pal.get("fang", "#EFE8D4")
    c_mouth = pal.get("mouth", "#5C141A")
    e_col = eye_hex if eye_hex is not None else pal["eye"]

    # Sculpted 5-ring cranium & tapering upper snout
    mb_scale.add_limb([
        (hp(0.0,  0.04,  0.03), 0.175 * hs, 0.160 * hs, hw),
        (hp(0.0, -0.10,  0.03), 0.165 * hs, 0.145 * hs, hw),
        (hp(0.0, -0.25, -0.00), 0.132 * hs, 0.108 * hs, hw),
        (hp(0.0, -0.40, -0.03), 0.095 * hs, 0.078 * hs, hw),
        (hp(0.0, -0.52, -0.05), 0.062 * hs, 0.052 * hs, hw),
    ], color=c_main, ring_colors=[c_main, c_hi, c_main, c_dark], n_sides=12, smooth=True)

    # Dorsal snout ridge crest & nasal horn
    mb_scale.add_wedge(
        hp(0.0, -0.22, 0.115), (0.052 * hs, 0.28 * hs, 0.045 * hs),
        taper_top=(0.35, 0.72), color=c_dark, weights=hw, rot_euler=(0.0, 0.0, yaw_rad), smooth=False,
    )
    mb_wing.add_horn([
        (hp(0.0, -0.42, 0.025), 0.028 * hs, 0.032 * hs, hw),
        (hp(0.0, -0.46, 0.095), 0.016 * hs, 0.018 * hs, hw),
        (hp(0.0, -0.44, 0.155), 0.003 * hs, 0.003 * hs, hw),
    ], color=c_horn, tip_color=c_horn_d, n_sides=6, weights=hw)

    for sx in (-1.0, 1.0):
        # Armored brow ridge
        mb_scale.add_wedge(
            hp(sx * 0.105, -0.14, 0.105), (0.068 * hs, 0.165 * hs, 0.052 * hs),
            taper_top=(0.55, 0.65), color=c_dark, weights=hw,
            rot_euler=(math.radians(8), sx * math.radians(18), yaw_rad), smooth=False,
        )
        # Flared nostrils
        mb_scale.add_lobe(hp(sx * 0.052, -0.46, 0.008), (0.030 * hs, 0.044 * hs, 0.028 * hs), c_dark, hw, subdiv=1, smooth=True)
        # Blazing emissive dragon eyes
        mb_fire.add_lobe(hp(sx * 0.114, -0.15, 0.058), (0.030 * hs, 0.036 * hs, 0.024 * hs), e_col, hw, subdiv=2, smooth=True, ao_strength=0.02)

        # Style-specific iconic dragon horns!
        if style == "blue":
            # Noble lyre-curved swept pearl horns + fanned cheek ear-frills
            mb_wing.add_horn([
                (hp(sx * 0.095,  0.00, 0.12), 0.048 * hs, 0.048 * hs, hw),
                (hp(sx * 0.220,  0.18, 0.26), 0.038 * hs, 0.038 * hs, hw),
                (hp(sx * 0.280,  0.42, 0.36), 0.024 * hs, 0.024 * hs, hw),
                (hp(sx * 0.220,  0.60, 0.48), 0.003 * hs, 0.003 * hs, hw),
            ], color=c_horn, tip_color=c_horn_d, n_sides=8, weights=hw)
            # Sleek cheek crest frills (3 fanned spines)
            for fi, (fz, fy, fl) in enumerate(((0.02, 0.04, 0.22), (-0.03, 0.02, 0.18), (-0.08, -0.02, 0.14))):
                mb_wing.add_horn([
                    (hp(sx * 0.135, fy, fz), 0.024 * hs, 0.016 * hs, hw),
                    (hp(sx * (0.15 + fl), fy + fl * 0.85, fz + 0.02), 0.003 * hs, 0.003 * hs, hw),
                ], color=c_hi, tip_color=c_horn, n_sides=5, weights=hw)
        elif style == "red":
            # Fiery jagged obsidian curved horns + flaring skull crest fan + brow spikes!
            mb_wing.add_horn([
                (hp(sx * 0.095, -0.01, 0.12), 0.056 * hs, 0.056 * hs, hw),
                (hp(sx * 0.220,  0.14, 0.30), 0.042 * hs, 0.042 * hs, hw),
                (hp(sx * 0.310,  0.34, 0.44), 0.024 * hs, 0.024 * hs, hw),
                (hp(sx * 0.280,  0.48, 0.54), 0.003 * hs, 0.003 * hs, hw),
            ], color=c_horn, tip_color=c_horn_d, n_sides=8, weights=hw)
            # Forward-swept fierce brow spikes + flaring crest spikes
            mb_wing.add_horn([
                (hp(sx * 0.120, -0.10, 0.11), 0.026 * hs, 0.026 * hs, hw),
                (hp(sx * 0.200, -0.22, 0.20), 0.003 * hs, 0.003 * hs, hw),
            ], color=c_horn, tip_color=c_horn_d, n_sides=6, weights=hw)
            for cz_off, cx_off in ((0.16, 0.06), (0.07, 0.16), (-0.03, 0.16)):
                mb_wing.add_horn([
                    (hp(sx * cx_off, 0.05, cz_off), 0.026 * hs, 0.022 * hs, hw),
                    (hp(sx * (cx_off + 0.14), 0.24, cz_off + 0.14), 0.003 * hs, 0.003 * hs, hw),
                ], color=c_horn, tip_color=c_belly, n_sides=6, weights=hw)
        else:
            # Classic Elvarg / KBD heavy curved ivory horns + cheek spikes!
            tip_len = 0.46 if not (style == "elvarg" and sx < 0) else 0.38  # Battle-chipped right horn on Elvarg!
            mb_wing.add_horn([
                (hp(sx * 0.095,  0.00, 0.12), 0.054 * hs, 0.054 * hs, hw),
                (hp(sx * 0.215,  0.18, 0.28), 0.040 * hs, 0.040 * hs, hw),
                (hp(sx * 0.285,  0.38, 0.40), 0.022 * hs, 0.022 * hs, hw),
                (hp(sx * 0.265,  0.52, tip_len), 0.003 * hs, 0.003 * hs, hw),
            ], color=c_horn, tip_color=c_horn_d, n_sides=8, weights=hw)
            # Lower cheek horn
            mb_wing.add_horn([
                (hp(sx * 0.140, -0.02, -0.01), 0.030 * hs, 0.030 * hs, hw),
                (hp(sx * 0.255,  0.12,  0.01), 0.003 * hs, 0.003 * hs, hw),
            ], color=c_horn_d, tip_color=c_horn, n_sides=6, weights=hw)
            if crown_horns:
                # Extra royal inner crown horns for King Black Dragon's center head!
                mb_wing.add_horn([
                    (hp(sx * 0.052,  0.02, 0.14), 0.034 * hs, 0.034 * hs, hw),
                    (hp(sx * 0.095,  0.14, 0.34), 0.020 * hs, 0.020 * hs, hw),
                    (hp(sx * 0.075,  0.22, 0.48), 0.003 * hs, 0.003 * hs, hw),
                ], color=c_horn, tip_color="#C8A24A", n_sides=7, weights=hw)

        # Upper jaw razor fangs (3 per side)
        for fy, fl in ((-0.26, 0.058), (-0.36, 0.048), (-0.45, 0.042)):
            mb_wing.add_horn([
                (hp(sx * 0.072, fy, -0.062), 0.014 * hs, 0.014 * hs, hw),
                (hp(sx * 0.074, fy - 0.008, -0.062 - fl), 0.002 * hs, 0.002 * hs, hw),
            ], color=c_fang, tip_color=c_horn_d, n_sides=5, weights=hw, smooth=False)

    # Articulated Lower Jaw + crimson tongue/palate + lower fangs + chin spikes
    mb_scale.add_limb([
        (hp(0.0, -0.05, -0.105), 0.122 * hs, 0.068 * hs, jw),
        (hp(0.0, -0.24, -0.132), 0.094 * hs, 0.056 * hs, jw),
        (hp(0.0, -0.44, -0.132), 0.056 * hs, 0.040 * hs, jw),
    ], color=c_belly, ring_colors=[c_belly_d, c_belly], n_sides=10, smooth=True)
    mb_scale.add_wedge(
        hp(0.0, -0.24, -0.098), (0.115 * hs, 0.30 * hs, 0.026 * hs),
        color=c_mouth, weights=jw, rot_euler=(0.0, 0.0, yaw_rad), smooth=True,
    )
    for sx in (-1.0, 1.0):
        for fy in (-0.28, -0.39):
            mb_wing.add_horn([
                (hp(sx * 0.056, fy, -0.098), 0.012 * hs, 0.012 * hs, jw),
                (hp(sx * 0.056, fy - 0.006, -0.054), 0.002 * hs, 0.002 * hs, jw),
            ], color=c_fang, tip_color=c_fang, n_sides=5, weights=jw, smooth=False)
        mb_wing.add_horn([
            (hp(sx * 0.045, -0.26, -0.165), 0.016 * hs, 0.016 * hs, jw),
            (hp(sx * 0.065, -0.18, -0.225), 0.003 * hs, 0.003 * hs, jw),
        ], color=c_horn_d, tip_color=c_horn, n_sides=5, weights=jw)

    # Tucked Fire_Breath ember core inside throat (scales up dramatically during `attack`!)
    mb_fire.add_limb([
        (hp(0.0, -0.16, -0.075), 0.010 * hs, 0.010 * hs, fw),
        (hp(0.0, -0.20, -0.078), 0.020 * hs, 0.018 * hs, fw),
        (hp(0.0, -0.25, -0.082), 0.024 * hs, 0.022 * hs, fw),
        (hp(0.0, -0.29, -0.085), 0.007 * hs, 0.007 * hs, fw),
    ], color=pal["fire_mid"], ring_colors=[pal["fire_core"], pal["fire_mid"], pal["fire_tip"]], n_sides=8, smooth=True, ao_strength=0.02)


def _add_dragon_wings_legs_tail(
    mb_scale: HdosMeshBuilder,
    mb_wing: HdosMeshBuilder,
    s: float,
    pal: dict,
    wing_span_mult: float = 1.0,
    style: str = "elvarg",
):
    """
    Build muscular ribbed torso, overlapping belly plates, veined scalloped folding
    bat wings, 4 articulated clawed dragon legs grounded flush at Z=0.000,
    4-segment sinuous barbed whip tail, and beveled dorsal spine plates.
    """
    c_main = pal["scale"]
    c_hi = pal["scale_hi"]
    c_dark = pal["scale_d"]
    c_belly = pal["belly"]
    c_belly_d = pal["belly_d"]
    c_wing_in = pal["wing_in"]
    c_wing_out = pal["wing_out"]
    c_horn = pal["horn"]
    c_horn_d = pal["horn_d"]
    c_claw = pal["claw"]

    def body_col_fn(fc, ri, i, n):
        if fc.z < 0.72 * s and abs(fc.x) < 0.28 * s:
            return c_belly if (ri % 2 == 0) else c_belly_d
        if fc.z > 1.14 * s and abs(fc.x) < 0.18 * s:
            return c_dark
        if (ri + i) % 3 == 0:
            return c_hi
        return c_main

    # 1. Muscular Ribbed Torso (7 rings for broad dragon chest & tucked waist!)
    chest_rx = 0.44 if style == "kbd" else 0.39
    chest_rz = 0.38 if style == "kbd" else 0.35
    mb_scale.add_limb([
        ((0.0,  0.48 * s, 0.82 * s), 0.24 * s, 0.22 * s, {"Pelvis": 0.60, "Tail_1": 0.40}),
        ((0.0,  0.28 * s, 0.88 * s), 0.34 * s, 0.30 * s, {"Pelvis": 1.0}),
        ((0.0,  0.04 * s, 0.90 * s), 0.31 * s, 0.27 * s, {"Pelvis": 0.25, "Spine": 0.75}),
        ((0.0, -0.18 * s, 0.96 * s), 0.35 * s, 0.31 * s, {"Spine": 0.55, "Chest": 0.45}),
        ((0.0, -0.38 * s, 1.05 * s), chest_rx * s, chest_rz * s, {"Chest": 1.0}),
        ((0.0, -0.58 * s, 1.12 * s), (chest_rx * 0.86) * s, (chest_rz * 0.86) * s, {"Chest": 1.0}),
    ], color=c_main, n_sides=14, smooth=True, color_fn=body_col_fn)

    # Smooth overlapping armored belly scutes hugging underbelly & chest keel flush!
    belly_plates = [
        (0.28, 0.65, 0.22, 0.16, 0.055, {"Pelvis": 1.0}),
        (0.06, 0.66, 0.24, 0.17, 0.058, {"Spine": 1.0}),
        (-0.14, 0.69, 0.27, 0.18, 0.062, {"Spine": 0.45, "Chest": 0.55}),
        (-0.34, 0.74, 0.31, 0.18, 0.066, {"Chest": 1.0}),
        (-0.52, 0.84, 0.25, 0.16, 0.060, {"Chest": 1.0}),
    ]
    for idx, (py, pz, rx, ry, rz, bw_d) in enumerate(belly_plates):
        mb_scale.add_lobe(
            (0.0, py * s, pz * s), (rx * s, ry * s, rz * s),
            c_belly if idx % 2 == 0 else c_belly_d, bw_d, subdiv=2, smooth=True,
        )

    # Subtle muscular flank rib ridges & smooth deltoid shoulder muscles (zero boxy flaps!)
    for sx in (-1.0, 1.0):
        for ry, rz, b_w in ((-0.42, 1.06, {"Chest": 1.0}), (-0.24, 1.00, {"Chest": 0.6, "Spine": 0.4}), (-0.06, 0.94, {"Spine": 1.0})):
            mb_scale.add_lobe(
                (sx * (chest_rx * 0.82) * s, ry * s, rz * s),
                (0.058 * s, 0.095 * s, 0.145 * s), c_hi, b_w, subdiv=1, smooth=True,
            )

    # Style-specific organic dorsal/flank detail (battle scars for Elvarg, sleek shoulder scales for Blue, flame spikes for Red!)
    if style == "elvarg":
        for sy0, sz0, sy1, sz1, b_w in (
            (-0.46, 1.04, -0.26, 0.84, {"Chest": 1.0}),
            (-0.36, 1.12, -0.14, 0.92, {"Chest": 0.7, "Spine": 0.3}),
        ):
            mb_wing.add_limb([
                ((0.36 * s, sy0 * s, sz0 * s), 0.018 * s, 0.013 * s, b_w),
                ((0.39 * s, sy1 * s, sz1 * s), 0.013 * s, 0.010 * s, b_w),
            ], color="#8E4A44", n_sides=5, smooth=False)
        for sx in (-1.0, 1.0):
            # Sleek curved battle-scarred shoulder ridges hugging chest organically
            mb_scale.add_lobe((sx * 0.28 * s, -0.44 * s, 1.08 * s), (0.13 * s, 0.18 * s, 0.16 * s), c_dark, {"Chest": 1.0}, subdiv=2, smooth=True)
            mb_scale.add_lobe((sx * 0.25 * s,  0.26 * s, 0.94 * s), (0.12 * s, 0.16 * s, 0.14 * s), c_dark, {"Pelvis": 1.0}, subdiv=2, smooth=True)
    elif style == "blue":
        for sx in (-1.0, 1.0):
            mb_scale.add_lobe((sx * 0.27 * s, -0.42 * s, 1.08 * s), (0.12 * s, 0.17 * s, 0.15 * s), c_hi, {"Chest": 1.0}, subdiv=2, smooth=True)
            mb_scale.add_lobe((sx * 0.24 * s,  0.24 * s, 0.94 * s), (0.11 * s, 0.15 * s, 0.13 * s), c_hi, {"Pelvis": 1.0}, subdiv=2, smooth=True)
    elif style == "red":
        for sx in (-1.0, 1.0):
            mb_scale.add_lobe((sx * 0.28 * s, -0.42 * s, 1.08 * s), (0.13 * s, 0.18 * s, 0.15 * s), c_dark, {"Chest": 1.0}, subdiv=2, smooth=True)
            for spy, spz in ((-0.46, 1.24), (-0.18, 1.16), (0.24, 1.08)):
                mb_wing.add_horn([
                    ((sx * 0.24 * s, spy * s, spz * s), 0.028 * s, 0.028 * s, {"Chest": 1.0} if spy < -0.2 else {"Spine": 1.0}),
                    ((sx * 0.39 * s, (spy + 0.06) * s, (spz + 0.14) * s), 0.003 * s, 0.003 * s, {"Chest": 1.0} if spy < -0.2 else {"Spine": 1.0}),
                ], color=c_horn, tip_color=c_belly, n_sides=5, weights={"Chest": 1.0} if spy < -0.2 else {"Spine": 1.0}, smooth=False)

    # 2. Long Sinuous 4-Segment Spiked Whip Tail
    mb_scale.add_limb([
        ((0.0, 0.38 * s, 0.84 * s), 0.21 * s, 0.19 * s, {"Pelvis": 0.35, "Tail_1": 0.65}),
        ((0.0, 0.76 * s, 0.72 * s), 0.15 * s, 0.14 * s, {"Tail_1": 0.50, "Tail_2": 0.50}),
        ((0.0, 1.14 * s, 0.58 * s), 0.105 * s, 0.100 * s, {"Tail_2": 0.50, "Tail_3": 0.50}),
        ((0.0, 1.48 * s, 0.54 * s), 0.072 * s, 0.068 * s, {"Tail_3": 0.50, "Tail_4": 0.50}),
        ((0.0, 1.80 * s, 0.64 * s), 0.030 * s, 0.030 * s, {"Tail_4": 1.0}),
    ], color=c_main, ring_colors=[c_main, c_hi, c_main, c_dark], n_sides=10, smooth=True)

    # Tail tip weapon (style-specific spade / barbed blade / arrow fin)
    spade_w = 0.32 if style == "kbd" else (0.28 if style == "blue" else 0.26)
    mb_wing.add_wedge(
        (0.0, 1.86 * s, 0.67 * s), (spade_w * s, 0.38 * s, 0.050 * s),
        taper_top=(0.12, 0.12), color=c_dark if style != "red" else c_horn,
        weights={"Tail_4": 1.0}, rot_euler=(math.radians(34), 0.0, 0.0), smooth=False,
    )
    for sx in (-1.0, 1.0):
        mb_wing.add_horn([
            ((sx * 0.06 * s, 1.68 * s, 0.61 * s), 0.024 * s, 0.020 * s, {"Tail_4": 1.0}),
            ((sx * 0.18 * s, 1.78 * s, 0.66 * s), 0.003 * s, 0.003 * s, {"Tail_4": 1.0}),
        ], color=c_horn, tip_color=c_horn_d, n_sides=5, weights={"Tail_4": 1.0})

    # Beveled Dorsal Spine Plates along Chest -> Spine -> Pelvis -> Tail
    dorsal_pts = [
        (-0.46, 1.38, 0.24, {"Chest": 1.0}, 56),
        (-0.24, 1.32, 0.26, {"Chest": 0.6, "Spine": 0.4}, 62),
        (-0.02, 1.24, 0.24, {"Spine": 1.0}, 66),
        ( 0.22, 1.20, 0.22, {"Pelvis": 1.0}, 68),
        ( 0.52, 1.02, 0.19, {"Tail_1": 1.0}, 70),
        ( 0.86, 0.86, 0.17, {"Tail_2": 1.0}, 72),
        ( 1.22, 0.72, 0.15, {"Tail_3": 1.0}, 70),
        ( 1.54, 0.66, 0.13, {"Tail_4": 1.0}, 60),
    ]
    for py, pz, h_sp, wt_sp, tilt in dorsal_pts:
        col_sp = c_horn if style != "blue" else c_hi
        if style == "red":
            # Jagged flame dorsal spikes
            mb_wing.add_horn([
                ((0.0, py * s, (pz - 0.06) * s), 0.038 * s, 0.065 * s, wt_sp),
                ((0.0, (py + 0.08) * s, (pz + h_sp * 0.88) * s), 0.004 * s, 0.004 * s, wt_sp),
            ], color=c_horn, tip_color=c_belly, n_sides=6, weights=wt_sp, smooth=False)
        else:
            mb_wing.add_wedge(
                (0.0, py * s, pz * s), (0.048 * s, 0.115 * s, h_sp * s),
                taper_top=(0.10, 0.14), color=col_sp, weights=wt_sp,
                rot_euler=(math.radians(tilt), 0.0, 0.0), smooth=False,
            )

    # 3. Veined Folding Scalloped Bat Wings (Leading arm spar + wrist thumb-claw + 3 finger ribs + 4 scalloped webs!)
    ws = wing_span_mult * s
    for side, sx in (("L", 1.0), ("R", -1.0)):
        wu, wm, wt = f"Wing_{side}_Upper", f"Wing_{side}_Mid", f"Wing_{side}_Tip"
        p_sh   = (sx * 0.26 * s,  -0.34 * s, 1.18 * s)
        p_elb  = (sx * 0.78 * ws, -0.18 * s, 1.72 * s)
        p_wri  = (sx * 1.34 * ws, -0.02 * s, 2.08 * s)
        p_tip  = (sx * 1.80 * ws,  0.24 * s, 1.66 * s)
        p_f1   = (sx * 1.60 * ws,  0.36 * s, 1.08 * s)
        p_f2   = (sx * 1.14 * ws,  0.34 * s, 0.94 * s)
        p_f3   = (sx * 0.66 * ws,  0.24 * s, 0.92 * s)
        p_body = (sx * 0.28 * s,   0.10 * s, 0.98 * s)
        # Concave bat-wing scalloped mid-points
        p_sc1 = (sx * 1.62 * ws, 0.28 * s, 1.40 * s)
        p_sc2 = (sx * 1.32 * ws, 0.30 * s, 1.14 * s)
        p_sc3 = (sx * 0.88 * ws, 0.24 * s, 1.10 * s)
        p_sc4 = (sx * 0.45 * ws, 0.16 * s, 1.06 * s)

        # Muscular scaled leading wing arm spar
        mb_scale.add_limb([
            (p_sh,  0.078 * s, 0.074 * s, {"Chest": 0.35, wu: 0.65}),
            (p_elb, 0.060 * s, 0.058 * s, {wu: 0.50, wm: 0.50}),
            (p_wri, 0.048 * s, 0.046 * s, {wm: 0.50, wt: 0.50}),
            (p_tip, 0.018 * s, 0.018 * s, {wt: 1.0}),
        ], color=c_dark, n_sides=10, smooth=True)

        # Wicked curved wing-wrist thumb claw!
        mb_wing.add_horn([
            (p_wri, 0.032 * s, 0.032 * s, {wm: 0.5, wt: 0.5}),
            ((sx * 1.38 * ws, -0.18 * s, 2.24 * s), 0.016 * s, 0.016 * s, {wm: 0.5, wt: 0.5}),
            ((sx * 1.35 * ws, -0.28 * s, 2.28 * s), 0.003 * s, 0.003 * s, {wm: 0.5, wt: 0.5}),
        ], color=c_horn, tip_color=c_claw, n_sides=6, weights={wm: 0.5, wt: 0.5})

        # Veined finger struts radiating from wrist + wing-tip spurs
        for p_end, w_end in ((p_f1, {wt: 0.7, wm: 0.3}), (p_f2, {wm: 0.8, wu: 0.2}), (p_f3, {wu: 0.7, wm: 0.3})):
            mb_wing.add_limb([
                (p_wri, 0.025 * s, 0.025 * s, {wm: 0.5, wt: 0.5}),
                (p_end, 0.010 * s, 0.010 * s, w_end),
            ], color=c_dark, n_sides=6, smooth=True)
            mb_wing.add_horn([
                (p_end, 0.014 * s, 0.014 * s, w_end),
                ((p_end[0] + sx * 0.06 * s, p_end[1] + 0.05 * s, p_end[2] - 0.10 * s), 0.003 * s, 0.003 * s, w_end),
            ], color=c_claw, tip_color=c_horn_d, n_sides=5, weights=w_end, smooth=False)

        # Veined secondary rib from elbow to inner membrane
        mb_wing.add_limb([
            (p_elb, 0.020 * s, 0.020 * s, {wu: 0.5, wm: 0.5}),
            (p_f3,  0.010 * s, 0.010 * s, {wu: 0.7, wm: 0.3}),
        ], color=c_dark, n_sides=5, smooth=True)
        mb_wing.add_limb([
            (p_elb, 0.018 * s, 0.018 * s, {wu: 0.5, wm: 0.5}),
            (p_f2,  0.009 * s, 0.009 * s, {wm: 0.8, wu: 0.2}),
        ], color=c_dark, n_sides=5, smooth=True)

        # 4 Scalloped leathery bat-wing membrane panels
        panels = [
            [(p_sh, {"Chest": 0.4, wu: 0.6}), (p_elb, {wu: 0.5, wm: 0.5}), (p_f3, {wu: 0.7, wm: 0.3}), (p_sc4, {wu: 0.6, "Chest": 0.4}), (p_body, {"Chest": 0.6, wu: 0.4})],
            [(p_elb, {wu: 0.5, wm: 0.5}), (p_wri, {wm: 0.5, wt: 0.5}), (p_f2, {wm: 0.8, wu: 0.2}), (p_sc3, {wu: 0.5, wm: 0.5}), (p_f3, {wu: 0.7, wm: 0.3})],
            [(p_wri, {wm: 0.5, wt: 0.5}), (p_f1, {wt: 0.7, wm: 0.3}), (p_sc2, {wm: 0.6, wt: 0.4}), (p_f2, {wm: 0.8, wu: 0.2})],
            [(p_wri, {wm: 0.5, wt: 0.5}), (p_tip, {wt: 1.0}), (p_sc1, {wt: 0.8, wm: 0.2}), (p_f1, {wt: 0.7, wm: 0.3})],
        ]
        for pts_w in panels:
            mb_wing.add_thick_sheet(
                pts_w, thickness=0.024 * s, normal_hint=(0.0, -0.7, -0.7),
                color_front=c_wing_in, color_back=c_wing_out, smooth=True,
            )

    # 4. Four Articulated Muscular Clawed Dragon Legs grounded flat at Z = 0.000!
    leg_defs = [
        ("FL",  1.0, ( 0.24 * s, -0.44 * s, 0.90 * s), ( 0.36 * s, -0.44 * s, 0.72 * s), ( 0.40 * s, -0.38 * s, 0.46 * s), ( 0.39 * s, -0.50 * s, 0.11 * s), "Chest"),
        ("FR", -1.0, (-0.24 * s, -0.44 * s, 0.90 * s), (-0.36 * s, -0.44 * s, 0.72 * s), (-0.40 * s, -0.38 * s, 0.46 * s), (-0.39 * s, -0.50 * s, 0.11 * s), "Chest"),
        ("BL",  1.0, ( 0.22 * s,  0.30 * s, 0.86 * s), ( 0.35 * s,  0.36 * s, 0.68 * s), ( 0.40 * s,  0.46 * s, 0.46 * s), ( 0.37 * s,  0.34 * s, 0.11 * s), "Pelvis"),
        ("BR", -1.0, (-0.22 * s,  0.30 * s, 0.86 * s), (-0.35 * s,  0.36 * s, 0.68 * s), (-0.40 * s,  0.46 * s, 0.46 * s), (-0.37 * s,  0.34 * s, 0.11 * s), "Pelvis"),
    ]
    for tag, sx, p_root, p_mid_u, p_knee, p_ank, parent_b in leg_defs:
        lu, ll, lf = f"Leg_{tag}_U", f"Leg_{tag}_L", f"Foot_{tag}"
        p_mid_l = ((p_knee[0] + p_ank[0]) * 0.5, (p_knee[1] + p_ank[1]) * 0.5, (p_knee[2] + p_ank[2]) * 0.5)
        mb_scale.add_limb([
            (p_root,  0.180 * s, 0.205 * s, {parent_b: 0.60, lu: 0.40}),
            (p_mid_u, 0.148 * s, 0.164 * s, {parent_b: 0.18, lu: 0.82}),
            (p_knee,  0.110 * s, 0.116 * s, {lu: 0.50, ll: 0.50}),
            (p_mid_l, 0.094 * s, 0.098 * s, {ll: 0.82, lf: 0.18}),
            (p_ank,   0.084 * s, 0.088 * s, {ll: 0.35, lf: 0.65}),
        ], color=c_main, ring_colors=[c_main, c_hi, c_dark, c_dark], n_sides=12, smooth=True)
        # Armored dragon leg knee-spur & contoured muscular thigh scales (for single-head dragons)
        if style != "kbd":
            mb_scale.add_lobe(
                (p_mid_u[0] + sx * 0.04 * s, p_mid_u[1], p_mid_u[2]), (0.095 * s, 0.115 * s, 0.135 * s),
                c_dark, {lu: 1.0}, subdiv=2, smooth=True,
            )
            mb_wing.add_horn([
                ((p_knee[0] + sx * 0.06 * s, p_knee[1] + 0.06 * s, p_knee[2]), 0.024 * s, 0.024 * s, {lu: 0.5, ll: 0.5}),
                ((p_knee[0] + sx * 0.13 * s, p_knee[1] + 0.14 * s, p_knee[2] + 0.06 * s), 0.003 * s, 0.003 * s, {lu: 0.5, ll: 0.5}),
            ], color=c_horn_d, tip_color=c_horn, n_sides=5, weights={lu: 0.5, ll: 0.5}, smooth=False)

        # Flat-bottomed reptilian foot pad flush at Z = 0.000
        fw = {lf: 1.0}
        fx, fy = p_ank[0], p_ank[1] - 0.04 * s
        mb_scale.add_loft([
            {"c": (fx, fy, 0.000),      "rx": 0.118 * s, "ry": 0.135 * s, "n": 10, "w": fw},
            {"c": (fx, fy, 0.068 * s),  "rx": 0.112 * s, "ry": 0.128 * s, "n": 10, "w": fw},
            {"c": (fx, fy, 0.110 * s),  "rx": 0.076 * s, "ry": 0.084 * s, "n": 10, "w": fw},
        ], color=c_dark, cap_bottom=True, cap_top=True, smooth=True)

        # 3 Splayed clawed dragon toes resting cleanly at Z >= 0.003
        for ang in (-30.0, 0.0, 30.0):
            rad = math.radians(ang)
            tx = fx + math.sin(rad) * 0.18 * s
            ty = fy - math.cos(rad) * 0.20 * s
            mb_scale.add_limb([
                ((fx, fy, 0.056 * s), 0.036 * s, 0.034 * s, fw),
                ((tx, ty, 0.036 * s), 0.026 * s, 0.026 * s, fw),
            ], color=c_main, n_sides=7, smooth=True)
            mb_wing.add_horn([
                ((tx, ty, 0.036 * s), 0.022 * s, 0.022 * s, fw),
                ((tx + math.sin(rad) * 0.085 * s, ty - math.cos(rad) * 0.095 * s, 0.006 * s), 0.003 * s, 0.003 * s, fw),
            ], color=c_claw, tip_color=c_horn_d, n_sides=5, weights=fw, smooth=False)
        # Rear heel spur
        mb_wing.add_horn([
            ((fx, fy + 0.10 * s, 0.055 * s), 0.022 * s, 0.022 * s, fw),
            ((fx, fy + 0.20 * s, 0.022 * s), 0.003 * s, 0.003 * s, fw),
        ], color=c_claw, tip_color=c_horn_d, n_sides=5, weights=fw, smooth=False)


# ==============================================================================
# 1. KING BLACK DRAGON (4,500-6,500 tris — Colossal 3-Headed Obsidian Dragon!)
# ==============================================================================
def build_king_black_dragon_glb():
    clear_scene()
    s = 1.18
    bones = [
        ("Root",         (0.0,  0.00, 0.00),         (0.0,  0.00, 0.20 * s),     None,           None),
        ("Pelvis",       (0.0,  0.26 * s, 0.86 * s), (0.0,  0.02 * s, 0.90 * s), "Root",         None),
        ("Spine",        (0.0,  0.02 * s, 0.90 * s), (0.0, -0.26 * s, 0.98 * s), "Pelvis",       None),
        ("Chest",        (0.0, -0.26 * s, 0.98 * s), (0.0, -0.58 * s, 1.12 * s), "Spine",        None),
        # THREE INDEPENDENT 2-SEGMENT SINUOUS NECKS, HEADS, JAWS & FIRE CORES!
        ("Neck_C1",      ( 0.00,     -0.58 * s, 1.14 * s), ( 0.00,     -0.76 * s, 1.48 * s), "Chest",   None),
        ("Neck_C2",      ( 0.00,     -0.76 * s, 1.48 * s), ( 0.00,     -0.94 * s, 1.84 * s), "Neck_C1", None),
        ("Head_C",       ( 0.00,     -0.94 * s, 1.84 * s), ( 0.00,     -1.46 * s, 1.78 * s), "Neck_C2", None),
        ("Jaw_C",        ( 0.00,     -1.00 * s, 1.72 * s), ( 0.00,     -1.40 * s, 1.66 * s), "Head_C",  None),
        ("Fire_C",       ( 0.00,     -1.10 * s, 1.75 * s), ( 0.00,     -1.20 * s, 1.74 * s), "Head_C",  None),

        ("Neck_L1",      ( 0.24 * s, -0.54 * s, 1.10 * s), ( 0.48 * s, -0.72 * s, 1.38 * s), "Chest",   None),
        ("Neck_L2",      ( 0.48 * s, -0.72 * s, 1.38 * s), ( 0.68 * s, -0.88 * s, 1.62 * s), "Neck_L1", None),
        ("Head_L",       ( 0.68 * s, -0.88 * s, 1.62 * s), ( 0.86 * s, -1.34 * s, 1.56 * s), "Neck_L2", None),
        ("Jaw_L",        ( 0.72 * s, -0.96 * s, 1.50 * s), ( 0.86 * s, -1.30 * s, 1.44 * s), "Head_L",  None),
        ("Fire_L",       ( 0.75 * s, -1.04 * s, 1.54 * s), ( 0.80 * s, -1.14 * s, 1.53 * s), "Head_L",  None),

        ("Neck_R1",      (-0.24 * s, -0.54 * s, 1.10 * s), (-0.48 * s, -0.72 * s, 1.38 * s), "Chest",   None),
        ("Neck_R2",      (-0.48 * s, -0.72 * s, 1.38 * s), (-0.68 * s, -0.88 * s, 1.62 * s), "Neck_R1", None),
        ("Head_R",       (-0.68 * s, -0.88 * s, 1.62 * s), (-0.86 * s, -1.34 * s, 1.56 * s), "Neck_R2", None),
        ("Jaw_R",        (-0.72 * s, -0.96 * s, 1.50 * s), (-0.86 * s, -1.30 * s, 1.44 * s), "Head_R",  None),
        ("Fire_R",       (-0.75 * s, -1.04 * s, 1.54 * s), (-0.80 * s, -1.14 * s, 1.53 * s), "Head_R",  None),

        # 4-Segment Barbed Whip Tail
        ("Tail_1",       (0.0, 0.38 * s, 0.84 * s), (0.0, 0.76 * s, 0.72 * s), "Pelvis", None),
        ("Tail_2",       (0.0, 0.76 * s, 0.72 * s), (0.0, 1.14 * s, 0.58 * s), "Tail_1", None),
        ("Tail_3",       (0.0, 1.14 * s, 0.58 * s), (0.0, 1.48 * s, 0.54 * s), "Tail_2", None),
        ("Tail_4",       (0.0, 1.48 * s, 0.54 * s), (0.0, 1.82 * s, 0.64 * s), "Tail_3", None),

        # Colossal Veined Bat Wings
        ("Wing_L_Upper", ( 0.26 * s, -0.34 * s, 1.18 * s), ( 0.84 * s, -0.18 * s, 1.72 * s), "Chest",        None),
        ("Wing_L_Mid",   ( 0.84 * s, -0.18 * s, 1.72 * s), ( 1.45 * s, -0.02 * s, 2.08 * s), "Wing_L_Upper", None),
        ("Wing_L_Tip",   ( 1.45 * s, -0.02 * s, 2.08 * s), ( 1.94 * s,  0.24 * s, 1.66 * s), "Wing_L_Mid",   None),
        ("Wing_R_Upper", (-0.26 * s, -0.34 * s, 1.18 * s), (-0.84 * s, -0.18 * s, 1.72 * s), "Chest",        None),
        ("Wing_R_Mid",   (-0.84 * s, -0.18 * s, 1.72 * s), (-1.45 * s, -0.02 * s, 2.08 * s), "Wing_R_Upper", None),
        ("Wing_R_Tip",   (-1.45 * s, -0.02 * s, 2.08 * s), (-1.94 * s,  0.24 * s, 1.66 * s), "Wing_R_Mid",   None),

        # 4 Articulated Clawed Dragon Legs
        ("Leg_FL_U",     ( 0.30 * s, -0.44 * s, 0.90 * s), ( 0.40 * s, -0.38 * s, 0.46 * s), "Chest",    None),
        ("Leg_FL_L",     ( 0.40 * s, -0.38 * s, 0.46 * s), ( 0.39 * s, -0.50 * s, 0.11 * s), "Leg_FL_U", None),
        ("Foot_FL",      ( 0.39 * s, -0.50 * s, 0.11 * s), ( 0.40 * s, -0.68 * s, 0.02 * s), "Leg_FL_L", None),

        ("Leg_FR_U",     (-0.30 * s, -0.44 * s, 0.90 * s), (-0.40 * s, -0.38 * s, 0.46 * s), "Chest",    None),
        ("Leg_FR_L",     (-0.40 * s, -0.38 * s, 0.46 * s), (-0.39 * s, -0.50 * s, 0.11 * s), "Leg_FR_U", None),
        ("Foot_FR",      (-0.39 * s, -0.50 * s, 0.11 * s), (-0.40 * s, -0.68 * s, 0.02 * s), "Leg_FR_L", None),

        ("Leg_BL_U",     ( 0.28 * s,  0.30 * s, 0.86 * s), ( 0.40 * s,  0.46 * s, 0.46 * s), "Pelvis",   None),
        ("Leg_BL_L",     ( 0.40 * s,  0.46 * s, 0.46 * s), ( 0.37 * s,  0.34 * s, 0.11 * s), "Leg_BL_U", None),
        ("Foot_BL",      ( 0.37 * s,  0.34 * s, 0.11 * s), ( 0.38 * s,  0.14 * s, 0.02 * s), "Leg_BL_L", None),

        ("Leg_BR_U",     (-0.28 * s,  0.30 * s, 0.86 * s), (-0.40 * s,  0.46 * s, 0.46 * s), "Pelvis",   None),
        ("Leg_BR_L",     (-0.40 * s,  0.46 * s, 0.46 * s), (-0.37 * s,  0.34 * s, 0.11 * s), "Leg_BR_U", None),
        ("Foot_BR",      (-0.37 * s,  0.34 * s, 0.11 * s), (-0.38 * s,  0.14 * s, 0.02 * s), "Leg_BR_L", None),
    ]
    arm_obj = create_armature("KBDRig", bones)
    mb_scale = HdosMeshBuilder("KBD_ObsidianScales")
    mb_wing = HdosMeshBuilder("KBD_HornsWings")
    mb_fire = HdosMeshBuilder("KBD_TriFireEyes")

    pal = {
        "scale": "#1B1F27", "scale_hi": "#303644", "scale_d": "#101218",
        "belly": "#6C2A22", "belly_d": "#4A1A16",
        "wing_in": "#86161E", "wing_out": "#3E0A10",
        "horn": "#E8DCC2", "horn_d": "#7E6D50", "claw": "#1A1818",
        "eye": "#FFB018", "fire_core": "#FFF06C", "fire_mid": "#FF8414", "fire_tip": "#DC240A",
    }

    _add_dragon_wings_legs_tail(mb_scale, mb_wing, s=s, pal=pal, wing_span_mult=1.08, style="kbd")

    # Three distinct sinuous armored necks + crowned center head & flanking venomous/frost heads!
    head_configs = [
        ("Neck_C1", "Neck_C2", "Head_C", "Jaw_C", "Fire_C",
         (0.0, -0.56 * s, 1.14 * s), (0.0, -0.74 * s, 1.46 * s), (0.0, -0.92 * s, 1.82 * s),
         0.0, 1.04, "#FFB418", True),
        ("Neck_L1", "Neck_L2", "Head_L", "Jaw_L", "Fire_L",
         (0.24 * s, -0.52 * s, 1.10 * s), (0.46 * s, -0.70 * s, 1.36 * s), (0.68 * s, -0.88 * s, 1.62 * s),
         0.36, 0.88, "#56FF48", False),
        ("Neck_R1", "Neck_R2", "Head_R", "Jaw_R", "Fire_R",
         (-0.24 * s, -0.52 * s, 1.10 * s), (-0.46 * s, -0.70 * s, 1.36 * s), (-0.68 * s, -0.88 * s, 1.62 * s),
         -0.36, 0.88, "#58F2FF", False),
    ]
    for n1, n2, hb, jb, fb, p0, p1, p2, yaw, hs_m, e_hex, is_crown in head_configs:
        p01 = tuple((p0[k] + p1[k]) * 0.5 for k in range(3))
        p12 = tuple((p1[k] + p2[k]) * 0.5 for k in range(3))
        mb_scale.add_limb([
            (p0,  0.175 * s * hs_m, 0.175 * s * hs_m, {"Chest": 0.45, n1: 0.55}),
            (p01, 0.155 * s * hs_m, 0.160 * s * hs_m, {n1: 0.85, n2: 0.15}),
            (p1,  0.145 * s * hs_m, 0.152 * s * hs_m, {n1: 0.45, n2: 0.55}),
            (p12, 0.138 * s * hs_m, 0.144 * s * hs_m, {n2: 0.80, hb: 0.20}),
            (p2,  0.132 * s * hs_m, 0.138 * s * hs_m, {n2: 0.25, hb: 0.75}),
        ], color=pal["scale"], ring_colors=[pal["scale"], pal["scale_hi"], pal["scale"], pal["scale_d"]], n_sides=10, smooth=True)
        # Neck dorsal ivory spines
        for sp_p, sp_w in ((p01, {n1: 1.0}), (p12, {n2: 1.0})):
            mb_wing.add_wedge(
                (sp_p[0], sp_p[1] + 0.08 * s * hs_m, sp_p[2] + 0.12 * s * hs_m),
                (0.036 * s * hs_m, 0.085 * s * hs_m, 0.16 * s * hs_m),
                taper_top=(0.12, 0.14), color=pal["horn"], weights=sp_w,
                rot_euler=(math.radians(46), 0.0, yaw), smooth=False,
            )
        _add_dragon_head_sculpt(
            mb_scale, mb_wing, mb_fire, p_head=p2, head_b=hb, jaw_b=jb, fire_b=fb,
            s=s, h_scale=hs_m, yaw_rad=yaw, pal=pal, style="kbd", eye_hex=e_hex, crown_horns=is_crown,
        )

    mb_scale.finalize(make_hdos_material("HDOS_KBD_Scales", pbr="scales"), arm_obj)
    mb_wing.finalize(make_hdos_material("HDOS_KBD_HornsWings", pbr="matte"), arm_obj)
    mb_fire.finalize(make_hdos_material("HDOS_KBD_FireEyes", pbr="emissive", emissive_hex="#FF8214", emissive_strength=1.30), arm_obj)

    f_rest = {"Fire_C": (1, 1, 1), "Fire_L": (1, 1, 1), "Fire_R": (1, 1, 1)}
    # 1. Idle (72f): hypnotic 3-head asynchronous weaving, breathing chest & rhythmic wing/tail motion!
    i0 = {
        "Chest": (2, 0, 0),
        "Neck_C1": (4, 0, 5), "Neck_C2": (-4, 0, 6), "Head_C": (3, 0, 5), "Jaw_C": (6, 0, 0),
        "Neck_L1": (-6, 0, 14), "Neck_L2": (6, 0, 10), "Head_L": (4, 0, 8), "Jaw_L": (10, 0, 0),
        "Neck_R1": (8, 0, -10), "Neck_R2": (-6, 0, -12), "Head_R": (-4, 0, -10), "Jaw_R": (4, 0, 0),
        "Wing_L_Upper": (0, -8, -10), "Wing_L_Mid": (0, 8, -6),
        "Wing_R_Upper": (0,  8,  10), "Wing_R_Mid": (0, -8,  6),
        "Tail_1": (0, 0, 12), "Tail_2": (0, 0, 16), "Tail_3": (0, 0, -14), "Tail_4": (0, 0, -18),
    }
    i1 = {
        "Chest": (-4, 0, 0),
        "Neck_C1": (-6, 0, -5), "Neck_C2": (6, 0, -8), "Head_C": (-3, 0, -7), "Jaw_C": (14, 0, 0),
        "Neck_L1": (10, 0, -8), "Neck_L2": (-6, 0, -8), "Head_L": (-4, 0, -6), "Jaw_L": (4, 0, 0),
        "Neck_R1": (-8, 0, 14), "Neck_R2": (8, 0, 10), "Head_R": (6, 0, 8), "Jaw_R": (12, 0, 0),
        "Wing_L_Upper": (0, 12, 10), "Wing_L_Mid": (0, -8, 8),
        "Wing_R_Upper": (0, -12, -10), "Wing_R_Mid": (0, 8, -8),
        "Tail_1": (0, 0, -12), "Tail_2": (0, 0, -16), "Tail_3": (0, 0, 14), "Tail_4": (0, 0, 18),
    }
    author_action(arm_obj, "idle", 72, [
        (0,  i0, {"Pelvis": (0, 0, -0.02 * s)}, f_rest),
        (36, i1, {"Pelvis": (0, 0,  0.04 * s)}, f_rest),
        (72, i0, {"Pelvis": (0, 0, -0.02 * s)}, f_rest),
    ])

    # 2. Walk (42f): heavy 4-legged winged prowl with counter-weaving 3 heads
    wa = {
        "Pelvis": (2, 4, 6), "Spine": (2, -3, -6), "Chest": (2, -3, -4),
        "Neck_C1": (5, 0, 6), "Neck_L1": (-4, 0, 12), "Neck_R1": (6, 0, -8),
        "Leg_FL_U": quad_leg(26), "Leg_FL_L": quad_leg(-12), "Leg_BR_U": quad_leg(24), "Leg_BR_L": quad_leg(-14),
        "Leg_FR_U": quad_leg(-22), "Leg_FR_L": quad_leg(-26), "Leg_BL_U": quad_leg(-20), "Leg_BL_L": quad_leg(-24),
        "Wing_L_Upper": (8, -14, -16), "Wing_L_Mid": (0, 16, -10),
        "Wing_R_Upper": (8,  14,  16), "Wing_R_Mid": (0, -16,  10),
        "Tail_1": (0, 0, -16), "Tail_2": (0, 0, 14), "Tail_3": (0, 0, 18),
    }
    wb = {
        "Pelvis": (2, -4, -6), "Spine": (2, 3, 6), "Chest": (2, 3, 4),
        "Neck_C1": (5, 0, -6), "Neck_L1": (6, 0, -8), "Neck_R1": (-4, 0, 12),
        "Leg_FR_U": quad_leg(26), "Leg_FR_L": quad_leg(-12), "Leg_BL_U": quad_leg(24), "Leg_BL_L": quad_leg(-14),
        "Leg_FL_U": quad_leg(-22), "Leg_FL_L": quad_leg(-26), "Leg_BR_U": quad_leg(-20), "Leg_BR_L": quad_leg(-24),
        "Wing_L_Upper": (4, -6, -10), "Wing_L_Mid": (0, 10, -8),
        "Wing_R_Upper": (4,  6,  10), "Wing_R_Mid": (0, -10,  8),
        "Tail_1": (0, 0, 16), "Tail_2": (0, 0, -14), "Tail_3": (0, 0, -18),
    }
    author_action(arm_obj, "walk", 42, [
        (0,  wa, {"Pelvis": (0, 0, -0.03 * s)}, f_rest),
        (11, {"Pelvis": (0, 0, 0), "Wing_L_Upper": (6, -10, -13), "Wing_R_Upper": (6, 10, 13)}, {"Pelvis": (0, 0, 0.04 * s)}, f_rest),
        (21, wb, {"Pelvis": (0, 0, -0.03 * s)}, f_rest),
        (32, {"Pelvis": (0, 0, 0), "Wing_L_Upper": (6, -10, -13), "Wing_R_Upper": (6, 10, 13)}, {"Pelvis": (0, 0, 0.04 * s)}, f_rest),
        (42, wa, {"Pelvis": (0, 0, -0.03 * s)}, f_rest),
    ])

    # 3. Attack (36f): iconic 3-head fiery barrage!
    a_in = {
        "Spine": (-12, 0, 0), "Chest": (-14, 0, 0),
        "Neck_C1": (-24, 0, 0), "Neck_C2": (-14, 0, 0), "Jaw_C": (22, 0, 0),
        "Neck_L1": (-20, 0, 18), "Neck_L2": (-12, 0, 12), "Jaw_L": (22, 0, 0),
        "Neck_R1": (-20, 0, -18), "Neck_R2": (-12, 0, -12), "Jaw_R": (22, 0, 0),
        "Wing_L_Upper": (-10, 28, 22), "Wing_L_Mid": (0, -14, 14),
        "Wing_R_Upper": (-10, -28, -22), "Wing_R_Mid": (0, 14, -14),
        "Leg_FL_U": quad_leg(-18), "Leg_FR_U": quad_leg(-18),
    }
    a_roar = {
        "Spine": (6, 0, 0), "Chest": (8, 0, 0),
        "Neck_C1": (10, 0, 0), "Neck_C2": (6, 0, 0), "Head_C": (-8, 0, 0), "Jaw_C": (48, 0, 0),
        "Neck_L1": (10, 0, -8), "Neck_L2": (6, 0, -6), "Head_L": (-6, 0, 0), "Jaw_L": (46, 0, 0),
        "Neck_R1": (10, 0, 8), "Neck_R2": (6, 0, 6), "Head_R": (-6, 0, 0), "Jaw_R": (46, 0, 0),
        "Wing_L_Upper": (14, -22, -22), "Wing_L_Mid": (0, 16, -12),
        "Wing_R_Upper": (14,  22,  22), "Wing_R_Mid": (0, -16,  12),
        "Leg_FL_U": quad_leg(22), "Leg_FR_U": quad_leg(22),
    }
    f_blast = {"Fire_C": (7.5, 16.0, 7.5), "Fire_L": (6.5, 14.0, 6.5), "Fire_R": (6.5, 14.0, 6.5)}
    author_action(arm_obj, "attack", 36, [
        (0,  i0,     {"Pelvis": (0, 0, 0)},              f_rest),
        (10, a_in,   {"Pelvis": (0, 0.16 * s, 0.12 * s)}, f_rest),
        (15, a_roar, {"Pelvis": (0, -0.22 * s, -0.06 * s)}, f_blast),
        (24, a_roar, {"Pelvis": (0, -0.18 * s, -0.04 * s)}, f_blast),
        (28, a_roar, {"Pelvis": (0, -0.10 * s, -0.02 * s)}, f_rest),
        (36, i0,     {"Pelvis": (0, 0, 0)},              f_rest),
    ])

    # 4. Death (54f): dramatic 3-head death roar & sprawling wing collapse
    d_sprawl = {
        "Pelvis": (10, 18, 0), "Spine": (12, 10, 0), "Chest": (14, 6, 0),
        "Neck_C1": (50, 10, 18), "Neck_C2": (30, 8, 16), "Jaw_C": (28, 0, 0),
        "Neck_L1": (44, 14, 28), "Neck_L2": (24, 10, 22), "Jaw_L": (24, 0, 0),
        "Neck_R1": (48, -14, -24), "Neck_R2": (26, -10, -20), "Jaw_R": (26, 0, 0),
        "Wing_L_Upper": (14, -52, -26), "Wing_L_Mid": (0, 32, -16),
        "Wing_R_Upper": (14,  52,  26), "Wing_R_Mid": (0, -32,  16),
        "Leg_FL_U": quad_leg(58, -36), "Leg_FR_U": quad_leg(54, 38),
        "Leg_BL_U": quad_leg(-48, -30), "Leg_BR_U": quad_leg(-46, 32),
    }
    author_action(arm_obj, "death", 54, [
        (0,  i0,       {"Pelvis": (0, 0, 0)},         f_rest),
        (14, a_in,     {"Pelvis": (0, 0.08 * s, 0.08 * s)}, f_rest),
        (34, d_sprawl, {"Pelvis": (0, 0.00, -0.58 * s)}, f_rest),
        (54, d_sprawl, {"Pelvis": (0, 0.00, -0.58 * s)}, f_rest),
    ])

    out = NPC_OUT_DIR / "king_black_dragon.glb"
    export_glb(out)
    return out


# ==============================================================================
# 2, 3, 4. SINGLE-HEAD ICONIC DRAGONS (Elvarg, Blue Dragon, Red Dragon)
# ==============================================================================
def _build_single_dragon_glb(
    out_name: str,
    rig_name: str,
    mat_prefix: str,
    s: float,
    pal: dict,
    style: str,
    wing_span_mult: float = 1.0,
    emissive_hex: str = "#FF8C14",
):
    clear_scene()
    bones = [
        ("Root",         (0.0,  0.00, 0.00),         (0.0,  0.00, 0.18 * s),     None,           None),
        ("Pelvis",       (0.0,  0.26 * s, 0.86 * s), (0.0,  0.04 * s, 0.90 * s), "Root",         None),
        ("Spine",        (0.0,  0.04 * s, 0.90 * s), (0.0, -0.24 * s, 0.96 * s), "Pelvis",       None),
        ("Chest",        (0.0, -0.24 * s, 0.96 * s), (0.0, -0.58 * s, 1.08 * s), "Spine",        None),
        ("Neck_1",       (0.0, -0.58 * s, 1.08 * s), (0.0, -0.78 * s, 1.40 * s), "Chest",        None),
        ("Neck_2",       (0.0, -0.78 * s, 1.40 * s), (0.0, -0.94 * s, 1.74 * s), "Neck_1",       None),
        ("Head",         (0.0, -0.94 * s, 1.74 * s), (0.0, -1.42 * s, 1.68 * s), "Neck_2",       None),
        ("Jaw",          (0.0, -1.00 * s, 1.62 * s), (0.0, -1.38 * s, 1.56 * s), "Head",         None),
        ("Fire_Breath",  (0.0, -1.10 * s, 1.65 * s), (0.0, -1.20 * s, 1.64 * s), "Head",         None),

        ("Tail_1",       (0.0, 0.38 * s, 0.84 * s), (0.0, 0.76 * s, 0.72 * s), "Pelvis", None),
        ("Tail_2",       (0.0, 0.76 * s, 0.72 * s), (0.0, 1.14 * s, 0.58 * s), "Tail_1", None),
        ("Tail_3",       (0.0, 1.14 * s, 0.58 * s), (0.0, 1.48 * s, 0.54 * s), "Tail_2", None),
        ("Tail_4",       (0.0, 1.48 * s, 0.54 * s), (0.0, 1.80 * s, 0.64 * s), "Tail_3", None),

        ("Wing_L_Upper", ( 0.26 * s, -0.34 * s, 1.18 * s), ( 0.78 * s * wing_span_mult, -0.18 * s, 1.72 * s), "Chest",        None),
        ("Wing_L_Mid",   ( 0.78 * s * wing_span_mult, -0.18 * s, 1.72 * s), ( 1.34 * s * wing_span_mult, -0.02 * s, 2.08 * s), "Wing_L_Upper", None),
        ("Wing_L_Tip",   ( 1.34 * s * wing_span_mult, -0.02 * s, 2.08 * s), ( 1.80 * s * wing_span_mult,  0.24 * s, 1.66 * s), "Wing_L_Mid",   None),
        ("Wing_R_Upper", (-0.26 * s, -0.34 * s, 1.18 * s), (-0.78 * s * wing_span_mult, -0.18 * s, 1.72 * s), "Chest",        None),
        ("Wing_R_Mid",   (-0.78 * s * wing_span_mult, -0.18 * s, 1.72 * s), (-1.34 * s * wing_span_mult, -0.02 * s, 2.08 * s), "Wing_R_Upper", None),
        ("Wing_R_Tip",   (-1.34 * s * wing_span_mult, -0.02 * s, 2.08 * s), (-1.80 * s * wing_span_mult,  0.24 * s, 1.66 * s), "Wing_R_Mid",   None),

        ("Leg_FL_U",     ( 0.30 * s, -0.44 * s, 0.90 * s), ( 0.40 * s, -0.38 * s, 0.46 * s), "Chest",    None),
        ("Leg_FL_L",     ( 0.40 * s, -0.38 * s, 0.46 * s), ( 0.39 * s, -0.50 * s, 0.11 * s), "Leg_FL_U", None),
        ("Foot_FL",      ( 0.39 * s, -0.50 * s, 0.11 * s), ( 0.40 * s, -0.68 * s, 0.02 * s), "Leg_FL_L", None),

        ("Leg_FR_U",     (-0.30 * s, -0.44 * s, 0.90 * s), (-0.40 * s, -0.38 * s, 0.46 * s), "Chest",    None),
        ("Leg_FR_L",     (-0.40 * s, -0.38 * s, 0.46 * s), (-0.39 * s, -0.50 * s, 0.11 * s), "Leg_FR_U", None),
        ("Foot_FR",      (-0.39 * s, -0.50 * s, 0.11 * s), (-0.40 * s, -0.68 * s, 0.02 * s), "Leg_FR_L", None),

        ("Leg_BL_U",     ( 0.28 * s,  0.30 * s, 0.86 * s), ( 0.40 * s,  0.46 * s, 0.46 * s), "Pelvis",   None),
        ("Leg_BL_L",     ( 0.40 * s,  0.46 * s, 0.46 * s), ( 0.37 * s,  0.34 * s, 0.11 * s), "Leg_BL_U", None),
        ("Foot_BL",      ( 0.37 * s,  0.34 * s, 0.11 * s), ( 0.38 * s,  0.14 * s, 0.02 * s), "Leg_BL_L", None),

        ("Leg_BR_U",     (-0.28 * s,  0.30 * s, 0.86 * s), (-0.40 * s,  0.46 * s, 0.46 * s), "Pelvis",   None),
        ("Leg_BR_L",     (-0.40 * s,  0.46 * s, 0.46 * s), (-0.37 * s,  0.34 * s, 0.11 * s), "Leg_BR_U", None),
        ("Foot_BR",      (-0.37 * s,  0.34 * s, 0.11 * s), (-0.38 * s,  0.14 * s, 0.02 * s), "Leg_BR_L", None),
    ]
    arm_obj = create_armature(rig_name, bones)
    mb_scale = HdosMeshBuilder(f"{mat_prefix}_Scales")
    mb_wing = HdosMeshBuilder(f"{mat_prefix}_HornsWings")
    mb_fire = HdosMeshBuilder(f"{mat_prefix}_FireEyes")

    _add_dragon_wings_legs_tail(mb_scale, mb_wing, s=s, pal=pal, wing_span_mult=wing_span_mult, style=style)

    # Sinuous armored dragon neck + ventral throat belly plates
    mb_scale.add_limb([
        ((0.0, -0.56 * s, 1.10 * s), 0.23 * s, 0.23 * s, {"Chest": 0.40, "Neck_1": 0.60}),
        ((0.0, -0.70 * s, 1.28 * s), 0.185 * s, 0.195 * s, {"Neck_1": 0.78, "Neck_2": 0.22}),
        ((0.0, -0.82 * s, 1.50 * s), 0.162 * s, 0.172 * s, {"Neck_1": 0.25, "Neck_2": 0.75}),
        ((0.0, -0.94 * s, 1.72 * s), 0.150 * s, 0.158 * s, {"Neck_2": 0.30, "Head": 0.70}),
    ], color=pal["scale"], ring_colors=[pal["scale"], pal["scale_hi"], pal["scale"]], n_sides=12, smooth=True)

    # Smooth flush throat belly scutes & neck dorsal spines
    for py, pz, rx, ry, nw_d in (
        (-0.66, 1.15, 0.145, 0.095, {"Neck_1": 1.0}),
        (-0.78, 1.35, 0.125, 0.085, {"Neck_1": 0.5, "Neck_2": 0.5}),
        (-0.88, 1.56, 0.110, 0.075, {"Neck_2": 1.0}),
    ):
        mb_scale.add_lobe((0.0, py * s, pz * s), (rx * s, ry * s, 0.075 * s), pal["belly"], nw_d, subdiv=2, smooth=True)
    for py, pz, h_sp, nw_d, tilt in (
        (-0.84, 1.82, 0.18, {"Neck_2": 1.0}, 34),
        (-0.72, 1.58, 0.21, {"Neck_1": 0.5, "Neck_2": 0.5}, 42),
        (-0.58, 1.36, 0.23, {"Neck_1": 1.0}, 50),
    ):
        if style == "red":
            mb_wing.add_horn([
                ((0.0, py * s, (pz - 0.05) * s), 0.032 * s, 0.052 * s, nw_d),
                ((0.0, (py + 0.09) * s, (pz + h_sp * 0.85) * s), 0.004 * s, 0.004 * s, nw_d),
            ], color=pal["horn"], tip_color=pal["belly"], n_sides=6, weights=nw_d, smooth=False)
        else:
            mb_wing.add_wedge(
                (0.0, py * s, pz * s), (0.044 * s, 0.098 * s, h_sp * s),
                taper_top=(0.12, 0.14), color=pal["horn"] if style != "blue" else pal["scale_hi"],
                weights=nw_d, rot_euler=(math.radians(tilt), 0.0, 0.0), smooth=False,
            )

    _add_dragon_head_sculpt(
        mb_scale, mb_wing, mb_fire, p_head=(0.0, -0.94 * s, 1.74 * s),
        head_b="Head", jaw_b="Jaw", fire_b="Fire_Breath",
        s=s, h_scale=1.02, yaw_rad=0.0, pal=pal, style=style,
    )

    mb_scale.finalize(make_hdos_material(f"HDOS_{mat_prefix}_Scales", pbr="scales"), arm_obj)
    mb_wing.finalize(make_hdos_material(f"HDOS_{mat_prefix}_HornsWings", pbr="matte"), arm_obj)
    mb_fire.finalize(make_hdos_material(f"HDOS_{mat_prefix}_FireEyes", pbr="emissive", emissive_hex=emissive_hex, emissive_strength=1.35), arm_obj)

    f_rest = {"Fire_Breath": (1.0, 1.0, 1.0)}
    # 1. Idle (72f)
    idle_0 = {
        "Chest": (2, 0, 0), "Neck_1": (4, 0, 4), "Neck_2": (-4, 0, 6), "Head": (4, 0, 6), "Jaw": (5, 0, 0),
        "Wing_L_Upper": (0, -8, -10), "Wing_L_Mid": (0, 6, -6),
        "Wing_R_Upper": (0,  8,  10), "Wing_R_Mid": (0, -6,  6),
        "Tail_1": (0, 0, 12), "Tail_2": (0, 0, 16), "Tail_3": (0, 0, -14), "Tail_4": (0, 0, -18),
    }
    idle_1 = {
        "Chest": (-4, 0, 0), "Neck_1": (-6, 0, -6), "Neck_2": (6, 0, -8), "Head": (-2, 0, -8), "Jaw": (12, 0, 0),
        "Wing_L_Upper": (0, 14, 12), "Wing_L_Mid": (0, -10, 8),
        "Wing_R_Upper": (0, -14, -12), "Wing_R_Mid": (0, 10, -8),
        "Tail_1": (0, 0, -12), "Tail_2": (0, 0, -16), "Tail_3": (0, 0, 14), "Tail_4": (0, 0, 18),
    }
    author_action(arm_obj, "idle", 72, [
        (0,  idle_0, {"Pelvis": (0, 0, -0.02 * s)}, f_rest),
        (36, idle_1, {"Pelvis": (0, 0,  0.04 * s)}, f_rest),
        (72, idle_0, {"Pelvis": (0, 0, -0.02 * s)}, f_rest),
    ])

    # 2. Walk (42f)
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
        (0,  wk_a, {"Pelvis": (0, 0, -0.03 * s)}, f_rest),
        (11, {"Pelvis": (0, 0, 0), "Wing_L_Upper": (6, -10, -15), "Wing_R_Upper": (6, 10, 15)}, {"Pelvis": (0, 0, 0.04 * s)}, f_rest),
        (21, wk_b, {"Pelvis": (0, 0, -0.03 * s)}, f_rest),
        (32, {"Pelvis": (0, 0, 0), "Wing_L_Upper": (6, -10, -15), "Wing_R_Upper": (6, 10, 15)}, {"Pelvis": (0, 0, 0.04 * s)}, f_rest),
        (42, wk_a, {"Pelvis": (0, 0, -0.03 * s)}, f_rest),
    ])

    # 3. Attack (36f): Fiery sweeping dragonbreath!
    atk_in = {
        "Spine": (-12, 0, 0), "Chest": (-14, 0, 0),
        "Neck_1": (-24, 0, 0), "Neck_2": (-16, 0, 0), "Head": (-14, 0, 0), "Jaw": (18, 0, 0),
        "Wing_L_Upper": (-10, 28, 22), "Wing_L_Mid": (0, -14, 14),
        "Wing_R_Upper": (-10, -28, -22), "Wing_R_Mid": (0, 14, -14),
        "Leg_FL_U": quad_leg(-18), "Leg_FR_U": quad_leg(-18),
        "Tail_1": (12, 0, 18), "Tail_2": (10, 0, 22),
    }
    atk_l = {
        "Spine": (6, 0, 0), "Chest": (8, 0, 0),
        "Neck_1": (10, 0, 14), "Neck_2": (8, 0, 12), "Head": (-8, 0, 8), "Jaw": (44, 0, 0),
        "Wing_L_Upper": (14, -22, -24), "Wing_L_Mid": (0, 16, -12),
        "Wing_R_Upper": (14,  22,  24), "Wing_R_Mid": (0, -16,  12),
        "Leg_FL_U": quad_leg(22), "Leg_FR_U": quad_leg(22),
        "Tail_1": (-10, 0, -20), "Tail_2": (8, 0, -24),
    }
    atk_r = dict(atk_l)
    atk_r.update({"Neck_1": (12, 0, -16), "Neck_2": (8, 0, -14), "Head": (-8, 0, -10), "Jaw": (46, 0, 0)})
    author_action(arm_obj, "attack", 36, [
        (0,  idle_0, {"Pelvis": (0, 0, 0)},              f_rest),
        (9,  atk_in, {"Pelvis": (0, 0.14 * s, 0.12 * s)}, {"Fire_Breath": (1.5, 1.5, 1.5)}),
        (14, atk_l,  {"Pelvis": (0, -0.22 * s, -0.04 * s)}, {"Fire_Breath": (8.0, 16.0, 8.0)}),
        (22, atk_r,  {"Pelvis": (0, -0.24 * s, -0.04 * s)}, {"Fire_Breath": (9.0, 18.0, 9.0)}),
        (27, atk_r,  {"Pelvis": (0, -0.14 * s, -0.02 * s)}, {"Fire_Breath": (1.8, 2.2, 1.8)}),
        (36, idle_0, {"Pelvis": (0, 0, 0)},              f_rest),
    ])

    # 4. Death (54f)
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
        "Tail_1": (-16, 0, -24), "Tail_2": (-10, 0, -26),
    }
    author_action(arm_obj, "death", 54, [
        (0,  idle_0,   {"Pelvis": (0, 0, 0)},          f_rest),
        (12, d_roar,   {"Pelvis": (0, 0.08 * s, 0.08 * s)}, f_rest),
        (34, d_sprawl, {"Pelvis": (0, 0.00, -0.58 * s)}, f_rest),
        (54, d_sprawl, {"Pelvis": (0, 0.00, -0.58 * s)}, f_rest),
    ])

    out = NPC_OUT_DIR / out_name
    export_glb(out)
    return out


def build_elvarg_dragon_glb():
    pal = {
        "scale": "#227A2E", "scale_hi": "#3CA246", "scale_d": "#144C1E",
        "belly": "#D2BE7A", "belly_d": "#A28E54",
        "wing_in": "#40702E", "wing_out": "#1A441C",
        "horn": "#EAE0BC", "horn_d": "#786848", "claw": "#24201C",
        "eye": "#FFA814", "fire_core": "#FFF068", "fire_mid": "#FF9216", "fire_tip": "#E4280A",
    }
    return _build_single_dragon_glb(
        "elvarg_dragon.glb", "ElvargDragonRig", "Elvarg",
        s=1.04, pal=pal, style="elvarg", wing_span_mult=1.02, emissive_hex="#FF8C14",
    )


def build_blue_dragon_glb():
    pal = {
        "scale": "#1E56AE", "scale_hi": "#3D88E6", "scale_d": "#10326E",
        "belly": "#DCE8F4", "belly_d": "#A8C2DA",
        "wing_in": "#4C94E2", "wing_out": "#1A4486",
        "horn": "#F0F4F8", "horn_d": "#8C9EB2", "claw": "#303A48",
        "eye": "#68F6FF", "fire_core": "#E4FCFF", "fire_mid": "#4CE4FF", "fire_tip": "#1A86E8",
    }
    return _build_single_dragon_glb(
        "blue_dragon.glb", "BlueDragonRig", "BlueDragon",
        s=1.00, pal=pal, style="blue", wing_span_mult=1.00, emissive_hex="#24C8FF",
    )


def build_red_dragon_glb():
    pal = {
        "scale": "#A81C18", "scale_hi": "#DA3428", "scale_d": "#6A0E10",
        "belly": "#EA9828", "belly_d": "#B86614",
        "wing_in": "#9E241C", "wing_out": "#4E0E0E",
        "horn": "#221E24", "horn_d": "#443C42", "claw": "#1A1618",
        "eye": "#FFCA24", "fire_core": "#FFF478", "fire_mid": "#FF8C14", "fire_tip": "#DE220A",
    }
    return _build_single_dragon_glb(
        "red_dragon.glb", "RedDragonRig", "RedDragon",
        s=1.02, pal=pal, style="red", wing_span_mult=1.02, emissive_hex="#FF9414",
    )


# ==============================================================================
# 5. TZTOK-JAD (4,000-5,800 tris — Colossal Volcanic Obsidian & Magma Beast!)
# ==============================================================================
def build_tztok_jad_glb():
    clear_scene()
    s = 1.24
    bones = [
        ("Root",      (0.0,  0.00, 0.00),         (0.0,  0.00, 0.22 * s), None,        None),
        ("Pelvis",    (0.0,  0.34 * s, 0.96 * s), (0.0,  0.02 * s, 1.08 * s), "Root",      None),
        ("Spine",     (0.0,  0.02 * s, 1.08 * s), (0.0, -0.34 * s, 1.28 * s), "Pelvis",    None),
        ("Chest",     (0.0, -0.34 * s, 1.28 * s), (0.0, -0.66 * s, 1.48 * s), "Spine",     None),
        ("Neck",      (0.0, -0.66 * s, 1.48 * s), (0.0, -0.94 * s, 1.62 * s), "Chest",     None),
        ("Head",      (0.0, -0.94 * s, 1.62 * s), (0.0, -1.46 * s, 1.54 * s), "Neck",      None),
        ("Jaw",       (0.0, -1.00 * s, 1.44 * s), (0.0, -1.42 * s, 1.34 * s), "Head",      None),
        ("Tail_1",    (0.0,  0.50 * s, 0.88 * s), (0.0,  0.98 * s, 0.68 * s), "Pelvis",    None),
        ("Tail_2",    (0.0,  0.98 * s, 0.68 * s), (0.0,  1.48 * s, 0.58 * s), "Tail_1",    None),
        ("Arm_L",     ( 0.58 * s, -0.46 * s, 1.38 * s), ( 0.86 * s, -0.58 * s, 0.72 * s), "Chest",     None),
        ("Forearm_L", ( 0.86 * s, -0.58 * s, 0.72 * s), ( 0.88 * s, -0.78 * s, 0.16 * s), "Arm_L",     None),
        ("Hand_L",    ( 0.88 * s, -0.78 * s, 0.16 * s), ( 0.90 * s, -1.06 * s, 0.06 * s), "Forearm_L", None),
        ("Arm_R",     (-0.58 * s, -0.46 * s, 1.38 * s), (-0.86 * s, -0.58 * s, 0.72 * s), "Chest",     None),
        ("Forearm_R", (-0.86 * s, -0.58 * s, 0.72 * s), (-0.88 * s, -0.78 * s, 0.16 * s), "Arm_R",     None),
        ("Hand_R",    (-0.88 * s, -0.78 * s, 0.16 * s), (-0.90 * s, -1.06 * s, 0.06 * s), "Forearm_R", None),
        ("Leg_BL",    ( 0.44 * s,  0.42 * s, 0.94 * s), ( 0.52 * s,  0.50 * s, 0.46 * s), "Pelvis",    None),
        ("Shin_BL",   ( 0.52 * s,  0.50 * s, 0.46 * s), ( 0.50 * s,  0.38 * s, 0.10 * s), "Leg_BL",    None),
        ("Leg_BR",    (-0.44 * s,  0.42 * s, 0.94 * s), (-0.52 * s,  0.50 * s, 0.46 * s), "Pelvis",    None),
        ("Shin_BR",   (-0.52 * s,  0.50 * s, 0.46 * s), (-0.50 * s,  0.38 * s, 0.10 * s), "Leg_BR",    None),
    ]
    arm_obj = create_armature("JadRig", bones)
    mb_obs = HdosMeshBuilder("Jad_ObsidianArmor")
    mb_horn = HdosMeshBuilder("Jad_HornsClaws")
    mb_lava = HdosMeshBuilder("Jad_MoltenLava")

    c_obs, c_obs_hi, c_obs_d = "#201E26", "#393544", "#100E14"
    c_red_rock = "#4E1B16"
    c_horn, c_horn_d = "#E8DBC0", "#826E50"
    c_lava, c_gold, c_hot = "#F44C0A", "#FFA818", "#FFE24A"

    # 1. Hulking Volcanic Torso Core (dark magma-streaked basalt inner core)
    mb_obs.add_limb([
        ((0.0,  0.66 * s, 0.88 * s), 0.42 * s, 0.38 * s, {"Pelvis": 0.70, "Tail_1": 0.30}),
        ((0.0,  0.34 * s, 1.00 * s), 0.56 * s, 0.50 * s, {"Pelvis": 1.0}),
        ((0.0, -0.02 * s, 1.18 * s), 0.62 * s, 0.56 * s, {"Spine": 1.0}),
        ((0.0, -0.40 * s, 1.40 * s), 0.75 * s, 0.64 * s, {"Chest": 1.0}),
        ((0.0, -0.74 * s, 1.54 * s), 0.54 * s, 0.46 * s, {"Chest": 0.55, "Neck": 0.45}),
    ], color=c_obs, n_sides=14, smooth=False,
       color_fn=lambda fc, ri, i, n: c_red_rock if (fc.z < 1.02 * s and abs(fc.x) < 0.44 * s) else (c_obs_hi if (ri + i) % 3 == 0 else c_obs))

    # Beveled Overlapping Charcoal-Obsidian Armor Plates over Back, Chest, Flanks, Shoulders & Haunches!
    back_plates = [
        ((0.0, -0.52 * s, 1.98 * s), 0.90 * s, 0.40 * s, 0.14 * s, {"Chest": 1.0},  (math.radians(-68), 0.0, 0.0)),
        ((0.0, -0.26 * s, 1.88 * s), 0.88 * s, 0.36 * s, 0.13 * s, {"Chest": 0.5, "Spine": 0.5}, (math.radians(-62), 0.0, 0.0)),
        ((0.0, -0.02 * s, 1.72 * s), 0.84 * s, 0.36 * s, 0.13 * s, {"Spine": 1.0},  (math.radians(-58), 0.0, 0.0)),
        ((0.0,  0.24 * s, 1.52 * s), 0.76 * s, 0.34 * s, 0.12 * s, {"Pelvis": 1.0}, (math.radians(-54), 0.0, 0.0)),
        ((0.0,  0.48 * s, 1.28 * s), 0.62 * s, 0.30 * s, 0.11 * s, {"Pelvis": 0.6, "Tail_1": 0.4}, (math.radians(-48), 0.0, 0.0)),
        ((0.0, -0.78 * s, 1.28 * s), 0.78 * s, 0.34 * s, 0.12 * s, {"Chest": 1.0},  (math.radians(28),  0.0, 0.0)),
        ((0.0, -0.56 * s, 0.96 * s), 0.66 * s, 0.32 * s, 0.11 * s, {"Chest": 0.5, "Spine": 0.5}, (math.radians(62), 0.0, 0.0)),
    ]
    for pos, pw, ph, pd, w_p, rot_p in back_plates:
        mb_obs.add_armor_plate(pos, pw, ph, pd, color=c_obs_hi, trim_color=c_obs_d, curvature=0.22, weights=w_p, rot_euler=rot_p)

    for sx in (-1.0, 1.0):
        arm_b, fa_b, leg_b, sh_b = f"Arm_{'L' if sx > 0 else 'R'}", f"Forearm_{'L' if sx > 0 else 'R'}", f"Leg_B{'L' if sx > 0 else 'R'}", f"Shin_B{'L' if sx > 0 else 'R'}"
        # Layered volcanic boulder pauldrons, flank armor, upper-arm & hind-thigh volcanic armor slabs!
        mb_obs.add_armor_plate(
            (sx * 0.68 * s, -0.44 * s, 1.60 * s), 0.52 * s, 0.44 * s, 0.14 * s,
            color=c_obs_hi, trim_color=c_obs_d, curvature=0.26,
            weights={"Chest": 0.55, arm_b: 0.45},
            rot_euler=(math.radians(-16), sx * math.radians(-18), sx * math.radians(-82)),
        )
        mb_obs.add_armor_plate(
            (sx * 0.78 * s, -0.52 * s, 1.24 * s), 0.42 * s, 0.38 * s, 0.12 * s,
            color=c_obs, trim_color=c_obs_d, curvature=0.24,
            weights={arm_b: 1.0}, rot_euler=(math.radians(-8), sx * math.radians(-12), sx * math.radians(-84)),
        )
        mb_obs.add_armor_plate(
            (sx * 0.62 * s, -0.06 * s, 1.22 * s), 0.44 * s, 0.36 * s, 0.11 * s,
            color=c_obs, trim_color=c_obs_d, curvature=0.20,
            weights={"Spine": 1.0}, rot_euler=(0.0, 0.0, sx * math.radians(-88)),
        )
        mb_obs.add_armor_plate(
            (sx * 0.54 * s, 0.46 * s, 0.74 * s), 0.38 * s, 0.36 * s, 0.11 * s,
            color=c_obs_hi, trim_color=c_obs_d, curvature=0.22,
            weights={leg_b: 1.0}, rot_euler=(0.0, 0.0, sx * math.radians(-86)),
        )
        mb_obs.add_armor_plate(
            (sx * 0.56 * s, 0.42 * s, 0.34 * s), 0.32 * s, 0.30 * s, 0.09 * s,
            color=c_obs, trim_color=c_obs_d, curvature=0.20,
            weights={sh_b: 1.0}, rot_euler=(0.0, 0.0, sx * math.radians(-86)),
        )
        # Flanking twin row of volcanic shoulder & back ridge spikes with glowing lava bases!
        for spy, spz, sp_h, sp_w in (
            (-0.56, 1.88, 0.34, {"Chest": 1.0}),
            (-0.22, 1.86, 0.38, {"Chest": 0.5, "Spine": 0.5}),
            ( 0.12, 1.66, 0.32, {"Spine": 0.5, "Pelvis": 0.5}),
            ( 0.44, 1.38, 0.26, {"Pelvis": 1.0}),
        ):
            mb_obs.add_horn([
                ((sx * 0.32 * s, spy * s, spz * s), 0.072 * s, 0.088 * s, sp_w),
                ((sx * 0.48 * s, (spy + 0.10) * s, (spz + sp_h) * s), 0.008 * s, 0.008 * s, sp_w),
            ], color=c_obs_hi, tip_color=c_obs_d, n_sides=6, weights=sp_w, smooth=False)
            mb_lava.add_lobe((sx * 0.30 * s, (spy - 0.04) * s, (spz - 0.02) * s), (0.055 * s, 0.068 * s, 0.045 * s), c_hot, sp_w, subdiv=1, smooth=True, ao_strength=0.02)
        # Additional glowing lava vents on hind legs & chest shoulders
        mb_lava.add_limb([
            ((sx * 0.52 * s, 0.44 * s, 0.88 * s), 0.055 * s, 0.045 * s, {leg_b: 1.0}),
            ((sx * 0.60 * s, 0.52 * s, 0.50 * s), 0.048 * s, 0.040 * s, {leg_b: 0.5, sh_b: 0.5}),
            ((sx * 0.58 * s, 0.40 * s, 0.22 * s), 0.036 * s, 0.032 * s, {sh_b: 1.0}),
        ], color=c_lava, ring_colors=[c_gold, c_lava], n_sides=6, smooth=False, ao_strength=0.04)
        mb_lava.add_lobe((sx * 0.38 * s, -0.82 * s, 1.28 * s), (0.12 * s, 0.07 * s, 0.16 * s), c_lava, {"Chest": 1.0}, subdiv=2, smooth=True, ao_strength=0.02)
        # Dramatic glowing volcanic chest magma veins crisscrossing center breastplate!
        mb_lava.add_limb([
            ((0.0, -0.88 * s, 1.34 * s), 0.052 * s, 0.038 * s, {"Chest": 1.0}),
            ((sx * 0.24 * s, -0.85 * s, 1.18 * s), 0.044 * s, 0.034 * s, {"Chest": 1.0}),
            ((sx * 0.42 * s, -0.74 * s, 1.02 * s), 0.034 * s, 0.028 * s, {"Chest": 0.6, "Spine": 0.4}),
        ], color=c_hot, ring_colors=[c_hot, c_lava], n_sides=6, smooth=False, ao_strength=0.02)
    # Glowing molten magma core & forehead fissure
    mb_lava.add_lobe((0.0, -0.89 * s, 1.32 * s), (0.11 * s, 0.06 * s, 0.14 * s), c_hot, {"Chest": 1.0}, subdiv=2, smooth=True, ao_strength=0.02)
    mb_lava.add_limb([
        ((0.0, -1.26 * s, 1.82 * s), 0.034 * s, 0.026 * s, {"Head": 1.0}),
        ((0.0, -1.42 * s, 1.72 * s), 0.026 * s, 0.020 * s, {"Head": 1.0}),
    ], color=c_hot, n_sides=5, smooth=False, ao_strength=0.02)

    # Vivid Glowing Emissive Molten Lava Fissure Veins snaking between armor plates!
    for py, pz, rx, rz, bn in (
        (-0.66, 1.38, 0.60, 0.12, "Chest"),
        (-0.36, 1.56, 0.78, 0.11, "Chest"),
        (-0.04, 1.38, 0.68, 0.10, "Spine"),
        ( 0.28, 1.20, 0.60, 0.10, "Pelvis"),
    ):
        mb_lava.add_wedge((0.0, py * s, pz * s), (rx * 2.0 * s, 0.15 * s, rz * 1.8 * s), taper_top=(0.78, 0.74), color=c_lava, weights={bn: 1.0}, smooth=False, ao_strength=0.05)

    for sx in (-1.0, 1.0):
        for ry, rz, bn in ((-0.50, 1.48, "Chest"), (-0.18, 1.30, "Spine"), (0.16, 1.14, "Pelvis")):
            mb_lava.add_limb([
                ((sx * 0.50 * s, (ry - 0.14) * s, (rz + 0.22) * s), 0.054 * s, 0.044 * s, {bn: 1.0}),
                ((sx * 0.70 * s, (ry + 0.04) * s, (rz - 0.04) * s), 0.048 * s, 0.040 * s, {bn: 1.0}),
                ((sx * 0.56 * s, (ry + 0.18) * s, (rz - 0.24) * s), 0.032 * s, 0.026 * s, {bn: 1.0}),
            ], color=c_gold, ring_colors=[c_lava, c_hot], n_sides=6, smooth=False, ao_strength=0.05)

    # Towering Jagged Volcanic Obsidian Dorsal Spines with Glowing Magma Cores!
    for py, pz, h_sp, bn in (
        (-0.62, 2.04, 0.60, "Chest"),
        (-0.30, 2.12, 0.68, "Chest"),
        ( 0.04, 1.88, 0.54, "Spine"),
        ( 0.38, 1.58, 0.44, "Pelvis"),
        ( 0.78, 1.08, 0.34, "Tail_1"),
        ( 1.20, 0.82, 0.26, "Tail_2"),
    ):
        mb_obs.add_wedge((0.0, py * s, pz * s), (0.16 * s, 0.28 * s, h_sp * s), taper_top=(0.14, 0.18), color=c_obs_hi, weights={bn: 1.0}, rot_euler=(math.radians(38), 0, 0), smooth=False)
        mb_lava.add_wedge((0.0, (py - 0.04) * s, (pz - 0.03) * s), (0.068 * s, 0.13 * s, h_sp * 0.66 * s), taper_top=(0.18, 0.20), color=c_hot, weights={bn: 1.0}, rot_euler=(math.radians(38), 0, 0), smooth=False, ao_strength=0.04)

    # 2. Ferocious Horned Volcanic TzTok-Jad Head & Snapping Fanged Magma Maw!
    hw, jw = {"Head": 1.0}, {"Jaw": 1.0}
    mb_obs.add_limb([
        ((0.0, -0.78 * s, 1.56 * s), 0.38 * s, 0.34 * s, {"Neck": 0.45, "Head": 0.55}),
        ((0.0, -1.06 * s, 1.62 * s), 0.36 * s, 0.31 * s, hw),
        ((0.0, -1.36 * s, 1.56 * s), 0.25 * s, 0.21 * s, hw),
        ((0.0, -1.56 * s, 1.49 * s), 0.15 * s, 0.13 * s, hw),
    ], color=c_obs_hi, n_sides=10, smooth=False)
    # Armored volcanic brow crest & nose horn
    mb_obs.add_wedge((0.0, -1.24 * s, 1.78 * s), (0.46 * s, 0.26 * s, 0.12 * s), taper_top=(0.72, 0.65), color=c_obs, weights=hw, rot_euler=(math.radians(12), 0, 0), smooth=False)
    mb_horn.add_horn([
        ((0.0, -1.44 * s, 1.60 * s), 0.056 * s, 0.062 * s, hw),
        ((0.0, -1.56 * s, 1.82 * s), 0.005 * s, 0.005 * s, hw),
    ], color=c_horn, tip_color=c_horn_d, n_sides=6, weights=hw)

    # Hinged volcanic jaw + blazing molten throat
    mb_obs.add_limb([
        ((0.0, -1.02 * s, 1.40 * s), 0.26 * s, 0.13 * s, jw),
        ((0.0, -1.28 * s, 1.34 * s), 0.21 * s, 0.11 * s, jw),
        ((0.0, -1.50 * s, 1.32 * s), 0.13 * s, 0.08 * s, jw),
    ], color=c_obs_d, n_sides=8, smooth=False)
    mb_lava.add_lobe((0.0, -1.26 * s, 1.42 * s), (0.16 * s, 0.20 * s, 0.08 * s), c_lava, jw, subdiv=1, smooth=True, ao_strength=0.02)

    for sx in (-1.0, 1.0):
        # Blazing molten-gold eyes
        mb_lava.add_lobe((sx * 0.23 * s, -1.20 * s, 1.68 * s), (0.066 * s, 0.072 * s, 0.048 * s), c_hot, hw, subdiv=2, smooth=True, ao_strength=0.02)
        # Colossal Sweeping Curved Ivory TzTok-Jad Bull Horns!
        mb_horn.add_horn([
            ((sx * 0.24 * s, -0.96 * s, 1.76 * s), 0.115 * s, 0.115 * s, hw),
            ((sx * 0.56 * s, -0.90 * s, 2.02 * s), 0.088 * s, 0.088 * s, hw),
            ((sx * 0.80 * s, -1.08 * s, 2.34 * s), 0.052 * s, 0.052 * s, hw),
            ((sx * 0.68 * s, -1.36 * s, 2.56 * s), 0.005 * s, 0.005 * s, hw),
        ], color=c_horn, tip_color=c_horn_d, n_sides=8, weights=hw)
        # Cheek horn + upper/lower jaws tusks
        mb_horn.add_horn([
            ((sx * 0.24 * s, -1.04 * s, 1.48 * s), 0.058 * s, 0.058 * s, hw),
            ((sx * 0.48 * s, -1.18 * s, 1.56 * s), 0.004 * s, 0.004 * s, hw),
        ], color=c_horn_d, tip_color=c_horn, n_sides=6, weights=hw)
        for fy in (-1.34, -1.46):
            mb_horn.add_horn([
                ((sx * 0.13 * s, fy * s, 1.46 * s), 0.026 * s, 0.026 * s, hw),
                ((sx * 0.13 * s, (fy - 0.02) * s, 1.34 * s), 0.003 * s, 0.003 * s, hw),
            ], color=c_horn, tip_color=c_horn_d, n_sides=5, weights=hw, smooth=False)
            mb_horn.add_horn([
                ((sx * 0.11 * s, (fy + 0.04) * s, 1.38 * s), 0.022 * s, 0.022 * s, jw),
                ((sx * 0.11 * s, (fy + 0.02) * s, 1.48 * s), 0.003 * s, 0.003 * s, jw),
            ], color=c_horn, tip_color=c_horn, n_sides=5, weights=jw, smooth=False)

    # 3. Heavy Spiked Volcanic Club Tail
    mb_obs.add_limb([
        ((0.0, 0.48 * s, 0.90 * s), 0.30 * s, 0.28 * s, {"Pelvis": 0.40, "Tail_1": 0.60}),
        ((0.0, 0.98 * s, 0.68 * s), 0.21 * s, 0.20 * s, {"Tail_1": 0.50, "Tail_2": 0.50}),
        ((0.0, 1.48 * s, 0.58 * s), 0.09 * s, 0.09 * s, {"Tail_2": 1.0}),
    ], color=c_obs, n_sides=8, smooth=False)
    mb_obs.add_lobe((0.0, 1.56 * s, 0.58 * s), (0.20 * s, 0.24 * s, 0.18 * s), c_obs_hi, {"Tail_2": 1.0}, subdiv=2, smooth=False)
    for sx in (-1.0, 1.0):
        mb_horn.add_horn([
            ((sx * 0.14 * s, 1.56 * s, 0.58 * s), 0.042 * s, 0.042 * s, {"Tail_2": 1.0}),
            ((sx * 0.32 * s, 1.64 * s, 0.66 * s), 0.004 * s, 0.004 * s, {"Tail_2": 1.0}),
        ], color=c_horn_d, tip_color=c_horn, n_sides=5, weights={"Tail_2": 1.0})

    # 4. Colossal Spiked Magma-Veined Forelimbs & Hunched Obsidian Hind Pillars (grounded flat at Z=0.000!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        au, af, ah = f"Arm_{side}", f"Forearm_{side}", f"Hand_{side}"
        mb_obs.add_limb([
            ((sx * 0.56 * s, -0.44 * s, 1.38 * s), 0.31 * s, 0.33 * s, {"Chest": 0.35, au: 0.65}),
            ((sx * 0.72 * s, -0.52 * s, 1.06 * s), 0.28 * s, 0.29 * s, {au: 0.85, af: 0.15}),
            ((sx * 0.86 * s, -0.58 * s, 0.72 * s), 0.25 * s, 0.26 * s, {au: 0.45, af: 0.55}),
            ((sx * 0.88 * s, -0.70 * s, 0.44 * s), 0.24 * s, 0.25 * s, {af: 0.85, ah: 0.15}),
            ((sx * 0.88 * s, -0.78 * s, 0.16 * s), 0.22 * s, 0.24 * s, {af: 0.50, ah: 0.50}),
        ], color=c_obs, ring_colors=[c_obs_hi, c_obs, c_obs_hi, c_obs], n_sides=10, smooth=False)

        # Beveled forearm armor bracer, spiked elbow boulder & magma-cracked bicep/forearm armor plates!
        mb_obs.add_armor_plate(
            (sx * 1.02 * s, -0.70 * s, 0.52 * s), 0.34 * s, 0.42 * s, 0.10 * s,
            color=c_obs_hi, trim_color=c_obs_d, curvature=0.20, weights={af: 1.0},
            rot_euler=(0.0, 0.0, sx * math.radians(-85)),
        )
        mb_obs.add_armor_plate(
            (sx * 0.88 * s, -0.96 * s, 0.42 * s), 0.30 * s, 0.36 * s, 0.09 * s,
            color=c_obs, trim_color=c_obs_d, curvature=0.22, weights={af: 1.0},
            rot_euler=(math.radians(8), 0.0, 0.0),
        )
        mb_obs.add_lobe((sx * 0.96 * s, -0.50 * s, 0.78 * s), (0.17 * s, 0.18 * s, 0.16 * s), c_obs_hi, {au: 0.5, af: 0.5}, subdiv=2, smooth=False)
        mb_lava.add_lobe((sx * 0.90 * s, -0.92 * s, 0.24 * s), (0.14 * s, 0.08 * s, 0.09 * s), c_hot, {ah: 1.0}, subdiv=2, smooth=True, ao_strength=0.02)
        # Spiked wrist & forearm magma spikes
        for sp_z, sp_y in ((0.68, -0.56), (0.44, -0.68), (0.24, -0.82)):
            mb_horn.add_horn([
                ((sx * 1.06 * s, sp_y * s, sp_z * s), 0.044 * s, 0.044 * s, {af: 1.0}),
                ((sx * 1.28 * s, (sp_y - 0.04) * s, (sp_z + 0.08) * s), 0.004 * s, 0.004 * s, {af: 1.0}),
            ], color=c_horn, tip_color=c_horn_d, n_sides=6, weights={af: 1.0})

        # Blazing molten lava vein snaking down shoulder -> elbow -> fist!
        mb_lava.add_limb([
            ((sx * 0.74 * s, -0.54 * s, 1.44 * s), 0.095 * s, 0.085 * s, {au: 1.0}),
            ((sx * 0.96 * s, -0.64 * s, 1.02 * s), 0.082 * s, 0.072 * s, {au: 0.60, af: 0.40}),
            ((sx * 1.00 * s, -0.78 * s, 0.52 * s), 0.074 * s, 0.064 * s, {af: 1.0}),
            ((sx * 0.98 * s, -0.90 * s, 0.22 * s), 0.056 * s, 0.048 * s, {af: 0.45, ah: 0.55}),
        ], color=c_lava, ring_colors=[c_hot, c_lava, c_gold], n_sides=6, smooth=False, ao_strength=0.04)

        # Massive stomping spiked fist grounded cleanly at Z = 0.000!
        mb_obs.add_loft([
            {"c": (sx * 0.88 * s, -0.84 * s, 0.000),      "rx": 0.24 * s, "ry": 0.26 * s, "n": 10, "w": {ah: 1.0}},
            {"c": (sx * 0.88 * s, -0.84 * s, 0.14 * s),   "rx": 0.25 * s, "ry": 0.27 * s, "n": 10, "w": {ah: 1.0}},
            {"c": (sx * 0.88 * s, -0.82 * s, 0.23 * s),   "rx": 0.19 * s, "ry": 0.21 * s, "n": 10, "w": {ah: 1.0}},
        ], color=c_obs_d, cap_bottom=True, cap_top=True, smooth=False)
        for ci in (-1, 0, 1):
            cx = (sx * 0.88 + ci * 0.115) * s
            mb_horn.add_horn([
                ((cx, -1.04 * s, 0.11 * s), 0.046 * s, 0.042 * s, {ah: 1.0}),
                ((cx + ci * 0.03 * s, -1.28 * s, 0.022 * s), 0.004 * s, 0.004 * s, {ah: 1.0}),
            ], color=c_horn, tip_color=c_horn_d, n_sides=6, weights={ah: 1.0}, smooth=False)
            # Knuckle spikes protruding forward from top of fist!
            mb_horn.add_horn([
                ((cx, -1.02 * s, 0.19 * s), 0.034 * s, 0.034 * s, {ah: 1.0}),
                ((cx + ci * 0.04 * s, -1.18 * s, 0.26 * s), 0.004 * s, 0.004 * s, {ah: 1.0}),
            ], color=c_horn_d, tip_color=c_horn, n_sides=5, weights={ah: 1.0}, smooth=False)

        # Hunched Powerful Obsidian Hind Legs grounded cleanly at Z = 0.000!
        lu, ls = f"Leg_B{side}", f"Shin_B{side}"
        mb_obs.add_limb([
            ((sx * 0.44 * s, 0.42 * s, 0.94 * s), 0.27 * s, 0.29 * s, {"Pelvis": 0.40, lu: 0.60}),
            ((sx * 0.52 * s, 0.50 * s, 0.46 * s), 0.21 * s, 0.23 * s, {lu: 0.50, ls: 0.50}),
            ((sx * 0.50 * s, 0.38 * s, 0.14 * s), 0.19 * s, 0.21 * s, {ls: 1.0}),
        ], color=c_obs, ring_colors=[c_obs_hi, c_obs], n_sides=10, smooth=False)
        mb_obs.add_loft([
            {"c": (sx * 0.50 * s, 0.32 * s, 0.000),      "rx": 0.22 * s, "ry": 0.25 * s, "n": 10, "w": {ls: 1.0}},
            {"c": (sx * 0.50 * s, 0.32 * s, 0.13 * s),   "rx": 0.21 * s, "ry": 0.24 * s, "n": 10, "w": {ls: 1.0}},
            {"c": (sx * 0.50 * s, 0.34 * s, 0.20 * s),   "rx": 0.17 * s, "ry": 0.19 * s, "n": 10, "w": {ls: 1.0}},
        ], color=c_obs_d, cap_bottom=True, cap_top=True, smooth=False)
        for ci in (-1, 0, 1):
            cx = (sx * 0.50 + ci * 0.095) * s
            mb_horn.add_horn([
                ((cx, 0.12 * s, 0.095 * s), 0.040 * s, 0.038 * s, {ls: 1.0}),
                ((cx, -0.06 * s, 0.018 * s), 0.004 * s, 0.004 * s, {ls: 1.0}),
            ], color=c_horn_d, tip_color=c_horn, n_sides=5, weights={ls: 1.0}, smooth=False)

    mb_obs.finalize(make_hdos_material("HDOS_Jad_Obsidian", pbr="scales"), arm_obj, crease_angle_deg=28.0)
    mb_horn.finalize(make_hdos_material("HDOS_Jad_Horns", pbr="matte"), arm_obj)
    mb_lava.finalize(make_hdos_material("HDOS_Jad_Lava", pbr="emissive", emissive_hex="#EE4208", emissive_strength=1.40), arm_obj)

    i0 = {"Spine": (0, 0, 0), "Head": (4, 0, 6), "Jaw": (8, 0, 0), "Tail_1": (0, 0, 12)}
    i1 = {"Spine": (-4, 0, 0), "Chest": (-4, 0, 0), "Head": (-6, 0, -6), "Jaw": (20, 0, 0), "Tail_1": (0, 0, -12)}
    author_action(arm_obj, "idle", 72, [
        (0,  i0, {"Pelvis": (0, 0, 0)}),
        (36, i1, {"Pelvis": (0, 0, 0.06 * s)}),
        (72, i0, {"Pelvis": (0, 0, 0)}),
    ])
    wa = {"Pelvis": (3, 5, 5), "Arm_L": quad_leg(28), "Leg_BR": quad_leg(22), "Arm_R": quad_leg(-20), "Leg_BL": quad_leg(-18), "Tail_1": (0, 0, -14)}
    wb = {"Pelvis": (3, -5, -5), "Arm_R": quad_leg(28), "Leg_BL": quad_leg(22), "Arm_L": quad_leg(-20), "Leg_BR": quad_leg(-18), "Tail_1": (0, 0, 14)}
    author_action(arm_obj, "walk", 42, [
        (0,  wa, {"Pelvis": (0, 0, -0.04 * s)}),
        (11, {"Pelvis": (0, 0, 0)}, {"Pelvis": (0, 0, 0.03 * s)}),
        (21, wb, {"Pelvis": (0, 0, -0.04 * s)}),
        (32, {"Pelvis": (0, 0, 0)}, {"Pelvis": (0, 0, 0.03 * s)}),
        (42, wa, {"Pelvis": (0, 0, -0.04 * s)}),
    ])
    # AUTHENTIC ICONIC TZTOK-JAD REAR-UP STOMP ATTACK!
    a_rear = {
        "Pelvis": (-16, 0, 0), "Spine": (-26, 0, 0), "Chest": (-22, 0, 0), "Neck": (-18, 0, 0), "Head": (-14, 0, 0), "Jaw": (52, 0, 0),
        "Arm_L": quad_leg(86, -24), "Forearm_L": (-32, 0, 0),
        "Arm_R": quad_leg(86,  24), "Forearm_R": (-32, 0, 0),
    }
    a_slam = {
        "Pelvis": (10, 0, 0), "Spine": (20, 0, 0), "Chest": (16, 0, 0), "Neck": (14, 0, 0), "Jaw": (26, 0, 0),
        "Arm_L": quad_leg(-18, 12), "Arm_R": quad_leg(-18, -12),
    }
    author_action(arm_obj, "attack", 36, [
        (0,  i0,     {"Pelvis": (0, 0, 0)}),
        (12, a_rear, {"Pelvis": (0, 0.22 * s, 0.34 * s)}),
        (17, a_rear, {"Pelvis": (0, 0.20 * s, 0.32 * s)}),
        (22, a_slam, {"Pelvis": (0, -0.24 * s, -0.10 * s)}),
        (26, a_slam, {"Pelvis": (0, -0.18 * s, -0.07 * s)}),
        (36, i0,     {"Pelvis": (0, 0, 0)}),
    ])
    d_fall = {"Root": (0, 88, 0), "Neck": (22, 0, 14), "Jaw": (34, 0, 0), "Arm_L": quad_leg(28, -24), "Arm_R": quad_leg(-18, 24)}
    author_action(arm_obj, "death", 54, [
        (0,  i0,     {"Root": (0, 0, 0)}),
        (16, a_rear, {"Root": (0, 0, 0.14 * s)}),
        (36, d_fall, {"Root": (0.65 * s, 0, 0.42 * s)}),
        (54, d_fall, {"Root": (0.65 * s, 0, 0.42 * s)}),
    ])

    out = NPC_OUT_DIR / "tztok_jad.glb"
    export_glb(out)
    return out


# ==============================================================================
# 6. GENERAL GRAARDOR (3,800-5,400 tris — Towering Ourg Bandos Warlord!)
# ==============================================================================
def build_general_graardor_glb():
    clear_scene()
    s = 1.56
    arm_obj = create_armature(
        "GraardorRig",
        make_human_bone_defs(scale=s, shoulder_w=0.31, hip_x=0.145, hunch_y=-0.04),
    )
    mb_body = HdosMeshBuilder("Graardor_Body")
    mb_armor = HdosMeshBuilder("Graardor_Armor")
    mb_eyes = HdosMeshBuilder("Graardor_Eyes")

    c_skin, c_skin_d, c_scar = "#6C7C62", "#485442", "#8E2824"
    c_iron, c_iron_hi, c_iron_d = "#545C64", "#84909C", "#2A3036"
    c_bronze = "#B88C38"
    c_leather, c_fur, c_fur_d = "#4C331E", "#5A422C", "#362618"
    c_bone, c_bone_d = "#E8DEC4", "#8E7E62"

    g = build_boss_humanoid_anatomy(
        mb_body, s=s, skin=c_skin, skin_d=c_skin_d, torso=c_skin, sleeves=c_skin,
        legs=c_skin_d, boots=c_iron_d, hands=c_skin_d,
        shoulder_w=0.31, hip_w=0.225, waist_w=0.210, chest_w=0.34,
        arm_r=1.50, leg_r=1.38, hip_x=0.145, hunch_y=-0.04,
        bare_chest=True, muscular=True, include_boots=False, belt_color=c_leather,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]
    hy = -0.04 * s

    # Massive sloping Ourg trapezius hood & diagonal crimson battle-scars
    mb_body.add_loft([
        {"c": (0, hy * 0.6, 1.38 * s), "rx": 0.34 * s, "ry": 0.195 * s, "n": 12, "w": cw},
        {"c": (0, hy * 0.85, 1.49 * s), "rx": 0.25 * s, "ry": 0.155 * s, "n": 12, "w": {"Chest": 0.55, "Neck": 0.45}},
        {"c": (0, hy, hz + 0.03 * s), "rx": 0.145 * s, "ry": 0.125 * s, "n": 12, "w": {"Neck": 0.60, "Head": 0.40}},
    ], color=c_skin, cap_bottom=True, cap_top=True, smooth=True)
    # Battle scars across scarred chest & right shoulder
    mb_body.add_limb([
        ((-0.18 * s, hy - 0.188 * s, 1.40 * s), 0.015 * s, 0.010 * s, cw),
        (( 0.02 * s, hy - 0.205 * s, 1.25 * s), 0.016 * s, 0.011 * s, cw),
        (( 0.16 * s, hy - 0.178 * s, 1.10 * s), 0.013 * s, 0.009 * s, {"Spine": 1.0}),
    ], color=c_scar, n_sides=6, smooth=False)
    mb_body.add_limb([
        ((-0.34 * s, hy - 0.08 * s, 1.36 * s), 0.012 * s, 0.009 * s, {"UpperArm_R": 1.0}),
        ((-0.38 * s, hy - 0.10 * s, 1.22 * s), 0.011 * s, 0.008 * s, {"UpperArm_R": 1.0}),
    ], color=c_scar, n_sides=5, smooth=False)

    # Fierce Ourg Warlord Head: Tusked War-Helm Jaw, heavy brow, blazing eyes & giant ivory tusks!
    mb_body.add_wedge((0.0, hy - 0.120 * s, hz + 0.156 * s), (0.185 * s, 0.072 * s, 0.044 * s), taper_top=(0.86, 0.72), color=c_skin_d, weights=hw, smooth=True)
    mb_body.add_wedge((0.0, hy - 0.106 * s, hz + 0.026 * s), (0.170 * s, 0.095 * s, 0.076 * s), taper_top=(0.88, 0.84), color=c_skin_d, weights=hw, smooth=True)
    # Riveted Iron War-Helm Brow Crown + Central War-Crest + Iron Jaw-Guard!
    mb_armor.add_loft([
        {"c": (0, hy * 1.15, hz + 0.165 * s), "rx": 0.106 * s, "ry": 0.118 * s, "n": 14, "w": hw},
        {"c": (0, hy * 1.15, hz + 0.222 * s), "rx": 0.108 * s, "ry": 0.120 * s, "n": 14, "w": hw},
        {"c": (0, hy * 1.15, hz + 0.256 * s), "rx": 0.074 * s, "ry": 0.084 * s, "n": 14, "w": hw},
    ], color=c_iron, ring_colors=[c_iron_d, c_iron_hi], cap_bottom=False, cap_top=True, smooth=False)
    mb_armor.add_wedge((0.0, hy * 1.15 - 0.02 * s, hz + 0.268 * s), (0.036 * s, 0.20 * s, 0.072 * s), taper_top=(0.35, 0.75), color=c_iron_hi, weights=hw, smooth=False)
    # Iron war-helm jaw plate framing lower mandible
    mb_armor.add_armor_plate(
        (0.0, hy * 1.15 - 0.118 * s, hz + 0.015 * s), 0.165 * s, 0.072 * s, 0.036 * s,
        color=c_iron, trim_color=c_bronze, curvature=0.28, weights=hw,
    )
    for sx in (-1.0, 1.0):
        mb_eyes.add_lobe((sx * 0.044 * s, hy * 1.15 - 0.120 * s, hz + 0.130 * s), (0.021 * s, 0.018 * s, 0.015 * s), "#FF7A18", hw, subdiv=2, smooth=True, ao_strength=0.02)
        # Cheek armor flaps
        mb_armor.add_armor_plate(
            (sx * 0.102 * s, hy * 1.15 - 0.04 * s, hz + 0.08 * s), 0.085 * s, 0.11 * s, 0.024 * s,
            color=c_iron_d, trim_color=c_iron_hi, curvature=0.18, weights=hw,
            rot_euler=(0.0, 0.0, sx * math.radians(-76)),
        )
        # Massive Upward-Curving Ivory Ourg War-Tusks jutting past the iron jaw-guard!
        mb_body.add_horn([
            ((sx * 0.066 * s, hy * 1.15 - 0.135 * s, hz + 0.026 * s), 0.026 * s, 0.026 * s, hw),
            ((sx * 0.094 * s, hy * 1.15 - 0.172 * s, hz + 0.084 * s), 0.017 * s, 0.017 * s, hw),
            ((sx * 0.082 * s, hy * 1.15 - 0.186 * s, hz + 0.148 * s), 0.003 * s, 0.003 * s, hw),
        ], color=c_bone, tip_color=c_bone_d, n_sides=8, weights=hw)

    # ICONIC GIANT SPIKED SKULL LEFT WAR-PAULDRON (Snugly seated domed iron shoulder cup + forward-facing colossal skull + 4 giant tusks!)
    ws_l = {"Chest": 0.45, "UpperArm_L": 0.55}
    mb_armor.add_lobe((0.32 * s, hy * 0.3, 1.43 * s), (0.21 * s, 0.22 * s, 0.17 * s), c_iron, ws_l, subdiv=2, smooth=False)
    mb_armor.add_lobe((0.36 * s, hy * 0.3, 1.32 * s), (0.18 * s, 0.19 * s, 0.12 * s), c_iron_d, ws_l, subdiv=2, smooth=False)
    # Sculpted Colossal Trophy Skull seated snugly atop Left Shoulder Pauldron!
    add_sculpted_skull(
        mb_body, mb_armor,
        center=(0.35 * s, hy * 0.2 - 0.05 * s, 1.49 * s),
        scale=1.48 * s,
        rot_euler=(math.radians(-10), math.radians(14), math.radians(-22)),
        bone_col=c_bone, bone_d=c_bone_d, dark_col="#161414",
        weights=ws_l, include_jaw=False, cranium_subdiv=2,
    )
    # 4 Colossal Curved Bone Horn-Spikes bristling out of the Giant Skull Pauldron!
    for dy, dz, tx, ty, tz in (
        (-0.08, 1.60, 0.56, -0.18, 1.92),
        ( 0.02, 1.64, 0.58,  0.04, 1.98),
        ( 0.12, 1.56, 0.54,  0.22, 1.84),
        (-0.03, 1.42, 0.60, -0.10, 1.55),
    ):
        mb_body.add_horn([
            ((0.36 * s, dy * s, dz * s), 0.044 * s, 0.044 * s, ws_l),
            (((0.36 + tx) * 0.52 * s, (dy + ty) * 0.5 * s, (dz + tz) * 0.52 * s), 0.026 * s, 0.026 * s, ws_l),
            ((tx * s, ty * s, tz * s), 0.004 * s, 0.004 * s, ws_l),
        ], color=c_bone, tip_color=c_bone_d, n_sides=8, weights=ws_l)

    # Heavy Bandos Studded Leather Baldric across scarred chest
    mb_body.add_limb([
        (( 0.27 * s, hy - 0.16 * s, 1.48 * s), 0.052 * s, 0.024 * s, cw),
        (( 0.00 * s, hy - 0.21 * s, 1.24 * s), 0.052 * s, 0.024 * s, cw),
        ((-0.24 * s, hy - 0.16 * s, 1.00 * s), 0.052 * s, 0.024 * s, {"Spine": 1.0}),
    ], color=c_leather, n_sides=8, smooth=False)
    for t in (0.2, 0.5, 0.8):
        px = (0.27 * (1 - t) - 0.24 * t) * s
        py = (hy - 0.16 - 0.05 * math.sin(t * math.pi)) * s
        pz = (1.48 * (1 - t) + 1.00 * t) * s
        mb_armor.add_lobe((px, py - 0.018 * s, pz), (0.024 * s, 0.016 * s, 0.024 * s), c_bronze, cw if t < 0.6 else {"Spine": 1.0}, subdiv=1, smooth=False)

    # ICONIC FUR-TRIMMED BANDOS WAR-KILT & LAYERED BEVELED IRON TASSETS (smoothly weighted!)
    mb_body.add_loft([
        {"c": (0, 0.0, 0.50 * s), "rx": 0.30 * s, "ry": 0.22 * s, "n": 14, "w": {"Pelvis": 0.35, "Thigh_L": 0.325, "Thigh_R": 0.325}},
        {"c": (0, 0.0, 0.72 * s), "rx": 0.275 * s, "ry": 0.20 * s, "n": 14, "w": {"Pelvis": 0.65, "Thigh_L": 0.175, "Thigh_R": 0.175}},
        {"c": (0, 0.0, 0.94 * s), "rx": 0.255 * s, "ry": 0.18 * s, "n": 14, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 1.03 * s), "rx": 0.245 * s, "ry": 0.17 * s, "n": 14, "w": {"Pelvis": 0.50, "Spine": 0.50}},
    ], color=c_leather, ring_colors=[c_fur, c_leather, c_leather], cap_bottom=True, cap_top=True, smooth=True)
    # Shaggy fur-trimmed hem tufts ringing the Bandos war-kilt!
    for k in range(14):
        ang = 2.0 * math.pi * k / 14.0
        ca, sa = math.cos(ang), math.sin(ang)
        tw = {"Pelvis": 0.40, "Thigh_L": 0.60} if ca > 0.15 else ({"Pelvis": 0.40, "Thigh_R": 0.60} if ca < -0.15 else {"Pelvis": 0.4, "Thigh_L": 0.3, "Thigh_R": 0.3})
        mb_body.add_fur_tuft(
            (ca * 0.295 * s, sa * 0.215 * s, 0.55 * s),
            direction=(ca * 0.28, sa * 0.28, -1.0),
            length=0.16 * s, width=0.075 * s, color=c_fur, tip_color=c_fur_d, weights=tw,
        )
    # 4 Layered Beveled Iron Bandos Tasset Plates hugging hips & thighs smoothly + Heavy Bandos Belt Buckle!
    for k, (ang_deg, tilt_x, tilt_y, tw) in enumerate((
        (0,    10,   0, {"Pelvis": 0.5, "Thigh_L": 0.25, "Thigh_R": 0.25}),
        (84,    0,  14, {"Pelvis": 0.4, "Thigh_L": 0.6}),
        (-84,   0, -14, {"Pelvis": 0.4, "Thigh_R": 0.6}),
        (180, -10,   0, {"Pelvis": 0.5, "Thigh_L": 0.25, "Thigh_R": 0.25}),
    )):
        rad = math.radians(ang_deg)
        mb_armor.add_armor_plate(
            (math.sin(rad) * 0.275 * s, -math.cos(rad) * 0.205 * s, 0.77 * s),
            width=0.26 * s, height=0.33 * s, depth=0.044 * s,
            color=c_iron if k % 2 == 0 else c_iron_d, trim_color=c_bronze, curvature=0.22,
            weights=tw, rot_euler=(math.radians(tilt_x), math.radians(tilt_y), rad),
        )
    # Giant iron war-belt buckle
    mb_armor.add_box((0.0, -0.205 * s, 0.97 * s), (0.18 * s, 0.068 * s, 0.135 * s), color=c_iron_hi, bevel=0.018 * s, weights={"Spine": 1.0})
    mb_armor.add_box((0.0, -0.238 * s, 0.97 * s), (0.095 * s, 0.032 * s, 0.072 * s), color=c_bronze, bevel=0.008 * s, weights={"Spine": 1.0})

    # Spiked Bandos Iron Greaves & Armored Boots grounded flush at Z = 0.000!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh, ft = f"Shin_{side}", f"Foot_{side}"
        lx = sx * 0.145 * s
        mb_armor.add_loft([
            {"c": (lx, 0.005 * s, 0.12 * s), "rx": 0.098 * s, "ry": 0.102 * s, "n": 10, "w": {sh: 1.0}},
            {"c": (lx, 0.000 * s, 0.38 * s), "rx": 0.114 * s, "ry": 0.118 * s, "n": 10, "w": {sh: 1.0}},
            {"c": (lx, -0.015 * s, 0.48 * s), "rx": 0.124 * s, "ry": 0.128 * s, "n": 10, "w": {sh: 0.7, f"Thigh_{side}": 0.3}},
        ], color=c_iron_d, ring_colors=[c_iron_d, c_iron], cap_bottom=True, cap_top=True, smooth=False)
        # Knee guard spike
        mb_armor.add_horn([
            ((lx, -0.125 * s, 0.46 * s), 0.028 * s, 0.028 * s, {sh: 1.0}),
            ((lx, -0.22 * s, 0.50 * s), 0.004 * s, 0.004 * s, {sh: 1.0}),
        ], color=c_iron_hi, tip_color=c_iron_d, n_sides=6, weights={sh: 1.0}, smooth=False)
        # Heavy flat-soled iron sabaton boot flush at Z = 0.000
        mb_armor.add_loft([
            {"c": (lx, -0.055 * s, 0.000),      "rx": 0.105 * s, "ry": 0.155 * s, "n": 10, "w": {ft: 1.0}},
            {"c": (lx, -0.055 * s, 0.095 * s),  "rx": 0.095 * s, "ry": 0.142 * s, "n": 10, "w": {ft: 1.0}},
            {"c": (lx, -0.020 * s, 0.135 * s),  "rx": 0.082 * s, "ry": 0.100 * s, "n": 10, "w": {ft: 1.0}},
        ], color=c_iron, cap_bottom=True, cap_top=True, smooth=False)

    # Left iron wrist bracer
    mb_armor.add_loft([
        {"c": (0.345 * s, hy - 0.022 * s, g["z_wri"] + 0.01 * s), "rx": 0.096 * s, "ry": 0.098 * s, "n": 10, "w": {"Forearm_L": 0.7, "Hand_L": 0.3}},
        {"c": (0.340 * s, hy + 0.002 * s, g["z_elb"] - 0.04 * s), "rx": 0.104 * s, "ry": 0.106 * s, "n": 10, "w": {"Forearm_L": 1.0}},
    ], color=c_iron_d, cap_bottom=True, cap_top=True, smooth=False)

    # COLOSSAL SPIKED IRON BANDOS WAR-GAUNTLET / CESTUS on Right Forearm & Fist!
    mb_armor.add_loft([
        {"c": (-0.345 * s, hy - 0.025 * s, g["z_wri"]),            "rx": 0.118 * s, "ry": 0.120 * s, "n": 12, "w": {"Forearm_R": 0.55, "Hand_R": 0.45}},
        {"c": (-0.340 * s, hy + 0.004 * s, g["z_elb"] - 0.01 * s), "rx": 0.132 * s, "ry": 0.135 * s, "n": 12, "w": {"Forearm_R": 1.0}},
    ], color=c_iron, cap_bottom=True, cap_top=True, smooth=False)
    # Elbow gauntlet horn-spike
    mb_armor.add_horn([
        ((-0.44 * s, hy + 0.06 * s, g["z_elb"]), 0.036 * s, 0.036 * s, {"Forearm_R": 1.0}),
        ((-0.58 * s, hy + 0.16 * s, g["z_elb"] + 0.12 * s), 0.004 * s, 0.004 * s, {"Forearm_R": 1.0}),
    ], color=c_iron_hi, tip_color=c_iron_d, n_sides=6, weights={"Forearm_R": 1.0}, smooth=False)

    def build_bandos_cestus(m):
        m.add_box((0.0, 0.0, 0.04 * s), (0.21 * s, 0.22 * s, 0.22 * s), color=c_iron_d, bevel=0.032 * s, smooth=False)
        m.add_ring((0.0, 0.0, -0.05 * s), major_radius=0.105 * s, minor_radius=0.022 * s, color=c_bronze, major_seg=10, minor_seg=6, smooth=False)
        for sy in (-0.072, -0.024, 0.024, 0.072):
            m.add_horn([
                ((0.0, sy * s, 0.12 * s), 0.028 * s, 0.028 * s, None),
                ((-0.02 * s, (sy - 0.03) * s, 0.29 * s), 0.004 * s, 0.004 * s, None),
            ], color=c_iron_hi, tip_color=c_iron_d, n_sides=6, smooth=False)
    add_socket_attachment_to_mb(mb_armor, arm_obj, "Weapon_R", build_bandos_cestus)

    mb_body.finalize(make_hdos_material("HDOS_Graardor_Body", pbr="matte"), arm_obj)
    mb_armor.finalize(make_hdos_material("HDOS_Graardor_Armor", pbr="metal"), arm_obj)
    mb_eyes.finalize(make_hdos_material("HDOS_Graardor_Eyes", pbr="emissive", emissive_hex="#F45C10", emissive_strength=1.35), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", heavy=True, hunch_pitch=10.0)

    out = NPC_OUT_DIR / "general_graardor.glb"
    export_glb(out)
    return out


# ==============================================================================
# 7. GIANT MOLE (3,200-4,600 tris — Subterranean Star-Nosed Digging Mole Boss!)
# ==============================================================================
def build_giant_mole_glb():
    clear_scene()
    bones = [
        ("Root",     (0.0,  0.00, 0.00), (0.0,  0.00, 0.16), None,     None),
        ("Body",     (0.0,  0.16, 0.80), (0.0, -0.50, 0.84), "Root",   None),
        ("Head",     (0.0, -0.50, 0.84), (0.0, -1.04, 0.72), "Body",   None),
        ("Nose",     (0.0, -1.04, 0.72), (0.0, -1.42, 0.65), "Head",   None),
        ("Tail",     (0.0,  0.96, 0.56), (0.0,  1.32, 0.44), "Body",   None),
        ("Arm_L",    ( 0.56, -0.44, 0.62), ( 0.78, -0.68, 0.24), "Body",  None),
        ("Paw_L",    ( 0.78, -0.68, 0.24), ( 0.90, -0.96, 0.06), "Arm_L", None),
        ("Arm_R",    (-0.56, -0.44, 0.62), (-0.78, -0.68, 0.24), "Body",  None),
        ("Paw_R",    (-0.78, -0.68, 0.24), (-0.90, -0.96, 0.06), "Arm_R", None),
        ("Leg_BL",   ( 0.46,  0.54, 0.52), ( 0.56,  0.58, 0.08), "Body",  None),
        ("Leg_BR",   (-0.46,  0.54, 0.52), (-0.56,  0.58, 0.08), "Body",  None),
    ]
    arm_obj = create_armature("GiantMoleRig", bones)
    mb_fur = HdosMeshBuilder("GiantMole_VelvetFur")
    mb_flesh = HdosMeshBuilder("GiantMole_SnoutClaws")

    c_fur, c_fur_d, c_fur_hi, c_belly = "#46372D", "#2E231C", "#5B493C", "#6E5A4A"
    c_pink, c_pink_hi, c_pink_d = "#EB8E98", "#F8ACB4", "#C26674"
    c_claw, c_claw_d = "#EAE0C6", "#9A8E74"
    bw, hw, nw = {"Body": 1.0}, {"Head": 1.0}, {"Nose": 1.0}

    # 1. Wide Velvety Charcoal-Brown Hunched Mole Body (8-ring muscular burrowing torso!)
    mb_fur.add_limb([
        ((0.0,  1.12, 0.52), 0.32, 0.30, bw),
        ((0.0,  0.90, 0.68), 0.58, 0.52, bw),
        ((0.0,  0.60, 0.82), 0.76, 0.66, bw),
        ((0.0,  0.24, 0.90), 0.84, 0.74, bw),
        ((0.0, -0.14, 0.91), 0.84, 0.75, bw),
        ((0.0, -0.46, 0.86), 0.74, 0.66, {"Body": 0.70, "Head": 0.30}),
        ((0.0, -0.72, 0.80), 0.54, 0.48, {"Body": 0.25, "Head": 0.75}),
    ], color=c_fur, n_sides=20, smooth=True,
       color_fn=lambda fc, *_: c_belly if fc.z < 0.38 else (c_fur_d if fc.z > 1.32 else (c_fur_hi if abs(fc.x) > 0.64 else c_fur)))

    # Smoothly blended hunched burrowing shoulder humps & haunches (same charcoal-brown velvet tone — zero harsh sphere seams!)
    for sx in (-1.0, 1.0):
        mb_fur.add_lobe((sx * 0.40, -0.34, 1.02), (0.38, 0.42, 0.34), c_fur, bw, subdiv=2, smooth=True)
        mb_fur.add_lobe((sx * 0.38,  0.50, 0.86), (0.36, 0.40, 0.32), c_fur, bw, subdiv=2, smooth=True)

    # Rich Layered Velvety Fur Tufts along hunched neck scruff, spine crest, flanks & haunches!
    for py, pz, r_w, r_l in (
        (-0.62, 1.24, 0.14, 0.28), (-0.40, 1.46, 0.16, 0.34),
        (-0.14, 1.58, 0.17, 0.36), ( 0.16, 1.60, 0.17, 0.36),
        ( 0.46, 1.48, 0.15, 0.32), ( 0.76, 1.22, 0.14, 0.28),
    ):
        mb_fur.add_fur_tuft((0.0, py, pz), direction=(0.0, 0.85, 0.30), length=r_l, width=r_w, color=c_fur_d, tip_color=c_fur_hi, weights=bw)
        for sx in (-1.0, 1.0):
            mb_fur.add_fur_tuft((sx * 0.44, py, pz - 0.18), direction=(sx * 0.58, 0.70, -0.15), length=r_l * 0.92, width=r_w * 0.88, color=c_fur, tip_color=c_fur_d, weights=bw)
            mb_fur.add_fur_tuft((sx * 0.68, py + 0.05, pz - 0.48), direction=(sx * 0.65, 0.55, -0.45), length=r_l * 0.85, width=r_w * 0.82, color=c_fur_hi, tip_color=c_fur_d, weights=bw)

    # Tapered furry head transitioning seamlessly to iconic fleshy pink mole snout!
    mb_fur.add_limb([
        ((0.0, -0.66, 0.80), 0.50, 0.44, hw),
        ((0.0, -0.84, 0.77), 0.40, 0.35, hw),
        ((0.0, -0.98, 0.74), 0.29, 0.25, {"Head": 0.60, "Nose": 0.40}),
        ((0.0, -1.12, 0.71), 0.19, 0.16, {"Head": 0.22, "Nose": 0.78}),
    ], color=c_fur_d, ring_colors=[c_fur, c_fur_hi, c_fur_d], n_sides=16, smooth=True)
    # Thick layered cheek fur ruffs framing the mole face
    for sx in (-1.0, 1.0):
        for kz, ky in ((-0.10, -0.78), (-0.01, -0.82), (0.08, -0.86), (0.16, -0.80)):
            mb_fur.add_fur_tuft(
                (sx * 0.34, ky, 0.76 + kz), direction=(sx * 0.85, 0.45, -0.12),
                length=0.24, width=0.095, color=c_fur_hi, tip_color=c_fur_d, weights=hw,
            )

    # 2. ICONIC PINK STAR-NOSED SNOUT WITH 14 RADIAL FLESHY FEELERS!
    mb_flesh.add_limb([
        ((0.0, -1.04, 0.72), 0.21, 0.18, {"Head": 0.25, "Nose": 0.75}),
        ((0.0, -1.24, 0.68), 0.15, 0.13, nw),
        ((0.0, -1.40, 0.65), 0.108, 0.096, nw),
    ], color=c_pink, ring_colors=[c_pink_d, c_pink], n_sides=14, smooth=True)
    # Central fleshy nose ring framing nostrils
    mb_flesh.add_ring((0.0, -1.40, 0.65), major_radius=0.082, minor_radius=0.022, color=c_pink_hi, major_seg=14, minor_seg=6, weights=nw, rot_euler=(math.radians(90), 0.0, 0.0))
    for sx in (-1.0, 1.0):
        mb_flesh.add_lobe((sx * 0.036, -1.42, 0.66), (0.022, 0.018, 0.020), "#762E3A", nw, subdiv=1, smooth=True, ao_strength=0.1)
    # 14 Sculpted Fleshy Pink Star-Nose Feeler Rays radiating like a true star-nosed mole!
    for k in range(14):
        ang = 2.0 * math.pi * k / 14.0
        ca, sa = math.cos(ang), math.sin(ang)
        ray_len = 0.175 if (k % 2 == 0) else 0.142
        p0 = (ca * 0.068, -1.39, 0.65 + sa * 0.060)
        p1 = (ca * (0.068 + ray_len * 0.60), -1.45, 0.65 + sa * (0.060 + ray_len * 0.56))
        p2 = (ca * (0.068 + ray_len), -1.48, 0.65 + sa * (0.060 + ray_len * 0.90))
        mb_flesh.add_horn([
            (p0, 0.024, 0.024, nw),
            (p1, 0.018, 0.018, nw),
            (p2, 0.004, 0.004, nw),
        ], color=c_pink, tip_color=c_pink_hi, n_sides=7, weights=nw)

    # Tiny blind squinting dark mole eyes & buck mole incisors under snout!
    for sx in (-1.0, 1.0):
        mb_flesh.add_lobe((sx * 0.22, -0.95, 0.85), (0.028, 0.028, 0.024), "#121010", hw, subdiv=1, smooth=True, ao_strength=0.1)
        mb_flesh.add_box((sx * 0.042, -1.28, 0.55), (0.042, 0.026, 0.072), color=c_claw, bevel=0.008, weights=hw)
        # Long pale mole whiskers
        for wy, wz in ((-1.14, 0.68), (-1.20, 0.63)):
            mb_flesh.add_horn([
                ((sx * 0.14, wy, wz), 0.009, 0.009, nw),
                ((sx * 0.36, wy - 0.04, wz - 0.02), 0.002, 0.002, nw),
            ], color=c_claw_d, tip_color=c_claw, n_sides=4, weights=nw)

    # Stubby fleshy pink mole tail
    mb_flesh.add_limb([
        ((0.0, 0.96, 0.56), 0.075, 0.072, {"Body": 0.30, "Tail": 0.70}),
        ((0.0, 1.16, 0.49), 0.052, 0.050, {"Tail": 1.0}),
        ((0.0, 1.34, 0.43), 0.028, 0.028, {"Tail": 1.0}),
    ], color=c_pink_d, ring_colors=[c_pink_d, c_pink], n_sides=8, smooth=True)

    # 3. MASSIVE SPLAYED PINK DIGGING SHOVEL-PAWS w/ 5 CURVED IVORY CLAWS EACH (grounded flat at Z=0.000!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        aw, pw = f"Arm_{side}", f"Paw_{side}"
        mb_fur.add_limb([
            ((sx * 0.54, -0.44, 0.64), 0.26, 0.24, {"Body": 0.40, aw: 0.60}),
            ((sx * 0.68, -0.58, 0.42), 0.23, 0.21, {aw: 0.85, pw: 0.15}),
            ((sx * 0.78, -0.68, 0.24), 0.21, 0.19, {aw: 0.45, pw: 0.55}),
        ], color=c_fur_d, n_sides=10, smooth=True)

        # Wide muscular pink shovel palm flat at Z = 0.000!
        mb_flesh.add_loft([
            {"c": (sx * 0.88, -0.84, 0.000), "rx": 0.30, "ry": 0.24, "n": 12, "w": {pw: 1.0}},
            {"c": (sx * 0.88, -0.84, 0.135), "rx": 0.31, "ry": 0.25, "n": 12, "w": {pw: 1.0}},
            {"c": (sx * 0.86, -0.80, 0.235), "rx": 0.22, "ry": 0.18, "n": 12, "w": {pw: 1.0}},
        ], color=c_pink, ring_colors=[c_pink_d, c_pink], cap_bottom=True, cap_top=True, smooth=True)

        # 5 Huge Curved Beveled Ivory Digging Claws per Shovel Paw!
        for ci in range(5):
            off_x = sx * (0.64 + ci * 0.115)
            fan = sx * (ci - 2.0) * 0.032
            # Fleshy digit knuckle
            mb_flesh.add_lobe((off_x, -1.02, 0.115), (0.046, 0.064, 0.044), c_pink_d, {pw: 1.0}, subdiv=1, smooth=True)
            # Curved digging talon tapering down cleanly to Z = 0.015
            mb_flesh.add_horn([
                ((off_x,             -1.04, 0.135), 0.038, 0.036, {pw: 1.0}),
                ((off_x + fan,       -1.24, 0.112), 0.028, 0.026, {pw: 1.0}),
                ((off_x + fan * 1.5, -1.39, 0.056), 0.016, 0.014, {pw: 1.0}),
                ((off_x + fan * 1.8, -1.46, 0.014), 0.004, 0.004, {pw: 1.0}),
            ], color=c_claw, tip_color=c_claw_d, n_sides=6, weights={pw: 1.0}, smooth=False)

        # Sturdy Rear Burrowing Feet grounded flush at Z = 0.000!
        lw = f"Leg_B{side}"
        mb_fur.add_limb([
            ((sx * 0.46, 0.54, 0.54), 0.22, 0.22, {"Body": 0.35, lw: 0.65}),
            ((sx * 0.54, 0.58, 0.14), 0.16, 0.17, {lw: 1.0}),
        ], color=c_fur_d, n_sides=10, smooth=True)
        mb_flesh.add_loft([
            {"c": (sx * 0.56, 0.52, 0.000), "rx": 0.18, "ry": 0.22, "n": 10, "w": {lw: 1.0}},
            {"c": (sx * 0.56, 0.52, 0.105), "rx": 0.17, "ry": 0.21, "n": 10, "w": {lw: 1.0}},
            {"c": (sx * 0.56, 0.54, 0.155), "rx": 0.13, "ry": 0.15, "n": 10, "w": {lw: 1.0}},
        ], color=c_pink_d, cap_bottom=True, cap_top=True, smooth=True)
        for ci in (-1, 0, 1):
            mb_flesh.add_horn([
                ((sx * 0.56 + ci * 0.08, 0.34, 0.08), 0.026, 0.024, {lw: 1.0}),
                ((sx * 0.56 + ci * 0.10, 0.16, 0.015), 0.004, 0.004, {lw: 1.0}),
            ], color=c_claw, tip_color=c_claw_d, n_sides=5, weights={lw: 1.0}, smooth=False)

    mb_fur.finalize(make_hdos_material("HDOS_GiantMole_Fur", pbr="fur"), arm_obj)
    mb_flesh.finalize(make_hdos_material("HDOS_GiantMole_FleshClaws", pbr="matte"), arm_obj)

    ia = {"Body": (0, 0, 0), "Head": (2, 0, 4), "Nose": (6, 0, 10), "Tail": (0, 0, -10)}
    ib = {"Body": (3, 0, 4), "Head": (-8, 0, -10), "Nose": (-12, 0, -18), "Tail": (0, 0, 18)}
    author_action(arm_obj, "idle", 72, [
        (0,  ia, {"Body": (0, 0, 0)}),
        (18, {"Body": (2, 0, 2), "Nose": (10, 0, -12)}, {"Body": (0, 0, 0.02)}),
        (36, ib, {"Body": (0, 0, 0.04)}),
        (54, {"Body": (1, 0, -2), "Nose": (-8, 0, 14)}, {"Body": (0, 0, 0.02)}),
        (72, ia, {"Body": (0, 0, 0)}),
    ])
    wa = {"Body": (4, 6, -6), "Arm_L": quad_leg(36), "Paw_L": (-14, 0, 0), "Arm_R": quad_leg(-24), "Leg_BR": quad_leg(24), "Leg_BL": quad_leg(-20)}
    wb = {"Body": (4, -6, 6), "Arm_R": quad_leg(36), "Paw_R": (-14, 0, 0), "Arm_L": quad_leg(-24), "Leg_BL": quad_leg(24), "Leg_BR": quad_leg(-20)}
    author_action(arm_obj, "walk", 36, [
        (0,  wa, {"Body": (0, 0, -0.02)}),
        (9,  {"Body": (2, 0, 0)}, {"Body": (0, 0, 0.02)}),
        (18, wb, {"Body": (0, 0, -0.02)}),
        (27, {"Body": (2, 0, 0)}, {"Body": (0, 0, 0.02)}),
        (36, wa, {"Body": (0, 0, -0.02)}),
    ])
    # Burrowing shovel-paw lunge attack (rears up flashing claws -> forward claw-slash lunge with snout clear of floor!)
    aa = {"Body": (-26, 0, 0), "Head": (-14, 0, 0), "Nose": (-10, 0, 0), "Arm_L": quad_leg(78, -20), "Paw_L": (-24, 0, 0), "Arm_R": quad_leg(78, 20), "Paw_R": (-24, 0, 0)}
    ab = {"Body": (8, 0, 0), "Head": (4, 0, 0), "Nose": (-4, 0, 0), "Arm_L": quad_leg(46, -12), "Paw_L": (18, 0, 0), "Arm_R": quad_leg(46, 12), "Paw_R": (18, 0, 0)}
    author_action(arm_obj, "attack", 30, [
        (0,  ia, {"Body": (0, 0, 0)}),
        (10, aa, {"Body": (0, 0.08, 0.20)}),
        (16, ab, {"Body": (0, -0.24, 0.02)}),
        (21, ab, {"Body": (0, -0.16, 0.01)}),
        (30, ia, {"Body": (0, 0, 0)}),
    ])
    dd = {"Root": (0, 174, 0), "Arm_L": (24, 30, 0), "Arm_R": (24, -30, 0)}
    author_action(arm_obj, "death", 45, [
        (0,  ia, {"Root": (0, 0, 0)}),
        (12, aa, {"Root": (0, 0, 0.10)}),
        (28, dd, {"Root": (0, 0, 1.15)}),
        (45, dd, {"Root": (0, 0, 1.15)}),
    ])

    out = NPC_OUT_DIR / "giant_mole.glb"
    export_glb(out)
    return out


# ==============================================================================
# 8. OBOR (3,600-5,000 tris — Hill Giant Boss w/ Horned Helm, Chained Pauldrons & Spiked Club!)
# ==============================================================================
def build_obor_glb():
    clear_scene()
    s = 1.62  # ~2.95m towering Hill Giant Boss!
    arm_obj = create_armature(
        "OborRig",
        make_human_bone_defs(scale=s, shoulder_w=0.30, hip_x=0.140, hunch_y=-0.065),
    )
    mb_body = HdosMeshBuilder("Obor_Body")
    mb_iron = HdosMeshBuilder("Obor_IronArmor")
    mb_eyes = HdosMeshBuilder("Obor_Eyes")

    c_skin, c_skin_d, c_scar = "#9A8662", "#705F44", "#8A362E"
    c_hair, c_hair_d = "#3D2A1A", "#24180E"
    c_leather, c_leather_d, c_stitch = "#6E3E1E", "#482812", "#D0BE9C"
    c_iron, c_iron_hi, c_iron_d = "#4C535B", "#7C8690", "#262B30"
    c_bone, c_bone_d = "#E6DAC0", "#8C7D62"
    c_club, c_club_d = "#5B371C", "#3A2210"

    g = build_boss_humanoid_anatomy(
        mb_body, s=s, skin=c_skin, skin_d=c_skin_d, torso=c_skin, sleeves=c_skin,
        legs=c_skin, boots=c_leather_d, hands=c_skin_d,
        shoulder_w=0.30, hip_w=0.225, waist_w=0.215, chest_w=0.33,
        arm_r=1.46, leg_r=1.35, hip_x=0.140, hunch_y=-0.065,
        bare_chest=True, muscular=True, include_boots=True, boot_cuff=True, belt_color=c_leather_d,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]
    hy = -0.065 * s
    hy_h = hy * 1.15

    # Massive hunched giant trapezius & battle scars
    mb_body.add_loft([
        {"c": (0, hy * 0.65, 1.38 * s), "rx": 0.33 * s, "ry": 0.195 * s, "n": 12, "w": cw},
        {"c": (0, hy * 0.90, 1.49 * s), "rx": 0.24 * s, "ry": 0.155 * s, "n": 12, "w": {"Chest": 0.55, "Neck": 0.45}},
        {"c": (0, hy_h, hz + 0.02 * s), "rx": 0.14 * s, "ry": 0.120 * s, "n": 12, "w": {"Neck": 0.60, "Head": 0.40}},
    ], color=c_skin, cap_bottom=True, cap_top=True, smooth=True)
    # Battle scars across chest & belly
    mb_body.add_limb([
        (( 0.16 * s, hy - 0.195 * s, 1.38 * s), 0.015 * s, 0.010 * s, cw),
        ((-0.06 * s, hy - 0.205 * s, 1.24 * s), 0.016 * s, 0.010 * s, cw),
        ((-0.18 * s, hy - 0.180 * s, 1.12 * s), 0.013 * s, 0.009 * s, {"Spine": 1.0}),
    ], color=c_scar, n_sides=5, smooth=False)

    # Fierce Hill Giant Face: heavy brow, crooked jaw tusks, matted giant hair & braided chin beard!
    mb_body.add_wedge((0.0, hy_h - 0.118 * s, hz + 0.152 * s), (0.185 * s, 0.072 * s, 0.044 * s), taper_top=(0.88, 0.72), color=c_skin_d, weights=hw, smooth=True)
    mb_body.add_wedge((0.0, hy_h - 0.104 * s, hz + 0.026 * s), (0.165 * s, 0.095 * s, 0.074 * s), taper_top=(0.88, 0.85), color=c_skin_d, weights=hw, smooth=True)
    for sx in (-1.0, 1.0):
        mb_eyes.add_lobe((sx * 0.044 * s, hy_h - 0.116 * s, hz + 0.126 * s), (0.020 * s, 0.016 * s, 0.014 * s), "#FFB628", hw, subdiv=1, smooth=True, ao_strength=0.02)
        mb_body.add_horn([
            ((sx * 0.048 * s, hy_h - 0.130 * s, hz + 0.028 * s), 0.018 * s, 0.018 * s, hw),
            ((sx * 0.058 * s, hy_h - 0.148 * s, hz + 0.082 * s), 0.003 * s, 0.003 * s, hw),
        ], color=c_bone, tip_color=c_bone_d, n_sides=6, weights=hw)
    # Shaggy matted hair falling from under helm + coarse chin beard tufts
    for k in range(5):
        ang = math.radians(-110 + k * 55)
        mb_body.add_fur_tuft(
            (math.sin(ang) * 0.10 * s, hy_h + math.cos(ang) * 0.10 * s, hz + 0.14 * s),
            direction=(math.sin(ang) * 0.35, math.cos(ang) * 0.45, -1.0),
            length=0.22 * s, width=0.062 * s, color=c_hair, tip_color=c_hair_d, weights=hw,
        )
    for bx in (-0.045, 0.0, 0.045):
        mb_body.add_fur_tuft(
            (bx * s, hy_h - 0.105 * s, hz + 0.01 * s), direction=(bx * 0.8, -0.35, -1.0),
            length=0.14 * s, width=0.048 * s, color=c_hair, tip_color=c_hair_d, weights=hw,
        )

    # HORNED RIVETED IRON WAR-HELM!
    mb_iron.add_loft([
        {"c": (0.0, hy_h, hz + 0.150 * s), "rx": 0.112 * s, "ry": 0.124 * s, "n": 12, "w": hw},
        {"c": (0.0, hy_h, hz + 0.195 * s), "rx": 0.116 * s, "ry": 0.128 * s, "n": 12, "w": hw},
        {"c": (0.0, hy_h, hz + 0.252 * s), "rx": 0.102 * s, "ry": 0.112 * s, "n": 12, "w": hw},
        {"c": (0.0, hy_h, hz + 0.290 * s), "rx": 0.056 * s, "ry": 0.064 * s, "n": 12, "w": hw},
    ], color=c_iron, ring_colors=[c_iron_d, c_iron, c_iron_hi], cap_bottom=False, cap_top=True, smooth=False)
    # Riveted browband & central iron nasal guard + crest ridge
    mb_iron.add_ring((0.0, hy_h, hz + 0.164 * s), major_radius=0.116 * s, minor_radius=0.016 * s, color=c_iron_d, major_seg=10, minor_seg=4, weights=hw, smooth=False)
    mb_iron.add_box((0.0, hy_h - 0.124 * s, hz + 0.120 * s), (0.032 * s, 0.026 * s, 0.105 * s), color=c_iron_hi, weights=hw)
    mb_iron.add_wedge((0.0, hy_h + 0.01 * s, hz + 0.285 * s), (0.034 * s, 0.21 * s, 0.068 * s), taper_top=(0.35, 0.72), color=c_iron_hi, weights=hw, smooth=False)
    for k in range(5):
        ang = math.radians(-68 + k * 34)
        mb_iron.add_box((math.sin(ang) * 0.124 * s, hy_h - math.cos(ang) * 0.132 * s, hz + 0.164 * s), (0.016 * s, 0.016 * s, 0.016 * s), c_iron_hi, weights=hw)
    # Twin Massive Sweeping War-Helm Horns with iron collars + cheek plates!
    for sx in (-1.0, 1.0):
        mb_iron.add_ring(
            (sx * 0.115 * s, hy_h - 0.01 * s, hz + 0.212 * s), major_radius=0.038 * s, minor_radius=0.014 * s,
            color=c_iron_d, major_seg=8, minor_seg=4, weights=hw, rot_euler=(0.0, sx * math.radians(78), 0.0), smooth=False,
        )
        mb_body.add_horn([
            ((sx * 0.112 * s, hy_h - 0.01 * s, hz + 0.212 * s), 0.036 * s, 0.036 * s, hw),
            ((sx * 0.235 * s, hy_h - 0.04 * s, hz + 0.275 * s), 0.028 * s, 0.028 * s, hw),
            ((sx * 0.285 * s, hy_h - 0.11 * s, hz + 0.378 * s), 0.016 * s, 0.016 * s, hw),
            ((sx * 0.220 * s, hy_h - 0.17 * s, hz + 0.450 * s), 0.004 * s, 0.004 * s, hw),
        ], color=c_bone, tip_color=c_bone_d, n_sides=6, weights=hw)
        mb_iron.add_armor_plate(
            (sx * 0.106 * s, hy_h - 0.035 * s, hz + 0.095 * s), 0.088 * s, 0.120 * s, 0.024 * s,
            color=c_iron_d, trim_color=c_iron_hi, curvature=0.18, weights=hw,
            rot_euler=(0.0, 0.0, sx * math.radians(-78)),
        )

    # CHAINED IRON SHOULDER PAULDRONS (Snugly domed layered iron shoulder guards + 3D interlocking chest chains!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua = f"UpperArm_{side}"
        wp = {"Chest": 0.45, ua: 0.55}
        # Domed beveled hammered iron shoulder cap + lower articulated pauldron lame hugging the deltoid!
        mb_iron.add_lobe((sx * 0.31 * s, hy, 1.43 * s), (0.175 * s, 0.185 * s, 0.145 * s), c_iron, wp, subdiv=2, smooth=False)
        mb_iron.add_lobe((sx * 0.35 * s, hy, 1.32 * s), (0.150 * s, 0.160 * s, 0.100 * s), c_iron_d, wp, subdiv=2, smooth=False)
        # Rivet studs & vertical iron shoulder spike
        for dy in (-0.08, 0.0, 0.08):
            mb_iron.add_box((sx * 0.38 * s, hy + dy * s, 1.44 * s), (0.024 * s, 0.024 * s, 0.024 * s), c_iron_hi, weights=wp)
        mb_iron.add_horn([
            ((sx * 0.34 * s, hy, 1.50 * s), 0.036 * s, 0.036 * s, wp),
            ((sx * 0.46 * s, hy - 0.02 * s, 1.72 * s), 0.004 * s, 0.004 * s, wp),
        ], color=c_iron_hi, tip_color=c_iron_d, n_sides=6, weights=wp, smooth=False)

        # Riveted Iron Forearm Bracers
        fa = f"Forearm_{side}"
        mb_iron.add_loft([
            {"c": (sx * 0.335 * s, hy - 0.016 * s, g["z_wri"] + 0.02 * s), "rx": 0.095 * s, "ry": 0.096 * s, "n": 8, "w": {fa: 0.75, f"Hand_{side}": 0.25}},
            {"c": (sx * 0.330 * s, hy + 0.004 * s, g["z_elb"] - 0.04 * s), "rx": 0.104 * s, "ry": 0.106 * s, "n": 8, "w": {fa: 1.0}},
        ], color=c_iron_d, ring_colors=[c_iron], cap_bottom=True, cap_top=True, smooth=False)

    # Heavy Sculpted Interlocking Iron Chains proudly crossing Chest & Back (zero chest poke-through!)
    add_chain_links(
        mb_iron, (-0.28 * s, hy - 0.215 * s, 1.40 * s), (0.28 * s, hy - 0.215 * s, 1.40 * s),
        n_links=5, link_r=0.048 * s, tube_r=0.016 * s, color=c_iron_hi,
        weights_start=cw, weights_end=cw, sag=0.08 * s,
    )
    add_chain_links(
        mb_iron, (0.27 * s, hy - 0.210 * s, 1.38 * s), (-0.23 * s, hy - 0.205 * s, 0.98 * s),
        n_links=5, link_r=0.046 * s, tube_r=0.015 * s, color=c_iron,
        weights_start=cw, weights_end={"Spine": 1.0}, sag=0.04 * s,
    )
    add_chain_links(
        mb_iron, (-0.28 * s, hy + 0.210 * s, 1.40 * s), (0.28 * s, hy + 0.210 * s, 1.40 * s),
        n_links=5, link_r=0.048 * s, tube_r=0.015 * s, color=c_iron_d,
        weights_start=cw, weights_end=cw, sag=0.07 * s,
    )

    # STITCHED LEATHER BELT, LOINCLOTH & HANGING SKULL TROPHY!
    mb_body.add_loft([
        {"c": (0.0, 0.0, 0.86 * s), "rx": 0.252 * s, "ry": 0.175 * s, "n": 14, "w": {"Pelvis": 0.85, "Spine": 0.15}},
        {"c": (0.0, 0.0, 0.99 * s), "rx": 0.246 * s, "ry": 0.170 * s, "n": 14, "w": {"Pelvis": 0.35, "Spine": 0.65}},
    ], color=c_leather_d, cap_bottom=True, cap_top=True, smooth=False)
    # Heavy forged iron belt buckle
    mb_iron.add_box((0.0, -0.190 * s, 0.925 * s), (0.175 * s, 0.062 * s, 0.135 * s), color=c_iron_hi, bevel=0.016 * s, weights={"Pelvis": 0.5, "Spine": 0.5})
    # Stitched leather loincloth flaps (front, back, sides — smoothly skinned to Pelvis/Thighs!)
    for sy in (-1.0, 1.0):
        mb_body.add_armor_plate(
            (0.0, sy * 0.175 * s, 0.66 * s), 0.34 * s, 0.44 * s, 0.046 * s,
            color=c_leather, trim_color=c_stitch, curvature=0.14,
            weights={"Pelvis": 0.55, "Thigh_L": 0.225, "Thigh_R": 0.225},
            rot_euler=(sy * math.radians(-8), 0.0, 0.0 if sy < 0 else math.pi),
        )
    for side, sx in (("L", 1.0), ("R", -1.0)):
        mb_body.add_armor_plate(
            (sx * 0.25 * s, 0.0, 0.72 * s), 0.24 * s, 0.32 * s, 0.042 * s,
            color=c_leather_d, trim_color=c_stitch, curvature=0.18,
            weights={"Pelvis": 0.45, f"Thigh_{side}": 0.55},
            rot_euler=(0.0, 0.0, sx * math.radians(-88)),
        )
    # Hanging trophy skull at left hip belt!
    add_sculpted_skull(
        mb_body, mb_iron, center=(0.24 * s, -0.14 * s, 0.80 * s), scale=0.82 * s,
        rot_euler=(math.radians(10), 0.0, math.radians(-35)), bone_col=c_bone, bone_d=c_bone_d,
        dark_col="#161414", weights={"Pelvis": 1.0}, include_jaw=False, cranium_subdiv=1,
    )

    # MASSIVE SPIKED IRON-BOUND GIANT WAR-CLUB (Hardwood shaft + 3 riveted iron bands + 12 forged steel spikes!)
    def build_obor_club_wood(m):
        m.add_loft([
            {"c": (0, 0, -0.28), "rx": 0.048, "ry": 0.048, "n": 10},
            {"c": (0, 0,  0.30), "rx": 0.062, "ry": 0.062, "n": 10},
            {"c": (0, 0,  0.88), "rx": 0.135, "ry": 0.135, "n": 10},
            {"c": (0, 0,  1.32), "rx": 0.180, "ry": 0.180, "n": 10},
            {"c": (0, 0,  1.56), "rx": 0.155, "ry": 0.155, "n": 10},
            {"c": (0, 0,  1.68), "rx": 0.085, "ry": 0.085, "n": 10},
        ], color=c_club, ring_colors=[c_club_d, c_club, c_club, c_club_d, c_club_d], cap_bottom=True, cap_top=True, smooth=True)

    def build_obor_club_iron(m):
        # Pommel cap & 3 heavy riveted iron hoops around massive club head!
        m.add_lobe((0, 0, -0.30), (0.068, 0.068, 0.055), c_iron_d, subdiv=1, smooth=False)
        for hz_c, hr in ((0.88, 0.142), (1.18, 0.172), (1.46, 0.172)):
            m.add_ring((0, 0, hz_c), major_radius=hr, minor_radius=0.024, color=c_iron, major_seg=10, minor_seg=4, smooth=False)
        # 10 Bristling Forged Steel Club Spikes in 2 staggered rings + crown spike!
        for ring_i, (sz, sr, n_sp) in enumerate(((1.18, 0.172, 5), (1.46, 0.170, 5))):
            for k in range(n_sp):
                ang = (2.0 * math.pi * k / n_sp) + ring_i * 0.45
                ca, sa = math.cos(ang), math.sin(ang)
                m.add_horn([
                    ((ca * sr, sa * sr, sz), 0.032, 0.032, None),
                    ((ca * (sr + 0.19), sa * (sr + 0.19), sz + 0.04), 0.004, 0.004, None),
                ], color=c_iron_hi, tip_color=c_iron_d, n_sides=5, smooth=False)
        m.add_horn([((0, 0, 1.66), 0.048, 0.048, None), ((0, 0, 1.94), 0.004, 0.004, None)], color=c_iron_hi, tip_color=c_iron_d, n_sides=5, smooth=False)

    add_socket_attachment_to_mb(mb_body, arm_obj, "Weapon_R", build_obor_club_wood)
    add_socket_attachment_to_mb(mb_iron, arm_obj, "Weapon_R", build_obor_club_iron)

    mb_body.finalize(make_hdos_material("HDOS_Obor_Body", pbr="matte"), arm_obj)
    mb_iron.finalize(make_hdos_material("HDOS_Obor_Iron", pbr="metal"), arm_obj)
    mb_eyes.finalize(make_hdos_material("HDOS_Obor_Eyes", pbr="emissive", emissive_hex="#FFA820", emissive_strength=1.20), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", heavy=True, hunch_pitch=11.0)

    out = NPC_OUT_DIR / "obor.glb"
    export_glb(out)
    return out


# ==============================================================================
# 9. BRYOPHYTA (3,600-5,000 tris — Towering Ancient Nature Dryad Titaness!)
# ==============================================================================
def build_bryophyta_glb():
    clear_scene()
    s = 1.56  # ~2.90m towering Moss Giant Boss / Ancient Dryad Titaness!
    arm_obj = create_armature(
        "BryophytaRig",
        make_human_bone_defs(scale=s, shoulder_w=0.25, hip_x=0.125, hunch_y=-0.03, cape_chain=True),
    )
    mb_nat = HdosMeshBuilder("Bryophyta_Nature")
    mb_gold = HdosMeshBuilder("Bryophyta_GoldTrim")
    mb_glow = HdosMeshBuilder("Bryophyta_EmeraldGlow")

    c_bark, c_bark_d, c_bark_hi = "#5C5138", "#3B3424", "#76694C"
    c_moss, c_moss_hi, c_moss_d = "#2F802C", "#56B442", "#1C521D"
    c_vine, c_leaf_lt = "#224C1C", "#78CC4E"
    c_pink, c_pink_hi, c_amber = "#EE5E94", "#FFA4C8", "#F8CE3E"
    c_gold, c_gold_d = "#C89D3C", "#88641C"
    c_glow, c_glow_hi = "#38EC56", "#A4FF9E"

    g = build_boss_humanoid_anatomy(
        mb_nat, s=s, skin=c_bark, skin_d=c_bark_d, torso=c_bark, sleeves=c_bark,
        legs=c_bark, boots=c_bark_d, hands=c_bark_d,
        shoulder_w=0.25, hip_w=0.195, waist_w=0.150, chest_w=0.245,
        arm_r=1.12, leg_r=1.18, hip_x=0.125, hunch_y=-0.03,
        bare_chest=False, muscular=False, feminine=True, include_boots=False, belt_color=c_vine,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]
    hy = -0.03 * s
    hy_h = hy * 1.15

    # Root-woven feet flaring organically flat onto Z = 0.000!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ft = f"Foot_{side}"
        bx = sx * 0.125 * s
        for ang in (-35.0, 0.0, 35.0):
            rad = math.radians(ang)
            mb_nat.add_horn([
                ((bx, -0.02 * s, 0.065 * s), 0.036 * s, 0.032 * s, {ft: 1.0}),
                ((bx + math.sin(rad) * 0.16 * s, -0.06 * s - math.cos(rad) * 0.16 * s, 0.028 * s), 0.020 * s, 0.018 * s, {ft: 1.0}),
                ((bx + math.sin(rad) * 0.22 * s, -0.06 * s - math.cos(rad) * 0.22 * s, 0.008 * s), 0.004 * s, 0.004 * s, {ft: 1.0}),
            ], color=c_bark_d, tip_color=c_moss_d, n_sides=5, weights={ft: 1.0})

    # Sculpted Dryad Face: serene luminous emerald-gold eyes, bark brow & leafy cheek tendrils
    for sx in (-1.0, 1.0):
        mb_glow.add_lobe((sx * 0.038 * s, hy_h - 0.104 * s, hz + 0.128 * s), (0.018 * s, 0.014 * s, 0.012 * s), c_glow_hi, hw, subdiv=2, smooth=True, ao_strength=0.02)
        mb_nat.add_horn([
            ((sx * 0.085 * s, hy_h - 0.02 * s, hz + 0.14 * s), 0.020 * s, 0.014 * s, hw),
            ((sx * 0.125 * s, hy_h + 0.05 * s, hz + 0.06 * s), 0.014 * s, 0.010 * s, hw),
            ((sx * 0.105 * s, hy_h + 0.09 * s, hz - 0.06 * s), 0.003 * s, 0.003 * s, hw),
        ], color=c_moss, tip_color=c_leaf_lt, n_sides=5, weights=hw)

    # BLOOMING BLOSSOM CROWN (sweeping antler branches + emerald moss mane + 7 sculpted 3D blossoms!)
    mb_nat.add_lobe((0.0, hy_h + 0.02 * s, hz + 0.23 * s), (0.135 * s, 0.145 * s, 0.088 * s), c_moss_hi, hw, subdiv=2, jitter=0.10, seed=71, smooth=True)
    for sx in (-1.0, 1.0):
        # Sweeping twisted wood antler-branch rising from temple
        mb_nat.add_horn([
            ((sx * 0.080 * s, hy_h - 0.02 * s, hz + 0.20 * s), 0.030 * s, 0.028 * s, hw),
            ((sx * 0.180 * s, hy_h + 0.01 * s, hz + 0.32 * s), 0.022 * s, 0.020 * s, hw),
            ((sx * 0.240 * s, hy_h + 0.06 * s, hz + 0.44 * s), 0.012 * s, 0.012 * s, hw),
            ((sx * 0.195 * s, hy_h + 0.08 * s, hz + 0.54 * s), 0.003 * s, 0.003 * s, hw),
        ], color=c_bark_d, tip_color=c_bark_hi, n_sides=6, weights=hw)
        # Secondary antler tine
        mb_nat.add_horn([
            ((sx * 0.175 * s, hy_h + 0.01 * s, hz + 0.32 * s), 0.016 * s, 0.016 * s, hw),
            ((sx * 0.115 * s, hy_h - 0.06 * s, hz + 0.43 * s), 0.003 * s, 0.003 * s, hw),
        ], color=c_bark, tip_color=c_leaf_lt, n_sides=5, weights=hw)
        # Leafy crown buds on antlers
        mb_nat.add_lobe((sx * 0.20 * s, hy_h + 0.03 * s, hz + 0.36 * s), (0.062 * s, 0.056 * s, 0.050 * s), c_moss_hi, hw, subdiv=1, jitter=0.10, seed=72, smooth=True)

    # 5 Crown Blossoms ringing brow & antlers + 2 Shoulder Mantle Blossoms!
    crown_flowers = [
        (( 0.000 * s, hy_h - 0.115 * s, hz + 0.220 * s), ( 0.0, -1.0,  0.35), 0.068 * s, c_pink, c_pink_hi, hw),
        (( 0.095 * s, hy_h - 0.082 * s, hz + 0.240 * s), ( 0.6, -0.8,  0.40), 0.058 * s, c_amber, "#FFF08A", hw),
        ((-0.095 * s, hy_h - 0.082 * s, hz + 0.240 * s), (-0.6, -0.8,  0.40), 0.058 * s, c_amber, "#FFF08A", hw),
        (( 0.215 * s, hy_h - 0.010 * s, hz + 0.380 * s), ( 0.5, -0.7,  0.50), 0.056 * s, c_pink, c_pink_hi, hw),
        ((-0.215 * s, hy_h - 0.010 * s, hz + 0.380 * s), (-0.5, -0.7,  0.50), 0.056 * s, c_pink, c_pink_hi, hw),
        (( 0.260 * s, hy - 0.080 * s,   1.440 * s),      ( 0.4, -0.8,  0.45), 0.072 * s, c_pink, c_pink_hi, cw),
        ((-0.240 * s, hy - 0.095 * s,   1.390 * s),      (-0.4, -0.8,  0.45), 0.068 * s, c_amber, "#FFF08A", cw),
    ]
    for fpos, fdir, frad, fp0, fp1, fw_d in crown_flowers:
        add_blossom_flower(mb_nat, fpos, fdir, frad, petal_col=fp0, petal_tip=fp1, core_col=c_amber, n_petals=5, weights=fw_d)

    # LAYERED EMERALD MOSS & FLOWERING VINE MANTLE draping organically over shoulders, chest & back cape!
    for sx in (-1.0, 1.0):
        ua = f"UpperArm_{'L' if sx > 0 else 'R'}"
        # Draped contoured leafy moss shoulder capelet (flat draped pads + cascading leafy fronds!)
        mb_nat.add_lobe((sx * 0.23 * s, hy + 0.01 * s, 1.42 * s), (0.145 * s, 0.135 * s, 0.072 * s), c_moss_hi, {"Chest": 0.55, ua: 0.45}, subdiv=2, jitter=0.10, seed=73, smooth=True)
        for f_ang in (-28.0, 0.0, 28.0):
            rad = math.radians(f_ang)
            mb_nat.add_fur_tuft(
                (sx * 0.28 * s, hy + math.sin(rad) * 0.09 * s, 1.40 * s),
                direction=(sx * 0.42, math.sin(rad) * 0.40, -1.0),
                length=0.22 * s, width=0.075 * s, color=c_moss, tip_color=c_leaf_lt, weights={"Chest": 0.45, ua: 0.55},
            )
        mb_nat.add_lobe((sx * 0.14 * s, hy - 0.085 * s, 1.33 * s), (0.115 * s, 0.068 * s, 0.105 * s), c_moss, cw, subdiv=2, jitter=0.08, seed=74, smooth=True)
        # Spiral creeping vines wrapping around arms & forearm moss cuffs
        fa = f"Forearm_{'L' if sx > 0 else 'R'}"
        mb_nat.add_lobe((sx * 0.285 * s, hy + 0.01 * s, 0.99 * s), (0.068 * s, 0.068 * s, 0.090 * s), c_moss, {fa: 1.0}, subdiv=1, jitter=0.10, seed=75, smooth=True)
        mb_gold.add_ring((sx * 0.285 * s, hy - 0.015 * s, g["z_wri"] + 0.03 * s), major_radius=0.052 * s, minor_radius=0.012 * s, color=c_gold, major_seg=10, minor_seg=5, weights={fa: 1.0})

    # Glowing emerald dryad chest-sap core rune & golden druidic collar ring
    mb_glow.add_lobe((0.0, hy - 0.132 * s, 1.28 * s), (0.048 * s, 0.028 * s, 0.068 * s), c_glow, cw, subdiv=2, smooth=True, ao_strength=0.02)
    mb_gold.add_ring((0.0, hy, 1.44 * s), major_radius=0.135 * s, minor_radius=0.016 * s, color=c_gold, major_seg=14, minor_seg=6, weights=cw)

    # Multi-bone Flowing Moss & Vine Cape Mantle (Cape_Back -> Cape_Mid -> Cape_Hem!)
    mb_nat.add_cape(
        (0.0, hy + 0.125 * s, 1.44 * s), length=1.12 * s, width_top=0.25 * s, width_bot=0.40 * s,
        color=c_moss, inner_color=c_vine, trim_color=c_leaf_lt,
        weights_top={"Cape_Back": 1.0}, weights_mid={"Cape_Mid": 1.0}, weights_hem={"Cape_Hem": 1.0},
        thickness=0.034 * s, flare_back=0.16 * s,
    )
    for cz, cy, cw_d in ((1.36, 0.16, {"Cape_Back": 1.0}), (1.02, 0.21, {"Cape_Mid": 1.0}), (0.64, 0.27, {"Cape_Hem": 1.0})):
        mb_nat.add_lobe((0.0, hy + cy * s, cz * s), (0.19 * s, 0.09 * s, 0.11 * s), c_moss_hi, cw_d, subdiv=2, jitter=0.10, seed=76, smooth=True)

    # Smooth Flowing Woven Leaf-and-Vine Dryad Skirt (gentle natural folds, smoothly skinned across Pelvis + Thigh_L/R!)
    mb_nat.add_loft([
        {"c": (0.0, 0.0, 0.38 * s), "rx": 0.29 * s, "ry": 0.21 * s, "n": 14, "flute_amp": 0.035, "flute_freq": 7, "w": {"Pelvis": 0.30, "Thigh_L": 0.35, "Thigh_R": 0.35}},
        {"c": (0.0, 0.0, 0.66 * s), "rx": 0.24 * s, "ry": 0.175 * s, "n": 14, "flute_amp": 0.025, "flute_freq": 7, "w": {"Pelvis": 0.65, "Thigh_L": 0.175, "Thigh_R": 0.175}},
        {"c": (0.0, 0.0, 0.94 * s), "rx": 0.205 * s, "ry": 0.148 * s, "n": 14, "w": {"Pelvis": 1.0}},
    ], color=c_moss, ring_colors=[c_moss_d, c_moss], cap_bottom=False, cap_top=True, smooth=True)
    # Cascading hanging leafy vine ribbons around waist!
    for k in range(8):
        ang = 2.0 * math.pi * k / 8.0
        ca, sa = math.cos(ang), math.sin(ang)
        vw = {"Pelvis": 0.4, "Thigh_L": 0.6} if ca > 0.2 else ({"Pelvis": 0.4, "Thigh_R": 0.6} if ca < -0.2 else {"Pelvis": 0.4, "Thigh_L": 0.3, "Thigh_R": 0.3})
        mb_nat.add_horn([
            ((ca * 0.215 * s, sa * 0.155 * s, 0.92 * s), 0.038 * s, 0.016 * s, {"Pelvis": 1.0}),
            ((ca * 0.275 * s, sa * 0.200 * s, 0.64 * s), 0.044 * s, 0.015 * s, vw),
            ((ca * 0.315 * s, sa * 0.235 * s, 0.34 * s), 0.004 * s, 0.004 * s, vw),
        ], color=c_vine, tip_color=c_leaf_lt, n_sides=4, weights=vw)

    # ICONIC BRYOPHYTA'S GLOWING NATURE STAFF held upright & heroically in Right Hand (Weapon_R palm-pivoted!)
    hr_w = {"Weapon_R": 1.0}
    st_x = -(g["sw"] + 0.04 * s)
    st_y = hy - 0.05 * s
    st_z0 = 0.08 * s
    st_z1 = 1.66 * s
    mb_nat.add_limb([
        ((st_x + 0.03 * s, st_y + 0.08 * s, st_z0),        0.034 * s, 0.034 * s, hr_w),
        ((st_x + 0.01 * s, st_y + 0.02 * s, g["z_hand"]),  0.040 * s, 0.040 * s, hr_w),
        ((st_x - 0.03 * s, st_y - 0.06 * s, 1.18 * s),     0.044 * s, 0.044 * s, hr_w),
        ((st_x - 0.07 * s, st_y - 0.14 * s, st_z1),        0.052 * s, 0.052 * s, hr_w),
    ], color=c_bark_d, ring_colors=[c_bark_d, c_bark, c_bark_hi], n_sides=9, smooth=True)
    # Forked living wood cradle branches embracing glowing emerald nature crystal orb!
    st_top = Vector((st_x - 0.07 * s, st_y - 0.14 * s, st_z1))
    for sx in (-1.0, 1.0):
        mb_nat.add_horn([
            (st_top, 0.038 * s, 0.036 * s, hr_w),
            (st_top + Vector((sx * 0.13 * s, -0.02 * s, 0.15 * s)), 0.028 * s, 0.026 * s, hr_w),
            (st_top + Vector((sx * 0.15 * s, -0.03 * s, 0.34 * s)), 0.018 * s, 0.016 * s, hr_w),
            (st_top + Vector((sx * 0.05 * s, -0.02 * s, 0.46 * s)), 0.004 * s, 0.004 * s, hr_w),
        ], color=c_bark, tip_color=c_moss_hi, n_sides=6, weights=hr_w)
    mb_nat.add_lobe(st_top + Vector((0.05 * s, -0.04 * s, 0.02 * s)), (0.068 * s, 0.060 * s, 0.068 * s), c_moss_hi, hr_w, subdiv=1, jitter=0.10, seed=77, smooth=True)
    add_blossom_flower(mb_nat, st_top + Vector((-0.09 * s, -0.06 * s, 0.10 * s)), (-0.4, -0.8, 0.4), radius=0.066 * s, petal_col=c_pink, petal_tip=c_pink_hi, core_col=c_amber, n_petals=5, weights=hr_w)
    for frac in (0.06, 0.45, 0.96):
        gp = Vector((st_x + 0.03 * s, st_y + 0.08 * s, st_z0)).lerp(st_top, frac)
        mb_gold.add_ring(gp, major_radius=0.052 * s, minor_radius=0.014 * s, color=c_gold, major_seg=8, minor_seg=4, weights=hr_w, smooth=False)
    mb_glow.add_lobe(st_top + Vector((0.0, -0.02 * s, 0.25 * s)), (0.098 * s, 0.098 * s, 0.140 * s), c_glow_hi, hr_w, subdiv=2, smooth=False, ao_strength=0.02)
    mb_glow.add_ring(st_top + Vector((0.0, -0.02 * s, 0.25 * s)), major_radius=0.125 * s, minor_radius=0.013 * s, color=c_glow, major_seg=10, minor_seg=4, weights=hr_w, rot_euler=(math.radians(55), math.radians(25), 0.0), smooth=True, ao_strength=0.02)

    mb_nat.finalize(make_hdos_material("HDOS_Bryophyta_Nature", pbr="matte"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_Bryophyta_Gold", pbr="gold"), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_Bryophyta_Glow", pbr="emissive", emissive_hex="#40F056", emissive_strength=1.40), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="magic", heavy=True, hunch_pitch=6.0, has_cape_chain=True)

    # Replace generic magic 'attack' with bespoke upright-to-forward nature-staff cast so the
    # glowing emerald crystal orb lifts proudly UPWARD & thrusts FORWARD toward the player
    # across all 30 frames (NEVER inverting backwards through Bryophyta's torso/shoulder!).
    old_atk = bpy.data.actions.get("attack")
    if old_atk is not None:
        old_atk.use_fake_user = False
        bpy.data.actions.remove(old_atk)

    hp_b = 6.0
    def _bryo_cape(b, sw):
        return {
            "Cape_Back": cape_rot(b, sw),
            "Cape_Mid":  cape_rot(b * 0.65, sw * 1.15),
            "Cape_Hem":  cape_rot(b * 0.50, sw * 1.35),
        }

    bryo_idle_a = {
        "Pelvis": up_rot(1 + hp_b * 0.15, -2, -4),
        "Spine": up_rot(2 + hp_b * 0.55, 1, 2),
        "Chest": up_rot(2 + hp_b * 0.25, 0, 2),
        "Head": up_rot(-hp_b * 0.65 - 1, 0, 6),
        "Shoulder_L": up_rot(0, 0, 0), "Shoulder_R": up_rot(0, 0, 0),
        "UpperArm_R": limb_R(3, 5, 0), "Forearm_R": limb_R(12, -3, 0),
        "Hand_R": limb_R(0, 0, 0), "Weapon_R": limb_R(0, 0, 0),
        "UpperArm_L": limb_L(3, 5, 0), "Forearm_L": limb_L(12, -3, 0),
        "Thigh_L": limb_L(7, 3, 0), "Shin_L": limb_L(-11, 0, 0),
        "Thigh_R": limb_R(4, 3, 0), "Shin_R": limb_R(-7, 0, 0),
        **_bryo_cape(3, -3),
    }
    bryo_charge = {
        "Pelvis": up_rot(0, -2, -6),
        "Spine": up_rot(-6 + hp_b * 0.35, 0, -10),
        "Chest": up_rot(-4, 0, -6),
        "Head": up_rot(-10, 0, 10),
        # Lift arm forward & outward while counter-pitching wrist/staff so emerald orb rises HIGH UP & slightly FORWARD!
        "UpperArm_R": limb_R(56, 22, 0),
        "Forearm_R": limb_R(28, -8, 0),
        "Hand_R": limb_R(-24, -6, 0),
        "Weapon_R": limb_R(-64, 0, 0),
        "UpperArm_L": limb_L(68, 22, 0),
        "Forearm_L": limb_L(38, -14, 0),
        "Thigh_L": limb_L(8, 4, 0), "Shin_L": limb_L(-12, 0, 0),
        "Thigh_R": limb_R(4, 4, 0), "Shin_R": limb_R(-8, 0, 0),
        **_bryo_cape(6, 4),
    }
    bryo_cast = {
        "Pelvis": up_rot(5, 0, 6),
        "Spine": up_rot(10 + hp_b * 0.35, 0, 14),
        "Chest": up_rot(5, 0, 6),
        "Head": up_rot(-8, 0, -12),
        # Thrust arm forward & aim emerald nature orb proudly UPWARD & FORWARD (~38 deg) at the target!
        "UpperArm_R": limb_R(72, 16, 0),
        "Forearm_R": limb_R(14, -4, 0),
        "Hand_R": limb_R(-24, 0, 0),
        "Weapon_R": limb_R(-64, 0, 0),
        "UpperArm_L": limb_L(66, 12, 0),
        "Forearm_L": limb_L(16, -6, 0),
        "Thigh_L": limb_L(18, 6, 0), "Shin_L": limb_L(-20, 0, 0),
        "Thigh_R": limb_R(2, 4, 0), "Shin_R": limb_R(-6, 0, 0),
        # Counter-pitch cape downward under gravity during forward lunge (no horizontal diving-board cape!)
        **_bryo_cape(-8, -4),
    }
    author_action(arm_obj, "attack", 30, [
        (0,  bryo_idle_a, {"Pelvis": (0, 0, 0)}),
        (10, bryo_charge, {"Pelvis": (0,  0.04 * s,  0.04 * s)}),
        (17, bryo_cast,   {"Pelvis": (0, -0.10 * s, -0.04 * s)}),
        (22, bryo_cast,   {"Pelvis": (0, -0.07 * s, -0.03 * s)}),
        (30, bryo_idle_a, {"Pelvis": (0, 0, 0)}),
    ])

    out = NPC_OUT_DIR / "bryophyta.glb"
    export_glb(out)
    return out


# ==============================================================================
# 10. TREE SPIRIT (3,200-4,600 tris — Lost City Dramen Treant!)
# ==============================================================================
def build_tree_spirit_glb():
    clear_scene()
    s = 1.36  # ~2.55m towering gnarly Lost City Dramen Treant!
    arm_obj = create_armature(
        "TreeSpiritRig",
        make_human_bone_defs(scale=s, shoulder_w=0.30, hip_x=0.165, hunch_y=-0.04, leg_ratio=0.90, torso_ratio=1.08),
    )
    mb_tree = HdosMeshBuilder("TreeSpirit_BarkCanopy")
    mb_glow = HdosMeshBuilder("TreeSpirit_EmeraldSpirit")

    c_bark, c_bark_d, c_bark_hi = "#463526", "#2A1F16", "#604A36"
    c_moss = "#2A6630"
    c_leaf, c_leaf_hi, c_leaf_d = "#2C7E40", "#52B862", "#1A522A"
    c_bud = "#D4F0CC"
    c_glow, c_glow_hi = "#2CF26E", "#A6FFB8"

    z_hip = 0.86 * s * 0.90
    z_knee = 0.46 * s * 0.90
    z_ankle = 0.10 * s * 0.90
    z_spine = z_hip + 0.16 * s * 1.08
    z_chest = z_spine + 0.20 * s * 1.08
    z_neck = z_chest + 0.22 * s * 1.08
    z_head0 = z_neck + 0.07 * s
    z_sh = z_neck - 0.04 * s
    z_elb = z_sh - 0.27 * s * 1.08
    z_wri = z_elb - 0.25 * s * 1.08
    z_hand = z_wri - 0.10 * s
    sw = 0.30 * s
    hx = 0.165 * s
    hy = -0.04 * s

    # 1. Gnarled Fluted Dark-Bark Trunk Torso (heavy fluted ridges twisting up into tree crown!)
    mb_tree.add_loft([
        {"c": (0.0,  0.00,       z_hip - 0.06 * s), "rx": 0.26 * s, "ry": 0.22 * s, "n": 14, "flute_amp": 0.14, "flute_freq": 7, "w": {"Pelvis": 1.0}},
        {"c": (0.0,  0.01 * s,   z_spine),          "rx": 0.23 * s, "ry": 0.20 * s, "n": 14, "rot": 0.14, "flute_amp": 0.15, "flute_freq": 7, "w": {"Pelvis": 0.35, "Spine": 0.65}},
        {"c": (0.0,  hy * 0.5,   z_chest),          "rx": 0.29 * s, "ry": 0.24 * s, "n": 14, "rot": 0.28, "flute_amp": 0.14, "flute_freq": 7, "w": {"Spine": 0.30, "Chest": 0.70}},
        {"c": (0.0,  hy,         z_neck - 0.04 * s),"rx": 0.34 * s, "ry": 0.26 * s, "n": 14, "rot": 0.40, "flute_amp": 0.13, "flute_freq": 7, "w": {"Chest": 1.0}},
        {"c": (0.0,  hy * 1.1,   z_head0 + 0.08 * s),"rx": 0.28 * s, "ry": 0.24 * s, "n": 14, "rot": 0.50, "flute_amp": 0.12, "flute_freq": 7, "w": {"Chest": 0.35, "Head": 0.65}},
        {"c": (0.0,  hy * 1.15,  z_head0 + 0.26 * s),"rx": 0.24 * s, "ry": 0.22 * s, "n": 14, "rot": 0.58, "flute_amp": 0.12, "flute_freq": 7, "w": {"Head": 1.0}},
    ], color=c_bark, ring_colors=[c_bark_d, c_bark, c_bark_hi, c_bark, c_bark_d], cap_bottom=True, cap_top=True, smooth=False)

    # Luminous emerald spirit-sap veins glowing inside twisted trunk crevices!
    for sx in (-1.0, 1.0):
        mb_glow.add_limb([
            ((sx * 0.19 * s, hy - 0.16 * s, z_chest - 0.12 * s), 0.018 * s, 0.014 * s, {"Spine": 0.5, "Chest": 0.5}),
            ((sx * 0.24 * s, hy - 0.18 * s, z_chest + 0.08 * s), 0.022 * s, 0.016 * s, {"Chest": 1.0}),
            ((sx * 0.20 * s, hy - 0.16 * s, z_neck + 0.02 * s),  0.016 * s, 0.012 * s, {"Chest": 0.7, "Head": 0.3}),
        ], color=c_glow, n_sides=5, smooth=True, ao_strength=0.02)

    # 2. MENACING CARVED HOLLOW FACE IN UPPER TRUNK (Clear Blazing Emerald Eyes & Sinister Curved Hollow Grin!)
    fw = {"Chest": 0.45, "Head": 0.55}
    z_face = z_neck - 0.02 * s
    # Heavy furrowed overhanging gnarled bark brow ridge & gnarled nose knot
    mb_tree.add_wedge((0.0, hy - 0.285 * s, z_face + 0.165 * s), (0.38 * s, 0.10 * s, 0.072 * s), taper_top=(0.86, 0.65), color=c_bark_d, weights=fw, rot_euler=(math.radians(10), 0, 0), smooth=False)
    mb_tree.add_horn([
        ((0.0, hy - 0.260 * s, z_face + 0.075 * s), 0.044 * s, 0.050 * s, fw),
        ((0.0, hy - 0.345 * s, z_face + 0.025 * s), 0.014 * s, 0.016 * s, fw),
    ], color=c_bark_hi, tip_color=c_bark_d, n_sides=6, weights=fw, smooth=False)
    # Recessed blazing slanted emerald treant eyes clearly visible below brow!
    for sx in (-1.0, 1.0):
        mb_tree.add_lobe((sx * 0.105 * s, hy - 0.268 * s, z_face + 0.095 * s), (0.068 * s, 0.036 * s, 0.048 * s), "#14100C", fw, subdiv=1, smooth=False)
        mb_glow.add_wedge(
            (sx * 0.105 * s, hy - 0.296 * s, z_face + 0.095 * s), (0.088 * s, 0.032 * s, 0.042 * s),
            taper_top=(0.55, 0.70), color=c_glow_hi, weights=fw,
            rot_euler=(0.0, sx * math.radians(22), 0.0), smooth=False, ao_strength=0.02,
        )
    # Sinister Curved Jagged Hollow Glowing Emerald Spirit Grin (curved arc w/ dark bark fangs!)
    grin_pts = [
        ((-0.145 * s, hy - 0.255 * s, z_face - 0.040 * s), 0.020 * s, 0.024 * s, fw),
        ((-0.085 * s, hy - 0.285 * s, z_face - 0.082 * s), 0.036 * s, 0.034 * s, fw),
        (( 0.000,     hy - 0.298 * s, z_face - 0.098 * s), 0.044 * s, 0.038 * s, fw),
        (( 0.085 * s, hy - 0.285 * s, z_face - 0.082 * s), 0.036 * s, 0.034 * s, fw),
        (( 0.145 * s, hy - 0.255 * s, z_face - 0.040 * s), 0.020 * s, 0.024 * s, fw),
    ]
    mb_glow.add_limb(grin_pts, color=c_glow, ring_colors=[c_glow, c_glow_hi, c_glow_hi, c_glow], n_sides=8, smooth=True, ao_strength=0.02)
    for tx, tz_off in ((-0.090, -0.038), (-0.036, -0.052), (0.018, -0.052), (0.072, -0.042)):
        mb_tree.add_horn([
            ((tx * s, hy - 0.305 * s, z_face + tz_off * s), 0.017 * s, 0.017 * s, fw),
            ((tx * s, hy - 0.312 * s, z_face + (tz_off - 0.052) * s), 0.003 * s, 0.003 * s, fw),
        ], color=c_bark_d, tip_color=c_bark_hi, n_sides=4, weights=fw, smooth=False)
    for tx, tz_off in ((-0.062, -0.125), (0.000, -0.138), (0.062, -0.125)):
        mb_tree.add_horn([
            ((tx * s, hy - 0.302 * s, z_face + tz_off * s), 0.016 * s, 0.016 * s, fw),
            ((tx * s, hy - 0.310 * s, z_face + (tz_off + 0.048) * s), 0.003 * s, 0.003 * s, fw),
        ], color=c_bark_d, tip_color=c_bark_hi, n_sides=4, weights=fw, smooth=False)

    # 3. LUSH DRAMEN LEAFY CANOPY CROWN & TWISTING UPPER BOUGHS!
    hw = {"Head": 1.0}
    crown_branches = [
        (( 0.00, hy,        z_head0 + 0.22 * s), ( 0.00, hy - 0.04 * s, z_head0 + 0.54 * s)),
        (( 0.16 * s, hy,    z_head0 + 0.20 * s), ( 0.44 * s, hy + 0.02 * s, z_head0 + 0.48 * s)),
        ((-0.16 * s, hy,    z_head0 + 0.20 * s), (-0.44 * s, hy + 0.02 * s, z_head0 + 0.48 * s)),
        (( 0.08 * s, hy + 0.12 * s, z_head0 + 0.20 * s), ( 0.28 * s, hy + 0.36 * s, z_head0 + 0.44 * s)),
        ((-0.08 * s, hy + 0.12 * s, z_head0 + 0.20 * s), (-0.28 * s, hy + 0.36 * s, z_head0 + 0.44 * s)),
        (( 0.06 * s, hy - 0.12 * s, z_head0 + 0.20 * s), ( 0.22 * s, hy - 0.32 * s, z_head0 + 0.44 * s)),
        ((-0.06 * s, hy - 0.12 * s, z_head0 + 0.20 * s), (-0.22 * s, hy - 0.32 * s, z_head0 + 0.44 * s)),
    ]
    for p0, p1 in crown_branches:
        mb_tree.add_limb([
            (p0, 0.075 * s, 0.075 * s, hw),
            (p1, 0.032 * s, 0.032 * s, hw),
        ], color=c_bark_d, n_sides=7, smooth=False)

    # 17 Layered Organic Dramen Foliage Clusters + hanging weeping Dramen canopy vines!
    canopy_clusters = [
        (( 0.00,     hy,            z_head0 + 0.58 * s), (0.36, 0.34, 0.25), c_leaf_hi, 81),
        (( 0.36 * s, hy - 0.04 * s, z_head0 + 0.46 * s), (0.29, 0.27, 0.22), c_leaf,    82),
        ((-0.36 * s, hy - 0.04 * s, z_head0 + 0.46 * s), (0.29, 0.27, 0.22), c_leaf,    83),
        (( 0.24 * s, hy + 0.30 * s, z_head0 + 0.42 * s), (0.26, 0.25, 0.21), c_leaf_d,  84),
        ((-0.24 * s, hy + 0.30 * s, z_head0 + 0.42 * s), (0.26, 0.25, 0.21), c_leaf_d,  85),
        (( 0.20 * s, hy - 0.28 * s, z_head0 + 0.42 * s), (0.24, 0.22, 0.19), c_leaf_hi, 86),
        ((-0.20 * s, hy - 0.28 * s, z_head0 + 0.42 * s), (0.24, 0.22, 0.19), c_leaf_hi, 87),
        (( 0.48 * s, hy + 0.10 * s, z_head0 + 0.36 * s), (0.23, 0.21, 0.19), c_leaf_d,  88),
        ((-0.48 * s, hy + 0.10 * s, z_head0 + 0.36 * s), (0.23, 0.21, 0.19), c_leaf_d,  89),
        (( 0.00,     hy + 0.36 * s, z_head0 + 0.38 * s), (0.26, 0.24, 0.20), c_leaf,    90),
        (( 0.00,     hy - 0.28 * s, z_head0 + 0.44 * s), (0.24, 0.22, 0.18), c_leaf_hi, 91),
        (( 0.22 * s, hy + 0.02 * s, z_head0 + 0.66 * s), (0.24, 0.22, 0.18), c_leaf_hi, 93),
        ((-0.22 * s, hy + 0.02 * s, z_head0 + 0.66 * s), (0.24, 0.22, 0.18), c_leaf_hi, 94),
        (( 0.46 * s, hy - 0.16 * s, z_head0 + 0.32 * s), (0.20, 0.19, 0.16), c_leaf_hi, 95),
        ((-0.46 * s, hy - 0.16 * s, z_head0 + 0.32 * s), (0.20, 0.19, 0.16), c_leaf_hi, 96),
        (( 0.00,     hy + 0.28 * s, z_chest + 0.14 * s), (0.24, 0.18, 0.18), c_moss,    97),
    ]
    for cpos, crad, ccol, sd_v in canopy_clusters:
        w_cl = hw if cpos[2] > z_head0 else {"Chest": 1.0}
        mb_tree.add_lobe(cpos, tuple(r * s for r in crad), ccol, w_cl, subdiv=2, jitter=0.14, seed=sd_v, smooth=True)
    # 8 Hanging weeping Dramen canopy vine tendrils + glowing emerald spirit sap buds!
    for k in range(8):
        ang = 2.0 * math.pi * k / 8.0
        vx, vy = math.cos(ang) * 0.42 * s, hy + math.sin(ang) * 0.34 * s
        mb_tree.add_horn([
            ((vx, vy, z_head0 + 0.36 * s), 0.026 * s, 0.020 * s, hw),
            ((vx * 1.08, vy + 0.02 * s, z_head0 + 0.14 * s), 0.018 * s, 0.014 * s, hw),
            ((vx * 1.04, vy + 0.04 * s, z_head0 - 0.08 * s), 0.003 * s, 0.003 * s, hw),
        ], color=c_leaf_d, tip_color=c_leaf_hi, n_sides=5, weights=hw)
    # Gnarled twisted trunk buttress bark ribs wrapping waist & hips + mossy elbow foliage
    for sx in (-1.0, 1.0):
        mb_tree.add_limb([
            ((sx * 0.24 * s, 0.10 * s, z_hip - 0.04 * s), 0.068 * s, 0.062 * s, {"Pelvis": 1.0}),
            ((sx * 0.28 * s, -0.06 * s, z_spine + 0.08 * s), 0.060 * s, 0.056 * s, {"Spine": 0.6, "Chest": 0.4}),
            ((sx * 0.32 * s, hy - 0.14 * s, z_chest + 0.12 * s), 0.056 * s, 0.052 * s, {"Chest": 1.0}),
        ], color=c_bark_hi, n_sides=7, smooth=False)
        mb_tree.add_lobe((sx * (sw + 0.06 * s), hy + 0.02 * s, z_elb + 0.06 * s), (0.12 * s, 0.11 * s, 0.10 * s), c_leaf_hi, {f"UpperArm_{'L' if sx > 0 else 'R'}": 0.5, f"Forearm_{'L' if sx > 0 else 'R'}": 0.5}, subdiv=2, jitter=0.14, seed=98, smooth=True)
    # Pale glowing Dramen buds peeking from canopy
    for bp in ((0.22 * s, hy - 0.34 * s, z_head0 + 0.48 * s), (-0.24 * s, hy - 0.30 * s, z_head0 + 0.50 * s), (0.0, hy - 0.30 * s, z_head0 + 0.62 * s), (0.38 * s, hy - 0.18 * s, z_head0 + 0.40 * s), (-0.38 * s, hy - 0.18 * s, z_head0 + 0.40 * s)):
        mb_glow.add_lobe(bp, (0.044 * s, 0.044 * s, 0.044 * s), c_bud, hw, subdiv=1, smooth=True, ao_strength=0.02)

    # 4. JAGGED BRANCH-CLAW ARMS & ROOT-GRIPPING LEGS (grounded flat at Z = 0.000!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh_b, ua_b, fa_b, ha_b = f"Shoulder_{side}", f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        # Gnarled twisted bough arm + leafy shoulder knot + jagged elbow twig spurs!
        mb_tree.add_limb([
            ((sx * (sw - 0.04 * s), hy, z_sh),                        0.125 * s, 0.118 * s, {"Chest": 0.45, sh_b: 0.35, ua_b: 0.20}),
            ((sx * (sw + 0.02 * s), hy + 0.03 * s, (z_sh + z_elb) * 0.5), 0.102 * s, 0.095 * s, {ua_b: 1.0}),
            ((sx * (sw + 0.06 * s), hy + 0.04 * s, z_elb),            0.092 * s, 0.088 * s, {ua_b: 0.45, fa_b: 0.55}),
            ((sx * (sw + 0.04 * s), hy - 0.01 * s, (z_elb + z_wri) * 0.5), 0.085 * s, 0.082 * s, {fa_b: 1.0}),
            ((sx * (sw + 0.035 * s), hy - 0.03 * s, z_wri),           0.072 * s, 0.068 * s, {fa_b: 0.60, ha_b: 0.40}),
        ], color=c_bark, ring_colors=[c_bark_d, c_bark, c_bark_hi, c_bark_d], n_sides=8, smooth=False)
        # Shoulder moss/foliage sprout + jagged elbow wood-branch horn!
        mb_tree.add_lobe((sx * (sw + 0.02 * s), hy, z_sh + 0.08 * s), (0.14 * s, 0.13 * s, 0.11 * s), c_leaf, {"Chest": 0.4, ua_b: 0.6}, subdiv=2, jitter=0.14, seed=92, smooth=True)
        mb_tree.add_horn([
            ((sx * (sw + 0.08 * s), hy + 0.06 * s, z_elb + 0.02 * s), 0.042 * s, 0.038 * s, {ua_b: 0.5, fa_b: 0.5}),
            ((sx * (sw + 0.22 * s), hy + 0.16 * s, z_elb + 0.18 * s), 0.018 * s, 0.016 * s, {ua_b: 0.5, fa_b: 0.5}),
            ((sx * (sw + 0.26 * s), hy + 0.22 * s, z_elb + 0.28 * s), 0.004 * s, 0.004 * s, {ua_b: 0.5, fa_b: 0.5}),
        ], color=c_bark_hi, tip_color=c_bark_d, n_sides=6, weights={ua_b: 0.5, fa_b: 0.5}, smooth=False)

        # Wicked 4-Talon Jagged Branch-Claw Hand!
        hx_p = sx * (sw + 0.035 * s)
        mb_tree.add_lobe((hx_p, hy - 0.04 * s, z_hand + 0.03 * s), (0.072 * s, 0.076 * s, 0.078 * s), c_bark_d, {ha_b: 1.0}, subdiv=1, smooth=False)
        for ci, (ox, oy, oz) in enumerate(((-0.048, -0.05, -0.04), (-0.016, -0.075, -0.06), (0.020, -0.075, -0.06), (0.052, -0.045, -0.04))):
            mb_tree.add_horn([
                ((hx_p + ox * s, hy + oy * s, z_hand + 0.02 * s), 0.024 * s, 0.022 * s, {ha_b: 1.0}),
                ((hx_p + ox * 1.45 * s, hy + (oy - 0.065) * s, z_hand + (oz - 0.09) * s), 0.014 * s, 0.012 * s, {ha_b: 1.0}),
                ((hx_p + ox * 1.15 * s, hy + (oy - 0.125) * s, z_hand + (oz - 0.17) * s), 0.003 * s, 0.003 * s, {ha_b: 1.0}),
            ], color=c_bark_hi, tip_color=c_bark_d, n_sides=5, weights={ha_b: 1.0}, smooth=False)

        # Heavy Gnarled Root-Legs splitting into 4 Splayed Gripping Root-Toes flush at Z = 0.000!
        th_b, sh_b, ft_b = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        bx = sx * hx
        mb_tree.add_limb([
            ((bx, 0.0, z_hip),                   0.135 * s, 0.135 * s, {"Pelvis": 0.40, th_b: 0.60}),
            ((bx, -0.02 * s, z_knee),            0.115 * s, 0.118 * s, {th_b: 0.50, sh_b: 0.50}),
            ((bx,  0.01 * s, z_ankle + 0.04 * s), 0.122 * s, 0.126 * s, {sh_b: 0.70, ft_b: 0.30}),
        ], color=c_bark, ring_colors=[c_bark, c_bark_d], n_sides=9, smooth=False)
        # Flat grounded root stump base at Z = 0.000
        mb_tree.add_loft([
            {"c": (bx, -0.02 * s, 0.000),      "rx": 0.135 * s, "ry": 0.155 * s, "n": 10, "w": {ft_b: 1.0}},
            {"c": (bx, -0.01 * s, 0.105 * s),  "rx": 0.118 * s, "ry": 0.130 * s, "n": 10, "w": {ft_b: 1.0}},
        ], color=c_bark_d, cap_bottom=True, cap_top=True, smooth=False)
        # 4 Splayed Gripping Tree-Root Toes!
        for ang in (-50.0, -15.0, 22.0, 155.0):
            rad = math.radians(ang)
            rx_d, ry_d = math.sin(rad), -math.cos(rad)
            mb_tree.add_horn([
                ((bx + rx_d * 0.08 * s, ry_d * 0.08 * s, 0.072 * s), 0.046 * s, 0.040 * s, {ft_b: 1.0}),
                ((bx + rx_d * 0.22 * s, ry_d * 0.24 * s, 0.042 * s), 0.028 * s, 0.024 * s, {ft_b: 1.0}),
                ((bx + rx_d * 0.32 * s, ry_d * 0.34 * s, 0.008 * s), 0.004 * s, 0.004 * s, {ft_b: 1.0}),
            ], color=c_bark_d, tip_color=c_moss, n_sides=5, weights={ft_b: 1.0}, smooth=False)

    mb_tree.finalize(make_hdos_material("HDOS_TreeSpirit_BarkLeaves", pbr="matte"), arm_obj, crease_angle_deg=34.0)
    mb_glow.finalize(make_hdos_material("HDOS_TreeSpirit_Glow", pbr="emissive", emissive_hex="#28EC66", emissive_strength=1.45), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="vampire_claw", heavy=True, hunch_pitch=6.0)

    out = NPC_OUT_DIR / "tree_spirit.glb"
    export_glb(out)
    return out


# ==============================================================================
# 11. COUNT DRAYNOR (3,200-4,600 tris — Aristocratic Gothic Vampire Boss!)
# ==============================================================================
def build_count_draynor_glb():
    clear_scene()
    s = 1.11  # ~1.96m towering gothic vampire lord!
    arm_obj = create_armature(
        "CountDraynorRig",
        make_human_bone_defs(scale=s, shoulder_w=0.22, cloak_wings=True, cape_chain=True),
    )
    mb = HdosMeshBuilder("CountDraynor_Body")
    mb_gold = HdosMeshBuilder("CountDraynor_Gold")
    mb_eye = HdosMeshBuilder("CountDraynor_Eyes")

    c_pale, c_pale_sh = "#D8DFE8", "#A2ACB8"
    c_coat, c_coat_hi = "#14141D", "#242434"
    c_waist, c_crimson = "#8E121E", "#B41624"
    c_cravat = "#EFEAE2"
    c_hair = "#101016"
    c_fang, c_claw = "#FAF8F0", "#220E14"
    c_gold, c_gold_d = "#EAB830", "#A67A18"

    g = build_boss_humanoid_anatomy(
        mb, s=s, skin=c_pale, skin_d=c_pale_sh, torso=c_coat, sleeves=c_coat,
        legs="#181822", boots="#0E0E14", hands=c_pale,
        shoulder_w=0.22, hip_w=0.148, waist_w=0.130, chest_w=0.238,
        arm_r=0.94, leg_r=0.98, muscular=False, belt_color=c_waist,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]

    # Aristocratic Gaunt Vampire Face: hollow cheekbones, pointed ears, blazing crimson eyes, snarling fangs & widow's-peak hair!
    for sx in (-1.0, 1.0):
        # Chiseled gaunt cheekbones & sunken dark eye sockets
        mb.add_lobe((sx * 0.056 * s, -0.072 * s, hz + 0.094 * s), (0.028 * s, 0.024 * s, 0.018 * s), c_pale, hw, subdiv=1, smooth=True)
        mb.add_lobe((sx * 0.036 * s, -0.096 * s, hz + 0.124 * s), (0.026 * s, 0.016 * s, 0.018 * s), c_pale_sh, hw, subdiv=1, smooth=True)
        # Piercing glowing blood-red vampire eyes!
        mb_eye.add_lobe((sx * 0.036 * s, -0.107 * s, hz + 0.125 * s), (0.015 * s, 0.012 * s, 0.010 * s), "#FF1620", hw, subdiv=2, smooth=True, ao_strength=0.02)
        # Severe angled dark brows
        mb.add_wedge(
            (sx * 0.038 * s, -0.110 * s, hz + 0.146 * s), (0.046 * s, 0.018 * s, 0.012 * s),
            color=c_hair, weights=hw, rot_euler=(0.0, sx * math.radians(18), 0.0), smooth=False,
        )
        # Long aristocratic pointed vampire ears!
        mb.add_horn([
            ((sx * 0.088 * s, 0.004 * s, hz + 0.104 * s), 0.020 * s, 0.026 * s, hw),
            ((sx * 0.132 * s, 0.030 * s, hz + 0.136 * s), 0.012 * s, 0.016 * s, hw),
            ((sx * 0.158 * s, 0.052 * s, hz + 0.162 * s), 0.003 * s, 0.003 * s, hw),
        ], color=c_pale_sh, tip_color=c_pale, n_sides=6, weights=hw)
        # Gleaming razor-sharp ivory fangs!
        mb.add_horn([
            ((sx * 0.020 * s, -0.098 * s, hz + 0.060 * s), 0.007 * s, 0.007 * s, hw),
            ((sx * 0.020 * s, -0.102 * s, hz + 0.028 * s), 0.0015 * s, 0.0015 * s, hw),
        ], color=c_fang, tip_color=c_fang, n_sides=5, weights=hw, smooth=False)

    # Snarling crimson mouth cavity
    mb.add_quad_patch(
        (-0.028 * s, -0.096 * s, hz + 0.044 * s), (0.028 * s, -0.096 * s, hz + 0.044 * s),
        ( 0.025 * s, -0.096 * s, hz + 0.062 * s), (-0.025 * s, -0.096 * s, hz + 0.062 * s),
        color="#380810", weights=hw, ao_strength=0.05,
    )
    # Slicked-back aristocratic raven hair + sharp widow's peak!
    mb.add_loft([
        {"c": (0.0,  0.018 * s, hz + 0.105 * s), "rx": 0.096 * s, "ry": 0.096 * s, "n": 14, "w": hw, "front_y": 0.35},
        {"c": (0.0,  0.012 * s, hz + 0.172 * s), "rx": 0.100 * s, "ry": 0.112 * s, "n": 14, "w": hw, "front_y": 0.92},
        {"c": (0.0,  0.014 * s, hz + 0.228 * s), "rx": 0.092 * s, "ry": 0.108 * s, "n": 14, "w": hw},
        {"c": (0.0,  0.018 * s, hz + 0.262 * s), "rx": 0.052 * s, "ry": 0.066 * s, "n": 14, "w": hw},
    ], color=c_hair, cap_bottom=False, cap_top=True, smooth=True)
    mb.add_wedge(
        (0.0, -0.102 * s, hz + 0.176 * s), (0.048 * s, 0.026 * s, 0.048 * s),
        taper_top=(0.15, 0.45), color=c_hair, weights=hw, rot_euler=(math.radians(180), 0.0, 0.0), smooth=False,
    )

    # Blood-crimson aristocratic buttoned waistcoat, tailored black lapels, lace cravat & gold-ruby medallion!
    mb.add_armor_plate((0.0, -0.122 * s, 1.21 * s), 0.155 * s, 0.34 * s, 0.028 * s, color=c_waist, trim_color=c_crimson, curvature=0.14, weights=cw)
    for bz in (1.09, 1.16, 1.23, 1.30):
        mb_gold.add_lobe((0.0, -0.145 * s, bz * s), (0.011 * s, 0.008 * s, 0.011 * s), c_gold, cw, subdiv=1, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_wedge(
            (sx * 0.078 * s, -0.132 * s, 1.26 * s), (0.048 * s, 0.026 * s, 0.27 * s),
            taper_top=(1.1, 0.9), color=c_coat_hi, weights=cw,
            rot_euler=(0.0, sx * math.radians(16), 0.0), smooth=False,
        )
        # Crisp white lace wrist ruffles & gold cufflinks + gothic boot buckles
        fa, ft = f"Forearm_{'L' if sx > 0 else 'R'}", f"Foot_{'L' if sx > 0 else 'R'}"
        hx_w = sx * (g["sw"] + 0.035 * s)
        mb.add_ring((hx_w, -0.020 * s, g["z_wri"] + 0.015 * s), major_radius=0.042 * s, minor_radius=0.014 * s, color=c_cravat, major_seg=10, minor_seg=5, weights={fa: 1.0})
        mb_gold.add_box((sx * 0.10 * s, -0.115 * s, 0.095 * s), (0.046 * s, 0.018 * s, 0.032 * s), color=c_gold, bevel=0.004 * s, weights={ft: 1.0})

    # Ruffled multi-tier ivory lace cravat + gold-ruby aristocratic clasp medallion + gold cloak chain & epaulets!
    mb.add_wedge((0.0, -0.138 * s, 1.37 * s), (0.074 * s, 0.032 * s, 0.118 * s), taper_top=(0.72, 0.80), color=c_cravat, weights=cw, smooth=True)
    mb.add_wedge((0.0, -0.146 * s, 1.33 * s), (0.056 * s, 0.024 * s, 0.072 * s), taper_top=(0.65, 0.80), color=c_cravat, weights=cw, smooth=True)
    mb_gold.add_lobe((0.0, -0.155 * s, 1.385 * s), (0.030 * s, 0.017 * s, 0.036 * s), c_gold, cw, subdiv=2, smooth=True)
    mb_gold.add_ring((0.0, -0.156 * s, 1.385 * s), major_radius=0.034 * s, minor_radius=0.008 * s, color=c_gold_d, major_seg=12, minor_seg=5, weights=cw, rot_euler=(math.radians(90), 0.0, 0.0))
    mb_eye.add_lobe((0.0, -0.166 * s, 1.385 * s), (0.015 * s, 0.010 * s, 0.019 * s), "#E81422", cw, subdiv=2, smooth=True, ao_strength=0.02)
    add_chain_links(
        mb_gold, (-0.155 * s, -0.068 * s, 1.43 * s), (0.155 * s, -0.068 * s, 1.43 * s),
        n_links=5, link_r=0.026 * s, tube_r=0.007 * s, color=c_gold,
        weights_start=cw, weights_end=cw, sag=0.055 * s,
    )
    for sx in (-1.0, 1.0):
        # Sleek gold-braided aristocratic shoulder epaulet trim hugging black coat shoulders
        mb_gold.add_limb([
            ((sx * 0.15 * s, -0.01 * s, 1.44 * s), 0.018 * s, 0.012 * s, cw),
            ((sx * 0.24 * s,  0.00,     1.42 * s), 0.020 * s, 0.014 * s, {"Chest": 0.55, f"UpperArm_{'L' if sx > 0 else 'R'}": 0.45}),
        ], color=c_gold, n_sides=6, smooth=True)

    # Tailored Split Aristocratic Frock Coat-Tails (smoothly weighted across Pelvis + Thigh_L/R!)
    mb.add_loft([
        {"c": (0.0, 0.02 * s, 0.44 * s), "rx": 0.24 * s, "ry": 0.16 * s, "n": 14, "w": {"Pelvis": 0.35, "Thigh_L": 0.325, "Thigh_R": 0.325}},
        {"c": (0.0, 0.01 * s, 0.70 * s), "rx": 0.205 * s, "ry": 0.14 * s, "n": 14, "w": {"Pelvis": 0.70, "Thigh_L": 0.15, "Thigh_R": 0.15}},
        {"c": (0.0, 0.01 * s, 0.88 * s), "rx": 0.175 * s, "ry": 0.12 * s, "n": 14, "w": {"Pelvis": 1.0}},
    ], color=c_coat, ring_colors=[c_coat_hi, c_coat], cap_bottom=False, cap_top=True, smooth=True)

    # LONG GAUNT CLAWED VAMPIRE HANDS (4 splayed curved obsidian talons per hand!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ha = f"Hand_{side}"
        hx_p = sx * (g["sw"] + 0.035 * s)
        for ox, oy in ((-0.028, -0.040), (-0.009, -0.056), (0.010, -0.056), (0.028, -0.040)):
            mb.add_horn([
                ((hx_p + ox * s, oy * s, g["z_hand"] + 0.01 * s), 0.009 * s, 0.009 * s, {ha: 1.0}),
                ((hx_p + ox * 1.45 * s, (oy - 0.038) * s, g["z_hand"] - 0.046 * s), 0.007 * s, 0.007 * s, {ha: 1.0}),
                ((hx_p + ox * 1.15 * s, (oy - 0.068) * s, g["z_hand"] - 0.094 * s), 0.002 * s, 0.002 * s, {ha: 1.0}),
            ], color=c_claw, tip_color=c_hair, n_sides=5, weights={ha: 1.0}, smooth=False)

    # TALL FLARING SCALLOPED CRIMSON-LINED HIGH VAMPIRE OPERA COLLAR!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        pts_col = [
            ((0.0,           0.095 * s, 1.42 * s), cw),
            ((sx * 0.135 * s, 0.042 * s, 1.42 * s), cw),
            ((sx * 0.215 * s, 0.098 * s, 1.68 * s), {"Chest": 0.75, "Neck": 0.25}),
            ((sx * 0.150 * s, 0.145 * s, 1.84 * s), {"Chest": 0.70, "Neck": 0.30}),
            ((sx * 0.055 * s, 0.152 * s, 1.74 * s), {"Chest": 0.80, "Neck": 0.20}),
            ((0.0,           0.155 * s, 1.77 * s), {"Chest": 0.80, "Neck": 0.20}),
        ]
        mb.add_thick_sheet(pts_col, thickness=0.018 * s, normal_hint=(0, -1, 0), color_front=c_crimson, color_back=c_coat, smooth=True)
        # Gold collar clasp pins on shoulders
        mb_gold.add_lobe((sx * 0.155 * s, -0.055 * s, 1.43 * s), (0.024 * s, 0.018 * s, 0.024 * s), c_gold, cw, subdiv=1, smooth=True)

    # MULTI-BONE FLOWING CRIMSON-LINED OPERA CAPE (Cape_Back -> Cape_Mid -> Cape_Hem + Articulated Bat-Wing Flanks!)
    mb.add_cape(
        (0.0, 0.130 * s, 1.43 * s), length=1.22 * s, width_top=0.22 * s, width_bot=0.36 * s,
        color=c_coat, inner_color=c_crimson, trim_color=c_crimson,
        weights_top={"Cape_Back": 1.0}, weights_mid={"Cape_Mid": 1.0}, weights_hem={"Cape_Hem": 1.0},
        thickness=0.022 * s, flare_back=0.14 * s,
    )
    for side, sx in (("L", 1.0), ("R", -1.0)):
        wn = f"Cloak_{side}"
        ww = {wn: 1.0}
        sh_pt   = (sx * 0.19 * s, 0.115 * s, 1.41 * s)
        apex_pt = (sx * 0.44 * s, 0.215 * s, 1.56 * s)
        tip_pt  = (sx * 0.66 * s, 0.285 * s, 1.18 * s)
        sp1     = (sx * 0.58 * s, 0.275 * s, 0.56 * s)
        notch1  = (sx * 0.45 * s, 0.255 * s, 0.72 * s)
        sp2     = (sx * 0.37 * s, 0.235 * s, 0.38 * s)
        notch2  = (sx * 0.26 * s, 0.215 * s, 0.54 * s)
        in_lo   = (sx * 0.20 * s, 0.185 * s, 0.30 * s)
        in_mid  = (sx * 0.18 * s, 0.145 * s, 0.88 * s)

        mb.add_limb([
            (sh_pt, 0.026 * s, 0.024 * s, {"Chest": 0.40, wn: 0.60}),
            (apex_pt, 0.022 * s, 0.020 * s, ww),
            (tip_pt, 0.011 * s, 0.011 * s, ww),
        ], color=c_coat, n_sides=8, smooth=True)
        for rib_end in (sp1, sp2):
            mb.add_limb([(apex_pt, 0.014 * s, 0.014 * s, ww), (rib_end, 0.007 * s, 0.007 * s, ww)], color=c_coat, n_sides=6, smooth=True)

        mb.add_thick_sheet(
            [(sh_pt, {"Chest": 0.5, wn: 0.5}), (apex_pt, ww), (sp2, ww), (notch2, ww), (in_lo, {"Cape_Hem": 0.35, wn: 0.65}), (in_mid, {"Cape_Mid": 0.45, wn: 0.55})],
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
    mb_eye.finalize(make_hdos_material("HDOS_CountDraynor_Eyes", pbr="emissive", emissive_hex="#FF1824", emissive_strength=1.45), arm_obj)

    author_humanoid_4_clips(arm_obj, scale=s, attack_style="vampire_claw", has_cloak_wings=True, has_cape_chain=True)
    out = NPC_OUT_DIR / "count_draynor.glb"
    export_glb(out)
    return out


# ==============================================================================
# 12. DEATH REAPER (3,400-4,800 tris — Hovering Grim Reaper w/ Skull, Hourglass & Scythe!)
# ==============================================================================
def build_death_reaper_glb():
    clear_scene()
    s = 1.16  # ~2.12m towering hovering Grim Reaper (hovering at minY ~ +0.14m!)
    z_off = 0.14  # Hover clearance above graveyard floor!
    sw = 0.23 * s

    z_pel = z_off + 0.84 * s
    z_spi = z_pel + 0.18 * s
    z_chs = z_spi + 0.20 * s
    z_nck = z_chs + 0.22 * s
    z_hd0 = z_nck + 0.06 * s
    z_hd1 = z_hd0 + 0.26 * s
    z_sh  = z_nck - 0.04 * s
    z_elb = z_sh  - 0.27 * s
    z_wri = z_elb - 0.25 * s
    z_hnd = z_wri - 0.10 * s

    bones = [
        ("Root",       (0.0, 0.0, 0.0),                        (0.0, 0.0, 0.14 * s),                  None,         None),
        ("Pelvis",     (0.0, 0.0, z_pel),                      (0.0, 0.0, z_spi),                     "Root",       None),
        ("Spine",      (0.0, 0.0, z_spi),                      (0.0, -0.02 * s, z_chs),               "Pelvis",     None),
        ("Chest",      (0.0, -0.02 * s, z_chs),                (0.0, -0.04 * s, z_nck),               "Spine",      None),
        ("Neck",       (0.0, -0.04 * s, z_nck),                (0.0, -0.05 * s, z_hd0),               "Chest",      None),
        ("Head",       (0.0, -0.05 * s, z_hd0),                (0.0, -0.05 * s, z_hd1),               "Neck",       None),
        ("Jaw",        (0.0, -0.08 * s, z_hd0 + 0.06 * s),     (0.0, -0.16 * s, z_hd0 + 0.04 * s),    "Head",       None),

        ("Shoulder_L", ( 0.06 * s, -0.04 * s, z_sh),           ( sw, -0.04 * s, z_sh - 0.01 * s),     "Chest",      None),
        ("UpperArm_L", ( sw, -0.04 * s, z_sh - 0.01 * s),      ( sw + 0.03 * s, -0.02 * s, z_elb),    "Shoulder_L", None),
        ("Forearm_L",  ( sw + 0.03 * s, -0.02 * s, z_elb),     ( sw + 0.04 * s, -0.06 * s, z_wri),    "UpperArm_L", None),
        ("Hand_L",     ( sw + 0.04 * s, -0.06 * s, z_wri),     ( sw + 0.04 * s, -0.08 * s, z_hnd),    "Forearm_L",  None),

        ("Shoulder_R", (-0.06 * s, -0.04 * s, z_sh),           (-sw, -0.04 * s, z_sh - 0.01 * s),     "Chest",      None),
        ("UpperArm_R", (-sw, -0.04 * s, z_sh - 0.01 * s),      (-sw - 0.03 * s, -0.02 * s, z_elb),    "Shoulder_R", None),
        ("Forearm_R",  (-sw - 0.03 * s, -0.02 * s, z_elb),     (-sw - 0.04 * s, -0.06 * s, z_wri),    "UpperArm_R", None),
        ("Hand_R",     (-sw - 0.04 * s, -0.06 * s, z_wri),     (-sw - 0.04 * s, -0.08 * s, z_hnd),    "Forearm_R",  None),

        # Flowing multi-bone tattered cloak & drifting lower shroud strips!
        ("Cape_Back",  ( 0.0,  0.11 * s, z_sh + 0.02 * s),     ( 0.0,  0.15 * s, z_sh - 0.36 * s),    "Chest",      None),
        ("Cape_Mid",   ( 0.0,  0.15 * s, z_sh - 0.36 * s),     ( 0.0,  0.20 * s, z_sh - 0.76 * s),    "Cape_Back",  None),
        ("Cape_Hem",   ( 0.0,  0.20 * s, z_sh - 0.76 * s),     ( 0.0,  0.26 * s, z_off + 0.10 * s),   "Cape_Mid",   None),
        ("Shroud_F",   ( 0.0, -0.10 * s, z_pel),               ( 0.0, -0.14 * s, z_off + 0.08 * s),   "Pelvis",     None),
        ("Shroud_B",   ( 0.0,  0.10 * s, z_pel),               ( 0.0,  0.16 * s, z_off + 0.08 * s),   "Pelvis",     None),
        ("Shroud_L",   ( 0.14 * s, 0.0,  z_pel),               ( 0.22 * s, 0.02 * s, z_off + 0.08 * s), "Pelvis",   None),
        ("Shroud_R",   (-0.14 * s, 0.0,  z_pel),               (-0.22 * s, 0.02 * s, z_off + 0.08 * s), "Pelvis",   None),
    ]
    arm_obj = create_armature("DeathReaperRig", bones)
    mb_shroud = HdosMeshBuilder("Death_ShroudBone")
    mb_steel = HdosMeshBuilder("Death_SteelGold")
    mb_glow = HdosMeshBuilder("Death_SpectralCyan")

    c_shroud, c_shroud_hi, c_shroud_d = "#151722", "#262B3D", "#0A0B10"
    c_tatter = "#2A3248"
    c_bone, c_bone_d = "#E6DFD2", "#9A9182"
    c_wood = "#2C2018"
    c_steel, c_steel_hi, c_steel_d = "#C4D0DC", "#EAF2FA", "#647284"
    c_gold, c_gold_d = "#D8AA38", "#8A661A"
    c_cyan, c_cyan_hi = "#28E8FF", "#B8FAFF"

    hw, jw, cw = {"Head": 1.0}, {"Jaw": 1.0}, {"Chest": 1.0}
    hy_h = -0.05 * s

    # 1. SCULPTED PALE BONE SKULL + GLOWING SPECTRAL CYAN EYES RECESSED INSIDE DEEP HOOD!
    add_sculpted_skull(
        mb_shroud, mb_shroud,
        center=(0.0, hy_h - 0.015 * s, z_hd0 + 0.105 * s),
        scale=1.08 * s, rot_euler=(math.radians(6), 0.0, 0.0),
        bone_col=c_bone, bone_d=c_bone_d, dark_col="#07080C",
        weights=hw, mb_eye=mb_glow, eye_col=c_cyan_hi,
        include_jaw=True, jaw_weights=jw, cranium_subdiv=2,
    )
    # Cervical spine vertebrae connecting skull into shadowed collar
    for vz in (0.01, 0.045):
        mb_shroud.add_lobe((0.0, hy_h + 0.01 * s, z_nck + vz * s), (0.032 * s, 0.030 * s, 0.018 * s), c_bone_d, {"Neck": 1.0}, subdiv=1, smooth=True)

    # 2. OPEN-FRONTED DEEP POINTED GRIM REAPER COWL HOOD (leaves face open so pale skull & blazing cyan eyes shine from shadow!)
    # Sculpt open C-arch hood cowl wrapping back, top, and sides (+Y back, ±X cheeks, +Z crown) leaving [-65°..+65° around -Y] OPEN!
    hood_specs = [
        (0.0, -0.02 * s, z_nck - 0.02 * s, 0.190 * s, 0.185 * s, {"Chest": 0.55, "Head": 0.45}),
        (0.0, -0.03 * s, z_hd0 + 0.06 * s, 0.172 * s, 0.195 * s, hw),
        (0.0, -0.03 * s, z_hd0 + 0.16 * s, 0.164 * s, 0.210 * s, hw),
        (0.0,  0.00 * s, z_hd0 + 0.24 * s, 0.135 * s, 0.195 * s, hw),
        (0.0,  0.10 * s, z_hd0 + 0.29 * s, 0.088 * s, 0.130 * s, hw),
    ]
    n_arc = 11
    hood_out_grid = []
    hood_in_grid = []
    for cx_h, cy_h, cz_h, rx_h, ry_h, w_h in hood_specs:
        row_out = []
        row_in = []
        for k in range(n_arc):
            # Sweep from front-left (-32 deg) around back (+90 deg = +Y) to front-right (+212 deg)
            ang = math.radians(-26.0 + (232.0 * k / (n_arc - 1)))
            ca, sa = math.cos(ang), math.sin(ang)
            px_o = cx_h + ca * rx_h
            py_o = cy_h + sa * ry_h
            px_i = cx_h + ca * (rx_h - 0.026 * s)
            py_i = cy_h + sa * (ry_h - 0.026 * s)
            row_out.append(mb_shroud._add_vert((px_o, py_o, cz_h), w_h))
            row_in.append(mb_shroud._add_vert((px_i, py_i, cz_h), w_h))
        hood_out_grid.append(row_out)
        hood_in_grid.append(row_in)
    hood_faces = []
    for r in range(len(hood_specs) - 1):
        for k in range(n_arc - 1):
            f_o = mb_shroud._add_face([hood_out_grid[r][k], hood_out_grid[r][k + 1], hood_out_grid[r + 1][k + 1], hood_out_grid[r + 1][k]], c_shroud if r != 1 else c_shroud_hi, 1.0, True)
            f_i = mb_shroud._add_face([hood_in_grid[r][k + 1], hood_in_grid[r][k], hood_in_grid[r + 1][k], hood_in_grid[r + 1][k + 1]], "#050609", 0.1, True)
            if f_o:
                hood_faces.append(f_o)
            if f_i:
                hood_faces.append(f_i)
        # Front cowl rim caps
        f_fl = mb_shroud._add_face([hood_in_grid[r][0], hood_out_grid[r][0], hood_out_grid[r + 1][0], hood_in_grid[r + 1][0]], c_shroud_hi, 1.0, True)
        f_fr = mb_shroud._add_face([hood_out_grid[r][-1], hood_in_grid[r][-1], hood_in_grid[r + 1][-1], hood_out_grid[r + 1][-1]], c_shroud_hi, 1.0, True)
        if f_fl:
            hood_faces.append(f_fl)
        if f_fr:
            hood_faces.append(f_fr)
    mb_shroud._ensure_outward(hood_faces, (0.0, 0.04 * s, z_hd0 + 0.14 * s))

    # Pointed Grim Reaper Hood Peak curving smoothly over crown & trailing behind head!
    mb_shroud.add_limb([
        ((0.0, -0.18 * s, z_hd0 + 0.23 * s), 0.115 * s, 0.042 * s, hw),
        ((0.0, -0.02 * s, z_hd0 + 0.27 * s), 0.130 * s, 0.056 * s, hw),
        ((0.0,  0.14 * s, z_hd0 + 0.30 * s), 0.088 * s, 0.068 * s, hw),
        ((0.0,  0.29 * s, z_hd0 + 0.21 * s), 0.022 * s, 0.024 * s, hw),
    ], color=c_shroud, ring_colors=[c_shroud_hi, c_shroud, c_shroud_d], n_sides=10, smooth=True)
    # Recessed dark shadow backing behind pale skull inside hood
    mb_shroud.add_lobe((0.0, hy_h + 0.075 * s, z_hd0 + 0.105 * s), (0.110 * s, 0.065 * s, 0.115 * s), "#040508", hw, subdiv=1, smooth=False, ao_strength=0.05)
    # Thick draped overhanging cowl arch framing the open skull visage!
    for sx in (-1.0, 1.0):
        mb_shroud.add_limb([
            ((sx * 0.155 * s, -0.11 * s, z_nck + 0.01 * s), 0.032 * s, 0.026 * s, {"Chest": 0.4, "Head": 0.6}),
            ((sx * 0.158 * s, -0.145 * s, z_hd0 + 0.12 * s), 0.030 * s, 0.026 * s, hw),
            ((sx * 0.105 * s, -0.195 * s, z_hd0 + 0.22 * s), 0.028 * s, 0.024 * s, hw),
            ((0.0,            -0.215 * s, z_hd0 + 0.25 * s), 0.026 * s, 0.022 * s, hw),
        ], color=c_shroud_hi, n_sides=8, smooth=True)

    # 3. FLOWING TATTERED MIDNIGHT-OBSIDIAN REAPER SHROUD, EXPOSED SKELETAL RIBCAGE & HOVERING ROBE TATTERS!
    # Upper robe torso & shoulder mantle
    mb_shroud.add_loft([
        {"c": (0.0,  0.00,       z_pel),            "rx": 0.19 * s, "ry": 0.145 * s, "n": 14, "w": {"Pelvis": 1.0}},
        {"c": (0.0, -0.01 * s,   z_spi + 0.04 * s), "rx": 0.175 * s, "ry": 0.135 * s, "n": 14, "w": {"Spine": 1.0}},
        {"c": (0.0, -0.03 * s,   z_chs + 0.06 * s), "rx": 0.245 * s, "ry": 0.165 * s, "n": 14, "w": cw},
        {"c": (0.0, -0.04 * s,   z_nck),            "rx": 0.205 * s, "ry": 0.150 * s, "n": 14, "w": cw},
    ], color=c_shroud, ring_colors=[c_shroud_d, c_shroud, c_shroud_hi], cap_bottom=True, cap_top=True, smooth=True)
    # Exposed pale skeletal sternum & 4 pairs of curved pale ribs proud over the shadowed obsidian chest slit!
    mb_shroud.add_box((0.0, -0.205 * s, z_chs + 0.05 * s), (0.038 * s, 0.022 * s, 0.22 * s), color=c_bone, bevel=0.006 * s, weights=cw)
    for ri, rz_off in enumerate((-0.02, 0.035, 0.090, 0.142)):
        rib_w = (0.120 - ri * 0.008) * s
        for sx in (-1.0, 1.0):
            mb_shroud.add_limb([
                ((sx * 0.018 * s, -0.212 * s, z_chs + rz_off * s), 0.012 * s, 0.010 * s, cw),
                ((sx * rib_w * 0.75, -0.195 * s, z_chs + (rz_off + 0.012) * s), 0.011 * s, 0.009 * s, cw),
                ((sx * rib_w, -0.155 * s, z_chs + (rz_off + 0.018) * s), 0.009 * s, 0.008 * s, cw),
            ], color=c_bone, ring_colors=[c_bone, c_bone_d], n_sides=6, smooth=True)
    # Draped tattered gothic shoulder mantle parted subtly at front chest to frame the skeletal ribs!
    mb_shroud.add_loft([
        {"c": (0.0,  0.01 * s, z_chs - 0.04 * s), "rx": 0.28 * s, "ry": 0.18 * s, "n": 16, "front_y": 0.80, "flute_amp": 0.09, "flute_freq": 8, "w": cw},
        {"c": (0.0,  0.00,     z_sh  + 0.03 * s), "rx": 0.25 * s, "ry": 0.17 * s, "n": 16, "front_y": 0.85, "w": cw},
        {"c": (0.0, -0.02 * s, z_nck + 0.02 * s), "rx": 0.16 * s, "ry": 0.145 * s, "n": 16, "w": {"Chest": 0.7, "Neck": 0.3}},
    ], color=c_shroud_hi, ring_colors=[c_tatter, c_shroud], cap_bottom=False, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        mb_shroud.add_armor_plate(
            (sx * 0.25 * s, -0.02 * s, z_sh + 0.02 * s), 0.22 * s, 0.24 * s, 0.038 * s,
            color=c_shroud_d, trim_color=c_tatter, curvature=0.28,
            weights={"Chest": 0.55, f"UpperArm_{'L' if sx > 0 else 'R'}": 0.45},
            rot_euler=(math.radians(-12), sx * math.radians(-22), sx * math.radians(-80)),
        )

    # Hovering Lower Shroud Skirt (fluted & billowing above floor at Z >= 0.16m, weighted to Shroud_F/B/L/R!)
    mb_shroud.add_loft([
        {"c": (0.0,  0.04 * s, z_off + 0.08 * s), "rx": 0.34 * s, "ry": 0.28 * s, "n": 16, "flute_amp": 0.14, "flute_freq": 8, "w": {"Shroud_F": 0.25, "Shroud_B": 0.25, "Shroud_L": 0.25, "Shroud_R": 0.25}},
        {"c": (0.0,  0.02 * s, z_off + 0.38 * s), "rx": 0.27 * s, "ry": 0.22 * s, "n": 16, "flute_amp": 0.10, "flute_freq": 8, "w": {"Pelvis": 0.40, "Shroud_F": 0.15, "Shroud_B": 0.15, "Shroud_L": 0.15, "Shroud_R": 0.15}},
        {"c": (0.0,  0.00,     z_pel - 0.02 * s), "rx": 0.20 * s, "ry": 0.155 * s, "n": 16, "w": {"Pelvis": 1.0}},
    ], color=c_shroud, ring_colors=[c_tatter, c_shroud_d], cap_bottom=False, cap_top=True, smooth=True)

    # 10 Ragged Hovering Tattered Shroud Strips drifting eerily down to Z = 0.14m!
    for k in range(10):
        ang = 2.0 * math.pi * k / 10.0
        ca, sa = math.cos(ang), math.sin(ang)
        if sa < -0.4:
            tw = {"Shroud_F": 1.0}
        elif sa > 0.4:
            tw = {"Shroud_B": 1.0}
        elif ca > 0.0:
            tw = {"Shroud_L": 1.0}
        else:
            tw = {"Shroud_R": 1.0}
        z_tip = z_off + (0.00 if k % 2 == 0 else 0.05)
        mb_shroud.add_horn([
            ((ca * 0.28 * s, sa * 0.22 * s + 0.02 * s, z_off + 0.34 * s), 0.058 * s, 0.022 * s, {"Pelvis": 0.35, ** {list(tw.keys())[0]: 0.65}}),
            ((ca * 0.35 * s, sa * 0.28 * s + 0.04 * s, z_off + 0.14 * s), 0.046 * s, 0.016 * s, tw),
            ((ca * 0.38 * s, sa * 0.32 * s + 0.07 * s, z_tip),            0.004 * s, 0.004 * s, tw),
        ], color=c_shroud_d, tip_color=c_tatter, n_sides=5, weights=tw)

    # Multi-bone Trailing Tattered Grim Reaper Back Cloak (Cape_Back -> Cape_Mid -> Cape_Hem!)
    mb_shroud.add_cape(
        (0.0, 0.12 * s, z_sh + 0.02 * s), length=1.22 * s, width_top=0.24 * s, width_bot=0.40 * s,
        color=c_shroud_d, inner_color=c_shroud_hi, trim_color=c_tatter,
        weights_top={"Cape_Back": 1.0}, weights_mid={"Cape_Mid": 1.0}, weights_hem={"Cape_Hem": 1.0},
        thickness=0.022 * s, flare_back=0.18 * s,
    )

    # 4. WAIST BONE-CHAIN & SCULPTED HOURGLASS WITH GLOWING SPECTRAL CYAN SAND!
    mb_shroud.add_ring((0.0, 0.0, z_pel + 0.06 * s), major_radius=0.195 * s, minor_radius=0.020 * s, color=c_shroud_d, major_seg=14, minor_seg=6, weights={"Pelvis": 1.0})
    add_chain_links(
        mb_shroud, (-0.19 * s, -0.10 * s, z_pel + 0.05 * s), (0.19 * s, -0.10 * s, z_pel + 0.05 * s),
        n_links=6, link_r=0.032 * s, tube_r=0.010 * s, color=c_bone,
        weights_start={"Pelvis": 1.0}, weights_end={"Pelvis": 1.0}, sag=0.055 * s,
    )
    # Sculpted 3D Hourglass hanging at Left Waist Hip!
    hg_x, hg_y, hg_z = 0.215 * s, -0.115 * s, z_pel - 0.08 * s
    hg_w = {"Pelvis": 0.70, "Shroud_L": 0.30}
    # Top & Bottom ornate bronze-gold hourglass endcaps + 4 vertical frame pillars
    for dz_c in (-0.105, 0.105):
        mb_steel.add_loft([
            {"c": (hg_x, hg_y, hg_z + (dz_c - 0.012) * s), "rx": 0.062 * s, "ry": 0.062 * s, "n": 10, "w": hg_w},
            {"c": (hg_x, hg_y, hg_z + (dz_c + 0.012) * s), "rx": 0.062 * s, "ry": 0.062 * s, "n": 10, "w": hg_w},
        ], color=c_gold, cap_bottom=True, cap_top=True, smooth=False)
    for k in range(4):
        ang = (math.pi * 0.25) + k * (math.pi * 0.5)
        px, py = hg_x + math.cos(ang) * 0.054 * s, hg_y + math.sin(ang) * 0.054 * s
        mb_steel.add_limb([
            ((px, py, hg_z - 0.10 * s), 0.008 * s, 0.008 * s, hg_w),
            ((px, py, hg_z + 0.10 * s), 0.008 * s, 0.008 * s, hg_w),
        ], color=c_gold_d, n_sides=5, smooth=False)
    # Glowing spectral cyan upper & lower sand bulbs inside the hourglass!
    mb_glow.add_loft([
        {"c": (hg_x, hg_y, hg_z - 0.092 * s), "rx": 0.044 * s, "ry": 0.044 * s, "n": 10, "w": hg_w},
        {"c": (hg_x, hg_y, hg_z - 0.045 * s), "rx": 0.036 * s, "ry": 0.036 * s, "n": 10, "w": hg_w},
        {"c": (hg_x, hg_y, hg_z),             "rx": 0.009 * s, "ry": 0.009 * s, "n": 10, "w": hg_w},
        {"c": (hg_x, hg_y, hg_z + 0.048 * s), "rx": 0.038 * s, "ry": 0.038 * s, "n": 10, "w": hg_w},
        {"c": (hg_x, hg_y, hg_z + 0.092 * s), "rx": 0.044 * s, "ry": 0.044 * s, "n": 10, "w": hg_w},
    ], color=c_cyan, ring_colors=[c_cyan_hi, c_cyan, c_cyan, c_cyan_hi], cap_bottom=True, cap_top=True, smooth=True, ao_strength=0.02)

    # 5. WIDE DRAPED REAPER SLEEVES & SKELETAL BONE HANDS!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh_b, ua_b, fa_b, ha_b = f"Shoulder_{side}", f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        mb_shroud.add_limb([
            ((sx * (sw - 0.02 * s), -0.04 * s, z_sh),               0.088 * s, 0.085 * s, {"Chest": 0.45, sh_b: 0.30, ua_b: 0.25}),
            ((sx * (sw + 0.02 * s), -0.03 * s, (z_sh + z_elb) * 0.5), 0.082 * s, 0.082 * s, {ua_b: 1.0}),
            ((sx * (sw + 0.03 * s), -0.02 * s, z_elb),              0.088 * s, 0.092 * s, {ua_b: 0.45, fa_b: 0.55}),
            ((sx * (sw + 0.04 * s), -0.05 * s, z_wri + 0.04 * s),   0.105 * s, 0.115 * s, {fa_b: 1.0}),
        ], color=c_shroud, ring_colors=[c_shroud_hi, c_shroud, c_tatter], n_sides=10, smooth=True)
        # Hanging tattered bell-sleeve drape under forearm
        mb_shroud.add_horn([
            ((sx * (sw + 0.04 * s), -0.03 * s, z_elb - 0.04 * s), 0.068 * s, 0.035 * s, {fa_b: 1.0}),
            ((sx * (sw + 0.05 * s), -0.04 * s, z_wri - 0.14 * s), 0.055 * s, 0.022 * s, {fa_b: 1.0}),
            ((sx * (sw + 0.06 * s), -0.02 * s, z_wri - 0.34 * s), 0.005 * s, 0.005 * s, {fa_b: 1.0}),
        ], color=c_shroud_d, tip_color=c_tatter, n_sides=5, weights={fa_b: 1.0})

        # Exposed pale skeletal wrist bones + bony metacarpal palm + 4 skeletal fingers!
        hx_p = sx * (sw + 0.04 * s)
        mb_shroud.add_limb([
            ((hx_p, -0.055 * s, z_wri + 0.05 * s), 0.024 * s, 0.020 * s, {fa_b: 0.6, ha_b: 0.4}),
            ((hx_p, -0.068 * s, z_wri - 0.02 * s), 0.028 * s, 0.022 * s, {ha_b: 1.0}),
        ], color=c_bone_d, n_sides=6, smooth=True)
        mb_shroud.add_box((hx_p, -0.075 * s, z_hnd + 0.035 * s), (0.064 * s, 0.032 * s, 0.062 * s), color=c_bone, bevel=0.008 * s, weights={ha_b: 1.0})
        for fi, ox in enumerate((-0.024, -0.008, 0.008, 0.024)):
            mb_shroud.add_limb([
                ((hx_p + ox * s, -0.078 * s, z_hnd + 0.008 * s), 0.009 * s, 0.009 * s, {ha_b: 1.0}),
                ((hx_p + ox * s, -0.095 * s, z_hnd - 0.042 * s), 0.007 * s, 0.007 * s, {ha_b: 1.0}),
                ((hx_p + ox * s, -0.105 * s, z_hnd - 0.080 * s), 0.004 * s, 0.004 * s, {ha_b: 1.0}),
            ], color=c_bone, ring_colors=[c_bone, c_bone_d], n_sides=5, smooth=True)

    # 6. ORNATE CURVED SILVER-STEEL GRIM REAPER SCYTHE (rigidly gripped in Right Skeletal Hand!)
    # Built directly in world space weighted to {"Hand_R": 1.0} for exact iconic upright sweeping silhouette!
    hw_r = {"Hand_R": 1.0}
    sx_h = -(sw + 0.04 * s)
    sy_h = -0.08 * s
    # Tall gently sinuous dark-wood Scythe Haft (hovering cleanly above Z >= 0.16m to Z ~ 2.15m!)
    haft_pts = [
        ((sx_h - 0.03 * s, sy_h + 0.18 * s, z_off + 0.14 * s), 0.022 * s, 0.022 * s, hw_r),
        ((sx_h - 0.01 * s, sy_h + 0.08 * s, z_hnd - 0.22 * s), 0.024 * s, 0.024 * s, hw_r),
        ((sx_h,            sy_h,            z_hnd + 0.02 * s), 0.025 * s, 0.025 * s, hw_r),
        ((sx_h + 0.03 * s, sy_h - 0.10 * s, z_sh  + 0.08 * s), 0.026 * s, 0.026 * s, hw_r),
        ((sx_h + 0.06 * s, sy_h - 0.18 * s, z_hd0 + 0.34 * s), 0.030 * s, 0.030 * s, hw_r),
    ]
    mb_shroud.add_limb(haft_pts, color=c_wood, n_sides=8, smooth=True)
    # Bottom spiked steel pommel cap & ornate upper collar with miniature skull + spectral cyan gem!
    mb_steel.add_horn([
        ((sx_h - 0.03 * s, sy_h + 0.18 * s, z_off + 0.14 * s), 0.028 * s, 0.028 * s, hw_r),
        ((sx_h - 0.05 * s, sy_h + 0.22 * s, z_off + 0.06 * s), 0.004 * s, 0.004 * s, hw_r),
    ], color=c_steel_d, tip_color=c_steel_hi, n_sides=6, weights=hw_r, smooth=False)

    top_p = Vector((sx_h + 0.06 * s, sy_h - 0.18 * s, z_hd0 + 0.34 * s))
    mb_steel.add_ring(top_p - Vector((0, 0, 0.06 * s)), major_radius=0.044 * s, minor_radius=0.015 * s, color=c_gold, major_seg=10, minor_seg=5, weights=hw_r, smooth=False)
    mb_steel.add_ring(top_p - Vector((0, 0, 0.13 * s)), major_radius=0.038 * s, minor_radius=0.012 * s, color=c_gold_d, major_seg=10, minor_seg=5, weights=hw_r, smooth=False)
    mb_steel.add_box(top_p, (0.090 * s, 0.100 * s, 0.100 * s), color=c_steel_d, bevel=0.016 * s, weights=hw_r)
    # Miniature sculpted skull relief mounted on the Scythe Head Collar!
    add_sculpted_skull(
        mb_shroud, mb_shroud, center=top_p + Vector((0.0, -0.055 * s, 0.0)), scale=0.42 * s,
        rot_euler=(0.0, 0.0, 0.0), bone_col=c_bone, bone_d=c_bone_d, dark_col="#090A10",
        weights=hw_r, mb_eye=mb_glow, eye_col=c_cyan_hi, include_jaw=False, cranium_subdiv=1,
    )
    mb_glow.add_lobe(top_p + Vector((0, 0.052 * s, 0.0)), (0.026 * s, 0.018 * s, 0.034 * s), c_cyan_hi, hw_r, subdiv=1, smooth=True, ao_strength=0.02)
    # Bold Ornate Curved Crescent Silver-Steel Scythe Blade arching grandly behind & across the Reaper's silhouette!
    blade_curve = [
        (top_p + Vector(( 0.04 * s,  0.00 * s,  0.04 * s)), 0.185 * s, 0.036 * s),
        (top_p + Vector(( 0.25 * s,  0.04 * s,  0.15 * s)), 0.205 * s, 0.032 * s),
        (top_p + Vector(( 0.50 * s,  0.09 * s,  0.18 * s)), 0.185 * s, 0.026 * s),
        (top_p + Vector(( 0.74 * s,  0.14 * s,  0.10 * s)), 0.150 * s, 0.022 * s),
        (top_p + Vector(( 0.94 * s,  0.20 * s, -0.06 * s)), 0.105 * s, 0.018 * s),
        (top_p + Vector(( 1.08 * s,  0.24 * s, -0.26 * s)), 0.052 * s, 0.012 * s),
        (top_p + Vector(( 1.16 * s,  0.27 * s, -0.44 * s)), 0.012 * s, 0.006 * s),
    ]
    blade_rings = []
    spine_pts = []
    for idx, (bp, bw_h, bt) in enumerate(blade_curve):
        pts = [
            (bp.x, bp.y, bp.z + bw_h * 0.44),            # spine top
            (bp.x, bp.y - bt * 0.5, bp.z + bw_h * 0.12), # front bevel
            (bp.x, bp.y, bp.z - bw_h * 0.58),            # razor edge bottom
            (bp.x, bp.y + bt * 0.5, bp.z + bw_h * 0.12), # back bevel
        ]
        blade_rings.append((pts, hw_r))
        if idx < len(blade_curve) - 1:
            spine_pts.append(((bp.x, bp.y, bp.z + bw_h * 0.46), 0.018 * s * (1.0 - idx * 0.12), 0.016 * s * (1.0 - idx * 0.12), hw_r))
    mb_steel.add_loft(
        blade_rings, color=c_steel, cap_bottom=True, cap_top=True, smooth=False,
        color_fn=lambda fc, ri, i, n: c_steel_hi if i in (1, 2) else c_steel_d,
    )
    # Ornate reinforced forged dorsal spine rib along top edge of scythe blade!
    mb_steel.add_limb(spine_pts, color=c_steel_d, n_sides=6, smooth=False)
    # Decorative spiked back-crest on top of scythe socket
    mb_steel.add_horn([
        (top_p + Vector((0.0, 0.0, 0.04 * s)), 0.028 * s, 0.028 * s, hw_r),
        (top_p + Vector((-0.14 * s, -0.04 * s, 0.16 * s)), 0.004 * s, 0.004 * s, hw_r),
    ], color=c_gold, tip_color=c_steel_hi, n_sides=5, weights=hw_r, smooth=False)

    mb_shroud.finalize(make_hdos_material("HDOS_Death_ShroudBone", pbr="matte"), arm_obj)
    mb_steel.finalize(make_hdos_material("HDOS_Death_SteelGold", pbr="metal"), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_Death_Spectral", pbr="emissive", emissive_hex="#24E2FF", emissive_strength=1.45), arm_obj)

    # 1. Idle (72f): Eerie hovering spectral bob, skull scanning slowly, tattered shroud & cloak drifting smoothly!
    i0 = {
        "Pelvis": up_rot(2, -2, -3), "Spine": up_rot(3, 1, 2), "Chest": up_rot(2, 0, 2),
        "Head": up_rot(4, -2, 8), "Jaw": (4, 0, 0),
        "UpperArm_R": limb_R(14, 10, 0), "Forearm_R": limb_R(24, -6, 0),
        "UpperArm_L": limb_L(10, 12, 0), "Forearm_L": limb_L(28, -10, 0),
        "Cape_Back": cape_rot(6, -3), "Cape_Mid": cape_rot(4, -4), "Cape_Hem": cape_rot(-2, -5),
        "Shroud_F": (4, -3, 0), "Shroud_B": (-8, 3, 0), "Shroud_L": (0, -6, 0), "Shroud_R": (0, 6, 0),
    }
    i1 = {
        "Pelvis": up_rot(-2, 2, 3), "Spine": up_rot(-3, -1, -2), "Chest": up_rot(-3, 0, -2),
        "Head": up_rot(-2, 2, -10), "Jaw": (12, 0, 0),
        "UpperArm_R": limb_R(18, 12, 0), "Forearm_R": limb_R(28, -6, 0),
        "UpperArm_L": limb_L(14, 14, 0), "Forearm_L": limb_L(32, -10, 0),
        "Cape_Back": cape_rot(11, 4), "Cape_Mid": cape_rot(5, 5), "Cape_Hem": cape_rot(-3, 6),
        "Shroud_F": (-4, 3, 0), "Shroud_B": (-14, -4, 0), "Shroud_L": (0, -10, 0), "Shroud_R": (0, 10, 0),
    }
    author_action(arm_obj, "idle", 72, [
        (0,  i0, {"Pelvis": (0, 0, -0.04 * s)}),
        (36, i1, {"Pelvis": (0, 0,  0.07 * s)}),
        (72, i0, {"Pelvis": (0, 0, -0.04 * s)}),
    ])

    # 2. Walk (42f): Menacing forward-leaning spectral glide with gracefully trailing tattered shroud!
    w1 = {
        "Pelvis": up_rot(12, 3, 4), "Spine": up_rot(8, -2, -3), "Chest": up_rot(4, 0, -2),
        "Head": up_rot(-14, 0, 3),
        "UpperArm_R": limb_R(20, 14, 0), "Forearm_R": limb_R(30, -8, 0),
        "UpperArm_L": limb_L(18, 12, 0), "Forearm_L": limb_L(36, -10, 0),
        "Cape_Back": cape_rot(16, -4), "Cape_Mid": cape_rot(6, -5), "Cape_Hem": cape_rot(-4, -6),
        "Shroud_F": (12, 0, 0), "Shroud_B": (-20, -4, 0), "Shroud_L": (10, -8, 0), "Shroud_R": (10, 8, 0),
    }
    w2 = dict(w1)
    w2.update({
        "Pelvis": up_rot(10, -3, -4), "Spine": up_rot(6, 2, 3), "Head": up_rot(-12, 0, -3),
        "Cape_Back": cape_rot(20, 4), "Cape_Mid": cape_rot(8, 5), "Cape_Hem": cape_rot(-3, 6),
        "Shroud_B": (-24, 4, 0),
    })
    author_action(arm_obj, "walk", 42, [
        (0,  w1, {"Pelvis": (0, 0, 0.02 * s)}),
        (21, w2, {"Pelvis": (0, 0, 0.08 * s)}),
        (42, w1, {"Pelvis": (0, 0, 0.02 * s)}),
    ])

    # 3. Attack (33f): Wide Sweeping Grim Reaper Scythe Reap with natural cloth trail (no stiff curl!)
    a_wind = {
        "Pelvis": up_rot(-6, 0, -34), "Spine": up_rot(-10, -4, -36), "Head": up_rot(4, 0, 52), "Jaw": (22, 0, 0),
        "UpperArm_R": limb_R(105, 58, -18), "Forearm_R": limb_R(28, -14, 0),
        "UpperArm_L": limb_L(52, 24, 0), "Forearm_L": limb_L(44, -20, 0),
        "Cape_Back": cape_rot(14, 8), "Cape_Mid": cape_rot(6, 10), "Cape_Hem": cape_rot(-4, 12),
        "Shroud_B": (-18, 8, 0),
    }
    a_reap = {
        "Pelvis": up_rot(14, 0, 32), "Spine": up_rot(20, 6, 42), "Head": up_rot(-12, 0, -46), "Jaw": (34, 0, 0),
        "UpperArm_R": limb_R(46, -48, 22), "Forearm_R": limb_R(14, -24, 0), "Hand_R": limb_R(-28, 0, 0),
        "UpperArm_L": limb_L(-12, 32, 0), "Forearm_L": limb_L(40, -10, 0),
        "Cape_Back": cape_rot(20, -10), "Cape_Mid": cape_rot(8, -12), "Cape_Hem": cape_rot(-6, -14),
        "Shroud_F": (16, 0, 0), "Shroud_B": (-24, -10, 0),
    }
    author_action(arm_obj, "attack", 33, [
        (0,  i0,     {"Pelvis": (0, 0, 0.02 * s)}),
        (10, a_wind, {"Pelvis": (0, 0.12 * s, 0.12 * s)}),
        (16, a_reap, {"Pelvis": (0, -0.22 * s, -0.02 * s)}),
        (22, a_reap, {"Pelvis": (0, -0.14 * s,  0.00)}),
        (33, i0,     {"Pelvis": (0, 0, 0.02 * s)}),
    ])

    # 4. Death (48f): Spectral shudder -> empty shroud collapsing smoothly to the graveyard ground!
    d_shud = {
        "Pelvis": up_rot(-16, 8, -10), "Spine": up_rot(-22, 10, -12), "Head": up_rot(-28, 0, 0), "Jaw": (36, 0, 0),
        "UpperArm_R": limb_R(56, 42, 0), "Forearm_R": limb_R(42, 0, 0),
        "UpperArm_L": limb_L(52, 40, 0), "Forearm_L": limb_L(46, 0, 0),
        "Cape_Back": cape_rot(24, 10), "Cape_Mid": cape_rot(28, 14), "Cape_Hem": cape_rot(30, 16),
    }
    d_heap = {
        "Root": up_rot(78, 0, 6), "Spine": up_rot(18, 0, 0), "Head": up_rot(20, 8, 12), "Jaw": (18, 0, 0),
        "UpperArm_R": limb_R(28, 62, 0), "Forearm_R": limb_R(16, 0, 0),
        "UpperArm_L": limb_L(24, 58, 0), "Forearm_L": limb_L(20, 0, 0),
        "Cape_Back": cape_rot(-12, 0), "Cape_Mid": cape_rot(-10, 0), "Cape_Hem": cape_rot(-8, 0),
        "Shroud_F": (-24, 0, 0), "Shroud_B": (24, 0, 0),
    }
    author_action(arm_obj, "death", 48, [
        (0,  i0,     {"Root": (0, 0, 0), "Pelvis": (0, 0, 0)}),
        (12, d_shud, {"Root": (0, 0, 0.08 * s), "Pelvis": (0, 0, 0.04 * s)}),
        (32, d_heap, {"Root": (0, -0.35 * s, 0.16 * s), "Pelvis": (0, 0, -0.22 * s)}),
        (48, d_heap, {"Root": (0, -0.35 * s, 0.16 * s), "Pelvis": (0, 0, -0.22 * s)}),
    ])

    out = NPC_OUT_DIR / "death_reaper.glb"
    export_glb(out)
    return out


# ==============================================================================
# REGISTRY, STRICT VALIDATION & CYCLES VISUAL QA CONTACT SHEET HARNESS
# ==============================================================================
BOSS_SPECS = [
    ("king_black_dragon", build_king_black_dragon_glb, 4500, 6500, False),
    ("elvarg_dragon",     build_elvarg_dragon_glb,     3800, 5500, False),
    ("blue_dragon",       build_blue_dragon_glb,       3600, 5000, False),
    ("red_dragon",        build_red_dragon_glb,        3600, 5000, False),
    ("tztok_jad",         build_tztok_jad_glb,         4000, 5800, False),
    ("general_graardor",  build_general_graardor_glb,  3800, 5400, False),
    ("giant_mole",        build_giant_mole_glb,        3200, 4600, False),
    ("obor",              build_obor_glb,              3600, 5000, False),
    ("bryophyta",         build_bryophyta_glb,         3600, 5000, False),
    ("tree_spirit",       build_tree_spirit_glb,       3200, 4600, False),
    ("count_draynor",     build_count_draynor_glb,     3200, 4600, False),
    ("death_reaper",      build_death_reaper_glb,      3400, 4800, True),
]


def render_boss_preview(
    glb_path,
    out_png,
    yaw_deg: float = 28.0,
    clip: str = "idle",
    frame: int = 0,
    res=(512, 512),
    samples: int = 16,
    allow_float: bool = False,
):
    """Studio Cycles preview renderer supporting both grounded & hovering (allow_float) bosses w/ true 3/4 yaw."""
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
        arm.rotation_mode = "XYZ"
        arm.rotation_euler = (0.0, 0.0, math.radians(yaw_deg))
        act = bpy.data.actions.get(clip)
        if act is not None:
            if arm.animation_data is None:
                arm.animation_data_create()
            arm.animation_data.action = act
            sc.frame_set(frame)

    stats = validate_npc_glb(glb_path, expected_min_tris=1, allow_float=allow_float, min_joints=1)
    h = max(0.5, stats["boundsMeters"]["height"])
    w_m = max(0.5, stats["boundsMeters"]["width"])
    d_m = max(0.5, stats["boundsMeters"]["depth"])
    radius = max(h, w_m, d_m) * 1.18

    cam_d = bpy.data.cameras.new("StudioCam")
    cam_d.lens = 45.0
    cam_o = bpy.data.objects.new("StudioCam", cam_d)
    sc.collection.objects.link(cam_o)
    sc.camera = cam_o
    cam_o.location = Vector((0.0, -radius * 1.48, h * 0.62))
    direction = Vector((0.0, 0.0, h * 0.48)) - cam_o.location
    cam_o.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    out_png = Path(out_png)
    out_png.parent.mkdir(parents=True, exist_ok=True)
    sc.render.filepath = str(out_png)
    bpy.ops.render.render(write_still=True)
    return out_png


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Open OldRune Wave 21 HDOS Bosses Pack")
    parser.add_argument("--only", nargs="*", default=None, help="Filter boss ids to build")
    parser.add_argument("--qa-dir", type=str, default=None, help="Render Cycles QA previews to this directory")
    parser.add_argument("--qa-clip", type=str, default="idle", help="Clip to render in QA previews")
    parser.add_argument("--qa-frame", type=int, default=0, help="Frame to render in QA previews")
    parser.add_argument("--qa-yaw", type=float, default=28.0, help="Yaw angle in degrees for QA previews")
    parser.add_argument("--qa-samples", type=int, default=16, help="Cycles samples for QA previews")
    parser.add_argument("--qa-res", type=int, default=560, help="Square resolution for QA previews")
    args = parser.parse_args(argv)

    selected = BOSS_SPECS
    if args.only:
        want = set(args.only)
        selected = [spec for spec in BOSS_SPECS if spec[0] in want]
        if not selected:
            raise SystemExit(f"No matching bosses for --only={args.only}")

    results = []
    budget_warnings = []
    for boss_id, build_fn, min_tris, max_tris, allow_float in selected:
        glb_path = build_fn()
        stats = validate_npc_glb(
            glb_path,
            expected_min_tris=min_tris,
            allow_float=allow_float,
            min_joints=6,
        )
        tris = stats["tris"]
        in_budget = min_tris <= tris <= max_tris
        if not in_budget:
            budget_warnings.append(f"{boss_id}: tris={tris} outside [{min_tris}, {max_tris}]")
        results.append((boss_id, glb_path, min_tris, max_tris, stats, in_budget))

    print("\n" + "=" * 112)
    print("WAVE 21 HDOS BOSSES PACK — STRICT VALIDATION SUMMARY")
    print("=" * 112)
    print(f"{'Boss ID':<20} {'Tris':>6} {'Budget':>13} {'Mats':>4} {'Jnts':>4} {'W x H x D (m)':>20} {'minY':>7} {'Status':>8}")
    print("-" * 112)
    for boss_id, _, min_t, max_t, st, ok in results:
        b = st["boundsMeters"]
        dim_s = f"{b['width']:.2f}x{b['height']:.2f}x{b['depth']:.2f}"
        status = "PASS" if ok else "OVER/UND"
        print(f"{boss_id:<20} {st['tris']:>6} {f'[{min_t}-{max_t}]':>13} {len(st['materials']):>4} {len(st['joints']):>4} {dim_s:>20} {b['minY']:>+7.3f} {status:>8}")
    print("=" * 112)

    if args.qa_dir:
        qa_root = Path(args.qa_dir)
        qa_root.mkdir(parents=True, exist_ok=True)
        float_map = {spec[0]: spec[4] for spec in BOSS_SPECS}
        for boss_id, glb_path, _, _, _, _ in results:
            yaw = args.qa_yaw
            if boss_id in ("king_black_dragon", "elvarg_dragon", "blue_dragon", "red_dragon", "giant_mole", "tztok_jad"):
                yaw = 34.0
            out_png = qa_root / f"{boss_id}_{args.qa_clip}_f{args.qa_frame}.png"
            render_boss_preview(
                glb_path, out_png, yaw_deg=yaw,
                clip=args.qa_clip, frame=args.qa_frame,
                res=(args.qa_res, args.qa_res), samples=args.qa_samples,
                allow_float=float_map.get(boss_id, False),
            )
            print(f"[QA] Rendered {out_png}")

    if budget_warnings:
        print("\n[BUDGET WARNINGS]")
        for w in budget_warnings:
            print("  -", w)
        raise SystemExit(2)
    print("\nALL BOSSES PASSED STRICT VALIDATION & TRIANGLE BUDGETS!")


if __name__ == "__main__":
    main()
