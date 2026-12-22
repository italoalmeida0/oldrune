#!/usr/bin/env python3
"""
Open OldRune Wave 21 — Giants, Ogresses, Minotaur, Hellhound, Golems & Earth Warrior
Principal 3D Creature & Giant Sculptor Pack (Blender 4.5.9 LTS).

Builds and strictly validates exact 12 studio-grade rigged GLBs in:
    public/assets/models/npcs/
      1. hill_giant.glb        (3,000-4,200 tris)
      2. moss_giant.glb        (3,200-4,400 tris)
      3. ice_giant.glb         (3,200-4,400 tris)
      4. cyclops.glb           (3,200-4,400 tris)
      5. ogress.glb            (3,000-4,200 tris)
      6. ogress_shaman.glb     (3,000-4,200 tris)
      7. minotaur.glb          (3,200-4,400 tris)
      8. hellhound.glb         (2,600-3,800 tris)
      9. golem_stone.glb       (2,800-4,000 tris)
     10. golem_chaos.glb       (3,000-4,200 tris)
     11. ancient_guardian.glb  (3,200-4,400 tris)
     12. earth_warrior.glb     (2,800-4,000 tris)

Usage:
    blender --background --python tools/blender/hdos_packs/pack_giants_golems.py -- [--only name1 name2] [--qa-dir /tmp/dir]
"""

import argparse
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Vector

PACKS_DIR = Path(__file__).resolve().parent
if str(PACKS_DIR) not in sys.path:
    sys.path.insert(0, str(PACKS_DIR))

from hdos_sculpt import (
    HdosMeshBuilder,
    NPC_OUT_DIR,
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
    up_rot,
    validate_npc_glb,
)

# Strict per-model triangle budgets & material cap (<= 3 materials per GLB)
MODEL_BUDGETS = {
    "hill_giant":       (3000, 4200),
    "moss_giant":       (3200, 4400),
    "ice_giant":        (3200, 4400),
    "cyclops":          (3200, 4400),
    "ogress":           (3000, 4200),
    "ogress_shaman":    (3000, 4200),
    "minotaur":         (3200, 4400),
    "hellhound":        (2600, 3800),
    "golem_stone":      (2800, 4000),
    "golem_chaos":      (3000, 4200),
    "ancient_guardian": (3200, 4400),
    "earth_warrior":    (2800, 4000),
}


# ==============================================================================
# SHARED STUDIO ANATOMY, STONEWORK, FUR, ICE & MOSS SCULPTING HELPERS
# ==============================================================================
def _bone_coords(scale=1.0, shoulder_w=0.26, hip_x=0.13, hunch_y=-0.04, leg_ratio=1.0, torso_ratio=1.0):
    """Exact mirror of make_human_bone_defs() joint coordinates for tight zero-clip skinning."""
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
    return {
        "s": s, "sw": sw, "hx": hx, "hy": hy,
        "z_hip": z_hip, "z_knee": z_knee, "z_ankle": z_ankle,
        "z_spine": z_spine, "z_chest": z_chest, "z_neck": z_neck,
        "z_head0": z_head0, "z_head1": z_head1,
        "z_sh": z_sh, "z_elb": z_elb, "z_wri": z_wri, "z_hand": z_hand,
    }


def add_tilted_weapon_to_mb(
    target_mb: HdosMeshBuilder,
    arm_obj,
    bone_name: str,
    build_fn,
    pitch_up_deg: float = 30.0,
    yaw_out_deg: float = 12.0,
    roll_deg: float = 0.0,
):
    """Build local-space weapon (+Z = shaft/head, -Z = butt) and attach tilted upward & outward to Weapon_R."""
    tmp_mb = HdosMeshBuilder("_tmp_weapon")
    build_fn(tmp_mb)
    bone = arm_obj.data.bones[bone_name]
    mat_bone = bone.matrix_local
    rmat = Euler((math.radians(-pitch_up_deg), math.radians(-yaw_out_deg), math.radians(roll_deg)), "XYZ").to_matrix()
    w = {bone_name: 1.0}
    vmap = {}
    for v in tmp_mb.bm.verts:
        p = rmat @ v.co
        p_loc = Vector((p.x, p.z, -p.y))
        vmap[v] = target_mb._add_vert(mat_bone @ p_loc, w)
    for f in tmp_mb.bm.faces:
        col = tmp_mb.face_colors.get(f, (0.85, 0.85, 0.85))
        ao = tmp_mb.face_shade_mode.get(f, 1.0)
        target_mb._add_face([vmap[v] for v in f.verts], col, ao, f.smooth)
    tmp_mb.bm.free()


def sculpt_muscular_torso(
    mb: HdosMeshBuilder,
    g: dict,
    c_skin: str,
    c_skin_d: str,
    c_skin_hi: str = None,
    c_pelvis: str = None,
    hip_w: float = 0.21,
    waist_w: float = 0.20,
    chest_w: float = 0.30,
    chest_d: float = 0.185,
    pot_belly: float = 0.0,
    abs_relief: bool = False,
    include_pecs: bool = True,
    flute_amp: float = 0.0,
    flute_freq: int = 7,
    n_sides: int = 12,
):
    """Sculpt heroic multi-ring muscular giant/warrior torso w/ flat-tucked pecs, traps, lats & natural abs or gut."""
    s = g["s"]
    hy = g["hy"]
    z_hip = g["z_hip"]
    z_spine = g["z_spine"]
    z_chest = g["z_chest"]
    z_neck = g["z_neck"]
    z_head0 = g["z_head0"]
    c_hi = c_skin_hi or c_skin
    c_pel = c_pelvis or c_skin_d

    rings = [
        {"c": (0.0, 0.0, z_hip - 0.11 * s),          "rx": hip_w * 0.88 * s,   "ry": chest_d * 0.72 * s, "n": n_sides, "w": {"Pelvis": 1.0}},
        {"c": (0.0, 0.0, z_hip + 0.01 * s),          "rx": hip_w * 1.02 * s,   "ry": chest_d * 0.84 * s, "n": n_sides, "w": {"Pelvis": 0.85, "Spine": 0.15}, "front_y": 1.05 + pot_belly * 0.50},
        {"c": (0.0, hy * 0.25, z_spine + 0.02 * s),  "rx": waist_w * s,        "ry": chest_d * 0.90 * s, "n": n_sides, "w": {"Pelvis": 0.30, "Spine": 0.70}, "front_y": 1.04 + pot_belly * 0.90, "flute_amp": flute_amp, "flute_freq": flute_freq},
        {"c": (0.0, hy * 0.55, z_chest - 0.04 * s),  "rx": chest_w * 0.88 * s, "ry": chest_d * 0.98 * s, "n": n_sides, "w": {"Spine": 0.35, "Chest": 0.65}, "front_y": 1.08 + pot_belly * 0.38, "flute_amp": flute_amp, "flute_freq": flute_freq},
        {"c": (0.0, hy * 0.82, z_chest + 0.10 * s),  "rx": chest_w * 1.04 * s, "ry": chest_d * 1.05 * s, "n": n_sides, "w": {"Chest": 1.0}, "keel_front": 0.022 * s, "front_y": 1.12, "flute_amp": flute_amp, "flute_freq": flute_freq},
        {"c": (0.0, hy * 0.96, z_neck - 0.03 * s),   "rx": chest_w * 0.92 * s, "ry": chest_d * 0.86 * s, "n": n_sides, "w": {"Chest": 0.85, "Neck": 0.15}, "back_y": 1.15},
        {"c": (0.0, hy * 1.02, z_neck + 0.02 * s),   "rx": 0.148 * s,          "ry": 0.128 * s,          "n": n_sides, "w": {"Chest": 0.35, "Neck": 0.65}},
        {"c": (0.0, hy * 1.12, z_head0 + 0.03 * s),  "rx": 0.104 * s,          "ry": 0.104 * s,          "n": n_sides, "w": {"Neck": 0.55, "Head": 0.45}},
    ]
    mb.add_loft(
        rings,
        color=c_skin,
        ring_colors=[c_pel, c_pel, c_skin_d, c_skin, c_hi, c_skin, c_skin_d],
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )

    # Broad anatomical pectoral slabs (tucked cleanly into chest wall), traps & dorsal lats
    for sx in (-1.0, 1.0):
        if include_pecs:
            mb.add_lobe(
                (sx * chest_w * 0.42 * s, hy * 0.82 - chest_d * 0.66 * s, z_chest + 0.092 * s),
                (chest_w * 0.43 * s, chest_d * 0.35 * s, 0.084 * s),
                c_hi,
                {"Chest": 1.0},
                subdiv=1,
                rot_euler=(math.radians(6), sx * math.radians(-8), sx * math.radians(-16)),
                smooth=True,
            )
        # Trapezius slope joining upper shoulders smoothly to neck
        mb.add_lobe(
            (sx * chest_w * 0.46 * s, hy * 0.95 + 0.03 * s, z_neck - 0.012 * s),
            (chest_w * 0.40 * s, 0.105 * s, 0.072 * s),
            c_skin,
            {"Chest": 0.7, "Neck": 0.3},
            subdiv=1,
            rot_euler=(math.radians(-10), sx * math.radians(-24), 0.0),
            smooth=True,
        )
        # Upper back lat/scapula muscle bulk
        mb.add_lobe(
            (sx * chest_w * 0.42 * s, hy * 0.85 + chest_d * 0.68 * s, z_chest + 0.09 * s),
            (chest_w * 0.38 * s, chest_d * 0.36 * s, 0.112 * s),
            c_skin_d,
            {"Chest": 1.0},
            subdiv=1,
            smooth=True,
        )

    if pot_belly > 0.05 and include_pecs:
        # Organic broad pot-belly smoothly blended into waist/spine (not a separate floating ball!)
        mb.add_lobe(
            (0.0, hy * 0.25 - chest_d * (0.45 + pot_belly * 0.38) * s, z_spine + 0.02 * s),
            (waist_w * (0.90 + pot_belly * 0.18) * s, chest_d * (0.50 + pot_belly * 0.26) * s, 0.155 * s),
            c_skin,
            {"Pelvis": 0.35, "Spine": 0.65},
            subdiv=2,
            smooth=True,
        )
    elif abs_relief:
        # Chiseled 6-pack abdominal pads tucked cleanly into front wall
        for row, (rz, rw, w_b) in enumerate((
            (z_chest - 0.05 * s, 0.060 * s, {"Spine": 0.5, "Chest": 0.5}),
            (z_spine + 0.07 * s, 0.056 * s, {"Spine": 0.85, "Chest": 0.15}),
            (z_spine - 0.03 * s, 0.050 * s, {"Pelvis": 0.4, "Spine": 0.6}),
        )):
            for sx in (-1.0, 1.0):
                mb.add_lobe(
                    (sx * 0.052 * s, hy * (0.30 + 0.15 * (2 - row)) - chest_d * 0.72 * s, rz),
                    (rw, 0.036 * s, 0.042 * s),
                    c_hi if row < 2 else c_skin,
                    w_b,
                    subdiv=1,
                    smooth=True,
                )


def sculpt_muscular_arms(
    mb: HdosMeshBuilder,
    g: dict,
    c_skin: str,
    c_skin_d: str,
    c_skin_hi: str = None,
    arm_scale: float = 1.0,
    n_sides: int = 10,
    flute_amp: float = 0.0,
    clenched_fists: bool = True,
):
    """Multi-ring sculpted muscular arms: blended teardrop deltoid, bicep/tricep, elbow, forearm & sculpted fist."""
    s = g["s"]
    sw = g["sw"]
    hy = g["hy"]
    z_sh = g["z_sh"]
    z_elb = g["z_elb"]
    z_wri = g["z_wri"]
    z_hand = g["z_hand"]
    c_hi = c_skin_hi or c_skin
    a = arm_scale

    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        p_sh = Vector((sx * sw, hy, z_sh - 0.01 * s))
        p_mid_u = Vector((sx * (sw + 0.016 * s), hy + 0.008 * s, (z_sh + z_elb) * 0.5))
        p_elb = Vector((sx * (sw + 0.025 * s), hy + 0.015 * s, z_elb))
        p_mid_f = Vector((sx * (sw + 0.031 * s), hy - 0.004 * s, (z_elb + z_wri) * 0.52))
        p_wri = Vector((sx * (sw + 0.035 * s), hy - 0.020 * s, z_wri))
        p_hand = Vector((sx * (sw + 0.035 * s), hy - 0.038 * s, z_hand))

        # Anatomical teardrop deltoid blended cleanly into shoulder & upper arm (no round bubble ball!)
        mb.add_lobe(
            (sx * (sw - 0.012 * s), hy + 0.004 * s, z_sh - 0.004 * s),
            (0.104 * s * a, 0.104 * s * a, 0.120 * s * a),
            c_hi,
            {"Chest": 0.40, ua: 0.60},
            subdiv=2,
            rot_euler=(0.0, sx * math.radians(16), 0.0),
            smooth=True,
        )
        # Multi-ring anatomical upper arm + forearm loft
        arm_pts = [
            (p_sh,    0.098 * s * a, 0.096 * s * a, {"Chest": 0.30, ua: 0.70}),
            (p_mid_u, 0.094 * s * a, 0.104 * s * a, {ua: 0.90, fa: 0.10}),
            (p_elb,   0.074 * s * a, 0.076 * s * a, {ua: 0.50, fa: 0.50}),
            (p_mid_f, 0.084 * s * a, 0.088 * s * a, {fa: 0.90, ha: 0.10}),
            (p_wri,   0.058 * s * a, 0.060 * s * a, {fa: 0.65, ha: 0.35}),
            (p_hand,  0.068 * s * a, 0.076 * s * a, {ha: 1.0}),
        ]
        mb.add_limb(
            arm_pts,
            color=c_skin,
            n_sides=n_sides,
            ring_colors=[c_hi, c_skin, c_skin_d, c_skin, c_skin_d],
            smooth=True,
        )
        # Bicep front swell & elbow pad
        mb.add_lobe(
            p_mid_u + Vector((0.0, -0.036 * s * a, 0.015 * s)),
            (0.048 * s * a, 0.046 * s * a, 0.076 * s * a),
            c_hi,
            {ua: 1.0},
            subdiv=1,
            smooth=True,
        )
        mb.add_lobe(
            p_elb + Vector((sx * 0.02 * s * a, 0.044 * s * a, 0.0)),
            (0.038 * s * a, 0.036 * s * a, 0.044 * s * a),
            c_skin_d,
            {ua: 0.45, fa: 0.55},
            subdiv=1,
            smooth=True,
        )
        # Detailed sculpted clenched fist: palm block, 3 knuckle ridges & opposing thumb!
        if clenched_fists:
            mb.add_lobe(
                p_hand + Vector((0.0, -0.015 * s * a, -0.015 * s * a)),
                (0.062 * s * a, 0.068 * s * a, 0.058 * s * a),
                c_skin_d,
                {ha: 1.0},
                subdiv=1,
                smooth=True,
            )
            mb.add_lobe(
                p_hand + Vector((-sx * 0.048 * s * a, -0.048 * s * a, 0.005 * s * a)),
                (0.028 * s * a, 0.044 * s * a, 0.026 * s * a),
                c_skin,
                {ha: 1.0},
                subdiv=1,
                smooth=True,
            )
            for k in range(3):
                ky = -0.045 * s * a + k * 0.028 * s * a
                mb.add_lobe(
                    p_hand + Vector((sx * 0.042 * s * a, ky, -0.025 * s * a)),
                    (0.022 * s * a, 0.018 * s * a, 0.032 * s * a),
                    c_hi,
                    {ha: 1.0},
                    subdiv=1,
                    smooth=True,
                )


def sculpt_muscular_legs(
    mb: HdosMeshBuilder,
    g: dict,
    c_skin: str,
    c_skin_d: str,
    c_foot: str = None,
    c_nail: str = "#D4C8AE",
    leg_scale: float = 1.0,
    foot_style: str = "barefoot",  # "barefoot", "boots", "hooves", "wraps"
    n_sides: int = 10,
):
    """Multi-ring anatomical thighs, kneecaps, calves, ankles & grounded feet (exact minZ = 0.000!)."""
    s = g["s"]
    hx = g["hx"]
    z_hip = g["z_hip"]
    z_knee = g["z_knee"]
    z_ankle = g["z_ankle"]
    c_ft = c_foot or c_skin_d
    ls = leg_scale

    for side, sx in (("L", 1.0), ("R", -1.0)):
        th, sh, ft = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        lx = sx * hx
        p_hip = Vector((lx, 0.0, z_hip + 0.02 * s))
        p_mid_t = Vector((lx, -0.012 * s, (z_hip + z_knee) * 0.52))
        p_knee = Vector((lx, -0.010 * s, z_knee))
        p_calf = Vector((lx, 0.022 * s, z_knee - (z_knee - z_ankle) * 0.36))
        p_ankle = Vector((lx, 0.008 * s, z_ankle))

        leg_pts = [
            (p_hip,   0.118 * s * ls, 0.122 * s * ls, {"Pelvis": 0.35, th: 0.65}),
            (p_mid_t, 0.112 * s * ls, 0.118 * s * ls, {th: 1.0}),
            (p_knee,  0.088 * s * ls, 0.092 * s * ls, {th: 0.50, sh: 0.50}),
            (p_calf,  0.096 * s * ls, 0.104 * s * ls, {sh: 0.92, th: 0.08}),
            (p_ankle, 0.068 * s * ls, 0.072 * s * ls, {sh: 0.85, ft: 0.15}),
        ]
        leg_cols = [c_skin, c_skin, c_skin_d, c_ft if foot_style == "boots" else c_skin_d]
        mb.add_limb(leg_pts, color=c_skin, n_sides=n_sides, ring_colors=leg_cols, smooth=True)

        # Defined patella kneecap
        mb.add_lobe(
            (lx, -0.082 * s * ls, z_knee + 0.01 * s),
            (0.048 * s * ls, 0.034 * s * ls, 0.056 * s * ls),
            c_skin_d,
            {th: 0.45, sh: 0.55},
            subdiv=1,
            smooth=True,
        )

        if foot_style == "barefoot":
            # Grounded broad arch foot sitting cleanly at z = 0.000 + 4 sculpted toes!
            foot_h = 0.092 * s
            mb.add_wedge(
                (lx, -0.052 * s, foot_h * 0.5),
                (0.138 * s * ls, 0.245 * s * ls, foot_h),
                taper_top=(0.82, 0.72),
                color=c_ft,
                weights={ft: 1.0},
                smooth=True,
            )
            # Heel pad at z=0
            mb.add_wedge(
                (lx, 0.048 * s, foot_h * 0.42),
                (0.106 * s * ls, 0.095 * s * ls, foot_h * 0.84),
                taper_top=(0.85, 0.85),
                color=c_ft,
                weights={ft: 1.0},
                smooth=True,
            )
            # 4 sculpted toes (big toe medial -> outer pinky) resting flush on z >= 0.002
            for ti, (tx_off, tr_x, tr_y, tr_z) in enumerate((
                (-sx * 0.046, 0.025, 0.044, 0.022),
                (-sx * 0.014, 0.020, 0.042, 0.019),
                ( sx * 0.018, 0.019, 0.038, 0.018),
                ( sx * 0.048, 0.018, 0.033, 0.016),
            )):
                mb.add_lobe(
                    (lx + tx_off * s * ls, -0.175 * s * ls, tr_z * s * ls + 0.004),
                    (tr_x * s * ls, tr_y * s * ls, tr_z * s * ls),
                    c_skin if ti == 0 else c_ft,
                    {ft: 1.0},
                    subdiv=1,
                    smooth=True,
                )
        elif foot_style == "hooves":
            # Split cloven bull hooves cleanly planted at z = 0.000!
            hoof_h = 0.11 * s
            for hs in (-1.0, 1.0):
                mb.add_wedge(
                    (lx + hs * 0.042 * s * ls, -0.050 * s * ls, hoof_h * 0.5),
                    (0.068 * s * ls, 0.195 * s * ls, hoof_h),
                    taper_top=(0.76, 0.68),
                    color=c_ft,
                    weights={ft: 1.0},
                    rot_euler=(0.0, 0.0, -hs * math.radians(5)),
                    smooth=False,
                )
            # Dewclaw rear fetlock stubs
            mb.add_cone(
                (lx, 0.068 * s * ls, 0.065 * s),
                0.022 * s * ls, 0.005 * s * ls, 0.055 * s,
                color=c_ft, n_sides=6, weights={ft: 1.0},
                rot_euler=(math.radians(145), 0, 0), smooth=False,
            )
        else:  # boots or wraps
            boot_h = 0.098 * s
            mb.add_wedge(
                (lx, -0.058 * s, boot_h * 0.5),
                (0.144 * s * ls, 0.268 * s * ls, boot_h),
                taper_top=(0.82, 0.72),
                color=c_ft,
                weights={ft: 1.0},
                smooth=True,
            )
            # Boot toe cap + cuff collar
            mb.add_lobe(
                (lx, -0.155 * s * ls, 0.042 * s),
                (0.068 * s * ls, 0.068 * s * ls, 0.040 * s),
                c_ft,
                {ft: 1.0},
                subdiv=1,
                smooth=True,
            )
            mb.add_ring(
                (lx, 0.008 * s, z_ankle + 0.075 * s),
                0.078 * s * ls, 0.020 * s * ls,
                color=c_skin_d if foot_style == "wraps" else c_ft,
                major_seg=12, minor_seg=6, weights={sh: 1.0}, smooth=True,
            )


def sculpt_giant_head(
    mb: HdosMeshBuilder,
    g: dict,
    c_skin: str,
    c_skin_d: str,
    c_eye_sclera: str = "#E8DFC8",
    c_eye_iris: str = "#2A180C",
    head_scale: float = 1.0,
    brow_heavy: float = 1.0,
    tusks: bool = False,
    c_tusk: str = "#EFE6CE",
    add_eyes: bool = True,
    add_ears: bool = True,
    nose_z_off: float = 0.0,
):
    """Sculpt expressive multi-ring giant/ogress/warrior head w/ brow ridge, nose, cheekbones, jaw, ears & optional tusks."""
    s = g["s"] * head_scale
    hy = g["hy"] * 1.15
    hz = g["z_head0"]
    hw = {"Head": 1.0}

    # Multi-ring anatomical cranium & jaw
    mb.add_loft([
        {"c": (0.0, hy - 0.025 * s, hz - 0.01 * s),  "rx": 0.072 * s, "ry": 0.088 * s, "n": 14, "w": hw, "front_y": 1.16},
        {"c": (0.0, hy - 0.028 * s, hz + 0.045 * s), "rx": 0.098 * s, "ry": 0.112 * s, "n": 14, "w": hw, "front_y": 1.18},
        {"c": (0.0, hy - 0.015 * s, hz + 0.105 * s), "rx": 0.108 * s, "ry": 0.120 * s, "n": 14, "w": hw, "front_y": 1.10},
        {"c": (0.0, hy - 0.012 * s, hz + 0.160 * s), "rx": 0.112 * s, "ry": 0.124 * s, "n": 14, "w": hw, "front_y": 1.14},
        {"c": (0.0, hy + 0.002 * s, hz + 0.215 * s), "rx": 0.102 * s, "ry": 0.114 * s, "n": 14, "w": hw},
        {"c": (0.0, hy + 0.010 * s, hz + 0.252 * s), "rx": 0.062 * s, "ry": 0.076 * s, "n": 14, "w": hw},
    ], color=c_skin, ring_colors=[c_skin_d, c_skin, c_skin, c_skin_d, c_skin], cap_bottom=True, cap_top=True, smooth=True)

    # Heavy overhanging furrowed brow ridge
    mb.add_wedge(
        (0.0, hy - 0.122 * s, hz + 0.158 * s),
        (0.185 * s, 0.068 * s * brow_heavy, 0.042 * s * brow_heavy),
        taper_top=(0.86, 0.72),
        color=c_skin_d,
        weights=hw,
        rot_euler=(math.radians(-8), 0.0, 0.0),
        smooth=True,
    )
    # Sculpted broad nose bridge + flared nostrils
    mb.add_wedge(
        (0.0, hy - 0.132 * s, hz + (0.105 + nose_z_off) * s),
        (0.048 * s, 0.056 * s, 0.060 * s),
        taper_top=(0.62, 0.45),
        color=c_skin,
        weights=hw,
        rot_euler=(math.radians(-16), 0.0, 0.0),
        smooth=True,
    )
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.022 * s, hy - 0.140 * s, hz + (0.082 + nose_z_off) * s), (0.018 * s, 0.016 * s, 0.014 * s), c_skin_d, hw, subdiv=1, smooth=True)
        # Cheekbone pads
        mb.add_lobe((sx * 0.072 * s, hy - 0.095 * s, hz + 0.098 * s), (0.040 * s, 0.036 * s, 0.032 * s), c_skin, hw, subdiv=1, smooth=True)
        if add_ears:
            mb.add_lobe((sx * 0.112 * s, hy + 0.005 * s, hz + 0.115 * s), (0.022 * s, 0.032 * s, 0.042 * s), c_skin_d, hw, subdiv=1, rot_euler=(0, sx * math.radians(-18), 0), smooth=True)
        if add_eyes:
            # Sclera + iris clearly visible beneath brow ridge
            mb.add_lobe((sx * 0.044 * s, hy - 0.120 * s, hz + 0.130 * s), (0.023 * s, 0.016 * s, 0.016 * s), c_eye_sclera, hw, subdiv=1, smooth=True, ao_strength=0.10)
            mb.add_lobe((sx * 0.044 * s, hy - 0.133 * s, hz + 0.130 * s), (0.012 * s, 0.010 * s, 0.012 * s), c_eye_iris, hw, subdiv=1, smooth=True, ao_strength=0.04)

    # Strong protruding underbite jaw & mouth cleft
    mb.add_wedge(
        (0.0, hy - 0.106 * s, hz + 0.034 * s),
        (0.132 * s, 0.068 * s, 0.054 * s),
        taper_top=(0.90, 0.85),
        color=c_skin_d,
        weights=hw,
        smooth=True,
    )
    mb.add_wedge(
        (0.0, hy - 0.134 * s, hz + 0.056 * s),
        (0.088 * s, 0.018 * s, 0.016 * s),
        color="#2B1410",
        weights=hw,
        smooth=False,
        ao_strength=0.1,
    )
    if tusks:
        for sx in (-1.0, 1.0):
            mb.add_horn([
                ((sx * 0.046 * s, hy - 0.128 * s, hz + 0.044 * s), 0.016 * s),
                ((sx * 0.054 * s, hy - 0.144 * s, hz + 0.072 * s), 0.011 * s),
                ((sx * 0.050 * s, hy - 0.148 * s, hz + 0.104 * s), 0.002 * s),
            ], color=c_tusk, tip_color=shade_srgb(c_tusk, 0.82), n_sides=6, weights=hw, smooth=True)


def sculpt_loincloth(
    mb: HdosMeshBuilder,
    g: dict,
    c_cloth: str,
    c_cloth_d: str,
    c_belt: str,
    c_stitch: str = None,
    c_clasp: str = "#EAE2CC",
    waist_rx: float = 0.225,
    waist_ry: float = 0.165,
    apron_len: float = 0.36,
    stitches: bool = True,
    bone_clasp: bool = False,
):
    """Layered tribal/giant hide loincloth w/ wrap waist, front & rear aprons, leather belt, stitches & bone clasp."""
    s = g["s"]
    z_hip = g["z_hip"]
    pw = {"Pelvis": 1.0}
    w_low = {"Pelvis": 0.50, "Thigh_L": 0.25, "Thigh_R": 0.25}

    # Wrap-around hide waist skirt
    mb.add_loft([
        {"c": (0.0, 0.0, z_hip - 0.16 * s), "rx": waist_rx * 1.14 * s, "ry": waist_ry * 1.12 * s, "n": 14, "w": w_low},
        {"c": (0.0, 0.0, z_hip - 0.02 * s), "rx": waist_rx * 1.05 * s, "ry": waist_ry * 1.04 * s, "n": 14, "w": pw},
        {"c": (0.0, 0.0, z_hip + 0.10 * s), "rx": waist_rx * 0.98 * s, "ry": waist_ry * 0.98 * s, "n": 14, "w": pw},
    ], color=c_cloth, ring_colors=[c_cloth_d, c_cloth], cap_bottom=True, cap_top=True, smooth=True)

    # Thick layered leather belt
    mb.add_loft([
        {"c": (0.0, 0.0, z_hip + 0.04 * s), "rx": waist_rx * 1.07 * s, "ry": waist_ry * 1.08 * s, "n": 14, "w": pw},
        {"c": (0.0, 0.0, z_hip + 0.12 * s), "rx": waist_rx * 1.05 * s, "ry": waist_ry * 1.06 * s, "n": 14, "w": pw},
    ], color=c_belt, cap_bottom=True, cap_top=True, smooth=True)

    # Front & rear draped hide loincloth aprons (curved solid layered wedges)
    for sy, tilt in ((-1.0, -7.0), (1.0, 7.0)):
        mb.add_wedge(
            (0.0, sy * (waist_ry * 1.06 + 0.015) * s, z_hip - apron_len * 0.42 * s),
            (waist_rx * 1.18 * s, 0.046 * s, apron_len * s),
            taper_top=(1.12, 0.85),
            color=c_cloth if sy < 0 else c_cloth_d,
            weights=w_low if sy < 0 else pw,
            rot_euler=(math.radians(tilt), 0.0, 0.0),
            smooth=True,
        )
        # Side ragged hide flank flaps
        for sx in (-1.0, 1.0):
            mb.add_wedge(
                (sx * waist_rx * 0.98 * s, sy * 0.05 * s, z_hip - apron_len * 0.30 * s),
                (0.050 * s, 0.145 * s, apron_len * 0.72 * s),
                taper_top=(0.85, 1.08),
                color=c_cloth_d,
                weights={"Pelvis": 0.6, f"Thigh_{'L' if sx > 0 else 'R'}": 0.4},
                rot_euler=(0.0, sx * math.radians(-10), 0.0),
                smooth=True,
            )

    if stitches and c_stitch:
        # Visible diagonal rawhide cross-stitches along the front apron edges!
        fy = -(waist_ry * 1.06 + 0.044) * s
        for sx in (-1.0, 1.0):
            for k in range(4):
                sz = z_hip - (0.04 + k * 0.075) * s
                mb.add_box(
                    (sx * waist_rx * 0.52 * s, fy, sz),
                    (0.042 * s, 0.014 * s, 0.014 * s),
                    color=c_stitch,
                    weights=pw,
                    rot_euler=(0.0, sx * math.radians(28), 0.0),
                    smooth=False,
                )

    if bone_clasp:
        # Prominent sculpted ivory femur bone belt clasp w/ double condyle knobs!
        by = -(waist_ry * 1.14 + 0.030) * s
        bz = z_hip + 0.085 * s
        mb.add_limb([
            ((-0.115 * s, by, bz), 0.028 * s, 0.026 * s, pw),
            (( 0.000,     by - 0.014 * s, bz), 0.022 * s, 0.020 * s, pw),
            (( 0.115 * s, by, bz), 0.028 * s, 0.026 * s, pw),
        ], color=c_clasp, n_sides=8, smooth=True)
        for sx in (-1.0, 1.0):
            for sz_off in (-0.022, 0.022):
                mb.add_lobe(
                    (sx * 0.122 * s, by + 0.004 * s, bz + sz_off * s),
                    (0.028 * s, 0.026 * s, 0.026 * s),
                    c_clasp, pw, subdiv=1, smooth=True,
                )


def sculpt_ice_cluster(
    mb_ice: HdosMeshBuilder,
    origin,
    base_dir,
    count: int = 4,
    scale: float = 1.0,
    c_main: str = "#78D0F8",
    c_tip: str = "#E2F8FF",
    weights=None,
    seed: int = 1,
):
    """Multi-spire faceted crystalline ice shard cluster bursting organically from a surface."""
    rng = random.Random(seed)
    o = Vector(origin)
    d0 = Vector(base_dir).normalized()
    up_ref = Vector((0.0, 0.0, 1.0)) if abs(d0.z) < 0.92 else Vector((1.0, 0.0, 0.0))
    tx = d0.cross(up_ref).normalized()
    ty = d0.cross(tx).normalized()

    for i in range(count):
        ang = (2.0 * math.pi * i / max(1, count)) + rng.uniform(-0.35, 0.35)
        spread = 0.0 if i == 0 else rng.uniform(0.24, 0.55)
        d = (d0 + tx * (math.cos(ang) * spread) + ty * (math.sin(ang) * spread)).normalized()
        length = scale * (1.0 if i == 0 else rng.uniform(0.56, 0.88))
        rad = scale * (0.24 if i == 0 else rng.uniform(0.14, 0.21))
        offset = tx * (math.cos(ang) * scale * 0.16) + ty * (math.sin(ang) * scale * 0.16)
        p0 = o + offset * (0.0 if i == 0 else 1.0)
        p1 = p0 + d * (length * 0.62)
        p2 = p0 + d * length
        mb_ice.add_horn(
            [(p0, rad, rad * 0.88, weights), (p1, rad * 0.72, rad * 0.64, weights), (p2, 0.002, 0.002, weights)],
            color=c_main,
            tip_color=c_tip,
            n_sides=5,
            weights=weights,
            smooth=False,
        )


def sculpt_moss_pad(
    mb_moss: HdosMeshBuilder,
    center,
    radii,
    c_base: str = "#387826",
    c_hi: str = "#62B23E",
    weights=None,
    layers: int = 3,
    seed: int = 10,
    subdiv_main: int = 1,
):
    """Multi-layered overlapping lush organic moss pad cushion."""
    rng = random.Random(seed)
    c = Vector(center)
    rx, ry, rz = radii
    mb_moss.add_lobe(c, (rx, ry, rz), c_base, weights, subdiv=subdiv_main, jitter=0.16, seed=seed, smooth=True)
    for k in range(layers):
        ang = 2.0 * math.pi * k / max(1, layers) + rng.uniform(-0.3, 0.3)
        off = Vector((math.cos(ang) * rx * 0.45, math.sin(ang) * ry * 0.45, rz * rng.uniform(0.14, 0.44)))
        mb_moss.add_lobe(
            c + off,
            (rx * rng.uniform(0.42, 0.62), ry * rng.uniform(0.42, 0.62), rz * rng.uniform(0.38, 0.58)),
            c_hi if k % 2 == 0 else c_base,
            weights,
            subdiv=1,
            jitter=0.18,
            seed=seed + 17 + k,
            smooth=True,
        )


def sculpt_chiseled_block(
    mb: HdosMeshBuilder,
    center,
    dims,
    color: str,
    bevel: float = 0.024,
    weights=None,
    rot_euler=(0.0, 0.0, 0.0),
    top_scale: float = 1.0,
    chip_color: str = None,
):
    """Heavy architectural beveled chiseled stone/obsidian block (4-ring loft w/ chamfered caps)."""
    dx, dy, dz = dims[0] * 0.5, dims[1] * 0.5, dims[2] * 0.5
    b = max(0.004, min(bevel, min(dx, dy, dz) * 0.36))
    rmat = Euler(rot_euler, "XYZ").to_matrix()
    c = Vector(center)

    def _oct_ring(sx, sy, z, scl=1.0):
        ax, ay = sx * scl, sy * scl
        ch = min(ax, ay) * 0.24
        pts = [
            (-ax + ch, -ay, z), (ax - ch, -ay, z),
            (ax, -ay + ch, z),  (ax, ay - ch, z),
            (ax - ch, ay, z),   (-ax + ch, ay, z),
            (-ax, ay - ch, z),  (-ax, -ay + ch, z),
        ]
        return ([rmat @ Vector(p) + c for p in pts], weights)

    ix, iy = dx - b, dy - b
    rings = [
        _oct_ring(ix, iy, -dz, 1.0),
        _oct_ring(dx, dy, -dz + b, 1.0),
        _oct_ring(dx, dy,  dz - b, top_scale),
        _oct_ring(ix, iy,  dz, top_scale),
    ]
    c_edge = chip_color or shade_srgb(color, 0.88)
    mb.add_loft(
        rings,
        color=color,
        ring_colors=[c_edge, color, c_edge],
        top_color=shade_srgb(color, 1.08),
        bottom_color=shade_srgb(color, 0.78),
        cap_bottom=True,
        cap_top=True,
        smooth=False,
    )


SOFT_BUDGET = False


def _export_and_validate(name: str, expected_min_tris: int = None, max_tris: int = None):
    out = NPC_OUT_DIR / f"{name}.glb"
    export_glb(out)
    lo, hi = MODEL_BUDGETS[name]
    if expected_min_tris is not None:
        lo = expected_min_tris
    if max_tris is not None:
        hi = max_tris
    stats = validate_npc_glb(out, expected_min_tris=(1 if SOFT_BUDGET else lo))
    mat_ok = len(stats["materials"]) <= 3
    tri_ok = lo <= stats["tris"] <= hi
    tag = "OK" if (mat_ok and tri_ok) else "BUDGET!"
    print(
        f"[{tag:7s}] {name:18s} | tris={stats['tris']:4d} [{lo}-{hi}] | "
        f"mats={len(stats['materials'])} | H={stats['boundsMeters']['height']:.2f}m | "
        f"minY={stats['boundsMeters']['minY']:+.4f} | clips={stats['clips']}"
    )
    if not SOFT_BUDGET:
        assert mat_ok, f"{name}: exceeds 3 materials ({stats['materials']})"
        assert tri_ok, f"{name}: tris={stats['tris']} outside strict budget [{lo}, {hi}]!"
    return out, stats


# ==============================================================================
# CUSTOM EXPRESSIVE ANIMATION SETS (Golem Slam, Guardian Halberd, Brawler, Hellhound)
# ==============================================================================
def author_golem_slam_4_clips(arm_obj, scale: float = 1.32):
    """Monolithic golem clips: rumbling heavy idle, piston march walk, crushing double-fist slam attack, topple death."""
    s = scale
    idle_a = {
        "Pelvis": up_rot(2, -1, -3), "Spine": up_rot(3, 1, 2), "Chest": up_rot(2, 0, 2), "Head": up_rot(-3, 0, 6),
        "UpperArm_R": limb_R(8, 12, 0), "Forearm_R": limb_R(22, -6, 0),
        "UpperArm_L": limb_L(8, 12, 0), "Forearm_L": limb_L(22, -6, 0),
        "Thigh_L": limb_L(5, 5, 0), "Shin_L": limb_L(-8, 0, 0),
        "Thigh_R": limb_R(3, 5, 0), "Shin_R": limb_R(-6, 0, 0),
    }
    idle_b = {
        "Pelvis": up_rot(-1, 1, 3), "Spine": up_rot(-2, -1, -2), "Chest": up_rot(-3, 0, -2), "Head": up_rot(-4, 0, -8),
        "Shoulder_L": up_rot(0, 4, 0), "Shoulder_R": up_rot(0, -4, 0),
        "UpperArm_R": limb_R(12, 16, 0), "Forearm_R": limb_R(28, -8, 0),
        "UpperArm_L": limb_L(12, 16, 0), "Forearm_L": limb_L(28, -8, 0),
        "Thigh_L": limb_L(3, 5, 0), "Shin_L": limb_L(-6, 0, 0),
        "Thigh_R": limb_R(5, 5, 0), "Shin_R": limb_R(-8, 0, 0),
    }
    author_action(arm_obj, "idle", 72, [
        (0,  idle_a, {"Pelvis": (0, 0, -0.012 * s)}),
        (36, idle_b, {"Pelvis": (0, 0,  0.018 * s)}),
        (72, idle_a, {"Pelvis": (0, 0, -0.012 * s)}),
    ])

    wL = {
        "Pelvis": up_rot(4, 5, 8), "Spine": up_rot(5, -3, -6), "Head": up_rot(-4, 0, 0),
        "Thigh_L": limb_L(22, 6, 0), "Shin_L": limb_L(-8, 0, 0), "Foot_L": limb_L(8, 0, 0),
        "Thigh_R": limb_R(-18, 6, 0), "Shin_R": limb_R(-16, 0, 0), "Foot_R": limb_R(-12, 0, 0),
        "UpperArm_R": limb_R(24, 14, 0), "Forearm_R": limb_R(26, -6, 0),
        "UpperArm_L": limb_L(-14, 14, 0), "Forearm_L": limb_L(20, -6, 0),
    }
    wP1 = {
        "Pelvis": up_rot(2, 0, 0), "Spine": up_rot(3, 0, 0), "Head": up_rot(-3, 0, 0),
        "Thigh_L": limb_L(4, 6, 0), "Shin_L": limb_L(-4, 0, 0),
        "Thigh_R": limb_R(8, 6, 0), "Shin_R": limb_R(-36, 0, 0),
        "UpperArm_R": limb_R(8, 14, 0), "Forearm_R": limb_R(24, -6, 0),
        "UpperArm_L": limb_L(8, 14, 0), "Forearm_L": limb_L(24, -6, 0),
    }
    wR = {
        "Pelvis": up_rot(4, -5, -8), "Spine": up_rot(5, 3, 6), "Head": up_rot(-4, 0, 0),
        "Thigh_R": limb_R(22, 6, 0), "Shin_R": limb_R(-8, 0, 0), "Foot_R": limb_R(8, 0, 0),
        "Thigh_L": limb_L(-18, 6, 0), "Shin_L": limb_L(-16, 0, 0), "Foot_L": limb_L(-12, 0, 0),
        "UpperArm_L": limb_L(24, 14, 0), "Forearm_L": limb_L(26, -6, 0),
        "UpperArm_R": limb_R(-14, 14, 0), "Forearm_R": limb_R(20, -6, 0),
    }
    wP2 = {
        "Pelvis": up_rot(2, 0, 0), "Spine": up_rot(3, 0, 0), "Head": up_rot(-3, 0, 0),
        "Thigh_R": limb_R(4, 6, 0), "Shin_R": limb_R(-4, 0, 0),
        "Thigh_L": limb_L(8, 6, 0), "Shin_L": limb_L(-36, 0, 0),
        "UpperArm_R": limb_R(8, 14, 0), "Forearm_R": limb_R(24, -6, 0),
        "UpperArm_L": limb_L(8, 14, 0), "Forearm_L": limb_L(24, -6, 0),
    }
    author_action(arm_obj, "walk", 44, [
        (0,  wL,  {"Pelvis": ( 0.018 * s, 0, -0.026 * s)}),
        (11, wP1, {"Pelvis": ( 0.000,     0,  0.022 * s)}),
        (22, wR,  {"Pelvis": (-0.018 * s, 0, -0.026 * s)}),
        (33, wP2, {"Pelvis": ( 0.000,     0,  0.022 * s)}),
        (44, wL,  {"Pelvis": ( 0.018 * s, 0, -0.026 * s)}),
    ])

    # Crushing DOUBLE-FIST OVERHEAD SLAM!
    a_raise = {
        "Pelvis": up_rot(-8, 0, 0), "Spine": up_rot(-16, 0, 0), "Chest": up_rot(-10, 0, 0), "Head": up_rot(-10, 0, 0),
        "Shoulder_L": up_rot(0, 12, 0), "Shoulder_R": up_rot(0, -12, 0),
        "UpperArm_R": limb_R(156, 22, 0), "Forearm_R": limb_R(28, -14, 0),
        "UpperArm_L": limb_L(156, 22, 0), "Forearm_L": limb_L(28, -14, 0),
        "Thigh_L": limb_L(14, 8, 0), "Shin_L": limb_L(-18, 0, 0),
        "Thigh_R": limb_R(14, 8, 0), "Shin_R": limb_R(-18, 0, 0),
    }
    a_slam = {
        "Pelvis": up_rot(18, 0, 0), "Spine": up_rot(34, 0, 0), "Chest": up_rot(14, 0, 0), "Head": up_rot(-20, 0, 0),
        "UpperArm_R": limb_R(46, -6, 0), "Forearm_R": limb_R(18, -10, 0),
        "UpperArm_L": limb_L(46, -6, 0), "Forearm_L": limb_L(18, -10, 0),
        "Thigh_L": limb_L(34, 10, 0), "Shin_L": limb_L(-46, 0, 0),
        "Thigh_R": limb_R(30, 10, 0), "Shin_R": limb_R(-42, 0, 0),
    }
    author_action(arm_obj, "attack", 34, [
        (0,  idle_a,  {"Pelvis": (0, 0, 0)}),
        (11, a_raise, {"Pelvis": (0, 0.08 * s, 0.05 * s)}),
        (17, a_slam,  {"Pelvis": (0, -0.14 * s, -0.18 * s)}),
        (23, a_slam,  {"Pelvis": (0, -0.12 * s, -0.15 * s)}),
        (34, idle_a,  {"Pelvis": (0, 0, 0)}),
    ])

    d_stagger = {
        "Pelvis": up_rot(-10, 8, -6), "Spine": up_rot(-18, 10, -8), "Head": up_rot(-22, 0, 0),
        "UpperArm_R": limb_R(38, 42, 0), "Forearm_R": limb_R(40, 0, 0),
        "UpperArm_L": limb_L(34, 38, 0), "Forearm_L": limb_L(44, 0, 0),
        "Thigh_L": limb_L(24, 10, 0), "Shin_L": limb_L(-38, 0, 0),
    }
    d_flat = {
        "Root": up_rot(-88, 0, 6),
        "Spine": up_rot(-4, 4, 0), "Head": up_rot(10, 6, 8),
        "UpperArm_R": limb_R(12, 68, 0), "Forearm_R": limb_R(14, 0, 0),
        "UpperArm_L": limb_L(10, 64, 0), "Forearm_L": limb_L(18, 0, 0),
        "Thigh_L": limb_L(6, 12, 0), "Shin_L": limb_L(-10, 0, 0),
    }
    author_action(arm_obj, "death", 48, [
        (0,  idle_a,    {"Root": (0, 0, 0), "Pelvis": (0, 0, 0)}),
        (14, d_stagger, {"Root": (0, 0.08 * s, 0), "Pelvis": (0, 0, -0.16 * s)}),
        (32, d_flat,    {"Root": (0, 0.48 * s, 0.16 * s), "Pelvis": (0, 0, 0)}),
        (48, d_flat,    {"Root": (0, 0.48 * s, 0.16 * s), "Pelvis": (0, 0, 0)}),
    ])


def author_brawler_4_clips(arm_obj, scale: float = 1.12):
    """Subterranean Earth Warrior martial brawler animations: combat guard idle, agile stalk, two-fisted hook combo!"""
    s = scale
    idle_a = {
        "Pelvis": up_rot(4, -2, -12), "Spine": up_rot(6, 2, 10), "Chest": up_rot(4, 0, 8), "Head": up_rot(-4, 0, -6),
        "UpperArm_R": limb_R(32, 18, 0), "Forearm_R": limb_R(68, -22, 0),
        "UpperArm_L": limb_L(48, 14, 0), "Forearm_L": limb_L(62, -18, 0),
        "Thigh_L": limb_L(14, 6, 0), "Shin_L": limb_L(-18, 0, 0),
        "Thigh_R": limb_R(-6, 6, 0), "Shin_R": limb_R(-10, 0, 0),
    }
    idle_b = {
        "Pelvis": up_rot(2, 2, -6), "Spine": up_rot(2, -1, 4), "Chest": up_rot(0, 0, 4), "Head": up_rot(-6, 0, 4),
        "UpperArm_R": limb_R(38, 22, 0), "Forearm_R": limb_R(76, -24, 0),
        "UpperArm_L": limb_L(54, 18, 0), "Forearm_L": limb_L(70, -20, 0),
        "Thigh_L": limb_L(10, 6, 0), "Shin_L": limb_L(-14, 0, 0),
        "Thigh_R": limb_R(-4, 6, 0), "Shin_R": limb_R(-8, 0, 0),
    }
    author_action(arm_obj, "idle", 64, [
        (0,  idle_a, {"Pelvis": (0, 0, -0.025 * s)}),
        (32, idle_b, {"Pelvis": (0, 0,  0.015 * s)}),
        (64, idle_a, {"Pelvis": (0, 0, -0.025 * s)}),
    ])

    wL = {
        "Pelvis": up_rot(5, 3, 10), "Spine": up_rot(6, -2, -8), "Head": up_rot(-4, 0, 0),
        "Thigh_L": limb_L(28, 4, 0), "Shin_L": limb_L(-10, 0, 0), "Foot_L": limb_L(10, 0, 0),
        "Thigh_R": limb_R(-22, 4, 0), "Shin_R": limb_R(-22, 0, 0), "Foot_R": limb_R(-14, 0, 0),
        "UpperArm_R": limb_R(38, 12, 0), "Forearm_R": limb_R(56, -14, 0),
        "UpperArm_L": limb_L(12, 12, 0), "Forearm_L": limb_L(46, -12, 0),
    }
    wP1 = {
        "Pelvis": up_rot(3, 0, 0), "Spine": up_rot(4, 0, 0), "Head": up_rot(-2, 0, 0),
        "Thigh_L": limb_L(6, 4, 0), "Shin_L": limb_L(-6, 0, 0),
        "Thigh_R": limb_R(12, 4, 0), "Shin_R": limb_R(-48, 0, 0),
        "UpperArm_R": limb_R(24, 14, 0), "Forearm_R": limb_R(54, -14, 0),
        "UpperArm_L": limb_L(24, 14, 0), "Forearm_L": limb_L(54, -14, 0),
    }
    wR = {
        "Pelvis": up_rot(5, -3, -10), "Spine": up_rot(6, 2, 8), "Head": up_rot(-4, 0, 0),
        "Thigh_R": limb_R(28, 4, 0), "Shin_R": limb_R(-10, 0, 0), "Foot_R": limb_R(10, 0, 0),
        "Thigh_L": limb_L(-22, 4, 0), "Shin_L": limb_L(-22, 0, 0), "Foot_L": limb_L(-14, 0, 0),
        "UpperArm_L": limb_L(38, 12, 0), "Forearm_L": limb_L(56, -14, 0),
        "UpperArm_R": limb_R(12, 12, 0), "Forearm_R": limb_R(46, -12, 0),
    }
    wP2 = {
        "Pelvis": up_rot(3, 0, 0), "Spine": up_rot(4, 0, 0), "Head": up_rot(-2, 0, 0),
        "Thigh_R": limb_R(6, 4, 0), "Shin_R": limb_R(-6, 0, 0),
        "Thigh_L": limb_L(12, 4, 0), "Shin_L": limb_L(-48, 0, 0),
        "UpperArm_R": limb_R(24, 14, 0), "Forearm_R": limb_R(54, -14, 0),
        "UpperArm_L": limb_L(24, 14, 0), "Forearm_L": limb_L(54, -14, 0),
    }
    author_action(arm_obj, "walk", 36, [
        (0,  wL,  {"Pelvis": ( 0.014 * s, 0, -0.022 * s)}),
        (9,  wP1, {"Pelvis": ( 0.000,     0,  0.024 * s)}),
        (18, wR,  {"Pelvis": (-0.014 * s, 0, -0.022 * s)}),
        (27, wP2, {"Pelvis": ( 0.000,     0,  0.024 * s)}),
        (36, wL,  {"Pelvis": ( 0.014 * s, 0, -0.022 * s)}),
    ])

    # Fierce stone-fisted jab + heavy haymaker punch!
    a_wind = {
        "Pelvis": up_rot(4, 0, -26), "Spine": up_rot(-4, -4, -30), "Head": up_rot(2, 0, 44),
        "UpperArm_R": limb_R(-12, 48, 0), "Forearm_R": limb_R(82, -16, 0),
        "UpperArm_L": limb_L(74, 12, 0), "Forearm_L": limb_L(32, -12, 0),
        "Thigh_L": limb_L(20, 6, 0), "Shin_L": limb_L(-24, 0, 0),
    }
    a_punch = {
        "Pelvis": up_rot(12, 0, 26), "Spine": up_rot(22, 6, 36), "Head": up_rot(-10, 0, -48),
        "UpperArm_R": limb_R(94, -14, 0), "Forearm_R": limb_R(14, -8, 0),
        "UpperArm_L": limb_L(-18, 28, 0), "Forearm_L": limb_L(72, -14, 0),
        "Thigh_L": limb_L(30, 8, 0), "Shin_L": limb_L(-34, 0, 0),
        "Thigh_R": limb_R(-14, 8, 0), "Shin_R": limb_R(-12, 0, 0),
    }
    author_action(arm_obj, "attack", 28, [
        (0,  idle_a,  {"Pelvis": (0, 0, 0)}),
        (8,  a_wind,  {"Pelvis": (0, 0.06 * s, -0.04 * s)}),
        (14, a_punch, {"Pelvis": (0, -0.18 * s, -0.07 * s)}),
        (19, a_punch, {"Pelvis": (0, -0.13 * s, -0.05 * s)}),
        (28, idle_a,  {"Pelvis": (0, 0, 0)}),
    ])

    d_stag = {
        "Pelvis": up_rot(-14, 6, -8), "Spine": up_rot(-24, 10, -10), "Head": up_rot(-24, 0, 0),
        "UpperArm_R": limb_R(42, 38, 0), "Forearm_R": limb_R(52, 0, 0),
        "UpperArm_L": limb_L(40, 34, 0), "Forearm_L": limb_L(56, 0, 0),
        "Thigh_L": limb_L(28, 8, 0), "Shin_L": limb_L(-42, 0, 0),
    }
    d_flat = {
        "Root": up_rot(-88, 0, 8), "Spine": up_rot(-6, 4, 0), "Head": up_rot(12, 8, 12),
        "UpperArm_R": limb_R(16, 66, 0), "Forearm_R": limb_R(18, 0, 0),
        "UpperArm_L": limb_L(12, 58, 0), "Forearm_L": limb_L(22, 0, 0),
    }
    author_action(arm_obj, "death", 46, [
        (0,  idle_a, {"Root": (0, 0, 0), "Pelvis": (0, 0, 0)}),
        (12, d_stag, {"Root": (0, 0.08 * s, 0), "Pelvis": (0, 0, -0.14 * s)}),
        (30, d_flat, {"Root": (0, 0.45 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
        (46, d_flat, {"Root": (0, 0.45 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
    ])


def author_guardian_halberd_4_clips(arm_obj, scale: float = 1.46):
    """Ancient Guardian temple sentinel clips: shielded vigilance idle, heavy colossus march, halberd sweep cleave!"""
    s = scale
    idle_a = {
        "Pelvis": up_rot(1, -1, -6), "Spine": up_rot(2, 1, 4), "Chest": up_rot(1, 0, 4), "Head": up_rot(-2, 0, 4),
        "UpperArm_R": limb_R(14, 8, 0), "Forearm_R": limb_R(28, -4, 0),
        "UpperArm_L": limb_L(24, 14, 0), "Forearm_L": limb_L(42, -16, 0),
        "Thigh_L": limb_L(6, 4, 0), "Shin_L": limb_L(-8, 0, 0),
        "Thigh_R": limb_R(2, 4, 0), "Shin_R": limb_R(-4, 0, 0),
        "Cape_Back": cape_rot(4, -2),
    }
    idle_b = {
        "Pelvis": up_rot(-1, 1, 4), "Spine": up_rot(-2, -1, -2), "Chest": up_rot(-3, 0, -2), "Head": up_rot(-4, 0, -8),
        "UpperArm_R": limb_R(18, 10, 0), "Forearm_R": limb_R(32, -6, 0),
        "UpperArm_L": limb_L(28, 16, 0), "Forearm_L": limb_L(46, -18, 0),
        "Thigh_L": limb_L(4, 4, 0), "Shin_L": limb_L(-6, 0, 0),
        "Thigh_R": limb_R(6, 4, 0), "Shin_R": limb_R(-8, 0, 0),
        "Cape_Back": cape_rot(8, 3),
    }
    author_action(arm_obj, "idle", 72, [
        (0,  idle_a, {"Pelvis": (0, 0, -0.010 * s)}),
        (36, idle_b, {"Pelvis": (0, 0,  0.016 * s)}),
        (72, idle_a, {"Pelvis": (0, 0, -0.010 * s)}),
    ])

    wL = {
        "Pelvis": up_rot(3, 4, 8), "Spine": up_rot(3, -2, -6), "Head": up_rot(-2, 0, 0),
        "Thigh_L": limb_L(22, 5, 0), "Shin_L": limb_L(-8, 0, 0), "Foot_L": limb_L(8, 0, 0),
        "Thigh_R": limb_R(-18, 5, 0), "Shin_R": limb_R(-18, 0, 0), "Foot_R": limb_R(-12, 0, 0),
        "UpperArm_R": limb_R(24, 10, 0), "Forearm_R": limb_R(34, -4, 0),
        "UpperArm_L": limb_L(18, 16, 0), "Forearm_L": limb_L(46, -16, 0),
        "Cape_Back": cape_rot(10, -4),
    }
    wP1 = {
        "Pelvis": up_rot(2, 0, 0), "Spine": up_rot(2, 0, 0), "Head": up_rot(-2, 0, 0),
        "Thigh_L": limb_L(4, 5, 0), "Shin_L": limb_L(-4, 0, 0),
        "Thigh_R": limb_R(10, 5, 0), "Shin_R": limb_R(-38, 0, 0),
        "UpperArm_R": limb_R(16, 10, 0), "Forearm_R": limb_R(30, -4, 0),
        "UpperArm_L": limb_L(22, 16, 0), "Forearm_L": limb_L(44, -16, 0),
        "Cape_Back": cape_rot(7, 0),
    }
    wR = {
        "Pelvis": up_rot(3, -4, -8), "Spine": up_rot(3, 2, 6), "Head": up_rot(-2, 0, 0),
        "Thigh_R": limb_R(22, 5, 0), "Shin_R": limb_R(-8, 0, 0), "Foot_R": limb_R(8, 0, 0),
        "Thigh_L": limb_L(-18, 5, 0), "Shin_L": limb_L(-18, 0, 0), "Foot_L": limb_L(-12, 0, 0),
        "UpperArm_R": limb_R(10, 10, 0), "Forearm_R": limb_R(28, -4, 0),
        "UpperArm_L": limb_L(28, 16, 0), "Forearm_L": limb_L(48, -16, 0),
        "Cape_Back": cape_rot(10, 4),
    }
    wP2 = {
        "Pelvis": up_rot(2, 0, 0), "Spine": up_rot(2, 0, 0), "Head": up_rot(-2, 0, 0),
        "Thigh_R": limb_R(4, 5, 0), "Shin_R": limb_R(-4, 0, 0),
        "Thigh_L": limb_L(10, 5, 0), "Shin_L": limb_L(-38, 0, 0),
        "UpperArm_R": limb_R(16, 10, 0), "Forearm_R": limb_R(30, -4, 0),
        "UpperArm_L": limb_L(22, 16, 0), "Forearm_L": limb_L(44, -16, 0),
        "Cape_Back": cape_rot(7, 0),
    }
    author_action(arm_obj, "walk", 44, [
        (0,  wL,  {"Pelvis": ( 0.015 * s, 0, -0.022 * s)}),
        (11, wP1, {"Pelvis": ( 0.000,     0,  0.020 * s)}),
        (22, wR,  {"Pelvis": (-0.015 * s, 0, -0.022 * s)}),
        (33, wP2, {"Pelvis": ( 0.000,     0,  0.020 * s)}),
        (44, wL,  {"Pelvis": ( 0.015 * s, 0, -0.022 * s)}),
    ])

    # Mighty halberd overhead-to-diagonal cleave w/ braced tower shield!
    a_up = {
        "Pelvis": up_rot(-4, 0, -18), "Spine": up_rot(-12, -4, -22), "Head": up_rot(-4, 0, 26),
        "UpperArm_R": limb_R(138, 32, 0), "Forearm_R": limb_R(28, -8, 0),
        "UpperArm_L": limb_L(42, 12, 0), "Forearm_L": limb_L(58, -28, 0),
        "Thigh_L": limb_L(16, 6, 0), "Shin_L": limb_L(-20, 0, 0),
        "Cape_Back": cape_rot(14, 6),
    }
    a_cleave = {
        "Pelvis": up_rot(12, 0, 18), "Spine": up_rot(24, 6, 26), "Head": up_rot(-12, 0, -28),
        "UpperArm_R": limb_R(34, -22, 0), "Forearm_R": limb_R(14, -12, 0), "Hand_R": limb_R(-32, 0, 0),
        "UpperArm_L": limb_L(18, 26, 0), "Forearm_L": limb_L(44, -10, 0),
        "Thigh_L": limb_L(28, 8, 0), "Shin_L": limb_L(-34, 0, 0),
        "Thigh_R": limb_R(-10, 8, 0), "Shin_R": limb_R(-14, 0, 0),
        "Cape_Back": cape_rot(18, -8),
    }
    author_action(arm_obj, "attack", 34, [
        (0,  idle_a,   {"Pelvis": (0, 0, 0)}),
        (11, a_up,     {"Pelvis": (0, 0.06 * s, 0.03 * s)}),
        (17, a_cleave, {"Pelvis": (0, -0.16 * s, -0.09 * s)}),
        (23, a_cleave, {"Pelvis": (0, -0.12 * s, -0.07 * s)}),
        (34, idle_a,   {"Pelvis": (0, 0, 0)}),
    ])

    d_kneel = {
        "Pelvis": up_rot(-10, 6, -8), "Spine": up_rot(-18, 8, -10), "Head": up_rot(-22, 0, 0),
        "UpperArm_R": limb_R(32, 34, 0), "Forearm_R": limb_R(40, 0, 0),
        "UpperArm_L": limb_L(30, 32, 0), "Forearm_L": limb_L(46, 0, 0),
        "Thigh_L": limb_L(34, 8, 0), "Shin_L": limb_L(-56, 0, 0),
        "Thigh_R": limb_R(18, 8, 0), "Shin_R": limb_R(-36, 0, 0),
    }
    d_flat = {
        "Root": up_rot(-88, 0, 8), "Spine": up_rot(-4, 4, 0), "Head": up_rot(10, 6, 10),
        "UpperArm_R": limb_R(14, 64, 0), "Forearm_R": limb_R(14, 0, 0),
        "UpperArm_L": limb_L(14, 58, 0), "Forearm_L": limb_L(24, 0, 0),
    }
    author_action(arm_obj, "death", 50, [
        (0,  idle_a,  {"Root": (0, 0, 0), "Pelvis": (0, 0, 0)}),
        (15, d_kneel, {"Root": (0, 0.06 * s, 0), "Pelvis": (0, 0, -0.22 * s)}),
        (34, d_flat,  {"Root": (0, 0.46 * s, 0.16 * s), "Pelvis": (0, 0, 0)}),
        (50, d_flat,  {"Root": (0, 0.46 * s, 0.16 * s), "Pelvis": (0, 0, 0)}),
    ])


# ==============================================================================
# 1. HILL GIANT (3,000-4,200 tris — Hulking Muscular Primitive Giant!)
# ==============================================================================
def build_hill_giant_glb():
    clear_scene()
    s = 1.50  # ~2.68m towering brutal giant
    arm_obj = create_armature(
        "HillGiantRig",
        make_human_bone_defs(scale=s, shoulder_w=0.27, hip_x=0.135, hunch_y=-0.06),
    )
    g = _bone_coords(scale=s, shoulder_w=0.27, hip_x=0.135, hunch_y=-0.06)
    mb = HdosMeshBuilder("HillGiant_Body")
    mb_fur = HdosMeshBuilder("HillGiant_HairFur")

    c_skin, c_skin_d, c_skin_hi = "#9E8C68", "#746446", "#B6A37C"
    c_hair, c_hair_d = "#402B1A", "#26180D"
    c_hide, c_hide_d, c_belt, c_stitch = "#8C522A", "#64381A", "#482A14", "#D8C8A2"
    c_bone = "#ECE4CC"
    c_club, c_club_d = "#6E4624", "#442A14"

    # Broad hulking muscular torso w/ pot-belly & heavy chest pecs
    sculpt_muscular_torso(
        mb, g, c_skin, c_skin_d, c_skin_hi, c_pelvis=c_hide_d,
        hip_w=0.225, waist_w=0.225, chest_w=0.31, chest_d=0.195,
        pot_belly=0.68, n_sides=12,
    )
    sculpt_muscular_arms(mb, g, c_skin, c_skin_d, c_skin_hi, arm_scale=1.18, n_sides=10)
    sculpt_muscular_legs(mb, g, c_skin, c_skin_d, c_foot=c_skin_d, leg_scale=1.12, foot_style="barefoot", n_sides=10)

    # Stitched hide loincloth w/ prominent bright ivory bone clasp!
    sculpt_loincloth(
        mb, g, c_hide, c_hide_d, c_belt, c_stitch=c_stitch, c_clasp="#F6EFE0",
        waist_rx=0.240, waist_ry=0.185, apron_len=0.38, stitches=True, bone_clasp=True,
    )
    # Primitive leather wrist wraps
    for side, sx in (("L", 1.0), ("R", -1.0)):
        fa = f"Forearm_{side}"
        mb.add_loft([
            {"c": (sx * (g["sw"] + 0.034 * s), g["hy"] - 0.018 * s, g["z_wri"] + 0.01 * s), "rx": 0.072 * s, "ry": 0.074 * s, "n": 8, "w": {fa: 0.8, f"Hand_{side}": 0.2}},
            {"c": (sx * (g["sw"] + 0.032 * s), g["hy"] - 0.008 * s, g["z_wri"] + 0.09 * s), "rx": 0.082 * s, "ry": 0.084 * s, "n": 8, "w": {fa: 1.0}},
        ], color=c_belt, cap_bottom=True, cap_top=True, smooth=True)

    # Primitive heavy-browed head w/ tangled hair & full shaggy beard!
    sculpt_giant_head(mb, g, c_skin, c_skin_d, c_eye_sclera="#DDD2B4", c_eye_iris="#26180C", head_scale=1.04, brow_heavy=1.25, tusks=False)
    hw = {"Head": 1.0}
    hy = g["hy"] * 1.15
    hz = g["z_head0"]
    mb_fur.add_lobe((0.0, hy + 0.018 * s, hz + 0.220 * s), (0.130 * s, 0.138 * s, 0.088 * s), c_hair, hw, subdiv=1, jitter=0.12, seed=11, smooth=True)
    # Tangled sweeping hair locks cascading around crown, temples & shoulders!
    for i in range(11):
        ang = -math.pi * 0.68 + (1.36 * math.pi * i / 10.0)
        ca, sa = math.sin(ang), math.cos(ang)
        mb_fur.add_fur_tuft(
            (ca * 0.115 * s, hy + sa * 0.120 * s, hz + 0.210 * s),
            direction=(ca * 0.42, sa * 0.42, -1.0),
            length=(0.27 + (i % 3) * 0.045) * s,
            width=0.064 * s,
            color=c_hair,
            tip_color=c_hair_d,
            weights=hw if i % 2 == 0 else {"Head": 0.75, "Chest": 0.25},
        )
    for bx in (-0.062, -0.020, 0.022, 0.064):
        mb_fur.add_fur_tuft(
            (bx * s, hy - 0.105 * s, hz + 0.212 * s),
            direction=(bx * 0.65, -0.45, -1.0),
            length=0.085 * s, width=0.046 * s,
            color=c_hair, tip_color=c_hair_d, weights=hw,
        )
    # Full tangled shaggy beard cascading onto upper chest!
    mb_fur.add_lobe((0.0, hy - 0.075 * s, hz + 0.002 * s), (0.098 * s, 0.078 * s, 0.095 * s), c_hair, hw, subdiv=1, jitter=0.14, seed=12, smooth=True)
    for k in range(7):
        u = (k - 3) / 3.0
        mb_fur.add_fur_tuft(
            (u * 0.085 * s, hy - (0.118 - abs(u) * 0.032) * s, hz + (0.022 + abs(u) * 0.02) * s),
            direction=(u * 0.20, -0.22, -1.0),
            length=(0.21 - abs(u) * 0.05) * s,
            width=0.048 * s,
            color=c_hair,
            tip_color=c_hair_d,
            weights=hw,
        )
    for k in range(6):
        ang = 2.0 * math.pi * k / 6.0
        mb_fur.add_lobe(
            (math.cos(ang) * 0.245 * s, math.sin(ang) * 0.185 * s, g["z_hip"] - 0.165 * s),
            (0.068 * s, 0.052 * s, 0.046 * s),
            c_hair, {"Pelvis": 0.6, "Thigh_L" if math.cos(ang) >= 0 else "Thigh_R": 0.4},
            subdiv=1, jitter=0.12, seed=20 + k, smooth=True,
        )

    # Giant knotted oak club tilted proudly upward & outward in Weapon_R!
    def build_oak_club(m):
        m.add_loft([
            {"c": (0.0, 0.0, -0.26), "rx": 0.048, "ry": 0.046, "n": 10},
            {"c": (0.0, 0.0, -0.12), "rx": 0.040, "ry": 0.040, "n": 10},
            {"c": (0.0, 0.0,  0.22), "rx": 0.048, "ry": 0.048, "n": 10},
            {"c": (0.0, 0.0,  0.56), "rx": 0.076, "ry": 0.080, "n": 10, "flute_amp": 0.06, "flute_freq": 5},
            {"c": (0.0, 0.0,  0.94), "rx": 0.138, "ry": 0.142, "n": 10, "flute_amp": 0.08, "flute_freq": 5},
            {"c": (0.0, 0.0,  1.26), "rx": 0.168, "ry": 0.164, "n": 10, "flute_amp": 0.09, "flute_freq": 5},
            {"c": (0.0, 0.0,  1.44), "rx": 0.122, "ry": 0.118, "n": 10},
            {"c": (0.0, 0.0,  1.52), "rx": 0.056, "ry": 0.054, "n": 10},
        ], color=c_club, ring_colors=[c_belt, c_belt, c_club_d, c_club, c_club, c_club_d, c_club], cap_bottom=True, cap_top=True, smooth=True)
        m.add_lobe((0.0, 0.0, -0.27), (0.058, 0.058, 0.045), c_club_d, subdiv=1, smooth=True)
        for gz in (-0.10, 0.04):
            m.add_ring((0.0, 0.0, gz), 0.046, 0.012, color=c_belt, major_seg=8, minor_seg=5, smooth=True)
        for idx, (ang, cz, rad, stub) in enumerate((
            (0.3,  0.96, 0.056, True),
            (1.9,  1.18, 0.066, True),
            (3.4,  1.06, 0.058, False),
            (4.8,  1.30, 0.062, True),
            (1.0,  1.36, 0.050, False),
        )):
            cx, cy = math.cos(ang) * 0.155, math.sin(ang) * 0.155
            m.add_lobe((cx, cy, cz), (rad, rad, rad * 1.15), c_club_d, subdiv=1, jitter=0.14, seed=50 + idx, smooth=True)
            if stub:
                m.add_cone(
                    (cx * 0.95, cy * 0.95, cz),
                    rad * 0.65, rad * 0.25, 0.095,
                    color=c_club, n_sides=6,
                    rot_euler=(math.radians(65) * math.sin(ang), -math.radians(65) * math.cos(ang), 0.0),
                    smooth=False,
                )
        m.add_ring((0.0, 0.0, 0.78), 0.118, 0.018, color=c_stitch, major_seg=10, minor_seg=5, smooth=True)

    add_tilted_weapon_to_mb(mb, arm_obj, "Weapon_R", build_oak_club, pitch_up_deg=34.0, yaw_out_deg=14.0)

    mb.finalize(make_hdos_material("HDOS_HillGiant_Body", pbr="matte"), arm_obj)
    mb_fur.finalize(make_hdos_material("HDOS_HillGiant_HairFur", pbr="fur"), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", hunch_pitch=11.0, heavy=True)
    return _export_and_validate("hill_giant")


# ==============================================================================
# 2. MOSS GIANT (3,200-4,400 tris — Ancient Hunched Forest Giant!)
# ==============================================================================
def build_moss_giant_glb():
    clear_scene()
    s = 1.54  # ~2.80m ancient hunched woodland colossus
    arm_obj = create_armature(
        "MossGiantRig",
        make_human_bone_defs(scale=s, shoulder_w=0.28, hip_x=0.135, hunch_y=-0.075),
    )
    g = _bone_coords(scale=s, shoulder_w=0.28, hip_x=0.135, hunch_y=-0.075)
    mb_bark = HdosMeshBuilder("MossGiant_Bark")
    mb_moss = HdosMeshBuilder("MossGiant_MossVines")
    mb_eye = HdosMeshBuilder("MossGiant_GlowEyes")

    c_bark, c_bark_d, c_bark_hi = "#5C513B", "#3C3424", "#766A4E"
    c_moss, c_moss_hi, c_moss_d = "#3A8228", "#64B43E", "#24541A"
    c_vine = "#2E6020"
    c_stone = "#747A72"
    c_glow = "#DCF848"

    # Gnarled fluted bark torso, limbs & rooted barefoot toes!
    sculpt_muscular_torso(
        mb_bark, g, c_bark, c_bark_d, c_bark_hi, c_pelvis=c_bark_d,
        hip_w=0.225, waist_w=0.215, chest_w=0.325, chest_d=0.20,
        pot_belly=0.28, flute_amp=0.055, flute_freq=7, n_sides=12,
    )
    sculpt_muscular_arms(mb_bark, g, c_bark, c_bark_d, c_bark_hi, arm_scale=1.18, n_sides=10)
    sculpt_muscular_legs(mb_bark, g, c_bark, c_bark_d, c_foot=c_bark_d, leg_scale=1.14, foot_style="barefoot", n_sides=10)

    # Bark-and-moss loincloth + root girdle
    sculpt_loincloth(
        mb_moss, g, c_moss, c_moss_d, c_bark_d, c_stitch=c_vine,
        waist_rx=0.242, waist_ry=0.185, apron_len=0.40, stitches=False, bone_clasp=False,
    )

    # Root-knotted shoulders (gnarled twisted wooden roots arching visibly OVER layered moss pads!)
    hy = g["hy"]
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa = f"UpperArm_{side}", f"Forearm_{side}"
        w_sh = {"Chest": 0.55, ua: 0.45}
        # Prominent twisted bark root-knots arching boldly over shoulder & collar
        mb_bark.add_limb([
            ((sx * 0.14 * s, hy + 0.06 * s, g["z_neck"] + 0.01 * s), 0.056 * s, 0.048 * s, {"Chest": 0.85, ua: 0.15}),
            ((sx * 0.27 * s, hy - 0.01 * s, g["z_sh"] + 0.12 * s),   0.064 * s, 0.054 * s, w_sh),
            ((sx * 0.35 * s, hy - 0.05 * s, g["z_sh"] - 0.04 * s),   0.042 * s, 0.036 * s, {ua: 0.85, "Chest": 0.15}),
        ], color=c_bark_d, n_sides=7, smooth=True)
        mb_bark.add_limb([
            ((sx * 0.18 * s, hy - 0.09 * s, g["z_sh"] + 0.07 * s),   0.040 * s, 0.036 * s, {"Chest": 0.7, ua: 0.3}),
            ((sx * 0.32 * s, hy + 0.05 * s, g["z_sh"] + 0.06 * s),   0.046 * s, 0.040 * s, w_sh),
            ((sx * 0.34 * s, hy + 0.08 * s, g["z_sh"] - 0.12 * s),   0.024 * s, 0.022 * s, {ua: 1.0}),
        ], color=c_bark, n_sides=6, smooth=True)

        # Lush multi-layered multi-tone moss pads blanketing shoulders, back & forearms!
        sculpt_moss_pad(mb_moss, (sx * 0.25 * s, hy + 0.02 * s, g["z_sh"] + 0.090 * s), (0.145 * s, 0.145 * s, 0.092 * s), c_moss_d, c_moss_hi, w_sh, layers=3, seed=30 + int(sx * 5), subdiv_main=1)
        sculpt_moss_pad(mb_moss, (sx * 0.16 * s, hy + 0.15 * s, g["z_chest"] + 0.12 * s), (0.14 * s, 0.12 * s, 0.13 * s), c_moss_d, c_moss, {"Chest": 1.0}, layers=2, seed=40 + int(sx * 5), subdiv_main=1)
        sculpt_moss_pad(mb_moss, (sx * (g["sw"] + 0.045 * s), hy + 0.03 * s, (g["z_elb"] + g["z_wri"]) * 0.5), (0.068 * s, 0.070 * s, 0.092 * s), c_moss, c_moss_hi, {fa: 1.0}, layers=2, seed=50 + int(sx * 5), subdiv_main=1)
        sculpt_moss_pad(mb_moss, (sx * g["hx"], -0.078 * s, g["z_knee"] + 0.02 * s), (0.060 * s, 0.048 * s, 0.065 * s), c_moss, c_moss_hi, {f"Thigh_{side}": 0.5, f"Shin_{side}": 0.5}, layers=1, seed=60 + int(sx * 5), subdiv_main=1)

    sculpt_moss_pad(mb_moss, (0.0, hy + 0.165 * s, g["z_neck"] - 0.03 * s), (0.20 * s, 0.14 * s, 0.130 * s), c_moss, c_moss_hi, {"Chest": 1.0}, layers=3, seed=71, subdiv_main=1)

    # Tangled vines routed cleanly proud of chest & belly (zero clipping!) + hanging tendrils!
    mb_moss.add_limb([
        ((-0.24 * s, hy - 0.14 * s, g["z_sh"] + 0.04 * s),    0.026 * s, 0.022 * s, {"Chest": 1.0}),
        ((-0.05 * s, hy - 0.245 * s, g["z_chest"] + 0.05 * s), 0.026 * s, 0.022 * s, {"Chest": 1.0}),
        (( 0.14 * s, hy - 0.248 * s, g["z_spine"] + 0.04 * s), 0.024 * s, 0.020 * s, {"Spine": 1.0}),
        (( 0.25 * s, hy - 0.12 * s, g["z_hip"] + 0.08 * s),   0.022 * s, 0.020 * s, {"Pelvis": 1.0}),
    ], color=c_vine, n_sides=6, smooth=True)
    for idx, (vx, vy, vz, vlen, vw) in enumerate((
        ( 0.30 * s, hy + 0.05 * s, g["z_sh"] + 0.02 * s, 0.30 * s, {"Chest": 0.4, "UpperArm_L": 0.6}),
        (-0.30 * s, hy + 0.06 * s, g["z_sh"] + 0.02 * s, 0.28 * s, {"Chest": 0.4, "UpperArm_R": 0.6}),
        ( 0.18 * s, hy + 0.18 * s, g["z_chest"] + 0.02 * s, 0.32 * s, {"Chest": 0.7, "Spine": 0.3}),
        (-0.16 * s, hy + 0.18 * s, g["z_chest"] + 0.04 * s, 0.30 * s, {"Chest": 0.7, "Spine": 0.3}),
    )):
        mb_moss.add_horn([
            ((vx, vy, vz), 0.022 * s),
            ((vx + math.sin(idx) * 0.03 * s, vy + 0.02 * s, vz - vlen * 0.5), 0.016 * s),
            ((vx - math.cos(idx) * 0.02 * s, vy + 0.01 * s, vz - vlen), 0.003 * s),
        ], color=c_vine, tip_color=c_moss_hi, n_sides=5, weights=vw, smooth=True)

    # Gnarled bark giant head w/ bright proud glowing woodland eyes, mossy mane, twig horns & mossy beard!
    sculpt_giant_head(mb_bark, g, c_bark, c_bark_d, head_scale=1.05, brow_heavy=1.20, add_eyes=False, add_ears=False)
    hw = {"Head": 1.0}
    hy_h = g["hy"] * 1.15
    hz = g["z_head0"]
    sculpt_moss_pad(mb_moss, (0.0, hy_h + 0.022 * s, hz + 0.240 * s), (0.140 * s, 0.145 * s, 0.082 * s), c_moss_d, c_moss_hi, hw, layers=3, seed=81, subdiv_main=1)
    for sx in (-1.0, 1.0):
        mb_bark.add_horn([
            ((sx * 0.095 * s, hy_h - 0.02 * s, hz + 0.21 * s), 0.028 * s),
            ((sx * 0.175 * s, hy_h + 0.02 * s, hz + 0.29 * s), 0.018 * s),
            ((sx * 0.215 * s, hy_h + 0.05 * s, hz + 0.38 * s), 0.003 * s),
        ], color=c_bark_d, tip_color=c_bark, n_sides=6, weights=hw, smooth=True)
        # Bright proud glowing woodland eyes clearly visible beneath gnarled brow!
        mb_eye.add_lobe((sx * 0.048 * s, hy_h - 0.132 * s, hz + 0.132 * s), (0.026 * s, 0.018 * s, 0.018 * s), c_glow, hw, subdiv=1, smooth=True, ao_strength=0.02)
    mb_moss.add_lobe((0.0, hy_h - 0.072 * s, hz + 0.005 * s), (0.096 * s, 0.074 * s, 0.092 * s), c_moss, hw, subdiv=1, jitter=0.14, seed=82, smooth=True)
    for k in range(7):
        u = (k - 3) / 3.0
        mb_moss.add_fur_tuft(
            (u * 0.082 * s, hy_h - (0.118 - abs(u) * 0.03) * s, hz + 0.015 * s),
            direction=(u * 0.20, -0.18, -1.0),
            length=(0.20 - abs(u) * 0.05) * s,
            width=0.046 * s,
            color=c_moss,
            tip_color=c_moss_hi,
            weights=hw,
        )

    # Heavy mossy branch club tilted proudly upward & outward in Weapon_R!
    def build_moss_club_bark(m):
        m.add_limb([
            ((0.0,  0.0,  -0.26), 0.044, 0.044, None),
            ((0.0,  0.01,  0.22), 0.054, 0.052, None),
            ((0.02, -0.02, 0.72), 0.076, 0.080, None),
            ((0.0,  0.0,   1.18), 0.115, 0.110, None),
            ((0.0,  0.0,   1.42), 0.074, 0.072, None),
        ], color=c_bark_d, n_sides=8, smooth=True)
        m.add_lobe((0.0, 0.0, 1.24), (0.205, 0.195, 0.255), c_stone, subdiv=2, jitter=0.14, seed=91, smooth=False)
        for ang in (0.4, 2.5, 4.6):
            m.add_horn([
                ((math.cos(ang) * 0.08, math.sin(ang) * 0.08, 0.94), 0.042),
                ((math.cos(ang) * 0.19, math.sin(ang) * 0.19, 1.24), 0.030),
                ((math.cos(ang) * 0.14, math.sin(ang) * 0.14, 1.48), 0.008),
            ], color=c_bark, tip_color=c_bark_d, n_sides=6, smooth=True)

    def build_moss_club_foliage(m):
        sculpt_moss_pad(m, (0.10, -0.10, 1.36), (0.115, 0.110, 0.095), c_moss, c_moss_hi, layers=2, seed=92, subdiv_main=1)
        sculpt_moss_pad(m, (-0.11, 0.09, 1.14), (0.110, 0.100, 0.105), c_moss_d, c_moss, layers=2, seed=93, subdiv_main=1)
        for vz in (0.60, 0.88):
            m.add_ring((0.0, 0.0, vz), 0.092 + (vz - 0.60) * 0.09, 0.018, color=c_vine, major_seg=8, minor_seg=5, smooth=True)

    add_tilted_weapon_to_mb(mb_bark, arm_obj, "Weapon_R", build_moss_club_bark, pitch_up_deg=32.0, yaw_out_deg=14.0)
    add_tilted_weapon_to_mb(mb_moss, arm_obj, "Weapon_R", build_moss_club_foliage, pitch_up_deg=32.0, yaw_out_deg=14.0)

    mb_bark.finalize(make_hdos_material("HDOS_MossGiant_Bark", pbr="matte"), arm_obj)
    mb_moss.finalize(make_hdos_material("HDOS_MossGiant_Moss", pbr="fur"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_MossGiant_Eyes", pbr="emissive", emissive_hex=c_glow, emissive_strength=1.9), arm_obj, ao_vertical_strength=0.0, ao_cavity_strength=0.0)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", hunch_pitch=12.0, heavy=True)
    return _export_and_validate("moss_giant")


# ==============================================================================
# 3. ICE GIANT (3,200-4,400 tris — Towering Asgarnian Frost Giant!)
# ==============================================================================
def build_ice_giant_glb():
    clear_scene()
    s = 1.54  # ~2.82m towering frost titan
    arm_obj = create_armature(
        "IceGiantRig",
        make_human_bone_defs(scale=s, shoulder_w=0.275, hip_x=0.135, hunch_y=-0.045),
    )
    g = _bone_coords(scale=s, shoulder_w=0.275, hip_x=0.135, hunch_y=-0.045)
    mb_body = HdosMeshBuilder("IceGiant_Body")
    mb_ice = HdosMeshBuilder("IceGiant_CrystalIce")
    mb_glow = HdosMeshBuilder("IceGiant_FrostGlow")

    c_skin, c_skin_d, c_skin_hi = "#9EC8E2", "#5A84A8", "#C4E4F8"
    c_frost_hair, c_frost_d = "#E6F4FC", "#8AA8C0"
    c_pelt, c_pelt_d, c_belt = "#364456", "#222C38", "#263240"
    c_ice, c_ice_hi, c_ice_d = "#4AB8F2", "#E4FAFF", "#2876BA"
    c_cyan = "#68F6FF"

    # Pale glacier-blue muscular body w/ chiseled chest & abs
    sculpt_muscular_torso(
        mb_body, g, c_skin, c_skin_d, c_skin_hi, c_pelvis=c_pelt_d,
        hip_w=0.215, waist_w=0.195, chest_w=0.315, chest_d=0.192,
        pot_belly=0.0, abs_relief=True, n_sides=12,
    )
    sculpt_muscular_arms(mb_body, g, c_skin, c_skin_d, c_skin_hi, arm_scale=1.16, n_sides=10)
    sculpt_muscular_legs(mb_body, g, c_skin, c_skin_d, c_foot=c_pelt_d, leg_scale=1.12, foot_style="wraps", n_sides=10)

    # Frost-rimmed tundra pelt loincloth
    sculpt_loincloth(
        mb_body, g, c_pelt, c_pelt_d, c_belt, c_stitch=c_frost_hair,
        waist_rx=0.232, waist_ry=0.175, apron_len=0.38, stitches=True, bone_clasp=False,
    )
    # Crystalline ice belt buckle!
    mb_ice.add_lobe((0.0, -0.205 * s, g["z_hip"] + 0.08 * s), (0.068 * s, 0.036 * s, 0.056 * s), c_ice_hi, {"Pelvis": 1.0}, subdiv=1, smooth=False)

    # Jagged translucent crystalline ice shards on shoulders, spine, forearms & knees!
    hy = g["hy"]
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa = f"UpperArm_{side}", f"Forearm_{side}"
        w_sh = {"Chest": 0.45, ua: 0.55}
        # Massive shoulder glacier crystal cluster
        sculpt_ice_cluster(
            mb_ice,
            (sx * 0.27 * s, hy, g["z_sh"] + 0.085 * s),
            (sx * 0.55, 0.12, 0.85),
            count=5, scale=0.26 * s, c_main=c_ice, c_tip=c_ice_hi, weights=w_sh, seed=101 + int(sx * 7),
        )
        # Jagged forearm ice-gauntlet shards
        sculpt_ice_cluster(
            mb_ice,
            (sx * (g["sw"] + 0.052 * s), hy + 0.015 * s, (g["z_elb"] + g["z_wri"]) * 0.52),
            (sx * 0.85, 0.35, 0.30),
            count=3, scale=0.16 * s, c_main=c_ice, c_tip=c_ice_hi, weights={fa: 1.0}, seed=111 + int(sx * 7),
        )
        # Knee ice spikes
        sculpt_ice_cluster(
            mb_ice,
            (sx * g["hx"], -0.095 * s, g["z_knee"] + 0.02 * s),
            (sx * 0.22, -0.85, 0.42),
            count=2, scale=0.11 * s, c_main=c_ice, c_tip=c_ice_hi, weights={f"Thigh_{side}": 0.5, f"Shin_{side}": 0.5}, seed=121 + int(sx * 7),
        )
    # Dorsal glacial ice ridge down upper spine
    for k, (sz, sc_i) in enumerate(((g["z_neck"] - 0.02 * s, 0.19), (g["z_chest"] + 0.08 * s, 0.22), (g["z_chest"] - 0.06 * s, 0.16))):
        sculpt_ice_cluster(mb_ice, (0.0, hy + 0.17 * s, sz), (0.0, 0.85, 0.55), count=2, scale=sc_i * s, c_main=c_ice_d, c_tip=c_ice_hi, weights={"Chest": 1.0}, seed=130 + k)

    # Frost Giant Head: frosted beard, icy brow crystal crown & piercing cyan eyes!
    sculpt_giant_head(mb_body, g, c_skin, c_skin_d, head_scale=1.03, brow_heavy=1.25, add_eyes=False)
    hw = {"Head": 1.0}
    hy_h = g["hy"] * 1.15
    hz = g["z_head0"]
    # Glowing arctic eyes popping clearly under frosted crystal brow!
    for sx in (-1.0, 1.0):
        mb_glow.add_lobe((sx * 0.046 * s, hy_h - 0.132 * s, hz + 0.132 * s), (0.024 * s, 0.017 * s, 0.017 * s), c_cyan, hw, subdiv=1, smooth=True, ao_strength=0.02)
    # Jagged crystalline ice brow / crown crest!
    for k in range(5):
        ang = (k - 2) * 0.46
        sculpt_ice_cluster(
            mb_ice,
            (math.sin(ang) * 0.095 * s, hy_h - math.cos(ang) * 0.085 * s, hz + 0.22 * s),
            (math.sin(ang) * 0.50, -math.cos(ang) * 0.28, 0.85),
            count=2 if k == 2 else 1,
            scale=(0.165 if k == 2 else 0.115) * s,
            c_main=c_ice, c_tip=c_ice_hi, weights=hw, seed=140 + k,
        )
    # Frosted windswept hair & dramatic icicle-frosted beard!
    mb_body.add_lobe((0.0, hy_h + 0.018 * s, hz + 0.21 * s), (0.120 * s, 0.128 * s, 0.080 * s), c_frost_hair, hw, subdiv=2, jitter=0.08, seed=148, smooth=True)
    for i in range(9):
        ang = -math.pi * 0.62 + (1.24 * math.pi * i / 8.0)
        ca, sa = math.sin(ang), math.cos(ang)
        mb_body.add_fur_tuft(
            (ca * 0.108 * s, hy_h + sa * 0.114 * s, hz + 0.195 * s),
            direction=(ca * 0.45, sa * 0.45, -1.0),
            length=0.22 * s, width=0.050 * s,
            color=c_frost_hair, tip_color=c_frost_d, weights=hw,
        )
    mb_body.add_lobe((0.0, hy_h - 0.072 * s, hz + 0.005 * s), (0.092 * s, 0.072 * s, 0.095 * s), c_frost_hair, hw, subdiv=2, jitter=0.10, seed=149, smooth=True)
    for k in range(7):
        u = (k - 3) / 3.0
        target_mb = mb_ice if k in (1, 3, 5) else mb_body
        target_mb.add_fur_tuft(
            (u * 0.078 * s, hy_h - (0.115 - abs(u) * 0.03) * s, hz + 0.012 * s),
            direction=(u * 0.16, -0.18, -1.0),
            length=(0.23 - abs(u) * 0.06) * s,
            width=0.042 * s,
            color=c_frost_hair if target_mb is mb_body else c_ice,
            tip_color=c_ice_hi,
            weights=hw,
        )

    # Massive jagged ice-crystal club in Weapon_R!
    def build_ice_club_haft(m):
        m.add_loft([
            {"c": (0.0, 0.0, -0.28), "rx": 0.042, "ry": 0.042, "n": 8},
            {"c": (0.0, 0.0,  0.48), "rx": 0.056, "ry": 0.056, "n": 8},
        ], color=c_pelt_d, cap_bottom=True, cap_top=True, smooth=True)
        for gz in (-0.14, 0.0, 0.14, 0.36):
            m.add_ring((0.0, 0.0, gz), 0.052, 0.014, color=c_frost_hair, major_seg=8, minor_seg=5, smooth=True)

    def build_ice_club_crystals(m):
        # Faceted hexagonal glacial crystal club core
        m.add_loft([
            {"c": (0.0, 0.0, 0.42), "rx": 0.072, "ry": 0.072, "n": 6},
            {"c": (0.0, 0.0, 0.84), "rx": 0.148, "ry": 0.142, "n": 6},
            {"c": (0.0, 0.0, 1.24), "rx": 0.185, "ry": 0.175, "n": 6},
            {"c": (0.0, 0.0, 1.54), "rx": 0.025, "ry": 0.025, "n": 6},
        ], color=c_ice, ring_colors=[c_ice_d, c_ice, c_ice_hi], top_color=c_ice_hi, cap_bottom=True, cap_top=True, smooth=False)
        # Jagged protruding crystal blades along club head!
        for k in range(6):
            ang = k * math.pi / 3.0 + 0.25
            cz = 0.82 + (k % 2) * 0.28
            sculpt_ice_cluster(
                m,
                (math.cos(ang) * 0.135, math.sin(ang) * 0.135, cz),
                (math.cos(ang) * 0.72, math.sin(ang) * 0.72, 0.68),
                count=2, scale=0.22, c_main=c_ice, c_tip=c_ice_hi, seed=160 + k,
            )

    add_tilted_weapon_to_mb(mb_body, arm_obj, "Weapon_R", build_ice_club_haft, pitch_up_deg=34.0, yaw_out_deg=14.0)
    add_tilted_weapon_to_mb(mb_ice, arm_obj, "Weapon_R", build_ice_club_crystals, pitch_up_deg=34.0, yaw_out_deg=14.0)

    mb_body.finalize(make_hdos_material("HDOS_IceGiant_Body", pbr="matte"), arm_obj)
    mb_ice.finalize(make_hdos_material("HDOS_IceGiant_Ice", pbr="ice"), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_IceGiant_Glow", pbr="emissive", emissive_hex=c_cyan, emissive_strength=1.9), arm_obj, ao_vertical_strength=0.0, ao_cavity_strength=0.0)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", hunch_pitch=9.0, heavy=True)
    return _export_and_validate("ice_giant")


# ==============================================================================
# 4. CYCLOPS (3,200-4,400 tris — Warriors' Guild One-Eyed Battle-Scarred Titan!)
# ==============================================================================
def build_cyclops_glb():
    clear_scene()
    s = 1.44  # ~2.62m iconic Warriors' Guild one-eyed titan
    arm_obj = create_armature(
        "CyclopsRig",
        make_human_bone_defs(scale=s, shoulder_w=0.275, hip_x=0.132, hunch_y=-0.04),
    )
    g = _bone_coords(scale=s, shoulder_w=0.275, hip_x=0.132, hunch_y=-0.04)
    mb = HdosMeshBuilder("Cyclops_Body")
    mb_metal = HdosMeshBuilder("Cyclops_Iron")
    mb_eye = HdosMeshBuilder("Cyclops_GleamingEye")

    c_skin, c_skin_d, c_skin_hi, c_scar = "#C48E5E", "#92623B", "#D8A474", "#E4C4A4"
    c_hair, c_hair_d = "#3D2414", "#24140A"
    c_hide, c_hide_d, c_belt = "#5E3B22", "#3E2614", "#362012"
    c_iron, c_iron_hi, c_iron_d = "#6E7682", "#9DA6B4", "#464C56"
    c_tusk = "#EFE6CC"

    # Massive muscular titan body
    sculpt_muscular_torso(
        mb, g, c_skin, c_skin_d, c_skin_hi, c_pelvis=c_hide_d,
        hip_w=0.215, waist_w=0.205, chest_w=0.315, chest_d=0.192,
        pot_belly=0.22, n_sides=14,
    )
    sculpt_muscular_arms(mb, g, c_skin, c_skin_d, c_skin_hi, arm_scale=1.18, n_sides=10)
    sculpt_muscular_legs(mb, g, c_skin, c_skin_d, c_foot=c_skin_d, leg_scale=1.14, foot_style="barefoot", n_sides=10)

    # Battle scars across pectoral & right shoulder!
    hy = g["hy"]
    mb.add_box((-0.11 * s, hy - 0.218 * s, g["z_chest"] + 0.08 * s), (0.14 * s, 0.012 * s, 0.016 * s), color=c_scar, weights={"Chest": 1.0}, rot_euler=(0.0, math.radians(32), math.radians(-14)), smooth=False)
    mb.add_box((-0.09 * s, hy - 0.216 * s, g["z_chest"] + 0.04 * s), (0.10 * s, 0.012 * s, 0.013 * s), color=c_scar, weights={"Chest": 1.0}, rot_euler=(0.0, math.radians(32), math.radians(-14)), smooth=False)

    # Layered battle-kilt w/ studded iron war-belt!
    sculpt_loincloth(
        mb, g, c_hide, c_hide_d, c_belt, c_stitch=c_tusk,
        waist_rx=0.236, waist_ry=0.178, apron_len=0.39, stitches=True, bone_clasp=False,
    )
    mb_metal.add_box((0.0, -0.200 * s, g["z_hip"] + 0.08 * s), (0.135 * s, 0.044 * s, 0.105 * s), color=c_iron, bevel=0.014 * s, weights={"Pelvis": 1.0}, smooth=False)
    mb_metal.add_lobe((0.0, -0.222 * s, g["z_hip"] + 0.08 * s), (0.036 * s, 0.022 * s, 0.036 * s), c_iron_hi, {"Pelvis": 1.0}, subdiv=1, smooth=True)

    # Iron-riveted diagonal shoulder harness routed cleanly proud OVER chest (zero skin clipping!)
    cw = {"Chest": 1.0}
    harness_pts = [
        (( 0.24 * s, hy - 0.13 * s,  g["z_sh"] + 0.05 * s),    0.050 * s, 0.024 * s, cw),
        (( 0.10 * s, hy - 0.242 * s, g["z_chest"] + 0.08 * s), 0.052 * s, 0.024 * s, cw),
        ((-0.07 * s, hy - 0.248 * s, g["z_spine"] + 0.07 * s), 0.050 * s, 0.024 * s, {"Spine": 0.6, "Chest": 0.4}),
        ((-0.22 * s, hy - 0.145 * s, g["z_hip"] + 0.08 * s),   0.048 * s, 0.024 * s, {"Pelvis": 0.7, "Spine": 0.3}),
    ]
    mb.add_limb(harness_pts, color=c_belt, n_sides=8, smooth=True)
    # Rear return strap across back
    mb.add_limb([
        (( 0.24 * s, hy + 0.13 * s,  g["z_sh"] + 0.05 * s),    0.048 * s, 0.024 * s, cw),
        (( 0.02 * s, hy + 0.215 * s, g["z_chest"] + 0.02 * s), 0.048 * s, 0.024 * s, cw),
        ((-0.22 * s, hy + 0.13 * s,  g["z_hip"] + 0.08 * s),   0.046 * s, 0.024 * s, {"Pelvis": 0.7, "Spine": 0.3}),
    ], color=c_belt, n_sides=8, smooth=True)
    # Gleaming forged iron rivets studded along diagonal harness!
    for rx, ry, rz, rw in (
        ( 0.18 * s, hy - 0.195 * s, g["z_chest"] + 0.14 * s, cw),
        ( 0.09 * s, hy - 0.262 * s, g["z_chest"] + 0.07 * s, cw),
        (-0.01 * s, hy - 0.268 * s, g["z_chest"] - 0.02 * s, {"Spine": 0.5, "Chest": 0.5}),
        (-0.10 * s, hy - 0.252 * s, g["z_spine"] + 0.03 * s, {"Spine": 0.8, "Pelvis": 0.2}),
        (-0.19 * s, hy - 0.185 * s, g["z_hip"] + 0.11 * s,   {"Pelvis": 1.0}),
    ):
        mb_metal.add_lobe((rx, ry, rz), (0.024 * s, 0.018 * s, 0.024 * s), c_iron_hi, rw, subdiv=1, smooth=True)

    # Heavy iron-riveted shoulder pauldron (left) w/ spikes & iron ring collar + iron forearm bracers!
    w_pl = {"Chest": 0.45, "UpperArm_L": 0.55}
    mb_metal.add_armor_plate(
        (0.285 * s, hy, g["z_sh"] + 0.065 * s),
        width=0.22 * s, height=0.20 * s, depth=0.044 * s,
        color=c_iron, trim_color=c_iron_hi, curvature=0.35,
        weights=w_pl, rot_euler=(math.radians(8), math.radians(-42), math.radians(-90)),
    )
    mb_metal.add_armor_plate(
        (0.320 * s, hy, g["z_sh"] - 0.045 * s),
        width=0.20 * s, height=0.14 * s, depth=0.038 * s,
        color=c_iron_d, trim_color=c_iron, curvature=0.35,
        weights=w_pl, rot_euler=(math.radians(8), math.radians(-62), math.radians(-90)),
    )
    for sp_y in (-0.055, 0.0, 0.055):
        mb_metal.add_cone(
            (0.305 * s, hy + sp_y * s, g["z_sh"] + 0.115 * s),
            0.024 * s, 0.002 * s, 0.095 * s,
            color=c_iron_hi, n_sides=6, weights=w_pl,
            rot_euler=(sp_y * 2.2, math.radians(38), 0.0), smooth=False,
        )
    # Iron forearm bracers sized cleanly outside muscular forearms (zero skin poke-through!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        fa = f"Forearm_{side}"
        mb_metal.add_loft([
            {"c": (sx * (g["sw"] + 0.035 * s), hy - 0.018 * s, g["z_wri"] + 0.02 * s), "rx": 0.086 * s, "ry": 0.090 * s, "n": 10, "w": {fa: 0.85, f"Hand_{side}": 0.15}},
            {"c": (sx * (g["sw"] + 0.032 * s), hy - 0.004 * s, g["z_wri"] + 0.14 * s), "rx": 0.104 * s, "ry": 0.108 * s, "n": 10, "w": {fa: 1.0}},
        ], color=c_iron, ring_colors=[c_iron_d], cap_bottom=True, cap_top=True, smooth=False)

    # ICONIC ONE-EYED CYCLOPS HEAD: huge single gleaming eye completely unobstructed above broad nose!
    sculpt_giant_head(mb, g, c_skin, c_skin_d, head_scale=1.06, brow_heavy=1.25, tusks=True, c_tusk=c_tusk, add_eyes=False, nose_z_off=-0.028)
    hw = {"Head": 1.0}
    hy_h = g["hy"] * 1.15
    hz = g["z_head0"]
    # Prominent curved eyelids & orbital socket framing ONE HUGE EXPRESSIVE CENTRAL EYE!
    mb.add_lobe((0.0, hy_h - 0.112 * s, hz + 0.142 * s), (0.082 * s, 0.034 * s, 0.058 * s), c_skin_d, hw, subdiv=1, smooth=True)
    mb.add_wedge((0.0, hy_h - 0.152 * s, hz + 0.190 * s), (0.148 * s, 0.048 * s, 0.024 * s), taper_top=(0.82, 0.72), color=c_skin_d, weights=hw, rot_euler=(math.radians(-8), 0, 0), smooth=True)
    mb.add_wedge((0.0, hy_h - 0.144 * s, hz + 0.098 * s), (0.118 * s, 0.032 * s, 0.016 * s), taper_top=(0.90, 0.82), color=c_skin_d, weights=hw, smooth=True)
    # Huge gleaming single eyeball (`ice` material for glossy wet corneal reflection!)
    mb_eye.add_lobe((0.0, hy_h - 0.136 * s, hz + 0.144 * s), (0.068 * s, 0.040 * s, 0.048 * s), "#FCF9F0", hw, subdiv=2, smooth=True, ao_strength=0.04)
    mb_eye.add_lobe((0.0, hy_h - 0.170 * s, hz + 0.144 * s), (0.038 * s, 0.018 * s, 0.036 * s), "#EE8C14", hw, subdiv=1, smooth=True, ao_strength=0.03)
    mb_eye.add_lobe((0.0, hy_h - 0.184 * s, hz + 0.144 * s), (0.018 * s, 0.011 * s, 0.021 * s), "#100E10", hw, subdiv=1, smooth=True, ao_strength=0.02)
    mb_eye.add_lobe((0.022 * s, hy_h - 0.186 * s, hz + 0.158 * s), (0.010 * s, 0.008 * s, 0.010 * s), "#FFFFFF", hw, subdiv=1, smooth=True, ao_strength=0.01)

    # Battle-scarred curved cyclops horns (right horn slightly chipped for character!) + wild mohawk mane & beard!
    mb.add_horn([
        (( 0.095 * s, hy_h - 0.015 * s, hz + 0.21 * s), 0.036 * s),
        (( 0.195 * s, hy_h - 0.045 * s, hz + 0.27 * s), 0.025 * s),
        (( 0.235 * s, hy_h - 0.125 * s, hz + 0.37 * s), 0.003 * s),
    ], color=c_tusk, tip_color="#3E3226", n_sides=8, weights=hw, smooth=True)
    mb.add_horn([
        ((-0.095 * s, hy_h - 0.015 * s, hz + 0.21 * s), 0.036 * s),
        ((-0.185 * s, hy_h - 0.040 * s, hz + 0.26 * s), 0.026 * s),
        ((-0.208 * s, hy_h - 0.068 * s, hz + 0.295 * s), 0.019 * s),  # battle-chipped tip!
    ], color=c_tusk, tip_color="#524638", n_sides=8, weights=hw, smooth=False)
    # Wild hair crest & shaggy chin beard
    for k in range(6):
        kz = hz + 0.265 * s - k * 0.032 * s
        ky = hy_h - 0.04 * s + k * 0.042 * s
        mb.add_fur_tuft((0.0, ky, kz), direction=(0.0, 0.65, 0.75 - k * 0.25), length=0.14 * s, width=0.062 * s, color=c_hair, tip_color=c_hair_d, weights=hw)
    for k in range(7):
        u = (k - 3) / 3.0
        mb.add_fur_tuft(
            (u * 0.072 * s, hy_h - (0.115 - abs(u) * 0.03) * s, hz + 0.012 * s),
            direction=(u * 0.18, -0.20, -1.0),
            length=(0.14 - abs(u) * 0.035) * s, width=0.040 * s,
            color=c_hair, tip_color=c_hair_d, weights=hw,
        )

    # Heavy flanged & spiked iron war-club in Weapon_R!
    def build_cyc_club_wood(m):
        m.add_loft([
            {"c": (0.0, 0.0, -0.26 * s), "rx": 0.026 * s, "ry": 0.026 * s, "n": 10},
            {"c": (0.0, 0.0,  0.48 * s), "rx": 0.056 * s, "ry": 0.056 * s, "n": 10},
            {"c": (0.0, 0.0,  0.96 * s), "rx": 0.094 * s, "ry": 0.094 * s, "n": 10},
            {"c": (0.0, 0.0,  1.08 * s), "rx": 0.058 * s, "ry": 0.058 * s, "n": 10},
        ], color="#5B3A1E", ring_colors=[c_belt, "#5B3A1E", "#482D16"], cap_bottom=True, cap_top=True, smooth=True)

    def build_cyc_club_iron(m):
        m.add_lobe((0.0, 0.0, -0.28 * s), (0.038 * s, 0.038 * s, 0.032 * s), c_iron, subdiv=1, smooth=True)
        for bz, br in ((0.54 * s, 0.064 * s), (0.76 * s, 0.088 * s), (0.95 * s, 0.100 * s)):
            m.add_ring((0.0, 0.0, bz), br, 0.016 * s, color=c_iron_d, major_seg=10, minor_seg=6, smooth=False)
        # 4 heavy forged iron vertical flanges + pyramid spikes!
        for k in range(4):
            ang = k * math.pi * 0.5 + math.pi * 0.25
            ca, sa = math.cos(ang), math.sin(ang)
            m.add_box(
                (ca * 0.095 * s, sa * 0.095 * s, 0.78 * s),
                (0.024 * s, 0.070 * s, 0.44 * s),
                color=c_iron, bevel=0.006 * s,
                rot_euler=(0.0, 0.0, ang + math.pi * 0.5), smooth=False,
            )
            for sz in (0.64 * s, 0.88 * s):
                m.add_cone(
                    (ca * 0.125 * s, sa * 0.125 * s, sz),
                    0.022 * s, 0.002 * s, 0.072 * s,
                    color=c_iron_hi, n_sides=5,
                    rot_euler=(-sa * math.radians(82), ca * math.radians(82), 0.0), smooth=False,
                )
        # Iron top spike crown
        m.add_cone((0.0, 0.0, 1.06 * s), 0.048 * s, 0.003 * s, 0.14 * s, color=c_iron_hi, n_sides=6, smooth=False)

    add_tilted_weapon_to_mb(mb, arm_obj, "Weapon_R", build_cyc_club_wood, pitch_up_deg=32.0, yaw_out_deg=14.0)
    add_tilted_weapon_to_mb(mb_metal, arm_obj, "Weapon_R", build_cyc_club_iron, pitch_up_deg=32.0, yaw_out_deg=14.0)

    mb.finalize(make_hdos_material("HDOS_Cyclops_Body", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Cyclops_Iron", pbr="metal"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_Cyclops_Eye", pbr="ice"), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", hunch_pitch=8.5, heavy=True)
    return _export_and_validate("cyclops")


# ==============================================================================
# 5. OGRESS WARRIOR (3,000-4,200 tris — Corsair Cove Olive-Green Matriarch!)
# ==============================================================================
def build_ogress_glb():
    clear_scene()
    s = 1.30  # ~2.34m stout muscular Corsair Cove Ogress Warrior
    arm_obj = create_armature(
        "OgressRig",
        make_human_bone_defs(scale=s, shoulder_w=0.265, hip_x=0.138, hunch_y=-0.035),
    )
    g = _bone_coords(scale=s, shoulder_w=0.265, hip_x=0.138, hunch_y=-0.035)
    mb = HdosMeshBuilder("Ogress_Body")
    mb_metal = HdosMeshBuilder("Ogress_Metal")
    mb_stone = HdosMeshBuilder("Ogress_StoneClub")

    c_skin, c_skin_d, c_skin_hi = "#7C9060", "#586A42", "#96AA78"
    c_hair, c_hair_d = "#26201C", "#161210"
    c_leather, c_leather_d, c_trim = "#5A3A22", "#3C2616", "#7A5232"
    c_bone = "#ECE4CC"
    c_iron, c_iron_hi = "#66707C", "#929CA8"
    c_stone, c_stone_d = "#7A8084", "#545A5E"

    # Stout olive-green muscular warrior body (include_pecs=False so studded leather chestplate sits 100% cleanly!)
    sculpt_muscular_torso(
        mb, g, c_skin, c_skin_d, c_skin_hi, c_pelvis=c_leather_d,
        hip_w=0.225, waist_w=0.215, chest_w=0.285, chest_d=0.180,
        pot_belly=0.28, include_pecs=False, n_sides=12,
    )
    sculpt_muscular_arms(mb, g, c_skin, c_skin_d, c_skin_hi, arm_scale=1.16, n_sides=10)
    sculpt_muscular_legs(mb, g, c_skin, c_skin_d, c_foot=c_leather_d, leg_scale=1.14, foot_style="boots", n_sides=10)

    hy = g["hy"]
    cw = {"Chest": 1.0}
    # Full studded leather warrior chestplate cuirass wrapping completely over torso (zero skin bleed!)
    mb.add_loft([
        {"c": (0.0, hy * 0.25, g["z_spine"] - 0.02 * s), "rx": 0.242 * s, "ry": 0.188 * s, "n": 12, "w": {"Pelvis": 0.35, "Spine": 0.65}, "front_y": 1.24},
        {"c": (0.0, hy * 0.55, g["z_chest"] - 0.04 * s), "rx": 0.282 * s, "ry": 0.205 * s, "n": 12, "w": {"Spine": 0.35, "Chest": 0.65}, "front_y": 1.24},
        {"c": (0.0, hy * 0.82, g["z_chest"] + 0.10 * s), "rx": 0.315 * s, "ry": 0.215 * s, "n": 12, "w": cw, "front_y": 1.20},
        {"c": (0.0, hy * 0.92, g["z_chest"] + 0.18 * s), "rx": 0.285 * s, "ry": 0.192 * s, "n": 12, "w": cw, "front_y": 1.12},
    ], color=c_leather, ring_colors=[c_leather_d, c_leather, c_trim], cap_bottom=True, cap_top=True, smooth=True)
    # Leather shoulder straps
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.16 * s, hy - 0.19 * s, g["z_chest"] + 0.15 * s), 0.036 * s, 0.022 * s, cw),
            ((sx * 0.18 * s, hy,            g["z_neck"] - 0.01 * s),  0.038 * s, 0.022 * s, cw),
            ((sx * 0.16 * s, hy + 0.17 * s, g["z_chest"] + 0.15 * s), 0.036 * s, 0.022 * s, cw),
        ], color=c_trim, n_sides=6, smooth=True)
    # Gleaming metal studs arrayed prominently across studded leather chestplate!
    for k in range(5):
        ang = -0.95 + (1.90 * k / 4.0)
        mb_metal.add_lobe(
            (math.sin(ang) * 0.305 * s, hy * 0.82 - math.cos(ang) * 0.265 * s, g["z_chest"] + 0.11 * s),
            (0.020 * s, 0.018 * s, 0.020 * s), c_iron_hi, cw, subdiv=1, smooth=True,
        )
        mb_metal.add_lobe(
            (math.sin(ang) * 0.275 * s, hy * 0.55 - math.cos(ang) * 0.262 * s, g["z_chest"] - 0.02 * s),
            (0.018 * s, 0.016 * s, 0.018 * s), c_iron_hi, {"Spine": 0.5, "Chest": 0.5}, subdiv=1, smooth=True,
        )

    # Layered studded warrior leather kilt
    sculpt_loincloth(
        mb, g, c_leather, c_leather_d, c_trim, c_stitch=c_bone,
        waist_rx=0.252, waist_ry=0.200, apron_len=0.40, stitches=True, bone_clasp=False,
    )
    mb_metal.add_box((0.0, -0.226 * s, g["z_hip"] + 0.08 * s), (0.125 * s, 0.042 * s, 0.095 * s), color=c_iron, bevel=0.012 * s, weights={"Pelvis": 1.0}, smooth=False)

    # Tribal fang/bone necklace & skull trophy pauldron on left shoulder!
    for k in range(5):
        ang = (k - 2) * 0.42
        mb.add_cone(
            (math.sin(ang) * 0.185 * s, hy - math.cos(ang) * 0.215 * s, g["z_chest"] + 0.190 * s),
            0.020 * s, 0.002 * s, 0.068 * s,
            color=c_bone, n_sides=6, weights=cw,
            rot_euler=(math.radians(170), 0.0, ang), smooth=True,
        )
    w_sl = {"Chest": 0.5, "UpperArm_L": 0.5}
    mb.add_lobe((0.295 * s, hy - 0.01 * s, g["z_sh"] + 0.075 * s), (0.105 * s, 0.118 * s, 0.090 * s), c_bone, w_sl, subdiv=1, smooth=True)
    for ox in (-0.036, 0.036):
        mb.add_lobe((0.305 * s + ox * s, hy - 0.110 * s, g["z_sh"] + 0.080 * s), (0.022 * s, 0.018 * s, 0.024 * s), "#241E1A", w_sl, subdiv=1, smooth=True)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        fa = f"Forearm_{side}"
        mb.add_loft([
            {"c": (sx * (g["sw"] + 0.034 * s), hy - 0.016 * s, g["z_wri"] + 0.02 * s), "rx": 0.072 * s, "ry": 0.074 * s, "n": 8, "w": {fa: 0.85, f"Hand_{side}": 0.15}},
            {"c": (sx * (g["sw"] + 0.032 * s), hy - 0.004 * s, g["z_wri"] + 0.12 * s), "rx": 0.084 * s, "ry": 0.086 * s, "n": 8, "w": {fa: 1.0}},
        ], color=c_leather_d, cap_bottom=True, cap_top=True, smooth=True)
        mb_metal.add_ring((sx * (g["sw"] + 0.033 * s), hy - 0.010 * s, g["z_wri"] + 0.07 * s), 0.082 * s, 0.014 * s, color=c_iron, major_seg=8, minor_seg=5, weights={fa: 1.0}, smooth=False)

    # Tusked Ogress Head + prominent twin braided tribal pigtails draping over shoulders w/ bone beads!
    sculpt_giant_head(mb, g, c_skin, c_skin_d, c_eye_sclera="#F2E8C8", c_eye_iris="#C46E18", head_scale=1.04, brow_heavy=1.18, tusks=True, c_tusk=c_bone)
    hw = {"Head": 1.0}
    hy_h = g["hy"] * 1.15
    hz = g["z_head0"]
    mb.add_lobe((0.0, hy_h + 0.016 * s, hz + 0.205 * s), (0.122 * s, 0.132 * s, 0.085 * s), c_hair, hw, subdiv=1, smooth=True)
    mb.add_lobe((0.0, hy_h + 0.038 * s, hz + 0.290 * s), (0.056 * s, 0.058 * s, 0.048 * s), c_hair_d, hw, subdiv=1, smooth=True)
    mb.add_limb([((-0.095 * s, hy_h + 0.038 * s, hz + 0.285 * s), 0.010 * s, 0.010 * s, hw), ((0.095 * s, hy_h + 0.038 * s, hz + 0.285 * s), 0.010 * s, 0.010 * s, hw)], color=c_bone, n_sides=6, smooth=True)
    for sx in (-1.0, 1.0):
        for b_i in range(5):
            t = b_i / 4.0
            bx = sx * (0.118 + t * 0.070) * s
            by = hy_h - (0.01 + t * 0.12) * s
            bz = hz + (0.17 - t * 0.34) * s
            rad = (0.046 - t * 0.016) * s
            mb.add_lobe((bx, by, bz), (rad, rad * 0.94, rad * 1.25), c_hair if b_i % 2 == 0 else c_hair_d, hw if b_i < 3 else {"Head": 0.7, "Chest": 0.3}, subdiv=1, smooth=True)
            if b_i in (1, 3):
                mb.add_ring((bx, by, bz - rad * 0.5), rad * 1.08, 0.012 * s, color=c_bone, major_seg=8, minor_seg=4, weights=hw, smooth=True)

    # Heavy stone-headed war-club tilted proudly upward & outward in Weapon_R!
    def build_ogress_haft(m):
        m.add_loft([
            {"c": (0.0, 0.0, -0.26 * s), "rx": 0.028 * s, "ry": 0.028 * s, "n": 8},
            {"c": (0.0, 0.0,  0.58 * s), "rx": 0.046 * s, "ry": 0.046 * s, "n": 8},
            {"c": (0.0, 0.0,  0.92 * s), "rx": 0.038 * s, "ry": 0.038 * s, "n": 8},
        ], color="#52351C", ring_colors=[c_leather_d, "#52351C"], cap_bottom=True, cap_top=True, smooth=True)

    def build_ogress_stone(m):
        m.add_lobe((0.0, 0.0, 0.76 * s), (0.160 * s, 0.155 * s, 0.235 * s), c_stone, subdiv=2, jitter=0.15, seed=97, smooth=False)
        for ang, cz in ((0.5, 0.82 * s), (2.6, 0.68 * s), (4.7, 0.84 * s)):
            m.add_lobe((math.cos(ang) * 0.115 * s, math.sin(ang) * 0.115 * s, cz), (0.068 * s, 0.068 * s, 0.082 * s), c_stone_d, subdiv=1, jitter=0.14, seed=98, smooth=False)

    def build_ogress_bands(m):
        for bz in (0.64 * s, 0.84 * s):
            m.add_ring((0.0, 0.0, bz), 0.138 * s, 0.020 * s, color=c_iron, major_seg=10, minor_seg=5, smooth=False)
        m.add_lobe((0.0, 0.0, -0.27 * s), (0.036 * s, 0.036 * s, 0.030 * s), c_iron, subdiv=1, smooth=True)

    add_tilted_weapon_to_mb(mb, arm_obj, "Weapon_R", build_ogress_haft, pitch_up_deg=32.0, yaw_out_deg=14.0)
    add_tilted_weapon_to_mb(mb_stone, arm_obj, "Weapon_R", build_ogress_stone, pitch_up_deg=32.0, yaw_out_deg=14.0)
    add_tilted_weapon_to_mb(mb_metal, arm_obj, "Weapon_R", build_ogress_bands, pitch_up_deg=32.0, yaw_out_deg=14.0)

    mb.finalize(make_hdos_material("HDOS_Ogress_Body", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Ogress_Metal", pbr="metal"), arm_obj)
    mb_stone.finalize(make_hdos_material("HDOS_Ogress_Stone", pbr="stone"), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", hunch_pitch=9.5, heavy=True)
    return _export_and_validate("ogress")


# ==============================================================================
# 6. OGRESS SHAMAN (3,000-4,200 tris — Hooded Bone-Skull Mask & Emerald Staff!)
# ==============================================================================
def build_ogress_shaman_glb():
    clear_scene()
    s = 1.30  # ~2.35m Corsair Cove Ogress Shaman
    arm_obj = create_armature(
        "OgressShamanRig",
        make_human_bone_defs(scale=s, shoulder_w=0.258, hip_x=0.135, hunch_y=-0.05),
    )
    g = _bone_coords(scale=s, shoulder_w=0.258, hip_x=0.135, hunch_y=-0.05)
    mb = HdosMeshBuilder("OgressShaman_Body")
    mb_feath = HdosMeshBuilder("OgressShaman_Feathers")
    mb_glow = HdosMeshBuilder("OgressShaman_EmeraldGlow")

    c_skin, c_skin_d, c_skin_hi = "#748858", "#50623B", "#8EA270"
    c_hood, c_hood_d = "#3D2B20", "#261A13"
    c_robe, c_robe_d = "#343D2C", "#22291D"
    c_bone, c_bone_d = "#EFE8D2", "#C4BAA0"
    c_wood, c_wood_d = "#4C321C", "#301E10"
    c_f1, c_f2, c_f3 = "#2A2422", "#5A3D24", "#2B6E48"
    c_em, c_em_hi = "#2EE87A", "#90FFBE"

    # Stout shamanic olive-green torso fully draped in tattered shaman robes + feathered mantle!
    sculpt_muscular_torso(
        mb, g, c_robe, c_robe_d, c_hood, c_pelvis=c_robe_d,
        hip_w=0.228, waist_w=0.220, chest_w=0.285, chest_d=0.185,
        pot_belly=0.25, include_pecs=False, n_sides=12,
    )
    sculpt_muscular_arms(mb, g, c_skin, c_skin_d, c_skin_hi, arm_scale=1.10, n_sides=10)
    sculpt_muscular_legs(mb, g, c_skin, c_skin_d, c_foot=c_hood_d, leg_scale=1.12, foot_style="wraps", n_sides=10)

    hy = g["hy"]
    cw = {"Chest": 1.0}
    pw = {"Pelvis": 1.0}

    # Layered shamanic tattered robes & rope belt w/ bone totems & emerald shaman charms!
    mb.add_loft([
        {"c": (0.0, 0.0, g["z_knee"] - 0.04 * s),       "rx": 0.305 * s, "ry": 0.225 * s, "n": 14, "w": {"Pelvis": 0.4, "Thigh_L": 0.3, "Thigh_R": 0.3}},
        {"c": (0.0, 0.0, g["z_hip"] - 0.06 * s),        "rx": 0.272 * s, "ry": 0.206 * s, "n": 14, "w": {"Pelvis": 0.7, "Thigh_L": 0.15, "Thigh_R": 0.15}},
        {"c": (0.0, 0.0, g["z_hip"] + 0.10 * s),        "rx": 0.252 * s, "ry": 0.198 * s, "n": 14, "w": pw, "front_y": 1.18},
        {"c": (0.0, hy * 0.55, g["z_chest"] + 0.04 * s), "rx": 0.295 * s, "ry": 0.212 * s, "n": 14, "w": {"Spine": 0.4, "Chest": 0.6}, "front_y": 1.15},
    ], color=c_robe, ring_colors=[c_robe_d, c_robe, c_hood], cap_bottom=True, cap_top=True, smooth=True)
    # Rope sash & hanging shaman bone totems / herb pouches
    mb.add_ring((0.0, 0.0, g["z_hip"] + 0.09 * s), 0.238 * s, 0.024 * s, color="#8C7450", major_seg=14, minor_seg=6, weights=pw, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.23 * s, -0.07 * s, g["z_hip"] - 0.02 * s), (0.055 * s, 0.048 * s, 0.072 * s), c_hood, pw, subdiv=1, smooth=True)
        mb_glow.add_lobe((sx * 0.13 * s, -0.215 * s, g["z_hip"] + 0.02 * s), (0.022 * s, 0.018 * s, 0.032 * s), c_em, pw, subdiv=1, smooth=True, ao_strength=0.02)

    # FEATHERED LEATHER MANTLE draping broadly across shoulders & back!
    mb.add_loft([
        {"c": (0.0, hy * 0.82, g["z_chest"] + 0.05 * s), "rx": 0.335 * s, "ry": 0.228 * s, "n": 14, "w": cw},
        {"c": (0.0, hy * 0.92, g["z_sh"] + 0.04 * s),    "rx": 0.305 * s, "ry": 0.208 * s, "n": 14, "w": cw},
        {"c": (0.0, hy * 1.02, g["z_neck"] + 0.03 * s),  "rx": 0.175 * s, "ry": 0.155 * s, "n": 14, "w": {"Chest": 0.5, "Neck": 0.5}},
    ], color=c_hood, ring_colors=[c_hood_d, c_hood], cap_bottom=True, cap_top=True, smooth=True)
    # Layered sculpted tribal plumage feathers fanning all around the mantle!
    for ring_i, (z_off, rad_sc, f_len, n_f) in enumerate((
        (g["z_chest"] + 0.06 * s, 0.315 * s, 0.185 * s, 16),
        (g["z_sh"] + 0.03 * s,    0.265 * s, 0.155 * s, 12),
    )):
        for k in range(n_f):
            ang = 2.0 * math.pi * k / n_f + ring_i * 0.2
            ca, sa = math.cos(ang), math.sin(ang)
            fc = (c_f1, c_f2, c_f3)[(k + ring_i) % 3]
            mb_feath.add_fur_tuft(
                (ca * rad_sc, hy * 0.88 + sa * rad_sc * 0.72, z_off),
                direction=(ca * 0.55, sa * 0.45, -0.82),
                length=f_len, width=0.056 * s,
                color=fc, tip_color=c_em if (k % 4 == 0 and ring_i == 0) else shade_srgb(fc, 0.72),
                weights=cw,
            )
    # Bone totem beads around collar & shaman wrist bracers
    for side, sx in (("L", 1.0), ("R", -1.0)):
        fa = f"Forearm_{side}"
        mb.add_ring((sx * (g["sw"] + 0.034 * s), hy - 0.015 * s, g["z_wri"] + 0.045 * s), 0.074 * s, 0.018 * s, color=c_bone, major_seg=10, minor_seg=5, weights={fa: 1.0}, smooth=True)

    # HOODED BONE-SKULL TRIBAL MASK!
    hw = {"Head": 1.0}
    hy_h = g["hy"] * 1.15
    hz = g["z_head0"]
    # Deep hooded dark leather cowl enveloping skull head & draping down nape
    mb.add_loft([
        {"c": (0.0, hy_h + 0.015 * s, hz - 0.01 * s),  "rx": 0.145 * s, "ry": 0.155 * s, "n": 14, "w": {"Head": 0.65, "Neck": 0.35}},
        {"c": (0.0, hy_h + 0.018 * s, hz + 0.12 * s),  "rx": 0.158 * s, "ry": 0.170 * s, "n": 14, "w": hw},
        {"c": (0.0, hy_h + 0.022 * s, hz + 0.23 * s),  "rx": 0.135 * s, "ry": 0.160 * s, "n": 14, "w": hw},
        {"c": (0.0, hy_h + 0.075 * s, hz + 0.30 * s),  "rx": 0.068 * s, "ry": 0.092 * s, "n": 14, "w": hw},
        {"c": (0.0, hy_h + 0.140 * s, hz + 0.27 * s),  "rx": 0.022 * s, "ry": 0.032 * s, "n": 14, "w": hw},
    ], color=c_hood, ring_colors=[c_hood_d, c_hood, c_hood, c_hood_d], cap_bottom=True, cap_top=True, smooth=True)
    # Sculpted ivory bone-skull tribal mask sitting proudly inside the dark hood opening!
    mb.add_loft([
        {"c": (0.0, hy_h - 0.095 * s, hz + 0.015 * s), "rx": 0.076 * s, "ry": 0.056 * s, "n": 12, "w": hw},
        {"c": (0.0, hy_h - 0.112 * s, hz + 0.095 * s), "rx": 0.108 * s, "ry": 0.070 * s, "n": 12, "w": hw},
        {"c": (0.0, hy_h - 0.105 * s, hz + 0.185 * s), "rx": 0.114 * s, "ry": 0.068 * s, "n": 12, "w": hw},
        {"c": (0.0, hy_h - 0.078 * s, hz + 0.245 * s), "rx": 0.076 * s, "ry": 0.048 * s, "n": 12, "w": hw},
    ], color=c_bone, ring_colors=[c_bone_d, c_bone, c_bone], cap_bottom=True, cap_top=True, smooth=True)
    # Dark skull nasal cavity, grin teeth & curved tribal mask horns!
    mb.add_wedge((0.0, hy_h - 0.172 * s, hz + 0.102 * s), (0.030 * s, 0.020 * s, 0.042 * s), taper_top=(0.25, 0.5), color="#1A1614", weights=hw, smooth=False)
    for tx in (-0.044, -0.022, 0.0, 0.022, 0.044):
        mb.add_box((tx * s, hy_h - 0.162 * s, hz + 0.042 * s), (0.015 * s, 0.018 * s, 0.028 * s), color=c_bone, weights=hw, smooth=False)
    for sx in (-1.0, 1.0):
        # Hollow dark eye socket + blazing emerald shamanic eye glow!
        mb.add_lobe((sx * 0.046 * s, hy_h - 0.165 * s, hz + 0.145 * s), (0.028 * s, 0.016 * s, 0.024 * s), "#141210", hw, subdiv=1, smooth=True)
        mb_glow.add_lobe((sx * 0.046 * s, hy_h - 0.176 * s, hz + 0.145 * s), (0.018 * s, 0.012 * s, 0.014 * s), c_em_hi, hw, subdiv=1, smooth=True, ao_strength=0.02)
        # Ceremonial horns curving out from skull mask!
        mb.add_horn([
            ((sx * 0.095 * s, hy_h - 0.07 * s, hz + 0.215 * s), 0.026 * s),
            ((sx * 0.175 * s, hy_h - 0.09 * s, hz + 0.275 * s), 0.017 * s),
            ((sx * 0.205 * s, hy_h - 0.14 * s, hz + 0.365 * s), 0.003 * s),
        ], color=c_bone, tip_color="#443B30", n_sides=6, weights=hw, smooth=True)

    # GNARLED WOODEN SHAMAN STAFF CROWNED WITH GLOWING EMERALD CRYSTAL!
    # Angled proudly ~58 deg upright in Weapon_R local space (since Weapon_R bone aims ~20 deg up,
    # building staff tilted toward local -Y tilts it cleanly upright in world space!)
    def _staff_pt(t_len, sway_x=0.0, sway_y=0.0):
        # Tilt staff 40 deg upward relative to Weapon_R axis (+Y_local points UP in world space!)
        ang = math.radians(40)
        lx = sway_x
        ly = math.sin(ang) * t_len + sway_y * math.cos(ang)
        lz = math.cos(ang) * t_len - sway_y * math.sin(ang)
        return Vector((lx, ly, lz))

    def build_shaman_staff_wood(m):
        # Twisted gnarled root-wood staff
        pts = [
            (_staff_pt(-0.46 * s,  0.00,  0.00), 0.024 * s, 0.024 * s, None),
            (_staff_pt(-0.14 * s,  0.015 * s, 0.01 * s), 0.026 * s, 0.026 * s, None),
            (_staff_pt( 0.22 * s, -0.018 * s, 0.00), 0.030 * s, 0.028 * s, None),
            (_staff_pt( 0.65 * s,  0.022 * s, -0.015 * s), 0.034 * s, 0.032 * s, None),
            (_staff_pt( 1.02 * s, -0.012 * s, 0.010 * s), 0.044 * s, 0.042 * s, None),
            (_staff_pt( 1.16 * s,  0.00,  0.00), 0.052 * s, 0.050 * s, None),
        ]
        m.add_limb(pts, color=c_wood, n_sides=8, smooth=True)
        # 4 gnarled wooden cradle prongs gripping the glowing emerald crystal!
        base_c = _staff_pt(1.14 * s)
        up_axis = (_staff_pt(1.42 * s) - base_c).normalized()
        s_x = Vector((1.0, 0.0, 0.0))
        s_y = up_axis.cross(s_x).normalized()
        for k in range(4):
            a = k * math.pi * 0.5 + math.pi * 0.25
            radial = s_x * math.cos(a) + s_y * math.sin(a)
            p0 = base_c + radial * (0.036 * s)
            p1 = base_c + radial * (0.115 * s) + up_axis * (0.14 * s)
            p2 = base_c + radial * (0.068 * s) + up_axis * (0.30 * s)
            m.add_horn([(p0, 0.022 * s), (p1, 0.016 * s), (p2, 0.004 * s)], color=c_wood_d, tip_color=c_wood, n_sides=6, smooth=True)

    def build_shaman_staff_crystal(m):
        c0 = _staff_pt(1.16 * s)
        up_axis = (_staff_pt(1.48 * s) - c0).normalized()
        s_x = Vector((1.0, 0.0, 0.0))
        s_y = up_axis.cross(s_x).normalized()
        # Multi-faceted glowing emerald crystal spire!
        def _c_ring(h_off, r):
            pts = [c0 + up_axis * (h_off * s) + (s_x * math.cos(2 * math.pi * i / 6) + s_y * math.sin(2 * math.pi * i / 6)) * (r * s) for i in range(6)]
            return (pts, None)
        m.add_loft([
            _c_ring(0.02, 0.020),
            _c_ring(0.11, 0.088),
            _c_ring(0.24, 0.072),
            _c_ring(0.35, 0.006),
        ], color=c_em, ring_colors=[c_em, c_em_hi, c_em_hi], top_color=c_em_hi, cap_bottom=True, cap_top=True, smooth=False, ao_strength=0.04)

    def build_shaman_staff_feathers(m):
        c_hang = _staff_pt(1.00 * s)
        for sx in (-1.0, 1.0):
            m.add_fur_tuft(c_hang + Vector((sx * 0.045 * s, 0.0, 0.0)), direction=(sx * 0.35, 0.75, -0.55), length=0.18 * s, width=0.042 * s, color=c_f3, tip_color=c_f2)

    add_socket_attachment_to_mb(mb, arm_obj, "Weapon_R", build_shaman_staff_wood)
    add_socket_attachment_to_mb(mb_glow, arm_obj, "Weapon_R", build_shaman_staff_crystal)
    add_socket_attachment_to_mb(mb_feath, arm_obj, "Weapon_R", build_shaman_staff_feathers)

    mb.finalize(make_hdos_material("HDOS_OgressShaman_Body", pbr="matte"), arm_obj)
    mb_feath.finalize(make_hdos_material("HDOS_OgressShaman_Feathers", pbr="fur"), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_OgressShaman_Emerald", pbr="emissive", emissive_hex=c_em, emissive_strength=2.1), arm_obj, ao_vertical_strength=0.0, ao_cavity_strength=0.0)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="magic", hunch_pitch=10.5, heavy=True)
    return _export_and_validate("ogress_shaman")


# ==============================================================================
# 7. MINOTAUR (3,200-4,400 tris — Stronghold of Security Horned Bull-Guardian!)
# ==============================================================================
def build_minotaur_glb():
    clear_scene()
    s = 1.24  # ~2.30m towering Stronghold of Security horned bull warrior
    arm_obj = create_armature(
        "MinotaurRig",
        make_human_bone_defs(scale=s, shoulder_w=0.27, hip_x=0.128, hunch_y=-0.04),
    )
    g = _bone_coords(scale=s, shoulder_w=0.27, hip_x=0.128, hunch_y=-0.04)
    mb = HdosMeshBuilder("Minotaur_Body")
    mb_metal = HdosMeshBuilder("Minotaur_Iron")
    mb_gold = HdosMeshBuilder("Minotaur_Brass")

    c_hide, c_hide_d, c_hide_hi = "#784329", "#4E2917", "#945738"
    c_mane, c_mane_d = "#2D1A10", "#1B0F09"
    c_horn, c_horn_tip = "#EFE5CA", "#302822"
    c_hoof = "#1C1A19"
    c_kilt, c_kilt_d = "#4A301E", "#321E12"
    c_iron, c_iron_hi, c_iron_d = "#7A8490", "#B4BECB", "#48505A"
    c_brass = "#E4B028"

    # Muscular bull-warrior torso w/ chiseled chest & abs + thick hairy arms + cloven hooves!
    sculpt_muscular_torso(
        mb, g, c_hide, c_hide_d, c_hide_hi, c_pelvis=c_kilt_d,
        hip_w=0.195, waist_w=0.180, chest_w=0.305, chest_d=0.190,
        pot_belly=0.0, abs_relief=True, n_sides=12,
    )
    sculpt_muscular_arms(mb, g, c_hide, c_hide_d, c_hide_hi, arm_scale=1.18, n_sides=10)
    sculpt_muscular_legs(mb, g, c_hide, c_hide_d, c_foot=c_hoof, leg_scale=1.14, foot_style="hooves", n_sides=10)

    hy = g["hy"]
    cw = {"Chest": 1.0}
    hw = {"Head": 1.0}
    hy_h = g["hy"] * 1.15
    hz = g["z_head0"]

    # Furred shins (dense layered shaggy fur tufts wrapping lower calves & fetlocks above cloven hooves!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh = f"Shin_{side}"
        lx = sx * g["hx"]
        for ring_z, rad_f, f_len in ((g["z_knee"] - 0.10 * s, 0.095 * s, 0.14 * s), (g["z_ankle"] + 0.12 * s, 0.084 * s, 0.13 * s)):
            for k in range(5):
                ang = 2.0 * math.pi * k / 5.0 + (0.32 if ring_z < 0.3 * s else 0.0)
                ca, sa = math.cos(ang), math.sin(ang)
                mb.add_fur_tuft(
                    (lx + ca * rad_f, sa * rad_f, ring_z),
                    direction=(ca * 0.38, sa * 0.38, -1.0),
                    length=f_len, width=0.052 * s,
                    color=c_mane, tip_color=c_mane_d, weights={sh: 1.0},
                )
        fa = f"Forearm_{side}"
        mb_metal.add_loft([
            {"c": (sx * (g["sw"] + 0.034 * s), hy - 0.016 * s, g["z_wri"] + 0.02 * s), "rx": 0.072 * s, "ry": 0.074 * s, "n": 8, "w": {fa: 0.85, f"Hand_{side}": 0.15}},
            {"c": (sx * (g["sw"] + 0.031 * s), hy - 0.002 * s, g["z_wri"] + 0.13 * s), "rx": 0.086 * s, "ry": 0.088 * s, "n": 8, "w": {fa: 1.0}},
        ], color=c_iron, ring_colors=[c_iron_d], cap_bottom=True, cap_top=True, smooth=False)
        mb_gold.add_ring((sx * (g["sw"] + 0.033 * s), hy - 0.010 * s, g["z_wri"] + 0.04 * s), 0.078 * s, 0.012 * s, color=c_brass, major_seg=8, minor_seg=5, weights={fa: 1.0}, smooth=True)

    # Shaggy bull mane cascading over broad nape, neck & upper back/shoulders!
    mb.add_lobe((0.0, hy + 0.055 * s, g["z_neck"] + 0.02 * s), (0.205 * s, 0.165 * s, 0.165 * s), c_mane, {"Chest": 0.55, "Neck": 0.30, "Head": 0.15}, subdiv=1, jitter=0.10, seed=71, smooth=True)
    for k in range(9):
        ang = -math.pi * 0.65 + (1.30 * math.pi * k / 8.0)
        ca, sa = math.sin(ang), math.cos(ang)
        mb.add_fur_tuft(
            (ca * 0.175 * s, hy + sa * 0.145 * s + 0.03 * s, g["z_neck"] + 0.05 * s),
            direction=(ca * 0.48, sa * 0.52, -0.88),
            length=(0.20 + (k % 3) * 0.035) * s, width=0.062 * s,
            color=c_mane, tip_color=c_mane_d,
            weights={"Chest": 0.7, "Neck": 0.3},
        )

    # Spiked forged-iron pauldrons w/ brass trim & studded war-kilt!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua = f"UpperArm_{side}"
        w_p = {"Chest": 0.45, ua: 0.55}
        mb_metal.add_armor_plate(
            (sx * 0.285 * s, hy, g["z_sh"] + 0.055 * s),
            width=0.20 * s, height=0.18 * s, depth=0.040 * s,
            color=c_iron, trim_color=c_iron_hi, curvature=0.36,
            weights=w_p, rot_euler=(math.radians(6), sx * math.radians(-42), sx * math.radians(-90)),
        )
        mb_metal.add_cone(
            (sx * 0.305 * s, hy, g["z_sh"] + 0.115 * s),
            0.028 * s, 0.002 * s, 0.115 * s,
            color=c_iron_hi, n_sides=6, weights=w_p,
            rot_euler=(0.0, sx * math.radians(36), 0.0), smooth=False,
        )
        mb_gold.add_lobe((sx * 0.275 * s, hy - 0.06 * s, g["z_sh"] + 0.05 * s), (0.018 * s, 0.018 * s, 0.018 * s), c_brass, w_p, subdiv=1, smooth=True)

    sculpt_loincloth(
        mb, g, c_kilt, c_kilt_d, "#321E12", c_stitch=None,
        waist_rx=0.218, waist_ry=0.165, apron_len=0.38, stitches=False, bone_clasp=False,
    )
    mb_metal.add_box((0.0, -0.184 * s, g["z_hip"] + 0.08 * s), (0.125 * s, 0.042 * s, 0.095 * s), color=c_iron, bevel=0.012 * s, weights={"Pelvis": 1.0}, smooth=False)
    mb_gold.add_ring((0.0, -0.206 * s, g["z_hip"] + 0.08 * s), 0.032 * s, 0.010 * s, color=c_brass, major_seg=10, minor_seg=5, weights={"Pelvis": 1.0}, rot_euler=(math.radians(90), 0, 0), smooth=True)

    # SCULPTED BOVINE BULL HEAD w/ snout, nostrils, ears, gleaming BRASS NOSE RING & MASSIVE CURVED HORNS!
    # Broad muscular bull cranium
    mb.add_loft([
        {"c": (0.0, hy_h + 0.010 * s, hz + 0.01 * s), "rx": 0.105 * s, "ry": 0.120 * s, "n": 14, "w": hw},
        {"c": (0.0, hy_h - 0.015 * s, hz + 0.11 * s), "rx": 0.125 * s, "ry": 0.140 * s, "n": 14, "w": hw, "front_y": 1.15},
        {"c": (0.0, hy_h - 0.010 * s, hz + 0.20 * s), "rx": 0.130 * s, "ry": 0.138 * s, "n": 14, "w": hw},
        {"c": (0.0, hy_h + 0.015 * s, hz + 0.26 * s), "rx": 0.088 * s, "ry": 0.100 * s, "n": 14, "w": hw},
    ], color=c_hide, ring_colors=[c_hide_d, c_hide, c_mane], cap_bottom=True, cap_top=True, smooth=True)
    # Sculpted bovine muzzle/snout projecting strongly forward (-Y)
    mb.add_limb([
        ((0.0, hy_h - 0.06 * s, hz + 0.115 * s), 0.110 * s, 0.118 * s, hw),
        ((0.0, hy_h - 0.18 * s, hz + 0.085 * s), 0.086 * s, 0.082 * s, hw),
        ((0.0, hy_h - 0.27 * s, hz + 0.062 * s), 0.074 * s, 0.062 * s, hw),
    ], color=c_hide_d, ring_colors=[c_hide, c_hide_d], n_sides=12, smooth=True)
    # Lower bovine jaw & flared nostrils
    mb.add_lobe((0.0, hy_h - 0.20 * s, hz + 0.020 * s), (0.068 * s, 0.105 * s, 0.040 * s), c_hide_d, hw, subdiv=1, smooth=True)
    for sx in (-1.0, 1.0):
        # Dark nostrils
        mb.add_lobe((sx * 0.044 * s, hy_h - 0.308 * s, hz + 0.068 * s), (0.018 * s, 0.014 * s, 0.016 * s), "#140E0C", hw, subdiv=1, smooth=True)
        # Fierce amber-gold bull eyes beneath heavy brow ridge
        mb.add_wedge((sx * 0.075 * s, hy_h - 0.138 * s, hz + 0.172 * s), (0.075 * s, 0.048 * s, 0.028 * s), color=c_hide_d, weights=hw, rot_euler=(0, sx * math.radians(14), sx * math.radians(-18)), smooth=True)
        mb_gold.add_lobe((sx * 0.086 * s, hy_h - 0.145 * s, hz + 0.148 * s), (0.022 * s, 0.022 * s, 0.020 * s), "#F2A818", hw, subdiv=1, smooth=True, ao_strength=0.05)
        # Pointed lateral bovine ears
        mb.add_horn([
            ((sx * 0.115 * s, hy_h + 0.005 * s, hz + 0.175 * s), 0.028 * s, 0.018 * s, hw),
            ((sx * 0.195 * s, hy_h + 0.020 * s, hz + 0.165 * s), 0.022 * s, 0.012 * s, hw),
            ((sx * 0.245 * s, hy_h + 0.032 * s, hz + 0.155 * s), 0.004 * s, 0.004 * s, hw),
        ], color=c_hide_d, tip_color=c_mane, n_sides=6, weights=hw, smooth=True)
        # MASSIVE CURVED BULL HORNS sweeping out, forward & sharply upward + brass horn band!
        mb.add_horn([
            ((sx * 0.095 * s, hy_h - 0.005 * s, hz + 0.220 * s), 0.048 * s),
            ((sx * 0.225 * s, hy_h - 0.025 * s, hz + 0.255 * s), 0.038 * s),
            ((sx * 0.320 * s, hy_h - 0.105 * s, hz + 0.325 * s), 0.026 * s),
            ((sx * 0.310 * s, hy_h - 0.215 * s, hz + 0.445 * s), 0.004 * s),
        ], color=c_horn, tip_color=c_horn_tip, n_sides=10, weights=hw, smooth=True)
        mb_gold.add_ring(
            (sx * 0.165 * s, hy_h - 0.015 * s, hz + 0.238 * s),
            0.044 * s, 0.011 * s, color=c_brass, major_seg=10, minor_seg=5,
            weights=hw, rot_euler=(0.0, sx * math.radians(74), 0.0), smooth=True,
        )
    # GLEAMING BRASS NOSE RING hanging cleanly through bovine septum!
    mb_gold.add_ring(
        (0.0, hy_h - 0.315 * s, hz + 0.018 * s),
        0.042 * s, 0.011 * s, color=c_brass, major_seg=14, minor_seg=6,
        weights=hw, rot_euler=(math.radians(82), 0.0, 0.0), smooth=True,
    )

    # HEAVY DOUBLE-EDGED IRON BATTLEAXE in Weapon_R!
    def build_minotaur_haft(m):
        m.add_loft([
            {"c": (0.0, 0.0, -0.38 * s), "rx": 0.026 * s, "ry": 0.026 * s, "n": 10},
            {"c": (0.0, 0.0,  0.96 * s), "rx": 0.032 * s, "ry": 0.032 * s, "n": 10},
        ], color="#4A2E18", cap_bottom=True, cap_top=True, smooth=True)

    def build_minotaur_blades(m):
        # Heavy socket collar + twin wide sweeping beveled crescent iron axe blades + top spear spike!
        m.add_box((0.0, 0.0, 0.72 * s), (0.078 * s, 0.088 * s, 0.24 * s), color=c_iron_d, bevel=0.010 * s, smooth=False)
        for sy in (-1.0, 1.0):
            # 4-section sculpted curved double-bevel crescent axe wing
            m.add_loft([
                ([(-0.028 * s, sy * 0.040 * s, 0.61 * s), (0.028 * s, sy * 0.040 * s, 0.61 * s),
                  (0.028 * s, sy * 0.040 * s, 0.83 * s), (-0.028 * s, sy * 0.040 * s, 0.83 * s)], None),
                ([(-0.022 * s, sy * 0.145 * s, 0.53 * s), (0.022 * s, sy * 0.145 * s, 0.53 * s),
                  (0.022 * s, sy * 0.145 * s, 0.91 * s), (-0.022 * s, sy * 0.145 * s, 0.91 * s)], None),
                ([(-0.014 * s, sy * 0.255 * s, 0.44 * s), (0.014 * s, sy * 0.255 * s, 0.44 * s),
                  (0.014 * s, sy * 0.255 * s, 1.00 * s), (-0.014 * s, sy * 0.255 * s, 1.00 * s)], None),
                ([(-0.003 * s, sy * 0.325 * s, 0.38 * s), (0.003 * s, sy * 0.325 * s, 0.38 * s),
                  (0.003 * s, sy * 0.325 * s, 1.06 * s), (-0.003 * s, sy * 0.325 * s, 1.06 * s)], None),
            ], color=c_iron, ring_colors=[c_iron_d, c_iron, c_iron_hi], cap_bottom=True, cap_top=True, smooth=False)
        # Central spear spike above axe head
        m.add_cone((0.0, 0.0, 0.92 * s), 0.036 * s, 0.002 * s, 0.24 * s, color=c_iron_hi, n_sides=4, smooth=False)

    def build_minotaur_brass(m):
        for gz in (-0.36 * s, 0.54 * s, 0.88 * s):
            m.add_ring((0.0, 0.0, gz), 0.038 * s, 0.012 * s, color=c_brass, major_seg=10, minor_seg=5, smooth=True)
        m.add_lobe((0.0, 0.0, -0.40 * s), (0.042 * s, 0.042 * s, 0.036 * s), c_brass, subdiv=1, smooth=True)

    add_tilted_weapon_to_mb(mb, arm_obj, "Weapon_R", build_minotaur_haft, pitch_up_deg=34.0, yaw_out_deg=16.0, roll_deg=24.0)
    add_tilted_weapon_to_mb(mb_metal, arm_obj, "Weapon_R", build_minotaur_blades, pitch_up_deg=34.0, yaw_out_deg=16.0, roll_deg=24.0)
    add_tilted_weapon_to_mb(mb_gold, arm_obj, "Weapon_R", build_minotaur_brass, pitch_up_deg=34.0, yaw_out_deg=16.0, roll_deg=24.0)

    mb.finalize(make_hdos_material("HDOS_Minotaur_Body", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Minotaur_Iron", pbr="metal"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_Minotaur_Brass", pbr="gold"), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", hunch_pitch=7.5, heavy=True)
    return _export_and_validate("minotaur")


# ==============================================================================
# 8. HELLHOUND (2,600-3,800 tris — Lean Menacing Infernal Hound + Leaping Bite!)
# ==============================================================================
def build_hellhound_glb():
    clear_scene()
    s = 1.15  # ~1.28m shoulder/horn height, ~2.25m lean predatory infernal hound
    bones = [
        ("Root",    (0.0,  0.00,      0.00),     (0.0,  0.00,      0.14 * s), None,     None),
        ("Pelvis",  (0.0,  0.34 * s,  0.66 * s), (0.0,  0.04 * s,  0.68 * s), "Root",   None),
        ("Spine",   (0.0,  0.04 * s,  0.68 * s), (0.0, -0.42 * s,  0.75 * s), "Pelvis", None),
        ("Neck",    (0.0, -0.42 * s,  0.76 * s), (0.0, -0.66 * s,  0.90 * s), "Spine",  None),
        ("Head",    (0.0, -0.66 * s,  0.90 * s), (0.0, -1.04 * s,  0.84 * s), "Neck",   None),
        ("Jaw",     (0.0, -0.72 * s,  0.79 * s), (0.0, -1.00 * s,  0.73 * s), "Head",   None),
        ("Tail_1",  (0.0,  0.48 * s,  0.68 * s), (0.0,  0.78 * s,  0.58 * s), "Pelvis", None),
        ("Tail_2",  (0.0,  0.78 * s,  0.58 * s), (0.0,  1.08 * s,  0.66 * s), "Tail_1", None),
        ("Tail_3",  (0.0,  1.08 * s,  0.66 * s), (0.0,  1.34 * s,  0.82 * s), "Tail_2", None),

        ("LegFL_U", ( 0.175 * s, -0.36 * s, 0.64 * s), ( 0.180 * s, -0.34 * s, 0.34 * s), "Spine",   None),
        ("LegFL_L", ( 0.180 * s, -0.34 * s, 0.34 * s), ( 0.175 * s, -0.40 * s, 0.02 * s), "LegFL_U", None),
        ("LegFR_U", (-0.175 * s, -0.36 * s, 0.64 * s), (-0.180 * s, -0.34 * s, 0.34 * s), "Spine",   None),
        ("LegFR_L", (-0.180 * s, -0.34 * s, 0.34 * s), (-0.175 * s, -0.40 * s, 0.02 * s), "LegFR_U", None),

        ("LegBL_U", ( 0.175 * s,  0.38 * s, 0.65 * s), ( 0.180 * s,  0.49 * s, 0.34 * s), "Pelvis",  None),
        ("LegBL_L", ( 0.180 * s,  0.49 * s, 0.34 * s), ( 0.175 * s,  0.40 * s, 0.02 * s), "LegBL_U", None),
        ("LegBR_U", (-0.175 * s,  0.38 * s, 0.65 * s), (-0.180 * s,  0.49 * s, 0.34 * s), "Pelvis",  None),
        ("LegBR_L", (-0.180 * s,  0.49 * s, 0.34 * s), (-0.175 * s,  0.40 * s, 0.02 * s), "LegBR_U", None),
    ]
    arm_obj = create_armature("HellhoundRig", bones)
    mb = HdosMeshBuilder("Hellhound_Body")
    mb_sp = HdosMeshBuilder("Hellhound_ObsidianSpines")
    mb_fire = HdosMeshBuilder("Hellhound_FieryGlow")

    c_crim, c_char, c_sinew = "#781814", "#200E10", "#9E261B"
    c_obs, c_obs_hi = "#1A1518", "#3E3238"
    c_fang = "#F4EBD4"
    c_fire, c_core = "#FF5810", "#FFB228"

    # Lean sinewy predatory hound torso: deep muscular chest ribcage tapering sharply into gaunt tucked waist & coiled haunches!
    mb.add_limb([
        ((0.0,  0.50 * s, 0.67 * s), 0.145 * s, 0.155 * s, {"Pelvis": 1.0}),
        ((0.0,  0.32 * s, 0.69 * s), 0.184 * s, 0.198 * s, {"Pelvis": 0.90, "Spine": 0.10}),
        ((0.0,  0.10 * s, 0.67 * s), 0.136 * s, 0.148 * s, {"Pelvis": 0.35, "Spine": 0.65}),  # gaunt hound tuck!
        ((0.0, -0.14 * s, 0.69 * s), 0.198 * s, 0.252 * s, {"Spine": 1.0}),                    # deep muscular ribcage!
        ((0.0, -0.36 * s, 0.74 * s), 0.238 * s, 0.278 * s, {"Spine": 0.85, "Neck": 0.15}),     # broad predatory chest!
        ((0.0, -0.49 * s, 0.77 * s), 0.185 * s, 0.205 * s, {"Spine": 0.40, "Neck": 0.60}),
    ], color=c_crim, n_sides=14, smooth=True, color_fn=lambda fc, *_: c_char if fc.z > 0.76 * s else (c_sinew if fc.z < 0.58 * s else c_crim))

    # Sculpted muscular canine anatomy: scapulae, pectoral keel, protruding rib slats, sinewy haunches & charred ruff!
    mb.add_lobe((0.0, -0.46 * s, 0.64 * s), (0.145 * s, 0.115 * s, 0.110 * s), c_char, {"Spine": 1.0}, subdiv=2, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.185 * s, -0.34 * s, 0.75 * s), (0.088 * s, 0.125 * s, 0.138 * s), c_char, {"Spine": 0.6, f"LegF{'L' if sx > 0 else 'R'}_U": 0.4}, subdiv=2, smooth=True)
        mb.add_lobe((sx * 0.168 * s,  0.36 * s, 0.65 * s), (0.085 * s, 0.140 * s, 0.132 * s), c_crim, {"Pelvis": 0.55, f"LegB{'L' if sx > 0 else 'R'}_U": 0.45}, subdiv=2, smooth=True)
        mb.add_lobe((sx * 0.165 * s,  0.42 * s, 0.54 * s), (0.062 * s, 0.085 * s, 0.085 * s), c_char, {f"LegB{'L' if sx > 0 else 'R'}_U": 1.0}, subdiv=1, smooth=True)
        # 4 sculpted canine rib slats along lean ribcage
        for ry in (-0.25, -0.16, -0.07, 0.02):
            mb.add_lobe((sx * 0.180 * s, ry * s, 0.66 * s), (0.032 * s, 0.022 * s, 0.095 * s), c_char, {"Spine": 1.0}, subdiv=1, rot_euler=(math.radians(16), 0, 0), smooth=True)
        # Menacing charred neck hackle ruff spikes fanning out from shoulders/collar!
        for hk, (hy_r, hz_r, hlen) in enumerate(((-0.56, 0.88, 0.14), (-0.50, 0.80, 0.16), (-0.42, 0.86, 0.15), (-0.34, 0.82, 0.13))):
            mb.add_fur_tuft(
                (sx * 0.135 * s, hy_r * s, hz_r * s),
                direction=(sx * 0.58, 0.72, 0.35),
                length=hlen * s, width=0.042 * s,
                color=c_char, tip_color=c_crim, weights={"Neck": 0.6, "Spine": 0.4} if hk < 2 else {"Spine": 1.0},
            )
        # Glowing molten infernal vein fissures across chest & flanks!
        mb_fire.add_box((sx * 0.218 * s, -0.32 * s, 0.72 * s), (0.016 * s, 0.13 * s, 0.018 * s), color=c_fire, weights={"Spine": 1.0}, rot_euler=(math.radians(24), 0, sx * math.radians(14)), smooth=False, ao_strength=0.02)
        mb_fire.add_box((sx * 0.195 * s, -0.14 * s, 0.68 * s), (0.014 * s, 0.11 * s, 0.014 * s), color=c_fire, weights={"Spine": 1.0}, rot_euler=(math.radians(-18), 0, sx * math.radians(8)), smooth=False, ao_strength=0.02)

    # Bristled jagged dorsal spine ridge running from neck down arched spine to rump!
    spine_specs = [
        (-0.58, 0.96, 0.125, {"Neck": 1.0}),
        (-0.48, 0.99, 0.155, {"Neck": 0.5, "Spine": 0.5}),
        (-0.37, 1.00, 0.180, {"Spine": 1.0}),
        (-0.25, 0.97, 0.170, {"Spine": 1.0}),
        (-0.13, 0.93, 0.156, {"Spine": 1.0}),
        (-0.01, 0.89, 0.142, {"Spine": 0.6, "Pelvis": 0.4}),
        ( 0.12, 0.86, 0.134, {"Pelvis": 1.0}),
        ( 0.25, 0.86, 0.124, {"Pelvis": 1.0}),
        ( 0.38, 0.84, 0.110, {"Pelvis": 0.85, "Tail_1": 0.15}),
        ( 0.48, 0.80, 0.090, {"Pelvis": 0.4, "Tail_1": 0.6}),
    ]
    for sy_p, sz_p, slen, sw_p in spine_specs:
        mb_sp.add_horn([
            ((0.0, sy_p * s, (sz_p - 0.04) * s), 0.032 * s, 0.050 * s, sw_p),
            ((0.0, (sy_p + 0.07) * s, (sz_p + slen * 0.55) * s), 0.018 * s, 0.028 * s, sw_p),
            ((0.0, (sy_p + 0.16) * s, (sz_p + slen) * s), 0.002 * s, 0.003 * s, sw_p),
        ], color=c_obs, tip_color=c_obs_hi, n_sides=5, weights=sw_p, smooth=False)
        for sx in (-1.0, 1.0):
            if sy_p < 0.28:
                mb.add_fur_tuft(
                    (sx * 0.072 * s, sy_p * s, (sz_p - 0.04) * s),
                    direction=(sx * 0.46, 0.74, 0.50),
                    length=slen * 0.78 * s, width=0.036 * s,
                    color=c_char, tip_color=c_crim, weights=sw_p,
                )

    # Muscular arched neck & fierce snarling fanged demonic hound head!
    nw, hw, jw = {"Neck": 1.0}, {"Head": 1.0}, {"Jaw": 1.0}
    mb.add_limb([
        ((0.0, -0.44 * s, 0.77 * s), 0.165 * s, 0.185 * s, {"Spine": 0.35, "Neck": 0.65}),
        ((0.0, -0.58 * s, 0.86 * s), 0.145 * s, 0.155 * s, nw),
        ((0.0, -0.68 * s, 0.90 * s), 0.135 * s, 0.138 * s, {"Neck": 0.35, "Head": 0.65}),
    ], color=c_crim, ring_colors=[c_crim, c_char], n_sides=12, smooth=True)

    # Angular sculpted cranium, snout bridge & snarling upper lip
    mb.add_limb([
        ((0.0, -0.64 * s, 0.91 * s), 0.144 * s, 0.138 * s, hw),
        ((0.0, -0.80 * s, 0.89 * s), 0.118 * s, 0.104 * s, hw),
        ((0.0, -0.96 * s, 0.86 * s), 0.078 * s, 0.070 * s, hw),
        ((0.0, -1.09 * s, 0.84 * s), 0.050 * s, 0.046 * s, hw),
    ], color=c_char, ring_colors=[c_char, c_crim, c_char], n_sides=12, smooth=True)
    # Articulated snarling lower jaw + glowing fiery inner maw & forked flame tongue!
    mb.add_limb([
        ((0.0, -0.72 * s, 0.79 * s), 0.088 * s, 0.048 * s, jw),
        ((0.0, -0.90 * s, 0.76 * s), 0.064 * s, 0.038 * s, jw),
        ((0.0, -1.04 * s, 0.75 * s), 0.042 * s, 0.030 * s, jw),
    ], color=c_crim, n_sides=10, smooth=True)
    mb_fire.add_lobe((0.0, -0.86 * s, 0.81 * s), (0.046 * s, 0.095 * s, 0.022 * s), c_fire, jw, subdiv=1, smooth=True, ao_strength=0.02)
    mb_fire.add_wedge((0.0, -0.98 * s, 0.79 * s), (0.044 * s, 0.105 * s, 0.016 * s), taper_top=(0.35, 0.35), color=c_core, weights=jw, smooth=True, ao_strength=0.02)

    for sx in (-1.0, 1.0):
        # Cheekbone plates + heavy angry furrowed brow ridge + BLAZING FIERY EMISSIVE EYES!
        mb.add_lobe((sx * 0.105 * s, -0.76 * s, 0.86 * s), (0.042 * s, 0.065 * s, 0.038 * s), c_char, hw, subdiv=1, smooth=True)
        mb.add_wedge((sx * 0.078 * s, -0.79 * s, 0.968 * s), (0.068 * s, 0.082 * s, 0.028 * s), color=c_char, weights=hw, rot_euler=(math.radians(16), sx * math.radians(18), 0), smooth=True)
        mb_fire.add_lobe((sx * 0.088 * s, -0.80 * s, 0.936 * s), (0.030 * s, 0.034 * s, 0.024 * s), c_core, hw, subdiv=1, smooth=True, ao_strength=0.02)
        mb_fire.add_lobe((sx * 0.024 * s, -1.102 * s, 0.848 * s), (0.013 * s, 0.011 * s, 0.011 * s), c_fire, hw, subdiv=1, smooth=True, ao_strength=0.02)
        # Swept-back curved demonic horns + notched hound ears!
        mb_sp.add_horn([
            ((sx * 0.095 * s, -0.66 * s, 0.98 * s), 0.036 * s),
            ((sx * 0.168 * s, -0.52 * s, 1.09 * s), 0.024 * s),
            ((sx * 0.202 * s, -0.33 * s, 1.19 * s), 0.003 * s),
        ], color=c_obs, tip_color=c_obs_hi, n_sides=8, weights=hw, smooth=True)
        mb.add_wedge((sx * 0.120 * s, -0.67 * s, 0.95 * s), (0.028 * s, 0.078 * s, 0.100 * s), taper_top=(0.15, 0.15), color=c_char, weights=hw, rot_euler=(math.radians(-42), sx * math.radians(-28), 0), smooth=True)
        # Full row of snarling upper & lower razor fangs!
        mb.add_horn([((sx * 0.052 * s, -1.01 * s, 0.82 * s), 0.015 * s), ((sx * 0.054 * s, -1.02 * s, 0.742 * s), 0.002 * s)], color=c_fang, tip_color=c_fang, n_sides=6, weights=hw, smooth=True)
        mb.add_horn([((sx * 0.044 * s, -0.98 * s, 0.77 * s), 0.012 * s), ((sx * 0.045 * s, -0.99 * s, 0.830 * s), 0.002 * s)], color=c_fang, tip_color=c_fang, n_sides=6, weights=jw, smooth=True)
        for fy in (-0.94, -0.88, -0.82):
            mb.add_cone((sx * 0.056 * s, fy * s, 0.825 * s), 0.009 * s, 0.002 * s, 0.038 * s, color=c_fang, n_sides=5, weights=hw, rot_euler=(math.radians(180), 0, 0), smooth=False)
            mb.add_cone((sx * 0.048 * s, fy * s, 0.775 * s), 0.008 * s, 0.002 * s, 0.030 * s, color=c_fang, n_sides=5, weights=jw, smooth=False)

    # Long sinuous segmented whip tail w/ dorsal barbs, obsidian spine rings & blazing ember barb tip!
    mb.add_limb([
        ((0.0, 0.48 * s, 0.68 * s), 0.058 * s, 0.058 * s, {"Pelvis": 0.35, "Tail_1": 0.65}),
        ((0.0, 0.78 * s, 0.58 * s), 0.042 * s, 0.042 * s, {"Tail_1": 0.50, "Tail_2": 0.50}),
        ((0.0, 1.08 * s, 0.66 * s), 0.030 * s, 0.030 * s, {"Tail_2": 0.50, "Tail_3": 0.50}),
        ((0.0, 1.35 * s, 0.83 * s), 0.016 * s, 0.016 * s, {"Tail_3": 1.0}),
    ], color=c_char, ring_colors=[c_crim, c_char, c_char], n_sides=10, smooth=True)
    for ty, tz, tr, tw_t in ((0.64, 0.63, 0.052, {"Tail_1": 1.0}), (0.94, 0.62, 0.038, {"Tail_2": 1.0}), (1.22, 0.74, 0.026, {"Tail_3": 1.0})):
        mb_sp.add_ring((0.0, ty * s, tz * s), tr * s, 0.010 * s, color=c_obs_hi, major_seg=8, minor_seg=4, weights=tw_t, rot_euler=(math.radians(78), 0, 0), smooth=False)
        mb_sp.add_cone((0.0, ty * s, (tz + tr * 0.7) * s), 0.016 * s, 0.002 * s, 0.068 * s, color=c_obs, n_sides=5, weights=tw_t, rot_euler=(math.radians(-42), 0, 0), smooth=False)
    mb_sp.add_wedge((0.0, 1.40 * s, 0.87 * s), (0.095 * s, 0.155 * s, 0.038 * s), taper_top=(0.12, 0.12), color=c_obs, weights={"Tail_3": 1.0}, rot_euler=(math.radians(34), 0, 0), smooth=False)
    mb_fire.add_lobe((0.0, 1.38 * s, 0.86 * s), (0.030 * s, 0.058 * s, 0.024 * s), c_fire, {"Tail_3": 1.0}, subdiv=1, smooth=True, ao_strength=0.02)

    # Sinewy canine forelegs & angular digitigrade hindlegs + articulated 3-toe obsidian-clawed paws grounded at z=0.000!
    leg_defs = [
        ("FL",  1.0, -0.36, -0.34, -0.40, "Spine"),
        ("FR", -1.0, -0.36, -0.34, -0.40, "Spine"),
        ("BL",  1.0,  0.38,  0.49,  0.40, "Pelvis"),
        ("BR", -1.0,  0.38,  0.49,  0.40, "Pelvis"),
    ]
    for tag, sx, y_u, y_k, y_f, p_b in leg_defs:
        lu, ll = f"Leg{tag}_U", f"Leg{tag}_L"
        lx = sx * 0.175 * s
        mb.add_limb([
            ((lx, y_u * s, 0.64 * s), 0.094 * s, 0.108 * s, {p_b: 0.35, lu: 0.65}),
            ((lx, ((y_u + y_k) * 0.5) * s, 0.49 * s), 0.070 * s, 0.080 * s, {lu: 0.90, ll: 0.10}),
            ((lx, y_k * s, 0.34 * s), 0.054 * s, 0.064 * s, {lu: 0.45, ll: 0.55}),
            ((lx, ((y_k + y_f) * 0.5) * s, 0.18 * s), 0.044 * s, 0.052 * s, {ll: 1.0}),
            ((lx, y_f * s, 0.055 * s), 0.048 * s, 0.058 * s, {ll: 1.0}),
        ], color=c_crim, ring_colors=[c_crim, c_char, c_char, c_char], n_sides=10, smooth=True)
        # Sculpted elbow/hock obsidian spur + sinew tendon bulge
        mb_sp.add_cone((lx, (y_k + 0.055) * s, 0.34 * s), 0.022 * s, 0.002 * s, 0.082 * s, color=c_obs_hi, n_sides=5, weights={lu: 0.4, ll: 0.6}, rot_euler=(math.radians(-68), 0, 0), smooth=False)
        # Grounded paw pad (exact minZ = 0.000!) + 3 sculpted canine toe pads & curved obsidian claws!
        paw_h = 0.068 * s
        mb.add_wedge((lx, (y_f - 0.045) * s, paw_h * 0.5), (0.104 * s, 0.155 * s, paw_h), taper_top=(0.76, 0.70), color=c_char, weights={ll: 1.0}, smooth=True)
        for cx_off in (-0.034, 0.0, 0.034):
            mb.add_lobe((lx + cx_off * s, (y_f - 0.102) * s, 0.032 * s), (0.022 * s, 0.034 * s, 0.024 * s), c_char, {ll: 1.0}, subdiv=1, smooth=True)
            mb_sp.add_horn([
                ((lx + cx_off * s, (y_f - 0.122) * s, 0.036 * s), 0.013 * s),
                ((lx + cx_off * s, (y_f - 0.185) * s, 0.014 * s), 0.002 * s),
            ], color=c_obs_hi, tip_color=c_obs, n_sides=5, weights={ll: 1.0}, smooth=False)

    mb.finalize(make_hdos_material("HDOS_Hellhound_Body", pbr="matte"), arm_obj)
    mb_sp.finalize(make_hdos_material("HDOS_Hellhound_Obsidian", pbr="chitin"), arm_obj)
    mb_fire.finalize(make_hdos_material("HDOS_Hellhound_Fire", pbr="emissive", emissive_hex=c_fire, emissive_strength=2.2), arm_obj, ao_vertical_strength=0.0, ao_cavity_strength=0.0)

    # Custom smooth BEZIER animations incl. COILED LEAPING BITE ATTACK!
    idle_a = {
        "Spine": (2, 0, 2), "Neck": (4, 0, 5), "Head": (-2, 0, 5), "Jaw": (10, 0, 0),
        "Tail_1": (-6, 0, 16), "Tail_2": (8, 0, 22), "Tail_3": (12, 0, 18),
    }
    idle_b = {
        "Spine": (-3, 0, -2), "Neck": (-5, 0, -6), "Head": (-6, 0, -8), "Jaw": (18, 0, 0),
        "Tail_1": (-10, 0, -16), "Tail_2": (10, 0, -22), "Tail_3": (10, 0, -18),
    }
    author_action(arm_obj, "idle", 60, [
        (0,  idle_a, {"Pelvis": (0, 0, -0.016 * s)}),
        (30, idle_b, {"Pelvis": (0, 0,  0.020 * s)}),
        (60, idle_a, {"Pelvis": (0, 0, -0.016 * s)}),
    ])

    w1 = {
        "Spine": (3, 3, -5), "Neck": (-4, 0, 4), "Jaw": (14, 0, 0),
        "LegFL_U": quad_leg(30), "LegFL_L": quad_leg(-16),
        "LegBR_U": quad_leg(28), "LegBR_L": quad_leg(-14),
        "LegFR_U": quad_leg(-24), "LegFR_L": quad_leg(-32),
        "LegBL_U": quad_leg(-22), "LegBL_L": quad_leg(-28),
        "Tail_1": (-8, 0, 18), "Tail_2": (6, 0, -18), "Tail_3": (8, 0, 20),
    }
    w2 = {
        "Spine": (3, -3, 5), "Neck": (-4, 0, -4), "Jaw": (10, 0, 0),
        "LegFR_U": quad_leg(30), "LegFR_L": quad_leg(-16),
        "LegBL_U": quad_leg(28), "LegBL_L": quad_leg(-14),
        "LegFL_U": quad_leg(-24), "LegFL_L": quad_leg(-32),
        "LegBR_U": quad_leg(-22), "LegBR_L": quad_leg(-28),
        "Tail_1": (-8, 0, -18), "Tail_2": (6, 0, 18), "Tail_3": (8, 0, -20),
    }
    author_action(arm_obj, "walk", 30, [
        (0,  w1,     {"Pelvis": (0, 0, -0.022 * s)}),
        (8,  idle_b, {"Pelvis": (0, 0,  0.024 * s)}),
        (15, w2,     {"Pelvis": (0, 0, -0.022 * s)}),
        (23, idle_a, {"Pelvis": (0, 0,  0.024 * s)}),
        (30, w1,     {"Pelvis": (0, 0, -0.022 * s)}),
    ])

    # COILED LEAPING BITE ATTACK!
    a_coil = {
        "Pelvis": (-20, 0, 0), "Spine": (-12, 0, 0), "Neck": (-16, 0, 0), "Head": (10, 0, 0), "Jaw": (44, 0, 0),
        "LegFL_U": quad_leg(36, -10), "LegFL_L": quad_leg(-58),
        "LegFR_U": quad_leg(36, 10),  "LegFR_L": quad_leg(-58),
        "LegBL_U": quad_leg(42, -8),  "LegBL_L": quad_leg(-52),
        "LegBR_U": quad_leg(42, 8),   "LegBR_L": quad_leg(-52),
        "Tail_1": (22, 0, 0), "Tail_2": (18, 0, 0), "Tail_3": (14, 0, 0),
    }
    a_leap = {
        "Pelvis": (16, 0, 0), "Spine": (14, 0, 0), "Neck": (22, 0, 0), "Head": (12, 0, 0), "Jaw": (48, 0, 0),
        "LegFL_U": quad_leg(56, -12), "LegFL_L": quad_leg(-10),
        "LegFR_U": quad_leg(56, 12),  "LegFR_L": quad_leg(-10),
        "LegBL_U": quad_leg(-48, -6), "LegBL_L": quad_leg(-14),
        "LegBR_U": quad_leg(-48, 6),  "LegBR_L": quad_leg(-14),
        "Tail_1": (-18, 0, 0), "Tail_2": (-10, 0, 0), "Tail_3": (8, 0, 0),
    }
    a_bite = {
        "Pelvis": (12, 0, 0), "Spine": (16, 0, 0), "Neck": (26, 0, 0), "Head": (18, 0, 0), "Jaw": (0, 0, 0),
        "LegFL_U": quad_leg(34, -8), "LegFL_L": quad_leg(-24),
        "LegFR_U": quad_leg(34, 8),  "LegFR_L": quad_leg(-24),
        "LegBL_U": quad_leg(-22, 0), "LegBL_L": quad_leg(-18),
        "LegBR_U": quad_leg(-22, 0), "LegBR_L": quad_leg(-18),
        "Tail_1": (-12, 0, 14), "Tail_2": (10, 0, -14),
    }
    author_action(arm_obj, "attack", 34, [
        (0,  idle_a, {"Pelvis": (0, 0, 0)}),
        (9,  a_coil, {"Pelvis": (0, 0.20 * s, -0.15 * s)}),
        (15, a_leap, {"Pelvis": (0, -0.26 * s, 0.16 * s)}),
        (20, a_bite, {"Pelvis": (0, -0.32 * s, -0.05 * s)}),
        (34, idle_a, {"Pelvis": (0, 0, 0)}),
    ])

    d1 = {"Root": (0, 38, 0), "Neck": (20, 14, 0), "Head": (12, 10, 0), "Jaw": (32, 0, 0)}
    d2 = {
        "Root": (0, 88, 6), "Neck": (14, 10, 0), "Head": (18, 6, 0), "Jaw": (18, 0, 0),
        "LegFL_U": quad_leg(20, -18), "LegFR_U": quad_leg(-10, 16),
        "LegBL_U": quad_leg(14, -14), "LegBR_U": quad_leg(-8, 14),
    }
    author_action(arm_obj, "death", 45, [
        (0,  idle_a, {"Root": (0, 0, 0)}),
        (14, d1,     {"Root": (0, 0, -0.05 * s)}),
        (30, d2,     {"Root": (0.28 * s, 0, 0.20 * s)}),
        (45, d2,     {"Root": (0.28 * s, 0, 0.20 * s)}),
    ])
    return _export_and_validate("hellhound")


# ==============================================================================
# 9. STONE GOLEM (2,800-4,000 tris — Camdozaal Chiseled Granite Runic Golem!)
# ==============================================================================
def build_golem_stone_glb():
    clear_scene()
    s = 1.32  # ~2.40m Camdozaal Body/Mind/Flawed Stone Golem
    arm_obj = create_armature(
        "StoneGolemRig",
        make_human_bone_defs(scale=s, shoulder_w=0.30, hip_x=0.145, hunch_y=-0.025),
    )
    g = _bone_coords(scale=s, shoulder_w=0.30, hip_x=0.145, hunch_y=-0.025)
    mb_st = HdosMeshBuilder("StoneGolem_Granite")
    mb_fe = HdosMeshBuilder("StoneGolem_IronClamps")
    mb_ru = HdosMeshBuilder("StoneGolem_CyanRunes")

    c_gran, c_gran_d, c_gran_hi = "#7E8589", "#565D62", "#A0A8AC"
    c_iron, c_iron_hi = "#4C545E", "#76808C"
    c_cyan, c_cyan_hi = "#68EEFF", "#C4FAFF"

    hy = g["hy"]
    cw, sw_w, pw = {"Chest": 1.0}, {"Spine": 1.0}, {"Pelvis": 1.0}

    # Glowing pale-cyan runic inner energy core seams joining all granite blocks!
    mb_ru.add_loft([
        {"c": (0.0, 0.0, g["z_hip"] + 0.02 * s),         "rx": 0.145 * s, "ry": 0.115 * s, "n": 10, "w": {"Pelvis": 0.5, "Spine": 0.5}},
        {"c": (0.0, hy * 0.4, g["z_spine"] + 0.06 * s),  "rx": 0.158 * s, "ry": 0.125 * s, "n": 10, "w": sw_w},
        {"c": (0.0, hy * 0.8, g["z_chest"] + 0.10 * s),  "rx": 0.205 * s, "ry": 0.145 * s, "n": 10, "w": cw},
        {"c": (0.0, hy * 1.05, g["z_neck"] + 0.04 * s),  "rx": 0.088 * s, "ry": 0.085 * s, "n": 10, "w": {"Neck": 0.65, "Head": 0.35}},
    ], color=c_cyan, cap_bottom=True, cap_top=True, smooth=False, ao_strength=0.02)

    # Heavy beveled chiseled granite torso monolith blocks!
    # Pelvis masonry block + chiseled hip tasset slabs
    sculpt_chiseled_block(mb_st, (0.0, 0.0, g["z_hip"] - 0.01 * s), (0.44 * s, 0.30 * s, 0.22 * s), c_gran_d, bevel=0.028 * s, weights=pw, top_scale=0.92)
    for sx in (-1.0, 1.0):
        sculpt_chiseled_block(mb_st, (sx * 0.22 * s, 0.0, g["z_hip"] - 0.08 * s), (0.10 * s, 0.24 * s, 0.22 * s), c_gran, bevel=0.018 * s, weights={"Pelvis": 0.65, f"Thigh_{'L' if sx > 0 else 'R'}": 0.35}, rot_euler=(0, sx * math.radians(-10), 0))
    # Segmented granite abdomen block (leaves crisp glowing cyan seam above & below!)
    sculpt_chiseled_block(mb_st, (0.0, hy * 0.35, g["z_spine"] + 0.05 * s), (0.39 * s, 0.28 * s, 0.18 * s), c_gran, bevel=0.026 * s, weights=sw_w, top_scale=1.08)
    # Massive trapezoidal chiseled granite chest monolith!
    sculpt_chiseled_block(mb_st, (0.0, hy * 0.80, g["z_chest"] + 0.10 * s), (0.58 * s, 0.37 * s, 0.32 * s), c_gran, bevel=0.036 * s, weights=cw, top_scale=1.10, chip_color=c_gran_d)
    # Recessed bevel pectoral stone plates + chiseled collar cornice + heavy upper back monolith hunch
    for sx in (-1.0, 1.0):
        sculpt_chiseled_block(mb_st, (sx * 0.155 * s, hy * 0.82 - 0.165 * s, g["z_chest"] + 0.11 * s), (0.21 * s, 0.075 * s, 0.21 * s), c_gran_hi, bevel=0.018 * s, weights=cw)
        sculpt_chiseled_block(mb_st, (sx * 0.17 * s, hy * 0.90, g["z_neck"] - 0.01 * s), (0.18 * s, 0.24 * s, 0.095 * s), c_gran_d, bevel=0.016 * s, weights=cw, rot_euler=(0, sx * math.radians(-16), 0))
    sculpt_chiseled_block(mb_st, (0.0, hy * 0.85 + 0.165 * s, g["z_chest"] + 0.13 * s), (0.42 * s, 0.14 * s, 0.28 * s), c_gran_d, bevel=0.024 * s, weights=cw)
    # Rear glowing runic reactor core & iron spine clamps
    mb_ru.add_ring((0.0, hy * 0.85 + 0.238 * s, g["z_chest"] + 0.13 * s), 0.088 * s, 0.016 * s, color=c_cyan, major_seg=8, minor_seg=4, weights=cw, rot_euler=(math.radians(90), 0, 0), smooth=False, ao_strength=0.02)
    mb_ru.add_lobe((0.0, hy * 0.85 + 0.232 * s, g["z_chest"] + 0.13 * s), (0.042 * s, 0.024 * s, 0.042 * s), c_cyan_hi, cw, subdiv=1, smooth=False, ao_strength=0.02)

    # Glowing pale-cyan Body/Mind Runic Sigil carved on chest monolith + weathered iron corner clamps & rivets!
    ry_c = hy * 0.82 - 0.205 * s
    mb_ru.add_box((0.0, ry_c, g["z_chest"] + 0.11 * s), (0.034 * s, 0.022 * s, 0.22 * s), color=c_cyan_hi, weights=cw, smooth=False, ao_strength=0.02)
    mb_ru.add_ring((0.0, ry_c, g["z_chest"] + 0.12 * s), 0.072 * s, 0.014 * s, color=c_cyan, major_seg=8, minor_seg=4, weights=cw, rot_euler=(math.radians(90), 0, math.radians(22.5)), smooth=False, ao_strength=0.02)
    mb_ru.add_box((0.0, ry_c, g["z_chest"] + 0.02 * s), (0.150 * s, 0.022 * s, 0.026 * s), color=c_cyan, weights=cw, smooth=False, ao_strength=0.02)
    mb_ru.add_box((0.0, hy * 0.35 - 0.145 * s, g["z_spine"] + 0.05 * s), (0.16 * s, 0.022 * s, 0.024 * s), color=c_cyan, weights=sw_w, smooth=False, ao_strength=0.02)
    for sx in (-1.0, 1.0):
        for cz_cl in (g["z_chest"] + 0.21 * s, g["z_chest"] - 0.01 * s):
            mb_fe.add_box((sx * 0.25 * s, hy * 0.82 - 0.175 * s, cz_cl), (0.082 * s, 0.048 * s, 0.042 * s), color=c_iron, bevel=0.008 * s, weights=cw, smooth=False)
            mb_fe.add_lobe((sx * 0.26 * s, hy * 0.82 - 0.200 * s, cz_cl), (0.016 * s, 0.014 * s, 0.016 * s), c_iron_hi, cw, subdiv=1, smooth=True)
        mb_fe.add_box((sx * 0.17 * s, hy * 0.35 - 0.135 * s, g["z_spine"] + 0.05 * s), (0.058 * s, 0.036 * s, 0.044 * s), color=c_iron, bevel=0.006 * s, weights=sw_w, smooth=False)

    # Broad Stone Shoulders, Segmented Beveled Granite Arms & Crushing Blocky Stone Fists!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        th, sh, ft = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        w_sh = {"Chest": 0.40, ua: 0.60}

        # Glowing cyan shoulder joint core
        mb_ru.add_lobe((sx * g["sw"], hy, g["z_sh"]), (0.092 * s, 0.092 * s, 0.092 * s), c_cyan, w_sh, subdiv=1, smooth=False, ao_strength=0.02)
        # Towering two-tiered beveled granite shoulder monolith boulder w/ iron strap & glowing runic trim!
        sculpt_chiseled_block(mb_st, (sx * (g["sw"] + 0.035 * s), hy, g["z_sh"] + 0.075 * s), (0.28 * s, 0.30 * s, 0.24 * s), c_gran_hi, bevel=0.032 * s, weights=w_sh, rot_euler=(0, sx * math.radians(-14), 0), top_scale=0.84)
        sculpt_chiseled_block(mb_st, (sx * (g["sw"] + 0.048 * s), hy, g["z_sh"] + 0.175 * s), (0.18 * s, 0.22 * s, 0.08 * s), c_gran_d, bevel=0.016 * s, weights=w_sh, rot_euler=(0, sx * math.radians(-14), 0), top_scale=0.76)
        mb_fe.add_box((sx * (g["sw"] + 0.035 * s), hy, g["z_sh"] + 0.095 * s), (0.295 * s, 0.055 * s, 0.245 * s), color=c_iron, bevel=0.008 * s, weights=w_sh, rot_euler=(0, sx * math.radians(-14), 0), smooth=False)
        mb_ru.add_box((sx * (g["sw"] + 0.165 * s), hy, g["z_sh"] + 0.075 * s), (0.024 * s, 0.16 * s, 0.024 * s), color=c_cyan, weights=w_sh, rot_euler=(0, sx * math.radians(-14), 0), smooth=False, ao_strength=0.02)

        # Upper arm granite pillar + glowing elbow core + massive flared armored forearm block w/ rune strip!
        sculpt_chiseled_block(mb_st, (sx * (g["sw"] + 0.022 * s), hy + 0.008 * s, (g["z_sh"] + g["z_elb"]) * 0.5 - 0.01 * s), (0.185 * s, 0.195 * s, 0.21 * s), c_gran, bevel=0.022 * s, weights={ua: 1.0})
        mb_ru.add_lobe((sx * (g["sw"] + 0.026 * s), hy + 0.015 * s, g["z_elb"]), (0.076 * s, 0.076 * s, 0.068 * s), c_cyan, {ua: 0.5, fa: 0.5}, subdiv=1, smooth=False, ao_strength=0.02)
        sculpt_chiseled_block(mb_st, (sx * (g["sw"] + 0.035 * s), hy - 0.008 * s, (g["z_elb"] + g["z_wri"]) * 0.5), (0.215 * s, 0.225 * s, 0.22 * s), c_gran_hi, bevel=0.024 * s, weights={fa: 1.0}, top_scale=0.86)
        sculpt_chiseled_block(mb_st, (sx * (g["sw"] + 0.115 * s), hy - 0.008 * s, (g["z_elb"] + g["z_wri"]) * 0.5), (0.078 * s, 0.165 * s, 0.18 * s), c_gran_d, bevel=0.014 * s, weights={fa: 1.0})
        mb_fe.add_box((sx * (g["sw"] + 0.035 * s), hy - 0.008 * s, (g["z_elb"] + g["z_wri"]) * 0.5 + 0.05 * s), (0.232 * s, 0.242 * s, 0.036 * s), color=c_iron, bevel=0.006 * s, weights={fa: 1.0}, smooth=False)
        mb_ru.add_box((sx * (g["sw"] + 0.155 * s), hy - 0.008 * s, (g["z_elb"] + g["z_wri"]) * 0.5), (0.020 * s, 0.028 * s, 0.14 * s), color=c_cyan, weights={fa: 1.0}, smooth=False, ao_strength=0.02)
        mb_ru.add_ring((sx * (g["sw"] + 0.035 * s), hy - 0.020 * s, g["z_wri"] + 0.01 * s), 0.095 * s, 0.016 * s, color=c_cyan, major_seg=8, minor_seg=4, weights={fa: 0.5, ha: 0.5}, smooth=False, ao_strength=0.02)

        # Colossal blocky stone crushing fist + chiseled fingers, knuckle iron bar & thumb!
        hx_p = sx * (g["sw"] + 0.038 * s)
        hy_p = hy - 0.032 * s
        hz_p = g["z_hand"] - 0.015 * s
        sculpt_chiseled_block(mb_st, (hx_p, hy_p, hz_p), (0.195 * s, 0.205 * s, 0.185 * s), c_gran, bevel=0.020 * s, weights={ha: 1.0})
        mb_fe.add_box((hx_p + sx * 0.095 * s, hy_p, hz_p + 0.02 * s), (0.030 * s, 0.175 * s, 0.044 * s), color=c_iron_hi, bevel=0.006 * s, weights={ha: 1.0}, smooth=False)
        mb_st.add_box((hx_p - sx * 0.095 * s, hy_p - 0.075 * s, hz_p), (0.060 * s, 0.088 * s, 0.070 * s), color=c_gran_d, bevel=0.010 * s, weights={ha: 1.0}, smooth=False)
        for fk in range(3):
            mb_st.add_box((hx_p + sx * 0.085 * s, hy_p - 0.060 * s + fk * 0.060 * s, hz_p - 0.042 * s), (0.055 * s, 0.048 * s, 0.092 * s), color=c_gran_hi, bevel=0.008 * s, weights={ha: 1.0}, smooth=False)

        # Heavy Chiseled Stone Legs, Glowing Knee Seams, Shin Runes & Wide Pillar Feet grounded at z=0.000!
        lx = sx * g["hx"]
        sculpt_chiseled_block(mb_st, (lx, -0.005 * s, (g["z_hip"] + g["z_knee"]) * 0.5), (0.225 * s, 0.235 * s, 0.33 * s), c_gran, bevel=0.024 * s, weights={th: 1.0}, top_scale=1.08)
        mb_ru.add_lobe((lx, -0.01 * s, g["z_knee"]), (0.084 * s, 0.084 * s, 0.062 * s), c_cyan, {th: 0.5, sh: 0.5}, subdiv=1, smooth=False, ao_strength=0.02)
        sculpt_chiseled_block(mb_st, (lx, -0.098 * s, g["z_knee"] + 0.01 * s), (0.145 * s, 0.085 * s, 0.135 * s), c_gran_hi, bevel=0.016 * s, weights={th: 0.45, sh: 0.55})
        sculpt_chiseled_block(mb_st, (lx, 0.005 * s, (g["z_knee"] + g["z_ankle"]) * 0.5 + 0.01 * s), (0.215 * s, 0.225 * s, 0.30 * s), c_gran_d, bevel=0.024 * s, weights={sh: 1.0}, top_scale=0.92)
        mb_fe.add_box((lx, 0.005 * s, g["z_ankle"] + 0.08 * s), (0.232 * s, 0.242 * s, 0.040 * s), color=c_iron, bevel=0.006 * s, weights={sh: 1.0}, smooth=False)
        mb_ru.add_box((lx, -0.115 * s, (g["z_knee"] + g["z_ankle"]) * 0.5), (0.028 * s, 0.020 * s, 0.14 * s), color=c_cyan, weights={sh: 1.0}, smooth=False, ao_strength=0.02)
        foot_h = 0.125 * s
        sculpt_chiseled_block(mb_st, (lx, -0.048 * s, foot_h * 0.5), (0.235 * s, 0.335 * s, foot_h), c_gran, bevel=0.020 * s, weights={ft: 1.0}, top_scale=0.88)
        sculpt_chiseled_block(mb_st, (lx, 0.105 * s, foot_h * 0.42), (0.165 * s, 0.095 * s, foot_h * 0.84), c_gran_d, bevel=0.014 * s, weights={ft: 1.0})
        mb_fe.add_box((lx, -0.185 * s, 0.048 * s), (0.165 * s, 0.032 * s, 0.056 * s), color=c_iron, bevel=0.006 * s, weights={ft: 1.0}, smooth=False)

    # BLOCKY SCULPTED GRANITE HEAD w/ GLOWING PALE-CYAN RUNE VISOR!
    hw = {"Head": 1.0}
    hy_h = g["hy"] * 1.15
    hz = g["z_head0"]
    sculpt_chiseled_block(mb_st, (0.0, hy_h, hz + 0.135 * s), (0.245 * s, 0.265 * s, 0.265 * s), c_gran, bevel=0.028 * s, weights=hw, top_scale=0.92)
    # Heavy overhanging chiseled stone brow crest & angular jaw block
    sculpt_chiseled_block(mb_st, (0.0, hy_h - 0.115 * s, hz + 0.205 * s), (0.255 * s, 0.095 * s, 0.072 * s), c_gran_hi, bevel=0.014 * s, weights=hw)
    sculpt_chiseled_block(mb_st, (0.0, hy_h - 0.105 * s, hz + 0.055 * s), (0.215 * s, 0.088 * s, 0.095 * s), c_gran_d, bevel=0.014 * s, weights=hw)
    # Glowing horizontal pale-cyan RUNE VISOR + vertical forehead rune inlay!
    mb_ru.add_box((0.0, hy_h - 0.138 * s, hz + 0.140 * s), (0.185 * s, 0.036 * s, 0.038 * s), color=c_cyan_hi, weights=hw, smooth=False, ao_strength=0.02)
    mb_ru.add_box((0.0, hy_h - 0.162 * s, hz + 0.210 * s), (0.026 * s, 0.020 * s, 0.068 * s), color=c_cyan, weights=hw, smooth=False, ao_strength=0.02)
    # Iron ear-rivet temple plates
    for sx in (-1.0, 1.0):
        mb_fe.add_box((sx * 0.128 * s, hy_h, hz + 0.135 * s), (0.032 * s, 0.110 * s, 0.110 * s), color=c_iron_hi, bevel=0.006 * s, weights=hw, smooth=False)

    mb_st.finalize(make_hdos_material("HDOS_StoneGolem_Granite", pbr="stone"), arm_obj)
    mb_fe.finalize(make_hdos_material("HDOS_StoneGolem_Iron", pbr="metal"), arm_obj)
    mb_ru.finalize(make_hdos_material("HDOS_StoneGolem_Runes", pbr="emissive", emissive_hex=c_cyan, emissive_strength=2.1), arm_obj, ao_vertical_strength=0.0, ao_cavity_strength=0.0)
    author_golem_slam_4_clips(arm_obj, scale=s)
    return _export_and_validate("golem_stone")


# ==============================================================================
# 10. CHAOS GOLEM (3,000-4,200 tris — Cracked Obsidian & Blazing Chaos Runes!)
# ==============================================================================
def build_golem_chaos_glb():
    clear_scene()
    s = 1.35  # ~2.48m Camdozaal Chaos Golem
    arm_obj = create_armature(
        "ChaosGolemRig",
        make_human_bone_defs(scale=s, shoulder_w=0.31, hip_x=0.148, hunch_y=-0.04),
    )
    g = _bone_coords(scale=s, shoulder_w=0.31, hip_x=0.148, hunch_y=-0.04)
    mb_bas = HdosMeshBuilder("ChaosGolem_BasaltCore")
    mb_obs = HdosMeshBuilder("ChaosGolem_ObsidianArmor")
    mb_mag = HdosMeshBuilder("ChaosGolem_ChaosRunes")

    c_bas, c_bas_d = "#302B32", "#1E1A20"
    c_obs, c_obs_hi, c_obs_d = "#24202C", "#4A4058", "#16131C"
    c_chaos, c_hot = "#FF3A12", "#FFA822"

    hy = g["hy"]
    cw, sw_w, pw = {"Chest": 1.0}, {"Spine": 1.0}, {"Pelvis": 1.0}

    # BLAZING MOLTEN CHAOS CORE visible through jagged cracks between obsidian slabs!
    mb_mag.add_loft([
        {"c": (0.0, 0.0, g["z_hip"] + 0.02 * s),         "rx": 0.165 * s, "ry": 0.130 * s, "n": 10, "w": {"Pelvis": 0.5, "Spine": 0.5}},
        {"c": (0.0, hy * 0.4, g["z_spine"] + 0.06 * s),  "rx": 0.185 * s, "ry": 0.145 * s, "n": 10, "w": sw_w},
        {"c": (0.0, hy * 0.82, g["z_chest"] + 0.11 * s), "rx": 0.255 * s, "ry": 0.182 * s, "n": 10, "w": cw},
        {"c": (0.0, hy * 1.05, g["z_neck"] + 0.04 * s),  "rx": 0.092 * s, "ry": 0.090 * s, "n": 10, "w": {"Neck": 0.65, "Head": 0.35}},
    ], color=c_chaos, ring_colors=[c_chaos, c_hot, c_chaos], cap_bottom=True, cap_top=True, smooth=False, ao_strength=0.02)

    # Dark fractured basalt inner frame + JAGGED CRACKED-OPEN OBSIDIAN ARMOR SLABS!
    sculpt_chiseled_block(mb_bas, (0.0, 0.0, g["z_hip"] - 0.02 * s), (0.42 * s, 0.28 * s, 0.20 * s), c_bas, bevel=0.024 * s, weights=pw)
    # Split jagged obsidian carapace plates on chest, ribs & back (cracked open to expose blazing crimson-orange chaos!)
    for sx in (-1.0, 1.0):
        # Primary & secondary overlapping split obsidian chest slabs
        sculpt_chiseled_block(
            mb_obs,
            (sx * 0.175 * s, hy * 0.80 - 0.135 * s, g["z_chest"] + 0.11 * s),
            (0.24 * s, 0.135 * s, 0.32 * s), c_obs, bevel=0.020 * s,
            weights=cw, rot_euler=(math.radians(-6), sx * math.radians(-10), sx * math.radians(-18)), top_scale=1.14, chip_color=c_obs_hi,
        )
        sculpt_chiseled_block(
            mb_obs,
            (sx * 0.24 * s, hy * 0.80 - 0.12 * s, g["z_chest"] + 0.19 * s),
            (0.14 * s, 0.14 * s, 0.16 * s), c_obs_hi, bevel=0.016 * s,
            weights=cw, rot_euler=(math.radians(10), sx * math.radians(-22), sx * math.radians(-14)), top_scale=0.72,
        )
        # Rear jagged obsidian spine-wing slabs & double volcanic dorsal spikes
        sculpt_chiseled_block(
            mb_obs,
            (sx * 0.155 * s, hy * 0.85 + 0.145 * s, g["z_chest"] + 0.13 * s),
            (0.22 * s, 0.135 * s, 0.34 * s), c_obs_d, bevel=0.020 * s,
            weights=cw, rot_euler=(math.radians(10), sx * math.radians(12), sx * math.radians(16)), top_scale=0.82, chip_color=c_obs_hi,
        )
        for sp_z, sp_l, sp_ang in ((g["z_neck"] + 0.01 * s, 0.26, -26), (g["z_chest"] + 0.06 * s, 0.20, -48)):
            mb_obs.add_cone(
                (sx * 0.145 * s, hy * 0.85 + 0.19 * s, sp_z),
                0.056 * s, 0.004 * s, sp_l * s,
                color=c_obs_hi, n_sides=5, weights=cw,
                rot_euler=(math.radians(sp_ang), sx * math.radians(18), 0.0), smooth=False,
            )
        # Jagged obsidian abdomen rib-slabs, glowing flank cracks & angular hip armor skirts
        sculpt_chiseled_block(mb_obs, (sx * 0.155 * s, hy * 0.35 - 0.075 * s, g["z_spine"] + 0.04 * s), (0.165 * s, 0.165 * s, 0.145 * s), c_obs, bevel=0.016 * s, weights=sw_w, rot_euler=(0, 0, sx * math.radians(-14)), chip_color=c_obs_hi)
        sculpt_chiseled_block(mb_obs, (sx * 0.225 * s, 0.0, g["z_hip"] - 0.08 * s), (0.105 * s, 0.24 * s, 0.26 * s), c_obs_d, bevel=0.014 * s, weights={"Pelvis": 0.65, f"Thigh_{'L' if sx > 0 else 'R'}": 0.35}, rot_euler=(0, sx * math.radians(-14), 0), top_scale=0.78)
        mb_mag.add_box((sx * 0.245 * s, hy * 0.80 - 0.08 * s, g["z_chest"] + 0.08 * s), (0.022 * s, 0.12 * s, 0.022 * s), color=c_chaos, weights=cw, rot_euler=(0, sx * math.radians(24), 0), smooth=False, ao_strength=0.02)

    # Blazing Chaos Rune Emblem crackling down front & rear chest fissures!
    ry_c = hy * 0.82 - 0.215 * s
    mb_mag.add_box((0.0, ry_c, g["z_chest"] + 0.11 * s), (0.044 * s, 0.032 * s, 0.28 * s), color=c_hot, weights=cw, smooth=False, ao_strength=0.02)
    mb_mag.add_ring((0.0, ry_c - 0.004 * s, g["z_chest"] + 0.11 * s), 0.078 * s, 0.015 * s, color=c_chaos, major_seg=8, minor_seg=4, weights=cw, rot_euler=(math.radians(90), 0, 0), smooth=False, ao_strength=0.02)
    for ang in (-38, 38):
        mb_mag.add_box((0.0, ry_c - 0.006 * s, g["z_chest"] + 0.12 * s), (0.195 * s, 0.026 * s, 0.026 * s), color=c_chaos, weights=cw, rot_euler=(0.0, math.radians(ang), 0.0), smooth=False, ao_strength=0.02)
    mb_mag.add_ring((0.0, hy * 0.85 + 0.218 * s, g["z_chest"] + 0.13 * s), 0.088 * s, 0.018 * s, color=c_chaos, major_seg=8, minor_seg=4, weights=cw, rot_euler=(math.radians(90), 0, 0), smooth=False, ao_strength=0.02)

    # Jagged Obsidian Arms, FLOATING SHOULDER RUNE SHARDS & Fractured Obsidian Legs!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        th, sh, ft = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        w_sh = {"Chest": 0.35, ua: 0.65}
        w_fl = {f"Shoulder_{side}": 1.0}

        # Molten chaos shoulder socket core + jagged layered obsidian pauldrons
        mb_mag.add_lobe((sx * g["sw"], hy, g["z_sh"]), (0.095 * s, 0.095 * s, 0.095 * s), c_chaos, w_sh, subdiv=1, smooth=False, ao_strength=0.02)
        sculpt_chiseled_block(mb_obs, (sx * (g["sw"] + 0.03 * s), hy, g["z_sh"] + 0.055 * s), (0.26 * s, 0.28 * s, 0.22 * s), c_obs, bevel=0.026 * s, weights=w_sh, rot_euler=(0, sx * math.radians(-18), 0), top_scale=0.78, chip_color=c_obs_hi)
        sculpt_chiseled_block(mb_obs, (sx * (g["sw"] + 0.11 * s), hy, g["z_sh"] - 0.03 * s), (0.14 * s, 0.22 * s, 0.16 * s), c_obs_d, bevel=0.016 * s, weights=w_sh, rot_euler=(0, sx * math.radians(-34), 0), top_scale=0.70, chip_color=c_obs_hi)
        mb_mag.add_box((sx * (g["sw"] + 0.155 * s), hy, g["z_sh"] + 0.065 * s), (0.024 * s, 0.18 * s, 0.024 * s), color=c_hot, weights=w_sh, rot_euler=(0, sx * math.radians(-18), 0), smooth=False, ao_strength=0.02)

        # FLOATING SHOULDER RUNE SHARDS (4 faceted crystal obelisks w/ orbiting chaos rune rings per shoulder!)
        for k, (ox, oy, oz, h_sh, r_sh, tilt_y) in enumerate((
            (sx * (g["sw"] + 0.08 * s), hy - 0.02 * s, g["z_sh"] + 0.32 * s, 0.24 * s, 0.060 * s, sx * 22),
            (sx * (g["sw"] + 0.20 * s), hy + 0.05 * s, g["z_sh"] + 0.22 * s, 0.18 * s, 0.046 * s, sx * 42),
            (sx * (g["sw"] - 0.02 * s), hy + 0.10 * s, g["z_sh"] + 0.37 * s, 0.17 * s, 0.042 * s, sx * -14),
            (sx * (g["sw"] + 0.23 * s), hy - 0.08 * s, g["z_sh"] + 0.33 * s, 0.13 * s, 0.034 * s, sx * 32),
        )):
            p_c = Vector((ox, oy, oz))
            rot_sh = (math.radians(8 if k % 2 == 0 else -12), math.radians(tilt_y), 0.0)
            mb_obs.add_cone(p_c, r_sh, 0.002 * s, h_sh * 0.58, color=c_obs_hi, n_sides=6, weights=w_fl, rot_euler=rot_sh, smooth=False)
            mb_obs.add_cone(p_c, r_sh, 0.002 * s, -h_sh * 0.42, color=c_obs, n_sides=6, weights=w_fl, rot_euler=rot_sh, smooth=False)
            mb_mag.add_lobe(p_c, (r_sh * 0.74, r_sh * 0.74, h_sh * 0.22), c_hot if k == 0 else c_chaos, w_fl, subdiv=1, smooth=False, ao_strength=0.02)
            if k < 2:
                mb_mag.add_ring(p_c, r_sh * 1.25, 0.010 * s, color=c_chaos, major_seg=8, minor_seg=4, weights=w_fl, rot_euler=rot_sh, smooth=False, ao_strength=0.02)

        # Fractured upper arm, molten elbow crack, layered jagged forearm carapace & clawed obsidian crushing fist!
        sculpt_chiseled_block(mb_bas, (sx * (g["sw"] + 0.022 * s), hy + 0.008 * s, (g["z_sh"] + g["z_elb"]) * 0.5), (0.175 * s, 0.185 * s, 0.21 * s), c_bas, bevel=0.020 * s, weights={ua: 1.0})
        sculpt_chiseled_block(mb_obs, (sx * (g["sw"] + 0.095 * s), hy + 0.008 * s, (g["z_sh"] + g["z_elb"]) * 0.5), (0.08 * s, 0.145 * s, 0.17 * s), c_obs_hi, bevel=0.014 * s, weights={ua: 1.0})
        mb_mag.add_lobe((sx * (g["sw"] + 0.026 * s), hy + 0.015 * s, g["z_elb"]), (0.080 * s, 0.080 * s, 0.070 * s), c_chaos, {ua: 0.5, fa: 0.5}, subdiv=1, smooth=False, ao_strength=0.02)
        sculpt_chiseled_block(mb_obs, (sx * (g["sw"] + 0.036 * s), hy - 0.008 * s, (g["z_elb"] + g["z_wri"]) * 0.5), (0.225 * s, 0.235 * s, 0.23 * s), c_obs, bevel=0.022 * s, weights={fa: 1.0}, top_scale=0.80, chip_color=c_obs_hi)
        sculpt_chiseled_block(mb_obs, (sx * (g["sw"] + 0.125 * s), hy - 0.004 * s, (g["z_elb"] + g["z_wri"]) * 0.5), (0.085 * s, 0.175 * s, 0.19 * s), c_obs_d, bevel=0.014 * s, weights={fa: 1.0}, chip_color=c_obs_hi)
        for sp_off in (0.04, -0.05):
            mb_obs.add_cone((sx * (g["sw"] + 0.150 * s), hy + 0.02 * s, (g["z_elb"] + g["z_wri"]) * 0.5 + sp_off * s), 0.042 * s, 0.002 * s, 0.16 * s, color=c_obs_hi, n_sides=5, weights={fa: 1.0}, rot_euler=(math.radians(-24), sx * math.radians(66), 0.0), smooth=False)
        mb_mag.add_box((sx * (g["sw"] + 0.138 * s), hy - 0.04 * s, (g["z_elb"] + g["z_wri"]) * 0.48), (0.024 * s, 0.028 * s, 0.15 * s), color=c_hot, weights={fa: 1.0}, smooth=False, ao_strength=0.02)

        # Crushing obsidian gauntlet fist w/ jagged knuckle spikes & thumb claw!
        hx_p = sx * (g["sw"] + 0.038 * s)
        hy_p = hy - 0.032 * s
        hz_p = g["z_hand"] - 0.015 * s
        sculpt_chiseled_block(mb_obs, (hx_p, hy_p, hz_p), (0.20 * s, 0.21 * s, 0.19 * s), c_obs_d, bevel=0.020 * s, weights={ha: 1.0}, chip_color=c_obs_hi)
        mb_obs.add_box((hx_p - sx * 0.098 * s, hy_p - 0.072 * s, hz_p), (0.058 * s, 0.088 * s, 0.068 * s), color=c_obs_hi, bevel=0.010 * s, weights={ha: 1.0}, smooth=False)
        for fk in range(3):
            mb_obs.add_cone((hx_p + sx * 0.095 * s, hy_p - 0.055 * s + fk * 0.055 * s, hz_p - 0.035 * s), 0.028 * s, 0.002 * s, 0.105 * s, color=c_obs_hi, n_sides=4, weights={ha: 1.0}, rot_euler=(math.radians(170), sx * math.radians(24), 0.0), smooth=False)
        mb_mag.add_ring((hx_p, hy_p, hz_p + 0.088 * s), 0.086 * s, 0.016 * s, color=c_chaos, major_seg=8, minor_seg=4, weights={fa: 0.5, ha: 0.5}, smooth=False, ao_strength=0.02)

        # Heavy Fractured Basalt & Jagged Obsidian Legs + Grounded Slab Feet (minZ = 0.000!)
        lx = sx * g["hx"]
        sculpt_chiseled_block(mb_bas, (lx, -0.005 * s, (g["z_hip"] + g["z_knee"]) * 0.5), (0.22 * s, 0.23 * s, 0.33 * s), c_bas, bevel=0.022 * s, weights={th: 1.0}, top_scale=1.06)
        sculpt_chiseled_block(mb_obs, (lx + sx * 0.09 * s, -0.005 * s, (g["z_hip"] + g["z_knee"]) * 0.5), (0.095 * s, 0.18 * s, 0.26 * s), c_obs, bevel=0.016 * s, weights={th: 1.0}, chip_color=c_obs_hi)
        mb_mag.add_lobe((lx, -0.01 * s, g["z_knee"]), (0.085 * s, 0.085 * s, 0.062 * s), c_chaos, {th: 0.5, sh: 0.5}, subdiv=1, smooth=False, ao_strength=0.02)
        mb_obs.add_cone((lx, -0.105 * s, g["z_knee"] + 0.01 * s), 0.072 * s, 0.004 * s, 0.165 * s, color=c_obs_hi, n_sides=5, weights={th: 0.45, sh: 0.55}, rot_euler=(math.radians(-68), 0, 0), smooth=False)
        sculpt_chiseled_block(mb_obs, (lx, 0.005 * s, (g["z_knee"] + g["z_ankle"]) * 0.5 + 0.01 * s), (0.215 * s, 0.225 * s, 0.30 * s), c_obs, bevel=0.024 * s, weights={sh: 1.0}, top_scale=0.90, chip_color=c_obs_hi)
        mb_mag.add_box((lx, -0.118 * s, (g["z_knee"] + g["z_ankle"]) * 0.5), (0.028 * s, 0.022 * s, 0.16 * s), color=c_chaos, weights={sh: 1.0}, smooth=False, ao_strength=0.02)
        foot_h = 0.125 * s
        sculpt_chiseled_block(mb_bas, (lx, -0.048 * s, foot_h * 0.5), (0.235 * s, 0.34 * s, foot_h), c_bas_d, bevel=0.020 * s, weights={ft: 1.0}, top_scale=0.86)
        sculpt_chiseled_block(mb_obs, (lx, -0.155 * s, 0.055 * s), (0.195 * s, 0.095 * s, 0.095 * s), c_obs_hi, bevel=0.012 * s, weights={ft: 1.0})
        mb_mag.add_box((lx, -0.205 * s, 0.052 * s), (0.14 * s, 0.024 * s, 0.024 * s), color=c_hot, weights={ft: 1.0}, smooth=False, ao_strength=0.02)

    # JAGGED CROWNED OBSIDIAN HEAD w/ BLAZING CRIMSON-ORANGE EYES & VOLCANIC CREST HORNS!
    hw = {"Head": 1.0}
    hy_h = g["hy"] * 1.15
    hz = g["z_head0"]
    mb_mag.add_lobe((0.0, hy_h, hz + 0.135 * s), (0.105 * s, 0.115 * s, 0.110 * s), c_chaos, hw, subdiv=1, smooth=False, ao_strength=0.02)
    sculpt_chiseled_block(mb_obs, (0.0, hy_h, hz + 0.145 * s), (0.24 * s, 0.255 * s, 0.245 * s), c_obs, bevel=0.026 * s, weights=hw, top_scale=0.85, chip_color=c_obs_hi)
    # Jagged volcanic crown horns & blazing angular eye slits!
    for sx in (-1.0, 1.0):
        mb_obs.add_horn([
            ((sx * 0.095 * s, hy_h, hz + 0.23 * s), 0.044 * s),
            ((sx * 0.165 * s, hy_h + 0.02 * s, hz + 0.34 * s), 0.026 * s),
            ((sx * 0.190 * s, hy_h + 0.05 * s, hz + 0.45 * s), 0.003 * s),
        ], color=c_obs_hi, tip_color=c_obs_d, n_sides=5, weights=hw, smooth=False)
        mb_mag.add_box((sx * 0.055 * s, hy_h - 0.132 * s, hz + 0.148 * s), (0.068 * s, 0.028 * s, 0.026 * s), color=c_hot, weights=hw, rot_euler=(0.0, sx * math.radians(16), 0.0), smooth=False, ao_strength=0.02)
    # Blazing cracked rune jaw slit
    mb_mag.add_box((0.0, hy_h - 0.132 * s, hz + 0.068 * s), (0.115 * s, 0.024 * s, 0.020 * s), color=c_chaos, weights=hw, smooth=False, ao_strength=0.02)

    mb_bas.finalize(make_hdos_material("HDOS_ChaosGolem_Basalt", pbr="stone"), arm_obj)
    mb_obs.finalize(make_hdos_material("HDOS_ChaosGolem_Obsidian", pbr="chitin"), arm_obj)
    mb_mag.finalize(make_hdos_material("HDOS_ChaosGolem_ChaosRunes", pbr="emissive", emissive_hex=c_chaos, emissive_strength=2.2), arm_obj, ao_vertical_strength=0.0, ao_cavity_strength=0.0)
    author_golem_slam_4_clips(arm_obj, scale=s)
    return _export_and_validate("golem_chaos")


# ==============================================================================
# 11. ANCIENT GUARDIAN (3,200-4,400 tris — Bronze & Marble Temple Colossus!)
# ==============================================================================
def build_ancient_guardian_glb():
    clear_scene()
    s = 1.46  # ~2.70m Below Ice Mountain Ancient Temple Sentinel Colossus!
    arm_obj = create_armature(
        "AncientGuardianRig",
        make_human_bone_defs(scale=s, shoulder_w=0.28, hip_x=0.135, hunch_y=-0.015),
    )
    g = _bone_coords(scale=s, shoulder_w=0.28, hip_x=0.135, hunch_y=-0.015)
    mb_mar = HdosMeshBuilder("AncientGuardian_Marble")
    mb_brz = HdosMeshBuilder("AncientGuardian_Bronze")
    mb_run = HdosMeshBuilder("AncientGuardian_GoldRunes")

    c_mar, c_mar_d, c_mar_hi = "#DCD4C2", "#A89E8A", "#EFE9DC"
    c_brz, c_brz_d, c_brz_hi = "#B88B42", "#765726", "#E0B660"
    c_verdigris = "#62765C"
    c_gold_glow, c_gold_core = "#FFD044", "#FFF09A"

    hy = g["hy"]
    cw, sw_w, pw = {"Chest": 1.0}, {"Spine": 1.0}, {"Pelvis": 1.0}

    # Fluted carved temple marble inner body & muscular bronze-encased classical warrior proportions!
    mb_mar.add_loft([
        {"c": (0.0, 0.0, g["z_hip"] - 0.10 * s),          "rx": 0.195 * s, "ry": 0.140 * s, "n": 14, "w": pw, "flute_amp": 0.035, "flute_freq": 7},
        {"c": (0.0, 0.0, g["z_spine"] + 0.02 * s),        "rx": 0.185 * s, "ry": 0.135 * s, "n": 14, "w": sw_w, "flute_amp": 0.035, "flute_freq": 7},
        {"c": (0.0, hy * 0.6, g["z_chest"] + 0.08 * s),   "rx": 0.255 * s, "ry": 0.165 * s, "n": 14, "w": cw},
        {"c": (0.0, hy, g["z_neck"] + 0.01 * s),          "rx": 0.125 * s, "ry": 0.115 * s, "n": 14, "w": {"Chest": 0.4, "Neck": 0.6}},
        {"c": (0.0, hy, g["z_head0"] + 0.03 * s),         "rx": 0.102 * s, "ry": 0.100 * s, "n": 14, "w": {"Neck": 0.5, "Head": 0.5}},
    ], color=c_mar, ring_colors=[c_mar_d, c_mar, c_mar_hi, c_mar_d], cap_bottom=True, cap_top=True, smooth=True)

    # ORNATE WEATHERED BRONZE CARVED CUIRASS w/ classical pectoral relief, collar gorget & golden rune inscriptions!
    mb_brz.add_loft([
        {"c": (0.0, 0.0, g["z_spine"] - 0.02 * s),       "rx": 0.205 * s, "ry": 0.148 * s, "n": 14, "w": {"Pelvis": 0.4, "Spine": 0.6}, "keel_front": 0.024 * s},
        {"c": (0.0, hy * 0.5, g["z_chest"] - 0.02 * s),  "rx": 0.260 * s, "ry": 0.175 * s, "n": 14, "w": cw, "keel_front": 0.038 * s},
        {"c": (0.0, hy * 0.85, g["z_chest"] + 0.13 * s), "rx": 0.305 * s, "ry": 0.192 * s, "n": 14, "w": cw, "keel_front": 0.044 * s},
        {"c": (0.0, hy * 0.95, g["z_neck"] - 0.02 * s),  "rx": 0.220 * s, "ry": 0.155 * s, "n": 14, "w": cw},
    ], color=c_brz, ring_colors=[c_brz_d, c_brz, c_brz_hi], cap_bottom=True, cap_top=True, smooth=True)
    # Bronze gorget collar & sculpted bronze belt
    mb_brz.add_ring((0.0, hy, g["z_neck"] - 0.01 * s), 0.145 * s, 0.026 * s, color=c_brz_hi, major_seg=14, minor_seg=6, weights={"Chest": 0.7, "Neck": 0.3}, smooth=True)
    mb_brz.add_ring((0.0, 0.0, g["z_hip"] + 0.08 * s), 0.215 * s, 0.028 * s, color=c_brz_hi, major_seg=14, minor_seg=6, weights=pw, smooth=True)

    # Glowing gold rune inscriptions + carved classical bronze pectoral relief across cuirass!
    ry_c = hy * 0.85 - 0.232 * s
    mb_run.add_box((0.0, ry_c, g["z_chest"] + 0.10 * s), (0.026 * s, 0.022 * s, 0.23 * s), color=c_gold_core, weights=cw, smooth=False, ao_strength=0.02)
    mb_run.add_box((0.0, ry_c, g["z_chest"] + 0.15 * s), (0.175 * s, 0.022 * s, 0.024 * s), color=c_gold_glow, weights=cw, smooth=False, ao_strength=0.02)
    mb_run.add_ring((0.0, ry_c - 0.004 * s, g["z_chest"] + 0.10 * s), 0.065 * s, 0.012 * s, color=c_gold_glow, major_seg=10, minor_seg=4, weights=cw, rot_euler=(math.radians(90), 0, 0), smooth=False, ao_strength=0.02)
    for sx in (-1.0, 1.0):
        mb_brz.add_armor_plate(
            (sx * 0.125 * s, hy * 0.85 - 0.180 * s, g["z_chest"] + 0.13 * s),
            width=0.19 * s, height=0.14 * s, depth=0.032 * s,
            color=c_brz_hi, trim_color=c_brz_d, curvature=0.22, weights=cw,
            rot_euler=(math.radians(6), sx * math.radians(-8), sx * math.radians(-14)),
        )
        mb_brz.add_lobe((sx * 0.19 * s, hy * 0.85 - 0.165 * s, g["z_neck"] - 0.025 * s), (0.036 * s, 0.024 * s, 0.036 * s), c_brz_hi, cw, subdiv=1, smooth=True)
    # Regal weathered temple sentinel cape draped behind the colossus on Cape_Back!
    mb_mar.add_cape(
        (0.0, hy + 0.185 * s, g["z_sh"] + 0.04 * s),
        length=1.06 * s, width_top=0.26 * s, width_bot=0.38 * s,
        color=c_mar_d, inner_color=c_verdigris, trim_color=c_brz,
        weights_top={"Cape_Back": 1.0}, weights_mid={"Cape_Back": 1.0}, weights_hem={"Cape_Back": 1.0},
        thickness=0.026 * s, flare_back=0.14 * s,
    )

    # Classical bronze-and-marble pteruges (armored warrior tasset war-skirt strips around waist!)
    for k in range(10):
        ang = 2.0 * math.pi * k / 10.0
        ca, sa = math.cos(ang), math.sin(ang)
        tw = {"Pelvis": 0.65, "Thigh_L" if ca >= 0 else "Thigh_R": 0.35}
        target_m = mb_brz if k % 2 == 0 else mb_mar
        target_m.add_box(
            (ca * 0.215 * s, sa * 0.160 * s, g["z_hip"] - 0.10 * s),
            (0.082 * s, 0.028 * s, 0.28 * s),
            color=c_brz if k % 2 == 0 else c_mar_d, bevel=0.008 * s,
            weights=tw, rot_euler=(sa * math.radians(-10), -ca * math.radians(10), ang + math.pi * 0.5), smooth=False,
        )

    # Layered Bronze Pauldrons, Fluted Marble Arms & Legs, Bronze Greaves & Pillar Sandal-Feet (minZ=0.000!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        th, sh, ft = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        w_sh = {"Chest": 0.42, ua: 0.58}

        # Two-tiered ornate bronze curved pauldrons w/ volute crest & glowing gold rune trim!
        mb_brz.add_armor_plate(
            (sx * 0.295 * s, hy, g["z_sh"] + 0.065 * s),
            width=0.22 * s, height=0.19 * s, depth=0.042 * s,
            color=c_brz_hi, trim_color=c_brz_d, curvature=0.38,
            weights=w_sh, rot_euler=(math.radians(4), sx * math.radians(-42), sx * math.radians(-90)),
        )
        mb_brz.add_armor_plate(
            (sx * 0.330 * s, hy, g["z_sh"] - 0.045 * s),
            width=0.20 * s, height=0.14 * s, depth=0.036 * s,
            color=c_brz, trim_color=c_verdigris, curvature=0.38,
            weights=w_sh, rot_euler=(math.radians(4), sx * math.radians(-64), sx * math.radians(-90)),
        )
        mb_brz.add_lobe((sx * 0.320 * s, hy, g["z_sh"] + 0.115 * s), (0.048 * s, 0.068 * s, 0.044 * s), c_brz_hi, w_sh, subdiv=1, smooth=True)
        mb_run.add_box((sx * 0.325 * s, hy, g["z_sh"] + 0.095 * s), (0.022 * s, 0.15 * s, 0.022 * s), color=c_gold_glow, weights=w_sh, rot_euler=(0, sx * math.radians(-42), 0), smooth=False, ao_strength=0.02)

        # Fluted marble upper arm + ornate bronze vambrace w/ cuff rings + carved stone gauntlet fist
        mb_mar.add_limb([
            ((sx * g["sw"], hy, g["z_sh"]), 0.098 * s, 0.098 * s, {"Chest": 0.3, ua: 0.7}),
            ((sx * (g["sw"] + 0.025 * s), hy + 0.015 * s, g["z_elb"]), 0.082 * s, 0.082 * s, {ua: 0.5, fa: 0.5}),
            ((sx * (g["sw"] + 0.035 * s), hy - 0.020 * s, g["z_wri"]), 0.072 * s, 0.072 * s, {fa: 0.7, ha: 0.3}),
            ((sx * (g["sw"] + 0.035 * s), hy - 0.038 * s, g["z_hand"]), 0.078 * s, 0.084 * s, {ha: 1.0}),
        ], color=c_mar, ring_colors=[c_mar, c_mar_d, c_mar_hi], n_sides=10, smooth=True)
        mb_brz.add_loft([
            {"c": (sx * (g["sw"] + 0.034 * s), hy - 0.018 * s, g["z_wri"] + 0.01 * s), "rx": 0.080 * s, "ry": 0.082 * s, "n": 10, "w": {fa: 0.8, ha: 0.2}},
            {"c": (sx * (g["sw"] + 0.028 * s), hy + 0.008 * s, g["z_elb"] - 0.02 * s), "rx": 0.094 * s, "ry": 0.096 * s, "n": 10, "w": {fa: 1.0}},
        ], color=c_brz, ring_colors=[c_brz_hi], cap_bottom=True, cap_top=True, smooth=True)
        mb_brz.add_ring((sx * (g["sw"] + 0.034 * s), hy - 0.016 * s, g["z_wri"] + 0.02 * s), 0.084 * s, 0.016 * s, color=c_brz_hi, major_seg=10, minor_seg=5, weights={fa: 1.0}, smooth=True)
        mb_brz.add_ring((sx * (g["sw"] + 0.026 * s), hy + 0.012 * s, g["z_elb"]), 0.092 * s, 0.018 * s, color=c_brz_hi, major_seg=10, minor_seg=5, weights={ua: 0.5, fa: 0.5}, smooth=True)

        # Fluted temple-column marble thighs + ornate bronze knee-cops & greaves + carved marble feet (z=0.000!)
        lx = sx * g["hx"]
        mb_mar.add_limb([
            ((lx, 0.0, g["z_hip"] + 0.02 * s), 0.125 * s, 0.128 * s, {"Pelvis": 0.35, th: 0.65}),
            ((lx, -0.01 * s, g["z_knee"]),     0.102 * s, 0.106 * s, {th: 0.50, sh: 0.50}),
            ((lx, 0.01 * s, g["z_ankle"]),     0.086 * s, 0.090 * s, {sh: 1.0}),
        ], color=c_mar, ring_colors=[c_mar, c_mar_d], n_sides=12, smooth=True)
        mb_brz.add_loft([
            {"c": (lx, 0.008 * s, g["z_ankle"] + 0.04 * s), "rx": 0.094 * s, "ry": 0.098 * s, "n": 10, "w": {sh: 1.0}},
            {"c": (lx, -0.008 * s, g["z_knee"] - 0.02 * s), "rx": 0.112 * s, "ry": 0.116 * s, "n": 10, "w": {sh: 0.8, th: 0.2}},
        ], color=c_brz, ring_colors=[c_brz_d], cap_bottom=True, cap_top=True, smooth=True)
        mb_brz.add_ring((lx, 0.008 * s, g["z_ankle"] + 0.05 * s), 0.100 * s, 0.016 * s, color=c_brz_hi, major_seg=10, minor_seg=5, weights={sh: 1.0}, smooth=True)
        mb_brz.add_lobe((lx, -0.112 * s, g["z_knee"] + 0.01 * s), (0.068 * s, 0.044 * s, 0.082 * s), c_brz_hi, {th: 0.5, sh: 0.5}, subdiv=1, smooth=True)
        mb_run.add_box((lx, -0.112 * s, (g["z_knee"] + g["z_ankle"]) * 0.5), (0.020 * s, 0.018 * s, 0.14 * s), color=c_gold_glow, weights={sh: 1.0}, smooth=False, ao_strength=0.02)
        foot_h = 0.105 * s
        sculpt_chiseled_block(mb_mar, (lx, -0.052 * s, foot_h * 0.5), (0.168 * s, 0.285 * s, foot_h), c_mar, bevel=0.018 * s, weights={ft: 1.0}, top_scale=0.86)
        mb_brz.add_box((lx, -0.168 * s, 0.042 * s), (0.145 * s, 0.052 * s, 0.056 * s), color=c_brz_hi, bevel=0.008 * s, weights={ft: 1.0}, smooth=False)

    # CRESTED CORINTHIAN TEMPLE SENTINEL HELM w/ BLAZING GOLDEN EYES & HIGH BRONZE PLUME CREST!
    hw = {"Head": 1.0}
    hy_h = g["hy"] * 1.15
    hz = g["z_head0"]
    mb_mar.add_loft([
        {"c": (0.0, hy_h, hz + 0.01 * s),  "rx": 0.095 * s, "ry": 0.112 * s, "n": 12, "w": hw},
        {"c": (0.0, hy_h, hz + 0.15 * s),  "rx": 0.106 * s, "ry": 0.120 * s, "n": 12, "w": hw},
        {"c": (0.0, hy_h, hz + 0.24 * s),  "rx": 0.085 * s, "ry": 0.098 * s, "n": 12, "w": hw},
    ], color=c_mar_d, cap_bottom=True, cap_top=True, smooth=True)
    mb_brz.add_loft([
        {"c": (0.0, hy_h + 0.008 * s, hz + 0.02 * s),  "rx": 0.112 * s, "ry": 0.125 * s, "n": 12, "w": hw, "front_y": 0.85},
        {"c": (0.0, hy_h + 0.002 * s, hz + 0.165 * s), "rx": 0.124 * s, "ry": 0.136 * s, "n": 12, "w": hw, "keel_front": 0.022 * s},
        {"c": (0.0, hy_h + 0.006 * s, hz + 0.255 * s), "rx": 0.105 * s, "ry": 0.118 * s, "n": 12, "w": hw},
        {"c": (0.0, hy_h + 0.010 * s, hz + 0.295 * s), "rx": 0.048 * s, "ry": 0.068 * s, "n": 12, "w": hw},
    ], color=c_brz, ring_colors=[c_brz_d, c_brz, c_brz_hi], cap_bottom=True, cap_top=True, smooth=True)
    mb_brz.add_box((0.0, hy_h - 0.145 * s, hz + 0.115 * s), (0.024 * s, 0.032 * s, 0.125 * s), color=c_brz_hi, bevel=0.004 * s, weights=hw, smooth=False)
    for sx in (-1.0, 1.0):
        mb_run.add_box((sx * 0.044 * s, hy_h - 0.126 * s, hz + 0.138 * s), (0.040 * s, 0.022 * s, 0.020 * s), color=c_gold_core, weights=hw, smooth=False, ao_strength=0.02)
    mb_run.add_box((0.0, hy_h - 0.155 * s, hz + 0.205 * s), (0.020 * s, 0.018 * s, 0.055 * s), color=c_gold_glow, weights=hw, smooth=False, ao_strength=0.02)
    # Towering Corinthian bronze-and-marble fluted warrior helm crest!
    crest_pts = [
        ((0.0, hy_h - 0.08 * s, hz + 0.28 * s), 0.026 * s, 0.052 * s, hw),
        ((0.0, hy_h + 0.02 * s, hz + 0.39 * s), 0.030 * s, 0.072 * s, hw),
        ((0.0, hy_h + 0.15 * s, hz + 0.36 * s), 0.030 * s, 0.066 * s, hw),
        ((0.0, hy_h + 0.23 * s, hz + 0.23 * s), 0.024 * s, 0.048 * s, hw),
        ((0.0, hy_h + 0.22 * s, hz + 0.08 * s), 0.014 * s, 0.026 * s, hw),
    ]
    mb_brz.add_limb(crest_pts, color=c_brz_hi, ring_colors=[c_brz_hi, c_verdigris, c_brz, c_brz_d], n_sides=10, smooth=False)

    # TOWERING ORNATE MARBLE & BRONZE TOWER-SHIELD angled 22 deg forward-inward on Shield_L!
    def build_tower_shield_marble(m):
        outline = [
            (-0.26 * s,  0.54 * s), ( 0.00 * s,  0.60 * s), ( 0.26 * s,  0.54 * s),
            ( 0.26 * s, -0.46 * s), ( 0.00 * s, -0.54 * s), (-0.26 * s, -0.46 * s),
        ]
        r0 = [(-0.020 * s, py, pz) for py, pz in outline]
        r1 = [( 0.036 * s, py, pz) for py, pz in outline]
        r2 = [( 0.072 * s, py * 0.72, pz * 0.82) for py, pz in outline]
        m.add_loft([(r0, None), (r1, None), (r2, None)], color=c_mar, ring_colors=[c_mar_d, c_mar_hi], top_color=c_mar_hi, bottom_color=c_mar_d, cap_bottom=True, cap_top=True, smooth=False)

    def build_tower_shield_bronze(m):
        for sy in (-0.255 * s, 0.255 * s):
            m.add_box((0.032 * s, sy, 0.03 * s), (0.068 * s, 0.048 * s, 1.02 * s), color=c_brz, bevel=0.008 * s, smooth=False)
        for sz in (-0.47 * s, 0.54 * s):
            m.add_box((0.032 * s, 0.0, sz), (0.068 * s, 0.56 * s, 0.052 * s), color=c_brz_hi, bevel=0.008 * s, smooth=False)
        # 4 ornate bronze corner medallions + central sunburst temple boss & laurel ring!
        for sy in (-0.21 * s, 0.21 * s):
            for sz in (-0.39 * s, 0.45 * s):
                m.add_lobe((0.072 * s, sy, sz), (0.022 * s, 0.042 * s, 0.042 * s), c_brz_hi, subdiv=1, smooth=True)
        m.add_lobe((0.090 * s, 0.0, 0.04 * s), (0.038 * s, 0.118 * s, 0.138 * s), c_brz_hi, subdiv=2, smooth=True)
        m.add_ring((0.078 * s, 0.0, 0.04 * s), 0.165 * s, 0.016 * s, color=c_brz, major_seg=12, minor_seg=5, rot_euler=(0, math.radians(90), 0), smooth=True)

    def build_tower_shield_runes(m):
        m.add_box((0.080 * s, 0.0,  0.04 * s), (0.018 * s, 0.030 * s, 0.80 * s), color=c_gold_glow, smooth=False, ao_strength=0.02)
        m.add_box((0.080 * s, 0.0,  0.04 * s), (0.018 * s, 0.36 * s,  0.030 * s), color=c_gold_glow, smooth=False, ao_strength=0.02)
        m.add_ring((0.082 * s, 0.0, 0.04 * s), 0.135 * s, 0.012 * s, color=c_gold_core, major_seg=8, minor_seg=4, rot_euler=(0, math.radians(90), 0), smooth=False, ao_strength=0.02)

    add_tilted_weapon_to_mb(mb_mar, arm_obj, "Shield_L", build_tower_shield_marble, pitch_up_deg=0.0, yaw_out_deg=0.0, roll_deg=-24.0)
    add_tilted_weapon_to_mb(mb_brz, arm_obj, "Shield_L", build_tower_shield_bronze, pitch_up_deg=0.0, yaw_out_deg=0.0, roll_deg=-24.0)
    add_tilted_weapon_to_mb(mb_run, arm_obj, "Shield_L", build_tower_shield_runes,  pitch_up_deg=0.0, yaw_out_deg=0.0, roll_deg=-24.0)

    # TOWERING STONE & BRONZE HALBERD in Weapon_R (angled ~58 deg upright via verified +sin(ang) in local Y!)
    def _halb_pt(t_len):
        ang = math.radians(38)
        return Vector((0.0, math.sin(ang) * t_len, math.cos(ang) * t_len))

    def _halb_basis():
        up_v = (_halb_pt(1.0) - _halb_pt(0.0)).normalized()
        side_x = Vector((1.0, 0.0, 0.0))
        fwd_y = side_x.cross(up_v).normalized()  # forward (-Y world) so marble axe-blade faces the enemy!
        return up_v, side_x, fwd_y

    def build_halberd_bronze(m):
        up_v, sx_v, fy_v = _halb_basis()
        # Tall bronze-ferruled polearm haft (butt cleanly above ground!)
        m.add_limb([
            (_halb_pt(-0.46 * s), 0.026 * s, 0.026 * s, None),
            (_halb_pt( 0.00 * s), 0.028 * s, 0.028 * s, None),
            (_halb_pt( 0.85 * s), 0.032 * s, 0.032 * s, None),
            (_halb_pt( 1.24 * s), 0.036 * s, 0.036 * s, None),
        ], color=c_brz_d, ring_colors=[c_brz, c_brz_d, c_brz_hi], n_sides=10, smooth=True)
        # Butt finial & heavy halberd head socket + rear armor-piercing bronze hook!
        m.add_lobe(_halb_pt(-0.48 * s), (0.040 * s, 0.040 * s, 0.040 * s), c_brz_hi, subdiv=1, smooth=True)
        base_h = _halb_pt(1.08 * s)
        m.add_horn([
            (base_h - fy_v * (0.03 * s), 0.028 * s),
            (base_h - fy_v * (0.16 * s) + up_v * (0.04 * s), 0.020 * s),
            (base_h - fy_v * (0.24 * s) - up_v * (0.04 * s), 0.003 * s),
        ], color=c_brz_hi, tip_color=c_brz_d, n_sides=6, smooth=False)

    def build_halberd_stone(m):
        up_v, sx_v, fy_v = _halb_basis()
        base_h = _halb_pt(1.06 * s)
        # Massive carved chiseled marble halberd axe blade projecting forward along +fy_v!
        def _b_ring(dist_f, h_lo, h_hi, half_t):
            p_lo = base_h + fy_v * (dist_f * s) + up_v * (h_lo * s)
            p_hi = base_h + fy_v * (dist_f * s) + up_v * (h_hi * s)
            return ([p_lo - sx_v * (half_t * s), p_lo + sx_v * (half_t * s), p_hi + sx_v * (half_t * s), p_hi - sx_v * (half_t * s)], None)
        m.add_loft([
            _b_ring(0.03, -0.10, 0.14, 0.030),
            _b_ring(0.18, -0.18, 0.22, 0.024),
            _b_ring(0.32, -0.25, 0.28, 0.006),
        ], color=c_mar, ring_colors=[c_mar_d, c_mar_hi], cap_bottom=True, cap_top=True, smooth=False)
        # Elongated carved marble spear point crowning the halberd!
        tip_base = _halb_pt(1.22 * s)
        def _s_ring(h_off, wx, wy):
            c = tip_base + up_v * (h_off * s)
            return ([c - sx_v * (wx * s), c + fy_v * (wy * s), c + sx_v * (wx * s), c - fy_v * (wy * s)], None)
        m.add_loft([
            _s_ring(0.00, 0.032, 0.055),
            _s_ring(0.16, 0.026, 0.048),
            _s_ring(0.40, 0.003, 0.004),
        ], color=c_mar_hi, ring_colors=[c_mar, c_mar_hi], cap_bottom=True, cap_top=True, smooth=False)

    def build_halberd_runes(m):
        up_v, sx_v, fy_v = _halb_basis()
        base_h = _halb_pt(1.08 * s) + fy_v * (0.14 * s)
        for side_s in (-1.0, 1.0):
            m.add_lobe(base_h + sx_v * (side_s * 0.026 * s), (0.012 * s, 0.055 * s, 0.055 * s), c_gold_glow, subdiv=1, smooth=False, ao_strength=0.02)

    add_socket_attachment_to_mb(mb_brz, arm_obj, "Weapon_R", build_halberd_bronze)
    add_socket_attachment_to_mb(mb_mar, arm_obj, "Weapon_R", build_halberd_stone)
    add_socket_attachment_to_mb(mb_run, arm_obj, "Weapon_R", build_halberd_runes)

    mb_mar.finalize(make_hdos_material("HDOS_AncientGuardian_Marble", pbr="stone"), arm_obj)
    mb_brz.finalize(make_hdos_material("HDOS_AncientGuardian_Bronze", pbr="gold"), arm_obj)
    mb_run.finalize(make_hdos_material("HDOS_AncientGuardian_GoldRunes", pbr="emissive", emissive_hex=c_gold_glow, emissive_strength=2.0), arm_obj, ao_vertical_strength=0.0, ao_cavity_strength=0.0)
    author_guardian_halberd_4_clips(arm_obj, scale=s)
    return _export_and_validate("ancient_guardian")


# ==============================================================================
# 12. EARTH WARRIOR (2,800-4,000 tris — Edgeville Subterranean Bronze-Stone Brawler!)
# ==============================================================================
def build_earth_warrior_glb():
    clear_scene()
    s = 1.12  # ~1.98m heroic muscular subterranean Earth Warrior
    arm_obj = create_armature(
        "EarthWarriorRig",
        make_human_bone_defs(scale=s, shoulder_w=0.25, hip_x=0.115, hunch_y=-0.02),
    )
    g = _bone_coords(scale=s, shoulder_w=0.25, hip_x=0.115, hunch_y=-0.02)
    mb = HdosMeshBuilder("EarthWarrior_Body")
    mb_st = HdosMeshBuilder("EarthWarrior_RockMossBracers")
    mb_eye = HdosMeshBuilder("EarthWarrior_AmberEyes")

    c_skin, c_skin_d, c_skin_hi = "#9C6E46", "#6D4A2C", "#B8885C"
    c_hair, c_hair_d = "#2E2016", "#1C130C"
    c_cloth, c_cloth_d, c_belt = "#58422B", "#3B2B1B", "#46321E"
    c_rock, c_rock_d, c_rock_hi = "#7A6B58", "#54483A", "#988872"
    c_moss, c_moss_hi = "#4A802E", "#6CA842"
    c_amber = "#FFA61E"

    # Heroic muscular bronze-stone subterranean warrior physique (defined pecs, chiseled 6-pack abs, stone-hard fists, barefoot!)
    sculpt_muscular_torso(
        mb, g, c_skin, c_skin_d, c_skin_hi, c_pelvis=c_cloth_d,
        hip_w=0.192, waist_w=0.172, chest_w=0.278, chest_d=0.174,
        pot_belly=0.0, abs_relief=True, n_sides=14,
    )
    sculpt_muscular_arms(mb, g, c_skin, c_skin_d, c_skin_hi, arm_scale=1.12, n_sides=10, clenched_fists=True)
    sculpt_muscular_legs(mb, g, c_skin, c_skin_d, c_foot=c_skin_d, leg_scale=1.08, foot_style="barefoot", n_sides=10)

    # Rugged earthen loincloth w/ woven earth belt, straps & heavy chiseled stone clasp!
    sculpt_loincloth(
        mb, g, c_cloth, c_cloth_d, c_belt, c_stitch="#8C7454",
        waist_rx=0.212, waist_ry=0.158, apron_len=0.40, stitches=True, bone_clasp=False,
    )
    sculpt_chiseled_block(mb_st, (0.0, -0.180 * s, g["z_hip"] + 0.08 * s), (0.125 * s, 0.048 * s, 0.095 * s), c_rock, bevel=0.012 * s, weights={"Pelvis": 1.0})
    mb_st.add_lobe((0.035 * s, -0.205 * s, g["z_hip"] + 0.095 * s), (0.026 * s, 0.016 * s, 0.022 * s), c_moss_hi, {"Pelvis": 1.0}, subdiv=1, jitter=0.14, seed=210, smooth=True)

    # MOSS-FLECKED ROCKY BRACERS, CRAGGY EARTHEN SHOULDER RIDGES & SHIN GREAVES!
    hy = g["hy"]
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        th, sh = f"Thigh_{side}", f"Shin_{side}"
        w_sh = {"Chest": 0.45, ua: 0.55}

        # Craggy earthen shoulder stone plates flecked w/ damp dungeon moss!
        sculpt_chiseled_block(mb_st, (sx * (g["sw"] + 0.02 * s), hy, g["z_sh"] + 0.055 * s), (0.145 * s, 0.165 * s, 0.095 * s), c_rock, bevel=0.016 * s, weights=w_sh, rot_euler=(0, sx * math.radians(-28), 0), top_scale=0.80)
        mb_st.add_lobe((sx * (g["sw"] + 0.03 * s), hy + 0.03 * s, g["z_sh"] + 0.095 * s), (0.055 * s, 0.052 * s, 0.036 * s), c_moss, w_sh, subdiv=1, jitter=0.16, seed=215 + int(sx * 3), smooth=True)

        # Heavy sculpted rocky MOSS-FLECKED FOREARM BRACERS!
        bx = sx * (g["sw"] + 0.033 * s)
        mb_st.add_loft([
            {"c": (bx, hy - 0.018 * s, g["z_wri"] + 0.01 * s), "rx": 0.076 * s, "ry": 0.078 * s, "n": 8, "w": {fa: 0.85, ha: 0.15}},
            {"c": (bx, hy - 0.008 * s, g["z_wri"] + 0.09 * s), "rx": 0.092 * s, "ry": 0.094 * s, "n": 8, "w": {fa: 1.0}},
            {"c": (bx, hy + 0.004 * s, g["z_wri"] + 0.165 * s), "rx": 0.088 * s, "ry": 0.090 * s, "n": 8, "w": {fa: 1.0}},
        ], color=c_rock, ring_colors=[c_rock_d, c_rock_hi], cap_bottom=True, cap_top=True, smooth=False)
        # Moss flecks & leather tie straps on bracers!
        for mz, mang in ((0.055, 0.3), (0.125, 2.2), (0.095, 4.1)):
            mb_st.add_lobe(
                (bx + math.cos(mang) * 0.088 * s, hy - 0.008 * s + math.sin(mang) * 0.088 * s, g["z_wri"] + mz * s),
                (0.030 * s, 0.028 * s, 0.036 * s), c_moss_hi if mz > 0.10 else c_moss, {fa: 1.0},
                subdiv=1, jitter=0.18, seed=220 + int(mz * 100), smooth=True,
            )

        # Rocky moss-flecked shin guards!
        lx = sx * g["hx"]
        mb_st.add_loft([
            {"c": (lx, 0.006 * s, g["z_ankle"] + 0.04 * s), "rx": 0.082 * s, "ry": 0.086 * s, "n": 8, "w": {sh: 1.0}},
            {"c": (lx, -0.002 * s, g["z_knee"] - 0.06 * s), "rx": 0.102 * s, "ry": 0.106 * s, "n": 8, "w": {sh: 0.85, th: 0.15}},
        ], color=c_rock_d, ring_colors=[c_rock], cap_bottom=True, cap_top=True, smooth=False)
        mb_st.add_lobe((lx + sx * 0.06 * s, -0.06 * s, g["z_ankle"] + 0.18 * s), (0.036 * s, 0.032 * s, 0.048 * s), c_moss, {sh: 1.0}, subdiv=1, jitter=0.16, seed=230 + int(sx * 4), smooth=True)

    # FIERCE SCULPTED EARTH WARRIOR HEAD w/ WILD SPIKY MANE HAIR & GLOWING AMBER EYES!
    sculpt_giant_head(mb, g, c_skin, c_skin_d, head_scale=1.02, brow_heavy=1.18, add_eyes=False, add_ears=True)
    hw = {"Head": 1.0}
    hy_h = g["hy"] * 1.15
    hz = g["z_head0"]
    # Blazing glowing amber eyes!
    for sx in (-1.0, 1.0):
        mb_eye.add_lobe((sx * 0.044 * s, hy_h - 0.118 * s, hz + 0.134 * s), (0.022 * s, 0.015 * s, 0.015 * s), c_amber, hw, subdiv=1, smooth=True, ao_strength=0.02)
    # Fierce wild swept-back spiky hair mane & rugged warrior chin beard!
    mb.add_lobe((0.0, hy_h + 0.014 * s, hz + 0.210 * s), (0.122 * s, 0.130 * s, 0.085 * s), c_hair, hw, subdiv=2, jitter=0.10, seed=240, smooth=True)
    # Swept spiky wild locks fanning back and outward!
    for i in range(15):
        row = i // 5  # 0=crown, 1=mid-back, 2=nape/sides
        col = i % 5
        ang = -1.25 + (2.50 * col / 4.0)
        ca, sa = math.sin(ang), math.cos(ang)
        oz = hz + (0.245 - row * 0.055) * s
        mb.add_fur_tuft(
            (ca * 0.105 * s, hy_h + sa * 0.108 * s, oz),
            direction=(ca * 0.65, sa * 0.72, 0.42 - row * 0.55),
            length=(0.20 + (i % 2) * 0.045) * s, width=0.048 * s,
            color=c_hair, tip_color=c_hair_d,
            weights=hw if row < 2 else {"Head": 0.75, "Chest": 0.25},
        )
    # Wild forehead hair spikes & fierce short goatee/beard
    for fx in (-0.06, 0.0, 0.06):
        mb.add_fur_tuft((fx * s, hy_h - 0.095 * s, hz + 0.215 * s), direction=(fx * 1.4, -0.35, 0.75), length=0.095 * s, width=0.036 * s, color=c_hair, tip_color=c_hair_d, weights=hw)
    for k in range(5):
        u = (k - 2) / 2.0
        mb.add_fur_tuft((u * 0.058 * s, hy_h - (0.112 - abs(u) * 0.025) * s, hz + 0.020 * s), direction=(u * 0.18, -0.25, -1.0), length=(0.11 - abs(u) * 0.03) * s, width=0.034 * s, color=c_hair, tip_color=c_hair_d, weights=hw)

    mb.finalize(make_hdos_material("HDOS_EarthWarrior_Body", pbr="matte"), arm_obj)
    mb_st.finalize(make_hdos_material("HDOS_EarthWarrior_StoneMoss", pbr="stone"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_EarthWarrior_AmberEyes", pbr="emissive", emissive_hex=c_amber, emissive_strength=2.1), arm_obj, ao_vertical_strength=0.0, ao_cavity_strength=0.0)
    author_brawler_4_clips(arm_obj, scale=s)
    return _export_and_validate("earth_warrior")


# ==============================================================================
# REGISTRY, CONTACT SHEET QA RENDERER & CLI
# ==============================================================================
BUILDERS = [
    ("hill_giant",       build_hill_giant_glb),
    ("moss_giant",       build_moss_giant_glb),
    ("ice_giant",        build_ice_giant_glb),
    ("cyclops",          build_cyclops_glb),
    ("ogress",           build_ogress_glb),
    ("ogress_shaman",    build_ogress_shaman_glb),
    ("minotaur",         build_minotaur_glb),
    ("hellhound",        build_hellhound_glb),
    ("golem_stone",      build_golem_stone_glb),
    ("golem_chaos",      build_golem_chaos_glb),
    ("ancient_guardian", build_ancient_guardian_glb),
    ("earth_warrior",    build_earth_warrior_glb),
]


def render_qa_previews(names, qa_dir: Path, res=(480, 480), samples=14):
    """Render front 3/4 idle + action attack pose PNGs for every requested model."""
    qa_dir.mkdir(parents=True, exist_ok=True)
    for name in names:
        glb = NPC_OUT_DIR / f"{name}.glb"
        yaw_f = 56.0 if name == "hellhound" else 26.0
        yaw_a = -64.0 if name == "hellhound" else -36.0
        frame_a = 15 if name == "hellhound" else 16
        render_quick_preview(glb, qa_dir / f"{name}_front.png", yaw_deg=yaw_f, clip="idle", frame=0, res=res, samples=samples)
        render_quick_preview(glb, qa_dir / f"{name}_attack.png", yaw_deg=yaw_a, clip="attack", frame=frame_a, res=res, samples=samples)
        print(f"[QA] Rendered {name}_front.png & {name}_attack.png")


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Open OldRune Wave 21 — Giants & Golems HDOS Sculptor Pack")
    parser.add_argument("--only", nargs="*", default=None, help="Build only specific model names")
    parser.add_argument("--qa-dir", type=str, default=None, help="Optional directory to render Cycles QA previews")
    parser.add_argument("--qa-only", action="store_true", help="Skip building GLBs and only render QA previews")
    parser.add_argument("--soft-budget", action="store_true", help="Log tri budgets without aborting on first mismatch")
    args = parser.parse_args(argv)
    global SOFT_BUDGET
    SOFT_BUDGET = args.soft_budget

    selected = BUILDERS
    if args.only:
        wanted = set(args.only)
        selected = [(n, fn) for n, fn in BUILDERS if n in wanted]
        missing = wanted - {n for n, _ in selected}
        if missing:
            raise SystemExit(f"Unknown model(s): {sorted(missing)}")

    if not args.qa_only:
        print(f"=== Open OldRune Wave 21: Building {len(selected)} Giants & Golems GLBs ===")
        for name, fn in selected:
            fn()
        print(f"=== ALL {len(selected)} GLBs BUILT & STRICTLY VALIDATED! ===")

    if args.qa_dir:
        render_qa_previews([n for n, _ in selected], Path(args.qa_dir))


if __name__ == "__main__":
    main()
