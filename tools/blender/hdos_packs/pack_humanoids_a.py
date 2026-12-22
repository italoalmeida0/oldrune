#!/usr/bin/env python3
"""
Open OldRune Wave 21 — Principal HDOS Humanoid Knights, Warriors & Royalty Pack A.

Generates 16 bespoke studio-grade rigged & animated GLB characters in
`public/assets/models/npcs/` (strictly 3,000-4,800 tris, <= 3 materials,
exact 4 smooth BEZIER clips ['attack', 'death', 'idle', 'walk'], grounded minY ±0.015m):

  1. guard.glb             9. pirate_captain.glb
  2. white_knight.glb     10. vannaka.glb
  3. black_knight.glb     11. duke.glb
  4. al_kharid_warrior.glb 12. king_roald.glb
  5. barbarian.glb        13. prince_ali.glb
  6. ice_warrior.glb      14. wise_old_man.glb
  7. highwayman.glb       15. dwarf.glb
  8. pirate.glb           16. leprechaun.glb

Run:
  blender --background --python tools/blender/hdos_packs/pack_humanoids_a.py
  blender --background --python tools/blender/hdos_packs/pack_humanoids_a.py -- --only guard,vannaka
  blender --background --python tools/blender/hdos_packs/pack_humanoids_a.py -- --qa-dir /tmp/w21_humanoids_a_qa
"""

import bpy
from mathutils import Vector, Euler
import argparse
import json
import math
import sys
from pathlib import Path

PACK_DIR = Path(__file__).resolve().parent
if str(PACK_DIR) not in sys.path:
    sys.path.insert(0, str(PACK_DIR))

from hdos_sculpt import (
    HdosMeshBuilder,
    NPC_OUT_DIR,
    add_socket_attachment_to_mb,
    author_action,
    cape_rot,
    clear_scene,
    create_armature,
    export_glb,
    lerp_srgb,
    limb_L,
    limb_R,
    make_hdos_material,
    make_human_bone_defs,
    render_quick_preview,
    shade_srgb,
    to_srgb,
    up_rot,
    validate_npc_glb,
)

# ==============================================================================
# SHARED HDOS STUDIO SCULPTING HELPERS (ANATOMY, FACES, CAPES, GEAR, ANIMATIONS)
# ==============================================================================
def compute_human_metrics(scale=1.0, shoulder_w=0.21, hip_x=0.10, hunch_y=0.0, leg_ratio=1.0, torso_ratio=1.0, head_scale=1.0):
    s = scale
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
    z_head1 = z_head0 + 0.24 * s
    z_sh = z_neck - 0.04 * s
    z_elb = z_sh - 0.27 * s * torso_ratio
    z_wri = z_elb - 0.25 * s * torso_ratio
    z_hand = z_wri - 0.10 * s
    return {
        "s": s, "sw": sw, "hx": hx, "hy": hy, "hy_h": hy * 1.15, "hs": hs,
        "leg_ratio": leg_ratio, "torso_ratio": torso_ratio,
        "z_hip": z_hip, "z_knee": z_knee, "z_ankle": z_ankle,
        "z_spine": z_spine, "z_chest": z_chest, "z_neck": z_neck,
        "z_head0": z_head0, "z_head1": z_head1,
        "z_sh": z_sh, "z_elb": z_elb, "z_wri": z_wri, "z_hand": z_hand,
    }


def build_hdos_humanoid_body(
    mb: HdosMeshBuilder,
    s=1.0,
    skin="#DFA984",
    torso="#3F7E34",
    sleeves=None,
    legs="#6A5640",
    boots="#422E1C",
    hands=None,
    shoulder_w=0.21,
    hip_w=0.158,
    waist_w=0.146,
    chest_w=0.236,
    arm_r=1.02,
    leg_r=1.00,
    hip_x=0.10,
    hunch_y=0.0,
    leg_ratio=1.0,
    torso_ratio=1.0,
    head_scale=1.0,
    include_face=True,
    include_ears=True,
    pointed_ears=False,
    eye_color="#181412",
    brow_color="#3A2B20",
    brow_tilt_deg=8.0,
    lip_color="#785046",
    eyepatch_side=None,      # 'L' | 'R' | None
    belt_color=None,
    bare_chest=False,
    bare_arms=False,
    sleeveless_vest=False,
    boot_cuff=True,
    curled_toes=False,
    hook_hand_L=False,
    torso_color_fn=None,
    sleeve_color_fn=None,
    legs_color_fn=None,
    flute_chest=0.0,
    billow_legs=1.0,
    include_boots=True,
    include_legs_mesh=True,
):
    """
    Studio-grade HDOS sculpted humanoid base (~1,750-2,050 tris):
      - Sculpted 14-sided head with jawline, chin, cheekbones, nose bridge/nostrils,
        recessed eye sockets, sclera + dark iris + catchlight glint, sculpted brows,
        lips, anatomical/pointed ears.
      - Tapered athletic torso, clavicle collar, seamless deltoid-bicep-forearm arms,
        articulated palms + curled fingers + opposable thumb (or hook socket on L),
        sculpted thighs/calves & grounded cuffed leather boots (exact z=0.000).
    """
    g = compute_human_metrics(s, shoulder_w, hip_x, hunch_y, leg_ratio, torso_ratio, head_scale)
    sw, hx, hy, hy_h, hs = g["sw"], g["hx"], g["hy"], g["hy_h"], g["hs"]
    z_hip, z_knee, z_ankle = g["z_hip"], g["z_knee"], g["z_ankle"]
    z_spine, z_chest, z_neck = g["z_spine"], g["z_chest"], g["z_neck"]
    z_head0, z_sh, z_elb, z_wri, z_hand = g["z_head0"], g["z_sh"], g["z_elb"], g["z_wri"], g["z_hand"]

    skin_rgb = to_srgb(skin)
    skin_sh = shade_srgb(skin_rgb, 0.90)
    skin_deep = shade_srgb(skin_rgb, 0.80)
    skin_hi = shade_srgb(skin_rgb, 1.06)

    sl_col = skin if (bare_chest or bare_arms) else (sleeves if sleeves is not None else torso)
    ha_col = hands if hands is not None else skin
    belt_c = belt_color if belt_color is not None else shade_srgb(torso, 0.56)

    hw = {"Head": 1.0}
    cw = {"Chest": 1.0}

    # 1. Anatomical Neck & Trapezius Base
    mb.add_loft([
        {"c": (0, hy - 0.003 * s, z_neck - 0.048 * s), "rx": 0.090 * s, "ry": 0.072 * s, "n": 12, "w": {"Chest": 0.72, "Neck": 0.28}},
        {"c": (0, hy * 1.04,      z_neck - 0.005 * s), "rx": 0.056 * s, "ry": 0.056 * s, "n": 12, "w": {"Chest": 0.30, "Neck": 0.70}},
        {"c": (0, hy * 1.12,      z_neck + 0.048 * s), "rx": 0.047 * s, "ry": 0.050 * s, "n": 12, "w": {"Neck": 0.65, "Head": 0.35}},
        {"c": (0, hy_h - 0.005 * hs, z_head0 + 0.025 * hs), "rx": 0.045 * hs, "ry": 0.048 * hs, "n": 12, "w": hw},
    ], color=skin, ring_colors=[skin_sh, skin, skin], cap_bottom=True, cap_top=False, smooth=True)

    # 2. Sculpted 14-sided HDOS Head (crisp chin, jawline, cheekbones, orbital recess, brow arch, dome)
    mb.add_loft([
        {"c": (0, hy_h - 0.038 * hs, z_head0 - 0.002 * hs), "rx": 0.032 * hs, "ry": 0.044 * hs, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 1.20},
        {"c": (0, hy_h - 0.022 * hs, z_head0 + 0.032 * hs), "rx": 0.062 * hs, "ry": 0.079 * hs, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 1.14},
        {"c": (0, hy_h - 0.011 * hs, z_head0 + 0.078 * hs), "rx": 0.084 * hs, "ry": 0.096 * hs, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 1.09},
        {"c": (0, hy_h - 0.008 * hs, z_head0 + 0.120 * hs), "rx": 0.087 * hs, "ry": 0.098 * hs, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 1.01},
        {"c": (0, hy_h - 0.006 * hs, z_head0 + 0.154 * hs), "rx": 0.092 * hs, "ry": 0.106 * hs, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 1.09},
        {"c": (0, hy_h + 0.002 * hs, z_head0 + 0.206 * hs), "rx": 0.085 * hs, "ry": 0.100 * hs, "n": 14, "rot": math.pi / 14, "w": hw},
        {"c": (0, hy_h + 0.006 * hs, z_head0 + 0.244 * hs), "rx": 0.046 * hs, "ry": 0.058 * hs, "n": 14, "rot": math.pi / 14, "w": hw},
    ], color=skin, ring_colors=[skin_sh, skin, skin_hi, skin, skin_hi, skin], cap_bottom=True, cap_top=True, smooth=True)

    # Sculpted nose bridge + tip + nostrils + chin highlight
    mb.add_loft([
        {"c": (0, hy_h - 0.098 * hs, z_head0 + 0.082 * hs), "rx": 0.013 * hs, "ry": 0.014 * hs, "n": 8, "w": hw},
        {"c": (0, hy_h - 0.116 * hs, z_head0 + 0.092 * hs), "rx": 0.012 * hs, "ry": 0.014 * hs, "n": 8, "w": hw},
        {"c": (0, hy_h - 0.111 * hs, z_head0 + 0.110 * hs), "rx": 0.010 * hs, "ry": 0.012 * hs, "n": 8, "w": hw},
        {"c": (0, hy_h - 0.100 * hs, z_head0 + 0.134 * hs), "rx": 0.008 * hs, "ry": 0.009 * hs, "n": 8, "w": hw},
    ], color=skin_hi, ring_colors=[skin_sh, skin_hi, skin_hi], cap_bottom=True, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.012 * hs, hy_h - 0.104 * hs, z_head0 + 0.085 * hs), (0.007 * hs, 0.008 * hs, 0.006 * hs), skin_sh, hw, subdiv=1, smooth=True)
    mb.add_lobe((0.0, hy_h - 0.074 * hs, z_head0 + 0.012 * hs), (0.022 * hs, 0.020 * hs, 0.016 * hs), skin_hi, hw, subdiv=1, smooth=True)

    if include_ears:
        for sx in (-1.0, 1.0):
            if pointed_ears:
                mb.add_limb([
                    ((sx * 0.088 * hs, hy_h + 0.004 * hs, z_head0 + 0.106 * hs), 0.018 * hs, 0.022 * hs, hw),
                    ((sx * 0.128 * hs, hy_h + 0.022 * hs, z_head0 + 0.128 * hs), 0.011 * hs, 0.013 * hs, hw),
                    ((sx * 0.156 * hs, hy_h + 0.042 * hs, z_head0 + 0.148 * hs), 0.004 * hs, 0.005 * hs, hw),
                ], color=skin_c_ear if False else skin_sh, n_sides=6, smooth=True)
            else:
                mb.add_lobe(
                    (sx * 0.091 * hs, hy_h + 0.004 * hs, z_head0 + 0.108 * hs),
                    (0.015 * hs, 0.023 * hs, 0.031 * hs), skin, hw, subdiv=1, smooth=True,
                    rot_euler=(0.0, sx * math.radians(10), sx * math.radians(-14)),
                )
                mb.add_lobe(
                    (sx * 0.095 * hs, hy_h + 0.002 * hs, z_head0 + 0.108 * hs),
                    (0.007 * hs, 0.012 * hs, 0.017 * hs), skin_deep, hw, subdiv=1, smooth=True,
                    rot_euler=(0.0, sx * math.radians(10), sx * math.radians(-14)),
                )

    if include_face:
        sclera_c = "#F0EEE8"
        for side_lbl, sx in (("L", 1.0), ("R", -1.0)):
            ex = sx * 0.034 * hs
            ey = hy_h - 0.101 * hs
            ez = z_head0 + 0.122 * hs
            ew = 0.014 * hs
            eh = 0.009 * hs
            # Supraorbital brow ridge
            mb.add_wedge(
                (sx * 0.035 * hs, hy_h - 0.102 * hs, z_head0 + 0.146 * hs), (0.038 * hs, 0.016 * hs, 0.011 * hs),
                taper_top=(0.82, 0.72), color=skin_sh, weights=hw,
                rot_euler=(math.radians(8), 0.0, sx * math.radians(8)), smooth=True,
            )
            if eyepatch_side == side_lbl:
                # Sculpted black leather eyepatch + diagonal strap!
                mb.add_lobe((ex, ey - 0.005 * hs, ez), (0.023 * hs, 0.012 * hs, 0.019 * hs), "#181618", hw, subdiv=1, smooth=True)
                mb.add_limb([
                    ((sx * 0.004 * hs, hy_h - 0.104 * hs, z_head0 + 0.148 * hs), 0.007 * hs, 0.005 * hs, hw),
                    ((sx * 0.068 * hs, hy_h - 0.072 * hs, z_head0 + 0.120 * hs), 0.007 * hs, 0.005 * hs, hw),
                    ((sx * 0.096 * hs, hy_h + 0.010 * hs, z_head0 + 0.118 * hs), 0.007 * hs, 0.005 * hs, hw),
                ], color="#221C18", n_sides=6, smooth=True)
            else:
                dy_out = 0.004 * hs
                if sx > 0:
                    mb.add_quad_patch(
                        (ex - ew * 1.15, ey, ez - eh * 0.85), (ex + ew * 1.15, ey + dy_out, ez - eh * 0.85),
                        (ex + ew * 1.15, ey + dy_out, ez + eh * 0.85), (ex - ew * 1.15, ey, ez + eh * 0.85),
                        color=sclera_c, weights=hw, ao_strength=0.04,
                    )
                else:
                    mb.add_quad_patch(
                        (ex - ew * 1.15, ey + dy_out, ez - eh * 0.85), (ex + ew * 1.15, ey, ez - eh * 0.85),
                        (ex + ew * 1.15, ey, ez + eh * 0.85), (ex - ew * 1.15, ey + dy_out, ez + eh * 0.85),
                        color=sclera_c, weights=hw, ao_strength=0.04,
                    )
                mb.add_quad_patch(
                    (ex - ew * 0.78, ey - 0.0015 * hs, ez - eh * 0.90),
                    (ex + ew * 0.78, ey - 0.0015 * hs, ez - eh * 0.90),
                    (ex + ew * 0.78, ey - 0.0015 * hs, ez + eh * 0.90),
                    (ex - ew * 0.78, ey - 0.0015 * hs, ez + eh * 0.90),
                    color=eye_color, weights=hw, ao_strength=0.04,
                )
                mb.add_quad_patch(
                    (ex + ew * 0.08, ey - 0.0025 * hs, ez + eh * 0.06),
                    (ex + ew * 0.52, ey - 0.0025 * hs, ez + eh * 0.06),
                    (ex + ew * 0.52, ey - 0.0025 * hs, ez + eh * 0.56),
                    (ex + ew * 0.08, ey - 0.0025 * hs, ez + eh * 0.56),
                    color="#FFFFFF", weights=hw, ao_strength=0.0,
                )
            # Expressive contoured eyebrow
            mb.add_wedge(
                (ex, ey - 0.002 * hs, ez + eh * 1.95), (ew * 2.55, 0.008 * hs, 0.008 * hs),
                taper_top=(0.88, 0.80), color=brow_color, weights=hw,
                rot_euler=(0.0, sx * math.radians(-brow_tilt_deg), sx * math.radians(10)), smooth=False, ao_strength=0.08,
            )
        # Sculpted mouth & lower lip highlight
        mb.add_quad_patch(
            (-0.022 * hs, hy_h - 0.098 * hs, z_head0 + 0.052 * hs),
            ( 0.022 * hs, hy_h - 0.098 * hs, z_head0 + 0.052 * hs),
            ( 0.019 * hs, hy_h - 0.098 * hs, z_head0 + 0.060 * hs),
            (-0.019 * hs, hy_h - 0.098 * hs, z_head0 + 0.060 * hs),
            color=lip_color, weights=hw, ao_strength=0.08,
        )
        mb.add_lobe((0.0, hy_h - 0.095 * hs, z_head0 + 0.045 * hs), (0.016 * hs, 0.007 * hs, 0.005 * hs), skin_hi, hw, subdiv=1, smooth=True)

    # 3. Torso (Athletic 14-sided sculpted chest, waist & hip taper)
    t_col = skin if bare_chest else torso
    t_hi = shade_srgb(t_col, 1.05)
    t_sh = shade_srgb(t_col, 0.88)
    mb.add_loft([
        {"c": (0, 0.0, z_hip + 0.005 * s * torso_ratio),          "rx": (hip_w + 0.016) * s,   "ry": 0.114 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.85, "Spine": 0.15}},
        {"c": (0, 0.0, z_spine - 0.025 * s * torso_ratio),        "rx": (waist_w + 0.004) * s, "ry": 0.100 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.30, "Spine": 0.70}},
        {"c": (0, 0.0, z_spine + 0.045 * s * torso_ratio),        "rx": (waist_w + 0.014) * s, "ry": 0.104 * s, "n": 14, "rot": math.pi / 14, "w": {"Spine": 0.80, "Chest": 0.20}},
        {"c": (0, hy * 0.5 - 0.006 * s, z_chest),                 "rx": (chest_w * 0.92) * s,  "ry": 0.122 * s, "n": 14, "rot": math.pi / 14, "w": {"Spine": 0.22, "Chest": 0.78}, "keel_front": 0.016 * s, "flute_amp": flute_chest, "flute_freq": 7},
        {"c": (0, hy - 0.007 * s, z_neck - 0.078 * s * torso_ratio), "rx": chest_w * s,        "ry": 0.126 * s, "n": 14, "rot": math.pi / 14, "w": cw, "keel_front": 0.020 * s, "flute_amp": flute_chest, "flute_freq": 7},
        {"c": (0, hy + 0.002 * s, z_neck - 0.006 * s),            "rx": (chest_w * 0.68) * s,  "ry": 0.092 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.88, "Neck": 0.12}},
    ], color=t_col, ring_colors=[t_sh, belt_c, t_col, t_hi, t_col], cap_bottom=True, cap_top=True, smooth=True, color_fn=torso_color_fn)

    if bare_chest:
        # Sculpted heroic pectorals, sternum furrow & abdominal musculature
        for sx in (-1.0, 1.0):
            mb.add_lobe(
                (sx * chest_w * 0.38 * s, hy - 0.114 * s, z_neck - 0.115 * s * torso_ratio),
                (chest_w * 0.34 * s, 0.044 * s, 0.068 * s * torso_ratio),
                skin_hi, cw, subdiv=2, smooth=True,
                rot_euler=(math.radians(-6), sx * math.radians(-8), sx * math.radians(14)),
            )
            mb.add_lobe(
                (sx * waist_w * 0.28 * s, -0.096 * s, z_spine + 0.06 * s * torso_ratio),
                (waist_w * 0.24 * s, 0.028 * s, 0.046 * s * torso_ratio),
                skin_hi, {"Spine": 0.75, "Chest": 0.25}, subdiv=1, smooth=True,
            )

    # 4. Seamless Muscular/Tailored Arms & Sculpted Hands
    sl_rgb = to_srgb(sl_col)
    sl_hi = shade_srgb(sl_rgb, 1.04)
    sl_cuff = shade_srgb(sl_rgb, 0.86)
    ha_rgb = to_srgb(ha_col)
    ha_sh = shade_srgb(ha_rgb, 0.90)
    ha_hi = shade_srgb(ha_rgb, 1.04)

    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh_b, ua_b, fa_b, ha_b = f"Shoulder_{side}", f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        mb.add_limb([
            ((sx * (sw - 0.044 * s), hy,           z_sh + 0.002 * s),                     0.058 * arm_r * s, 0.058 * arm_r * s, {"Chest": 0.65, sh_b: 0.35}),
            ((sx * (sw - 0.005 * s), hy + 0.002 * s, z_sh - 0.032 * s * torso_ratio),     0.064 * arm_r * s, 0.061 * arm_r * s, {"Chest": 0.25, sh_b: 0.35, ua_b: 0.40}),
            ((sx * (sw + 0.011 * s), hy + 0.007 * s, z_sh - 0.095 * s * torso_ratio),     0.059 * arm_r * s, 0.057 * arm_r * s, {sh_b: 0.12, ua_b: 0.88}),
            ((sx * (sw + 0.018 * s), hy + 0.010 * s, (z_sh + z_elb) * 0.5),               0.057 * arm_r * s, 0.056 * arm_r * s, {ua_b: 1.0}),
            ((sx * (sw + 0.025 * s), hy + 0.015 * s, z_elb),                              0.048 * arm_r * s, 0.049 * arm_r * s, {ua_b: 0.50, fa_b: 0.50}),
            ((sx * (sw + 0.029 * s), hy + 0.004 * s, z_elb - 0.08 * s * torso_ratio),     0.051 * arm_r * s, 0.049 * arm_r * s, {fa_b: 1.0}),
            ((sx * (sw + 0.033 * s), hy - 0.011 * s, z_wri + 0.065 * s * torso_ratio),    0.042 * arm_r * s, 0.040 * arm_r * s, {fa_b: 0.90, ha_b: 0.10}),
            ((sx * (sw + 0.035 * s), hy - 0.020 * s, z_wri),                              0.036 * arm_r * s, 0.035 * arm_r * s, {fa_b: 0.75, ha_b: 0.25}),
        ], color=sl_col, ring_colors=[sl_col, sl_hi, sl_hi, sl_col, sl_hi, sl_col, sl_cuff], n_sides=10, cap_start=True, cap_end=True, smooth=True, color_fn=sleeve_color_fn)

        if hook_hand_L and side == "L":
            # Skip fleshy left hand; pirate captain attaches leather cup + iron hook!
            continue

        hw_m = {ha_b: 1.0}
        hand_x = sx * (sw + 0.035 * s)
        mb.add_loft([
            {"c": (hand_x,               hy - 0.020 * s, z_wri),                             "rx": 0.033 * arm_r * s, "ry": 0.036 * arm_r * s, "n": 10, "w": hw_m},
            {"c": (hand_x + sx * 0.002 * s, hy - 0.030 * s, z_wri - 0.038 * s),              "rx": 0.035 * arm_r * s, "ry": 0.045 * arm_r * s, "n": 10, "w": hw_m},
            {"c": (hand_x + sx * 0.001 * s, hy - 0.038 * s, z_wri - 0.074 * s),              "rx": 0.027 * arm_r * s, "ry": 0.040 * arm_r * s, "n": 10, "w": hw_m},
            {"c": (hand_x - sx * 0.004 * s, hy - 0.042 * s, z_hand),                         "rx": 0.018 * arm_r * s, "ry": 0.027 * arm_r * s, "n": 10, "w": hw_m},
        ], color=ha_col, ring_colors=[ha_col, ha_hi, ha_sh], cap_bottom=True, cap_top=True, smooth=True)
        # Sculpted opposable thumb
        mb.add_limb([
            ((hand_x - sx * 0.018 * s, hy - 0.042 * s, z_wri - 0.022 * s), 0.016 * arm_r * s, 0.016 * arm_r * s, hw_m),
            ((hand_x - sx * 0.032 * s, hy - 0.062 * s, z_wri - 0.052 * s), 0.013 * arm_r * s, 0.014 * arm_r * s, hw_m),
            ((hand_x - sx * 0.029 * s, hy - 0.068 * s, z_wri - 0.080 * s), 0.008 * arm_r * s, 0.009 * arm_r * s, hw_m),
        ], color=ha_sh, n_sides=6, smooth=True)

    # 5. Pelvis & Legs
    if include_legs_mesh:
        lc_rgb = to_srgb(legs)
        lc_sh = shade_srgb(lc_rgb, 0.90)
        lc_hi = shade_srgb(lc_rgb, 1.04)
        mb.add_loft([
            {"c": (0, 0.0, z_hip - 0.075 * s * leg_ratio), "rx": (hip_w - 0.004) * s, "ry": 0.100 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 1.0}},
            {"c": (0, 0.0, z_hip + 0.005 * s * leg_ratio), "rx": (hip_w - 0.008) * s, "ry": 0.096 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 1.0}},
            {"c": (0, 0.0, z_hip + 0.085 * s * leg_ratio), "rx": (hip_w - 0.024) * s, "ry": 0.084 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 0.75, "Spine": 0.25}},
        ], color=legs, cap_bottom=True, cap_top=True, smooth=True)

        for side, sx in (("L", 1.0), ("R", -1.0)):
            th_b, sh_b = f"Thigh_{side}", f"Shin_{side}"
            bx = sx * hx
            b_mid = billow_legs
            mb.add_limb([
                ((bx,  0.000,     z_hip - 0.02 * s * leg_ratio),           0.076 * leg_r * s,        0.078 * leg_r * s,        {"Pelvis": 0.55, th_b: 0.45}),
                ((bx, -0.005 * s, z_hip - 0.14 * s * leg_ratio),           0.084 * leg_r * b_mid * s, 0.086 * leg_r * b_mid * s, {th_b: 1.0}),
                ((bx, -0.011 * s, (z_hip + z_knee) * 0.5),                 0.078 * leg_r * b_mid * s, 0.081 * leg_r * b_mid * s, {th_b: 1.0}),
                ((bx, -0.014 * s, z_knee),                                 0.064 * leg_r * (0.6 + 0.4 * b_mid) * s, 0.067 * leg_r * (0.6 + 0.4 * b_mid) * s, {th_b: 0.50, sh_b: 0.50}),
                ((bx,  0.006 * s, (z_knee + z_ankle) * 0.62),              0.065 * leg_r * (0.5 + 0.5 * b_mid) * s, 0.068 * leg_r * (0.5 + 0.5 * b_mid) * s, {sh_b: 1.0}),
                ((bx,  0.008 * s, z_ankle + 0.095 * s * leg_ratio),        0.046 * leg_r * s,        0.048 * leg_r * s,        {sh_b: 1.0}),
            ], color=legs, ring_colors=[legs, lc_hi, legs, lc_sh, lc_hi], n_sides=10, cap_start=True, cap_end=True, smooth=True, color_fn=legs_color_fn)

    # 6. Grounded Cuffed Medieval Boots / Shoes (EXACT z = 0.000!)
    if include_boots:
        bc_rgb = to_srgb(boots)
        cuff_c = shade_srgb(bc_rgb, 1.16)
        sole_c = shade_srgb(bc_rgb, 0.54)
        for side, sx in (("L", 1.0), ("R", -1.0)):
            sh_b, ft_b = f"Shin_{side}", f"Foot_{side}"
            bx = sx * hx
            fw_x = 0.050 * leg_r * s
            mb.add_loft([
                {"c": (bx, 0.008 * s, max(0.055 * s, z_ankle - 0.018 * s * leg_ratio)), "rx": 0.050 * leg_r * s, "ry": 0.055 * leg_r * s, "n": 10, "w": {sh_b: 0.30, ft_b: 0.70}},
                {"c": (bx, 0.008 * s, z_ankle + 0.080 * s * leg_ratio),                 "rx": 0.053 * leg_r * s, "ry": 0.055 * leg_r * s, "n": 10, "w": {sh_b: 0.90, ft_b: 0.10}},
                {"c": (bx, 0.006 * s, z_ankle + 0.128 * s * leg_ratio),                 "rx": (0.063 if boot_cuff else 0.052) * leg_r * s, "ry": (0.065 if boot_cuff else 0.054) * leg_r * s, "n": 10, "w": {sh_b: 1.0}},
            ], color=boots, ring_colors=[boots, cuff_c if boot_cuff else boots], cap_bottom=False, cap_top=True, smooth=True)

            fw = {ft_b: 1.0}
            z_welt = min(0.024 * s, 0.25 * z_ankle)
            z_top = max(0.065 * s, z_ankle - 0.012 * s * leg_ratio)
            mb.add_loft([
                ([(bx - fw_x,        0.064 * s, 0.000), (bx + fw_x,        0.064 * s, 0.000),
                  (bx + fw_x * 1.06, -0.055 * s, 0.000), (bx + fw_x * 0.74, -0.166 * s, 0.003 * s),
                  (bx - fw_x * 0.74, -0.166 * s, 0.003 * s), (bx - fw_x * 1.06, -0.055 * s, 0.000)], fw),
                ([(bx - fw_x * 1.02, 0.066 * s, z_welt), (bx + fw_x * 1.02, 0.066 * s, z_welt),
                  (bx + fw_x * 1.08, -0.055 * s, z_welt * 0.85), (bx + fw_x * 0.76, -0.168 * s, z_welt * 0.85),
                  (bx - fw_x * 0.76, -0.168 * s, z_welt * 0.85), (bx - fw_x * 1.08, -0.055 * s, z_welt * 0.85)], fw),
                ([(bx - fw_x * 0.88, 0.054 * s, z_top), (bx + fw_x * 0.88, 0.054 * s, z_top),
                  (bx + fw_x * 0.92, -0.045 * s, z_top * 0.82), (bx + fw_x * 0.56, -0.152 * s, z_top * 0.50),
                  (bx - fw_x * 0.56, -0.152 * s, z_top * 0.50), (bx - fw_x * 0.92, -0.045 * s, z_top * 0.82)], fw),
            ], color=boots, ring_colors=[sole_c, boots], cap_bottom=True, cap_top=True, smooth=True)
            if curled_toes:
                mb.add_horn([
                    ((bx, -0.152 * s, z_top * 0.34), 0.024 * s, 0.020 * s, fw),
                    ((bx, -0.205 * s, z_top * 0.55), 0.014 * s, 0.013 * s, fw),
                    ((bx, -0.195 * s, z_top * 1.05), 0.003 * s, 0.003 * s, fw),
                ], color=boots, tip_color=cuff_c, n_sides=6, weights=fw, smooth=True)

    return g


def add_flowing_cape(
    mb: HdosMeshBuilder,
    g: dict,
    color="#1E3E8C",
    inner_color=None,
    trim_color=None,
    length_ratio: float = 0.98,
    width_top: float = 0.21,
    width_bot: float = 0.33,
    flare_back: float = 0.13,
    thickness: float = 0.022,
    tattered: bool = False,
    ermine_hem: bool = False,
    pleat_amp: float = 0.014,
):
    """
    Smoothly skinned pleated HDOS cape across Chest -> Cape_Back -> Cape_Mid -> Cape_Hem
    (exact 2-bone max per vertex, zero clipping, distinct lining, border trim, and optional
    jagged tattered hem or royal spotted ermine border!).
    """
    s = g["s"]
    hy = g["hy"]
    ox = 0.0
    oy = hy + 0.125 * s
    oz = g["z_sh"] + 0.015 * s
    max_len = max(0.35 * s, oz - 0.16 * s)
    length = min(max_len, 1.02 * s * length_ratio)

    c_out = to_srgb(color)
    c_in = to_srgb(inner_color) if inner_color is not None else shade_srgb(c_out, 0.72)
    c_trim = to_srgb(trim_color) if trim_color is not None else None
    c_erm = to_srgb("#F4F0E8")
    c_spot = to_srgb("#222024")

    row_weights = [
        {"Chest": 0.52, "Cape_Back": 0.48},
        {"Chest": 0.14, "Cape_Back": 0.86},
        {"Cape_Back": 0.70, "Cape_Mid": 0.30},
        {"Cape_Back": 0.24, "Cape_Mid": 0.76},
        {"Cape_Mid": 0.66, "Cape_Hem": 0.34},
        {"Cape_Mid": 0.20, "Cape_Hem": 0.80},
        {"Cape_Hem": 1.0},
    ]
    rows = len(row_weights)
    cols = 7

    grid_out = []
    grid_in = []
    for r in range(rows):
        t = r / (rows - 1)
        hw_r = (width_top + (width_bot - width_top) * (t ** 0.86)) * s
        y_base = oy + flare_back * s * (t ** 1.12)
        w = row_weights[r]
        ro, ri = [], []
        for k in range(cols):
            u = (k / (cols - 1)) * 2.0 - 1.0
            x = ox + u * hw_r
            z = oz - length * t
            if tattered and r == rows - 1:
                # Jagged arctic/bandit hem
                notch = (0.095 * s) if (k % 2 == 1) else (-0.025 * s)
                z += notch
            pleat = pleat_amp * s * math.cos(u * math.pi * 2.0) * (t ** 0.75)
            y_arch = y_base - 0.028 * s * (u * u) + pleat
            th = thickness * s * (1.0 - 0.28 * t)
            ro.append(mb._add_vert((x, y_arch + th * 0.5, z), w))
            ri.append(mb._add_vert((x, y_arch - th * 0.5, z), w))
        grid_out.append(ro)
        grid_in.append(ri)

    faces = []
    for r in range(rows - 1):
        for k in range(cols - 1):
            is_side = (k == 0 or k == cols - 2)
            is_hem = (r == rows - 2)
            fc_out = c_out
            if ermine_hem and (is_hem or is_side):
                fc_out = c_spot if ((r + k) % 2 == 1 and is_hem) else c_erm
            elif c_trim is not None and (is_hem or is_side):
                fc_out = c_trim
            fc_in = c_erm if (ermine_hem and is_hem) else c_in

            f1 = mb._add_face([grid_out[r][k], grid_out[r][k + 1], grid_out[r + 1][k + 1], grid_out[r + 1][k]], fc_out, 0.90, True)
            f2 = mb._add_face([grid_in[r][k + 1], grid_in[r][k], grid_in[r + 1][k], grid_in[r + 1][k + 1]], fc_in, 0.90, True)
            if f1:
                faces.append(f1)
            if f2:
                faces.append(f2)

    edge_c = c_erm if ermine_hem else (c_trim if c_trim is not None else c_out)
    for k in range(cols - 1):
        ft = mb._add_face([grid_in[0][k], grid_in[0][k + 1], grid_out[0][k + 1], grid_out[0][k]], c_out, 0.9, False)
        fb = mb._add_face([grid_out[-1][k], grid_out[-1][k + 1], grid_in[-1][k + 1], grid_in[-1][k]], edge_c, 0.9, False)
        if ft:
            faces.append(ft)
        if fb:
            faces.append(fb)
    for r in range(rows - 1):
        fl = mb._add_face([grid_in[r][0], grid_out[r][0], grid_out[r + 1][0], grid_in[r + 1][0]], edge_c, 0.9, False)
        fr = mb._add_face([grid_out[r][-1], grid_in[r][-1], grid_in[r + 1][-1], grid_out[r + 1][-1]], edge_c, 0.9, False)
        if fl:
            faces.append(fl)
        if fr:
            faces.append(fr)

    mid_c = Vector((ox, oy + flare_back * s * 0.45, oz - length * 0.5))
    mb._ensure_outward(faces, mid_c)
    return faces


def add_hair_short(mb: HdosMeshBuilder, g: dict, color="#4A301A"):
    """Layered medieval short hair w/ swept forehead bangs, crown volume & tapered side locks."""
    hs = g["hs"]
    z0 = g["z_head0"]
    hy = g["hy_h"]
    hw = {"Head": 1.0}
    c = to_srgb(color)
    c_sh = shade_srgb(c, 0.85)
    c_hi = shade_srgb(c, 1.08)
    mb.add_loft([
        {"c": (0, hy + 0.028 * hs, z0 + 0.095 * hs), "rx": 0.092 * hs, "ry": 0.092 * hs, "n": 12, "rot": math.pi / 12, "w": hw, "front_y": 0.62, "back_y": 1.18},
        {"c": (0, hy + 0.015 * hs, z0 + 0.148 * hs), "rx": 0.098 * hs, "ry": 0.106 * hs, "n": 12, "rot": math.pi / 12, "w": hw, "front_y": 0.88, "back_y": 1.14},
        {"c": (0, hy + 0.006 * hs, z0 + 0.190 * hs), "rx": 0.102 * hs, "ry": 0.116 * hs, "n": 12, "rot": math.pi / 12, "w": hw, "front_y": 1.04, "back_y": 1.08},
        {"c": (0, hy + 0.004 * hs, z0 + 0.232 * hs), "rx": 0.094 * hs, "ry": 0.108 * hs, "n": 12, "rot": math.pi / 12, "w": hw},
        {"c": (0, hy + 0.006 * hs, z0 + 0.264 * hs), "rx": 0.056 * hs, "ry": 0.068 * hs, "n": 12, "rot": math.pi / 12, "w": hw},
    ], color=c, ring_colors=[c_sh, c, c_hi, c_hi], cap_bottom=True, cap_top=True, smooth=True)
    mb.add_wedge(
        (-0.020 * hs, hy - 0.096 * hs, z0 + 0.184 * hs), (0.092 * hs, 0.036 * hs, 0.038 * hs),
        taper_top=(0.82, 0.72), color=c_hi, weights=hw, rot_euler=(math.radians(-18), math.radians(-8), 0), smooth=True,
    )
    mb.add_wedge(
        (0.042 * hs, hy - 0.090 * hs, z0 + 0.180 * hs), (0.064 * hs, 0.032 * hs, 0.034 * hs),
        taper_top=(0.78, 0.70), color=c, weights=hw, rot_euler=(math.radians(-14), math.radians(14), 0), smooth=True,
    )
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.088 * hs, hy - 0.006 * hs, z0 + 0.152 * hs), 0.012 * hs, 0.018 * hs, hw),
            ((sx * 0.085 * hs, hy - 0.015 * hs, z0 + 0.120 * hs), 0.010 * hs, 0.015 * hs, hw),
            ((sx * 0.080 * hs, hy - 0.017 * hs, z0 + 0.094 * hs), 0.005 * hs, 0.008 * hs, hw),
        ], color=c_sh, n_sides=6, smooth=True)


def add_trimmed_beard(mb: HdosMeshBuilder, g: dict, color="#3A281A", length: float = 0.06, full_cheeks: bool = True):
    """Groomed noble/desert beard + sculpted mustache."""
    hs = g["hs"]
    z0 = g["z_head0"]
    hy = g["hy_h"]
    hw = {"Head": 1.0}
    c = to_srgb(color)
    c_hi = shade_srgb(c, 1.08)
    c_sh = shade_srgb(c, 0.84)
    mb.add_loft([
        {"c": (0, hy - 0.068 * hs, z0 - length * hs),       "rx": 0.030 * hs, "ry": 0.030 * hs, "n": 10, "w": hw},
        {"c": (0, hy - 0.056 * hs, z0 + 0.010 * hs),        "rx": (0.068 if full_cheeks else 0.050) * hs, "ry": 0.058 * hs, "n": 10, "w": hw, "front_y": 1.15},
        {"c": (0, hy - 0.036 * hs, z0 + 0.062 * hs),        "rx": (0.086 if full_cheeks else 0.062) * hs, "ry": 0.072 * hs, "n": 10, "w": hw, "front_y": 1.12},
    ], color=c, ring_colors=[c_sh, c], cap_bottom=True, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((0.0,            hy - 0.102 * hs, z0 + 0.068 * hs), 0.014 * hs, 0.012 * hs, hw),
            ((sx * 0.038 * hs, hy - 0.098 * hs, z0 + 0.064 * hs), 0.014 * hs, 0.012 * hs, hw),
            ((sx * 0.066 * hs, hy - 0.080 * hs, z0 + 0.048 * hs), 0.008 * hs, 0.008 * hs, hw),
        ], color=c_hi, n_sides=6, smooth=True)


def add_angled_shield_geometry(
    mb_body: HdosMeshBuilder,
    mb_trim: HdosMeshBuilder,
    arm_obj,
    s: float,
    style: str = "kite",       # 'kite' | 'round' | 'sq_dragon'
    width: float = 0.48,
    height: float = 0.66,
    color_face="#EEF2F8",
    color_rim="#E8B830",
    color_emblem="#1F4FA8",
    emblem_style: str = "saradomin",  # 'saradomin' | 'chevron' | 'boss' | 'dragon'
    yaw_deg: float = -24.0,
):
    """Build curved beveled heraldic shield angled cleanly on Shield_L socket."""
    ang = math.radians(yaw_deg)
    ca, sa = math.cos(ang), math.sin(ang)

    def tx(x, y, z):
        return (x * ca - y * sa, x * sa + y * ca, z)

    hw, hh = width * 0.5 * s, height * 0.5 * s
    if style == "round":
        n = 12
        outline = [(math.cos(2.0 * math.pi * i / n) * hw, math.sin(2.0 * math.pi * i / n) * hh) for i in range(n)]
    elif style == "sq_dragon":
        outline = [
            (-hw, hh * 0.96), (0.0, hh * 1.02), (hw, hh * 0.96),
            (hw * 0.98, -hh * 0.36), (hw * 0.72, -hh * 0.82), (0.0, -hh),
            (-hw * 0.72, -hh * 0.82), (-hw * 0.98, -hh * 0.36),
        ]
    else:  # kite
        outline = [
            (-hw * 0.88, hh * 0.92), (0.0, hh * 1.04), (hw * 0.88, hh * 0.92),
            (hw, hh * 0.20), (hw * 0.64, -hh * 0.48), (0.0, -hh),
            (-hw * 0.64, -hh * 0.48), (-hw, hh * 0.20),
        ]

    c_face_sh = shade_srgb(color_face, 0.76)

    def build_plate(m):
        r0 = [tx(-0.020 * s, py, pz) for py, pz in outline]
        r1 = [tx( 0.022 * s, py, pz) for py, pz in outline]
        r2 = [tx( 0.056 * s, py * 0.56, pz * 0.72) for py, pz in outline]
        m.add_loft([(r0, None), (r1, None), (r2, None)], color=color_face, ring_colors=[c_face_sh, color_face], top_color=color_face, bottom_color=c_face_sh, cap_bottom=True, cap_top=True, smooth=False)
        # Inner wooden/leather forearm grip strap on back
        m.add_box(tx(-0.036 * s, 0.0, 0.0), (0.022 * s, 0.14 * s, 0.042 * s), color="#3E2A1A", rot_euler=(0, 0, ang))

    def build_rim_and_emblem(m):
        rim_pts = [(tx(0.030 * s, py * 0.99, pz * 0.99), 0.018 * s, 0.018 * s, None) for py, pz in outline]
        rim_pts.append(rim_pts[0])
        m.add_limb(rim_pts, color=color_rim, n_sides=6, cap_start=False, cap_end=False, smooth=False)
        if emblem_style == "saradomin":
            # Four-pointed Saradomin star + vertical/horizontal cross bars
            m.add_wedge(tx(0.064 * s, 0.0, -0.02 * s), (0.022 * s, 0.052 * s, height * 0.76 * s), taper_top=(0.65, 0.65), color=color_rim, rot_euler=(0, 0, ang), smooth=False)
            m.add_wedge(tx(0.064 * s, 0.0,  0.07 * s), (0.022 * s, width * 0.66 * s, 0.052 * s), taper_top=(0.82, 0.82), color=color_rim, rot_euler=(0, 0, ang), smooth=False)
            m.add_lobe(tx(0.074 * s, 0.0, 0.07 * s), (0.022 * s, 0.062 * s, 0.062 * s), color_emblem, subdiv=2, smooth=True)
        elif emblem_style == "chevron":
            m.add_wedge(tx(0.064 * s, 0.0, 0.02 * s), (0.022 * s, 0.054 * s, height * 0.72 * s), taper_top=(0.55, 0.55), color=color_emblem, rot_euler=(0, 0, ang), smooth=False)
            for sy in (-1.0, 1.0):
                m.add_wedge(tx(0.064 * s, sy * 0.075 * s, 0.12 * s), (0.020 * s, 0.155 * s, 0.044 * s), taper_top=(0.85, 0.85), color=color_emblem, rot_euler=(sy * math.radians(28), 0, ang), smooth=False)
            m.add_lobe(tx(0.072 * s, 0.0, 0.06 * s), (0.022 * s, 0.046 * s, 0.046 * s), color_rim, subdiv=1, smooth=True)
        elif emblem_style == "dragon":
            # Iconic OSRS Dragon Sq Shield: golden corner bosses, inner border & sculpted golden dragon crest!
            for sy in (-1.0, 1.0):
                m.add_lobe(tx(0.048 * s, sy * hw * 0.72, hh * 0.72), (0.020 * s, 0.032 * s, 0.032 * s), color_rim, subdiv=1, smooth=True)
                # Swept dragon wing bars
                m.add_wedge(tx(0.064 * s, sy * 0.095 * s, 0.06 * s), (0.022 * s, 0.165 * s, 0.056 * s), taper_top=(0.62, 0.62), color=color_rim, rot_euler=(sy * math.radians(32), 0, ang), smooth=False)
                m.add_wedge(tx(0.064 * s, sy * 0.080 * s, -0.09 * s), (0.020 * s, 0.130 * s, 0.042 * s), taper_top=(0.55, 0.55), color=color_rim, rot_euler=(sy * math.radians(-26), 0, ang), smooth=False)
            # Central gold dragon spine & horned crest head
            m.add_wedge(tx(0.066 * s, 0.0, 0.00 * s), (0.024 * s, 0.058 * s, height * 0.72 * s), taper_top=(0.55, 0.55), color=color_rim, rot_euler=(0, 0, ang), smooth=False)
            m.add_lobe(tx(0.078 * s, 0.0, 0.08 * s), (0.026 * s, 0.064 * s, 0.076 * s), color_rim, subdiv=2, smooth=True)
            m.add_lobe(tx(0.088 * s, 0.0, 0.08 * s), (0.016 * s, 0.028 * s, 0.034 * s), "#1E1216", subdiv=1, smooth=True)
        else:  # boss (round shield)
            m.add_lobe(tx(0.066 * s, 0.0, 0.0), (0.036 * s, 0.072 * s, 0.072 * s), color_rim, subdiv=2, smooth=True)
            for k in range(6):
                a = 2.0 * math.pi * k / 6
                m.add_lobe(tx(0.042 * s, math.cos(a) * hw * 0.80, math.sin(a) * hh * 0.80), (0.012 * s, 0.014 * s, 0.014 * s), color_rim, subdiv=1, smooth=True)

    add_socket_attachment_to_mb(mb_body, arm_obj, "Shield_L", build_plate)
    add_socket_attachment_to_mb(mb_trim, arm_obj, "Shield_L", build_rim_and_emblem)


def add_sword_weapon(
    mb_blade: HdosMeshBuilder,
    mb_hilt: HdosMeshBuilder,
    mb_grip: HdosMeshBuilder,
    arm_obj,
    s: float,
    blade_len: float = 0.84,
    blade_w: float = 0.072,
    blade_thick: float = 0.024,
    guard_w: float = 0.24,
    grip_len: float = 0.19,
    c_edge="#DCE4EE",
    c_spine="#9AA6B6",
    c_hilt="#E6B630",
    c_grip="#3A2618",
    curved: bool = False,
    knuckle_bow: bool = False,
    serrated_ice: bool = False,
    two_handed: bool = False,
):
    """Build crisp beveled HDOS sword / scimitar / cutlass / claymore / 2H greatsword on Weapon_R."""
    g_bot = -0.15 * s if two_handed else -0.09 * s
    g_top = g_bot + grip_len * s

    def build_blade(m):
        if curved:
            # Swept scimitar / cutlass blade!
            m.add_blade([
                (0,  0.000 * s, g_top + 0.015 * s, blade_w * 0.86 * s, blade_thick * 1.05 * s),
                (0,  0.028 * s, g_top + blade_len * 0.28 * s, blade_w * 1.08 * s, blade_thick * 1.10 * s),
                (0,  0.052 * s, g_top + blade_len * 0.58 * s, blade_w * 1.54 * s, blade_thick * 1.08 * s),
                (0,  0.014 * s, g_top + blade_len * 0.84 * s, blade_w * 1.78 * s, blade_thick * 0.96 * s),
                (0, -0.082 * s, g_top + blade_len * 1.00 * s, blade_w * 0.82 * s, blade_thick * 0.68 * s),
            ], c_edge, c_spine, curved_tip=0.030 * s)
        else:
            m.add_blade([
                (0, 0, g_top + 0.015 * s, blade_w * 1.15 * s, blade_thick * 1.20 * s),
                (0, 0, g_top + blade_len * 0.42 * s, blade_w * 1.08 * s, blade_thick * 1.08 * s),
                (0, 0, g_top + blade_len * 0.78 * s, blade_w * 0.90 * s, blade_thick * 0.92 * s),
                (0, 0, g_top + blade_len * 1.00 * s, blade_w * 0.50 * s, blade_thick * 0.62 * s),
            ], c_edge, c_spine)
            if serrated_ice:
                for frac in (0.28, 0.54, 0.76):
                    for sy in (-1.0, 1.0):
                        m.add_wedge(
                            (0, sy * blade_w * 0.56 * s, g_top + blade_len * frac * s),
                            (0.018 * s, 0.036 * s, 0.082 * s),
                            taper_top=(0.15, 0.15), color=c_edge,
                            rot_euler=(sy * math.radians(-26), 0, 0), smooth=False,
                        )

    def build_hilt(m):
        m.add_lobe((0, 0, g_bot - 0.020 * s), (0.032 * s, 0.032 * s, 0.032 * s), c_hilt, subdiv=2, smooth=True)
        m.add_box((0, 0, g_top + 0.008 * s), (0.048 * s, guard_w * s, 0.032 * s), color=c_hilt, bevel=0.007 * s, smooth=False)
        for sy in (-1.0, 1.0):
            m.add_lobe((0, sy * guard_w * 0.50 * s, g_top + 0.008 * s), (0.024 * s, 0.024 * s, 0.026 * s), c_hilt, subdiv=1, smooth=True)
        if knuckle_bow:
            m.add_limb([
                ((0, -guard_w * 0.45 * s, g_top + 0.004 * s), 0.013 * s, 0.013 * s, None),
                ((0, -guard_w * 0.64 * s, (g_top + g_bot) * 0.5), 0.014 * s, 0.014 * s, None),
                ((0, -guard_w * 0.36 * s, g_bot - 0.006 * s), 0.012 * s, 0.012 * s, None),
            ], color=c_hilt, n_sides=8, smooth=True)

    def build_grip(m):
        m.add_loft([
            {"c": (0, 0, g_bot), "rx": 0.021 * s, "ry": 0.025 * s, "n": 10},
            {"c": (0, 0, (g_bot + g_top) * 0.5), "rx": 0.023 * s, "ry": 0.027 * s, "n": 10},
            {"c": (0, 0, g_top), "rx": 0.022 * s, "ry": 0.026 * s, "n": 10},
        ], color=c_grip, cap_bottom=True, cap_top=True, smooth=True)

    add_socket_attachment_to_mb(mb_blade, arm_obj, "Weapon_R", build_blade)
    add_socket_attachment_to_mb(mb_hilt, arm_obj, "Weapon_R", build_hilt)
    add_socket_attachment_to_mb(mb_grip, arm_obj, "Weapon_R", build_grip)


def add_full_plate_armor_overlay(
    mb_plate: HdosMeshBuilder,
    mb_trim: HdosMeshBuilder,
    g: dict,
    c_plate="#EEF2F8",
    c_plate_sh="#C6D0DE",
    c_trim="#EAB830",
    flute_amp: float = 0.036,
    spiked_pauldrons: bool = False,
    chest_cross: bool = False,
    chest_gem_color=None,
    mb_gem=None,
):
    """Layered fluted full plate armor (cuirass, gorget, pauldrons, vambraces, tassets, greaves, sabatons)."""
    s = g["s"]
    cz = g["z_chest"]
    hz = g["z_head0"]
    cw = {"Chest": 1.0}

    # Fluted Cuirass w/ central keel ridge
    mb_plate.add_loft([
        {"c": (0,  0.000,      cz - 0.28 * s), "rx": 0.184 * s, "ry": 0.122 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.55, "Spine": 0.45}},
        {"c": (0,  0.000,      cz - 0.16 * s), "rx": 0.170 * s, "ry": 0.114 * s, "n": 14, "rot": math.pi / 14, "w": {"Spine": 0.80, "Chest": 0.20}},
        {"c": (0, -0.008 * s,  cz - 0.01 * s), "rx": 0.228 * s, "ry": 0.140 * s, "n": 14, "rot": math.pi / 14, "w": cw, "keel_front": 0.038 * s, "flute_amp": flute_amp, "flute_freq": 7},
        {"c": (0, -0.010 * s,  cz + 0.15 * s), "rx": 0.264 * s, "ry": 0.150 * s, "n": 14, "rot": math.pi / 14, "w": cw, "keel_front": 0.042 * s, "flute_amp": flute_amp, "flute_freq": 7},
        {"c": (0,  0.002 * s,  cz + 0.23 * s), "rx": 0.190 * s, "ry": 0.114 * s, "n": 14, "rot": math.pi / 14, "w": cw},
    ], color=c_plate, ring_colors=[c_plate_sh, c_plate, c_plate, c_plate], cap_bottom=True, cap_top=True, smooth=True)

    # Armored Gorget & Trim
    mb_plate.add_loft([
        {"c": (0, 0.0, cz + 0.205 * s), "rx": 0.116 * s, "ry": 0.100 * s, "n": 12, "w": {"Chest": 0.6, "Neck": 0.4}},
        {"c": (0, 0.0, hz + 0.005 * s), "rx": 0.092 * s, "ry": 0.088 * s, "n": 12, "w": {"Neck": 0.7, "Head": 0.3}},
    ], color=c_plate, cap_bottom=True, cap_top=True, smooth=True)
    mb_trim.add_loft([
        {"c": (0, 0.0, cz + 0.212 * s), "rx": 0.123 * s, "ry": 0.107 * s, "n": 12, "w": cw},
        {"c": (0, 0.0, cz + 0.244 * s), "rx": 0.114 * s, "ry": 0.099 * s, "n": 12, "w": {"Chest": 0.7, "Neck": 0.3}},
    ], color=c_trim, cap_bottom=False, cap_top=False, smooth=True)

    # Trim waist belt + hip faulds/tassets
    mb_trim.add_loft([
        {"c": (0, 0.0, cz - 0.205 * s), "rx": 0.180 * s, "ry": 0.122 * s, "n": 12, "w": {"Spine": 1.0}},
        {"c": (0, 0.0, cz - 0.148 * s), "rx": 0.182 * s, "ry": 0.124 * s, "n": 12, "w": {"Spine": 1.0}},
    ], color=c_trim, cap_bottom=False, cap_top=False, smooth=True)
    mb_plate.add_loft([
        {"c": (0, 0.0, g["z_hip"] - 0.11 * s), "rx": 0.198 * s, "ry": 0.132 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 1.0}, "flute_amp": flute_amp * 0.7, "flute_freq": 7},
        {"c": (0, 0.0, g["z_hip"] + 0.07 * s), "rx": 0.182 * s, "ry": 0.122 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 1.0}},
    ], color=c_plate, ring_colors=[c_plate_sh], cap_bottom=True, cap_top=True, smooth=True)
    mb_trim.add_loft([
        {"c": (0, 0.0, g["z_hip"] - 0.115 * s), "rx": 0.202 * s, "ry": 0.135 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, g["z_hip"] - 0.082 * s), "rx": 0.198 * s, "ry": 0.132 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 1.0}},
    ], color=c_trim, cap_bottom=False, cap_top=False, smooth=True)

    if chest_cross:
        mb_trim.add_box((0.0, -0.194 * s, cz + 0.08 * s), (0.034 * s, 0.022 * s, 0.24 * s), color=c_trim, bevel=0.005 * s, weights=cw)
        mb_trim.add_box((0.0, -0.194 * s, cz + 0.12 * s), (0.172 * s, 0.022 * s, 0.036 * s), color=c_trim, bevel=0.005 * s, weights=cw)
    else:
        # Chevron breastplate trim
        for sx in (-1.0, 1.0):
            mb_trim.add_wedge(
                (sx * 0.085 * s, -0.186 * s, cz + 0.12 * s), (0.16 * s, 0.022 * s, 0.034 * s),
                taper_top=(0.9, 0.9), color=c_trim, weights=cw,
                rot_euler=(0, sx * math.radians(-26), sx * math.radians(14)), smooth=False,
            )
    if chest_gem_color and mb_gem is not None:
        mb_gem.add_lobe((0.0, -0.206 * s, cz + 0.12 * s), (0.026 * s, 0.015 * s, 0.028 * s), chest_gem_color, cw, subdiv=2, smooth=True, ao_strength=0.1)

    # Layered Pauldrons, Arm Plates, Gauntlets, Platelegs, Knee Poleyns & Sabatons
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha, th, sh, ft = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}", f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        ws = {"Chest": 0.38, ua: 0.62}
        # Layered upper & lower pauldron plates
        mb_plate.add_armor_plate(
            (sx * 0.258 * s, 0.0, cz + 0.205 * s), width=0.168 * s, height=0.126 * s, depth=0.030 * s,
            color=c_plate, trim_color=c_trim, curvature=0.28, weights=ws,
            rot_euler=(0, sx * math.radians(32), sx * math.radians(-90)),
        )
        mb_plate.add_wedge(
            (sx * 0.268 * s, 0.0, cz + 0.195 * s), (0.146 * s, 0.172 * s, 0.112 * s),
            taper_top=(0.68, 0.72), color=c_plate, weights=ws,
            rot_euler=(0, sx * math.radians(24), 0), smooth=False,
        )
        mb_trim.add_wedge(
            (sx * 0.286 * s, 0.0, cz + 0.144 * s), (0.154 * s, 0.180 * s, 0.022 * s),
            taper_top=(0.95, 0.95), color=c_trim, weights=ws,
            rot_euler=(0, sx * math.radians(24), 0), smooth=False,
        )
        if spiked_pauldrons:
            mb_trim.add_cone(
                (sx * 0.302 * s, 0.0, cz + 0.245 * s), 0.026 * s, 0.002 * s, 0.110 * s,
                color=c_trim, n_sides=6, weights=ws, rot_euler=(0, sx * math.radians(-38), 0), smooth=False,
            )

        # Rerebrace & Vambrace
        mb_plate.add_loft([
            {"c": (sx * (g["sw"] + 0.024 * s),  0.012 * s, g["z_elb"] + 0.018 * s), "rx": 0.066 * s, "ry": 0.066 * s, "n": 10, "w": {ua: 0.5, fa: 0.5}},
            {"c": (sx * (g["sw"] + 0.012 * s),  0.006 * s, g["z_sh"] - 0.055 * s),  "rx": 0.076 * s, "ry": 0.076 * s, "n": 10, "w": {ua: 1.0}},
        ], color=c_plate, cap_bottom=True, cap_top=True, smooth=True)
        mb_plate.add_loft([
            {"c": (sx * (g["sw"] + 0.035 * s), -0.018 * s, g["z_wri"]),            "rx": 0.053 * s, "ry": 0.053 * s, "n": 10, "w": {fa: 0.72, ha: 0.28}},
            {"c": (sx * (g["sw"] + 0.028 * s),  0.010 * s, g["z_elb"] - 0.018 * s), "rx": 0.061 * s, "ry": 0.061 * s, "n": 10, "w": {fa: 1.0}},
        ], color=c_plate, cap_bottom=True, cap_top=True, smooth=True)
        # Elbow couter & wrist trim
        mb_trim.add_lobe((sx * (g["sw"] + 0.044 * s), 0.022 * s, g["z_elb"]), (0.030 * s, 0.032 * s, 0.036 * s), c_trim, {ua: 0.5, fa: 0.5}, subdiv=1, smooth=True)

        # Fluted Platelegs, Knee Poleyns & Sabatons (bottom at z=0.000!)
        lx = sx * g["hx"]
        mb_plate.add_loft([
            {"c": (lx,  0.008 * s, g["z_ankle"] + 0.04 * s),         "rx": 0.062 * s, "ry": 0.064 * s, "n": 10, "w": {sh: 1.0}},
            {"c": (lx, -0.010 * s, g["z_knee"]),                     "rx": 0.076 * s, "ry": 0.080 * s, "n": 10, "w": {th: 0.5, sh: 0.5}},
            {"c": (lx, -0.006 * s, (g["z_knee"] + g["z_hip"]) * 0.5), "rx": 0.090 * s, "ry": 0.093 * s, "n": 10, "w": {th: 1.0}},
            {"c": (lx,  0.000 * s, g["z_hip"]),                      "rx": 0.094 * s, "ry": 0.096 * s, "n": 10, "w": {"Pelvis": 0.4, th: 0.6}},
        ], color=c_plate, ring_colors=[c_plate_sh, c_plate, c_plate], cap_bottom=True, cap_top=True, smooth=True)
        mb_trim.add_lobe((lx, -0.085 * s, g["z_knee"]), (0.046 * s, 0.030 * s, 0.056 * s), c_trim, {th: 0.5, sh: 0.5}, subdiv=2, smooth=True)
        # Grounded plated sabatons (exact z=0.000 sole!)
        fw = {ft: 1.0}
        mb_plate.add_loft([
            ([(lx - 0.056 * s,  0.066 * s, 0.000), (lx + 0.056 * s,  0.066 * s, 0.000),
              (lx + 0.060 * s, -0.060 * s, 0.000), (lx + 0.040 * s, -0.178 * s, 0.004 * s),
              (lx - 0.040 * s, -0.178 * s, 0.004 * s), (lx - 0.060 * s, -0.060 * s, 0.000)], fw),
            ([(lx - 0.050 * s,  0.056 * s, 0.096 * s), (lx + 0.050 * s,  0.056 * s, 0.096 * s),
              (lx + 0.052 * s, -0.048 * s, 0.080 * s), (lx + 0.026 * s, -0.164 * s, 0.044 * s),
              (lx - 0.026 * s, -0.164 * s, 0.044 * s), (lx - 0.052 * s, -0.048 * s, 0.080 * s)], fw),
        ], color=c_plate, ring_colors=[c_plate_sh], cap_bottom=True, cap_top=True, smooth=False)


# ==============================================================================
# EXPRESSIVE CHARACTER-TAILORED SMOOTH BEZIER 4-CLIP ANIMATION ENGINE
# ==============================================================================
def author_character_4_clips(
    arm_obj,
    scale: float = 1.0,
    stance: str = "guard_ready",   # 'guard_ready' | 'duelist' | 'berserker' | 'regal' | 'stout' | 'jaunty'
    attack_style: str = "slash",   # 'slash' | 'crush' | 'magic' | 'thrust'
    heavy: bool = False,
):
    """
    Smooth BEZIER AUTO_CLAMPED 30 FPS idle, walk, attack & death animations with
    character-specific living posture and phase-delayed secondary cloth wave on
    Cape_Back -> Cape_Mid -> Cape_Hem (zero stiff mannequins!).
    """
    s = scale

    def _cape(b0, sw0, b1=None, sw1=None, b2=None, sw2=None):
        return {
            "Cape_Back": cape_rot(b0, sw0),
            "Cape_Mid":  cape_rot(b0 * 0.65 if b1 is None else b1, sw0 * 1.15 if sw1 is None else sw1),
            "Cape_Hem":  cape_rot(b0 * 0.45 if b2 is None else b2, sw0 * 1.35 if sw2 is None else sw2),
        }

    # Stance-specific natural idle keyframes (A -> B -> A loop with organic breathing, weapon display cant & head glance!)
    if stance == "guard_ready":
        idle_a = {
            "Pelvis": up_rot(1, -2, -5), "Spine": up_rot(2, 1, 3), "Chest": up_rot(2, 0, 2),
            "Head": up_rot(-1, 1, 8),
            "Shoulder_L": up_rot(0, 0, 0), "Shoulder_R": up_rot(0, 0, 0),
            "UpperArm_R": limb_R(14, 12, -10), "Forearm_R": limb_R(28, -4, -12), "Hand_R": limb_R(-6, -6, -16),
            "UpperArm_L": limb_L(22, 12, 0), "Forearm_L": limb_L(46, -18, 0),
            "Thigh_L": limb_L(6, 4, 0), "Shin_L": limb_L(-9, 0, 0),
            "Thigh_R": limb_R(2, 4, 0), "Shin_R": limb_R(-5, 0, 0),
            **_cape(3, -3, 4, -5, 3, -6),
        }
        idle_b = {
            **idle_a,
            "Pelvis": up_rot(-1, 2, 4), "Spine": up_rot(-4, -2, -3), "Chest": up_rot(-5, 0, -2),
            "Head": up_rot(-4, -2, -10),
            "Shoulder_L": up_rot(0, 4, 0), "Shoulder_R": up_rot(0, -4, 0),
            "UpperArm_R": limb_R(18, 14, -10), "Forearm_R": limb_R(34, -5, -12), "Hand_R": limb_R(-4, -6, -16),
            "UpperArm_L": limb_L(26, 14, 0), "Forearm_L": limb_L(50, -18, 0),
            **_cape(8, 4, 6, 5, 5, 7),
        }
    elif stance == "duelist":
        idle_a = {
            "Pelvis": up_rot(2, -3, -12), "Spine": up_rot(3, 2, 8), "Chest": up_rot(2, 0, 6),
            "Head": up_rot(-2, 2, 10),
            "Shoulder_L": up_rot(0, 0, 0), "Shoulder_R": up_rot(0, 0, 0),
            "UpperArm_R": limb_R(20, 14, -12), "Forearm_R": limb_R(34, -6, -14), "Hand_R": limb_R(-8, -8, -18),
            "UpperArm_L": limb_L(16, 14, 0), "Forearm_L": limb_L(32, -8, 0),
            "Thigh_L": limb_L(10, 5, 0), "Shin_L": limb_L(-14, 0, 0),
            "Thigh_R": limb_R(-2, 5, 0), "Shin_R": limb_R(-8, 0, 0),
            **_cape(4, -5, 6, -7, 4, -9),
        }
        idle_b = {
            **idle_a,
            "Pelvis": up_rot(0, 2, -4), "Spine": up_rot(-3, -2, 2), "Chest": up_rot(-4, 0, 2),
            "Head": up_rot(-5, -2, -8),
            "Shoulder_L": up_rot(0, 5, 0), "Shoulder_R": up_rot(0, -5, 0),
            "UpperArm_R": limb_R(26, 16, -12), "Forearm_R": limb_R(40, -8, -14), "Hand_R": limb_R(-6, -8, -18),
            "UpperArm_L": limb_L(20, 17, 0), "Forearm_L": limb_L(38, -8, 0),
            **_cape(10, 5, 8, 7, 7, 10),
        }
    elif stance == "berserker":
        idle_a = {
            "Pelvis": up_rot(4, -2, -8), "Spine": up_rot(6, 2, 5), "Chest": up_rot(4, 0, 4),
            "Head": up_rot(-6, 1, 7),
            "Shoulder_L": up_rot(0, 0, 0), "Shoulder_R": up_rot(0, 0, 0),
            "UpperArm_R": limb_R(18, 16, -12), "Forearm_R": limb_R(32, -6, -14), "Hand_R": limb_R(-6, -8, -18),
            "UpperArm_L": limb_L(20, 18, 0), "Forearm_L": limb_L(42, -16, 0),
            "Thigh_L": limb_L(12, 8, 0), "Shin_L": limb_L(-16, 0, 0),
            "Thigh_R": limb_R(6, 8, 0), "Shin_R": limb_R(-10, 0, 0),
            **_cape(5, -4, 6, -5, 5, -7),
        }
        idle_b = {
            **idle_a,
            "Pelvis": up_rot(1, 3, 6), "Spine": up_rot(-2, -2, -4), "Chest": up_rot(-4, 0, -4),
            "Head": up_rot(-10, -2, -10),
            "Shoulder_L": up_rot(0, 6, 0), "Shoulder_R": up_rot(0, -6, 0),
            "UpperArm_R": limb_R(24, 20, -12), "Forearm_R": limb_R(38, -8, -14), "Hand_R": limb_R(-4, -8, -18),
            "UpperArm_L": limb_L(24, 20, 0), "Forearm_L": limb_L(48, -16, 0),
            **_cape(10, 5, 9, 6, 8, 8),
        }
    elif stance == "regal":
        idle_a = {
            "Pelvis": up_rot(0, -1, -3), "Spine": up_rot(0, 1, 2), "Chest": up_rot(-1, 0, 2),
            "Head": up_rot(0, 1, 7),
            "Shoulder_L": up_rot(0, 0, 0), "Shoulder_R": up_rot(0, 0, 0),
            "UpperArm_R": limb_R(16, 8, 0), "Forearm_R": limb_R(36, -6, 0),
            "UpperArm_L": limb_L(6, 7, 0), "Forearm_L": limb_L(18, -6, 0),
            "Thigh_L": limb_L(3, 3, 0), "Shin_L": limb_L(-5, 0, 0),
            "Thigh_R": limb_R(1, 3, 0), "Shin_R": limb_R(-3, 0, 0),
            **_cape(3, -3, 4, -4, 3, -5),
        }
        idle_b = {
            **idle_a,
            "Pelvis": up_rot(-1, 1, 3), "Spine": up_rot(-3, -1, -2), "Chest": up_rot(-4, 0, -2),
            "Head": up_rot(-3, -1, -9),
            "Shoulder_L": up_rot(0, 3, 0), "Shoulder_R": up_rot(0, -3, 0),
            "UpperArm_R": limb_R(20, 10, 0), "Forearm_R": limb_R(42, -6, 0),
            "UpperArm_L": limb_L(10, 9, 0), "Forearm_L": limb_L(22, -6, 0),
            **_cape(7, 4, 6, 5, 5, 6),
        }
    elif stance == "jaunty":
        idle_a = {
            "Pelvis": up_rot(2, -5, -8), "Spine": up_rot(3, 4, 6), "Chest": up_rot(2, 2, 5),
            "Head": up_rot(-4, -5, 12),
            "Shoulder_L": up_rot(0, 4, 0), "Shoulder_R": up_rot(0, -2, 0),
            "UpperArm_R": limb_R(14, 16, 0), "Forearm_R": limb_R(36, -12, 0),
            "UpperArm_L": limb_L(10, 14, 0), "Forearm_L": limb_L(32, -10, 0),
            "Thigh_L": limb_L(8, 5, 0), "Shin_L": limb_L(-12, 0, 0),
            "Thigh_R": limb_R(2, 5, 0), "Shin_R": limb_R(-6, 0, 0),
            **_cape(4, -5, 5, -7, 4, -8),
        }
        idle_b = {
            **idle_a,
            "Pelvis": up_rot(-2, 5, 8), "Spine": up_rot(-4, -4, -6), "Chest": up_rot(-4, -2, -5),
            "Head": up_rot(-7, 5, -14),
            "Shoulder_L": up_rot(0, -2, 0), "Shoulder_R": up_rot(0, -5, 0),
            "UpperArm_R": limb_R(22, 20, 0), "Forearm_R": limb_R(46, -14, 0),
            "UpperArm_L": limb_L(18, 18, 0), "Forearm_L": limb_L(42, -12, 0),
            **_cape(8, 6, 7, 8, 6, 9),
        }
    else:  # stout (dwarf)
        idle_a = {
            "Pelvis": up_rot(2, -3, -5), "Spine": up_rot(3, 2, 4), "Chest": up_rot(2, 0, 3),
            "Head": up_rot(-3, 2, 8),
            "UpperArm_R": limb_R(14, 15, -12), "Forearm_R": limb_R(30, -6, -12), "Hand_R": limb_R(-6, -6, -16),
            "UpperArm_L": limb_L(10, 12, 0), "Forearm_L": limb_L(24, -6, 0),
            "Thigh_L": limb_L(6, 7, 0), "Shin_L": limb_L(-10, 0, 0),
            "Thigh_R": limb_R(4, 7, 0), "Shin_R": limb_R(-8, 0, 0),
            **_cape(3, -3),
        }
        idle_b = {
            **idle_a,
            "Pelvis": up_rot(-1, 3, 5), "Spine": up_rot(-3, -2, -4), "Chest": up_rot(-4, 0, -3),
            "Head": up_rot(-5, -2, -10),
            "UpperArm_R": limb_R(20, 17, -12), "Forearm_R": limb_R(36, -8, -12), "Hand_R": limb_R(-4, -6, -16),
            "UpperArm_L": limb_L(14, 15, 0), "Forearm_L": limb_L(30, -8, 0),
            **_cape(7, 4),
        }

    author_action(arm_obj, "idle", 72, [
        (0,  idle_a, {"Pelvis": (-0.010 * s, 0, -0.014 * s)}),
        (36, idle_b, {"Pelvis": ( 0.012 * s, 0,  0.022 * s)}),
        (72, idle_a, {"Pelvis": (-0.010 * s, 0, -0.014 * s)}),
    ])

    # Grounded natural Walk with phase-delayed flowing cape billow
    wf = 42 if heavy else (30 if stance == "jaunty" else 36)
    q1, q2, q3 = wf // 4, wf // 2, (3 * wf) // 4
    sw_l = 24 if heavy else (32 if stance == "jaunty" else 28)
    wL = {
        "Pelvis": up_rot(4, 4 if heavy else 2, 9),
        "Spine": up_rot(5, -2, -7), "Chest": up_rot(3, 0, -4),
        "Head": up_rot(-4, 0, 2),
        "Thigh_L": limb_L(sw_l, 3, 0), "Shin_L": limb_L(-10, 0, 0), "Foot_L": limb_L(12, 0, 0),
        "Thigh_R": limb_R(-sw_l * 0.85, 3, 0), "Shin_R": limb_R(-22, 0, 0), "Foot_R": limb_R(-16, 0, 0),
        "UpperArm_R": limb_R(28, 10, 0), "Forearm_R": limb_R(36, -6, 0),
        "UpperArm_L": limb_L(-16, 10, 0), "Forearm_L": limb_L(30, -10, 0),
        **_cape(12, -5, 10, -7, 9, -9),
    }
    wP1 = {
        "Pelvis": up_rot(3, 0, 0), "Spine": up_rot(4, 0, 0), "Chest": up_rot(2, 0, 0), "Head": up_rot(-3, 0, 0),
        "Thigh_L": limb_L(5, 3, 0), "Shin_L": limb_L(-6, 0, 0),
        "Thigh_R": limb_R(12, 3, 0), "Shin_R": limb_R(-46, 0, 0),
        "UpperArm_R": limb_R(10, 10, 0), "Forearm_R": limb_R(32, -6, 0),
        "UpperArm_L": limb_L(10, 10, 0), "Forearm_L": limb_L(34, -10, 0),
        **_cape(9, -1, 12, -4, 11, -5),
    }
    wR = {
        "Pelvis": up_rot(4, -4 if heavy else -2, -9),
        "Spine": up_rot(5, 2, 7), "Chest": up_rot(3, 0, 4),
        "Head": up_rot(-4, 0, -2),
        "Thigh_R": limb_R(sw_l, 3, 0), "Shin_R": limb_R(-10, 0, 0), "Foot_R": limb_R(12, 0, 0),
        "Thigh_L": limb_L(-sw_l * 0.85, 3, 0), "Shin_L": limb_L(-22, 0, 0), "Foot_L": limb_L(-16, 0, 0),
        "UpperArm_L": limb_L(28, 10, 0), "Forearm_L": limb_L(38, -10, 0),
        "UpperArm_R": limb_R(-16, 10, 0), "Forearm_R": limb_R(28, -6, 0),
        **_cape(12, 5, 10, 7, 9, 9),
    }
    wP2 = {
        "Pelvis": up_rot(3, 0, 0), "Spine": up_rot(4, 0, 0), "Chest": up_rot(2, 0, 0), "Head": up_rot(-3, 0, 0),
        "Thigh_R": limb_R(5, 3, 0), "Shin_R": limb_R(-6, 0, 0),
        "Thigh_L": limb_L(12, 3, 0), "Shin_L": limb_L(-46, 0, 0),
        "UpperArm_R": limb_R(10, 10, 0), "Forearm_R": limb_R(32, -6, 0),
        "UpperArm_L": limb_L(10, 10, 0), "Forearm_L": limb_L(34, -10, 0),
        **_cape(9, 1, 12, 4, 11, 5),
    }
    author_action(arm_obj, "walk", wf, [
        (0,  wL,  {"Pelvis": ( 0.015 * s, 0, -0.024 * s)}),
        (q1, wP1, {"Pelvis": ( 0.000,     0,  0.026 * s)}),
        (q2, wR,  {"Pelvis": (-0.015 * s, 0, -0.024 * s)}),
        (q3, wP2, {"Pelvis": ( 0.000,     0,  0.026 * s)}),
        (wf, wL,  {"Pelvis": ( 0.015 * s, 0, -0.024 * s)}),
    ])

    # Expressive Attack Clip
    if attack_style == "crush":
        a_up = {
            "Spine": up_rot(-14, 0, -14), "Chest": up_rot(-8, 0, -8), "Head": up_rot(-8, 0, 12),
            "UpperArm_R": limb_R(154, 24, 0), "Forearm_R": limb_R(30, -10, 0),
            "UpperArm_L": limb_L(68, 22, 0), "Forearm_L": limb_L(64, -22, 0),
            "Thigh_L": limb_L(14, 8, 0), "Shin_L": limb_L(-18, 0, 0),
            **_cape(14, 6, 10, 4, 8, 3),
        }
        a_hit = {
            "Pelvis": up_rot(14, 0, 12), "Spine": up_rot(30, 0, 16), "Chest": up_rot(10, 0, 8), "Head": up_rot(-16, 0, -14),
            "UpperArm_R": limb_R(22, -6, 0), "Forearm_R": limb_R(14, 0, 0), "Hand_R": limb_R(-30, 0, 0),
            "UpperArm_L": limb_L(-12, 26, 0), "Forearm_L": limb_L(46, -12, 0),
            "Thigh_L": limb_L(32, 10, 0), "Shin_L": limb_L(-40, 0, 0),
            "Thigh_R": limb_R(18, 10, 0), "Shin_R": limb_R(-30, 0, 0),
            **_cape(11, -5, 10, -7, 8, -8),
        }
        author_action(arm_obj, "attack", 30, [
            (0,  idle_a, {"Pelvis": (0, 0, 0)}),
            (10, a_up,   {"Pelvis": (0, 0.06 * s, 0.04 * s)}),
            (16, a_hit,  {"Pelvis": (0, -0.14 * s, -0.10 * s)}),
            (21, a_hit,  {"Pelvis": (0, -0.10 * s, -0.08 * s)}),
            (30, idle_a, {"Pelvis": (0, 0, 0)}),
        ])
    elif attack_style == "magic":
        a_charge = {
            "Spine": up_rot(-10, 0, -14), "Chest": up_rot(-6, 0, -6), "Head": up_rot(-6, 0, 10),
            "UpperArm_R": limb_R(118, 22, 0), "Forearm_R": limb_R(30, -8, 0),
            "UpperArm_L": limb_L(84, 26, 0), "Forearm_L": limb_L(42, -12, 0),
            **_cape(8, 4, 7, 5, 6, 5),
        }
        a_cast = {
            "Spine": up_rot(14, 0, 18), "Chest": up_rot(6, 0, 8), "Head": up_rot(-4, 0, -12),
            "UpperArm_R": limb_R(90, 6, 0), "Forearm_R": limb_R(12, -4, 0),
            "UpperArm_L": limb_L(74, 8, 0), "Forearm_L": limb_L(16, -6, 0),
            "Thigh_L": limb_L(18, 6, 0), "Shin_L": limb_L(-20, 0, 0),
            **_cape(11, -5, 10, -7, 8, -8),
        }
        author_action(arm_obj, "attack", 30, [
            (0,  idle_a,   {"Pelvis": (0, 0, 0)}),
            (10, a_charge, {"Pelvis": (0, 0.04 * s, 0.03 * s)}),
            (17, a_cast,   {"Pelvis": (0, -0.10 * s, -0.04 * s)}),
            (22, a_cast,   {"Pelvis": (0, -0.07 * s, -0.03 * s)}),
            (30, idle_a,   {"Pelvis": (0, 0, 0)}),
        ])
    elif attack_style == "thrust":
        a_w = {
            "Spine": up_rot(-6, -4, -30), "Chest": up_rot(-4, 0, -12), "Head": up_rot(4, 0, 28),
            "UpperArm_R": limb_R(56, 36, 0), "Forearm_R": limb_R(82, -14, 0),
            "UpperArm_L": limb_L(44, 18, 0), "Forearm_L": limb_L(68, -24, 0),
            **_cape(7, 5, 6, 4, 5, 3),
        }
        a_h = {
            "Spine": up_rot(18, 4, 28), "Chest": up_rot(6, 0, 10), "Head": up_rot(-8, 0, -24),
            "UpperArm_R": limb_R(92, -8, 0), "Forearm_R": limb_R(10, -4, 0), "Hand_R": limb_R(-18, 0, 0),
            "UpperArm_L": limb_L(-10, 26, 0), "Forearm_L": limb_L(52, -12, 0),
            "Thigh_L": limb_L(28, 6, 0), "Shin_L": limb_L(-30, 0, 0),
            **_cape(11, -6, 10, -8, 8, -9),
        }
        author_action(arm_obj, "attack", 27, [
            (0,  idle_a, {"Pelvis": (0, 0, 0)}),
            (8,  a_w,    {"Pelvis": (0, 0.06 * s, -0.02 * s)}),
            (14, a_h,    {"Pelvis": (0, -0.18 * s, -0.06 * s)}),
            (19, a_h,    {"Pelvis": (0, -0.12 * s, -0.04 * s)}),
            (27, idle_a, {"Pelvis": (0, 0, 0)}),
        ])
    else:  # slash
        a_w = {
            "Spine": up_rot(-6, -4, -28), "Chest": up_rot(-4, 0, -10), "Head": up_rot(4, 0, 26),
            "UpperArm_R": limb_R(126, 44, 0), "Forearm_R": limb_R(32, -10, 0),
            "UpperArm_L": limb_L(42, 16, 0), "Forearm_L": limb_L(66, -24, 0),
            **_cape(7, 5, 6, 6, 5, 6),
        }
        a_h = {
            "Spine": up_rot(18, 6, 34), "Chest": up_rot(8, 0, 12), "Head": up_rot(-8, 0, -28),
            "UpperArm_R": limb_R(34, -34, 0), "Forearm_R": limb_R(18, -20, 0), "Hand_R": limb_R(-26, 0, 0),
            "UpperArm_L": limb_L(-14, 26, 0), "Forearm_L": limb_L(48, -10, 0),
            "Thigh_L": limb_L(26, 6, 0), "Shin_L": limb_L(-26, 0, 0),
            **_cape(11, -6, 10, -8, 8, -9),
        }
        author_action(arm_obj, "attack", 27, [
            (0,  idle_a, {"Pelvis": (0, 0, 0)}),
            (8,  a_w,    {"Pelvis": (0, 0.05 * s, -0.02 * s)}),
            (13, a_h,    {"Pelvis": (0, -0.14 * s, -0.06 * s)}),
            (18, a_h,    {"Pelvis": (0, -0.10 * s, -0.04 * s)}),
            (27, idle_a, {"Pelvis": (0, 0, 0)}),
        ])

    # Dramatic Stagger & Collapse Death Clip
    d_stagger = {
        "Pelvis": up_rot(-12, 6, -8), "Spine": up_rot(-22, 10, -10), "Head": up_rot(-26, 0, 0),
        "UpperArm_R": limb_R(46, 38, 0), "Forearm_R": limb_R(56, 0, 0),
        "UpperArm_L": limb_L(42, 34, 0), "Forearm_L": limb_L(60, 0, 0),
        "Thigh_L": limb_L(28, 8, 0), "Shin_L": limb_L(-42, 0, 0),
        "Thigh_R": limb_R(16, 8, 0), "Shin_R": limb_R(-30, 0, 0),
        **_cape(12, 8, 14, 10, 12, 12),
    }
    d_flat = {
        "Root": up_rot(-88, 0, 8),
        "Spine": up_rot(-6, 4, 0), "Head": up_rot(12, 8, 12),
        "UpperArm_R": limb_R(16, 66, 0), "Forearm_R": limb_R(18, 0, 0),
        "UpperArm_L": limb_L(12, 58, 0), "Forearm_L": limb_L(22, 0, 0),
        "Thigh_L": limb_L(8, 14, 0), "Shin_L": limb_L(-14, 0, 0),
        "Thigh_R": limb_R(4, 10, 0), "Shin_R": limb_R(-10, 0, 0),
        **_cape(4, 0, 2, 0, 0, 0),
    }
    author_action(arm_obj, "death", 48, [
        (0,  idle_a,    {"Root": (0, 0, 0), "Pelvis": (0, 0, 0)}),
        (12, d_stagger, {"Root": (0, 0.08 * s, 0), "Pelvis": (0, 0, -0.14 * s)}),
        (30, d_flat,    {"Root": (0, 0.45 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
        (48, d_flat,    {"Root": (0, 0.45 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
    ])


# ==============================================================================
# 1. GUARD (Varrock / Falador Guard: steel med-helm w/ nose-guard, chainmail
#    hauberk, tabard, brass-buckled leather belt, wooden round shield & halberd)
# ==============================================================================
def build_guard_glb():
    clear_scene()
    s = 1.015
    arm_obj = create_armature("GuardRig", make_human_bone_defs(scale=s, shoulder_w=0.22, cape_chain=True))
    mb_matte = HdosMeshBuilder("Guard_Cloth")
    mb_steel = HdosMeshBuilder("Guard_Steel")
    mb_gold = HdosMeshBuilder("Guard_Brass")

    c_skin = "#DBA47E"
    c_mail = "#8A94A2"
    c_mail_d = "#5C6572"
    c_steel = "#B4C0CE"
    c_steel_d = "#74808E"
    c_tabard = "#9E222A"
    c_tabard_d = "#6E141A"
    c_gold = "#E2B234"
    c_leather = "#4B301A"
    c_wood = "#7C5228"
    c_wood_d = "#5A3818"

    g = build_hdos_humanoid_body(
        mb_matte, s=s, skin=c_skin, torso=c_tabard, sleeves=c_mail_d, legs="#4C443C",
        boots="#3A2616", hands="#564030", shoulder_w=0.22, chest_w=0.242, arm_r=1.06,
        belt_color=c_leather, brow_color="#38281C", brow_tilt_deg=11.0,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz, cz = g["z_head0"], g["z_chest"]

    # Stern guard hair peeking under helm rim + short chin stubble
    add_hair_short(mb_matte, g, "#3B2818")

    # Iconic Steel Med-Helm w/ fluted dome, riveted brow rim, cheek-guards & central nose-guard!
    mb_steel.add_loft([
        {"c": (0, 0.002 * s, hz + 0.128 * s), "rx": 0.106 * s, "ry": 0.116 * s, "n": 14, "rot": math.pi / 14, "w": hw},
        {"c": (0, 0.002 * s, hz + 0.160 * s), "rx": 0.114 * s, "ry": 0.124 * s, "n": 14, "rot": math.pi / 14, "w": hw},
        {"c": (0, 0.004 * s, hz + 0.222 * s), "rx": 0.098 * s, "ry": 0.110 * s, "n": 14, "rot": math.pi / 14, "w": hw, "flute_amp": 0.025, "flute_freq": 7},
        {"c": (0, 0.006 * s, hz + 0.272 * s), "rx": 0.044 * s, "ry": 0.056 * s, "n": 14, "rot": math.pi / 14, "w": hw},
    ], color=c_steel, ring_colors=[c_steel_d, c_steel, c_steel], cap_bottom=True, cap_top=True, smooth=True)
    # Brass brow trim + riveted crest ridge + iconic steel nose-guard + cheek plates!
    mb_gold.add_ring((0, 0.002 * s, hz + 0.146 * s), 0.113 * s, 0.011 * s, color=c_gold, major_seg=14, minor_seg=6, weights=hw, smooth=True)
    mb_steel.add_wedge((0.0, 0.004 * s, hz + 0.274 * s), (0.024 * s, 0.19 * s, 0.036 * s), taper_top=(0.55, 0.78), color=c_steel_d, weights=hw, smooth=False)
    mb_steel.add_box((0.0, -0.124 * s, hz + 0.104 * s), (0.022 * s, 0.020 * s, 0.098 * s), color=c_steel, bevel=0.004 * s, weights=hw)
    for sx in (-1.0, 1.0):
        mb_steel.add_wedge(
            (sx * 0.102 * s, -0.006 * s, hz + 0.088 * s), (0.022 * s, 0.076 * s, 0.112 * s),
            taper_top=(0.82, 0.90), color=c_steel, weights=hw,
            rot_euler=(0, sx * math.radians(-10), 0), smooth=True,
        )

    # Chainmail Hauberk (metallic checkered ring texture!) over shoulders, sleeves & lower mail skirt
    mb_steel.add_loft([
        {"c": (0, 0.0, g["z_hip"] - 0.12 * s), "rx": 0.194 * s, "ry": 0.130 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 0.75, "Thigh_L": 0.125, "Thigh_R": 0.125}},
        {"c": (0, 0.0, g["z_hip"] + 0.06 * s), "rx": 0.180 * s, "ry": 0.120 * s, "n": 14, "rot": math.pi / 14, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, g["z_spine"] + 0.02 * s), "rx": 0.166 * s, "ry": 0.112 * s, "n": 14, "rot": math.pi / 14, "w": {"Spine": 1.0}},
        {"c": (0, -0.004 * s, cz + 0.06 * s), "rx": 0.244 * s, "ry": 0.136 * s, "n": 14, "rot": math.pi / 14, "w": cw},
        {"c": (0,  0.002 * s, g["z_neck"] - 0.004 * s), "rx": 0.172 * s, "ry": 0.104 * s, "n": 14, "rot": math.pi / 14, "w": {"Chest": 0.85, "Neck": 0.15}},
    ], color=c_mail, checkered_color=c_mail_d, cap_bottom=True, cap_top=True, smooth=True)

    # Iconic Varrock/Falador Guard Tabard (front & back crimson-and-gold cloth surcoat!)
    for sy_dir, back_flag in ((-1.0, False), (1.0, True)):
        y0 = sy_dir * 0.144 * s
        y1 = sy_dir * 0.134 * s
        pts = [
            ((-0.125 * s, y0, g["z_hip"] - 0.24 * s), {"Pelvis": 0.65, "Thigh_R": 0.35}),
            (( 0.125 * s, y0, g["z_hip"] - 0.24 * s), {"Pelvis": 0.65, "Thigh_L": 0.35}),
            (( 0.145 * s, y1, g["z_spine"] + 0.04 * s), {"Spine": 0.85, "Chest": 0.15}),
            (( 0.155 * s, y0, cz + 0.20 * s), cw),
            ((-0.155 * s, y0, cz + 0.20 * s), cw),
            ((-0.145 * s, y1, g["z_spine"] + 0.04 * s), {"Spine": 0.85, "Chest": 0.15}),
        ]
        mb_matte.add_thick_sheet(pts, 0.020 * s, (0, sy_dir, 0), c_tabard, c_tabard_d, smooth=True)
    # Golden crest emblem on chest tabard
    mb_gold.add_box((0.0, -0.158 * s, cz + 0.09 * s), (0.036 * s, 0.016 * s, 0.16 * s), color=c_gold, bevel=0.004 * s, weights=cw)
    mb_gold.add_box((0.0, -0.158 * s, cz + 0.11 * s), (0.124 * s, 0.016 * s, 0.032 * s), color=c_gold, bevel=0.004 * s, weights=cw)

    # Leather belt cinching OUTSIDE tabard + gleaming brass buckle + side pouch + steel pauldrons & bracers!
    mb_matte.add_loft([
        {"c": (0, 0.0, g["z_spine"] - 0.04 * s), "rx": 0.190 * s, "ry": 0.158 * s, "n": 14, "w": {"Pelvis": 0.4, "Spine": 0.6}},
        {"c": (0, 0.0, g["z_spine"] + 0.028 * s), "rx": 0.190 * s, "ry": 0.158 * s, "n": 14, "w": {"Pelvis": 0.2, "Spine": 0.8}},
    ], color=c_leather, cap_bottom=True, cap_top=True, smooth=False)
    mb_gold.add_box((0.0, -0.168 * s, g["z_spine"] - 0.006 * s), (0.078 * s, 0.028 * s, 0.068 * s), color=c_gold, bevel=0.006 * s, weights={"Spine": 1.0})
    mb_matte.add_box((0.192 * s, -0.02 * s, g["z_hip"] + 0.04 * s), (0.055 * s, 0.078 * s, 0.095 * s), color=c_leather, bevel=0.010 * s, weights={"Pelvis": 1.0})
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa = f"UpperArm_{side}", f"Forearm_{side}"
        mb_steel.add_loft([
            {"c": (sx * (g["sw"] + 0.016 * s), 0.006 * s, g["z_elb"] + 0.06 * s), "rx": 0.064 * s, "ry": 0.064 * s, "n": 10, "w": {ua: 1.0}},
            {"c": (sx * (g["sw"] - 0.004 * s), 0.002 * s, g["z_sh"] - 0.01 * s),  "rx": 0.074 * s, "ry": 0.074 * s, "n": 10, "w": {"Chest": 0.35, ua: 0.65}},
        ], color=c_mail, checkered_color=c_mail_d, cap_bottom=True, cap_top=True, smooth=True)
        # Beveled steel shoulder caps & steel vambrace bracers
        mb_steel.add_wedge(
            (sx * 0.254 * s, 0.0, cz + 0.185 * s), (0.125 * s, 0.145 * s, 0.088 * s),
            taper_top=(0.72, 0.75), color=c_steel, weights={"Chest": 0.4, ua: 0.6},
            rot_euler=(0, sx * math.radians(22), 0), smooth=False,
        )
        mb_steel.add_loft([
            {"c": (sx * (g["sw"] + 0.035 * s), -0.018 * s, g["z_wri"] + 0.01 * s), "rx": 0.052 * s, "ry": 0.052 * s, "n": 10, "w": {fa: 1.0}},
            {"c": (sx * (g["sw"] + 0.030 * s),  0.004 * s, g["z_wri"] + 0.14 * s), "rx": 0.058 * s, "ry": 0.058 * s, "n": 10, "w": {fa: 1.0}},
        ], color=c_steel, ring_colors=[c_steel_d], cap_bottom=True, cap_top=True, smooth=True)

    # Short Guard Shoulder Cape (skinned to Cape_Back -> Cape_Mid -> Cape_Hem!)
    add_flowing_cape(mb_matte, g, color=c_tabard, inner_color=c_tabard_d, trim_color=c_gold, length_ratio=0.72, width_top=0.19, width_bot=0.28)

    # Wooden Round Shield w/ steel rim & central boss in Shield_L
    add_angled_shield_geometry(
        mb_matte, mb_steel, arm_obj, s, style="round", width=0.52, height=0.52,
        color_face=c_wood, color_rim=c_steel, emblem_style="boss", yaw_deg=-24.0,
    )

    # Gleaming Steel Guard Halberd in Weapon_R!
    def build_halberd_haft(m):
        m.add_loft([
            {"c": (0, 0, -0.24 * s), "rx": 0.020 * s, "ry": 0.022 * s, "n": 10},
            {"c": (0, 0,  1.06 * s), "rx": 0.022 * s, "ry": 0.024 * s, "n": 10},
        ], color=c_wood_d, cap_bottom=True, cap_top=True, smooth=True)

    def build_halberd_blade(m):
        # Crescent beveled halberd axe-head facing forward (-Y)
        m.add_loft([
            ([(-0.022 * s, -0.020 * s, 0.72 * s), (0.022 * s, -0.020 * s, 0.72 * s),
              ( 0.022 * s, -0.020 * s, 0.96 * s), (-0.022 * s, -0.020 * s, 0.96 * s)], None),
            ([(-0.015 * s, -0.145 * s, 0.65 * s), (0.015 * s, -0.145 * s, 0.65 * s),
              ( 0.015 * s, -0.145 * s, 1.02 * s), (-0.015 * s, -0.145 * s, 1.02 * s)], None),
            ([(-0.004 * s, -0.225 * s, 0.59 * s), (0.004 * s, -0.225 * s, 0.59 * s),
              ( 0.004 * s, -0.225 * s, 1.07 * s), (-0.004 * s, -0.225 * s, 1.07 * s)], None),
        ], color=c_steel, ring_colors=[c_steel_d, "#DCE4EE"], cap_bottom=True, cap_top=True, smooth=False)
        # Rear piercing fluke (+Y)
        m.add_wedge((0, 0.095 * s, 0.85 * s), (0.022 * s, 0.16 * s, 0.056 * s), taper_top=(0.25, 0.25), color=c_steel_d, rot_euler=(math.radians(90), 0, 0), smooth=False)
        # Tall gleaming top spear-spike (+Z)
        m.add_blade([
            (0, 0, 1.02 * s, 0.052 * s, 0.024 * s),
            (0, 0, 1.24 * s, 0.036 * s, 0.018 * s),
            (0, 0, 1.40 * s, 0.010 * s, 0.008 * s),
        ], "#DCE4EE", c_steel_d)

    def build_halberd_collar(m):
        m.add_loft([
            {"c": (0, 0, 0.68 * s), "rx": 0.029 * s, "ry": 0.031 * s, "n": 10},
            {"c": (0, 0, 0.74 * s), "rx": 0.029 * s, "ry": 0.031 * s, "n": 10},
        ], color=c_gold, cap_bottom=True, cap_top=True, smooth=True)
        m.add_lobe((0, 0, -0.25 * s), (0.026 * s, 0.026 * s, 0.032 * s), c_gold, subdiv=1, smooth=True)

    add_socket_attachment_to_mb(mb_matte, arm_obj, "Weapon_R", build_halberd_haft)
    add_socket_attachment_to_mb(mb_steel, arm_obj, "Weapon_R", build_halberd_blade)
    add_socket_attachment_to_mb(mb_gold, arm_obj, "Weapon_R", build_halberd_collar)

    mb_matte.finalize(make_hdos_material("HDOS_Guard_Cloth", pbr="matte"), arm_obj)
    mb_steel.finalize(make_hdos_material("HDOS_Guard_Steel", pbr="metal"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_Guard_Brass", pbr="gold"), arm_obj)

    author_character_4_clips(arm_obj, scale=s, stance="guard_ready", attack_style="thrust")
    out = NPC_OUT_DIR / "guard.glb"
    export_glb(out)
    return out


# ==============================================================================
# 2. WHITE KNIGHT (Falador White Knight: fluted white full plate w/ gold trim,
#    crested plumed visor helm, flowing sapphire-blue cape, Saradomin kite & sword)
# ==============================================================================
def build_white_knight_glb():
    clear_scene()
    s = 1.035
    arm_obj = create_armature("WhiteKnightRig", make_human_bone_defs(scale=s, shoulder_w=0.225, cape_chain=True))
    mb_cloth = HdosMeshBuilder("WhiteKnight_Cloth")
    mb_plate = HdosMeshBuilder("WhiteKnight_Plate")
    mb_gold = HdosMeshBuilder("WhiteKnight_Gold")

    c_white = "#F0F4FA"
    c_white_sh = "#C8D2E2"
    c_gold = "#F2C034"
    c_sapphire = "#1E4EB0"
    c_sapphire_d = "#14347A"
    c_chain = "#B2BCCB"

    g = build_hdos_humanoid_body(
        mb_cloth, s=s, skin="#DBA886", torso=c_chain, sleeves=c_chain, legs=c_chain,
        boots=c_white_sh, hands=c_white, shoulder_w=0.225, chest_w=0.242, arm_r=1.06,
        include_face=True, include_ears=False, include_boots=False, brow_tilt_deg=10.0,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]

    # Gleaming Fluted White Full Plate Armor w/ Gold Trim & Falador/Saradomin Cross
    add_full_plate_armor_overlay(
        mb_plate, mb_gold, g, c_plate=c_white, c_plate_sh=c_white_sh, c_trim=c_gold,
        flute_amp=0.042, spiked_pauldrons=False, chest_cross=True,
        chest_gem_color=c_sapphire, mb_gem=mb_cloth,
    )

    # Crested Plumed White Visor Full Helm (sculpted face visible inside recessed visor shadow!)
    mb_plate.add_loft([
        {"c": (0, -0.008 * s, hz - 0.015 * s), "rx": 0.104 * s, "ry": 0.118 * s, "n": 14, "rot": math.pi / 14, "w": hw, "keel_front": 0.022 * s},
        {"c": (0, -0.008 * s, hz + 0.068 * s), "rx": 0.112 * s, "ry": 0.126 * s, "n": 14, "rot": math.pi / 14, "w": hw, "keel_front": 0.026 * s},
        {"c": (0, -0.004 * s, hz + 0.158 * s), "rx": 0.115 * s, "ry": 0.130 * s, "n": 14, "rot": math.pi / 14, "w": hw, "keel_front": 0.024 * s, "flute_amp": 0.022, "flute_freq": 7},
        {"c": (0,  0.002 * s, hz + 0.236 * s), "rx": 0.102 * s, "ry": 0.118 * s, "n": 14, "rot": math.pi / 14, "w": hw, "keel_front": 0.014 * s},
        {"c": (0,  0.008 * s, hz + 0.284 * s), "rx": 0.048 * s, "ry": 0.068 * s, "n": 14, "rot": math.pi / 14, "w": hw},
    ], color=c_white, ring_colors=[c_white_sh, c_white, c_white, c_white], cap_bottom=True, cap_top=True, smooth=True)
    # Gold brow crown, crest ridge & dark T-visor
    mb_gold.add_ring((0, -0.004 * s, hz + 0.162 * s), 0.116 * s, 0.011 * s, color=c_gold, major_seg=14, minor_seg=6, weights=hw)
    mb_gold.add_wedge((0.0, 0.006 * s, hz + 0.288 * s), (0.028 * s, 0.205 * s, 0.042 * s), taper_top=(0.52, 0.78), color=c_gold, weights=hw, smooth=False)
    vy = -0.154 * s
    mb_cloth.add_quad_patch((-0.074 * s, vy, hz + 0.114 * s), (0.074 * s, vy, hz + 0.114 * s), (0.076 * s, vy, hz + 0.144 * s), (-0.076 * s, vy, hz + 0.144 * s), "#14161E", hw, 0.05)
    mb_cloth.add_quad_patch((-0.016 * s, vy - 0.002 * s, hz + 0.026 * s), (0.016 * s, vy - 0.002 * s, hz + 0.026 * s), (0.017 * s, vy - 0.002 * s, hz + 0.132 * s), (-0.017 * s, vy - 0.002 * s, hz + 0.132 * s), "#14161E", hw, 0.05)

    # Sweeping Plume (sapphire & royal white)
    mb_cloth.add_limb([
        ((0.0,  0.00 * s, hz + 0.298 * s), 0.026 * s, 0.032 * s, hw),
        ((0.0,  0.06 * s, hz + 0.382 * s), 0.044 * s, 0.056 * s, hw),
        ((0.0,  0.15 * s, hz + 0.372 * s), 0.046 * s, 0.056 * s, hw),
        ((0.0,  0.23 * s, hz + 0.298 * s), 0.034 * s, 0.040 * s, hw),
        ((0.0,  0.26 * s, hz + 0.202 * s), 0.014 * s, 0.018 * s, hw),
    ], color=c_sapphire, ring_colors=["#F6F8FC", c_sapphire, "#F6F8FC", c_sapphire], n_sides=10, smooth=True)

    # Flowing Sapphire-Blue Cape w/ Gold Trim (Cape_Back -> Cape_Mid -> Cape_Hem!)
    add_flowing_cape(mb_cloth, g, color=c_sapphire, inner_color=c_sapphire_d, trim_color=c_gold, length_ratio=0.98, width_top=0.22, width_bot=0.34)
    for sx in (-1.0, 1.0):
        mb_gold.add_lobe((sx * 0.15 * s, -0.05 * s, g["z_sh"] + 0.04 * s), (0.028 * s, 0.022 * s, 0.028 * s), c_gold, cw, subdiv=1, smooth=True)

    # Saradomin-Emblem Kiteshield & Gleaming White Knight Longsword
    add_angled_shield_geometry(
        mb_plate, mb_gold, arm_obj, s, style="kite", width=0.48, height=0.68,
        color_face=c_white, color_rim=c_gold, color_emblem=c_sapphire, emblem_style="saradomin", yaw_deg=-24.0,
    )
    add_sword_weapon(
        mb_plate, mb_gold, mb_cloth, arm_obj, s, blade_len=0.84, blade_w=0.072,
        c_edge="#F4F8FF", c_spine=c_white_sh, c_hilt=c_gold, c_grip=c_sapphire,
    )

    mb_cloth.finalize(make_hdos_material("HDOS_WhiteKnight_Cloth", pbr="matte"), arm_obj)
    mb_plate.finalize(make_hdos_material("HDOS_WhiteKnight_Plate", pbr="metal"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_WhiteKnight_Gold", pbr="gold"), arm_obj)

    author_character_4_clips(arm_obj, scale=s, stance="guard_ready", attack_style="slash")
    out = NPC_OUT_DIR / "white_knight.glb"
    export_glb(out)
    return out


# ==============================================================================
# 3. BLACK KNIGHT (Dark obsidian-steel fluted full plate w/ crimson trim,
#    menacing visor full helm, dark crimson-lined cape, black kiteshield & sword)
# ==============================================================================
def build_black_knight_glb():
    clear_scene()
    s = 1.04
    arm_obj = create_armature("BlackKnightRig", make_human_bone_defs(scale=s, shoulder_w=0.23, cape_chain=True))
    mb_cloth = HdosMeshBuilder("BlackKnight_Cloth")
    mb_plate = HdosMeshBuilder("BlackKnight_Obsidian")
    mb_glow = HdosMeshBuilder("BlackKnight_VisorGlint")

    c_obs = "#313746"
    c_obs_hi = "#525C72"
    c_obs_d = "#1B1E28"
    c_crimson = "#C41E2A"
    c_crimson_d = "#741018"
    c_silver = "#B6C0D0"

    g = build_hdos_humanoid_body(
        mb_cloth, s=s, skin="#C49A82", torso=c_obs_d, sleeves=c_obs_d, legs=c_obs_d,
        boots=c_obs_d, hands=c_obs, shoulder_w=0.23, chest_w=0.246, arm_r=1.08, leg_r=1.06,
        include_face=True, include_ears=False, include_boots=False, brow_tilt_deg=16.0,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]

    # Dark Obsidian-Steel Fluted Full Plate w/ Crimson Trim & Spiked Pauldrons
    add_full_plate_armor_overlay(
        mb_plate, mb_plate, g, c_plate=c_obs, c_plate_sh=c_obs_d, c_trim=c_crimson,
        flute_amp=0.044, spiked_pauldrons=True, chest_cross=False,
        chest_gem_color="#E6222E", mb_gem=mb_glow,
    )

    # Menacing Obsidian Visor Full Helm w/ angular crest, crimson plume & glowing red eyes behind visor!
    mb_plate.add_loft([
        {"c": (0, -0.008 * s, hz - 0.018 * s), "rx": 0.105 * s, "ry": 0.120 * s, "n": 14, "rot": math.pi / 14, "w": hw, "keel_front": 0.028 * s},
        {"c": (0, -0.008 * s, hz + 0.068 * s), "rx": 0.113 * s, "ry": 0.128 * s, "n": 14, "rot": math.pi / 14, "w": hw, "keel_front": 0.032 * s},
        {"c": (0, -0.004 * s, hz + 0.160 * s), "rx": 0.116 * s, "ry": 0.132 * s, "n": 14, "rot": math.pi / 14, "w": hw, "keel_front": 0.028 * s, "flute_amp": 0.025, "flute_freq": 7},
        {"c": (0,  0.004 * s, hz + 0.242 * s), "rx": 0.098 * s, "ry": 0.114 * s, "n": 14, "rot": math.pi / 14, "w": hw},
        {"c": (0,  0.008 * s, hz + 0.292 * s), "rx": 0.046 * s, "ry": 0.064 * s, "n": 14, "rot": math.pi / 14, "w": hw},
    ], color=c_obs, ring_colors=[c_obs_d, c_obs, c_obs_hi, c_obs], cap_bottom=True, cap_top=True, smooth=True)
    # Crimson brow fin & winged side crests
    mb_plate.add_wedge((0.0, 0.006 * s, hz + 0.296 * s), (0.028 * s, 0.21 * s, 0.046 * s), taper_top=(0.45, 0.78), color=c_crimson, weights=hw, smooth=False)
    for sx in (-1.0, 1.0):
        mb_plate.add_horn([
            ((sx * 0.106 * s, -0.010 * s, hz + 0.185 * s), 0.020 * s, 0.024 * s, hw),
            ((sx * 0.168 * s,  0.035 * s, hz + 0.248 * s), 0.014 * s, 0.018 * s, hw),
            ((sx * 0.185 * s,  0.088 * s, hz + 0.305 * s), 0.003 * s, 0.003 * s, hw),
        ], color=c_obs_hi, tip_color=c_crimson, n_sides=6, weights=hw, smooth=False)
        # Subtle menacing crimson eye embers inside dark visor slit
        mb_glow.add_lobe((sx * 0.034 * s, -0.156 * s, hz + 0.128 * s), (0.013 * s, 0.008 * s, 0.007 * s), "#FF2630", hw, subdiv=1, smooth=True, ao_strength=0.02)

    vy = -0.158 * s
    mb_cloth.add_quad_patch((-0.076 * s, vy, hz + 0.114 * s), (0.076 * s, vy, hz + 0.114 * s), (0.078 * s, vy, hz + 0.144 * s), (-0.078 * s, vy, hz + 0.144 * s), "#0A0A0E", hw, 0.05)
    # Sweeping Blood-Crimson Horsehair Plume
    mb_cloth.add_limb([
        ((0.0, 0.00 * s, hz + 0.305 * s), 0.028 * s, 0.036 * s, hw),
        ((0.0, 0.08 * s, hz + 0.365 * s), 0.044 * s, 0.050 * s, hw),
        ((0.0, 0.19 * s, hz + 0.295 * s), 0.034 * s, 0.038 * s, hw),
        ((0.0, 0.24 * s, hz + 0.195 * s), 0.014 * s, 0.018 * s, hw),
    ], color=c_crimson, ring_colors=[c_crimson, c_crimson_d, c_crimson], n_sides=8, smooth=True)

    # Dark Crimson-Lined Cape (Cape_Back -> Cape_Mid -> Cape_Hem!)
    add_flowing_cape(mb_cloth, g, color="#1C1A22", inner_color=c_crimson, trim_color=c_crimson, length_ratio=1.00, width_top=0.22, width_bot=0.35)

    # Black Kiteshield w/ crimson chevron + Obsidian-Steel Broadsword
    add_angled_shield_geometry(
        mb_plate, mb_plate, arm_obj, s, style="kite", width=0.50, height=0.68,
        color_face=c_obs, color_rim=c_silver, color_emblem=c_crimson, emblem_style="chevron", yaw_deg=-25.0,
    )
    add_sword_weapon(
        mb_plate, mb_plate, mb_cloth, arm_obj, s, blade_len=0.88, blade_w=0.078,
        c_edge=c_silver, c_spine=c_obs_d, c_hilt=c_crimson, c_grip="#221418",
    )

    mb_cloth.finalize(make_hdos_material("HDOS_BlackKnight_Cloth", pbr="matte"), arm_obj)
    mb_plate.finalize(make_hdos_material("HDOS_BlackKnight_Obsidian", pbr="metal"), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_BlackKnight_Glow", pbr="emissive", emissive_hex="#FF2028", emissive_strength=1.45), arm_obj)

    author_character_4_clips(arm_obj, scale=s, stance="guard_ready", attack_style="slash", heavy=True)
    out = NPC_OUT_DIR / "black_knight.glb"
    export_glb(out)
    return out


# ==============================================================================
# 4. AL KHARID WARRIOR (Desert palace guard: layered purple-indigo silk turban,
#    gilded bronze cuirass & sash, billowing desert trousers, curved scimitar!)
# ==============================================================================
def build_al_kharid_warrior_glb():
    clear_scene()
    s = 1.01
    arm_obj = create_armature("AlKharidWarriorRig", make_human_bone_defs(scale=s, shoulder_w=0.215, cape_chain=True))
    mb_cloth = HdosMeshBuilder("AlKharid_Cloth")
    mb_steel = HdosMeshBuilder("AlKharid_Steel")
    mb_gold = HdosMeshBuilder("AlKharid_BronzeGold")

    c_skin = "#BA7C52"
    c_purple = "#5C2282"
    c_purple_d = "#3C1258"
    c_purple_hi = "#7C36A8"
    c_cream = "#EDE2C8"
    c_crimson = "#A82034"
    c_bronze = "#C68B3C"
    c_gold = "#F2C032"
    c_steel = "#CCD6E2"
    c_steel_d = "#7C8896"

    g = build_hdos_humanoid_body(
        mb_cloth, s=s, skin=c_skin, torso=c_purple, sleeves=c_cream, legs=c_cream,
        boots="#4E341C", hands=c_skin, shoulder_w=0.215, chest_w=0.236,
        belt_color=c_crimson, brow_color="#1E1612", brow_tilt_deg=11.0,
        include_ears=False, billow_legs=1.34, curled_toes=True,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz, cz = g["z_head0"], g["z_chest"]

    # Trimmed desert warrior goatee & mustache
    add_trimmed_beard(mb_cloth, g, "#1E1612", length=0.035, full_cheeks=False)

    # Sculpted Layered Purple-Indigo Silk Turban w/ crossed wrap bands, gilded jewel & plume
    mb_cloth.add_loft([
        {"c": (0, 0.004 * s, hz + 0.142 * s), "rx": 0.118 * s, "ry": 0.128 * s, "n": 14, "w": hw},
        {"c": (0, 0.006 * s, hz + 0.194 * s), "rx": 0.158 * s, "ry": 0.168 * s, "n": 14, "w": hw},
        {"c": (0, 0.010 * s, hz + 0.258 * s), "rx": 0.160 * s, "ry": 0.170 * s, "n": 14, "w": hw},
        {"c": (0, 0.012 * s, hz + 0.308 * s), "rx": 0.116 * s, "ry": 0.124 * s, "n": 14, "w": hw},
        {"c": (0, 0.012 * s, hz + 0.342 * s), "rx": 0.056 * s, "ry": 0.062 * s, "n": 14, "w": hw},
    ], color=c_purple, ring_colors=[c_purple_d, c_purple, c_purple_hi, c_purple], cap_bottom=True, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        mb_cloth.add_limb([
            ((0.0,            -0.162 * s, hz + 0.205 * s), 0.028 * s, 0.026 * s, hw),
            ((sx * 0.148 * s, -0.055 * s, hz + 0.248 * s), 0.032 * s, 0.028 * s, hw),
            ((sx * 0.112 * s,  0.122 * s, hz + 0.268 * s), 0.026 * s, 0.024 * s, hw),
        ], color=c_purple_hi, n_sides=8, smooth=True)
    # Gilded brooch + turquoise jewel + tall white silk feather
    mb_gold.add_lobe((0.0, -0.170 * s, hz + 0.228 * s), (0.036 * s, 0.020 * s, 0.046 * s), c_gold, hw, subdiv=2, smooth=True)
    mb_cloth.add_lobe((0.0, -0.184 * s, hz + 0.228 * s), (0.018 * s, 0.014 * s, 0.026 * s), "#1CD2D6", hw, subdiv=1, smooth=True, ao_strength=0.1)
    mb_cloth.add_horn([
        ((0.0, -0.164 * s, hz + 0.265 * s), 0.018 * s, 0.012 * s, hw),
        ((0.0, -0.145 * s, hz + 0.365 * s), 0.024 * s, 0.014 * s, hw),
        ((0.0, -0.095 * s, hz + 0.445 * s), 0.004 * s, 0.004 * s, hw),
    ], color="#F6F2E8", tip_color=c_gold, n_sides=6, weights=hw)

    # Gilded Bronze Cuirass + Shoulder Epaulettes + Gold Bracers!
    mb_gold.add_loft([
        {"c": (0, -0.002 * s, g["z_spine"] + 0.05 * s), "rx": 0.172 * s, "ry": 0.116 * s, "n": 14, "rot": math.pi / 14, "w": {"Spine": 0.75, "Chest": 0.25}},
        {"c": (0, -0.008 * s, cz + 0.02 * s),           "rx": 0.228 * s, "ry": 0.136 * s, "n": 14, "rot": math.pi / 14, "w": cw, "keel_front": 0.028 * s, "flute_amp": 0.028, "flute_freq": 7},
        {"c": (0, -0.010 * s, cz + 0.155 * s),          "rx": 0.256 * s, "ry": 0.144 * s, "n": 14, "rot": math.pi / 14, "w": cw, "keel_front": 0.032 * s},
        {"c": (0,  0.000 * s, cz + 0.225 * s),          "rx": 0.178 * s, "ry": 0.108 * s, "n": 14, "rot": math.pi / 14, "w": cw},
    ], color=c_bronze, ring_colors=[c_bronze, c_gold, c_bronze], cap_bottom=True, cap_top=True, smooth=True)
    # Crimson & gold palace waist sash + purple tunic overskirt w/ gold hem!
    mb_cloth.add_loft([
        {"c": (0, 0.0, 0.62 * s), "rx": 0.240 * s, "ry": 0.166 * s, "n": 14, "w": {"Pelvis": 0.45, "Thigh_L": 0.275, "Thigh_R": 0.275}},
        {"c": (0, 0.0, 0.88 * s), "rx": 0.194 * s, "ry": 0.132 * s, "n": 14, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 1.03 * s), "rx": 0.178 * s, "ry": 0.122 * s, "n": 14, "w": {"Spine": 1.0}},
    ], color=c_purple, ring_colors=[c_purple_d, c_crimson], cap_bottom=True, cap_top=True, smooth=True)
    mb_gold.add_loft([
        {"c": (0, 0.0, 0.61 * s), "rx": 0.246 * s, "ry": 0.170 * s, "n": 14, "w": {"Pelvis": 0.45, "Thigh_L": 0.275, "Thigh_R": 0.275}},
        {"c": (0, 0.0, 0.67 * s), "rx": 0.238 * s, "ry": 0.164 * s, "n": 14, "w": {"Pelvis": 0.50, "Thigh_L": 0.25, "Thigh_R": 0.25}},
    ], color=c_gold, cap_bottom=False, cap_top=False, smooth=True)
    # Hanging crimson & gold sash ends on left hip
    mb_cloth.add_wedge((0.145 * s, -0.095 * s, 0.72 * s), (0.068 * s, 0.022 * s, 0.34 * s), taper_top=(0.82, 0.9), color=c_crimson, weights={"Pelvis": 0.7, "Thigh_L": 0.3}, rot_euler=(0, math.radians(10), math.radians(-22)), smooth=True)
    mb_gold.add_box((0.0, -0.132 * s, 0.98 * s), (0.072 * s, 0.028 * s, 0.062 * s), color=c_gold, bevel=0.006 * s, weights={"Spine": 1.0})

    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa = f"UpperArm_{side}", f"Forearm_{side}"
        mb_gold.add_armor_plate((sx * 0.248 * s, 0.0, cz + 0.185 * s), 0.15 * s, 0.105 * s, 0.026 * s, color=c_bronze, trim_color=c_gold, curvature=0.28, weights={"Chest": 0.45, ua: 0.55}, rot_euler=(0, sx * math.radians(28), sx * math.radians(-90)))
        mb_gold.add_loft([
            {"c": (sx * (g["sw"] + 0.035 * s), -0.018 * s, g["z_wri"] + 0.01 * s), "rx": 0.052 * s, "ry": 0.052 * s, "n": 10, "w": {fa: 1.0}},
            {"c": (sx * (g["sw"] + 0.030 * s),  0.000 * s, g["z_wri"] + 0.12 * s), "rx": 0.057 * s, "ry": 0.057 * s, "n": 10, "w": {fa: 1.0}},
        ], color=c_gold, cap_bottom=True, cap_top=True, smooth=True)

    # Flowing Purple-Indigo Silk Palace Cape (Cape_Back -> Cape_Mid -> Cape_Hem!)
    add_flowing_cape(mb_cloth, g, color=c_purple, inner_color=c_crimson, trim_color=c_gold, length_ratio=0.92, width_top=0.19, width_bot=0.30)

    # Curved Gleaming Al-Kharid Scimitar w/ Golden Knuckle-Bow Guard!
    add_sword_weapon(
        mb_steel, mb_gold, mb_cloth, arm_obj, s, blade_len=0.86, blade_w=0.090,
        guard_w=0.18, c_edge=c_steel, c_spine=c_steel_d, c_hilt=c_gold, c_grip=c_purple_d,
        curved=True, knuckle_bow=True,
    )

    mb_cloth.finalize(make_hdos_material("HDOS_AlKharid_Cloth", pbr="matte"), arm_obj)
    mb_steel.finalize(make_hdos_material("HDOS_AlKharid_Steel", pbr="metal"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_AlKharid_Gold", pbr="gold"), arm_obj)

    author_character_4_clips(arm_obj, scale=s, stance="duelist", attack_style="slash")
    out = NPC_OUT_DIR / "al_kharid_warrior.glb"
    export_glb(out)
    return out


# ==============================================================================
# 5. BARBARIAN (Muscular broad-chested Barbarian Village warrior: horned iron
#    helm, lush braided ginger beard, fur baldric & wraps, war-kilt, battleaxe!)
# ==============================================================================
def build_barbarian_glb():
    clear_scene()
    s = 1.05
    arm_obj = create_armature("BarbarianRig", make_human_bone_defs(scale=s, shoulder_w=0.25, hip_x=0.112, cape_chain=True))
    mb_body = HdosMeshBuilder("Barbarian_Body")
    mb_fur = HdosMeshBuilder("Barbarian_Fur")
    mb_iron = HdosMeshBuilder("Barbarian_Iron")

    c_tan = "#C88658"
    c_ginger = "#C65A1E"
    c_ginger_hi = "#DF7632"
    c_ginger_d = "#863810"
    c_fur = "#6C4C30"
    c_fur_hi = "#9E7E5A"
    c_leather = "#4B301A"
    c_iron = "#8C96A4"
    c_iron_d = "#58606C"
    c_horn = "#EFE6CC"
    c_horn_tip = "#3C3024"

    g = build_hdos_humanoid_body(
        mb_body, s=s, skin=c_tan, torso=c_tan, sleeves=c_tan, legs="#4C3622",
        boots="#482E1C", hands=c_tan, shoulder_w=0.25, hip_w=0.172, waist_w=0.158,
        chest_w=0.270, arm_r=1.24, leg_r=1.14, hip_x=0.112, bare_chest=True,
        belt_color=c_leather, brow_color=c_ginger_d, brow_tilt_deg=15.0,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz, cz = g["z_head0"], g["z_chest"]

    # Lush Braided Ginger Beard + Sweeping Mustache + Twin Braided Plaits w/ Iron Rings!
    mb_body.add_loft([
        {"c": (0, -0.072 * s, hz - 0.11 * s), "rx": 0.044 * s, "ry": 0.036 * s, "n": 10, "w": {"Head": 0.55, "Chest": 0.45}},
        {"c": (0, -0.062 * s, hz - 0.01 * s), "rx": 0.078 * s, "ry": 0.064 * s, "n": 10, "w": hw, "front_y": 1.15},
        {"c": (0, -0.038 * s, hz + 0.068 * s), "rx": 0.092 * s, "ry": 0.078 * s, "n": 10, "w": hw, "front_y": 1.12},
    ], color=c_ginger, ring_colors=[c_ginger_d, c_ginger_hi], cap_bottom=True, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        # Sweeping ginger mustache
        mb_body.add_limb([
            ((0.0, -0.106 * s, hz + 0.068 * s), 0.020 * s, 0.018 * s, hw),
            ((sx * 0.056 * s, -0.104 * s, hz + 0.056 * s), 0.022 * s, 0.018 * s, hw),
            ((sx * 0.094 * s, -0.084 * s, hz + 0.028 * s), 0.012 * s, 0.012 * s, hw),
        ], color=c_ginger_hi, n_sides=6, smooth=True)
        # Twin braided ginger beard tails
        mb_body.add_limb([
            ((sx * 0.036 * s, -0.082 * s, hz - 0.04 * s), 0.026 * s, 0.024 * s, {"Head": 0.75, "Chest": 0.25}),
            ((sx * 0.046 * s, -0.106 * s, hz - 0.14 * s), 0.022 * s, 0.020 * s, {"Head": 0.40, "Chest": 0.60}),
            ((sx * 0.050 * s, -0.118 * s, hz - 0.24 * s), 0.010 * s, 0.010 * s, {"Head": 0.20, "Chest": 0.80}),
        ], color=c_ginger, ring_colors=[c_ginger_hi, c_ginger_d], n_sides=8, smooth=True)
        mb_iron.add_ring((sx * 0.046 * s, -0.108 * s, hz - 0.165 * s), 0.024 * s, 0.007 * s, color=c_iron, major_seg=10, minor_seg=5, weights={"Head": 0.35, "Chest": 0.65})
        # Flowing back warrior hair braids
        mb_body.add_limb([
            ((sx * 0.064 * s, 0.094 * s, hz + 0.14 * s), 0.028 * s, 0.028 * s, hw),
            ((sx * 0.080 * s, 0.120 * s, hz - 0.04 * s), 0.024 * s, 0.024 * s, hw),
            ((sx * 0.084 * s, 0.122 * s, hz - 0.15 * s), 0.011 * s, 0.011 * s, hw),
        ], color=c_ginger_d, n_sides=6, smooth=True)

    # Iconic Horned Iron Barbarian Helm!
    mb_iron.add_loft([
        {"c": (0, 0.002 * s, hz + 0.144 * s), "rx": 0.110 * s, "ry": 0.120 * s, "n": 14, "rot": math.pi / 14, "w": hw},
        {"c": (0, 0.002 * s, hz + 0.176 * s), "rx": 0.118 * s, "ry": 0.128 * s, "n": 14, "rot": math.pi / 14, "w": hw},
        {"c": (0, 0.004 * s, hz + 0.236 * s), "rx": 0.100 * s, "ry": 0.112 * s, "n": 14, "rot": math.pi / 14, "w": hw},
        {"c": (0, 0.006 * s, hz + 0.284 * s), "rx": 0.046 * s, "ry": 0.058 * s, "n": 14, "rot": math.pi / 14, "w": hw},
    ], color=c_iron, ring_colors=[c_iron_d, c_iron, c_iron], cap_bottom=True, cap_top=True, smooth=True)
    mb_iron.add_box((0.0, -0.122 * s, hz + 0.116 * s), (0.024 * s, 0.022 * s, 0.090 * s), color=c_iron_d, bevel=0.004 * s, weights=hw)
    for sx in (-1.0, 1.0):
        mb_body.add_horn([
            ((sx * 0.102 * s, -0.004 * s, hz + 0.195 * s), 0.036 * s, 0.036 * s, hw),
            ((sx * 0.218 * s, -0.014 * s, hz + 0.248 * s), 0.028 * s, 0.028 * s, hw),
            ((sx * 0.280 * s, -0.038 * s, hz + 0.348 * s), 0.017 * s, 0.017 * s, hw),
            ((sx * 0.240 * s, -0.072 * s, hz + 0.435 * s), 0.003 * s, 0.003 * s, hw),
        ], color=c_horn, tip_color=c_horn_tip, n_sides=8, weights=hw)

    # Diagonal Leather Baldric + Heavy Iron Clasp + Shaggy Fur Shoulder Pelt Mantle & Back Cloak!
    mb_body.add_limb([
        ((-0.205 * s, -0.134 * s, 1.42 * s), 0.034 * s, 0.018 * s, cw),
        (( 0.000 * s, -0.156 * s, 1.24 * s), 0.034 * s, 0.018 * s, cw),
        (( 0.175 * s, -0.124 * s, 1.02 * s), 0.034 * s, 0.018 * s, {"Spine": 1.0}),
    ], color=c_leather, n_sides=8, smooth=True)
    mb_iron.add_lobe((0.0, -0.165 * s, 1.24 * s), (0.050 * s, 0.022 * s, 0.050 * s), c_iron, cw, subdiv=2, smooth=True)

    # Lush Shaggy Fur Pelt Mantle (pbr='fur') w/ jagged fur tufts + Skinned Fur Pelt Back Cape!
    mb_fur.add_loft([
        {"c": (0, 0.015 * s, 1.35 * s), "rx": 0.312 * s, "ry": 0.168 * s, "n": 14, "w": cw, "front_y": 0.72, "back_y": 1.26},
        {"c": (0, 0.010 * s, 1.43 * s), "rx": 0.282 * s, "ry": 0.156 * s, "n": 14, "w": cw, "front_y": 0.75, "back_y": 1.20},
        {"c": (0, 0.005 * s, 1.48 * s), "rx": 0.168 * s, "ry": 0.118 * s, "n": 14, "w": cw},
    ], color=c_fur, ring_colors=[c_fur_hi, c_fur], cap_bottom=True, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        mb_fur.add_lobe((sx * 0.24 * s, 0.02 * s, 1.41 * s), (0.115 * s, 0.125 * s, 0.075 * s), c_fur_hi, {"Chest": 0.65, f"UpperArm_{'L' if sx > 0 else 'R'}": 0.35}, subdiv=2, jitter=0.14, seed=51 + int(sx > 0), smooth=True)
        for tx_f in (0.13, 0.21, 0.28):
            mb_fur.add_fur_tuft((sx * tx_f * s, -0.095 * s + tx_f * 0.25 * s, 1.36 * s), direction=(sx * 0.25, -0.15, -1.0), length=0.12 * s, width=0.058 * s, color=c_fur_hi, tip_color=c_fur, weights=cw)
    add_flowing_cape(mb_fur, g, color=c_fur, inner_color=c_leather, trim_color=c_fur_hi, length_ratio=0.76, width_top=0.22, width_bot=0.30, tattered=True)

    # Leather War-Kilt, Heavy Iron Buckle, Fur-Trimmed Wrist Wraps & Shaggy Fur Boot Cuffs
    mb_body.add_loft([
        {"c": (0, 0.0, 0.60 * s), "rx": 0.222 * s, "ry": 0.154 * s, "n": 14, "w": {"Pelvis": 0.45, "Thigh_L": 0.275, "Thigh_R": 0.275}},
        {"c": (0, 0.0, 0.84 * s), "rx": 0.198 * s, "ry": 0.136 * s, "n": 14, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.99 * s), "rx": 0.178 * s, "ry": 0.122 * s, "n": 14, "w": {"Pelvis": 0.5, "Spine": 0.5}},
    ], color=c_leather, ring_colors=[c_fur_hi, c_leather], cap_bottom=True, cap_top=True, smooth=True)
    mb_iron.add_box((0.0, -0.134 * s, 0.96 * s), (0.096 * s, 0.032 * s, 0.076 * s), color=c_iron, bevel=0.008 * s, weights={"Spine": 1.0})
    for side, sx in (("L", 1.0), ("R", -1.0)):
        fa, sh = f"Forearm_{side}", f"Shin_{side}"
        mb_body.add_loft([
            {"c": (sx * (g["sw"] + 0.035 * s), -0.018 * s, g["z_wri"] + 0.01 * s), "rx": 0.062 * s, "ry": 0.062 * s, "n": 10, "w": {fa: 1.0}},
            {"c": (sx * (g["sw"] + 0.030 * s),  0.002 * s, g["z_wri"] + 0.13 * s), "rx": 0.068 * s, "ry": 0.068 * s, "n": 10, "w": {fa: 1.0}},
        ], color=c_leather, cap_bottom=True, cap_top=True, smooth=True)
        mb_fur.add_lobe((sx * (g["sw"] + 0.030 * s), 0.004 * s, g["z_wri"] + 0.14 * s), (0.074 * s, 0.074 * s, 0.032 * s), c_fur_hi, {fa: 1.0}, subdiv=1, jitter=0.08, seed=71)
        mb_fur.add_lobe((sx * g["hx"], 0.006 * s, 0.24 * s), (0.082 * s, 0.086 * s, 0.056 * s), c_fur_hi, {sh: 1.0}, subdiv=2, jitter=0.10, seed=58, smooth=True)

    # Heavy Double-Bladed Barbarian Battleaxe in Weapon_R!
    def build_baxe_haft(m):
        m.add_loft([
            {"c": (0, 0, -0.26 * s), "rx": 0.025 * s, "ry": 0.027 * s, "n": 10},
            {"c": (0, 0,  0.86 * s), "rx": 0.027 * s, "ry": 0.029 * s, "n": 10},
        ], color="#5B3B1E", cap_bottom=True, cap_top=True, smooth=True)

    def build_baxe_head(m):
        for sy in (-1.0, 1.0):
            m.add_loft([
                ([(-0.028 * s, sy * 0.024 * s, 0.58 * s), (0.028 * s, sy * 0.024 * s, 0.58 * s),
                  ( 0.028 * s, sy * 0.024 * s, 0.80 * s), (-0.028 * s, sy * 0.024 * s, 0.80 * s)], None),
                ([(-0.018 * s, sy * 0.165 * s, 0.49 * s), (0.018 * s, sy * 0.165 * s, 0.49 * s),
                  ( 0.018 * s, sy * 0.165 * s, 0.88 * s), (-0.018 * s, sy * 0.165 * s, 0.88 * s)], None),
                ([(-0.004 * s, sy * 0.255 * s, 0.42 * s), (0.004 * s, sy * 0.255 * s, 0.42 * s),
                  ( 0.004 * s, sy * 0.255 * s, 0.94 * s), (-0.004 * s, sy * 0.255 * s, 0.94 * s)], None),
            ], color=c_iron, ring_colors=[c_iron_d, "#BCC6D4"], cap_bottom=True, cap_top=True, smooth=False)
        m.add_wedge((0, 0, 0.94 * s), (0.036 * s, 0.050 * s, 0.18 * s), taper_top=(0.14, 0.14), color="#BCC6D4", smooth=False)
        m.add_lobe((0, 0, -0.27 * s), (0.032 * s, 0.032 * s, 0.036 * s), c_iron_d, subdiv=1, smooth=True)

    add_socket_attachment_to_mb(mb_body, arm_obj, "Weapon_R", build_baxe_haft)
    add_socket_attachment_to_mb(mb_iron, arm_obj, "Weapon_R", build_baxe_head)

    mb_body.finalize(make_hdos_material("HDOS_Barbarian_Body", pbr="matte"), arm_obj)
    mb_fur.finalize(make_hdos_material("HDOS_Barbarian_Fur", pbr="fur"), arm_obj)
    mb_iron.finalize(make_hdos_material("HDOS_Barbarian_Iron", pbr="metal"), arm_obj)

    author_character_4_clips(arm_obj, scale=s, stance="berserker", attack_style="crush", heavy=True)
    out = NPC_OUT_DIR / "barbarian.glb"
    export_glb(out)
    return out


# ==============================================================================
# 6. ICE WARRIOR (Asgarnian Ice Dungeon frostbitten knight: jagged ice-blue
#    horned helm & crystalline plate armor, glowing cyan eyes, frost greatsword!)
# ==============================================================================
def build_ice_warrior_glb():
    clear_scene()
    s = 1.07
    arm_obj = create_armature("IceWarriorRig", make_human_bone_defs(scale=s, shoulder_w=0.24, hip_x=0.108, cape_chain=True))
    mb_body = HdosMeshBuilder("IceWarrior_Body")
    mb_ice = HdosMeshBuilder("IceWarrior_Crystal")
    mb_glow = HdosMeshBuilder("IceWarrior_Glow")

    c_skin = "#7EAAC8"
    c_cloth = "#1C3B5E"
    c_ice = "#52ACE6"
    c_ice_hi = "#DCF8FF"
    c_ice_d = "#225282"
    c_cyan = "#70FAFF"

    g = build_hdos_humanoid_body(
        mb_body, s=s, skin=c_skin, torso=c_cloth, sleeves=c_cloth, legs=c_cloth,
        boots=c_ice_d, hands=c_skin, shoulder_w=0.24, hip_w=0.168, waist_w=0.148,
        chest_w=0.248, arm_r=1.14, leg_r=1.10, hip_x=0.108,
        include_face=True, include_ears=False, include_boots=False,
        eye_color="#0C243C", brow_color="#1A3A5A", brow_tilt_deg=18.0, lip_color="#3E6482",
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz, cz = g["z_head0"], g["z_chest"]

    # Deep frost-shadow visor mask framing blazing pale-cyan emissive eyes!
    mb_body.add_quad_patch((-0.072 * s, -0.102 * s, hz + 0.104 * s), (0.072 * s, -0.102 * s, hz + 0.104 * s), (0.074 * s, -0.102 * s, hz + 0.142 * s), (-0.074 * s, -0.102 * s, hz + 0.142 * s), "#0C2038", hw, 0.04)
    for sx in (-1.0, 1.0):
        mb_glow.add_lobe((sx * 0.036 * s, -0.107 * s, hz + 0.123 * s), (0.018 * s, 0.012 * s, 0.011 * s), c_cyan, hw, subdiv=1, smooth=True, ao_strength=0.02)

    # Jagged Frosted Ice-Blue Horned Helm!
    mb_ice.add_loft([
        {"c": (0, 0.000,      hz + 0.130 * s), "rx": 0.112 * s, "ry": 0.124 * s, "n": 10, "w": hw, "keel_front": 0.024 * s},
        {"c": (0, 0.000,      hz + 0.180 * s), "rx": 0.120 * s, "ry": 0.132 * s, "n": 10, "w": hw, "keel_front": 0.028 * s},
        {"c": (0, 0.004 * s,  hz + 0.254 * s), "rx": 0.098 * s, "ry": 0.112 * s, "n": 10, "w": hw},
        {"c": (0, 0.008 * s,  hz + 0.298 * s), "rx": 0.044 * s, "ry": 0.056 * s, "n": 10, "w": hw},
    ], color=c_ice, ring_colors=[c_ice_d, c_ice, c_ice_hi], cap_bottom=True, cap_top=True, smooth=False)
    # Central frosted brow shard + jagged cheek guards + sweeping crystalline ice horns!
    mb_ice.add_wedge((0.0, -0.130 * s, hz + 0.112 * s), (0.026 * s, 0.026 * s, 0.112 * s), taper_top=(0.30, 0.40), color=c_ice_hi, weights=hw, rot_euler=(math.radians(180), 0, 0), smooth=False)
    for k in range(5):
        ang = (k - 2) * 0.46
        mb_ice.add_cone((math.sin(ang) * 0.095 * s, -math.cos(ang) * 0.095 * s, hz + 0.245 * s), 0.024 * s, 0.002 * s, 0.125 * s, color=c_ice_hi, n_sides=5, weights=hw, rot_euler=(math.radians(-14), -ang * 0.35, 0), smooth=False)
    for sx in (-1.0, 1.0):
        mb_ice.add_horn([
            ((sx * 0.108 * s, -0.004 * s, hz + 0.195 * s), 0.034 * s, 0.030 * s, hw),
            ((sx * 0.220 * s, -0.015 * s, hz + 0.265 * s), 0.025 * s, 0.022 * s, hw),
            ((sx * 0.268 * s, -0.036 * s, hz + 0.388 * s), 0.003 * s, 0.003 * s, hw),
        ], color=c_ice, tip_color=c_ice_hi, n_sides=6, weights=hw, smooth=False)
        mb_ice.add_wedge((sx * 0.105 * s, -0.014 * s, hz + 0.086 * s), (0.024 * s, 0.078 * s, 0.118 * s), taper_top=(0.55, 0.65), color=c_ice_d, weights=hw, smooth=False)

    # Crystalline Plate Armor (glossy pbr='ice'!) + Glowing Arctic Chest Core + Spiked Frost Pauldrons
    add_full_plate_armor_overlay(
        mb_ice, mb_ice, g, c_plate=c_ice, c_plate_sh=c_ice_d, c_trim=c_ice_hi,
        flute_amp=0.055, spiked_pauldrons=True, chest_cross=False,
        chest_gem_color=c_cyan, mb_gem=mb_glow,
    )
    # Extra jutting icicle crystal clusters on shoulders
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ws = {"Chest": 0.45, f"UpperArm_{side}": 0.55}
        mb_ice.add_cone((sx * 0.275 * s, 0.045 * s, cz + 0.255 * s), 0.026 * s, 0.002 * s, 0.135 * s, color=c_ice_hi, n_sides=5, weights=ws, rot_euler=(math.radians(18), sx * math.radians(-26), 0), smooth=False)

    # Tattered Frosted Arctic Cape (Cape_Back -> Cape_Mid -> Cape_Hem!)
    add_flowing_cape(mb_body, g, color="#3A648C", inner_color="#233E5C", trim_color=c_ice_hi, length_ratio=0.96, width_top=0.22, width_bot=0.34, tattered=True)

    # Massive Frost-Encrusted Greatsword w/ Glowing Cyan Rune Vein!
    add_sword_weapon(
        mb_ice, mb_ice, mb_body, arm_obj, s, blade_len=1.06, blade_w=0.096, blade_thick=0.028,
        guard_w=0.30, grip_len=0.22, c_edge=c_ice_hi, c_spine=c_ice_d, c_hilt=c_ice_d, c_grip="#233E5C",
        serrated_ice=True, two_handed=True,
    )
    add_socket_attachment_to_mb(
        mb_glow, arm_obj, "Weapon_R",
        lambda m: m.add_box((0, 0, 0.54 * s), (0.032 * s, 0.022 * s, 0.62 * s), color=c_cyan, smooth=False),
    )

    mb_body.finalize(make_hdos_material("HDOS_IceWarrior_Body", pbr="matte"), arm_obj)
    mb_ice.finalize(make_hdos_material("HDOS_IceWarrior_Ice", pbr="ice"), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_IceWarrior_Glow", pbr="emissive", emissive_hex="#68F6FF", emissive_strength=1.85), arm_obj)

    author_character_4_clips(arm_obj, scale=s, stance="berserker", attack_style="crush", heavy=True)
    out = NPC_OUT_DIR / "ice_warrior.glb"
    export_glb(out)
    return out


# ==============================================================================
# 7. HIGHWAYMAN (Falador/Draynor bandit: black eye-mask, wide-brimmed tilted
#    bandit hat, dramatic billowing black cape, studded brigandine & saber!)
# ==============================================================================
def build_highwayman_glb():
    clear_scene()
    s = 1.005
    arm_obj = create_armature("HighwaymanRig", make_human_bone_defs(scale=s, shoulder_w=0.21, cape_chain=True))
    mb_matte = HdosMeshBuilder("Highwayman_Cloth")
    mb_metal = HdosMeshBuilder("Highwayman_Steel")
    mb_gold = HdosMeshBuilder("Highwayman_Brass")

    c_skin = "#D6A07C"
    c_black = "#1B1C22"
    c_charcoal = "#2B2D36"
    c_leather = "#3D2B1E"
    c_cape = "#14151C"
    c_cape_in = "#561822"
    c_iron = "#B0BAC6"
    c_iron_d = "#646E7A"
    c_brass = "#D4A438"

    g = build_hdos_humanoid_body(
        mb_matte, s=s, skin=c_skin, torso=c_leather, sleeves=c_black, legs=c_charcoal,
        boots="#181516", hands="#1C1A20", shoulder_w=0.21, chest_w=0.236,
        belt_color="#2A1C12", brow_color="#201814", brow_tilt_deg=14.0,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz, cz = g["z_head0"], g["z_chest"]

    add_hair_short(mb_matte, g, "#241C16")

    # Iconic Black Highwayman Eye-Mask wrapped around upper face w/ trailing ribbon tails!
    mb_matte.add_loft([
        {"c": (0, -0.008 * s, hz + 0.096 * s), "rx": 0.093 * s, "ry": 0.105 * s, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 1.07},
        {"c": (0, -0.005 * s, hz + 0.148 * s), "rx": 0.096 * s, "ry": 0.110 * s, "n": 14, "rot": math.pi / 14, "w": hw, "front_y": 1.09},
    ], color=c_black, cap_bottom=False, cap_top=False, smooth=True)
    for sx in (-1.0, 1.0):
        ex, ey, ez = sx * 0.034 * s, -0.119 * s, hz + 0.123 * s
        mb_matte.add_quad_patch((ex - 0.015 * s, ey, ez - 0.006 * s), (ex + 0.015 * s, ey, ez - 0.006 * s), (ex + 0.014 * s, ey, ez + 0.006 * s), (ex - 0.014 * s, ey, ez + 0.006 * s), "#EDE6DA", hw, 0.04)
        mb_matte.add_lobe((ex, ey - 0.002 * s, ez), (0.0055 * s, 0.004 * s, 0.0055 * s), "#121012", hw, subdiv=1, ao_strength=0.04)
        mb_matte.add_wedge((sx * 0.032 * s, 0.118 * s, hz + 0.092 * s), (0.022 * s, 0.016 * s, 0.12 * s), taper_top=(0.45, 0.7), color=c_black, weights=hw, rot_euler=(math.radians(20), sx * math.radians(16), 0), smooth=True)

    # Wide-Brimmed Tilted Bandit Hat w/ buckled leather band & dark crimson feather!
    hat_tilt = (math.radians(-8), math.radians(10), 0.0)
    hat_rmat = Euler(hat_tilt, "XYZ").to_matrix()
    hat_o = Vector((0.0, 0.004 * s, hz + 0.188 * s))

    def _hat_ring(rx, ry, dz, n=16, dip=0.0):
        pts = []
        for i in range(n):
            a = 2.0 * math.pi * i / n
            ca, sa = math.cos(a), math.sin(a)
            z_off = dz - dip * math.cos(2.0 * a)  # Classic cavalier front/back dip & side curl!
            pts.append(hat_rmat @ Vector((ca * rx, sa * ry, z_off)) + hat_o)
        return (pts, hw)

    mb_matte.add_loft([
        _hat_ring(0.245 * s, 0.265 * s, -0.010 * s, dip=0.024 * s),
        _hat_ring(0.245 * s, 0.265 * s,  0.008 * s, dip=0.024 * s),
        _hat_ring(0.114 * s, 0.124 * s,  0.014 * s),
        _hat_ring(0.104 * s, 0.114 * s,  0.064 * s),
        _hat_ring(0.096 * s, 0.106 * s,  0.132 * s),
        _hat_ring(0.062 * s, 0.072 * s,  0.146 * s),
    ], color=c_black, ring_colors=[c_black, c_charcoal, c_leather, c_black, c_charcoal], cap_bottom=True, cap_top=True, smooth=True)
    # Hat brass buckle & sweeping crimson bandit feather
    mb_gold.add_box(hat_rmat @ Vector((0.0, -0.118 * s, 0.036 * s)) + hat_o, (0.044 * s, 0.018 * s, 0.034 * s), color=c_brass, bevel=0.004 * s, weights=hw, rot_euler=hat_tilt)
    mb_matte.add_horn([
        (hat_rmat @ Vector(( 0.096 * s, -0.02 * s, 0.045 * s)) + hat_o, 0.016 * s, 0.010 * s, hw),
        (hat_rmat @ Vector(( 0.145 * s,  0.06 * s, 0.145 * s)) + hat_o, 0.024 * s, 0.012 * s, hw),
        (hat_rmat @ Vector(( 0.160 * s,  0.16 * s, 0.185 * s)) + hat_o, 0.004 * s, 0.004 * s, hw),
    ], color="#8E1C28", tip_color="#C4303E", n_sides=6, weights=hw)

    # Studded Leather Brigandine + Diagonal Baldric + Belt Pouches
    mb_matte.add_loft([
        {"c": (0, 0.0, g["z_hip"] - 0.05 * s), "rx": 0.184 * s, "ry": 0.124 * s, "n": 14, "w": {"Pelvis": 0.8, "Spine": 0.2}},
        {"c": (0, 0.0, g["z_spine"] + 0.02 * s), "rx": 0.164 * s, "ry": 0.112 * s, "n": 14, "w": {"Spine": 0.8, "Chest": 0.2}},
        {"c": (0, -0.006 * s, cz + 0.08 * s), "rx": 0.244 * s, "ry": 0.136 * s, "n": 14, "w": cw},
        {"c": (0,  0.002 * s, g["z_neck"] - 0.01 * s), "rx": 0.172 * s, "ry": 0.104 * s, "n": 14, "w": cw},
    ], color=c_leather, ring_colors=["#2C1E14", c_leather, "#4A3424"], cap_bottom=True, cap_top=True, smooth=True)
    # Brass brigandine studs across chest
    for rz_s in (cz + 0.02 * s, cz + 0.11 * s):
        for rx_s in (-0.11 * s, -0.04 * s, 0.04 * s, 0.11 * s):
            mb_gold.add_lobe((rx_s, -0.138 * s + abs(rx_s) * 0.18, rz_s), (0.010 * s, 0.008 * s, 0.010 * s), c_brass, cw, subdiv=1)
    # Diagonal baldric strap + brass clasps
    mb_matte.add_limb([
        ((-0.175 * s, -0.122 * s, 1.40 * s), 0.028 * s, 0.016 * s, cw),
        (( 0.000 * s, -0.144 * s, 1.22 * s), 0.028 * s, 0.016 * s, cw),
        (( 0.165 * s, -0.120 * s, 1.02 * s), 0.028 * s, 0.016 * s, {"Spine": 1.0}),
    ], color="#281A10", n_sides=8, smooth=True)
    mb_gold.add_box((0.0, -0.152 * s, 1.22 * s), (0.052 * s, 0.022 * s, 0.052 * s), color=c_brass, bevel=0.005 * s, weights=cw)
    mb_gold.add_box((0.0, -0.122 * s, 0.99 * s), (0.062 * s, 0.024 * s, 0.050 * s), color=c_brass, bevel=0.005 * s, weights={"Spine": 1.0})

    # Raised Bandit Cape Collar + Dramatic Billowing Black Highwayman Cape!
    mb_matte.add_loft([
        {"c": (0, 0.006 * s, 1.40 * s), "rx": 0.148 * s, "ry": 0.118 * s, "n": 14, "w": cw},
        {"c": (0, 0.018 * s, 1.49 * s), "rx": 0.134 * s, "ry": 0.112 * s, "n": 14, "w": cw, "front_y": 0.62, "back_y": 1.18},
    ], color=c_cape, cap_bottom=False, cap_top=False, smooth=True)
    add_flowing_cape(mb_matte, g, color=c_cape, inner_color=c_cape_in, trim_color="#2A2B36", length_ratio=1.02, width_top=0.22, width_bot=0.38, flare_back=0.16)

    # Curved Bandit Saber / Sword in Weapon_R!
    add_sword_weapon(
        mb_metal, mb_gold, mb_matte, arm_obj, s, blade_len=0.78, blade_w=0.062,
        guard_w=0.18, c_edge=c_iron, c_spine=c_iron_d, c_hilt=c_brass, c_grip=c_leather,
        curved=True, knuckle_bow=True,
    )

    mb_matte.finalize(make_hdos_material("HDOS_Highwayman_Cloth", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Highwayman_Steel", pbr="metal"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_Highwayman_Brass", pbr="gold"), arm_obj)

    author_character_4_clips(arm_obj, scale=s, stance="duelist", attack_style="slash")
    out = NPC_OUT_DIR / "highwayman.glb"
    export_glb(out)
    return out


# ==============================================================================
# 8. PIRATE (Port Sarim / Karamja Pirate: tied crimson bandana, eyepatch,
#    striped sailor shirt & leather vest, sash belt, cuffed boots & cutlass!)
# ==============================================================================
def build_pirate_glb():
    clear_scene()
    s = 1.00
    arm_obj = create_armature("PirateRig", make_human_bone_defs(scale=s, shoulder_w=0.215, cape_chain=True))
    mb_cloth = HdosMeshBuilder("Pirate_Cloth")
    mb_steel = HdosMeshBuilder("Pirate_Steel")
    mb_gold = HdosMeshBuilder("Pirate_Gold")

    c_skin = "#D49870"
    c_cream = "#EDE4CE"
    c_navy = "#26446E"
    c_crimson = "#B4222C"
    c_crimson_d = "#7A141C"
    c_leather = "#4E321C"
    c_leather_d = "#342010"
    c_pants = "#3C3630"
    c_boots = "#2C1E14"
    c_gold = "#E8B630"
    c_steel = "#CCD6E4"
    c_steel_d = "#7B8696"

    def striped_shirt_fn(fc, ri, i, n):
        band = int((fc.z - 0.85 * s) / (0.068 * s))
        return c_navy if (band % 2 == 0) else c_cream

    def striped_sleeve_fn(fc, ri, i, n):
        # Rolled sleeves below elbow -> tanned forearms!
        if fc.z < 1.04 * s:
            return c_skin
        band = int((fc.z - 0.85 * s) / (0.062 * s))
        return c_navy if (band % 2 == 0) else c_cream

    g = build_hdos_humanoid_body(
        mb_cloth, s=s, skin=c_skin, torso=c_cream, sleeves=c_cream, legs=c_pants,
        boots=c_boots, hands=c_skin, shoulder_w=0.215, chest_w=0.238, arm_r=1.06,
        eyepatch_side="L", belt_color=c_crimson, brow_color="#2A1C14", brow_tilt_deg=12.0,
        torso_color_fn=striped_shirt_fn, sleeve_color_fn=striped_sleeve_fn,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz, cz = g["z_head0"], g["z_chest"]

    # Scruffy pirate chin-beard, tousled dark hair locks under bandana & gleaming gold hoop earring!
    add_trimmed_beard(mb_cloth, g, "#2E1E14", length=0.045, full_cheeks=False)
    for sx in (-1.0, 1.0):
        mb_cloth.add_limb([
            ((sx * 0.088 * s, 0.015 * s, hz + 0.145 * s), 0.018 * s, 0.020 * s, hw),
            ((sx * 0.095 * s, 0.045 * s, hz + 0.085 * s), 0.014 * s, 0.016 * s, hw),
            ((sx * 0.085 * s, 0.068 * s, hz + 0.035 * s), 0.006 * s, 0.008 * s, hw),
        ], color="#2A1C12", n_sides=6, smooth=True)
    mb_gold.add_ring((-0.098 * s, 0.002 * s, hz + 0.082 * s), 0.018 * s, 0.004 * s, color=c_gold, major_seg=10, minor_seg=5, weights=hw, rot_euler=(0, math.radians(90), 0))

    # Tied Crimson Pirate Bandana + sculpted brow fold + twin trailing tails at back!
    mb_cloth.add_loft([
        {"c": (0, 0.004 * s, hz + 0.145 * s), "rx": 0.100 * s, "ry": 0.112 * s, "n": 14, "w": hw},
        {"c": (0, 0.004 * s, hz + 0.184 * s), "rx": 0.108 * s, "ry": 0.120 * s, "n": 14, "w": hw},
        {"c": (0, 0.008 * s, hz + 0.234 * s), "rx": 0.098 * s, "ry": 0.112 * s, "n": 14, "w": hw},
        {"c": (0, 0.012 * s, hz + 0.264 * s), "rx": 0.056 * s, "ry": 0.068 * s, "n": 14, "w": hw},
    ], color=c_crimson, ring_colors=[c_crimson_d, c_crimson, c_crimson], cap_bottom=True, cap_top=True, smooth=True)
    # Bandana knot + dangling tails
    mb_cloth.add_lobe((0.0, 0.118 * s, hz + 0.165 * s), (0.028 * s, 0.024 * s, 0.026 * s), c_crimson_d, hw, subdiv=1)
    for sx in (-1.0, 1.0):
        mb_cloth.add_limb([
            ((sx * 0.014 * s, 0.122 * s, hz + 0.155 * s), 0.020 * s, 0.012 * s, hw),
            ((sx * 0.044 * s, 0.146 * s, hz + 0.085 * s), 0.024 * s, 0.010 * s, hw),
            ((sx * 0.060 * s, 0.154 * s, hz + 0.005 * s), 0.012 * s, 0.006 * s, hw),
        ], color=c_crimson, n_sides=6, smooth=True)

    # Fitted Open-Front Weathered Leather Pirate Vest (tight loft over torso showing crisp striped shirt in center!)
    def vest_color_fn(fc, ri, i, n):
        # Leave center front strip showing crisp navy-and-cream striped sailor shirt!
        if fc.y < -0.06 * s and abs(fc.x) < 0.088 * s:
            band = int((fc.z - 0.85 * s) / (0.068 * s))
            return c_navy if (band % 2 == 0) else c_cream
        return c_leather_d if (abs(fc.x) < 0.115 * s and fc.y < -0.04 * s) else c_leather

    mb_cloth.add_loft([
        {"c": (0, 0.0, g["z_spine"] + 0.03 * s), "rx": 0.168 * s, "ry": 0.114 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 0.80, "Chest": 0.20}},
        {"c": (0, -0.006 * s, cz + 0.01 * s),    "rx": 0.228 * s, "ry": 0.132 * s, "n": 16, "rot": math.pi / 16, "w": cw},
        {"c": (0, -0.007 * s, cz + 0.14 * s),    "rx": 0.248 * s, "ry": 0.136 * s, "n": 16, "rot": math.pi / 16, "w": cw},
        {"c": (0,  0.002 * s, g["z_neck"] - 0.01 * s), "rx": 0.172 * s, "ry": 0.104 * s, "n": 16, "rot": math.pi / 16, "w": {"Chest": 0.88, "Neck": 0.12}},
    ], color=c_leather, cap_bottom=True, cap_top=True, smooth=True, color_fn=vest_color_fn)
    # Sculpted leather vest lapel trim edges + rolled shirt sleeve cuffs!
    for sx in (-1.0, 1.0):
        mb_cloth.add_limb([
            ((sx * 0.088 * s, -0.128 * s, g["z_spine"] + 0.04 * s), 0.016 * s, 0.012 * s, {"Spine": 0.7, "Chest": 0.3}),
            ((sx * 0.095 * s, -0.142 * s, cz + 0.06 * s),           0.017 * s, 0.012 * s, cw),
            ((sx * 0.092 * s, -0.130 * s, cz + 0.19 * s),           0.016 * s, 0.012 * s, cw),
        ], color=c_leather_d, n_sides=6, smooth=True)
        mb_cloth.add_ring((sx * (g["sw"] + 0.028 * s), 0.008 * s, 1.05 * s), 0.056 * s, 0.012 * s, color=c_cream, major_seg=10, minor_seg=5, weights={f"Forearm_{'L' if sx > 0 else 'R'}": 1.0})

    # Wide Crimson Pirate Sash Belt + Hanging Knotted Tails + Leather Sword Belt & Brass Buckle!
    mb_cloth.add_loft([
        {"c": (0, 0.0, g["z_hip"] + 0.04 * s),   "rx": 0.184 * s, "ry": 0.126 * s, "n": 14, "w": {"Pelvis": 0.65, "Spine": 0.35}},
        {"c": (0, 0.0, g["z_spine"] + 0.02 * s), "rx": 0.176 * s, "ry": 0.120 * s, "n": 14, "w": {"Pelvis": 0.25, "Spine": 0.75}},
        {"c": (0, 0.0, g["z_spine"] + 0.08 * s), "rx": 0.174 * s, "ry": 0.118 * s, "n": 14, "w": {"Spine": 1.0}},
    ], color=c_crimson, ring_colors=[c_crimson_d, c_crimson], cap_bottom=True, cap_top=True, smooth=True)
    # Hanging knotted crimson sash ends on left hip
    mb_cloth.add_lobe((0.168 * s, -0.055 * s, g["z_spine"] - 0.01 * s), (0.036 * s, 0.032 * s, 0.036 * s), c_crimson_d, {"Pelvis": 0.5, "Spine": 0.5}, subdiv=1)
    mb_cloth.add_wedge((0.182 * s, -0.048 * s, g["z_hip"] - 0.12 * s), (0.068 * s, 0.022 * s, 0.28 * s), taper_top=(0.70, 0.8), color=c_crimson, weights={"Pelvis": 0.75, "Thigh_L": 0.25}, rot_euler=(0, math.radians(-8), math.radians(-18)), smooth=True)
    # Leather sword belt + gold buckle + tucked flintlock pistol butt & brass vest eyelets + boot buckles!
    mb_gold.add_box((0.0, -0.130 * s, g["z_spine"] + 0.01 * s), (0.068 * s, 0.026 * s, 0.058 * s), color=c_gold, bevel=0.006 * s, weights={"Spine": 1.0})
    for bz in (cz - 0.06 * s, cz + 0.04 * s, cz + 0.13 * s):
        for sx in (-1.0, 1.0):
            mb_gold.add_lobe((sx * 0.088 * s, -0.132 * s, bz), (0.011 * s, 0.008 * s, 0.011 * s), c_gold, cw, subdiv=1)
    # Tucked pirate flintlock pistol hilt peeking out of left hip sash
    mb_cloth.add_limb([
        ((-0.115 * s, -0.128 * s, g["z_spine"] - 0.02 * s), 0.022 * s, 0.018 * s, {"Spine": 0.6, "Pelvis": 0.4}),
        ((-0.155 * s, -0.136 * s, g["z_spine"] + 0.055 * s), 0.024 * s, 0.020 * s, {"Spine": 0.8, "Pelvis": 0.2}),
    ], color="#5C3618", n_sides=8, smooth=True)
    mb_gold.add_lobe((-0.164 * s, -0.138 * s, g["z_spine"] + 0.068 * s), (0.024 * s, 0.022 * s, 0.024 * s), c_gold, {"Spine": 0.8, "Pelvis": 0.2}, subdiv=2)
    mb_steel.add_loft([
        {"c": (-0.095 * s, -0.122 * s, g["z_spine"] - 0.14 * s), "rx": 0.016 * s, "ry": 0.016 * s, "n": 8, "w": {"Pelvis": 1.0}},
        {"c": (-0.112 * s, -0.126 * s, g["z_spine"] - 0.01 * s), "rx": 0.018 * s, "ry": 0.018 * s, "n": 8, "w": {"Spine": 0.6, "Pelvis": 0.4}},
    ], color=c_steel_d, cap_bottom=True, cap_top=True, smooth=True)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        mb_gold.add_box((sx * (g["hx"] + 0.056 * s), 0.002 * s, 0.17 * s), (0.016 * s, 0.034 * s, 0.032 * s), color=c_gold, bevel=0.003 * s, weights={f"Shin_{side}": 1.0})

    # Curved Gleaming Pirate Cutlass w/ Brass Basket-Hilt Guard!
    add_sword_weapon(
        mb_steel, mb_gold, mb_cloth, arm_obj, s, blade_len=0.76, blade_w=0.072,
        guard_w=0.18, c_edge=c_steel, c_spine=c_steel_d, c_hilt=c_gold, c_grip=c_leather_d,
        curved=True, knuckle_bow=True,
    )

    mb_cloth.finalize(make_hdos_material("HDOS_Pirate_Cloth", pbr="matte"), arm_obj)
    mb_steel.finalize(make_hdos_material("HDOS_Pirate_Steel", pbr="metal"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_Pirate_Gold", pbr="gold"), arm_obj)

    author_character_4_clips(arm_obj, scale=s, stance="duelist", attack_style="slash")
    out = NPC_OUT_DIR / "pirate.glb"
    export_glb(out)
    return out


# ==============================================================================
# 9. PIRATE CAPTAIN (Redbeard Frank / Captain Tock: large gold-trimmed bicorne
#    hat w/ plume, long crimson coat w/ brass buttons & epaulets, lush red beard,
#    iron hook on LEFT hand + ornate curved cutlass in RIGHT hand!)
# ==============================================================================
def build_pirate_captain_glb():
    clear_scene()
    s = 1.035
    arm_obj = create_armature("PirateCaptainRig", make_human_bone_defs(scale=s, shoulder_w=0.23, cape_chain=True))
    mb_cloth = HdosMeshBuilder("PirateCaptain_Cloth")
    mb_steel = HdosMeshBuilder("PirateCaptain_Steel")
    mb_gold = HdosMeshBuilder("PirateCaptain_Gold")

    c_skin = "#D4966E"
    c_coat = "#9C1A24"
    c_coat_d = "#661018"
    c_navy = "#1A2436"
    c_cream = "#F2EAD6"
    c_beard = "#B83418"
    c_beard_hi = "#DA4C24"
    c_beard_d = "#7A1E0C"
    c_gold = "#F0BE32"
    c_leather = "#322014"
    c_steel = "#CED8E4"
    c_steel_d = "#7B8696"

    g = build_hdos_humanoid_body(
        mb_cloth, s=s, skin=c_skin, torso=c_coat, sleeves=c_coat, legs=c_navy,
        boots="#241810", hands=c_skin, shoulder_w=0.23, chest_w=0.252, arm_r=1.10,
        belt_color=c_leather, brow_color=c_beard_d, brow_tilt_deg=13.0,
        hook_hand_L=True,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz, cz = g["z_head0"], g["z_chest"]

    # Lush Voluminous Red Captain's Beard & Curled Mustache!
    mb_cloth.add_loft([
        {"c": (0, -0.072 * s, hz - 0.14 * s), "rx": 0.048 * s, "ry": 0.042 * s, "n": 12, "w": {"Head": 0.45, "Chest": 0.55}},
        {"c": (0, -0.068 * s, hz - 0.04 * s), "rx": 0.092 * s, "ry": 0.076 * s, "n": 12, "w": hw, "front_y": 1.18},
        {"c": (0, -0.042 * s, hz + 0.056 * s), "rx": 0.104 * s, "ry": 0.086 * s, "n": 12, "w": hw, "front_y": 1.15},
    ], color=c_beard, ring_colors=[c_beard_d, c_beard_hi], cap_bottom=True, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        mb_cloth.add_limb([
            ((0.0, -0.108 * s, hz + 0.066 * s), 0.022 * s, 0.018 * s, hw),
            ((sx * 0.062 * s, -0.106 * s, hz + 0.056 * s), 0.024 * s, 0.020 * s, hw),
            ((sx * 0.104 * s, -0.082 * s, hz + 0.036 * s), 0.012 * s, 0.012 * s, hw),
        ], color=c_beard_hi, n_sides=6, smooth=True)
        # Bushy red captain brows
        mb_cloth.add_wedge((sx * 0.036 * s, -0.108 * s, hz + 0.144 * s), (0.044 * s, 0.020 * s, 0.015 * s), color=c_beard_hi, weights=hw, rot_euler=(0, sx * math.radians(-10), 0), smooth=True)

    # Iconic Large Gold-Trimmed Bicorne Captain's Hat w/ Gold Emblem & Plume!
    mb_cloth.add_loft([
        {"c": (0, 0.004 * s, hz + 0.168 * s), "rx": 0.112 * s, "ry": 0.120 * s, "n": 14, "w": hw},
        {"c": (0, 0.006 * s, hz + 0.258 * s), "rx": 0.104 * s, "ry": 0.108 * s, "n": 14, "w": hw},
        {"c": (0, 0.006 * s, hz + 0.296 * s), "rx": 0.062 * s, "ry": 0.068 * s, "n": 14, "w": hw},
    ], color=c_navy, cap_bottom=True, cap_top=True, smooth=True)
    # Tall swept front & back bicorne crescent wings!
    for sy_w, h_mul, col_w in ((-1.0, 1.0, c_navy), (1.0, 0.88, "#141B29")):
        pts_bi = [
            ((-0.26 * s, sy_w * 0.085 * s, hz + 0.195 * s), hw),
            ((-0.14 * s, sy_w * 0.118 * s, hz + 0.305 * s * h_mul + (1.0 - h_mul) * hz), hw),
            (( 0.00 * s, sy_w * 0.128 * s, hz + 0.360 * s * h_mul + (1.0 - h_mul) * hz), hw),
            (( 0.14 * s, sy_w * 0.118 * s, hz + 0.305 * s * h_mul + (1.0 - h_mul) * hz), hw),
            (( 0.26 * s, sy_w * 0.085 * s, hz + 0.195 * s), hw),
            (( 0.14 * s, sy_w * 0.105 * s, hz + 0.165 * s), hw),
            ((-0.14 * s, sy_w * 0.105 * s, hz + 0.165 * s), hw),
        ]
        mb_cloth.add_thick_sheet(pts_bi, 0.024 * s, (0, sy_w, 0), col_w, "#222E44", smooth=True)
    # Gleaming Gold Trim Ribbon along bicorne upper crest + front gold medallion!
    mb_gold.add_limb([
        ((-0.265 * s, -0.092 * s, hz + 0.198 * s), 0.014 * s, 0.014 * s, hw),
        ((-0.140 * s, -0.124 * s, hz + 0.312 * s), 0.015 * s, 0.015 * s, hw),
        (( 0.000 * s, -0.135 * s, hz + 0.368 * s), 0.016 * s, 0.016 * s, hw),
        (( 0.140 * s, -0.124 * s, hz + 0.312 * s), 0.015 * s, 0.015 * s, hw),
        (( 0.265 * s, -0.092 * s, hz + 0.198 * s), 0.014 * s, 0.014 * s, hw),
    ], color=c_gold, n_sides=8, smooth=True)
    mb_gold.add_lobe((0.0, -0.142 * s, hz + 0.262 * s), (0.040 * s, 0.018 * s, 0.044 * s), c_gold, hw, subdiv=2)
    # Lush sweeping white-and-crimson feather plume rising from bicorne hat!
    mb_cloth.add_limb([
        ((0.08 * s, -0.04 * s, hz + 0.31 * s), 0.022 * s, 0.018 * s, hw),
        ((0.15 * s,  0.02 * s, hz + 0.41 * s), 0.040 * s, 0.028 * s, hw),
        ((0.23 * s,  0.11 * s, hz + 0.42 * s), 0.036 * s, 0.024 * s, hw),
        ((0.28 * s,  0.20 * s, hz + 0.35 * s), 0.014 * s, 0.012 * s, hw),
    ], color=c_cream, ring_colors=[c_cream, c_coat, c_cream], n_sides=8, smooth=True)

    # Long Tailored Crimson Captain's Coat w/ Folded Lapels, White Cravat, Brass Buttons & Gold Epaulets!
    # Flared open-front crimson coat tails over dark navy breeches!
    def captain_skirt_fn(fc, ri, i, n):
        if fc.y < -0.10 * s and abs(fc.x) < 0.065 * s:
            return c_navy
        return c_coat_d if ri == 0 else c_coat

    mb_cloth.add_loft([
        {"c": (0, 0.025 * s, 0.38 * s), "rx": 0.285 * s, "ry": 0.185 * s, "n": 14, "w": {"Pelvis": 0.35, "Thigh_L": 0.325, "Thigh_R": 0.325}},
        {"c": (0, 0.012 * s, 0.68 * s), "rx": 0.236 * s, "ry": 0.152 * s, "n": 14, "w": {"Pelvis": 0.70, "Thigh_L": 0.15, "Thigh_R": 0.15}},
        {"c": (0, 0.000 * s, 0.94 * s), "rx": 0.186 * s, "ry": 0.126 * s, "n": 14, "w": {"Pelvis": 0.60, "Spine": 0.40}},
    ], color=c_coat, ring_colors=[c_coat_d, c_coat], cap_bottom=True, cap_top=True, smooth=True, color_fn=captain_skirt_fn)
    # Ruffled white shirt jabot + navy lapels + gold coat trim
    mb_cloth.add_wedge((0.0, -0.132 * s, cz + 0.11 * s), (0.095 * s, 0.028 * s, 0.20 * s), taper_top=(0.8, 0.8), color=c_cream, weights=cw, smooth=True)
    for sx in (-1.0, 1.0):
        mb_cloth.add_wedge((sx * 0.088 * s, -0.138 * s, cz + 0.09 * s), (0.062 * s, 0.026 * s, 0.28 * s), taper_top=(1.1, 0.9), color=c_navy, weights=cw, rot_euler=(0, sx * math.radians(15), 0), smooth=False)
        # Ornate Gold Fringed Shoulder Epaulets + Turned Coat Cuffs
        ua, fa = f"UpperArm_{'L' if sx > 0 else 'R'}", f"Forearm_{'L' if sx > 0 else 'R'}"
        mb_gold.add_box((sx * 0.238 * s, 0.0, cz + 0.20 * s), (0.120 * s, 0.095 * s, 0.032 * s), color=c_gold, bevel=0.008 * s, weights={"Chest": 0.55, ua: 0.45}, rot_euler=(0, sx * math.radians(18), 0))
        for fy_f in (-0.032, 0.0, 0.032):
            mb_gold.add_cone((sx * 0.295 * s, fy_f * s, cz + 0.17 * s), 0.014 * s, 0.006 * s, 0.056 * s, color=c_gold, n_sides=5, weights={"Chest": 0.4, ua: 0.6}, rot_euler=(math.radians(180), 0, 0), smooth=True)
        # Wide navy & gold turned captain coat cuffs!
        mb_cloth.add_loft([
            {"c": (sx * (g["sw"] + 0.035 * s), -0.018 * s, g["z_wri"] + 0.01 * s), "rx": 0.056 * s, "ry": 0.056 * s, "n": 10, "w": {fa: 1.0}},
            {"c": (sx * (g["sw"] + 0.031 * s), -0.002 * s, g["z_wri"] + 0.11 * s), "rx": 0.068 * s, "ry": 0.068 * s, "n": 10, "w": {fa: 1.0}},
        ], color=c_navy, cap_bottom=True, cap_top=True, smooth=True)
        mb_gold.add_ring((sx * (g["sw"] + 0.031 * s), -0.002 * s, g["z_wri"] + 0.10 * s), 0.068 * s, 0.009 * s, color=c_gold, major_seg=10, minor_seg=5, weights={fa: 1.0})

    # Double row of gleaming brass coat buttons + wide sword belt & buckle
    for bz in (cz - 0.10 * s, cz - 0.01 * s, cz + 0.08 * s, cz + 0.16 * s):
        for sx in (-1.0, 1.0):
            mb_gold.add_lobe((sx * 0.062 * s, -0.144 * s, bz), (0.013 * s, 0.010 * s, 0.013 * s), c_gold, cw, subdiv=1)
    mb_cloth.add_loft([
        {"c": (0, 0.0, g["z_spine"] - 0.04 * s), "rx": 0.194 * s, "ry": 0.134 * s, "n": 14, "w": {"Pelvis": 0.4, "Spine": 0.6}},
        {"c": (0, 0.0, g["z_spine"] + 0.03 * s), "rx": 0.194 * s, "ry": 0.134 * s, "n": 14, "w": {"Spine": 1.0}},
    ], color=c_leather, cap_bottom=True, cap_top=True, smooth=False)
    mb_gold.add_box((0.0, -0.144 * s, g["z_spine"] - 0.005 * s), (0.078 * s, 0.028 * s, 0.068 * s), color=c_gold, bevel=0.006 * s, weights={"Spine": 1.0})

    # Flowing Captain's Back Coat Cape Mantle (Cape_Back -> Cape_Mid -> Cape_Hem!)
    add_flowing_cape(mb_cloth, g, color=c_coat, inner_color=c_navy, trim_color=c_gold, length_ratio=0.90, width_top=0.22, width_bot=0.34)

    # ICONIC GLEAMING IRON PIRATE HOOK ON LEFT HAND (Hand_L) — bold forward-swept crescent hook!
    hl_w = {"Hand_L": 1.0}
    hx_l = g["sw"] + 0.035 * s
    mb_cloth.add_loft([
        {"c": (hx_l, -0.020 * s, g["z_wri"] + 0.01 * s), "rx": 0.050 * s, "ry": 0.052 * s, "n": 10, "w": hl_w},
        {"c": (hx_l, -0.030 * s, g["z_wri"] - 0.058 * s), "rx": 0.044 * s, "ry": 0.046 * s, "n": 10, "w": hl_w},
    ], color=c_leather, cap_bottom=True, cap_top=True, smooth=True)
    mb_gold.add_ring((hx_l, -0.030 * s, g["z_wri"] - 0.054 * s), 0.045 * s, 0.011 * s, color=c_gold, major_seg=10, minor_seg=5, weights=hl_w)
    mb_steel.add_horn([
        ((hx_l,            -0.030 * s, g["z_wri"] - 0.060 * s), 0.020 * s, 0.020 * s, hl_w),
        ((hx_l + 0.035 * s, -0.065 * s, g["z_wri"] - 0.145 * s), 0.018 * s, 0.018 * s, hl_w),
        ((hx_l + 0.075 * s, -0.140 * s, g["z_wri"] - 0.168 * s), 0.015 * s, 0.015 * s, hl_w),
        ((hx_l + 0.055 * s, -0.182 * s, g["z_wri"] - 0.118 * s), 0.011 * s, 0.011 * s, hl_w),
        ((hx_l + 0.015 * s, -0.155 * s, g["z_wri"] - 0.065 * s), 0.003 * s, 0.003 * s, hl_w),
    ], color="#DDE8F4", tip_color="#FFFFFF", n_sides=8, weights=hl_w)

    # Ornate Gilded Captain's Cutlass in Weapon_R!
    add_sword_weapon(
        mb_steel, mb_gold, mb_cloth, arm_obj, s, blade_len=0.82, blade_w=0.076,
        guard_w=0.20, c_edge=c_steel, c_spine=c_steel_d, c_hilt=c_gold, c_grip=c_navy,
        curved=True, knuckle_bow=True,
    )

    mb_cloth.finalize(make_hdos_material("HDOS_PirateCaptain_Cloth", pbr="matte"), arm_obj)
    mb_steel.finalize(make_hdos_material("HDOS_PirateCaptain_Steel", pbr="metal"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_PirateCaptain_Gold", pbr="gold"), arm_obj)

    author_character_4_clips(arm_obj, scale=s, stance="duelist", attack_style="slash")
    out = NPC_OUT_DIR / "pirate_captain.glb"
    export_glb(out)
    return out


# ==============================================================================
# 10. VANNAKA (Iconic Edgeville Dungeon Slayer Master: towering broad-shouldered
#     muscular sleeveless warrior w/ scarred chest, leather harness, iron-plated
#     kilt, MASSIVE STEEL 2H SWORD in RIGHT hand + DRAGON SQ SHIELD in LEFT hand!)
# ==============================================================================
def build_vannaka_glb():
    clear_scene()
    s = 1.12  # ~1.96m towering legendary Slayer Master!
    arm_obj = create_armature("VannakaRig", make_human_bone_defs(scale=s, shoulder_w=0.262, hip_x=0.115, cape_chain=True))
    mb_body = HdosMeshBuilder("Vannaka_Body")
    mb_metal = HdosMeshBuilder("Vannaka_SteelDragon")
    mb_gold = HdosMeshBuilder("Vannaka_GoldTrim")

    c_skin = "#C98D64"
    c_scar = "#9C5248"
    c_hair = "#2A1E16"
    c_leather = "#3D2618"
    c_leather_d = "#24160E"
    c_kilt = "#64181E"
    c_iron = "#7A8492"
    c_iron_d = "#48505C"
    c_steel = "#CCD6E4"
    c_steel_d = "#7A8696"
    c_dragon_red = "#C21820"
    c_gold = "#F0BE30"

    g = build_hdos_humanoid_body(
        mb_body, s=s, skin=c_skin, torso=c_skin, sleeves=c_skin, legs="#3A2A1E",
        boots="#281C14", hands=c_skin, shoulder_w=0.262, hip_w=0.178, waist_w=0.162,
        chest_w=0.282, arm_r=1.30, leg_r=1.18, hip_x=0.115, bare_chest=True, bare_arms=True,
        belt_color=c_leather, brow_color=c_hair, brow_tilt_deg=16.0,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz, cz = g["z_head0"], g["z_chest"]

    # Swept dark veteran hair + rugged short beard/goatee + battle scar across brow & chest!
    add_hair_short(mb_body, g, c_hair)
    add_trimmed_beard(mb_body, g, c_hair, length=0.045, full_cheeks=True)
    # Battle scars on chest & face!
    mb_body.add_limb([
        ((-0.095 * s, -0.148 * s, cz + 0.145 * s), 0.008 * s, 0.005 * s, cw),
        (( 0.015 * s, -0.158 * s, cz + 0.055 * s), 0.008 * s, 0.005 * s, cw),
        (( 0.105 * s, -0.142 * s, cz - 0.025 * s), 0.007 * s, 0.005 * s, {"Chest": 0.6, "Spine": 0.4}),
    ], color=c_scar, n_sides=6, smooth=True)
    mb_body.add_limb([
        ((-0.048 * s, -0.104 * s, hz + 0.152 * s), 0.004 * s, 0.004 * s, hw),
        ((-0.022 * s, -0.107 * s, hz + 0.092 * s), 0.004 * s, 0.004 * s, hw),
    ], color=c_scar, n_sides=5, smooth=True)

    # Heavy X-Crossed Leather Slayer Warrior Harness + Iron Ring Clasp + Single Iron Shoulder Pauldron!
    for sx in (-1.0, 1.0):
        mb_body.add_limb([
            ((sx * 0.195 * s, -0.135 * s, 1.41 * s), 0.032 * s, 0.018 * s, cw),
            ((0.0,            -0.160 * s, 1.24 * s), 0.032 * s, 0.018 * s, cw),
            ((-sx * 0.175 * s, -0.125 * s, 1.02 * s), 0.032 * s, 0.018 * s, {"Spine": 1.0}),
        ], color=c_leather, n_sides=8, smooth=True)
        # Back straps
        mb_body.add_limb([
            ((sx * 0.185 * s, 0.125 * s, 1.40 * s), 0.030 * s, 0.016 * s, cw),
            ((0.0,            0.135 * s, 1.24 * s), 0.030 * s, 0.016 * s, cw),
            ((-sx * 0.165 * s, 0.118 * s, 1.02 * s), 0.030 * s, 0.016 * s, {"Spine": 1.0}),
        ], color=c_leather_d, n_sides=8, smooth=True)
    mb_metal.add_ring((0.0, -0.168 * s, 1.24 * s), 0.042 * s, 0.012 * s, color=c_iron, major_seg=12, minor_seg=6, weights=cw, rot_euler=(math.radians(90), 0, 0))
    # Heavy studded leather forearm bracers & gauntlets + iron greaves!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        fa, sh, th = f"Forearm_{side}", f"Shin_{side}", f"Thigh_{side}"
        mb_body.add_loft([
            {"c": (sx * (g["sw"] + 0.035 * s), -0.018 * s, g["z_wri"] + 0.01 * s), "rx": 0.064 * s, "ry": 0.064 * s, "n": 10, "w": {fa: 1.0}},
            {"c": (sx * (g["sw"] + 0.030 * s),  0.004 * s, g["z_wri"] + 0.15 * s), "rx": 0.072 * s, "ry": 0.072 * s, "n": 10, "w": {fa: 1.0}},
        ], color=c_leather, cap_bottom=True, cap_top=True, smooth=True)
        mb_metal.add_ring((sx * (g["sw"] + 0.030 * s), 0.002 * s, g["z_wri"] + 0.13 * s), 0.073 * s, 0.009 * s, color=c_iron, major_seg=10, minor_seg=5, weights={fa: 1.0})
        # Armored iron knee poleyns & shin greaves!
        lx = sx * g["hx"]
        mb_metal.add_lobe((lx, -0.088 * s, g["z_knee"]), (0.052 * s, 0.032 * s, 0.058 * s), c_iron, {th: 0.5, sh: 0.5}, subdiv=2)
        mb_metal.add_loft([
            {"c": (lx, 0.006 * s, g["z_ankle"] + 0.09 * s), "rx": 0.068 * s, "ry": 0.070 * s, "n": 10, "w": {sh: 1.0}},
            {"c": (lx, -0.002 * s, g["z_knee"] - 0.05 * s), "rx": 0.078 * s, "ry": 0.082 * s, "n": 10, "w": {sh: 1.0}},
        ], color=c_iron_d, ring_colors=[c_iron], cap_bottom=True, cap_top=True, smooth=True)

    # Iron-Plated War-Kilt (layered beveled iron tassets over crimson leather war-skirt!)
    mb_body.add_loft([
        {"c": (0, 0.0, 0.56 * s), "rx": 0.238 * s, "ry": 0.162 * s, "n": 14, "w": {"Pelvis": 0.45, "Thigh_L": 0.275, "Thigh_R": 0.275}},
        {"c": (0, 0.0, 0.84 * s), "rx": 0.205 * s, "ry": 0.140 * s, "n": 14, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.99 * s), "rx": 0.184 * s, "ry": 0.124 * s, "n": 14, "w": {"Pelvis": 0.5, "Spine": 0.5}},
    ], color=c_kilt, ring_colors=[c_leather_d, c_kilt], cap_bottom=True, cap_top=True, smooth=True)
    # 6 Beveled Iron Tasset Plates around war-kilt!
    for k in range(6):
        ang = (2.0 * math.pi * k / 6) + math.pi / 6
        px = math.cos(ang) * 0.212 * s
        py = math.sin(ang) * 0.146 * s
        w_t = {"Pelvis": 0.70, ("Thigh_L" if px > 0.02 else ("Thigh_R" if px < -0.02 else "Pelvis")): 0.30}
        mb_metal.add_box(
            (px, py, 0.75 * s), (0.115 * s, 0.024 * s, 0.26 * s),
            color=c_iron, bevel=0.006 * s, weights=w_t,
            rot_euler=(math.radians(8 if py < 0 else -8), 0.0, ang + math.pi * 0.5),
        )
    # Massive iron war-belt buckle
    mb_metal.add_box((0.0, -0.138 * s, 0.96 * s), (0.105 * s, 0.034 * s, 0.082 * s), color=c_iron, bevel=0.008 * s, weights={"Spine": 1.0})

    # 100% ICONIC OSRS VANNAKA LOADOUT:
    # 1) MASSIVE STEEL 2H SWORD WIELDED IN HIS RIGHT HAND (Weapon_R)!
    add_sword_weapon(
        mb_metal, mb_metal, mb_body, arm_obj, s, blade_len=1.26, blade_w=0.128, blade_thick=0.036,
        guard_w=0.36, grip_len=0.28, c_edge="#DFE9F6", c_spine="#626E7E", c_hilt=c_iron, c_grip=c_leather_d,
        two_handed=True,
    )
    # 2) ICONIC DRAGON SQ SHIELD IN HIS LEFT HAND (Shield_L)!
    add_angled_shield_geometry(
        mb_metal, mb_gold, arm_obj, s, style="sq_dragon", width=0.56, height=0.64,
        color_face=c_dragon_red, color_rim=c_gold, color_emblem=c_gold, emblem_style="dragon", yaw_deg=-24.0,
    )

    mb_body.finalize(make_hdos_material("HDOS_Vannaka_Body", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Vannaka_SteelDragon", pbr="metal"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_Vannaka_Gold", pbr="gold"), arm_obj)

    author_character_4_clips(arm_obj, scale=s, stance="berserker", attack_style="crush", heavy=True)
    out = NPC_OUT_DIR / "vannaka.glb"
    export_glb(out)
    return out


# ==============================================================================
# 11. DUKE (Duke Horacio / Guildmaster: regal velvet doublet w/ gold embroidery,
#     fur-trimmed noble mantle & crimson cape, ducal coronet, gold chain of office!)
# ==============================================================================
def build_duke_glb():
    clear_scene()
    s = 1.015
    arm_obj = create_armature("DukeRig", make_human_bone_defs(scale=s, shoulder_w=0.22, cape_chain=True))
    mb_cloth = HdosMeshBuilder("Duke_Velvet")
    mb_fur = HdosMeshBuilder("Duke_Ermine")
    mb_gold = HdosMeshBuilder("Duke_Gold")

    c_skin = "#E2B28E"
    c_hair = "#5E4A3A"
    c_velvet = "#223E7C"
    c_velvet_d = "#162A56"
    c_crimson = "#9C1C26"
    c_crimson_d = "#681018"
    c_ermine = "#F4EFE6"
    c_gold = "#F2C034"
    c_boots = "#2A1C14"

    g = build_hdos_humanoid_body(
        mb_cloth, s=s, skin=c_skin, torso=c_velvet, sleeves=c_velvet, legs=c_velvet_d,
        boots=c_boots, hands=c_skin, shoulder_w=0.22, chest_w=0.244, arm_r=1.06,
        belt_color=c_gold, brow_color=c_hair, brow_tilt_deg=5.0,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz, cz = g["z_head0"], g["z_chest"]

    add_hair_short(mb_cloth, g, c_hair)
    add_trimmed_beard(mb_cloth, g, c_hair, length=0.052, full_cheeks=True)

    # Sculpted Golden Ducal Coronet w/ Crimson Velvet Cap & Jewels!
    mb_gold.add_loft([
        {"c": (0, 0.004 * s, hz + 0.172 * s), "rx": 0.104 * s, "ry": 0.114 * s, "n": 14, "w": hw},
        {"c": (0, 0.004 * s, hz + 0.222 * s), "rx": 0.110 * s, "ry": 0.120 * s, "n": 14, "w": hw},
    ], color=c_gold, cap_bottom=False, cap_top=False, smooth=True)
    mb_cloth.add_lobe((0.0, 0.004 * s, hz + 0.224 * s), (0.098 * s, 0.108 * s, 0.048 * s), c_crimson, hw, subdiv=2)
    for k in range(8):
        ang = 2.0 * math.pi * k / 8
        px, py = math.cos(ang) * 0.106 * s, math.sin(ang) * 0.116 * s
        mb_gold.add_cone((px, py, hz + 0.220 * s), 0.016 * s, 0.004 * s, 0.048 * s, color=c_gold, n_sides=6, weights=hw, smooth=False)
        mb_gold.add_lobe((px, py, hz + 0.272 * s), (0.011 * s, 0.011 * s, 0.011 * s), c_gold, hw, subdiv=1)
        if k % 2 == 0:
            mb_cloth.add_lobe((math.cos(ang) * 0.112 * s, math.sin(ang) * 0.122 * s, hz + 0.198 * s), (0.011 * s, 0.011 * s, 0.013 * s), "#D81E2E" if k % 4 == 0 else "#1E78E0", hw, subdiv=1, ao_strength=0.1)

    # Regal Velvet Doublet Peplum Skirt, Gold Brocade Front & Puffed Slashed Sleeves!
    mb_cloth.add_loft([
        {"c": (0, 0.0, 0.64 * s), "rx": 0.234 * s, "ry": 0.156 * s, "n": 14, "w": {"Pelvis": 0.5, "Thigh_L": 0.25, "Thigh_R": 0.25}},
        {"c": (0, 0.0, 0.90 * s), "rx": 0.184 * s, "ry": 0.126 * s, "n": 14, "w": {"Pelvis": 1.0}},
    ], color=c_velvet, ring_colors=[c_velvet_d], cap_bottom=True, cap_top=True, smooth=True)
    # Gold vertical brocade embroidery & doublet hem + belt
    mb_gold.add_box((0.0, -0.132 * s, cz + 0.02 * s), (0.054 * s, 0.020 * s, 0.40 * s), color=c_gold, bevel=0.005 * s, weights=cw)
    mb_gold.add_loft([
        {"c": (0, 0.0, 0.63 * s), "rx": 0.238 * s, "ry": 0.160 * s, "n": 14, "w": {"Pelvis": 0.5, "Thigh_L": 0.25, "Thigh_R": 0.25}},
        {"c": (0, 0.0, 0.68 * s), "rx": 0.230 * s, "ry": 0.154 * s, "n": 14, "w": {"Pelvis": 0.55, "Thigh_L": 0.225, "Thigh_R": 0.225}},
    ], color=c_gold, cap_bottom=False, cap_top=False, smooth=True)
    mb_gold.add_loft([
        {"c": (0, 0.0, 0.96 * s), "rx": 0.180 * s, "ry": 0.124 * s, "n": 14, "w": {"Spine": 1.0}},
        {"c": (0, 0.0, 1.02 * s), "rx": 0.180 * s, "ry": 0.124 * s, "n": 14, "w": {"Spine": 1.0}},
    ], color=c_gold, cap_bottom=False, cap_top=False, smooth=True)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa = f"UpperArm_{side}", f"Forearm_{side}"
        mb_cloth.add_lobe((sx * 0.23 * s, 0.0, cz + 0.14 * s), (0.090 * s, 0.092 * s, 0.088 * s), c_velvet, {"Chest": 0.45, ua: 0.55}, subdiv=2)
        mb_gold.add_ring((sx * 0.23 * s, 0.0, cz + 0.10 * s), 0.078 * s, 0.010 * s, color=c_gold, major_seg=10, minor_seg=5, weights={ua: 1.0})
        mb_gold.add_ring((sx * (g["sw"] + 0.035 * s), -0.018 * s, g["z_wri"] + 0.02 * s), 0.044 * s, 0.008 * s, color=c_gold, major_seg=10, minor_seg=5, weights={fa: 1.0})

    # Plush Fur-Trimmed Noble Mantle (pbr='fur') w/ Ermine Spots!
    mb_fur.add_loft([
        {"c": (0, 0.012 * s, cz + 0.13 * s), "rx": 0.295 * s, "ry": 0.158 * s, "n": 14, "w": cw, "front_y": 0.88, "back_y": 1.18},
        {"c": (0, 0.008 * s, cz + 0.20 * s), "rx": 0.268 * s, "ry": 0.148 * s, "n": 14, "w": cw, "front_y": 0.90, "back_y": 1.15},
        {"c": (0, 0.004 * s, cz + 0.25 * s), "rx": 0.148 * s, "ry": 0.114 * s, "n": 14, "w": {"Chest": 0.75, "Neck": 0.25}},
    ], color=c_ermine, cap_bottom=True, cap_top=True, smooth=True)
    # Ermine tail flecks around mantle
    for k in range(8):
        ang = 2.0 * math.pi * k / 8
        mb_cloth.add_lobe((math.cos(ang) * 0.272 * s, math.sin(ang) * 0.148 * s + 0.01 * s, cz + 0.165 * s), (0.010 * s, 0.008 * s, 0.018 * s), "#1E1C22", cw, subdiv=1)

    # Heavy Gold Chain of Office draped over shoulders to ducal medallion!
    chain_pts = [
        ((-0.145 * s, -0.095 * s, cz + 0.205 * s), 0.016 * s, 0.012 * s, cw),
        ((-0.105 * s, -0.148 * s, cz + 0.120 * s), 0.016 * s, 0.012 * s, cw),
        (( 0.000 * s, -0.166 * s, cz + 0.068 * s), 0.018 * s, 0.014 * s, cw),
        (( 0.105 * s, -0.148 * s, cz + 0.120 * s), 0.016 * s, 0.012 * s, cw),
        (( 0.145 * s, -0.095 * s, cz + 0.205 * s), 0.016 * s, 0.012 * s, cw),
    ]
    mb_gold.add_limb(chain_pts, color=c_gold, n_sides=8, smooth=True)
    mb_gold.add_lobe((0.0, -0.172 * s, cz + 0.042 * s), (0.044 * s, 0.018 * s, 0.050 * s), c_gold, cw, subdiv=2)
    mb_cloth.add_lobe((0.0, -0.186 * s, cz + 0.042 * s), (0.022 * s, 0.012 * s, 0.026 * s), c_crimson, cw, subdiv=1, ao_strength=0.1)

    # Flowing Crimson Noble Cape (Cape_Back -> Cape_Mid -> Cape_Hem!)
    add_flowing_cape(mb_cloth, g, color=c_crimson, inner_color=c_crimson_d, trim_color=c_gold, length_ratio=1.00, width_top=0.24, width_bot=0.38, flare_back=0.14)

    # Rolled Ducal Royal Charter Scroll in Weapon_R!
    def build_scroll_paper(m):
        m.add_loft([{"c": (0, 0, -0.14 * s), "rx": 0.028 * s, "ry": 0.028 * s, "n": 10}, {"c": (0, 0, 0.24 * s), "rx": 0.028 * s, "ry": 0.028 * s, "n": 10}], color="#F2E6C8", cap_bottom=True, cap_top=True, smooth=True)
        m.add_loft([{"c": (0, 0, 0.02 * s), "rx": 0.032 * s, "ry": 0.032 * s, "n": 10}, {"c": (0, 0, 0.06 * s), "rx": 0.032 * s, "ry": 0.032 * s, "n": 10}], color=c_crimson, cap_bottom=False, cap_top=False, smooth=True)

    def build_scroll_knobs(m):
        for z_k in (-0.155 * s, 0.255 * s):
            m.add_lobe((0, 0, z_k), (0.030 * s, 0.030 * s, 0.020 * s), c_gold, subdiv=1)

    add_socket_attachment_to_mb(mb_cloth, arm_obj, "Weapon_R", build_scroll_paper)
    add_socket_attachment_to_mb(mb_gold, arm_obj, "Weapon_R", build_scroll_knobs)

    mb_cloth.finalize(make_hdos_material("HDOS_Duke_Velvet", pbr="matte"), arm_obj)
    mb_fur.finalize(make_hdos_material("HDOS_Duke_Ermine", pbr="fur"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_Duke_Gold", pbr="gold"), arm_obj)

    author_character_4_clips(arm_obj, scale=s, stance="regal", attack_style="magic")
    out = NPC_OUT_DIR / "duke.glb"
    export_glb(out)
    return out


# ==============================================================================
# 12. KING ROALD (King Roald of Varrock: tall jeweled golden crown, plush
#     crimson ermine-lined royal cloak, ornate gilded tunic & jeweled scepter!)
# ==============================================================================
def build_king_roald_glb():
    clear_scene()
    s = 1.035
    arm_obj = create_armature("KingRoaldRig", make_human_bone_defs(scale=s, shoulder_w=0.225, cape_chain=True))
    mb_cloth = HdosMeshBuilder("KingRoald_RoyalCloth")
    mb_fur = HdosMeshBuilder("KingRoald_Ermine")
    mb_gold = HdosMeshBuilder("KingRoald_Gold")

    c_skin = "#DFAD88"
    c_hair = "#7A746E"
    c_crimson = "#A81622"
    c_crimson_d = "#6E0C14"
    c_purple = "#4C1A5E"
    c_ermine = "#F6F2EA"
    c_gold = "#F4C434"
    c_boots = "#2A1812"

    g = build_hdos_humanoid_body(
        mb_cloth, s=s, skin=c_skin, torso=c_purple, sleeves=c_crimson, legs="#2E2028",
        boots=c_boots, hands=c_skin, shoulder_w=0.225, chest_w=0.252, arm_r=1.08,
        belt_color=c_gold, brow_color=c_hair, brow_tilt_deg=7.0,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz, cz = g["z_head0"], g["z_chest"]

    add_hair_short(mb_cloth, g, c_hair)
    add_trimmed_beard(mb_cloth, g, c_hair, length=0.075, full_cheeks=True)

    # ICONIC TALL JEWELED GOLDEN CROWN OF VARROCK (arched cross-straps + orb & cross + crimson velvet cap!)
    mb_gold.add_loft([
        {"c": (0, 0.004 * s, hz + 0.170 * s), "rx": 0.106 * s, "ry": 0.116 * s, "n": 14, "w": hw},
        {"c": (0, 0.004 * s, hz + 0.235 * s), "rx": 0.118 * s, "ry": 0.128 * s, "n": 14, "w": hw},
    ], color=c_gold, cap_bottom=False, cap_top=False, smooth=True)
    # Velvet royal inner cap
    mb_cloth.add_lobe((0.0, 0.004 * s, hz + 0.248 * s), (0.104 * s, 0.112 * s, 0.068 * s), c_crimson, hw, subdiv=2)
    # 8 Crown Fleur-de-lis Spires + Inlaid Rubies/Sapphires/Emeralds
    jewel_cols = ("#E21A28", "#1E76E8", "#1EB452", "#E21A28")
    for k in range(8):
        ang = 2.0 * math.pi * k / 8
        px, py = math.cos(ang) * 0.112 * s, math.sin(ang) * 0.122 * s
        mb_gold.add_cone((px, py, hz + 0.232 * s), 0.018 * s, 0.005 * s, 0.064 * s, color=c_gold, n_sides=6, weights=hw, smooth=False)
        mb_cloth.add_lobe((math.cos(ang) * 0.118 * s, math.sin(ang) * 0.128 * s, hz + 0.204 * s), (0.013 * s, 0.013 * s, 0.016 * s), jewel_cols[k % 4], hw, subdiv=1, ao_strength=0.1)
    # Crossed royal golden crown arches meeting at orb & cross finial!
    for axis in (0, 1):
        arch_pts = []
        for i in range(7):
            u = (i / 6.0) * math.pi
            r_x = math.cos(u) * 0.110 * s if axis == 0 else 0.0
            r_y = 0.0 if axis == 0 else math.cos(u) * 0.118 * s
            arch_pts.append(((r_x, r_y + 0.004 * s, hz + 0.235 * s + math.sin(u) * 0.112 * s), 0.012 * s, 0.010 * s, hw))
        mb_gold.add_limb(arch_pts, color=c_gold, n_sides=6, smooth=True)
    mb_gold.add_lobe((0.0, 0.004 * s, hz + 0.360 * s), (0.024 * s, 0.024 * s, 0.024 * s), c_gold, hw, subdiv=2)
    mb_gold.add_box((0.0, 0.004 * s, hz + 0.402 * s), (0.014 * s, 0.014 * s, 0.054 * s), color=c_gold, weights=hw)
    mb_gold.add_box((0.0, 0.004 * s, hz + 0.408 * s), (0.044 * s, 0.014 * s, 0.014 * s), color=c_gold, weights=hw)

    # Ornate Gilded Royal Varrock Tunic & Surcoat Skirt!
    mb_cloth.add_loft([
        {"c": (0, 0.0, 0.36 * s), "rx": 0.275 * s, "ry": 0.188 * s, "n": 14, "w": {"Pelvis": 0.35, "Thigh_L": 0.325, "Thigh_R": 0.325}},
        {"c": (0, 0.0, 0.68 * s), "rx": 0.228 * s, "ry": 0.154 * s, "n": 14, "w": {"Pelvis": 0.65, "Thigh_L": 0.175, "Thigh_R": 0.175}},
        {"c": (0, 0.0, 0.94 * s), "rx": 0.186 * s, "ry": 0.128 * s, "n": 14, "w": {"Pelvis": 0.70, "Spine": 0.30}},
    ], color=c_purple, ring_colors=[c_crimson_d, c_purple], cap_bottom=True, cap_top=True, smooth=True)
    # Broad Gold Embroidered Front Stole & Hem Trim + Jeweled Belt
    mb_gold.add_box((0.0, -0.145 * s, 0.88 * s), (0.088 * s, 0.024 * s, 0.94 * s), color=c_gold, bevel=0.006 * s, weights={"Pelvis": 0.5, "Spine": 0.3, "Chest": 0.2})
    mb_gold.add_loft([
        {"c": (0, 0.0, 0.35 * s), "rx": 0.280 * s, "ry": 0.192 * s, "n": 14, "w": {"Pelvis": 0.35, "Thigh_L": 0.325, "Thigh_R": 0.325}},
        {"c": (0, 0.0, 0.41 * s), "rx": 0.272 * s, "ry": 0.186 * s, "n": 14, "w": {"Pelvis": 0.40, "Thigh_L": 0.30, "Thigh_R": 0.30}},
    ], color=c_gold, cap_bottom=False, cap_top=False, smooth=True)
    mb_gold.add_box((0.0, -0.148 * s, 0.98 * s), (0.084 * s, 0.032 * s, 0.068 * s), color=c_gold, bevel=0.008 * s, weights={"Spine": 1.0})
    mb_cloth.add_lobe((0.0, -0.164 * s, 0.98 * s), (0.022 * s, 0.014 * s, 0.024 * s), "#E21A28", {"Spine": 1.0}, subdiv=1, ao_strength=0.1)

    # Plush White Ermine Royal Shoulder Mantle (pbr='fur') w/ Spotted Ermine Flecks!
    mb_fur.add_loft([
        {"c": (0, 0.014 * s, cz + 0.11 * s), "rx": 0.315 * s, "ry": 0.172 * s, "n": 14, "w": cw, "front_y": 0.92, "back_y": 1.22},
        {"c": (0, 0.010 * s, cz + 0.19 * s), "rx": 0.286 * s, "ry": 0.160 * s, "n": 14, "w": cw, "front_y": 0.92, "back_y": 1.18},
        {"c": (0, 0.004 * s, cz + 0.25 * s), "rx": 0.155 * s, "ry": 0.118 * s, "n": 14, "w": {"Chest": 0.75, "Neck": 0.25}},
    ], color=c_ermine, cap_bottom=True, cap_top=True, smooth=True)
    for k in range(10):
        ang = 2.0 * math.pi * k / 10
        mb_cloth.add_lobe((math.cos(ang) * 0.292 * s, math.sin(ang) * 0.162 * s + 0.01 * s, cz + 0.152 * s), (0.010 * s, 0.008 * s, 0.018 * s), "#1E1C22", cw, subdiv=1)

    # Plush Crimson Ermine-Lined Royal Cloak (Cape_Back -> Cape_Mid -> Cape_Hem!)
    add_flowing_cape(mb_cloth, g, color=c_crimson, inner_color=c_ermine, trim_color=c_gold, length_ratio=1.04, width_top=0.26, width_bot=0.44, flare_back=0.16, ermine_hem=True)

    # Jeweled Golden Royal Scepter in Weapon_R!
    def build_scepter_gold(m):
        m.add_loft([
            {"c": (0, 0, -0.14 * s), "rx": 0.019 * s, "ry": 0.019 * s, "n": 10},
            {"c": (0, 0,  0.46 * s), "rx": 0.022 * s, "ry": 0.022 * s, "n": 10},
            {"c": (0, 0,  0.54 * s), "rx": 0.044 * s, "ry": 0.044 * s, "n": 10},
        ], color=c_gold, cap_bottom=True, cap_top=True, smooth=True)
        m.add_lobe((0, 0, -0.15 * s), (0.028 * s, 0.028 * s, 0.028 * s), c_gold, subdiv=1)
        m.add_ring((0, 0, 0.62 * s), 0.072 * s, 0.014 * s, color=c_gold, major_seg=12, minor_seg=6, rot_euler=(math.radians(90), 0, 0))
        m.add_box((0, 0, 0.72 * s), (0.018 * s, 0.018 * s, 0.070 * s), color=c_gold)
        m.add_box((0, 0, 0.73 * s), (0.054 * s, 0.018 * s, 0.018 * s), color=c_gold)

    def build_scepter_jewel(m):
        m.add_lobe((0, 0, 0.62 * s), (0.048 * s, 0.048 * s, 0.048 * s), "#E01A28", subdiv=2, ao_strength=0.05)

    add_socket_attachment_to_mb(mb_gold, arm_obj, "Weapon_R", build_scepter_gold)
    add_socket_attachment_to_mb(mb_cloth, arm_obj, "Weapon_R", build_scepter_jewel)

    mb_cloth.finalize(make_hdos_material("HDOS_KingRoald_Cloth", pbr="matte"), arm_obj)
    mb_fur.finalize(make_hdos_material("HDOS_KingRoald_Ermine", pbr="fur"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_KingRoald_Gold", pbr="gold"), arm_obj)

    author_character_4_clips(arm_obj, scale=s, stance="regal", attack_style="magic")
    out = NPC_OUT_DIR / "king_roald.glb"
    export_glb(out)
    return out


# ==============================================================================
# 13. PRINCE ALI (Prince Ali / Chancellor Hassan: jeweled white-and-gold silk
#     turban, flowing turquoise & gold embroidered palace robes, golden sash!)
# ==============================================================================
def build_prince_ali_glb():
    clear_scene()
    s = 1.01
    arm_obj = create_armature("PrinceAliRig", make_human_bone_defs(scale=s, shoulder_w=0.208, cape_chain=True))
    mb_cloth = HdosMeshBuilder("PrinceAli_Silk")
    mb_gold = HdosMeshBuilder("PrinceAli_Gold")

    c_skin = "#BC7E52"
    c_turq = "#1896A4"
    c_turq_hi = "#2AB4C2"
    c_turq_d = "#0E6674"
    c_white = "#F4F0E4"
    c_white_sh = "#D6CEBC"
    c_gold = "#F2C434"
    c_emerald = "#1EC864"

    g = build_hdos_humanoid_body(
        mb_cloth, s=s, skin=c_skin, torso=c_turq, sleeves=c_turq, legs=c_white_sh,
        boots="#7A5024", hands=c_skin, shoulder_w=0.208, chest_w=0.228,
        belt_color=c_gold, brow_color="#1E1612", brow_tilt_deg=6.0,
        include_ears=False, include_legs_mesh=False, curled_toes=True,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz, cz = g["z_head0"], g["z_chest"]

    # Royal trimmed dark desert prince goatee & mustache
    add_trimmed_beard(mb_cloth, g, "#1E1612", length=0.038, full_cheeks=False)

    # Jeweled White-and-Gold Royal Silk Turban w/ Emerald Brooch & White Plume!
    mb_cloth.add_loft([
        {"c": (0, 0.004 * s, hz + 0.144 * s), "rx": 0.118 * s, "ry": 0.128 * s, "n": 14, "w": hw},
        {"c": (0, 0.006 * s, hz + 0.198 * s), "rx": 0.162 * s, "ry": 0.172 * s, "n": 14, "w": hw},
        {"c": (0, 0.010 * s, hz + 0.264 * s), "rx": 0.164 * s, "ry": 0.174 * s, "n": 14, "w": hw},
        {"c": (0, 0.012 * s, hz + 0.318 * s), "rx": 0.120 * s, "ry": 0.128 * s, "n": 14, "w": hw},
        {"c": (0, 0.012 * s, hz + 0.354 * s), "rx": 0.056 * s, "ry": 0.064 * s, "n": 14, "w": hw},
    ], color=c_white, ring_colors=[c_white_sh, c_white, c_white, c_white_sh], cap_bottom=True, cap_top=True, smooth=True)
    # Interwoven golden silk turban bands!
    for sx in (-1.0, 1.0):
        mb_gold.add_limb([
            ((0.0,            -0.168 * s, hz + 0.208 * s), 0.024 * s, 0.022 * s, hw),
            ((sx * 0.154 * s, -0.052 * s, hz + 0.252 * s), 0.026 * s, 0.024 * s, hw),
            ((sx * 0.116 * s,  0.126 * s, hz + 0.272 * s), 0.022 * s, 0.020 * s, hw),
        ], color=c_gold, n_sides=8, smooth=True)
    mb_gold.add_lobe((0.0, -0.176 * s, hz + 0.236 * s), (0.042 * s, 0.022 * s, 0.054 * s), c_gold, hw, subdiv=2)
    mb_cloth.add_lobe((0.0, -0.192 * s, hz + 0.236 * s), (0.022 * s, 0.014 * s, 0.032 * s), c_emerald, hw, subdiv=2, ao_strength=0.05)
    # Tall regal egret feather plume
    mb_cloth.add_horn([
        ((0.0, -0.168 * s, hz + 0.278 * s), 0.020 * s, 0.012 * s, hw),
        ((0.0, -0.150 * s, hz + 0.390 * s), 0.028 * s, 0.014 * s, hw),
        ((0.0, -0.085 * s, hz + 0.485 * s), 0.004 * s, 0.004 * s, hw),
    ], color=c_white, tip_color=c_turq_hi, n_sides=6, weights=hw)

    # Flowing Floor-Grazing Turquoise & Gold Embroidered Palace Robes!
    mb_cloth.add_loft([
        {"c": (0, 0.0, 0.09 * s), "rx": 0.285 * s, "ry": 0.215 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.20, "Thigh_L": 0.40, "Thigh_R": 0.40}},
        {"c": (0, 0.0, 0.42 * s), "rx": 0.245 * s, "ry": 0.176 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.40, "Thigh_L": 0.30, "Thigh_R": 0.30}},
        {"c": (0, 0.0, 0.72 * s), "rx": 0.204 * s, "ry": 0.142 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.75, "Thigh_L": 0.125, "Thigh_R": 0.125}},
        {"c": (0, 0.0, 0.96 * s), "rx": 0.174 * s, "ry": 0.118 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.60, "Spine": 0.40}},
    ], color=c_turq, ring_colors=[c_turq_d, c_turq, c_turq_hi], cap_bottom=True, cap_top=True, smooth=True)
    # Broad Golden Hem Border, Vertical Embroidered Stole & Ornate Jeweled Golden Collar Necklace!
    mb_gold.add_loft([
        {"c": (0, 0.0, 0.08 * s), "rx": 0.290 * s, "ry": 0.220 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.20, "Thigh_L": 0.40, "Thigh_R": 0.40}},
        {"c": (0, 0.0, 0.16 * s), "rx": 0.282 * s, "ry": 0.212 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.25, "Thigh_L": 0.375, "Thigh_R": 0.375}},
    ], color=c_gold, cap_bottom=False, cap_top=False, smooth=True)
    mb_gold.add_box((0.0, -0.145 * s, 1.18 * s), (0.068 * s, 0.022 * s, 0.44 * s), color=c_gold, bevel=0.005 * s, weights=cw)
    mb_gold.add_loft([
        {"c": (0, 0.002 * s, cz + 0.15 * s), "rx": 0.172 * s, "ry": 0.132 * s, "n": 16, "w": cw},
        {"c": (0, 0.002 * s, cz + 0.22 * s), "rx": 0.120 * s, "ry": 0.104 * s, "n": 16, "w": {"Chest": 0.75, "Neck": 0.25}},
    ], color=c_gold, cap_bottom=True, cap_top=True, smooth=True)
    # Beaded royal palace necklace w/ inlaid emeralds & rubies around collar!
    for k in range(10):
        ang = -math.pi * 0.88 + (k / 9.0) * math.pi * 0.76
        px = math.cos(ang) * 0.156 * s
        py = math.sin(ang) * 0.132 * s
        mb_gold.add_lobe((px, py, cz + 0.155 * s), (0.016 * s, 0.014 * s, 0.018 * s), c_gold, cw, subdiv=1)
        if k % 2 == 1:
            mb_cloth.add_lobe((px * 1.06, py * 1.06, cz + 0.145 * s), (0.011 * s, 0.010 * s, 0.014 * s), c_emerald if (k % 4 == 1) else "#D82230", cw, subdiv=1, ao_strength=0.05)

    # Draped Turquoise-and-Gold Royal Shoulder Mantle & Gold Shoulder Medallions!
    mb_cloth.add_loft([
        {"c": (0, 0.008 * s, cz + 0.10 * s), "rx": 0.285 * s, "ry": 0.156 * s, "n": 16, "w": cw, "front_y": 0.82, "back_y": 1.18},
        {"c": (0, 0.006 * s, cz + 0.18 * s), "rx": 0.258 * s, "ry": 0.146 * s, "n": 16, "w": cw, "front_y": 0.85, "back_y": 1.15},
    ], color=c_turq_hi, ring_colors=[c_turq_d], cap_bottom=True, cap_top=True, smooth=True)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua = f"UpperArm_{side}"
        mb_gold.add_lobe((sx * 0.232 * s, -0.010 * s, cz + 0.182 * s), (0.048 * s, 0.052 * s, 0.028 * s), c_gold, {"Chest": 0.5, ua: 0.5}, subdiv=2)
        mb_cloth.add_lobe((sx * 0.244 * s, -0.018 * s, cz + 0.194 * s), (0.022 * s, 0.024 * s, 0.014 * s), c_emerald, {"Chest": 0.5, ua: 0.5}, subdiv=1, ao_strength=0.05)

    # Golden Silk Waist Sash w/ Hanging Tasseled Front & Hip Ends + Jeweled Clasp!
    mb_gold.add_loft([
        {"c": (0, 0.0, 0.91 * s), "rx": 0.192 * s, "ry": 0.134 * s, "n": 16, "w": {"Pelvis": 0.65, "Spine": 0.35}},
        {"c": (0, 0.0, 1.02 * s), "rx": 0.182 * s, "ry": 0.126 * s, "n": 16, "w": {"Spine": 1.0}},
    ], color=c_gold, cap_bottom=True, cap_top=True, smooth=True)
    mb_gold.add_lobe((0.0, -0.142 * s, 0.96 * s), (0.046 * s, 0.022 * s, 0.044 * s), c_gold, {"Spine": 1.0}, subdiv=2)
    mb_cloth.add_lobe((0.0, -0.158 * s, 0.96 * s), (0.024 * s, 0.014 * s, 0.024 * s), c_emerald, {"Spine": 1.0}, subdiv=1, ao_strength=0.05)
    mb_gold.add_wedge((0.0, -0.168 * s, 0.64 * s), (0.095 * s, 0.022 * s, 0.56 * s), taper_top=(0.82, 0.9), color=c_gold, weights={"Pelvis": 0.55, "Thigh_L": 0.225, "Thigh_R": 0.225}, rot_euler=(math.radians(-6), 0, 0), smooth=True)
    # Tuck side white-and-gold sash drapes gracefully against the turquoise robe skirt!
    for sx in (-1.0, 1.0):
        mb_cloth.add_wedge((sx * 0.126 * s, -0.152 * s, 0.68 * s), (0.048 * s, 0.018 * s, 0.44 * s), taper_top=(0.82, 0.85), color=c_white, weights={"Pelvis": 0.65, f"Thigh_{'L' if sx > 0 else 'R'}": 0.35}, rot_euler=(math.radians(-6), sx * math.radians(-2), sx * math.radians(-16)), smooth=True)
        mb_gold.add_lobe((sx * 0.132 * s, -0.158 * s, 0.45 * s), (0.022 * s, 0.018 * s, 0.034 * s), c_gold, {"Pelvis": 0.5, f"Thigh_{'L' if sx > 0 else 'R'}": 0.5}, subdiv=1)
    # Flared embroidered bell sleeves + golden royal wrist bangles!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        fa = f"Forearm_{side}"
        mb_cloth.add_loft([
            {"c": (sx * (g["sw"] + 0.036 * s), -0.020 * s, g["z_wri"] + 0.01 * s), "rx": 0.078 * s, "ry": 0.080 * s, "n": 12, "w": {fa: 1.0}},
            {"c": (sx * (g["sw"] + 0.028 * s),  0.008 * s, g["z_elb"] - 0.01 * s), "rx": 0.058 * s, "ry": 0.060 * s, "n": 12, "w": {fa: 1.0}},
        ], color=c_turq_hi, cap_bottom=True, cap_top=True, smooth=True)
        mb_gold.add_ring((sx * (g["sw"] + 0.036 * s), -0.020 * s, g["z_wri"] + 0.02 * s), 0.078 * s, 0.010 * s, color=c_gold, major_seg=12, minor_seg=6, weights={fa: 1.0})
        mb_gold.add_ring((sx * (g["sw"] + 0.035 * s), -0.020 * s, g["z_wri"] - 0.005 * s), 0.044 * s, 0.008 * s, color=c_gold, major_seg=10, minor_seg=5, weights={fa: 0.7, f"Hand_{side}": 0.3})

    # Ornate Gilded Al Kharid Royal Scroll in Weapon_R!
    def build_royal_scroll_body(m):
        m.add_loft([{"c": (0, 0, -0.14 * s), "rx": 0.028 * s, "ry": 0.028 * s, "n": 12}, {"c": (0, 0, 0.24 * s), "rx": 0.028 * s, "ry": 0.028 * s, "n": 12}], color=c_white, cap_bottom=True, cap_top=True, smooth=True)
        m.add_loft([{"c": (0, 0, 0.02 * s), "rx": 0.032 * s, "ry": 0.032 * s, "n": 12}, {"c": (0, 0, 0.06 * s), "rx": 0.032 * s, "ry": 0.032 * s, "n": 12}], color=c_turq, cap_bottom=False, cap_top=False, smooth=True)

    def build_royal_scroll_gold(m):
        for z_k in (-0.155 * s, 0.255 * s):
            m.add_lobe((0, 0, z_k), (0.034 * s, 0.034 * s, 0.024 * s), c_gold, subdiv=2)

    add_socket_attachment_to_mb(mb_cloth, arm_obj, "Weapon_R", build_royal_scroll_body)
    add_socket_attachment_to_mb(mb_gold, arm_obj, "Weapon_R", build_royal_scroll_gold)

    # Flowing Royal Turquoise & Gold Back Palace Drape (Cape_Back -> Cape_Mid -> Cape_Hem!)
    add_flowing_cape(mb_cloth, g, color=c_turq, inner_color=c_white, trim_color=c_gold, length_ratio=1.02, width_top=0.22, width_bot=0.38, flare_back=0.14)

    mb_cloth.finalize(make_hdos_material("HDOS_PrinceAli_Silk", pbr="matte"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_PrinceAli_Gold", pbr="gold"), arm_obj)

    author_character_4_clips(arm_obj, scale=s, stance="regal", attack_style="magic")
    out = NPC_OUT_DIR / "prince_ali.glb"
    export_glb(out)
    return out


# ==============================================================================
# 14. WISE OLD MAN (Iconic Draynor Wise Old Man: LEGENDARY BLUE PARTYHAT atop
#     white hair, gold spectacles, long flowing wise white beard, slate-blue
#     adventurer robes & iconic SARADOMIN STAFF!)
# ==============================================================================
def build_wise_old_man_glb():
    clear_scene()
    s = 1.005
    arm_obj = create_armature("WiseOldManRig", make_human_bone_defs(scale=s, shoulder_w=0.205, cape_chain=True))
    mb_cloth = HdosMeshBuilder("WiseOldMan_Robes")
    mb_gold = HdosMeshBuilder("WiseOldMan_Gold")
    mb_glow = HdosMeshBuilder("WiseOldMan_SaradominGem")

    c_skin = "#E2B696"
    c_white = "#F0F2F6"
    c_white_sh = "#C8CFD8"
    c_phat = "#1662DC"       # Unmistakable iconic OSRS BLUE PARTYHAT!
    c_phat_hi = "#3CA0FF"
    c_robe = "#3B5478"       # Iconic Draynor slate-blue adventurer robes!
    c_robe_d = "#263854"
    c_robe_hi = "#527098"
    c_gold = "#F2C236"
    c_wood = "#54341C"
    c_leather = "#462E1C"

    g = build_hdos_humanoid_body(
        mb_cloth, s=s, skin=c_skin, torso=c_robe, sleeves=c_robe, legs=c_robe_d,
        boots=c_leather, hands=c_skin, shoulder_w=0.205, chest_w=0.228,
        belt_color=c_leather, brow_color=c_white, brow_tilt_deg=-4.0,
        include_legs_mesh=False,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz, cz = g["z_head0"], g["z_chest"]

    # Iconic Round Gold-Rimmed Spectacles perched on nose bridge!
    for sx in (-1.0, 1.0):
        mb_gold.add_ring((sx * 0.036 * s, -0.116 * s, hz + 0.122 * s), 0.023 * s, 0.0052 * s, color=c_gold, major_seg=12, minor_seg=5, weights=hw, rot_euler=(math.radians(90), 0, 0))
        mb_gold.add_limb([
            ((sx * 0.059 * s, -0.112 * s, hz + 0.122 * s), 0.0035 * s, 0.0035 * s, hw),
            ((sx * 0.094 * s,  0.002 * s, hz + 0.122 * s), 0.0035 * s, 0.0035 * s, hw),
        ], color=c_gold, n_sides=5)
    mb_gold.add_box((0.0, -0.117 * s, hz + 0.124 * s), (0.030 * s, 0.007 * s, 0.007 * s), color=c_gold, weights=hw)

    # White Elder Hair (sweeping over temples & back of neck) + Long Flowing Wise White Beard!
    mb_cloth.add_loft([
        {"c": (0, 0.032 * s, hz + 0.055 * s), "rx": 0.098 * s, "ry": 0.094 * s, "n": 14, "w": hw, "front_y": 0.45, "back_y": 1.24},
        {"c": (0, 0.016 * s, hz + 0.145 * s), "rx": 0.104 * s, "ry": 0.112 * s, "n": 14, "w": hw, "front_y": 0.85, "back_y": 1.18},
        {"c": (0, 0.008 * s, hz + 0.212 * s), "rx": 0.096 * s, "ry": 0.108 * s, "n": 14, "w": hw},
        {"c": (0, 0.008 * s, hz + 0.246 * s), "rx": 0.058 * s, "ry": 0.068 * s, "n": 14, "w": hw},
    ], color=c_white, ring_colors=[c_white_sh, c_white, c_white], cap_bottom=True, cap_top=True, smooth=True)
    # Long Flowing Wise White Beard cascading to chest/waist + sweeping wise mustache!
    mb_cloth.add_loft([
        {"c": (0, -0.122 * s, hz - 0.34 * s), "rx": 0.024 * s, "ry": 0.020 * s, "n": 12, "w": {"Head": 0.20, "Chest": 0.80}},
        {"c": (0, -0.126 * s, hz - 0.20 * s), "rx": 0.062 * s, "ry": 0.044 * s, "n": 12, "w": {"Head": 0.45, "Chest": 0.55}},
        {"c": (0, -0.102 * s, hz - 0.06 * s), "rx": 0.088 * s, "ry": 0.066 * s, "n": 12, "w": {"Head": 0.80, "Chest": 0.20}, "front_y": 1.16},
        {"c": (0, -0.054 * s, hz + 0.058 * s), "rx": 0.094 * s, "ry": 0.076 * s, "n": 12, "w": hw, "front_y": 1.14},
    ], color=c_white, ring_colors=[c_white_sh, c_white, c_white], cap_bottom=True, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        mb_cloth.add_limb([
            ((0.0, -0.104 * s, hz + 0.068 * s), 0.018 * s, 0.015 * s, hw),
            ((sx * 0.054 * s, -0.102 * s, hz + 0.054 * s), 0.020 * s, 0.016 * s, hw),
            ((sx * 0.090 * s, -0.086 * s, hz + 0.020 * s), 0.010 * s, 0.010 * s, hw),
        ], color=c_white, n_sides=6, smooth=True)

    # LEGENDARY BLUE PARTYHAT (iconic OSRS crisp 6-point zigzag royal-blue paper crown!)
    n_peaks = 6
    n_pts = n_peaks * 2
    r_bot_x, r_bot_y = 0.102 * s, 0.112 * s
    r_top_x, r_top_y = 0.118 * s, 0.128 * s
    z_ph0 = hz + 0.202 * s
    z_ph_v = hz + 0.268 * s
    z_ph_p = hz + 0.348 * s
    tilt_m = Euler((math.radians(-6), math.radians(5), 0.0), "XYZ").to_matrix()
    piv = Vector((0.0, 0.004 * s, z_ph0))
    outer_bot, outer_top, inner_bot, inner_top = [], [], [], []
    for k in range(n_pts):
        ang = 2.0 * math.pi * k / n_pts
        ca, sa = math.cos(ang), math.sin(ang)
        z_t = (z_ph_p if k % 2 == 0 else z_ph_v) - z_ph0
        p_ob = tilt_m @ Vector((ca * r_bot_x, sa * r_bot_y, 0.0)) + piv
        p_ot = tilt_m @ Vector((ca * r_top_x, sa * r_top_y, z_t)) + piv
        p_ib = tilt_m @ Vector((ca * (r_bot_x - 0.012 * s), sa * (r_bot_y - 0.012 * s), 0.0)) + piv
        p_it = tilt_m @ Vector((ca * (r_top_x - 0.012 * s), sa * (r_top_y - 0.012 * s), z_t)) + piv
        outer_bot.append(mb_cloth._add_vert(p_ob, hw))
        outer_top.append(mb_cloth._add_vert(p_ot, hw))
        inner_bot.append(mb_cloth._add_vert(p_ib, hw))
        inner_top.append(mb_cloth._add_vert(p_it, hw))
    ph_faces = []
    for k in range(n_pts):
        nk = (k + 1) % n_pts
        col_f = c_phat_hi if k % 2 == 0 else c_phat
        for quad, fc in (
            ([outer_bot[k], outer_bot[nk], outer_top[nk], outer_top[k]], col_f),
            ([inner_bot[nk], inner_bot[k], inner_top[k], inner_top[nk]], shade_srgb(c_phat, 0.72)),
            ([outer_top[k], outer_top[nk], inner_top[nk], inner_top[k]], c_phat_hi),
            ([inner_bot[k], inner_bot[nk], outer_bot[nk], outer_bot[k]], c_phat),
        ):
            f = mb_cloth._add_face(quad, fc, 0.45, smooth=False)
            if f:
                ph_faces.append(f)
    mb_cloth._ensure_outward(ph_faces, Vector((0, 0.004 * s, hz + 0.25 * s)))

    # Slate-Blue Adventurer Robes (full skirt + layered shoulder mantle + leather belt & pouch!)
    mb_cloth.add_loft([
        {"c": (0, 0.0, 0.08 * s), "rx": 0.278 * s, "ry": 0.205 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.20, "Thigh_L": 0.40, "Thigh_R": 0.40}},
        {"c": (0, 0.0, 0.44 * s), "rx": 0.236 * s, "ry": 0.168 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.45, "Thigh_L": 0.275, "Thigh_R": 0.275}},
        {"c": (0, 0.0, 0.78 * s), "rx": 0.196 * s, "ry": 0.136 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.85, "Spine": 0.15}},
        {"c": (0, 0.0, 0.98 * s), "rx": 0.172 * s, "ry": 0.118 * s, "n": 16, "rot": math.pi / 16, "w": {"Spine": 1.0}},
    ], color=c_robe, ring_colors=[c_robe_d, c_robe, c_robe_hi], cap_bottom=True, cap_top=True, smooth=True)
    # Layered shoulder mantle + gold clasps + flared wizard cuffs + spellbook pouch & Saradomin collar!
    mb_cloth.add_loft([
        {"c": (0, 0.006 * s, cz + 0.10 * s), "rx": 0.275 * s, "ry": 0.150 * s, "n": 14, "w": cw},
        {"c": (0, 0.004 * s, cz + 0.19 * s), "rx": 0.240 * s, "ry": 0.136 * s, "n": 14, "w": cw},
        {"c": (0, 0.002 * s, cz + 0.24 * s), "rx": 0.128 * s, "ry": 0.104 * s, "n": 14, "w": {"Chest": 0.7, "Neck": 0.3}},
    ], color=c_robe_hi, ring_colors=[c_robe_d, c_robe_hi], cap_bottom=True, cap_top=True, smooth=True)
    # Layered elder beard side locks for lush Dumbledore/Merlin silhouette
    for sx in (-1.0, 1.0):
        mb_cloth.add_limb([
            ((sx * 0.056 * s, -0.088 * s, hz - 0.02 * s), 0.026 * s, 0.022 * s, {"Head": 0.75, "Chest": 0.25}),
            ((sx * 0.050 * s, -0.118 * s, hz - 0.17 * s), 0.022 * s, 0.018 * s, {"Head": 0.40, "Chest": 0.60}),
            ((sx * 0.034 * s, -0.120 * s, hz - 0.30 * s), 0.010 * s, 0.010 * s, {"Head": 0.15, "Chest": 0.85}),
        ], color=c_white_sh, n_sides=8, smooth=True)
        mb_gold.add_lobe((sx * 0.145 * s, -0.095 * s, cz + 0.185 * s), (0.024 * s, 0.016 * s, 0.024 * s), c_gold, cw, subdiv=2)
    # Golden robe hem embroidery & belt buckle + leather adventurer spellbook + scroll at hips!
    mb_gold.add_loft([
        {"c": (0, 0.0, 0.075 * s), "rx": 0.282 * s, "ry": 0.209 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.20, "Thigh_L": 0.40, "Thigh_R": 0.40}},
        {"c": (0, 0.0, 0.135 * s), "rx": 0.274 * s, "ry": 0.202 * s, "n": 16, "rot": math.pi / 16, "w": {"Pelvis": 0.25, "Thigh_L": 0.375, "Thigh_R": 0.375}},
    ], color=c_gold, cap_bottom=False, cap_top=False, smooth=True)
    mb_gold.add_box((0.0, -0.132 * s, 0.98 * s), (0.064 * s, 0.024 * s, 0.056 * s), color=c_gold, bevel=0.005 * s, weights={"Spine": 1.0})
    mb_cloth.add_box((0.188 * s, -0.02 * s, 0.84 * s), (0.058 * s, 0.102 * s, 0.132 * s), color="#5C261A", bevel=0.008 * s, weights={"Pelvis": 1.0})
    mb_gold.add_box((0.214 * s, -0.02 * s, 0.84 * s), (0.014 * s, 0.072 * s, 0.092 * s), color=c_gold, bevel=0.003 * s, weights={"Pelvis": 1.0})
    mb_cloth.add_loft([
        {"c": (-0.185 * s, -0.01 * s, 0.80 * s), "rx": 0.024 * s, "ry": 0.024 * s, "n": 10, "w": {"Pelvis": 1.0}},
        {"c": (-0.185 * s, -0.01 * s, 0.98 * s), "rx": 0.024 * s, "ry": 0.024 * s, "n": 10, "w": {"Pelvis": 1.0}},
    ], color="#F2E6C8", cap_bottom=True, cap_top=True, smooth=True)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        fa = f"Forearm_{side}"
        mb_cloth.add_loft([
            {"c": (sx * (g["sw"] + 0.036 * s), -0.020 * s, g["z_wri"] + 0.01 * s), "rx": 0.072 * s, "ry": 0.074 * s, "n": 10, "w": {fa: 1.0}},
            {"c": (sx * (g["sw"] + 0.028 * s),  0.008 * s, g["z_elb"] - 0.01 * s), "rx": 0.056 * s, "ry": 0.058 * s, "n": 10, "w": {fa: 1.0}},
        ], color=c_robe, cap_bottom=True, cap_top=True, smooth=True)
        mb_gold.add_ring((sx * (g["sw"] + 0.036 * s), -0.020 * s, g["z_wri"] + 0.02 * s), 0.072 * s, 0.009 * s, color=c_gold, major_seg=10, minor_seg=5, weights={fa: 1.0})

    # Flowing Slate-Blue Adventurer Cape (Cape_Back -> Cape_Mid -> Cape_Hem!)
    add_flowing_cape(mb_cloth, g, color=c_robe_d, inner_color="#1D2B42", trim_color=c_gold, length_ratio=0.98, width_top=0.22, width_bot=0.35)

    # ICONIC SARADOMIN STAFF in Weapon_R (tall oak staff + sapphire grip + golden 4-point Saradomin star + glowing sky-blue crystal!)
    def build_sara_shaft(m):
        m.add_loft([
            {"c": (0, 0, -0.34 * s), "rx": 0.020 * s, "ry": 0.020 * s, "n": 10},
            {"c": (0, 0,  0.08 * s), "rx": 0.023 * s, "ry": 0.023 * s, "n": 10},
            {"c": (0, 0,  0.96 * s), "rx": 0.021 * s, "ry": 0.021 * s, "n": 10},
        ], color=c_wood, ring_colors=[c_wood, c_phat], cap_bottom=True, cap_top=True, smooth=True)

    def build_sara_star(m):
        # Golden collar + iconic four-pointed Saradomin Star!
        m.add_loft([
            {"c": (0, 0, 0.90 * s), "rx": 0.030 * s, "ry": 0.030 * s, "n": 10},
            {"c": (0, 0, 0.99 * s), "rx": 0.044 * s, "ry": 0.044 * s, "n": 10},
        ], color=c_gold, cap_bottom=True, cap_top=True, smooth=True)
        # 4 pointed star arms (+Z, -Z, +Y, -Y)
        m.add_cone((0, 0, 1.12 * s), 0.044 * s, 0.003 * s, 0.175 * s, color=c_gold, n_sides=4, smooth=False)
        m.add_cone((0, 0, 1.12 * s), 0.044 * s, 0.003 * s, 0.135 * s, color=c_gold, n_sides=4, rot_euler=(math.radians(180), 0, 0), smooth=False)
        for sy in (-1.0, 1.0):
            m.add_cone((0, 0, 1.12 * s), 0.040 * s, 0.003 * s, 0.155 * s, color=c_gold, n_sides=4, rot_euler=(sy * math.radians(90), 0, 0), smooth=False)
        # Outer halo ring framing the star
        m.add_ring((0, 0, 1.12 * s), 0.112 * s, 0.012 * s, color=c_gold, major_seg=14, minor_seg=6, rot_euler=(0, math.radians(90), 0))
        m.add_lobe((0, 0, -0.35 * s), (0.025 * s, 0.025 * s, 0.028 * s), c_gold, subdiv=1)

    def build_sara_gem(m):
        m.add_lobe((0, 0, 1.12 * s), (0.040 * s, 0.046 * s, 0.046 * s), "#68D8FF", subdiv=2, ao_strength=0.02)

    add_socket_attachment_to_mb(mb_cloth, arm_obj, "Weapon_R", build_sara_shaft)
    add_socket_attachment_to_mb(mb_gold, arm_obj, "Weapon_R", build_sara_star)
    add_socket_attachment_to_mb(mb_glow, arm_obj, "Weapon_R", build_sara_gem)

    mb_cloth.finalize(make_hdos_material("HDOS_WiseOldMan_Robes", pbr="matte"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_WiseOldMan_Gold", pbr="gold"), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_WiseOldMan_Glow", pbr="emissive", emissive_hex="#68D8FF", emissive_strength=1.75), arm_obj)

    author_character_4_clips(arm_obj, scale=s, stance="regal", attack_style="magic")
    out = NPC_OUT_DIR / "wise_old_man.glb"
    export_glb(out)
    return out


# ==============================================================================
# 15. DWARF (Iconic stout broad-shouldered Dwarven Mine craftsman ~1.28m tall:
#     thick braided beard reaching waist, horned bronze-trimmed mining helm,
#     leather smithing apron & heavy war-pickaxe!)
# ==============================================================================
def build_dwarf_glb():
    clear_scene()
    # Stout wide heroic dwarf proportions (~1.28m to top of mining helm!)
    s = 0.815
    arm_obj = create_armature(
        "DwarfRig",
        make_human_bone_defs(
            scale=s, shoulder_w=0.315, hip_x=0.138, hunch_y=-0.012,
            leg_ratio=0.70, torso_ratio=0.93, cape_chain=True,
        ),
    )
    mb_body = HdosMeshBuilder("Dwarf_Body")
    mb_iron = HdosMeshBuilder("Dwarf_Iron")
    mb_bronze = HdosMeshBuilder("Dwarf_Bronze")

    c_skin = "#DFA27C"
    c_tunic = "#4A5844"
    c_apron = "#5C3A1E"
    c_apron_d = "#3D2612"
    c_pants = "#4A3F36"
    c_boots = "#2C2016"
    c_beard = "#BE5C1E"
    c_beard_hi = "#DC7A32"
    c_beard_d = "#7E380E"
    c_iron = "#8892A0"
    c_iron_d = "#565E6A"
    c_bronze = "#D69B3A"
    c_horn = "#EDE4CA"
    c_wood = "#6E4A26"

    g = build_hdos_humanoid_body(
        mb_body, s=s, skin=c_skin, torso=c_tunic, sleeves=c_tunic, legs=c_pants,
        boots=c_boots, hands=c_skin,
        shoulder_w=0.315, hip_w=0.228, waist_w=0.228, chest_w=0.318,
        arm_r=1.34, leg_r=1.30, hip_x=0.138, hunch_y=-0.012,
        leg_ratio=0.70, torso_ratio=0.93, head_scale=1.18,
        belt_color=c_apron_d, brow_color=c_beard_d, brow_tilt_deg=11.0,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz, hs, hy_h = g["z_head0"], g["hs"], g["hy_h"]

    # Bulbous ruddy dwarven nose & bushy orange-brown brows
    mb_body.add_lobe((0.0, hy_h - 0.118 * hs, hz + 0.086 * hs), (0.032 * hs, 0.030 * hs, 0.026 * hs), shade_srgb(c_skin, 0.92), hw, subdiv=2)
    for sx in (-1.0, 1.0):
        mb_body.add_wedge((sx * 0.038 * hs, hy_h - 0.108 * hs, hz + 0.142 * hs), (0.048 * hs, 0.026 * hs, 0.020 * hs), color=c_beard_hi, weights=hw, rot_euler=(0, sx * math.radians(10), 0), smooth=True)

    # THICK TRIPLE-BRAIDED ORANGE-BROWN DWARVEN BEARD REACHING WAIST + BRONZE BEARD RINGS!
    # Upper cheek/chin beard volume
    mb_body.add_loft([
        {"c": (0, hy_h - 0.096 * hs, hz - 0.06 * hs), "rx": 0.106 * hs, "ry": 0.076 * hs, "n": 12, "w": {"Head": 0.75, "Chest": 0.25}},
        {"c": (0, hy_h - 0.078 * hs, hz + 0.01 * hs), "rx": 0.122 * hs, "ry": 0.088 * hs, "n": 12, "w": hw, "front_y": 1.18},
        {"c": (0, hy_h - 0.044 * hs, hz + 0.072 * hs), "rx": 0.116 * hs, "ry": 0.088 * hs, "n": 12, "w": hw, "front_y": 1.15},
    ], color=c_beard, ring_colors=[c_beard_d, c_beard_hi], cap_bottom=True, cap_top=True, smooth=True)
    # Thick central main dwarven beard braid + chunky bronze band!
    mb_body.add_limb([
        ((0.0, hy_h - 0.112 * hs, hz - 0.03 * hs), 0.052 * hs, 0.044 * hs, {"Head": 0.70, "Chest": 0.30}),
        ((0.0, hy_h - 0.138 * hs, hz - 0.15 * hs), 0.048 * hs, 0.040 * hs, {"Head": 0.45, "Chest": 0.55}),
        ((0.0, hy_h - 0.144 * hs, hz - 0.29 * hs), 0.042 * hs, 0.034 * hs, {"Head": 0.25, "Chest": 0.75}),
        ((0.0, hy_h - 0.142 * hs, hz - 0.42 * hs), 0.018 * hs, 0.016 * hs, {"Head": 0.10, "Chest": 0.90}),
    ], color=c_beard, ring_colors=[c_beard_hi, c_beard_d, c_beard], n_sides=8, smooth=True)
    mb_bronze.add_ring((0.0, hy_h - 0.144 * hs, hz - 0.26 * hs), 0.046 * hs, 0.011 * hs, color=c_bronze, major_seg=10, minor_seg=5, weights={"Head": 0.3, "Chest": 0.7})
    mb_bronze.add_ring((0.0, hy_h - 0.142 * hs, hz - 0.35 * hs), 0.036 * hs, 0.010 * hs, color=c_bronze, major_seg=10, minor_seg=5, weights={"Head": 0.2, "Chest": 0.8})
    # Twin separated outer braided plaits + bronze rings + sweeping dwarven mustache!
    for sx in (-1.0, 1.0):
        mb_body.add_limb([
            ((0.0, hy_h - 0.118 * hs, hz + 0.068 * hs), 0.028 * hs, 0.024 * hs, hw),
            ((sx * 0.068 * hs, hy_h - 0.120 * hs, hz + 0.054 * hs), 0.030 * hs, 0.024 * hs, hw),
            ((sx * 0.118 * hs, hy_h - 0.098 * hs, hz + 0.024 * hs), 0.016 * hs, 0.016 * hs, hw),
        ], color=c_beard_hi, n_sides=8, smooth=True)
        mb_body.add_limb([
            ((sx * 0.068 * hs, hy_h - 0.106 * hs, hz - 0.05 * hs), 0.032 * hs, 0.028 * hs, {"Head": 0.65, "Chest": 0.35}),
            ((sx * 0.086 * hs, hy_h - 0.128 * hs, hz - 0.20 * hs), 0.028 * hs, 0.024 * hs, {"Head": 0.35, "Chest": 0.65}),
            ((sx * 0.080 * hs, hy_h - 0.132 * hs, hz - 0.35 * hs), 0.014 * hs, 0.014 * hs, {"Head": 0.15, "Chest": 0.85}),
        ], color=c_beard_d, ring_colors=[c_beard_hi, c_beard_d], n_sides=8, smooth=True)
        mb_bronze.add_ring((sx * 0.085 * hs, hy_h - 0.130 * hs, hz - 0.24 * hs), 0.029 * hs, 0.008 * hs, color=c_bronze, major_seg=10, minor_seg=5, weights={"Head": 0.3, "Chest": 0.7})

    # HORNED BRONZE-TRIMMED MINING HELM!
    mb_iron.add_loft([
        {"c": (0, hy_h + 0.002 * hs, hz + 0.144 * hs), "rx": 0.116 * hs, "ry": 0.124 * hs, "n": 14, "w": hw},
        {"c": (0, hy_h + 0.002 * hs, hz + 0.178 * hs), "rx": 0.124 * hs, "ry": 0.132 * hs, "n": 14, "w": hw},
        {"c": (0, hy_h + 0.004 * hs, hz + 0.238 * hs), "rx": 0.104 * hs, "ry": 0.114 * hs, "n": 14, "w": hw},
        {"c": (0, hy_h + 0.006 * hs, hz + 0.284 * hs), "rx": 0.048 * hs, "ry": 0.058 * hs, "n": 14, "w": hw},
    ], color=c_iron, ring_colors=[c_iron_d, c_iron, c_iron], cap_bottom=True, cap_top=True, smooth=True)
    # Bronze brow band, crest ridge, noseguard, cheek plates & stout curved dwarven helm horns!
    mb_bronze.add_ring((0, hy_h + 0.002 * hs, hz + 0.160 * hs), 0.124 * hs, 0.012 * hs, color=c_bronze, major_seg=14, minor_seg=6, weights=hw)
    mb_bronze.add_wedge((0.0, hy_h + 0.004 * hs, hz + 0.280 * hs), (0.028 * hs, 0.21 * hs, 0.038 * hs), taper_top=(0.55, 0.78), color=c_bronze, weights=hw, smooth=False)
    mb_bronze.add_box((0.0, hy_h - 0.128 * hs, hz + 0.120 * hs), (0.024 * hs, 0.022 * hs, 0.088 * hs), color=c_bronze, bevel=0.004 * hs, weights=hw)
    for sx in (-1.0, 1.0):
        mb_iron.add_wedge((sx * 0.110 * hs, hy_h - 0.006 * hs, hz + 0.095 * hs), (0.026 * hs, 0.082 * hs, 0.112 * hs), color=c_iron, weights=hw, smooth=True)
        mb_body.add_horn([
            ((sx * 0.110 * hs, hy_h - 0.004 * hs, hz + 0.195 * hs), 0.032 * hs, 0.032 * hs, hw),
            ((sx * 0.198 * hs, hy_h - 0.016 * hs, hz + 0.232 * hs), 0.024 * hs, 0.024 * hs, hw),
            ((sx * 0.236 * hs, hy_h - 0.044 * hs, hz + 0.305 * hs), 0.004 * hs, 0.004 * hs, hw),
        ], color=c_horn, tip_color="#3E3224", n_sides=8, weights=hw)

    # Heavy Leather Smithing Apron + Crossed Suspenders + Brass Buckle + Ore Pouch + Iron Boot Caps!
    mb_body.add_thick_sheet([
        ((-0.20 * s, -0.140 * s, 0.28 * s), {"Pelvis": 0.45, "Thigh_R": 0.55}),
        (( 0.20 * s, -0.140 * s, 0.28 * s), {"Pelvis": 0.45, "Thigh_L": 0.55}),
        (( 0.21 * s, -0.128 * s, g["z_spine"]), {"Spine": 1.0}),
        (( 0.17 * s, -0.136 * s, g["z_chest"] + 0.14 * s), cw),
        ((-0.17 * s, -0.136 * s, g["z_chest"] + 0.14 * s), cw),
        ((-0.21 * s, -0.128 * s, g["z_spine"]), {"Spine": 1.0}),
    ], thickness=0.022 * s, normal_hint=(0, -1, 0), color_front=c_apron, color_back=c_apron_d, smooth=True)
    # Apron waist tie + crossed back leather straps + bronze buckle + ore pouch + iron boot toe caps
    for sx in (-1.0, 1.0):
        mb_body.add_limb([
            ((sx * 0.15 * s, -0.115 * s, g["z_chest"] + 0.14 * s), 0.022 * s, 0.014 * s, cw),
            ((sx * 0.16 * s,  0.040 * s, g["z_chest"] + 0.21 * s), 0.022 * s, 0.014 * s, cw),
            ((-sx * 0.14 * s, 0.125 * s, g["z_spine"]),            0.022 * s, 0.014 * s, {"Spine": 1.0}),
        ], color=c_apron_d, n_sides=6, smooth=True)
    mb_bronze.add_box((0.0, -0.156 * s, g["z_spine"]), (0.098 * s, 0.034 * s, 0.074 * s), color=c_bronze, bevel=0.008 * s, weights={"Spine": 1.0})
    mb_body.add_box((0.24 * s, -0.02 * s, g["z_hip"] + 0.05 * s), (0.075 * s, 0.095 * s, 0.110 * s), color=c_apron_d, bevel=0.012 * s, weights={"Pelvis": 1.0})
    # Compact leather ore backpack on dwarf's back
    mb_body.add_box((0.0, 0.175 * s, g["z_chest"] + 0.02 * s), (0.28 * s, 0.13 * s, 0.28 * s), color=c_apron, bevel=0.024 * s, weights=cw)
    mb_bronze.add_box((0.0, 0.242 * s, g["z_chest"] + 0.06 * s), (0.064 * s, 0.024 * s, 0.052 * s), color=c_bronze, bevel=0.005 * s, weights=cw)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        mb_iron.add_lobe((sx * g["hx"], -0.155 * s, 0.044 * s), (0.062 * s, 0.066 * s, 0.040 * s), c_iron_d, {f"Foot_{side}": 1.0}, subdiv=2)

    # Heavy Dwarven War-Pickaxe in Weapon_R!
    def build_pick_haft(m):
        m.add_loft([
            {"c": (0, 0, -0.22 * s), "rx": 0.028 * s, "ry": 0.032 * s, "n": 10},
            {"c": (0, 0,  0.80 * s), "rx": 0.032 * s, "ry": 0.036 * s, "n": 10},
        ], color=c_wood, cap_bottom=True, cap_top=True, smooth=True)

    def build_pick_head(m):
        # Sharp curved mining pick spike (-Y) + broad dwarven war-hammer/chisel fluke (+Y)
        m.add_limb([
            ((0, -0.38 * s, 0.56 * s), 0.008 * s, 0.008 * s, None),
            ((0, -0.20 * s, 0.70 * s), 0.030 * s, 0.034 * s, None),
            ((0,  0.00 * s, 0.76 * s), 0.048 * s, 0.050 * s, None),
            ((0,  0.19 * s, 0.72 * s), 0.040 * s, 0.042 * s, None),
            ((0,  0.30 * s, 0.64 * s), 0.022 * s, 0.036 * s, None),
        ], color=c_iron, n_sides=6, smooth=False)
        m.add_cone((0, 0, 0.80 * s), 0.030 * s, 0.003 * s, 0.14 * s, color="#B2BCC8", n_sides=4, smooth=False)

    def build_pick_collar(m):
        m.add_loft([
            {"c": (0, 0, 0.64 * s), "rx": 0.040 * s, "ry": 0.044 * s, "n": 10},
            {"c": (0, 0, 0.72 * s), "rx": 0.040 * s, "ry": 0.044 * s, "n": 10},
        ], color=c_bronze, cap_bottom=True, cap_top=True, smooth=True)
        m.add_lobe((0, 0, -0.23 * s), (0.036 * s, 0.036 * s, 0.036 * s), c_bronze, subdiv=1)

    add_socket_attachment_to_mb(mb_body, arm_obj, "Weapon_R", build_pick_haft)
    add_socket_attachment_to_mb(mb_iron, arm_obj, "Weapon_R", build_pick_head)
    add_socket_attachment_to_mb(mb_bronze, arm_obj, "Weapon_R", build_pick_collar)

    mb_body.finalize(make_hdos_material("HDOS_Dwarf_Body", pbr="matte"), arm_obj)
    mb_iron.finalize(make_hdos_material("HDOS_Dwarf_Iron", pbr="metal"), arm_obj)
    mb_bronze.finalize(make_hdos_material("HDOS_Dwarf_Bronze", pbr="gold"), arm_obj)

    author_character_4_clips(arm_obj, scale=s, stance="stout", attack_style="crush", heavy=True)
    out = NPC_OUT_DIR / "dwarf.glb"
    export_glb(out)
    return out


# ==============================================================================
# 16. LEPRECHAUN (Shamus the Leprechaun: nimble petite ~1.08m fairy-folk w/
#     tall emerald buckled top hat, bright orange chin-beard, tailored green
#     waistcoat w/ gold buttons & buckled fairy shoes!)
# ==============================================================================
def build_leprechaun_glb():
    clear_scene()
    # Nimble petite ~1.08m total height including tall emerald top hat!
    s = 0.562
    arm_obj = create_armature(
        "LeprechaunRig",
        make_human_bone_defs(scale=s, shoulder_w=0.22, hip_x=0.105, leg_ratio=0.88, torso_ratio=0.92, cape_chain=True),
    )
    mb_cloth = HdosMeshBuilder("Leprechaun_Cloth")
    mb_gold = HdosMeshBuilder("Leprechaun_Gold")

    c_skin = "#F0BA96"
    c_emerald = "#1C9640"
    c_emerald_hi = "#2CB854"
    c_emerald_d = "#0C481E"
    c_cream = "#F4EEE0"
    c_orange = "#E86818"
    c_orange_hi = "#FF862A"
    c_orange_d = "#B0460E"
    c_gold = "#F6C832"
    c_shoe = "#1A181C"
    c_belt = "#3C2614"

    def striped_stockings_fn(fc, ri, i, n):
        # Emerald breeches above knee, cream-and-emerald striped stockings below knee!
        if fc.z > g_z_knee_ref:
            return c_emerald_d
        band = int(fc.z / (0.032 * s))
        return c_cream if (band % 2 == 0) else c_emerald_hi

    g_z_knee_ref = 0.46 * s * 0.88
    g = build_hdos_humanoid_body(
        mb_cloth, s=s, skin=c_skin, torso=c_emerald, sleeves=c_emerald, legs=c_emerald_d,
        boots=c_shoe, hands=c_skin, shoulder_w=0.22, chest_w=0.238, arm_r=1.04, leg_r=1.02,
        hip_x=0.105, leg_ratio=0.88, torso_ratio=0.92, head_scale=1.28,
        pointed_ears=True, belt_color=c_belt, boot_cuff=False,
        eye_color="#165824", brow_color=c_orange_d, brow_tilt_deg=-6.0, lip_color="#A85A50",
        legs_color_fn=striped_stockings_fn,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz, hs, cz = g["z_head0"], g["hs"], g["z_chest"]

    # Rosy cheeky fairy cheeks + bright orange curly side hair!
    for sx in (-1.0, 1.0):
        mb_cloth.add_lobe((sx * 0.056 * hs, -0.078 * hs, hz + 0.088 * hs), (0.018 * hs, 0.012 * hs, 0.014 * hs), "#E89280", hw, subdiv=1)
        mb_cloth.add_lobe((sx * 0.086 * hs,  0.016 * hs, hz + 0.140 * hs), (0.032 * hs, 0.042 * hs, 0.040 * hs), c_orange, hw, subdiv=2)
    mb_cloth.add_lobe((0.0, 0.076 * hs, hz + 0.135 * hs), (0.088 * hs, 0.044 * hs, 0.056 * hs), c_orange_d, hw, subdiv=2)

    # ICONIC BRIGHT ORANGE LEPRECHAUN CHIN-BEARD (framing jaw & chin, leaving cheeky grin visible!)
    chin_pts = [
        ((-0.082 * hs, -0.018 * hs, hz + 0.095 * hs), 0.024 * hs, 0.022 * hs, hw),
        ((-0.072 * hs, -0.058 * hs, hz + 0.032 * hs), 0.032 * hs, 0.028 * hs, hw),
        ((-0.038 * hs, -0.084 * hs, hz - 0.014 * hs), 0.036 * hs, 0.030 * hs, hw),
        (( 0.000 * hs, -0.092 * hs, hz - 0.034 * hs), 0.040 * hs, 0.032 * hs, hw),
        (( 0.038 * hs, -0.084 * hs, hz - 0.014 * hs), 0.036 * hs, 0.030 * hs, hw),
        (( 0.072 * hs, -0.058 * hs, hz + 0.032 * hs), 0.032 * hs, 0.028 * hs, hw),
        (( 0.082 * hs, -0.018 * hs, hz + 0.095 * hs), 0.024 * hs, 0.022 * hs, hw),
    ]
    mb_cloth.add_limb(chin_pts, color=c_orange, ring_colors=[c_orange_d, c_orange, c_orange_hi, c_orange_hi, c_orange, c_orange_d], n_sides=8, smooth=True)
    # Feathery chin-beard tufts below chin
    for sx in (-0.042, 0.0, 0.042):
        mb_cloth.add_fur_tuft((sx * hs, -0.088 * hs, hz - 0.020 * hs), direction=(sx * 0.4, -0.2, -1.0), length=0.075 * hs, width=0.048 * hs, color=c_orange_hi, tip_color=c_orange_d, weights=hw)

    # TALL EMERALD BUCKLED TOP HAT w/ Golden Square Buckle & Clover Leaf!
    hat_tilt = (math.radians(-6), math.radians(-5), 0.0)
    hat_rmat = Euler(hat_tilt, "XYZ").to_matrix()
    hat_o = Vector((0.0, 0.004 * hs, hz + 0.175 * hs))

    def _tophat_ring(rx, ry, dz, n=16, curl=0.0):
        pts = []
        for i in range(n):
            a = 2.0 * math.pi * i / n
            ca, sa = math.cos(a), math.sin(a)
            pts.append(hat_rmat @ Vector((ca * rx, sa * ry, dz + curl * (ca * ca))) + hat_o)
        return (pts, hw)

    mb_cloth.add_loft([
        _tophat_ring(0.188 * hs, 0.198 * hs, -0.008 * hs, curl=0.020 * hs),
        _tophat_ring(0.188 * hs, 0.198 * hs,  0.010 * hs, curl=0.020 * hs),
        _tophat_ring(0.104 * hs, 0.112 * hs,  0.014 * hs),
        _tophat_ring(0.102 * hs, 0.110 * hs,  0.070 * hs),
        _tophat_ring(0.122 * hs, 0.130 * hs,  0.228 * hs),  # Iconic tall flared top hat crown!
        _tophat_ring(0.130 * hs, 0.138 * hs,  0.258 * hs),
    ], color=c_emerald, ring_colors=[c_emerald_d, c_emerald, "#102818", c_emerald_hi, c_emerald], cap_bottom=True, cap_top=True, smooth=True)
    # Gleaming Gold Square Hat Buckle + Tiny Four-Leaf Clover tucked in band!
    mb_gold.add_box(hat_rmat @ Vector((0.0, -0.115 * hs, 0.044 * hs)) + hat_o, (0.068 * hs, 0.022 * hs, 0.056 * hs), color=c_gold, bevel=0.006 * hs, weights=hw, rot_euler=hat_tilt)
    mb_cloth.add_box(hat_rmat @ Vector((0.0, -0.125 * hs, 0.044 * hs)) + hat_o, (0.036 * hs, 0.014 * hs, 0.028 * hs), color="#102818", weights=hw, rot_euler=hat_tilt)
    for ang_c in (0.0, 2.1, 4.2):
        mb_cloth.add_lobe(hat_rmat @ Vector((0.098 * hs + math.cos(ang_c) * 0.016 * hs, -0.064 * hs, 0.072 * hs + math.sin(ang_c) * 0.016 * hs)) + hat_o, (0.018 * hs, 0.010 * hs, 0.018 * hs), "#32CC52", hw, subdiv=1)

    # Tailored Green Waistcoat w/ Cream Shirt Collar, Bowtie, Gold Buttons & Jaunty Coat Tails!
    mb_cloth.add_wedge((0.0, -0.115 * s, cz + 0.15 * s), (0.110 * s, 0.028 * s, 0.14 * s), taper_top=(0.8, 0.8), color=c_cream, weights=cw, smooth=True)
    mb_cloth.add_lobe((0.0, -0.132 * s, cz + 0.19 * s), (0.052 * s, 0.018 * s, 0.026 * s), c_emerald_d, cw, subdiv=1)
    # Tailored waistcoat lapels + double row of gleaming golden buttons!
    for sx in (-1.0, 1.0):
        mb_cloth.add_wedge((sx * 0.072 * s, -0.126 * s, cz + 0.08 * s), (0.056 * s, 0.024 * s, 0.24 * s), taper_top=(1.05, 0.9), color=c_emerald_hi, weights=cw, rot_euler=(0, sx * math.radians(14), 0), smooth=False)
        for bz in (cz - 0.12 * s, cz - 0.03 * s, cz + 0.06 * s):
            mb_gold.add_lobe((sx * 0.052 * s, -0.136 * s, bz), (0.016 * s, 0.012 * s, 0.016 * s), c_gold, cw, subdiv=1)
    # Gold belt buckle + gold coin pouch on left hip!
    mb_gold.add_box((0.0, -0.126 * s, g["z_spine"]), (0.076 * s, 0.028 * s, 0.062 * s), color=c_gold, bevel=0.006 * s, weights={"Spine": 1.0})
    mb_cloth.add_lobe((0.185 * s, -0.02 * s, g["z_hip"] + 0.02 * s), (0.058 * s, 0.064 * s, 0.072 * s), c_belt, {"Pelvis": 1.0}, subdiv=2)
    mb_gold.add_ring((0.185 * s, -0.02 * s, g["z_hip"] + 0.075 * s), 0.036 * s, 0.009 * s, color=c_gold, major_seg=10, minor_seg=5, weights={"Pelvis": 1.0})

    # Jaunty Split Green Leprechaun Coat Tails (skinned to Cape_Back -> Cape_Mid -> Cape_Hem!)
    add_flowing_cape(mb_cloth, g, color=c_emerald, inner_color=c_emerald_d, trim_color=c_gold, length_ratio=0.68, width_top=0.19, width_bot=0.28, flare_back=0.14)

    # Gleaming Golden Shoe Buckles on Black Fairy Shoes!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        mb_gold.add_box((sx * g["hx"], -0.105 * s, 0.062 * s), (0.062 * s, 0.028 * s, 0.042 * s), color=c_gold, bevel=0.005 * s, weights={f"Foot_{side}": 1.0})

    mb_cloth.finalize(make_hdos_material("HDOS_Leprechaun_Cloth", pbr="matte"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_Leprechaun_Gold", pbr="gold"), arm_obj)

    author_character_4_clips(arm_obj, scale=s, stance="jaunty", attack_style="slash")
    out = NPC_OUT_DIR / "leprechaun.glb"
    export_glb(out)
    return out


# ==============================================================================
# PACK REGISTRY, STRICT VALIDATION & CLI ENTRYPOINT
# ==============================================================================
BUILDERS = [
    ("guard",             build_guard_glb),
    ("white_knight",      build_white_knight_glb),
    ("black_knight",      build_black_knight_glb),
    ("al_kharid_warrior", build_al_kharid_warrior_glb),
    ("barbarian",         build_barbarian_glb),
    ("ice_warrior",       build_ice_warrior_glb),
    ("highwayman",        build_highwayman_glb),
    ("pirate",            build_pirate_glb),
    ("pirate_captain",    build_pirate_captain_glb),
    ("vannaka",           build_vannaka_glb),
    ("duke",              build_duke_glb),
    ("king_roald",        build_king_roald_glb),
    ("prince_ali",        build_prince_ali_glb),
    ("wise_old_man",      build_wise_old_man_glb),
    ("dwarf",             build_dwarf_glb),
    ("leprechaun",        build_leprechaun_glb),
]


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    ap = argparse.ArgumentParser(description="Build Open OldRune Wave 21 Humanoids Pack A")
    ap.add_argument("--only", type=str, default="", help="Comma-separated subset of npc ids to build")
    ap.add_argument("--qa-dir", type=str, default="", help="Render Cycles preview PNGs to this directory")
    ap.add_argument("--qa-samples", type=int, default=16, help="Cycles samples for QA renders")
    ap.add_argument("--qa-res", type=int, default=512, help="Square resolution for QA renders")
    ap.add_argument("--qa-yaw", type=float, default=26.0, help="Yaw angle in degrees for QA renders")
    ap.add_argument("--qa-clip", type=str, default="idle", help="Animation clip for QA renders")
    ap.add_argument("--qa-frame", type=int, default=0, help="Frame for QA renders")
    ap.add_argument("--skip-build", action="store_true", help="Only validate/render existing GLBs")
    return ap.parse_args(argv)


def main():
    args = parse_args()
    only_set = {x.strip() for x in args.only.split(",") if x.strip()} if args.only else None
    selected = [(nid, fn) for nid, fn in BUILDERS if (only_set is None or nid in only_set)]
    assert selected, f"No matching NPCs for --only={args.only}"

    results = []
    failures = []
    for nid, fn in selected:
        out_path = NPC_OUT_DIR / f"{nid}.glb"
        if not args.skip_build:
            out_path = fn()
        try:
            stats = validate_npc_glb(out_path, expected_min_tris=3000, min_joints=20)
            tris = stats["tris"]
            n_mats = len(stats["materials"])
            if tris > 4800:
                failures.append(f"{nid}: tris={tris} exceeds 4800 max")
            if n_mats > 3:
                failures.append(f"{nid}: materials={n_mats} exceeds 3 max ({stats['materials']})")
            status = "OK" if (3000 <= tris <= 4800 and n_mats <= 3) else "WARN"
            b = stats["boundsMeters"]
            print(
                f"[{status}] {nid:18s} | tris={tris:4d} | verts={stats['verts']:4d} | mats={n_mats} "
                f"| joints={len(stats['joints']):2d} | H={b['height']:.2f}m minY={b['minY']:+.4f}m"
            )
            results.append((nid, out_path, stats))
        except Exception as e:
            failures.append(f"{nid}: {e}")
            print(f"[FAIL] {nid:18s} | {e}")

        if args.qa_dir and out_path.exists():
            qa_png = Path(args.qa_dir) / f"{nid}_{args.qa_clip}_y{int(args.qa_yaw)}.png"
            render_quick_preview(
                out_path, qa_png, yaw_deg=args.qa_yaw, clip=args.qa_clip,
                frame=args.qa_frame, res=(args.qa_res, args.qa_res), samples=args.qa_samples,
            )

    print(f"\nBuilt/validated {len(results)}/{len(selected)} GLBs. Failures: {len(failures)}")
    if failures:
        for f in failures:
            print("  FAILURE:", f)
        sys.exit(1)


if __name__ == "__main__":
    main()
