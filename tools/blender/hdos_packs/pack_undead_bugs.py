#!/usr/bin/env python3
"""
Open OldRune (HDOS Studio Edition — Wave 21)
Principal 3D Undead & Arachnid Sculptor Pack (`pack_undead_bugs.py`)

Builds 13 studio-grade, smoothly weighted, BEZIER-animated HDOS NPC GLBs
under `public/assets/models/npcs/`:
  1.  skeleton.glb          (2,800-4,000 tris)
  2.  zombie.glb            (2,800-4,000 tris)
  3.  ghost.glb             (2,000-3,000 tris, allow_float=True)
  4.  restless_ghost.glb    (2,200-3,200 tris, allow_float=True)
  5.  shade.glb             (2,200-3,200 tris, allow_float=True)
  6.  ankou.glb             (2,800-4,000 tris)
  7.  giant_spider.glb      (2,600-3,800 tris)
  8.  deadly_red_spider.glb (2,800-4,000 tris)
  9.  scorpion.glb          (2,400-3,400 tris)
  10. king_scorpion.glb     (2,800-4,000 tris)
  11. flesh_crawler.glb     (2,400-3,400 tris)
  12. catablepon.glb        (2,800-4,000 tris)
  13. giant_rat.glb         (2,200-3,200 tris)

Run via Blender 4.5.9 LTS:
  blender -b --python tools/blender/hdos_packs/pack_undead_bugs.py
  blender -b --python tools/blender/hdos_packs/pack_undead_bugs.py -- --only skeleton ankou
  blender -b --python tools/blender/hdos_packs/pack_undead_bugs.py -- --qa-dir /tmp/w21_undead_bugs_qa
"""

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector

THIS_DIR = Path(__file__).resolve().parent
if str(THIS_DIR) not in sys.path:
    sys.path.insert(0, str(THIS_DIR))

from hdos_sculpt import (
    NPC_OUT_DIR,
    HdosMeshBuilder,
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
# SHARED GEOMETRY & RIGGING HELPERS
# ==============================================================================
def make_undead_human_bones(
    scale: float = 1.0,
    shoulder_w: float = 0.21,
    hip_x: float = 0.10,
    hunch_y: float = 0.0,
    has_jaw: bool = True,
    cape_chain: bool = False,
):
    defs = make_human_bone_defs(
        scale=scale,
        shoulder_w=shoulder_w,
        hip_x=hip_x,
        hunch_y=hunch_y,
        cape_chain=cape_chain,
    )
    if has_jaw:
        s = scale
        hy = hunch_y * s
        # Jaw pivot sits just below ear level inside cranium, pointing forward-down
        z_head0 = (0.86 + 0.16 + 0.20 + 0.22 + 0.07) * s
        defs.append((
            "Jaw",
            (0.0, hy * 1.15 - 0.012 * s, z_head0 + 0.052 * s),
            (0.0, hy * 1.15 - 0.095 * s, z_head0 + 0.005 * s),
            "Head",
            None,
        ))
    return defs


def add_sculpted_skull(
    mb: HdosMeshBuilder,
    mb_accent: HdosMeshBuilder,
    s: float,
    hy_h: float,
    z_head0: float,
    c_bone: str,
    c_bone_d: str,
    c_cavity: str,
    eye_glow_col: str = None,
    flaming_eyes: bool = False,
    jaw_open_dz: float = 0.0,
):
    """
    Studio-grade anatomical skull:
      - Sculpted cranium with temporal taper, brow ridge & occipital bulge
      - Zygomatic cheekbones, recessed dark hollow eye sockets & nasal piriform cavity
      - Maxilla dental arch with individual sculpted upper teeth
      - Articulated lower mandible weighted to 'Jaw' with chin & lower teeth
    """
    hw = {"Head": 1.0}
    jw = {"Jaw": 1.0}
    jh_mix = {"Head": 0.25, "Jaw": 0.75}
    hz = z_head0

    # Cranium vault (7 smooth organic rings)
    mb.add_loft(
        [
            {"c": (0.0, hy_h + 0.010 * s, hz + 0.048 * s), "rx": 0.060 * s, "ry": 0.068 * s, "n": 12, "w": hw},
            {"c": (0.0, hy_h - 0.005 * s, hz + 0.090 * s), "rx": 0.078 * s, "ry": 0.092 * s, "n": 12, "w": hw, "front_y": 1.08},
            {"c": (0.0, hy_h - 0.004 * s, hz + 0.132 * s), "rx": 0.088 * s, "ry": 0.102 * s, "n": 12, "w": hw, "front_y": 1.05},
            {"c": (0.0, hy_h + 0.004 * s, hz + 0.175 * s), "rx": 0.092 * s, "ry": 0.109 * s, "n": 12, "w": hw, "back_y": 1.08},
            {"c": (0.0, hy_h + 0.010 * s, hz + 0.215 * s), "rx": 0.084 * s, "ry": 0.100 * s, "n": 12, "w": hw, "back_y": 1.06},
            {"c": (0.0, hy_h + 0.012 * s, hz + 0.244 * s), "rx": 0.056 * s, "ry": 0.068 * s, "n": 12, "w": hw},
            {"c": (0.0, hy_h + 0.010 * s, hz + 0.258 * s), "rx": 0.024 * s, "ry": 0.030 * s, "n": 12, "w": hw},
        ],
        color=c_bone,
        ring_colors=[c_bone_d, c_bone_d, c_bone, c_bone, c_bone, c_bone],
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )

    # Heavy overhanging supraorbital brow ridge & glabella
    mb.add_limb(
        [
            ((-0.074 * s, hy_h - 0.068 * s, hz + 0.150 * s), 0.014 * s, 0.016 * s, hw),
            ((-0.038 * s, hy_h - 0.104 * s, hz + 0.160 * s), 0.017 * s, 0.018 * s, hw),
            (( 0.000,     hy_h - 0.102 * s, hz + 0.156 * s), 0.015 * s, 0.015 * s, hw),
            (( 0.038 * s, hy_h - 0.104 * s, hz + 0.160 * s), 0.017 * s, 0.018 * s, hw),
            (( 0.074 * s, hy_h - 0.068 * s, hz + 0.150 * s), 0.014 * s, 0.016 * s, hw),
        ],
        color=c_bone,
        n_sides=8,
        smooth=True,
    )

    # Prominent zygomatic arches (cheekbones) & orbital outer rims
    for sx in (-1.0, 1.0):
        mb.add_limb(
            [
                ((sx * 0.022 * s, hy_h - 0.100 * s, hz + 0.098 * s), 0.015 * s, 0.014 * s, hw),
                ((sx * 0.066 * s, hy_h - 0.088 * s, hz + 0.102 * s), 0.020 * s, 0.018 * s, hw),
                ((sx * 0.082 * s, hy_h - 0.048 * s, hz + 0.108 * s), 0.015 * s, 0.016 * s, hw),
                ((sx * 0.074 * s, hy_h - 0.008 * s, hz + 0.112 * s), 0.012 * s, 0.013 * s, hw),
            ],
            color=c_bone,
            n_sides=7,
            smooth=True,
        )
        # Deep dark hollow eye socket inset
        mb.add_lobe(
            (sx * 0.037 * s, hy_h - 0.094 * s, hz + 0.130 * s),
            (0.025 * s, 0.020 * s, 0.024 * s),
            c_cavity,
            hw,
            subdiv=2,
            smooth=True,
            ao_strength=0.05,
        )
        # Optional glowing eye flame inside the hollow socket
        if eye_glow_col is not None and mb_accent is not None:
            mb_accent.add_lobe(
                (sx * 0.037 * s, hy_h - 0.108 * s, hz + 0.130 * s),
                (0.014 * s, 0.012 * s, 0.014 * s),
                eye_glow_col,
                hw,
                subdiv=1,
                smooth=True,
                ao_strength=0.02,
            )
            if flaming_eyes:
                # Swept spectral flame wisps flaring up-and-out from eye sockets
                mb_accent.add_horn(
                    [
                        ((sx * 0.038 * s, hy_h - 0.108 * s, hz + 0.134 * s), 0.012 * s, 0.010 * s, hw),
                        ((sx * 0.056 * s, hy_h - 0.092 * s, hz + 0.168 * s), 0.010 * s, 0.008 * s, hw),
                        ((sx * 0.078 * s, hy_h - 0.055 * s, hz + 0.212 * s), 0.003 * s, 0.003 * s, hw),
                    ],
                    color=eye_glow_col,
                    tip_color="#FFD452",
                    n_sides=6,
                    smooth=True,
                    ao_strength=0.02,
                )

    # Sculpted nasal bridge + triangular dark piriform nasal cavity
    mb.add_wedge(
        (0.0, hy_h - 0.106 * s, hz + 0.128 * s),
        (0.022 * s, 0.022 * s, 0.034 * s),
        taper_top=(0.65, 0.75),
        color=c_bone,
        weights=hw,
        smooth=True,
    )
    mb.add_wedge(
        (0.0, hy_h - 0.104 * s, hz + 0.100 * s),
        (0.024 * s, 0.018 * s, 0.032 * s),
        taper_top=(0.18, 0.55),
        color=c_cavity,
        weights=hw,
        smooth=False,
        ao_strength=0.05,
    )

    # Upper maxilla arch & dark oral palate cavity
    mb.add_loft(
        [
            {"c": (0.0, hy_h - 0.048 * s, hz + 0.064 * s), "rx": 0.046 * s, "ry": 0.056 * s, "n": 10, "w": hw, "front_y": 1.15},
            {"c": (0.0, hy_h - 0.040 * s, hz + 0.092 * s), "rx": 0.054 * s, "ry": 0.062 * s, "n": 10, "w": hw, "front_y": 1.12},
        ],
        color=c_bone_d,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )
    mb.add_lobe(
        (0.0, hy_h - 0.064 * s, hz + 0.050 * s - jaw_open_dz * 0.4),
        (0.036 * s, 0.038 * s, 0.024 * s),
        c_cavity,
        hw,
        subdiv=1,
        smooth=True,
        ao_strength=0.05,
    )

    # Upper row of sculpted teeth (6 crisp bony teeth around dental arch)
    for tx, ty, tw in (
        (-0.034, -0.096, 0.011),
        (-0.021, -0.105, 0.011),
        (-0.007, -0.110, 0.012),
        ( 0.007, -0.110, 0.012),
        ( 0.021, -0.105, 0.011),
        ( 0.034, -0.096, 0.011),
    ):
        mb.add_box(
            (tx * s, hy_h + ty * s, hz + 0.057 * s),
            (tw * s, 0.012 * s, 0.018 * s),
            color=c_bone,
            weights=hw,
            smooth=False,
        )

    # Articulated Lower Mandible (U-shaped jawbone + ascending rami + chin + lower teeth)
    jz = hz + 0.022 * s - jaw_open_dz
    mb.add_limb(
        [
            ((-0.056 * s, hy_h - 0.014 * s, hz + 0.072 * s), 0.013 * s, 0.016 * s, jh_mix),
            ((-0.052 * s, hy_h - 0.032 * s, jz + 0.010 * s), 0.015 * s, 0.018 * s, jw),
            ((-0.032 * s, hy_h - 0.088 * s, jz),             0.016 * s, 0.017 * s, jw),
            (( 0.000,     hy_h - 0.102 * s, jz - 0.004 * s), 0.017 * s, 0.019 * s, jw),
            (( 0.032 * s, hy_h - 0.088 * s, jz),             0.016 * s, 0.017 * s, jw),
            (( 0.052 * s, hy_h - 0.032 * s, jz + 0.010 * s), 0.015 * s, 0.018 * s, jw),
            (( 0.056 * s, hy_h - 0.014 * s, hz + 0.072 * s), 0.013 * s, 0.016 * s, jh_mix),
        ],
        color=c_bone_d,
        n_sides=7,
        smooth=True,
    )
    # Lower teeth
    for tx, ty in ((-0.024, -0.094), (-0.008, -0.101), (0.008, -0.101), (0.024, -0.094)):
        mb.add_box(
            (tx * s, hy_h + ty * s, jz + 0.018 * s),
            (0.011 * s, 0.011 * s, 0.015 * s),
            color=c_bone,
            weights=jw,
            smooth=False,
        )


def add_sculpted_ribcage_spine_pelvis(
    mb: HdosMeshBuilder,
    s: float,
    hy: float,
    sw: float,
    c_bone: str,
    c_bone_d: str,
    n_true_ribs: int = 6,
):
    """
    Authentic articulated medieval skeleton torso:
      - Individual sculpted spinal vertebrae with dorsal spinous processes
      - Broad sculpted sternum (manubrium + gladiolus)
      - 6 pairs of curved true ribs + 2 floating rib pairs (hollow open ribcage!)
      - S-curved clavicles + triangular shoulder blades (scapulae)
      - Flared anatomical pelvis (iliac crests, sacrum, pubic ring)
    """
    pw = {"Pelvis": 1.0}
    spw = {"Spine": 1.0}
    cw = {"Chest": 1.0}
    nw = {"Neck": 1.0}

    # Spinal column (11 sculpted vertebral discs + dorsal spinous bumps!)
    vert_specs = [
        (0.89, 0.042, 0.034, pw),
        (0.95, 0.044, 0.032, {"Pelvis": 0.5, "Spine": 0.5}),
        (1.01, 0.046, 0.031, spw),
        (1.07, 0.046, 0.030, spw),
        (1.13, 0.044, 0.030, {"Spine": 0.5, "Chest": 0.5}),
        (1.19, 0.042, 0.030, cw),
        (1.25, 0.040, 0.029, cw),
        (1.31, 0.038, 0.029, cw),
        (1.37, 0.035, 0.028, cw),
        (1.43, 0.026, 0.026, {"Chest": 0.4, "Neck": 0.6}),
        (1.49, 0.016, 0.024, nw),
    ]
    spine_pts = []
    for vz, vy, vr, vw in vert_specs:
        y_pos = hy * max(0.0, (vz - 0.90) / 0.55) + vy * s
        spine_pts.append(((0.0, y_pos, vz * s), vr * s, vr * 0.90 * s, vw))
        # Individual vertebral disc ring & dorsal spinous process knob
        mb.add_lobe(
            (0.0, y_pos + vr * 0.72 * s, vz * s),
            (vr * 0.52 * s, vr * 0.65 * s, 0.015 * s),
            c_bone_d,
            vw,
            subdiv=1,
            smooth=False,
        )
    mb.add_limb(spine_pts, color=c_bone_d, n_sides=8, smooth=True)

    # Sculpted sternum (manubrium + sternal body + xiphoid tip)
    mb.add_loft(
        [
            {"c": (0.0, hy - 0.095 * s, 1.155 * s), "rx": 0.015 * s, "ry": 0.012 * s, "n": 6, "w": cw},
            {"c": (0.0, hy - 0.104 * s, 1.210 * s), "rx": 0.026 * s, "ry": 0.014 * s, "n": 6, "w": cw},
            {"c": (0.0, hy - 0.106 * s, 1.320 * s), "rx": 0.028 * s, "ry": 0.015 * s, "n": 6, "w": cw},
            {"c": (0.0, hy - 0.098 * s, 1.395 * s), "rx": 0.044 * s, "ry": 0.018 * s, "n": 6, "w": cw},
            {"c": (0.0, hy - 0.082 * s, 1.425 * s), "rx": 0.036 * s, "ry": 0.016 * s, "n": 6, "w": cw},
        ],
        color=c_bone,
        cap_bottom=True,
        cap_top=True,
        smooth=False,
    )

    # Individual curved anatomical ribs wrapping from spine around to sternum!
    rib_specs = [
        (1.395, 1.375, 0.150, 0.095, 0.014),
        (1.350, 1.325, 0.172, 0.104, 0.015),
        (1.305, 1.275, 0.180, 0.106, 0.015),
        (1.260, 1.225, 0.176, 0.104, 0.014),
        (1.215, 1.180, 0.165, 0.098, 0.013),
        (1.170, 1.145, 0.148, 0.088, 0.012),
    ][:n_true_ribs]
    for z_back, z_front, rx, fy, rad in rib_specs:
        yb = hy * 0.85 + 0.040 * s
        yf = hy - fy * s
        zm = 0.5 * (z_back + z_front) - 0.012
        for sx in (-1.0, 1.0):
            mb.add_limb(
                [
                    ((sx * 0.018 * s, yb,             z_back * s),  rad * 0.95 * s, rad * 0.80 * s, cw),
                    ((sx * rx * 0.72 * s, yb + 0.015 * s, (z_back - 0.008) * s), rad * s, rad * 0.75 * s, cw),
                    ((sx * rx * s,        hy + 0.002 * s, zm * s),               rad * 1.05 * s, rad * 0.72 * s, cw),
                    ((sx * rx * 0.72 * s, yf + 0.020 * s, (z_front + 0.004) * s), rad * 0.95 * s, rad * 0.72 * s, cw),
                    ((sx * 0.026 * s,     yf,             z_front * s),          rad * 0.88 * s, rad * 0.75 * s, cw),
                ],
                color=c_bone,
                n_sides=5,
                smooth=True,
            )

    # 2 pairs of shorter lower floating ribs (weighted to Spine/Chest blend)
    for z_back, rx, w_rib in ((1.125, 0.128, {"Chest": 0.55, "Spine": 0.45}), (1.080, 0.106, {"Spine": 0.8, "Chest": 0.2})):
        yb = hy * 0.55 + 0.044 * s
        for sx in (-1.0, 1.0):
            mb.add_limb(
                [
                    ((sx * 0.020 * s, yb, z_back * s), 0.011 * s, 0.009 * s, w_rib),
                    ((sx * rx * 0.85 * s, yb - 0.010 * s, (z_back - 0.018) * s), 0.011 * s, 0.008 * s, w_rib),
                    ((sx * rx * s, hy - 0.048 * s, (z_back - 0.036) * s), 0.007 * s, 0.006 * s, w_rib),
                ],
                color=c_bone_d,
                n_sides=5,
                smooth=True,
            )

    # S-curved Clavicles (collarbones) & triangular Scapulae (shoulder blades)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        shw = {f"Shoulder_{side}": 0.75, "Chest": 0.25}
        mb.add_limb(
            [
                ((sx * 0.022 * s, hy - 0.078 * s, 1.425 * s), 0.014 * s, 0.013 * s, cw),
                ((sx * sw * 0.48, hy - 0.072 * s, 1.432 * s), 0.014 * s, 0.012 * s, {"Chest": 0.5, f"Shoulder_{side}": 0.5}),
                ((sx * sw * 0.96, hy - 0.008 * s, 1.418 * s), 0.019 * s, 0.016 * s, shw),
            ],
            color=c_bone,
            n_sides=6,
            smooth=True,
        )
        # Triangular shoulder blade on upper back
        p_top_in = (sx * 0.048 * s, hy + 0.088 * s, 1.405 * s)
        p_top_out = (sx * (sw * 0.88), hy + 0.062 * s, 1.400 * s)
        p_bot = (sx * 0.082 * s, hy + 0.092 * s, 1.245 * s)
        mb.add_thick_sheet(
            [(p_top_in, cw), (p_top_out, shw), (p_bot, cw)],
            thickness=0.016 * s,
            normal_hint=(0.0, 1.0, 0.0),
            color_front=c_bone_d,
            color_back=c_bone,
            smooth=False,
        )

    # Sculpted Anatomical Pelvis: sacrum + twin flared iliac wings + pubic arch!
    mb.add_wedge(
        (0.0, 0.044 * s, 0.845 * s),
        (0.088 * s, 0.042 * s, 0.125 * s),
        taper_top=(1.35, 1.1),
        color=c_bone_d,
        weights=pw,
        smooth=True,
    )
    for sx in (-1.0, 1.0):
        # Curved iliac wing blade
        wing_pts = [
            ((sx * 0.036 * s,  0.040 * s, 0.925 * s), pw),
            ((sx * 0.148 * s,  0.012 * s, 0.942 * s), pw),
            ((sx * 0.162 * s, -0.056 * s, 0.902 * s), pw),
            ((sx * 0.126 * s, -0.052 * s, 0.818 * s), pw),
            ((sx * 0.040 * s, -0.025 * s, 0.785 * s), pw),
            ((sx * 0.036 * s,  0.040 * s, 0.815 * s), pw),
        ]
        mb.add_thick_sheet(
            wing_pts,
            thickness=0.026 * s,
            normal_hint=(sx * 0.75, -0.65, 0.1),
            color_front=c_bone,
            color_back=c_bone_d,
            smooth=True,
        )
        # Hip socket (acetabulum) cup
        mb.add_lobe(
            (sx * 0.105 * s, 0.0, 0.842 * s),
            (0.042 * s, 0.042 * s, 0.044 * s),
            c_bone_d,
            pw,
            subdiv=1,
            smooth=True,
        )
    # Pubic symphysis bridge
    mb.add_limb(
        [
            ((-0.095 * s, -0.018 * s, 0.820 * s), 0.017 * s, 0.016 * s, pw),
            ((-0.040 * s, -0.056 * s, 0.785 * s), 0.016 * s, 0.016 * s, pw),
            (( 0.000,     -0.062 * s, 0.782 * s), 0.018 * s, 0.016 * s, pw),
            (( 0.040 * s, -0.056 * s, 0.785 * s), 0.016 * s, 0.016 * s, pw),
            (( 0.095 * s, -0.018 * s, 0.820 * s), 0.017 * s, 0.016 * s, pw),
        ],
        color=c_bone,
        n_sides=6,
        smooth=True,
    )


def add_sculpted_bone_limbs(
    mb: HdosMeshBuilder,
    s: float,
    hy: float,
    sw: float,
    hx: float,
    c_bone: str,
    c_bone_d: str,
    mb_claws: HdosMeshBuilder = None,
    claw_color: str = None,
    grip_right: bool = False,
):
    """
    Articulated skeletal arms (humerus w/ condyles, twin radius/ulna forearm,
    skeletal metacarpals & digits) and skeletal legs (femur w/ trochanter,
    patella kneecap, twin tibia/fibula shin, skeletal foot & toes grounded at Z=0.0).
    """
    z_hip = 0.86 * s
    z_knee = 0.46 * s
    z_ankle = 0.10 * s
    z_sh = 1.40 * s
    z_elb = 1.13 * s
    z_wri = 0.88 * s

    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        th, sh, ft = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"

        p_sh = (sx * sw, hy, z_sh)
        p_elb = (sx * (sw + 0.025 * s), hy + 0.015 * s, z_elb)
        p_wri = (sx * (sw + 0.035 * s), hy - 0.020 * s, z_wri)

        # Humerus: ball head + tapered shaft + flared distal condyle
        mb.add_lobe(p_sh, (0.038 * s, 0.036 * s, 0.038 * s), c_bone, {"Chest": 0.25, ua: 0.75}, subdiv=1, smooth=True)
        mb.add_limb(
            [
                (p_sh, 0.028 * s, 0.026 * s, {ua: 1.0}),
                ((sx * (sw + 0.012 * s), hy + 0.008 * s, (z_sh + z_elb) * 0.5), 0.019 * s, 0.019 * s, {ua: 1.0}),
                (p_elb, 0.028 * s, 0.023 * s, {ua: 0.5, fa: 0.5}),
            ],
            color=c_bone,
            n_sides=8,
            smooth=True,
        )
        # Elbow joint condyles
        mb.add_lobe(p_elb, (0.030 * s, 0.024 * s, 0.024 * s), c_bone_d, {ua: 0.5, fa: 0.5}, subdiv=1, smooth=True)

        # Twin-bone forearm (Radius + Ulna)
        for off_y, r_rad in ((-0.012 * s, 0.012 * s), (0.012 * s, 0.011 * s)):
            mb.add_limb(
                [
                    ((p_elb[0], p_elb[1] + off_y, p_elb[2]), r_rad * 1.15, r_rad, {ua: 0.2, fa: 0.8}),
                    ((p_wri[0] + sx * 0.003 * s, p_wri[1] + off_y * 0.85, (z_elb + z_wri) * 0.5), r_rad * 0.90, r_rad * 0.85, {fa: 1.0}),
                    ((p_wri[0], p_wri[1] + off_y * 0.9, p_wri[2]), r_rad * 1.10, r_rad, {fa: 0.75, ha: 0.25}),
                ],
                color=c_bone if off_y < 0 else c_bone_d,
                n_sides=6,
                smooth=True,
            )

        # Skeletal hand (carpal/metacarpal palm + 4 fingers & thumb)
        hw_b = {ha: 1.0}
        mb.add_box(
            (p_wri[0], p_wri[1] - 0.010 * s, z_wri - 0.040 * s),
            (0.024 * s, 0.062 * s, 0.068 * s),
            color=c_bone_d,
            bevel=0.006 * s,
            weights=hw_b,
            smooth=True,
        )
        # Fingers (curled grip on right hand if holding weapon, or splayed claws!)
        curl = (side == "R" and grip_right)
        for fi, fy_off in enumerate((-0.024, -0.008, 0.008, 0.024)):
            f_base = Vector((p_wri[0], p_wri[1] - 0.010 * s + fy_off * s, z_wri - 0.072 * s))
            if curl:
                f_mid = f_base + Vector((-sx * 0.022 * s, -0.012 * s, -0.028 * s))
                f_tip = f_mid + Vector((-sx * 0.028 * s, 0.002 * s, 0.014 * s))
            else:
                f_mid = f_base + Vector((sx * 0.006 * s, -0.012 * s, -0.036 * s))
                f_tip = f_mid + Vector((-sx * 0.006 * s, -0.018 * s, -0.032 * s))
            mb.add_limb(
                [
                    (f_base, 0.0065 * s, 0.0065 * s, hw_b),
                    (f_mid,  0.0055 * s, 0.0055 * s, hw_b),
                    (f_tip,  0.0040 * s, 0.0040 * s, hw_b),
                ],
                color=c_bone,
                n_sides=4,
                smooth=True,
            )
            if mb_claws is not None and claw_color is not None:
                c_tip = f_tip + Vector((-sx * 0.014 * s, -0.048 * s, -0.062 * s))
                mb_claws.add_horn(
                    [
                        (f_tip, 0.0068 * s, 0.0068 * s, hw_b),
                        (f_tip.lerp(c_tip, 0.55) + Vector((0.0, -0.012 * s, 0.0)), 0.0050 * s, 0.0050 * s, hw_b),
                        (c_tip, 0.0018 * s, 0.0018 * s, hw_b),
                    ],
                    color=claw_color,
                    tip_color="#FF9040",
                    n_sides=4,
                    smooth=True,
                    ao_strength=0.05,
                )
        # Thumb
        t_base = Vector((p_wri[0] - sx * 0.006 * s, p_wri[1] - 0.038 * s, z_wri - 0.046 * s))
        t_tip = t_base + Vector((-sx * 0.024 * s, -0.026 * s, -0.028 * s))
        mb.add_limb(
            [(t_base, 0.007 * s, 0.007 * s, hw_b), (t_tip, 0.0045 * s, 0.0045 * s, hw_b)],
            color=c_bone,
            n_sides=4,
            smooth=True,
        )

        # Femur: hip ball + greater trochanter + curved shaft + knee condyles + patella
        p_hip = (sx * hx, 0.0, z_hip)
        p_troch = (sx * (hx + 0.032 * s), 0.004 * s, z_hip - 0.022 * s)
        p_knee = (sx * hx, -0.010 * s, z_knee)
        p_ank = (sx * hx, 0.010 * s, z_ankle)

        mb.add_limb(
            [
                (p_hip, 0.028 * s, 0.028 * s, {"Pelvis": 0.35, th: 0.65}),
                (p_troch, 0.031 * s, 0.028 * s, {th: 1.0}),
                ((sx * (hx + 0.012 * s), -0.006 * s, (z_hip + z_knee) * 0.5), 0.023 * s, 0.023 * s, {th: 1.0}),
                (p_knee, 0.034 * s, 0.030 * s, {th: 0.5, sh: 0.5}),
            ],
            color=c_bone,
            n_sides=8,
            smooth=True,
        )
        # Patella kneecap
        mb.add_lobe(
            (sx * hx, -0.040 * s, z_knee + 0.006 * s),
            (0.024 * s, 0.016 * s, 0.025 * s),
            c_bone,
            {th: 0.5, sh: 0.5},
            subdiv=1,
            smooth=True,
        )
        # Twin-bone lower leg (stout Tibia + slender outer Fibula)
        mb.add_limb(
            [
                ((sx * hx, -0.008 * s, z_knee), 0.030 * s, 0.028 * s, {th: 0.35, sh: 0.65}),
                ((sx * hx, 0.002 * s, (z_knee + z_ankle) * 0.5), 0.020 * s, 0.021 * s, {sh: 1.0}),
                (p_ank, 0.026 * s, 0.024 * s, {sh: 0.8, ft: 0.2}),
            ],
            color=c_bone,
            n_sides=8,
            smooth=True,
        )
        mb.add_limb(
            [
                ((sx * (hx + 0.024 * s), 0.008 * s, z_knee - 0.028 * s), 0.010 * s, 0.010 * s, {sh: 1.0}),
                ((sx * (hx + 0.022 * s), 0.016 * s, z_ankle + 0.010 * s), 0.010 * s, 0.010 * s, {sh: 0.8, ft: 0.2}),
            ],
            color=c_bone_d,
            n_sides=5,
            smooth=True,
        )

        # Grounded Skeletal Foot: calcaneus heel + tarsal arch + 4 toe phalanges on Z=0.0!
        ftw = {ft: 1.0}
        mb.add_lobe(
            (sx * hx, 0.034 * s, 0.030 * s),
            (0.028 * s, 0.038 * s, 0.030 * s),
            c_bone_d,
            ftw,
            subdiv=1,
            smooth=True,
        )
        mb.add_wedge(
            (sx * hx, -0.034 * s, 0.026 * s),
            (0.064 * s, 0.115 * s, 0.044 * s),
            taper_top=(0.82, 0.72),
            color=c_bone,
            weights=ftw,
            smooth=True,
        )
        for toe_x in (-0.022, -0.007, 0.008, 0.023):
            mb.add_limb(
                [
                    ((sx * hx + toe_x * s, -0.088 * s, 0.018 * s), 0.008 * s, 0.008 * s, ftw),
                    ((sx * hx + toe_x * s * 1.05, -0.140 * s, 0.010 * s), 0.007 * s, 0.008 * s, ftw),
                ],
                color=c_bone,
                n_sides=4,
                smooth=True,
            )


def author_humanoid_with_jaw_clips(
    arm_obj,
    scale: float = 1.0,
    attack_style: str = "slash",
    hunch_pitch: float = 0.0,
    jaw_chatter: bool = True,
    has_cape_chain: bool = False,
):
    """Wrap standard humanoid 4 clips and layer smooth BEZIER jaw articulation."""
    author_humanoid_4_clips(
        arm_obj,
        scale=scale,
        attack_style=attack_style,
        hunch_pitch=hunch_pitch,
        has_cape_chain=has_cape_chain,
    )
    if not jaw_chatter or "Jaw" not in arm_obj.pose.bones:
        return
    # Add expressive jaw motion (+ athletic rear-knee balance on slash attack!) via keyframe insertion
    from hdos_sculpt import _iter_action_fcurves, reset_pose, set_pose_armature_rot

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    clip_jaw_kfs = {
        "idle": [(0, 4), (18, 12), (36, 5), (54, 15), (72, 4)],
        "walk": [(0, 8), (9, 14), (18, 6), (27, 13), (36, 8)],
        "attack": [(0, 5), (9, 26), (15, 34), (22, 16), (27 if attack_style == "slash" else 30, 5)],
        "death": [(0, 5), (14, 28), (30, 36), (48, 36)],
    }
    for cname, kfs in clip_jaw_kfs.items():
        act = bpy.data.actions.get(cname)
        if act is None:
            continue
        reset_pose(arm_obj)
        arm_obj.animation_data.action = act
        for fr, deg in kfs:
            set_pose_armature_rot(arm_obj, "Jaw", deg, 0.0, 0.0, fr)
        if cname == "attack" and attack_style == "slash":
            # Keep rear foot planted cleanly on ground during forward lunge!
            for fr, th_r, sh_r, ft_r in (
                (0,  limb_R(2, 3, 0),   limb_R(-4, 0, 0),  limb_R(2, 0, 0)),
                (13, limb_R(-10, 6, 0), limb_R(-22, 0, 0), limb_R(28, 0, 0)),
                (18, limb_R(-8, 6, 0),  limb_R(-18, 0, 0), limb_R(22, 0, 0)),
                (27, limb_R(2, 3, 0),   limb_R(-4, 0, 0),  limb_R(2, 0, 0)),
            ):
                set_pose_armature_rot(arm_obj, "Thigh_R", *th_r, fr)
                set_pose_armature_rot(arm_obj, "Shin_R", *sh_r, fr)
                set_pose_armature_rot(arm_obj, "Foot_R", *ft_r, fr)
        for fc in _iter_action_fcurves(act):
            for kp in fc.keyframe_points:
                kp.interpolation = "BEZIER"
                kp.handle_left_type = "AUTO_CLAMPED"
                kp.handle_right_type = "AUTO_CLAMPED"
            fc.update()
    bpy.ops.object.mode_set(mode="OBJECT")


# ==============================================================================
# 1. SKELETON (2,800-4,000 tris — Authentic Articulated Medieval Skeleton!)
# ==============================================================================
def build_skeleton_glb():
    clear_scene()
    s = 0.985
    sw = 0.21 * s
    hx = 0.10 * s
    arm_obj = create_armature(
        "SkeletonRig",
        make_undead_human_bones(scale=s, shoulder_w=0.21, hip_x=0.10, hunch_y=-0.015, has_jaw=True),
    )
    mb_bone = HdosMeshBuilder("Skeleton_Bone")
    mb_metal = HdosMeshBuilder("Skeleton_Metal")

    c_bone = "#E7E0C9"
    c_bone_d = "#B7AE96"
    c_cavity = "#171413"
    c_wood = "#6E4B2E"
    c_wood_d = "#472E1B"
    c_leather = "#3E2A1C"
    c_iron = "#7A7E84"
    c_iron_d = "#505358"
    c_rust = "#7A4832"

    hy = -0.015 * s
    hy_h = hy * 1.15
    z_head0 = 1.51 * s

    add_sculpted_skull(
        mb_bone, None, s=s, hy_h=hy_h, z_head0=z_head0,
        c_bone=c_bone, c_bone_d=c_bone_d, c_cavity=c_cavity,
    )
    add_sculpted_ribcage_spine_pelvis(
        mb_bone, s=s, hy=hy, sw=sw, c_bone=c_bone, c_bone_d=c_bone_d, n_true_ribs=6,
    )
    add_sculpted_bone_limbs(
        mb_bone, s=s, hy=hy, sw=sw, hx=hx, c_bone=c_bone, c_bone_d=c_bone_d, grip_right=True,
    )

    # --- Rusted Medieval Broadsword held firmly in Weapon_R ---
    ww = {"Weapon_R": 1.0}
    wx = -(sw + 0.035 * s)
    wy = hy - 0.045 * s
    wz = 0.815 * s
    # Sword points forward (-Y) and slightly upward (+Z) out of the skeletal fist
    dir_f = Vector((0.0, -0.94, 0.34)).normalized()
    dir_u = Vector((0.0, 0.34, 0.94)).normalized()
    dir_r = Vector((1.0, 0.0, 0.0))

    def sw_pt(dx, df, du):
        return Vector((wx, wy, wz)) + dir_r * dx + dir_f * df + dir_u * du

    # Leather-wrapped grip (on matte builder)
    mb_bone.add_limb(
        [
            (sw_pt(0.0, -0.145 * s, 0.0), 0.016 * s, 0.020 * s, ww),
            (sw_pt(0.0, -0.070 * s, 0.0), 0.015 * s, 0.019 * s, ww),
            (sw_pt(0.0,  0.040 * s, 0.0), 0.017 * s, 0.022 * s, ww),
        ],
        color=c_leather,
        n_sides=8,
        smooth=True,
    )
    # Rusted iron pommel & angled medieval crossguard (on metal builder)
    mb_metal.add_lobe(
        sw_pt(0.0, -0.168 * s, 0.0),
        (0.026 * s, 0.028 * s, 0.032 * s),
        c_iron_d,
        ww,
        subdiv=1,
        smooth=False,
    )
    mb_metal.add_limb(
        [
            (sw_pt(0.0, 0.056 * s, -0.118 * s), 0.011 * s, 0.014 * s, ww),
            (sw_pt(0.0, 0.052 * s, -0.055 * s), 0.015 * s, 0.018 * s, ww),
            (sw_pt(0.0, 0.050 * s,  0.000),     0.020 * s, 0.024 * s, ww),
            (sw_pt(0.0, 0.052 * s,  0.055 * s), 0.015 * s, 0.018 * s, ww),
            (sw_pt(0.0, 0.056 * s,  0.118 * s), 0.011 * s, 0.014 * s, ww),
        ],
        color=c_iron_d,
        ring_colors=[c_rust, c_iron_d, c_iron_d, c_rust],
        n_sides=6,
        smooth=False,
    )
    # Tapered diamond-section rusted broadsword blade with subtle organic rust mottling!
    def sword_rust_fn(fc, ri, i, n):
        v = math.sin(fc.y * 34.0 + fc.z * 27.0) + math.cos(fc.x * 41.0 - fc.y * 19.0)
        if v > 0.72:
            return c_rust
        if v < -0.65:
            return c_iron_d
        return c_iron

    blade_stations = [
        (0.060 * s, 0.048 * s, 0.013 * s),
        (0.200 * s, 0.046 * s, 0.012 * s),
        (0.360 * s, 0.043 * s, 0.011 * s),
        (0.520 * s, 0.038 * s, 0.010 * s),
        (0.670 * s, 0.028 * s, 0.008 * s),
        (0.760 * s, 0.010 * s, 0.004 * s),
    ]
    blade_rings = []
    for df, half_w, half_t in blade_stations:
        pts = [
            sw_pt(0.0, df, -half_w),
            sw_pt(half_t, df, -half_w * 0.25),
            sw_pt(half_t * 1.15, df, 0.0),
            sw_pt(half_t, df, half_w * 0.25),
            sw_pt(0.0, df, half_w),
            sw_pt(-half_t, df, half_w * 0.25),
            sw_pt(-half_t * 1.15, df, 0.0),
            sw_pt(-half_t, df, -half_w * 0.25),
        ]
        blade_rings.append((pts, ww))
    mb_metal.add_loft(
        blade_rings,
        color=c_iron,
        cap_bottom=True,
        cap_top=True,
        smooth=False,
        color_fn=sword_rust_fn,
    )
    # Sharp tapered sword tip
    tip_base = blade_rings[-1][0]
    tip_pt = sw_pt(0.0, 0.835 * s, 0.0)
    mb_metal.add_loft(
        [(tip_base, ww), ([tip_pt + Vector((0.001, 0, 0))] * 8, ww)],
        color=c_iron_d,
        cap_bottom=False,
        cap_top=False,
        smooth=False,
    )

    # --- Battered Wooden & Iron Round Shield mounted on Shield_L (+X outward!) ---
    shw = {"Shield_L": 1.0}
    sc = Vector((sw + 0.095 * s, hy - 0.020 * s, 0.96 * s))
    # Angled slightly forward so front view clearly shows the round battered shield face!
    sh_rot = Euler((0.0, 0.0, math.radians(-18.0)), "XYZ").to_matrix()

    def sh_pt(out_x, across_y, up_z):
        # Local: +out_x points away from arm (+X), across_y is shield width, up_z is height
        bow = 0.038 * s * (1.0 - min(1.0, (across_y ** 2 + up_z ** 2) / ((0.27 * s) ** 2)))
        return sh_rot @ Vector((out_x + bow, across_y, up_z)) + sc

    n_sh = 14
    r_sh = 0.265 * s
    # Planked wooden shield disk (front & back rings with subtle plank color striping!)
    ring_out = []
    ring_in = []
    ring_rim_f = []
    ring_rim_b = []
    for i in range(n_sh):
        a = 2.0 * math.pi * i / n_sh
        # Battle notch on upper-front edge for authentic battered look!
        r_mod = 0.90 if i == 3 else (0.94 if i == 11 else 1.0)
        ly = math.cos(a) * r_sh * r_mod
        lz = math.sin(a) * r_sh * r_mod
        ring_out.append(sh_pt(0.016 * s, ly, lz))
        ring_in.append(sh_pt(-0.016 * s, ly, lz))
        ring_rim_f.append((sh_pt(0.022 * s, ly * 0.98, lz * 0.98), 0.016 * s, 0.016 * s, shw))
        ring_rim_b.append(sh_pt(0.0, ly * 0.98, lz * 0.98))

    # Build planked front & back faces via concentric wooden loft (center -> mid -> rim)
    ring_mid_f = [sh_pt(0.016 * s, math.cos(2.0 * math.pi * i / n_sh) * r_sh * 0.52, math.sin(2.0 * math.pi * i / n_sh) * r_sh * 0.52) for i in range(n_sh)]
    ring_mid_b = [sh_pt(-0.016 * s, math.cos(2.0 * math.pi * i / n_sh) * r_sh * 0.52, math.sin(2.0 * math.pi * i / n_sh) * r_sh * 0.52) for i in range(n_sh)]
    ring_cen_f = [sh_pt(0.016 * s, math.cos(2.0 * math.pi * i / n_sh) * 0.05 * s, math.sin(2.0 * math.pi * i / n_sh) * 0.05 * s) for i in range(n_sh)]
    ring_cen_b = [sh_pt(-0.016 * s, math.cos(2.0 * math.pi * i / n_sh) * 0.05 * s, math.sin(2.0 * math.pi * i / n_sh) * 0.05 * s) for i in range(n_sh)]

    def plank_color_fn(fc, ri, i, n):
        # Vertical weathered wood planks with dark seam variation
        local_y = (fc.y - sc.y) / max(0.01, s)
        band = int(math.floor((local_y + 0.30) / 0.085))
        return c_wood if (band % 2 == 0) else c_wood_d

    mb_bone.add_loft(
        [(ring_cen_f, shw), (ring_mid_f, shw), (ring_out, shw), (ring_in, shw), (ring_mid_b, shw), (ring_cen_b, shw)],
        color=c_wood,
        cap_bottom=True,
        cap_top=True,
        smooth=False,
        color_fn=plank_color_fn,
    )
    # Leather back arm straps
    for sy_s in (-0.07 * s, 0.07 * s):
        mb_bone.add_limb(
            [
                (sh_pt(-0.018 * s, sy_s, -0.10 * s), 0.010 * s, 0.012 * s, shw),
                (sh_pt(-0.052 * s, sy_s,  0.00),     0.010 * s, 0.012 * s, shw),
                (sh_pt(-0.018 * s, sy_s,  0.10 * s), 0.010 * s, 0.012 * s, shw),
            ],
            color=c_leather,
            n_sides=5,
            smooth=False,
        )
    # Rusted riveted iron shield rim + horizontal iron reinforcement bands + dented central boss!
    ring_rim_f.append(ring_rim_f[0])
    mb_metal.add_limb(ring_rim_f, color=c_iron_d, checkered_color=c_rust, n_sides=6, cap_start=False, cap_end=False, smooth=False)
    for rz_bar in (-0.11 * s, 0.11 * s):
        mb_metal.add_limb(
            [
                (sh_pt(0.022 * s, -0.22 * s, rz_bar), 0.008 * s, 0.012 * s, shw),
                (sh_pt(0.024 * s,  0.00,     rz_bar), 0.008 * s, 0.012 * s, shw),
                (sh_pt(0.022 * s,  0.22 * s, rz_bar), 0.008 * s, 0.012 * s, shw),
            ],
            color=c_rust,
            n_sides=5,
            smooth=False,
        )
    # Central iron shield boss + 6 rivets
    mb_metal.add_lobe(
        sh_pt(0.032 * s, 0.0, 0.0),
        (0.034 * s, 0.068 * s, 0.068 * s),
        c_iron,
        shw,
        subdiv=1,
        rot_euler=(0.0, 0.0, math.radians(-18.0)),
        smooth=True,
    )
    for i in range(6):
        a = 2.0 * math.pi * i / 6.0
        mb_metal.add_lobe(
            sh_pt(0.026 * s, math.cos(a) * r_sh * 0.88, math.sin(a) * r_sh * 0.88),
            (0.011 * s, 0.011 * s, 0.011 * s),
            c_iron,
            shw,
            subdiv=1,
            smooth=False,
        )

    mb_bone.finalize(make_hdos_material("HDOS_Skeleton_Bone", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Skeleton_Metal", pbr="metal"), arm_obj)

    author_humanoid_with_jaw_clips(arm_obj, scale=s, attack_style="slash", hunch_pitch=4.0, jaw_chatter=True)
    out = NPC_OUT_DIR / "skeleton.glb"
    export_glb(out)
    return out


# ==============================================================================
# 2. ZOMBIE (2,800-4,000 tris — Decaying Graveyard Shambler!)
# ==============================================================================
def build_zombie_glb():
    clear_scene()
    s = 0.985
    sw = 0.205 * s
    hx = 0.102 * s
    hunch = -0.060
    hy = hunch * s
    hy_h = hy * 1.15
    arm_obj = create_armature(
        "ZombieRig",
        make_undead_human_bones(scale=s, shoulder_w=0.205, hip_x=0.102, hunch_y=hunch, has_jaw=True),
    )
    mb = HdosMeshBuilder("Zombie_Body")
    mb_eye = HdosMeshBuilder("Zombie_Eyes")

    c_skin = "#6C8460"
    c_skin_d = "#475B40"
    c_bruise = "#504A54"
    c_wound = "#321A1A"
    c_bone = "#D8D1B6"
    c_rag = "#4C4337"
    c_rag_d = "#302A22"
    c_rag_moss = "#3C4634"
    c_pant = "#393D36"
    c_pant_d = "#272A25"
    c_boot = "#26201A"
    c_hair = "#252922"
    c_eye = "#D4EE8C"

    hw = {"Head": 1.0}
    jw = {"Jaw": 1.0}
    cw = {"Chest": 1.0}
    spw = {"Spine": 1.0}
    pw = {"Pelvis": 1.0}
    hz = 1.51 * s

    def mottle_skin(fc, ri, i, n):
        v = math.sin(fc.x * 28.0 + fc.z * 19.0) + math.cos(fc.y * 23.0 - fc.z * 14.0)
        if v < -0.75:
            return c_bruise
        if v < -0.15:
            return c_skin_d
        return c_skin

    def mottle_rag(fc, ri, i, n):
        v = math.sin(fc.x * 21.0 + fc.z * 17.0)
        if v < -0.45:
            return c_rag_d
        if v > 0.65:
            return c_rag_moss
        return c_rag

    # --- Hunched Lopsided Torso in Torn Ragged Graveyard Shirt ---
    mb.add_loft(
        [
            {"c": (0.0, 0.006 * s, 0.78 * s),         "rx": 0.158 * s, "ry": 0.112 * s, "n": 18, "w": pw},
            {"c": (0.004 * s, 0.002 * s, 0.92 * s),   "rx": 0.146 * s, "ry": 0.106 * s, "n": 18, "w": {"Pelvis": 0.55, "Spine": 0.45}},
            {"c": (0.008 * s, hy * 0.35, 1.06 * s),   "rx": 0.154 * s, "ry": 0.116 * s, "n": 18, "w": spw},
            {"c": (0.005 * s, hy * 0.75, 1.22 * s),   "rx": 0.194 * s, "ry": 0.132 * s, "n": 18, "w": {"Spine": 0.25, "Chest": 0.75}, "back_y": 1.18},
            {"c": (0.0, hy * 1.02, 1.37 * s),         "rx": 0.208 * s, "ry": 0.134 * s, "n": 18, "w": cw, "back_y": 1.22, "tilt_x": -0.06},
            {"c": (-0.004 * s, hy * 1.05, 1.46 * s),  "rx": 0.125 * s, "ry": 0.092 * s, "n": 18, "w": {"Chest": 0.65, "Neck": 0.35}},
        ],
        color=c_rag,
        ring_colors=[c_pant, c_rag_d, c_rag, c_rag, c_rag_d],
        cap_bottom=True,
        cap_top=True,
        smooth=True,
        color_fn=mottle_rag,
    )
    # Torn shredded shirt collar flaps & hunched shoulder cloth folds
    for sx in (-1.0, 1.0):
        mb.add_thick_sheet(
            [
                ((sx * 0.04 * s, hy - 0.09 * s, 1.44 * s), cw),
                ((sx * 0.14 * s, hy - 0.07 * s, 1.43 * s), cw),
                ((sx * 0.12 * s, hy - 0.11 * s, 1.31 * s), cw),
                ((sx * 0.03 * s, hy - 0.11 * s, 1.34 * s), cw),
            ],
            thickness=0.015 * s,
            normal_hint=(0.0, -1.0, 0.2),
            color_front=c_rag_d,
            color_back=c_rag,
            smooth=True,
        )
    # Graveyard shoulder dirt/moss patches & spine lumps showing through torn back
    mb.add_lobe((-0.02 * s, hy + 0.135 * s, 1.32 * s), (0.095 * s, 0.055 * s, 0.095 * s), c_rag_moss, cw, subdiv=2, jitter=0.12, seed=71, smooth=True)
    for vz in (1.02, 1.10, 1.18, 1.26):
        mb.add_lobe((0.0, hy * 0.65 + 0.132 * s, vz * s), (0.026 * s, 0.024 * s, 0.022 * s), c_skin_d, spw if vz < 1.15 else cw, subdiv=1, smooth=True)

    # Exposed hunched neck & protruding necrotic collarbone/clavicle on torn left collar!
    mb.add_loft(
        [
            {"c": (0.0, hy * 1.02, 1.42 * s), "rx": 0.062 * s, "ry": 0.062 * s, "n": 12, "w": {"Chest": 0.4, "Neck": 0.6}},
            {"c": (0.0, hy * 1.12, 1.52 * s), "rx": 0.056 * s, "ry": 0.058 * s, "n": 12, "w": {"Neck": 0.7, "Head": 0.3}},
        ],
        color=c_skin_d,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )
    # Torn collar skin patch + exposed bone clavicle & tendon cords!
    mb.add_lobe((0.088 * s, hy - 0.072 * s, 1.405 * s), (0.062 * s, 0.036 * s, 0.038 * s), c_wound, cw, subdiv=2, smooth=True)
    mb.add_limb(
        [
            ((0.025 * s, hy - 0.095 * s, 1.420 * s), 0.013 * s, 0.012 * s, cw),
            ((0.105 * s, hy - 0.082 * s, 1.415 * s), 0.014 * s, 0.012 * s, cw),
            ((0.175 * s, hy - 0.030 * s, 1.402 * s), 0.015 * s, 0.013 * s, {"Chest": 0.4, "Shoulder_L": 0.6}),
        ],
        color=c_bone,
        n_sides=6,
        smooth=True,
    )
    # Exposed chest wound cavity revealing 4 curved rotting bone ribs!
    mb.add_lobe((-0.058 * s, hy - 0.114 * s, 1.245 * s), (0.078 * s, 0.030 * s, 0.098 * s), c_wound, cw, subdiv=2, smooth=True)
    for rz in (1.185, 1.222, 1.260, 1.298):
        mb.add_limb(
            [
                ((-0.008 * s, hy - 0.124 * s, rz * s), 0.010 * s, 0.009 * s, cw),
                ((-0.068 * s, hy - 0.136 * s, (rz + 0.004) * s), 0.012 * s, 0.010 * s, cw),
                ((-0.124 * s, hy - 0.110 * s, (rz - 0.004) * s), 0.010 * s, 0.009 * s, cw),
            ],
            color=c_bone,
            n_sides=6,
            smooth=True,
        )

    # Frayed rope/leather graveyard belt + 12 layered jagged hanging rag tatters (smoothly skinned!)
    mb.add_ring((0.0, 0.002 * s, 0.905 * s), 0.152 * s, 0.022 * s, color=c_boot, major_seg=16, minor_seg=6, weights={"Pelvis": 0.7, "Spine": 0.3})
    mb.add_box((0.0, -0.118 * s, 0.905 * s), (0.056 * s, 0.028 * s, 0.052 * s), color="#5C4D3C", bevel=0.005 * s, weights=pw, smooth=False)
    for ti in range(12):
        ang = math.radians(-170 + ti * 30)
        ca, sa = math.cos(ang), math.sin(ang)
        dz = (0.18 + 0.11 * ((ti * 5) % 3) / 2.0) * s
        w_t = {"Pelvis": 0.75, "Thigh_L": 0.25} if ca > 0.15 else ({"Pelvis": 0.75, "Thigh_R": 0.25} if ca < -0.15 else pw)
        p_top = Vector((ca * 0.160 * s, sa * 0.115 * s, 0.895 * s))
        p_mid = Vector((ca * 0.182 * s, sa * 0.130 * s, 0.895 * s - dz * 0.52))
        p_tip = Vector((ca * 0.195 * s, sa * 0.145 * s, 0.895 * s - dz))
        side_v = Vector((-sa, ca, 0.0)) * (0.036 * s)
        mb.add_thick_sheet(
            [
                (p_top - side_v, pw),
                (p_top + side_v, pw),
                (p_mid + side_v * 0.85, w_t),
                (p_tip, w_t),
                (p_mid - side_v * 0.85, w_t),
            ],
            thickness=0.015 * s,
            normal_hint=(ca, sa, 0.0),
            color_front=c_rag if ti % 2 == 0 else (c_rag_moss if ti % 3 == 0 else c_rag_d),
            color_back=c_rag_d,
            smooth=True,
        )

    # --- Sculpted Gaunt Decaying Undead Head + Articulated Rotting Jaw ---
    mb.add_loft(
        [
            {"c": (0.0, hy_h - 0.006 * s, hz + 0.046 * s), "rx": 0.068 * s, "ry": 0.082 * s, "n": 18, "w": hw, "front_y": 1.06},
            {"c": (0.0, hy_h - 0.008 * s, hz + 0.096 * s), "rx": 0.082 * s, "ry": 0.098 * s, "n": 18, "w": hw, "front_y": 1.08},
            {"c": (0.0, hy_h - 0.004 * s, hz + 0.142 * s), "rx": 0.090 * s, "ry": 0.106 * s, "n": 18, "w": hw},
            {"c": (0.0, hy_h + 0.004 * s, hz + 0.192 * s), "rx": 0.090 * s, "ry": 0.106 * s, "n": 18, "w": hw},
            {"c": (0.0, hy_h + 0.008 * s, hz + 0.236 * s), "rx": 0.066 * s, "ry": 0.078 * s, "n": 18, "w": hw},
        ],
        color=c_skin,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
        color_fn=mottle_skin,
    )
    # Furrowed undead brow, prominent cheekbones, crooked broken nose & sagging ears
    mb.add_limb(
        [
            ((-0.072 * s, hy_h - 0.070 * s, hz + 0.152 * s), 0.015 * s, 0.016 * s, hw),
            (( 0.000,     hy_h - 0.108 * s, hz + 0.156 * s), 0.017 * s, 0.016 * s, hw),
            (( 0.072 * s, hy_h - 0.070 * s, hz + 0.146 * s), 0.015 * s, 0.016 * s, hw),
        ],
        color=c_skin_d,
        n_sides=7,
        smooth=True,
    )
    mb.add_wedge(
        (0.005 * s, hy_h - 0.108 * s, hz + 0.108 * s),
        (0.026 * s, 0.032 * s, 0.040 * s),
        taper_top=(0.5, 0.6),
        color=c_skin_d,
        weights=hw,
        rot_euler=(0.0, 0.0, math.radians(10.0)),
        smooth=True,
    )
    for sx in (-1.0, 1.0):
        # Gaunt cheekbones
        mb.add_lobe((sx * 0.062 * s, hy_h - 0.076 * s, hz + 0.096 * s), (0.028 * s, 0.026 * s, 0.022 * s), c_skin, hw, subdiv=1, smooth=True)
        # Sunken dark eye sockets + eerie milky pale-green undead eyes
        mb.add_lobe((sx * 0.036 * s, hy_h - 0.095 * s, hz + 0.128 * s), (0.027 * s, 0.022 * s, 0.024 * s), "#1E241C", hw, subdiv=2, smooth=True, ao_strength=0.05)
        mb_eye.add_lobe((sx * 0.036 * s, hy_h - 0.110 * s, hz + 0.128 * s), (0.013 * s, 0.010 * s, 0.011 * s), c_eye, hw, subdiv=1, smooth=True, ao_strength=0.02)
        # Sagging ears
        mb.add_lobe((sx * 0.092 * s, hy_h + 0.002 * s, hz + 0.118 * s), (0.018 * s, 0.024 * s, 0.032 * s), c_skin_d, hw, subdiv=1, smooth=True)

    # Slack half-open rotting jaw weighted to Jaw bone + crooked yellowed teeth
    mb.add_lobe((0.0, hy_h - 0.072 * s, hz + 0.052 * s), (0.044 * s, 0.044 * s, 0.028 * s), c_wound, hw, subdiv=1, smooth=True, ao_strength=0.05)
    mb.add_loft(
        [
            {"c": (0.0, hy_h - 0.062 * s, hz + 0.002 * s), "rx": 0.044 * s, "ry": 0.054 * s, "n": 10, "w": jw, "front_y": 1.15},
            {"c": (0.0, hy_h - 0.054 * s, hz + 0.038 * s), "rx": 0.058 * s, "ry": 0.064 * s, "n": 10, "w": {"Jaw": 0.8, "Head": 0.2}, "front_y": 1.12},
        ],
        color=c_skin_d,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )
    for tx, ty in ((-0.026, -0.098), (-0.010, -0.105), (0.008, -0.104), (0.025, -0.097)):
        mb.add_wedge((tx * s, hy_h + ty * s, hz + 0.060 * s), (0.011 * s, 0.011 * s, 0.019 * s), taper_top=(0.7, 0.7), color=c_bone, weights=hw, smooth=False)
    for tx, ty in ((-0.018, -0.098), (0.002, -0.102), (0.020, -0.096)):
        mb.add_wedge((tx * s, hy_h + ty * s, hz + 0.035 * s), (0.010 * s, 0.010 * s, 0.016 * s), taper_top=(0.7, 0.7), color=c_bone, weights=jw, smooth=False)

    # Sparse patchy stringy graveyard hair clumps hugging scalp + hanging matted temple tufts
    mb.add_lobe((0.018 * s, hy_h + 0.028 * s, hz + 0.210 * s), (0.082 * s, 0.092 * s, 0.032 * s), c_hair, hw, subdiv=2, jitter=0.10, seed=41, smooth=True)
    mb.add_lobe((-0.046 * s, hy_h + 0.056 * s, hz + 0.165 * s), (0.052 * s, 0.058 * s, 0.048 * s), c_hair, hw, subdiv=2, jitter=0.10, seed=42, smooth=True)
    for hx_t, hy_t, hz_t, dir_t in (
        (-0.080, -0.02, 0.18, (-0.25, -0.15, -1.0)),
        (-0.052,  0.07, 0.18, (-0.18,  0.35, -1.0)),
        ( 0.045,  0.07, 0.19, ( 0.18,  0.35, -1.0)),
        ( 0.076, -0.02, 0.18, ( 0.25, -0.15, -1.0)),
        ( 0.005,  0.09, 0.17, ( 0.00,  0.42, -1.0)),
        (-0.024, -0.06, 0.21, (-0.15, -0.55, -0.85)),
    ):
        mb.add_fur_tuft(
            (hx_t * s, hy_h + hy_t * s, hz + hz_t * s),
            direction=dir_t,
            length=0.105 * s,
            width=0.034 * s,
            color=c_hair,
            tip_color="#181A16",
            weights=hw,
        )

    # --- Arms (lopsided torn sleeves, exposed sinewy grey-green forearms, clawed reaching hands!) ---
    z_sh = 1.40 * s
    z_elb = 1.13 * s
    z_wri = 0.88 * s
    for side, sx, sh_dz, sleeve_len in (("L", 1.0, -0.024 * s, 0.65), ("R", -1.0, 0.018 * s, 0.42)):
        ua, fa, ha = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        p_sh = (sx * sw, hy, z_sh + sh_dz)
        p_elb = (sx * (sw + 0.025 * s), hy + 0.015 * s, z_elb + sh_dz * 0.4)
        p_wri = (sx * (sw + 0.035 * s), hy - 0.020 * s, z_wri)
        # Torn shoulder sleeve cuff + shredded hanging sleeve tatters!
        p_slv_end = Vector(p_sh).lerp(Vector(p_elb), sleeve_len)
        mb.add_limb(
            [
                (p_sh, 0.068 * s, 0.068 * s, {"Chest": 0.35, ua: 0.65}),
                (p_slv_end, 0.060 * s, 0.060 * s, {ua: 1.0}),
                (p_slv_end + Vector((0, 0, -0.028 * s)), 0.066 * s, 0.064 * s, {ua: 1.0}),
            ],
            color=c_rag if side == "L" else c_rag_d,
            n_sides=12,
            smooth=True,
        )
        for st_i in range(4):
            a_st = 2.0 * math.pi * st_i / 4.0 + 0.4
            p_st0 = p_slv_end + Vector((math.cos(a_st) * 0.056 * s, math.sin(a_st) * 0.056 * s, -0.01 * s))
            p_st1 = p_st0 + Vector((math.cos(a_st) * 0.015 * s, math.sin(a_st) * 0.015 * s, -0.10 * s))
            mb.add_horn([(p_st0, 0.020 * s, 0.009 * s, {ua: 1.0}), (p_st1, 0.003 * s, 0.003 * s, {ua: 0.7, fa: 0.3})], color=c_rag_d, n_sides=5, smooth=True)
        # Bare gaunt necrotic upper arm & forearm
        mb.add_limb(
            [
                (p_slv_end + Vector((0, 0, 0.02 * s)), 0.046 * s, 0.046 * s, {ua: 1.0}),
                (p_elb, 0.040 * s, 0.042 * s, {ua: 0.5, fa: 0.5}),
                (Vector(p_elb).lerp(Vector(p_wri), 0.5), 0.039 * s, 0.040 * s, {fa: 1.0}),
                (p_wri, 0.032 * s, 0.034 * s, {fa: 0.75, ha: 0.25}),
            ],
            color=c_skin,
            n_sides=12,
            smooth=True,
            color_fn=mottle_skin,
        )
        # Reaching clawed undead hand with 5 sculpted crooked fingers
        h_w = {ha: 1.0}
        mb.add_box(
            (p_wri[0], p_wri[1] - 0.012 * s, z_wri - 0.042 * s),
            (0.032 * s, 0.066 * s, 0.068 * s),
            color=c_skin_d,
            bevel=0.008 * s,
            weights=h_w,
            smooth=True,
        )
        for fy in (-0.024, -0.008, 0.008, 0.024):
            fb = Vector((p_wri[0], p_wri[1] - 0.012 * s + fy * s, z_wri - 0.074 * s))
            fm = fb + Vector((-sx * 0.008 * s, -0.016 * s, -0.034 * s))
            ft = fm + Vector((-sx * 0.016 * s, -0.012 * s, -0.024 * s))
            mb.add_limb([(fb, 0.008 * s, 0.008 * s, h_w), (fm, 0.0068 * s, 0.0068 * s, h_w), (ft, 0.0045 * s, 0.0045 * s, h_w)], color=c_skin_d, n_sides=5, smooth=True)
        tb = Vector((p_wri[0] - sx * 0.008 * s, p_wri[1] - 0.040 * s, z_wri - 0.048 * s))
        mb.add_limb([(tb, 0.009 * s, 0.009 * s, h_w), (tb + Vector((-sx * 0.022 * s, -0.024 * s, -0.028 * s)), 0.005 * s, 0.005 * s, h_w)], color=c_skin_d, n_sides=5, smooth=True)

    # --- Legs (torn ragged trousers exposing necrotic right calf + mud-caked graveyard boots at Z=0.0!) ---
    for side, sx in (("L", 1.0), ("R", -1.0)):
        th, sh, ft = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        if side == "L":
            mb.add_limb(
                [
                    ((sx * hx, 0.0, 0.85 * s), 0.088 * s, 0.092 * s, {"Pelvis": 0.3, th: 0.7}),
                    ((sx * hx, -0.008 * s, 0.46 * s), 0.068 * s, 0.072 * s, {th: 0.5, sh: 0.5}),
                    ((sx * hx, 0.008 * s, 0.14 * s), 0.056 * s, 0.060 * s, {sh: 1.0}),
                ],
                color=c_pant,
                ring_colors=[c_pant, c_pant_d],
                n_sides=10,
                smooth=True,
            )
        else:
            # Torn right trouser stopping jaggedly above knee, exposing gaunt grey-green shin & bruised calf!
            mb.add_limb(
                [
                    ((sx * hx, 0.0, 0.85 * s), 0.088 * s, 0.092 * s, {"Pelvis": 0.3, th: 0.7}),
                    ((sx * hx, -0.008 * s, 0.50 * s), 0.074 * s, 0.076 * s, {th: 0.8, sh: 0.2}),
                ],
                color=c_pant,
                n_sides=10,
                smooth=True,
            )
            mb.add_limb(
                [
                    ((sx * hx, -0.008 * s, 0.52 * s), 0.056 * s, 0.058 * s, {th: 0.5, sh: 0.5}),
                    ((sx * hx, 0.002 * s, 0.32 * s), 0.050 * s, 0.054 * s, {sh: 1.0}),
                    ((sx * hx, 0.008 * s, 0.14 * s), 0.042 * s, 0.045 * s, {sh: 1.0}),
                ],
                color=c_skin_d,
                n_sides=10,
                smooth=True,
                color_fn=mottle_skin,
            )
            # Exposed white shinbone ridge on right leg
            mb.add_limb(
                [
                    ((sx * hx, -0.048 * s, 0.38 * s), 0.011 * s, 0.009 * s, {sh: 1.0}),
                    ((sx * hx, -0.040 * s, 0.21 * s), 0.009 * s, 0.008 * s, {sh: 1.0}),
                ],
                color=c_bone,
                n_sides=5,
                smooth=True,
            )
        # Battered graveyard boot resting squarely at Z = 0.0!
        mb.add_loft(
            [
                {"c": (sx * hx, -0.045 * s, 0.000),      "rx": 0.054 * s, "ry": 0.112 * s, "n": 10, "w": {ft: 1.0}},
                {"c": (sx * hx, -0.042 * s, 0.042 * s),  "rx": 0.056 * s, "ry": 0.110 * s, "n": 10, "w": {ft: 1.0}},
                {"c": (sx * hx,  0.004 * s, 0.095 * s),  "rx": 0.054 * s, "ry": 0.062 * s, "n": 10, "w": {ft: 0.55, sh: 0.45}},
                {"c": (sx * hx,  0.008 * s, 0.165 * s),  "rx": 0.058 * s, "ry": 0.064 * s, "n": 10, "w": {sh: 1.0}},
            ],
            color=c_boot,
            cap_bottom=True,
            cap_top=True,
            smooth=True,
        )

    mb.finalize(make_hdos_material("HDOS_Zombie_Matte", pbr="matte"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_Zombie_Eyes", pbr="emissive", emissive_hex=c_eye), arm_obj)

    # --- Iconic Hunched Lopsided Zombie Animations (Outstretched Grasp Walk & Attack!) ---
    z_ia = {
        "Pelvis": up_rot(9, -5, 0), "Spine": up_rot(22, 7, -5), "Chest": up_rot(10, 5, 0),
        "Head": up_rot(-16, -15, 10), "Jaw": (12, 0, 0),
        "UpperArm_R": limb_R(84, 8, 0), "Forearm_R": limb_R(14, -8, 0), "Hand_R": limb_R(-30, 0, 0),
        "UpperArm_L": limb_L(72, 11, 0), "Forearm_L": limb_L(24, -10, 0), "Hand_L": limb_L(-38, 0, 0),
        "Thigh_L": limb_L(14, 4, 0), "Shin_L": limb_L(-20, 0, 0),
        "Thigh_R": limb_R(6, 6, 0), "Shin_R": limb_R(-10, 0, 0),
    }
    z_ib = dict(z_ia)
    z_ib.update({
        "Spine": up_rot(27, -6, 6), "Head": up_rot(-20, 14, -10), "Jaw": (22, 0, 0),
        "UpperArm_R": limb_R(76, 12, 0), "UpperArm_L": limb_L(90, 6, 0),
    })
    author_action(arm_obj, "idle", 72, [
        (0,  z_ia, {"Pelvis": ( 0.012 * s, 0, -0.042 * s)}),
        (36, z_ib, {"Pelvis": (-0.016 * s, 0, -0.018 * s)}),
        (72, z_ia, {"Pelvis": ( 0.012 * s, 0, -0.042 * s)}),
    ])

    zw_l = {
        "Pelvis": up_rot(11, 9, 13), "Spine": up_rot(26, -9, -11), "Chest": up_rot(12, -5, 0),
        "Head": up_rot(-18, -18, 12), "Jaw": (16, 0, 0),
        "UpperArm_R": limb_R(95, 6, 0), "Forearm_R": limb_R(10, -6, 0), "Hand_R": limb_R(-34, 0, 0),
        "UpperArm_L": limb_L(78, 11, 0), "Forearm_L": limb_L(22, -10, 0), "Hand_L": limb_L(-40, 0, 0),
        "Thigh_L": limb_L(28, 5, 0), "Shin_L": limb_L(-22, 0, 0), "Foot_L": limb_L(12, 0, 0),
        "Thigh_R": limb_R(-15, 8, 0), "Shin_R": limb_R(-12, 0, 0), "Foot_R": limb_R(-18, 0, 0),
    }
    zw_r = {
        "Pelvis": up_rot(13, -11, -11), "Spine": up_rot(29, 10, 13), "Chest": up_rot(13, 6, 0),
        "Head": up_rot(-22, 16, -12), "Jaw": (22, 0, 0),
        "UpperArm_R": limb_R(76, 12, 0), "Forearm_R": limb_R(22, -8, 0), "Hand_R": limb_R(-38, 0, 0),
        "UpperArm_L": limb_L(96, 6, 0), "Forearm_L": limb_L(12, -8, 0), "Hand_L": limb_L(-34, 0, 0),
        "Thigh_R": limb_R(18, 9, 0), "Shin_R": limb_R(-36, 0, 0), "Foot_R": limb_R(-12, 0, 0),
        "Thigh_L": limb_L(-14, 4, 0), "Shin_L": limb_L(-18, 0, 0), "Foot_L": limb_L(-8, 0, 0),
    }
    author_action(arm_obj, "walk", 42, [
        (0,  zw_l, {"Pelvis": ( 0.032 * s, 0, -0.052 * s)}),
        (11, z_ia, {"Pelvis": ( 0.000,     0, -0.012 * s)}),
        (21, zw_r, {"Pelvis": (-0.042 * s, 0, -0.072 * s)}),
        (32, z_ib, {"Pelvis": ( 0.000,     0, -0.022 * s)}),
        (42, zw_l, {"Pelvis": ( 0.032 * s, 0, -0.052 * s)}),
    ])

    za_up = {
        "Spine": up_rot(4, -6, 0), "Head": up_rot(-24, 14, 0), "Jaw": (34, 0, 0),
        "UpperArm_R": limb_R(140, 20, 0), "Forearm_R": limb_R(22, -10, 0),
        "UpperArm_L": limb_L(132, 20, 0), "Forearm_L": limb_L(28, -10, 0),
    }
    za_grasp = {
        "Pelvis": up_rot(18, 0, 0), "Spine": up_rot(40, 4, 8), "Head": up_rot(-12, -12, -6), "Jaw": (36, 0, 0),
        "UpperArm_R": limb_R(56, -16, 0), "Forearm_R": limb_R(18, -14, 0),
        "UpperArm_L": limb_L(52, -16, 0), "Forearm_L": limb_L(20, -14, 0),
        "Thigh_L": limb_L(30, 8, 0), "Shin_L": limb_L(-38, 0, 0),
    }
    author_action(arm_obj, "attack", 30, [
        (0,  z_ia,     {"Pelvis": (0, 0, -0.042 * s)}),
        (10, za_up,    {"Pelvis": (0, 0.06 * s, 0.02 * s)}),
        (16, za_grasp, {"Pelvis": (0, -0.19 * s, -0.10 * s)}),
        (22, za_grasp, {"Pelvis": (0, -0.13 * s, -0.08 * s)}),
        (30, z_ia,     {"Pelvis": (0, 0, -0.042 * s)}),
    ])

    zd_drop = {
        "Root": up_rot(86, 8, -12),
        "Spine": up_rot(14, 8, 0), "Head": up_rot(18, -22, 16), "Jaw": (32, 0, 0),
        "UpperArm_R": limb_R(76, 48, 0), "Forearm_R": limb_R(26, 0, 0),
        "UpperArm_L": limb_L(64, 52, 0), "Forearm_L": limb_L(32, 0, 0),
        "Thigh_L": limb_L(18, 12, 0), "Shin_L": limb_L(-26, 0, 0),
        "Thigh_R": limb_R(10, 14, 0), "Shin_R": limb_R(-18, 0, 0),
    }
    author_action(arm_obj, "death", 48, [
        (0,  z_ia,    {"Root": (0, 0, 0), "Pelvis": (0, 0, -0.042 * s)}),
        (14, {"Pelvis": up_rot(24, 12, 0), "Spine": up_rot(46, 12, 0), "Jaw": (28, 0, 0), "Thigh_L": limb_L(56, 10, 0), "Shin_L": limb_L(-84, 0, 0), "Thigh_R": limb_R(48, 10, 0), "Shin_R": limb_R(-78, 0, 0)}, {"Root": (0, -0.06 * s, 0), "Pelvis": (0, 0, -0.34 * s)}),
        (30, zd_drop, {"Root": (0, -0.38 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
        (48, zd_drop, {"Root": (0, -0.38 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
    ])

    out = NPC_OUT_DIR / "zombie.glb"
    export_glb(out)
    return out


# ==============================================================================
# SHARED FLOATING SPECTRAL RIG & ANIMATOR (Ghost, Restless Ghost, Shade)
# ==============================================================================
def make_spectral_bones(has_chains: bool = False, has_tendrils: bool = False):
    bones = [
        ("Root",        (0.0,  0.00, 0.00), (0.0,  0.00, 0.14), None,         None),
        ("Shroud_Mid",  (0.0,  0.00, 1.06), (0.0,  0.02, 0.68), "Root",       None),
        ("Shroud_Low",  (0.0,  0.02, 0.68), (0.0,  0.06, 0.34), "Shroud_Mid", None),
        ("Shroud_Tail", (0.0,  0.06, 0.34), (0.0,  0.18, 0.12), "Shroud_Low", None),
        ("Chest",       (0.0,  0.00, 1.06), (0.0,  0.00, 1.48), "Shroud_Mid", None),
        ("Head",        (0.0,  0.00, 1.48), (0.0,  0.00, 1.80), "Chest",      None),
        ("Arm_L",       ( 0.22, 0.00, 1.42), ( 0.27, -0.06, 1.12), "Chest",    None),
        ("Forearm_L",   ( 0.27, -0.06, 1.12), ( 0.24, -0.28, 0.96), "Arm_L",   None),
        ("Arm_R",       (-0.22, 0.00, 1.42), (-0.27, -0.06, 1.12), "Chest",    None),
        ("Forearm_R",   (-0.27, -0.06, 1.12), (-0.24, -0.28, 0.96), "Arm_R",   None),
    ]
    if has_chains:
        bones.extend([
            ("Chain_L", ( 0.24, -0.26, 0.96), ( 0.28, -0.14, 0.42), "Forearm_L", None),
            ("Chain_R", (-0.24, -0.26, 0.96), (-0.28, -0.14, 0.42), "Forearm_R", None),
        ])
    if has_tendrils:
        bones.extend([
            ("Tendril_L", ( 0.22, 0.08, 0.68), ( 0.40, 0.24, 0.20), "Shroud_Low", None),
            ("Tendril_R", (-0.22, 0.08, 0.68), (-0.40, 0.24, 0.20), "Shroud_Low", None),
        ])
    return bones


def author_spectral_4_clips(arm_obj, aggressive: bool = False, has_chains: bool = False, has_tendrils: bool = False):
    ex_ia = {}
    ex_ib = {}
    ex_wa = {}
    ex_wb = {}
    if has_chains:
        ex_ia.update({"Chain_L": (10, -8, 0), "Chain_R": (10, 8, 0)})
        ex_ib.update({"Chain_L": (-12, 10, 0), "Chain_R": (-12, -10, 0)})
        ex_wa.update({"Chain_L": (32, -8, 0), "Chain_R": (24, 12, 0)})
        ex_wb.update({"Chain_L": (24, 12, 0), "Chain_R": (32, -8, 0)})
    if has_tendrils:
        ex_ia.update({"Tendril_L": (12, -14, 10), "Tendril_R": (12, 14, -10)})
        ex_ib.update({"Tendril_L": (-10, 14, -12), "Tendril_R": (-10, -14, 12)})
        ex_wa.update({"Tendril_L": (28, -16, 16), "Tendril_R": (22, 10, -10)})
        ex_wb.update({"Tendril_L": (22, 10, -10), "Tendril_R": (28, -16, 16)})

    ia = {
        "Chest": up_rot(4, -2, -4), "Head": up_rot(-3, 2, 5),
        "Arm_L": limb_L(34, 16, 0), "Forearm_L": limb_L(34, -8, 0),
        "Arm_R": limb_R(34, 16, 0), "Forearm_R": limb_R(34, -8, 0),
        "Shroud_Low": (12, 0, -6), "Shroud_Tail": (20, 0, 12),
        **ex_ia,
    }
    ib = {
        "Chest": up_rot(-4, 2, 5), "Head": up_rot(-6, -2, -6),
        "Arm_L": limb_L(48, 22, 0), "Forearm_L": limb_L(24, -4, 0),
        "Arm_R": limb_R(48, 22, 0), "Forearm_R": limb_R(24, -4, 0),
        "Shroud_Low": (-8, 0, 6), "Shroud_Tail": (-14, 0, -14),
        **ex_ib,
    }
    author_action(arm_obj, "idle", 72, [
        (0,  ia, {"Shroud_Mid": (0, 0, -0.045)}),
        (36, ib, {"Shroud_Mid": (0, 0,  0.115)}),
        (72, ia, {"Shroud_Mid": (0, 0, -0.045)}),
    ])

    wa = {
        "Chest": up_rot(16, -3, 6), "Head": up_rot(-12, 0, -4),
        "Arm_L": limb_L(58, 18, 0), "Forearm_L": limb_L(26, -6, 0),
        "Arm_R": limb_R(44, 18, 0), "Forearm_R": limb_R(34, -6, 0),
        "Shroud_Low": (30, 0, 10), "Shroud_Tail": (38, 0, 18),
        **ex_wa,
    }
    wb = {
        "Chest": up_rot(16, 3, -6), "Head": up_rot(-12, 0, 4),
        "Arm_L": limb_L(44, 18, 0), "Forearm_L": limb_L(34, -6, 0),
        "Arm_R": limb_R(58, 18, 0), "Forearm_R": limb_R(26, -6, 0),
        "Shroud_Low": (30, 0, -10), "Shroud_Tail": (38, 0, -18),
        **ex_wb,
    }
    author_action(arm_obj, "walk", 36, [
        (0,  wa, {"Shroud_Mid": (0, 0, 0.035)}),
        (18, wb, {"Shroud_Mid": (0, 0, 0.125)}),
        (36, wa, {"Shroud_Mid": (0, 0, 0.035)}),
    ])

    if aggressive:
        aa = {
            "Chest": up_rot(-18, 0, 0), "Head": up_rot(-18, 0, 0),
            "Arm_L": limb_L(126, 54, 0), "Forearm_L": limb_L(32, -8, 0),
            "Arm_R": limb_R(126, 54, 0), "Forearm_R": limb_R(32, -8, 0),
            "Shroud_Low": (-10, 0, 0), **ex_ib,
        }
        ab = {
            "Chest": up_rot(28, 0, 0), "Head": up_rot(-10, 0, 0),
            "Arm_L": limb_L(74, -36, 0), "Forearm_L": limb_L(20, -16, 0),
            "Arm_R": limb_R(74, -36, 0), "Forearm_R": limb_R(20, -16, 0),
            "Shroud_Low": (38, 0, 0), "Shroud_Tail": (42, 0, 0), **ex_wa,
        }
    else:
        ch_up = {"Chain_L": (92, -16, 0), "Chain_R": (92, 16, 0)} if has_chains else {}
        ch_dn = {"Chain_L": (76, 10, 0), "Chain_R": (76, -10, 0)} if has_chains else {}
        aa = {
            "Chest": up_rot(-14, 0, 0), "Head": up_rot(-16, 0, 0),
            "Arm_L": limb_L(116, 36, 0), "Forearm_L": limb_L(24, 0, 0),
            "Arm_R": limb_R(116, 36, 0), "Forearm_R": limb_R(24, 0, 0),
            **ex_ib, **ch_up,
        }
        ab = {
            "Chest": up_rot(24, 0, 0), "Head": up_rot(-8, 0, 0),
            "Arm_L": limb_L(94, -18, 0), "Forearm_L": limb_L(12, -8, 0),
            "Arm_R": limb_R(94, -18, 0), "Forearm_R": limb_R(12, -8, 0),
            "Shroud_Low": (34, 0, 0), **ex_wa, **ch_dn,
        }
    author_action(arm_obj, "attack", 30, [
        (0,  ia, {"Shroud_Mid": (0, 0, 0)}),
        (10, aa, {"Shroud_Mid": (0, 0.08, 0.14)}),
        (16, ab, {"Shroud_Mid": (0, -0.24, 0.05)}),
        (22, ab, {"Shroud_Mid": (0, -0.16, 0.03)}),
        (30, ia, {"Shroud_Mid": (0, 0, 0)}),
    ])

    dd = {
        "Chest": up_rot(42, 0, 28), "Head": up_rot(22, 0, -16),
        "Arm_L": limb_L(14, 68, 0), "Arm_R": limb_R(14, 68, 0),
        "Shroud_Low": (28, 0, -24), "Shroud_Tail": (36, 0, 32),
    }
    author_action(arm_obj, "death", 42, [
        (0,  ia, {"Shroud_Mid": (0, 0, 0)},     {"Root": (1.0, 1.0, 1.0)}),
        (18, dd, {"Shroud_Mid": (0, 0, -0.42)}, {"Root": (0.84, 0.84, 0.48)}),
        (42, dd, {"Shroud_Mid": (0, 0, -0.78)}, {"Root": (0.62, 0.62, 0.14)}),
    ])


def add_open_cowl_hood(
    mb: HdosMeshBuilder,
    center_z_base: float,
    height: float,
    rx: float,
    ry: float,
    color_out: str,
    color_in: str,
    weights: dict,
    n_arc: int = 13,
    n_rows: int = 7,
    point_back: float = 0.22,
    ao_strength: float = 0.35,
):
    """
    Genuine open-fronted hooded cowl (C-arch wrapping back, sides & overhanging brow,
    leaving the front face aperture WIDE OPEN so shadowed skull & glowing eyes read cleanly!).
    """
    c_out = to_srgb(color_out)
    c_in = to_srgb(color_in)
    thick = 0.022
    grid_out = []
    grid_in = []
    # Sweep rows from lower neck collar (t=0) up over brow apex (t=1)
    for r in range(n_rows):
        t = r / (n_rows - 1)
        z = center_z_base + height * (math.sin(t * math.pi * 0.5) ** 0.88)
        # Crown closes inward toward top apex while jutting forward slightly at brow
        scale_r = 1.0 - 0.62 * (t ** 2.4)
        # Sweep angle around back (+Y = pi/2), leaving front (-Y = -pi/2) open!
        # Lower rows open wider in front; top row closes right over forehead brow
        open_half = math.radians(56.0 * (1.0 - 0.82 * (t ** 1.6)))
        a_start = -math.pi * 0.5 + open_half
        a_end = math.pi * 1.5 - open_half
        row_o = []
        row_i = []
        for k in range(n_arc):
            u = k / (n_arc - 1)
            a = a_start + (a_end - a_start) * u
            ca, sa = math.cos(a), math.sin(a)
            # Back peak pulls out into pointed friar/wraith hood tail
            back_pull = point_back * (max(0.0, sa) ** 1.8) * (t ** 1.2)
            brow_overhang = -0.055 * (max(0.0, -sa) ** 1.2) * (math.sin(t * math.pi))
            ox = ca * rx * scale_r
            oy = sa * ry * scale_r + back_pull + brow_overhang
            # Inner surface inset toward head center
            ix = ox * 0.86
            iy = oy * 0.86 + (0.014 if sa < 0 else -0.012)
            iz = z - thick * (0.65 * t)
            row_o.append(mb._add_vert((ox, oy, z), weights))
            row_i.append(mb._add_vert((ix, iy, iz), weights))
        grid_out.append(row_o)
        grid_in.append(row_i)

    faces = []
    for r in range(n_rows - 1):
        for k in range(n_arc - 1):
            fo = mb._add_face(
                [grid_out[r][k], grid_out[r][k + 1], grid_out[r + 1][k + 1], grid_out[r + 1][k]],
                c_out, ao_strength, True,
            )
            fi = mb._add_face(
                [grid_in[r][k + 1], grid_in[r][k], grid_in[r + 1][k], grid_in[r + 1][k + 1]],
                c_in, ao_strength * 0.5, True,
            )
            if fo:
                faces.append(fo)
            if fi:
                faces.append(fi)
    # Close front hood rim edges (k=0 and k=n_arc-1) & bottom/top seams for crisp thick cloth rim!
    for r in range(n_rows - 1):
        fl = mb._add_face([grid_in[r][0], grid_out[r][0], grid_out[r + 1][0], grid_in[r + 1][0]], c_out, ao_strength, True)
        fr = mb._add_face([grid_out[r][-1], grid_in[r][-1], grid_in[r + 1][-1], grid_out[r + 1][-1]], c_out, ao_strength, True)
        if fl:
            faces.append(fl)
        if fr:
            faces.append(fr)
    for k in range(n_arc - 1):
        fb = mb._add_face([grid_in[0][k], grid_in[0][k + 1], grid_out[0][k + 1], grid_out[0][k]], c_out, ao_strength, False)
        ft = mb._add_face([grid_out[-1][k], grid_out[-1][k + 1], grid_in[-1][k + 1], grid_in[-1][k]], c_out, ao_strength, True)
        if fb:
            faces.append(fb)
        if ft:
            faces.append(ft)
    # Cap crown apex cleanly
    top_c = mb._add_vert((0.0, point_back * 0.72, center_z_base + height + 0.015), weights)
    for k in range(n_arc - 1):
        fc = mb._add_face([grid_out[-1][k], grid_out[-1][k + 1], top_c], c_out, ao_strength, True)
        if fc:
            faces.append(fc)
    mb._ensure_outward(faces, (0.0, 0.02, center_z_base + height * 0.45))


# ==============================================================================
# 3. GHOST (2,000-3,000 tris — Iconic OSRS Floating Spectral Ghost!)
# ==============================================================================
def build_ghost_glb():
    clear_scene()
    arm_obj = create_armature("GhostRig", make_spectral_bones())
    mb_sheet = HdosMeshBuilder("Ghost_Shroud")
    mb_void = HdosMeshBuilder("Ghost_Hollows")

    c_top = "#E4FAFF"
    c_mid = "#ACE8FA"
    c_low = "#6EC4E2"
    c_hem = "#4898BC"
    c_void = "#0B111A"

    # Single seamless ultra-smooth billowing pleated funerary shroud (ZERO double-layer alpha artifacts!)
    shroud_rings = [
        {"c": (0.0,  0.17, 0.32), "rx": 0.39, "ry": 0.32, "n": 32, "w": {"Shroud_Tail": 0.70, "Shroud_Low": 0.30}, "flute_amp": 0.14, "flute_freq": 8, "back_y": 1.28},
        {"c": (0.0,  0.13, 0.44), "rx": 0.37, "ry": 0.30, "n": 32, "w": {"Shroud_Tail": 0.40, "Shroud_Low": 0.60}, "flute_amp": 0.12, "flute_freq": 8, "back_y": 1.24},
        {"c": (0.0,  0.09, 0.56), "rx": 0.35, "ry": 0.27, "n": 32, "w": {"Shroud_Low": 0.85, "Shroud_Tail": 0.15}, "flute_amp": 0.10, "flute_freq": 8, "back_y": 1.18},
        {"c": (0.0,  0.06, 0.70), "rx": 0.32, "ry": 0.24, "n": 32, "w": {"Shroud_Low": 0.70, "Shroud_Mid": 0.30}, "flute_amp": 0.08, "flute_freq": 8, "back_y": 1.12},
        {"c": (0.0,  0.04, 0.84), "rx": 0.29, "ry": 0.21, "n": 32, "w": {"Shroud_Low": 0.35, "Shroud_Mid": 0.65}, "flute_amp": 0.07, "flute_freq": 8},
        {"c": (0.0,  0.02, 0.98), "rx": 0.26, "ry": 0.19, "n": 32, "w": {"Shroud_Mid": 0.75, "Chest": 0.25}, "flute_amp": 0.055, "flute_freq": 8},
        {"c": (0.0,  0.00, 1.12), "rx": 0.25, "ry": 0.18, "n": 32, "w": {"Shroud_Mid": 0.30, "Chest": 0.70}, "flute_amp": 0.045, "flute_freq": 8},
        {"c": (0.0, -0.01, 1.26), "rx": 0.27, "ry": 0.18, "n": 32, "w": {"Chest": 1.0}, "flute_amp": 0.035, "flute_freq": 8},
        {"c": (0.0, -0.01, 1.38), "rx": 0.28, "ry": 0.18, "n": 32, "w": {"Chest": 1.0}, "flute_amp": 0.025, "flute_freq": 8},
        {"c": (0.0,  0.00, 1.46), "rx": 0.22, "ry": 0.17, "n": 32, "w": {"Chest": 0.65, "Head": 0.35}},
        {"c": (0.0,  0.00, 1.52), "rx": 0.165, "ry": 0.160, "n": 32, "w": {"Chest": 0.25, "Head": 0.75}},
        {"c": (0.0, -0.01, 1.60), "rx": 0.154, "ry": 0.164, "n": 32, "w": {"Head": 1.0}, "front_y": 1.08},
        {"c": (0.0, -0.01, 1.68), "rx": 0.150, "ry": 0.160, "n": 32, "w": {"Head": 1.0}, "front_y": 1.08},
        {"c": (0.0,  0.00, 1.76), "rx": 0.132, "ry": 0.142, "n": 32, "w": {"Head": 1.0}},
        {"c": (0.0,  0.01, 1.82), "rx": 0.092, "ry": 0.102, "n": 32, "w": {"Head": 1.0}},
        {"c": (0.0,  0.01, 1.86), "rx": 0.036, "ry": 0.042, "n": 32, "w": {"Head": 1.0}},
    ]
    mb_sheet.add_loft(
        shroud_rings,
        color=c_top,
        ring_colors=[c_hem, c_hem, c_low, c_low, c_low, c_mid, c_mid, c_mid, c_top, c_top, c_top, c_top, c_top, c_top, c_top],
        cap_bottom=False,
        cap_top=True,
        smooth=True,
        ao_strength=0.32,
    )

    # 16 gracefully curved jagged tattered floating hem tongues billowing downward to Z ≈ 0.13m!
    n_tatt = 16
    for ti in range(n_tatt):
        a = (2.0 * math.pi * ti / n_tatt) + 0.15
        ca, sa = math.cos(a), math.sin(a)
        length = 0.19 + (0.09 if sa > 0.2 else 0.03) + 0.06 * ((ti * 7) % 3) / 2.0
        r0 = 0.37 + 0.04 * math.cos(a * 8.0)
        p0 = Vector((ca * r0, 0.17 + sa * r0 * 0.85, 0.34))
        p1 = Vector((ca * (r0 + 0.04), 0.21 + sa * r0 * 0.90 + 0.05, 0.34 - length * 0.55))
        p2 = Vector((ca * (r0 + 0.02), 0.26 + sa * r0 * 0.95 + 0.13, max(0.13, 0.34 - length)))
        wt_top = {"Shroud_Low": 0.50, "Shroud_Tail": 0.50}
        wt_tip = {"Shroud_Tail": 1.0}
        mb_sheet.add_horn(
            [(p0, 0.052, 0.016, wt_top), (p1, 0.036, 0.012, wt_tip), (p2, 0.004, 0.004, wt_tip)],
            color=c_low if ti % 2 == 0 else c_hem,
            tip_color=c_hem,
            n_sides=7,
            smooth=True,
            ao_strength=0.25,
        )

    # Flowing spectral reaching arms with organic billowing sleeves & 5 wispy ghostly fingers!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa = f"Arm_{side}", f"Forearm_{side}"
        mb_sheet.add_limb(
            [
                ((sx * 0.21,  0.00, 1.40), 0.096, 0.094, {"Chest": 0.45, ua: 0.55}),
                ((sx * 0.27, -0.05, 1.14), 0.092, 0.088, {ua: 0.50, fa: 0.50}),
                ((sx * 0.25, -0.24, 0.99), 0.072, 0.066, {fa: 1.0}),
                ((sx * 0.23, -0.35, 0.95), 0.036, 0.030, {fa: 1.0}),
            ],
            color=c_top,
            ring_colors=[c_top, c_mid, c_low],
            n_sides=14,
            smooth=True,
            ao_strength=0.28,
        )
        # Graceful curved trailing sleeve wisp under each forearm
        for s_off, s_len in ((0.0, 0.28), (-0.10, 0.24)):
            p0 = Vector((sx * 0.26, -0.08 + s_off, 1.08 + s_off * 0.5))
            p1 = p0 + Vector((sx * 0.03, 0.07, -s_len * 0.55))
            p2 = p0 + Vector((sx * 0.02, 0.14, -s_len))
            mb_sheet.add_horn(
                [(p0, 0.038, 0.015, {ua: 0.4, fa: 0.6}), (p1, 0.024, 0.010, {fa: 1.0}), (p2, 0.004, 0.004, {fa: 1.0})],
                color=c_mid,
                tip_color=c_hem,
                n_sides=6,
                smooth=True,
                ao_strength=0.22,
            )
        # 5 slender reaching ghostly fingers
        for fi, (fx, fz, flen) in enumerate(((-0.024, 0.010, 0.085), (-0.010, 0.016, 0.098), (0.006, 0.014, 0.095), (0.020, 0.006, 0.080), (-0.028, -0.014, 0.068))):
            fb = Vector((sx * 0.23 + sx * fx, -0.35, 0.95 + fz))
            fm = fb + Vector((sx * fx * 0.4, -flen * 0.55, -0.012))
            ft = fm + Vector((sx * fx * 0.3, -flen * 0.55, -0.024))
            mb_sheet.add_horn(
                [(fb, 0.009, 0.009, {fa: 1.0}), (fm, 0.007, 0.007, {fa: 1.0}), (ft, 0.002, 0.002, {fa: 1.0})],
                color=c_top,
                tip_color=c_low,
                n_sides=6,
                smooth=True,
                ao_strength=0.20,
            )

    # Haunting deeply expressive dark hollow eye sockets & open wailing mouth!
    hw = {"Head": 1.0}
    mb_sheet.add_limb(
        [
            ((-0.082, -0.136, 1.708), 0.016, 0.014, hw),
            ((-0.044, -0.164, 1.726), 0.019, 0.016, hw),
            (( 0.000, -0.156, 1.708), 0.015, 0.013, hw),
            (( 0.044, -0.164, 1.726), 0.019, 0.016, hw),
            (( 0.082, -0.136, 1.708), 0.016, 0.014, hw),
        ],
        color=c_top,
        n_sides=8,
        smooth=True,
        ao_strength=0.32,
    )
    for sx in (-1.0, 1.0):
        mb_void.add_lobe(
            (sx * 0.048, -0.158, 1.668),
            (0.028, 0.024, 0.042),
            c_void,
            hw,
            subdiv=2,
            rot_euler=(0.0, sx * math.radians(12.0), 0.0),
            smooth=True,
            ao_strength=0.05,
        )
    mb_void.add_lobe(
        (0.0, -0.156, 1.564),
        (0.036, 0.025, 0.056),
        c_void,
        hw,
        subdiv=2,
        smooth=True,
        ao_strength=0.05,
    )

    mb_sheet.finalize(make_hdos_material("HDOS_Ghost_Spectral", pbr="spectral", emissive_strength=0.45, alpha=0.76), arm_obj)
    mb_void.finalize(make_hdos_material("HDOS_Ghost_Hollows", pbr="matte"), arm_obj)

    author_spectral_4_clips(arm_obj, aggressive=False)
    out = NPC_OUT_DIR / "ghost.glb"
    export_glb(out)
    return out


# ==============================================================================
# 4. RESTLESS GHOST (2,200-3,200 tris — Lumbridge Hooded Spectral Friar w/ Chains!)
# ==============================================================================
def build_restless_ghost_glb():
    clear_scene()
    arm_obj = create_armature("RestlessGhostRig", make_spectral_bones(has_chains=True))
    mb_robe = HdosMeshBuilder("RestlessGhost_Shroud")
    mb_chain = HdosMeshBuilder("RestlessGhost_Chains")
    mb_glow = HdosMeshBuilder("RestlessGhost_Glow")

    c_top = "#9AF2FF"
    c_mid = "#54C8E2"
    c_deep = "#2C8AA8"
    c_hem = "#1B5E78"
    c_cowl_in = "#0B1B24"
    c_skull_g = "#4CA4BE"
    c_chain = "#5E7B88"
    c_chain_d = "#3D5562"
    c_eye = "#88FCFF"

    hw = {"Head": 1.0}
    cw = {"Chest": 1.0}

    # --- Single Seamless Pleated Ancient Spectral Friar Cassock (pale-cyan glow!) ---
    mb_robe.add_loft(
        [
            {"c": (0.0,  0.14, 0.28), "rx": 0.36, "ry": 0.29, "n": 20, "w": {"Shroud_Tail": 0.65, "Shroud_Low": 0.35}, "flute_amp": 0.11, "flute_freq": 8, "back_y": 1.24},
            {"c": (0.0,  0.09, 0.50), "rx": 0.33, "ry": 0.26, "n": 20, "w": {"Shroud_Low": 0.85, "Shroud_Tail": 0.15}, "flute_amp": 0.08, "flute_freq": 8},
            {"c": (0.0,  0.04, 0.78), "rx": 0.27, "ry": 0.21, "n": 20, "w": {"Shroud_Low": 0.45, "Shroud_Mid": 0.55}, "flute_amp": 0.06, "flute_freq": 8},
            {"c": (0.0,  0.01, 1.04), "rx": 0.21, "ry": 0.17, "n": 20, "w": {"Shroud_Mid": 0.70, "Chest": 0.30}},
            {"c": (0.0,  0.00, 1.24), "rx": 0.28, "ry": 0.20, "n": 20, "w": cw, "flute_amp": 0.05, "flute_freq": 6},
            {"c": (0.0,  0.00, 1.44), "rx": 0.27, "ry": 0.19, "n": 20, "w": cw},
            {"c": (0.0,  0.00, 1.52), "rx": 0.17, "ry": 0.16, "n": 20, "w": {"Chest": 0.5, "Head": 0.5}},
        ],
        color=c_mid,
        ring_colors=[c_hem, c_deep, c_mid, c_mid, c_top, c_top],
        cap_bottom=False,
        cap_top=True,
        smooth=True,
        ao_strength=0.35,
    )
    # Jagged tattered floating lower hem wisps reaching down to Z ≈ 0.12m
    for ti in range(10):
        a = 2.0 * math.pi * ti / 10.0 + 0.2
        ca, sa = math.cos(a), math.sin(a)
        length = 0.16 + 0.06 * ((ti * 5) % 3) / 2.0 + (0.04 if sa > 0 else 0.0)
        p0 = Vector((ca * 0.34, 0.14 + sa * 0.27, 0.30))
        p1 = Vector((ca * 0.36, 0.19 + sa * 0.30, 0.30 - length * 0.55))
        p2 = Vector((ca * 0.34, 0.25 + sa * 0.33, max(0.12, 0.30 - length)))
        mb_robe.add_horn(
            [(p0, 0.048, 0.015, {"Shroud_Low": 0.5, "Shroud_Tail": 0.5}), (p1, 0.032, 0.011, {"Shroud_Tail": 1.0}), (p2, 0.004, 0.004, {"Shroud_Tail": 1.0})],
            color=c_deep,
            tip_color=c_hem,
            n_sides=6,
            smooth=True,
            ao_strength=0.28,
        )

    # Knotted spectral friar rope cincture belt + hanging knotted tassels
    mb_robe.add_ring((0.0, 0.00, 1.04), 0.22, 0.024, color=c_top, major_seg=14, minor_seg=6, weights={"Shroud_Mid": 0.7, "Chest": 0.3})
    for rx_c, rlen in ((-0.07, 0.38), (-0.025, 0.46)):
        mb_robe.add_limb(
            [
                ((rx_c, -0.21, 1.03), 0.016, 0.016, {"Shroud_Mid": 1.0}),
                ((rx_c * 1.1, -0.23, 1.03 - rlen * 0.55), 0.014, 0.014, {"Shroud_Low": 0.8, "Shroud_Mid": 0.2}),
                ((rx_c * 1.2, -0.21, 1.03 - rlen), 0.020, 0.020, {"Shroud_Low": 1.0}),
            ],
            color=c_top,
            n_sides=6,
            smooth=True,
        )

    # --- Genuine OPEN-FRONTED Friar Cowl + Skull-Shadowed Visage + Glowing Cyan Eyes! ---
    add_open_cowl_hood(
        mb_robe, center_z_base=1.48, height=0.39, rx=0.195, ry=0.205,
        color_out=c_top, color_in=c_deep, weights=hw, n_arc=13, n_rows=7, point_back=0.24,
    )
    # Pointed trailing friar hood tail drooping down back
    mb_robe.add_horn(
        [((0.0, 0.20, 1.83), 0.056, 0.044, hw), ((0.0, 0.32, 1.76), 0.036, 0.028, hw), ((0.0, 0.38, 1.62), 0.005, 0.005, hw)],
        color=c_mid,
        tip_color=c_hem,
        n_sides=7,
        smooth=True,
    )
    # Deep shadowed interior cowl void & subtle haunting skull-shadowed visage inside open hood!
    mb_chain.add_lobe((0.0, -0.02, 1.66), (0.125, 0.132, 0.145), c_cowl_in, hw, subdiv=2, smooth=True, ao_strength=0.05)
    # Subtle shadowy spectral brow & cheekbones emerging faintly out of the dark cowl recess
    mb_robe.add_lobe((0.0, -0.082, 1.685), (0.078, 0.072, 0.068), "#26586C", hw, subdiv=2, smooth=True, ao_strength=0.35)
    mb_robe.add_wedge((0.0, -0.105, 1.585), (0.062, 0.048, 0.046), taper_top=(1.1, 0.9), color="#1A3E4E", weights=hw, smooth=True)
    for sx in (-1.0, 1.0):
        mb_chain.add_lobe((sx * 0.036, -0.148, 1.674), (0.024, 0.018, 0.024), c_cowl_in, hw, subdiv=1, smooth=True, ao_strength=0.05)
        mb_glow.add_lobe((sx * 0.036, -0.168, 1.674), (0.015, 0.012, 0.015), c_eye, hw, subdiv=1, smooth=True, ao_strength=0.02)

    # Wide monastic draped sleeves + spectral reaching hands + gravity-draped ghostly chains!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa = f"Arm_{side}", f"Forearm_{side}"
        mb_robe.add_limb(
            [
                ((sx * 0.22,  0.00, 1.42), 0.095, 0.092, {"Chest": 0.4, ua: 0.6}),
                ((sx * 0.27, -0.06, 1.13), 0.105, 0.098, {ua: 0.5, fa: 0.5}),
                ((sx * 0.25, -0.24, 0.97), 0.108, 0.092, {fa: 1.0}),
            ],
            color=c_mid,
            ring_colors=[c_top, c_deep],
            n_sides=10,
            smooth=True,
            ao_strength=0.30,
        )
        # Gaunt spectral hand emerging from wide friar cuff
        mb_robe.add_limb(
            [((sx * 0.25, -0.24, 0.97), 0.034, 0.030, {fa: 1.0}), ((sx * 0.23, -0.35, 0.94), 0.028, 0.024, {fa: 1.0})],
            color=c_top,
            n_sides=8,
            smooth=True,
        )
        for fx in (-0.016, 0.0, 0.016):
            fb = Vector((sx * 0.23 + fx, -0.35, 0.94))
            mb_robe.add_horn([(fb, 0.007, 0.007, {fa: 1.0}), (fb + Vector((0, -0.065, -0.015)), 0.002, 0.002, {fa: 1.0})], color=c_top, tip_color=c_deep, n_sides=5, smooth=True)

        # --- Trailing Ghostly Chains draping naturally downward under gravity from wrist shackles! ---
        ch_w = {f"Chain_{side}": 1.0}
        mb_chain.add_ring(
            (sx * 0.24, -0.27, 0.96),
            0.044,
            0.014,
            color=c_chain,
            major_seg=10,
            minor_seg=6,
            weights={fa: 1.0},
            rot_euler=(math.radians(90.0), 0.0, 0.0),
        )
        # 8 interlocking 3D chain links hanging gracefully straight down & slightly trailing back!
        for li in range(8):
            t = li / 7.0
            cx = sx * (0.24 + 0.025 * math.sin(t * 2.6))
            cy = -0.26 + 0.14 * t + 0.06 * (t * t)
            cz = 0.90 - 0.56 * t
            w_lnk = {fa: 0.70, f"Chain_{side}": 0.30} if li == 0 else ch_w
            rot_l = (math.radians(90.0), 0.0, math.radians(90.0 if li % 2 == 0 else 0.0))
            mb_chain.add_ring(
                (cx, cy, cz),
                0.036,
                0.011,
                color=c_chain if li % 2 == 0 else c_chain_d,
                major_seg=7,
                minor_seg=4,
                weights=w_lnk,
                rot_euler=rot_l,
                smooth=False,
            )

    # Extra spectral chain trailing down from waist shackle
    for li in range(6):
        t = li / 5.0
        cx = 0.06 * math.sin(t * 2.4)
        cy = 0.22 + 0.14 * t
        cz = 0.94 - 0.56 * t
        w_lnk = {"Shroud_Mid": 0.6, "Shroud_Low": 0.4} if li < 2 else ({"Shroud_Low": 0.6, "Shroud_Tail": 0.4} if li < 4 else {"Shroud_Tail": 1.0})
        mb_chain.add_ring(
            (cx, cy, cz),
            0.034,
            0.010,
            color=c_chain if li % 2 == 0 else c_chain_d,
            major_seg=7,
            minor_seg=4,
            weights=w_lnk,
            rot_euler=(math.radians(90.0), 0.0, math.radians(90.0 if li % 2 == 0 else 0.0)),
            smooth=False,
        )

    mb_robe.finalize(make_hdos_material("HDOS_Restless_Shroud", pbr="spectral", emissive_strength=0.45, alpha=0.72), arm_obj)
    mb_chain.finalize(make_hdos_material("HDOS_Restless_Chains", pbr="metal"), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_Restless_Glow", pbr="emissive", emissive_hex=c_eye, emissive_strength=2.2), arm_obj)

    author_spectral_4_clips(arm_obj, aggressive=False, has_chains=True)
    out = NPC_OUT_DIR / "restless_ghost.glb"
    export_glb(out)
    return out


# ==============================================================================
# 5. SHADE (2,200-3,200 tris — Stronghold Pitch-Black Smoky-Obsidian Wraith!)
# ==============================================================================
def build_shade_glb():
    clear_scene()
    arm_obj = create_armature("ShadeRig", make_spectral_bones(has_tendrils=True))
    mb_body = HdosMeshBuilder("Shade_Obsidian")
    mb_wisp = HdosMeshBuilder("Shade_ShadowWisps")
    mb_eyes = HdosMeshBuilder("Shade_VioletEyes")

    c_void = "#060609"
    c_obs = "#121119"
    c_smoke = "#1D1829"
    c_wisp_d = "#130A22"
    c_wisp_l = "#3B1E66"
    c_eye = "#D89EFF"

    hw = {"Head": 1.0}
    cw = {"Chest": 1.0}

    # --- Pitch-Black Smoky-Obsidian Hooded Wraith Body (fluted vertical shadow folds!) ---
    mb_body.add_loft(
        [
            {"c": (0.0,  0.16, 0.36), "rx": 0.27, "ry": 0.21, "n": 24, "w": {"Shroud_Tail": 0.65, "Shroud_Low": 0.35}, "flute_amp": 0.18, "flute_freq": 8},
            {"c": (0.0,  0.11, 0.52), "rx": 0.27, "ry": 0.21, "n": 24, "w": {"Shroud_Low": 0.85, "Shroud_Tail": 0.15}, "flute_amp": 0.14, "flute_freq": 8},
            {"c": (0.0,  0.06, 0.70), "rx": 0.24, "ry": 0.18, "n": 24, "w": {"Shroud_Low": 0.65, "Shroud_Mid": 0.35}, "flute_amp": 0.10, "flute_freq": 8},
            {"c": (0.0,  0.03, 0.88), "rx": 0.21, "ry": 0.16, "n": 24, "w": {"Shroud_Mid": 0.80, "Chest": 0.20}, "flute_amp": 0.08, "flute_freq": 8},
            {"c": (0.0,  0.00, 1.06), "rx": 0.21, "ry": 0.16, "n": 24, "w": {"Shroud_Mid": 0.35, "Chest": 0.65}, "flute_amp": 0.06, "flute_freq": 8},
            {"c": (0.0, -0.02, 1.24), "rx": 0.25, "ry": 0.16, "n": 24, "w": cw, "flute_amp": 0.04, "flute_freq": 8},
            {"c": (0.0, -0.02, 1.38), "rx": 0.29, "ry": 0.18, "n": 24, "w": cw, "keel_front": 0.03},
            {"c": (0.0, -0.01, 1.48), "rx": 0.26, "ry": 0.18, "n": 24, "w": cw},
            {"c": (0.0,  0.00, 1.56), "rx": 0.18, "ry": 0.17, "n": 24, "w": {"Chest": 0.4, "Head": 0.6}},
        ],
        color=c_obs,
        ring_colors=[c_smoke, c_obs, c_obs, c_obs, c_obs, c_obs, c_smoke, c_smoke],
        cap_bottom=False,
        cap_top=True,
        smooth=True,
        ao_strength=0.45,
    )
    # Jagged vertical obsidian tattered cloak drapes layered over upper chest & back (NO white stripes!)
    for sx in (-1.0, 1.0):
        mb_body.add_thick_sheet(
            [
                ((sx * 0.14, -0.08, 1.48), cw),
                ((sx * 0.40,  0.02, 1.54), cw),
                ((sx * 0.44,  0.14, 1.38), cw),
                ((sx * 0.28,  0.16, 1.18), cw),
                ((sx * 0.12,  0.12, 1.28), cw),
            ],
            thickness=0.024,
            normal_hint=(sx * 0.35, 0.3, 0.85),
            color_front=c_obs,
            color_back=c_smoke,
            smooth=False,
        )
        # Jagged obsidian back-shoulder spike horn + swept lower tattered flank wing
        mb_body.add_horn(
            [
                ((sx * 0.22, 0.08, 1.48), 0.042, 0.026, cw),
                ((sx * 0.34, 0.15, 1.62), 0.024, 0.018, cw),
                ((sx * 0.44, 0.22, 1.76), 0.004, 0.004, cw),
            ],
            color=c_obs,
            tip_color=c_smoke,
            n_sides=6,
            smooth=False,
        )
        mb_body.add_horn(
            [
                ((sx * 0.20, -0.06, 1.38), 0.044, 0.016, cw),
                ((sx * 0.26, -0.02, 1.04), 0.032, 0.012, {"Shroud_Mid": 1.0}),
                ((sx * 0.30,  0.08, 0.70), 0.004, 0.004, {"Shroud_Low": 1.0}),
            ],
            color=c_smoke,
            tip_color=c_void,
            n_sides=6,
            smooth=True,
        )

    # --- Genuine OPEN-FRONTED Sharp Wraith Cowl + Pitch-Black Face Void + Blazing Pale-Violet Eyes! ---
    add_open_cowl_hood(
        mb_body, center_z_base=1.50, height=0.42, rx=0.195, ry=0.215,
        color_out=c_obs, color_in=c_void, weights=hw, n_arc=15, n_rows=8, point_back=0.28, ao_strength=0.45,
    )
    # Deep pitch-black void face inside open cowl + blazing slanted pale-violet emissive eyes!
    mb_body.add_lobe((0.0, -0.02, 1.68), (0.128, 0.138, 0.150), c_void, hw, subdiv=2, smooth=True, ao_strength=0.02)
    for sx in (-1.0, 1.0):
        mb_eyes.add_lobe(
            (sx * 0.046, -0.158, 1.692),
            (0.026, 0.014, 0.013),
            c_eye,
            hw,
            subdiv=1,
            rot_euler=(0.0, sx * math.radians(-16.0), sx * math.radians(14.0)),
            smooth=True,
            ao_strength=0.02,
        )
        mb_eyes.add_horn(
            [
                ((sx * 0.062, -0.152, 1.696), 0.008, 0.006, hw),
                ((sx * 0.095, -0.125, 1.720), 0.004, 0.004, hw),
                ((sx * 0.120, -0.090, 1.748), 0.0015, 0.0015, hw),
            ],
            color=c_eye,
            tip_color="#8C48DF",
            n_sides=5,
            smooth=True,
            ao_strength=0.02,
        )

    # Gaunt shadowed arms + ragged dark sleeves + elongated wicked shadow claws!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa = f"Arm_{side}", f"Forearm_{side}"
        mb_body.add_limb(
            [
                ((sx * 0.22,  0.00, 1.42), 0.074, 0.072, {"Chest": 0.4, ua: 0.6}),
                ((sx * 0.27, -0.06, 1.12), 0.062, 0.058, {ua: 0.5, fa: 0.5}),
                ((sx * 0.24, -0.27, 0.96), 0.044, 0.042, {fa: 1.0}),
            ],
            color=c_obs,
            n_sides=10,
            smooth=True,
        )
        # Tattered dark smoky sleeve wisps drooping from forearm
        for s_off, s_len in ((0.0, 0.34), (-0.12, 0.28)):
            p0 = Vector((sx * 0.26, -0.08 + s_off, 1.08 + s_off * 0.6))
            p1 = p0 + Vector((sx * 0.04, 0.08, -s_len * 0.55))
            p2 = p0 + Vector((sx * 0.02, 0.16, -s_len))
            mb_wisp.add_horn(
                [(p0, 0.032, 0.016, {ua: 0.4, fa: 0.6}), (p1, 0.022, 0.012, {fa: 1.0}), (p2, 0.003, 0.003, {fa: 1.0})],
                color=c_wisp_d,
                tip_color=c_wisp_l,
                n_sides=6,
                smooth=True,
                ao_strength=0.20,
            )
        # 5 elongated curved smoky obsidian-violet shadow claws!
        for cx_o, cz_o, clen in ((-0.024, 0.010, 0.145), (-0.010, 0.018, 0.168), (0.005, 0.016, 0.160), (0.020, 0.010, 0.140), (-0.026, -0.012, 0.115)):
            cb = Vector((sx * 0.24 + sx * cx_o, -0.28, 0.96 + cz_o))
            cm = cb + Vector((sx * cx_o * 0.6, -clen * 0.55, -0.010))
            ct = cm + Vector((-sx * 0.015, -clen * 0.50, -0.055))
            mb_body.add_horn(
                [(cb, 0.010, 0.009, {fa: 1.0}), (cm, 0.007, 0.006, {fa: 1.0}), (ct, 0.002, 0.002, {fa: 1.0})],
                color=c_obs,
                tip_color=c_wisp_l,
                n_sides=5,
                smooth=True,
            )

    # --- Wispy Tattered Smoky-Obsidian & Deep Violet Shadow Tendrils (down to Z ≈ 0.14m!) ---
    tendril_specs = [
        ( 0.00,  0.18, 0.46,  0.05, 0.18, -0.17, -0.06, 0.38, -0.32, 0.048, {"Shroud_Low": 0.4, "Shroud_Tail": 0.6}, {"Shroud_Tail": 1.0}),
        ( 0.12,  0.16, 0.50,  0.12, 0.15, -0.19,  0.20, 0.34, -0.36, 0.044, {"Shroud_Low": 0.5, "Tendril_L": 0.5},   {"Tendril_L": 1.0}),
        (-0.12,  0.16, 0.50, -0.12, 0.15, -0.19, -0.20, 0.34, -0.36, 0.044, {"Shroud_Low": 0.5, "Tendril_R": 0.5},   {"Tendril_R": 1.0}),
        ( 0.22,  0.08, 0.54,  0.16, 0.12, -0.20,  0.28, 0.26, -0.39, 0.038, {"Shroud_Low": 0.4, "Tendril_L": 0.6},   {"Tendril_L": 1.0}),
        (-0.22,  0.08, 0.54, -0.16, 0.12, -0.20, -0.28, 0.26, -0.39, 0.038, {"Shroud_Low": 0.4, "Tendril_R": 0.6},   {"Tendril_R": 1.0}),
        ( 0.24, -0.04, 0.50,  0.14, 0.06, -0.18,  0.22, 0.18, -0.34, 0.036, {"Shroud_Low": 0.4, "Tendril_L": 0.6},   {"Tendril_L": 1.0}),
        (-0.24, -0.04, 0.50, -0.14, 0.06, -0.18, -0.22, 0.18, -0.34, 0.036, {"Shroud_Low": 0.4, "Tendril_R": 0.6},   {"Tendril_R": 1.0}),
        ( 0.14, -0.12, 0.44,  0.08, 0.04, -0.15,  0.14, 0.15, -0.29, 0.034, {"Shroud_Low": 0.5, "Shroud_Tail": 0.5}, {"Shroud_Tail": 1.0}),
        (-0.14, -0.12, 0.44, -0.08, 0.04, -0.15, -0.14, 0.15, -0.29, 0.034, {"Shroud_Low": 0.5, "Shroud_Tail": 0.5}, {"Shroud_Tail": 1.0}),
        ( 0.00, -0.16, 0.42,  0.00, 0.02, -0.14,  0.04, 0.13, -0.27, 0.038, {"Shroud_Low": 0.5, "Shroud_Tail": 0.5}, {"Shroud_Tail": 1.0}),
        ( 0.18,  0.16, 1.32,  0.16, 0.18, -0.26,  0.26, 0.36, -0.62, 0.034, {"Chest": 0.5, "Shroud_Mid": 0.5},       {"Tendril_L": 1.0}),
        (-0.18,  0.16, 1.32, -0.16, 0.18, -0.26, -0.26, 0.36, -0.62, 0.034, {"Chest": 0.5, "Shroud_Mid": 0.5},       {"Tendril_R": 1.0}),
        ( 0.07,  0.19, 1.38,  0.06, 0.22, -0.34,  0.10, 0.42, -0.78, 0.036, {"Chest": 0.4, "Shroud_Mid": 0.6},       {"Shroud_Tail": 1.0}),
        (-0.07,  0.19, 1.38, -0.06, 0.22, -0.34, -0.10, 0.42, -0.78, 0.036, {"Chest": 0.4, "Shroud_Mid": 0.6},       {"Shroud_Tail": 1.0}),
        ( 0.24,  0.10, 0.96,  0.22, 0.16, -0.20,  0.34, 0.30, -0.48, 0.030, {"Shroud_Mid": 0.5, "Tendril_L": 0.5},   {"Tendril_L": 1.0}),
        (-0.24,  0.10, 0.96, -0.22, 0.16, -0.20, -0.34, 0.30, -0.48, 0.030, {"Shroud_Mid": 0.5, "Tendril_R": 0.5},   {"Tendril_R": 1.0}),
    ]
    for idx, (x0, y0, z0, dx1, dy1, dz1, dx2, dy2, dz2, rad, wt, wtip) in enumerate(tendril_specs):
        p0 = Vector((x0, y0, z0))
        p1 = p0 + Vector((dx1 * 0.55, dy1 * 0.55, dz1 * 0.55))
        p2 = p0 + Vector((dx1, dy1, dz1))
        p3 = p0 + Vector((dx2, dy2, dz2))
        p3.z = max(0.14, p3.z)
        target_mb = mb_wisp if idx % 2 == 0 or idx >= 10 else mb_body
        target_mb.add_horn(
            [(p0, rad, rad * 0.65, wt), (p1, rad * 0.85, rad * 0.55, wt), (p2, rad * 0.55, rad * 0.38, wtip), (p3, 0.003, 0.003, wtip)],
            color=c_wisp_d if target_mb is mb_wisp else c_obs,
            tip_color=c_wisp_l if target_mb is mb_wisp else c_wisp_d,
            n_sides=8,
            smooth=True,
            ao_strength=0.25,
        )

    mb_body.finalize(make_hdos_material("HDOS_Shade_Obsidian", pbr="chitin"), arm_obj)
    mb_wisp.finalize(make_hdos_material("HDOS_Shade_Wisps", pbr="spectral", emissive_strength=0.18, alpha=0.72), arm_obj)
    mb_eyes.finalize(make_hdos_material("HDOS_Shade_Eyes", pbr="emissive", emissive_hex=c_eye, emissive_strength=2.4), arm_obj)

    author_spectral_4_clips(arm_obj, aggressive=True, has_tendrils=True)
    out = NPC_OUT_DIR / "shade.glb"
    export_glb(out)
    return out


# ==============================================================================
# 6. ANKOU (2,800-4,000 tris — Ivory Skeleton in Glowing Crimson Spectral Aura!)
# ==============================================================================
def build_ankou_glb():
    clear_scene()
    s = 1.06
    sw = 0.22 * s
    hx = 0.105 * s
    hunch = -0.025
    hy = hunch * s
    hy_h = hy * 1.15
    arm_obj = create_armature(
        "AnkouRig",
        make_undead_human_bones(scale=s, shoulder_w=0.22, hip_x=0.105, hunch_y=hunch, has_jaw=True, cape_chain=True),
    )
    mb_bone = HdosMeshBuilder("Ankou_Skeleton")
    mb_aura = HdosMeshBuilder("Ankou_CrimsonAura")
    mb_flame = HdosMeshBuilder("Ankou_FlameEyesClaws")

    c_bone = "#F2EAD6"
    c_bone_d = "#C8BD9F"
    c_cavity = "#180A0C"
    c_aura_core = "#C81420"
    c_aura_deep = "#780A14"
    c_aura_bright = "#FF2A32"
    c_flame = "#FF401E"

    z_head0 = 1.51 * s
    cw = {"Chest": 1.0}
    pw = {"Pelvis": 1.0}
    hw = {"Head": 1.0}

    # 1. Pale Sculpted Ivory Skeleton Core (with flaming eyes & elongated crimson claws!)
    add_sculpted_skull(
        mb_bone, mb_flame, s=s, hy_h=hy_h, z_head0=z_head0,
        c_bone=c_bone, c_bone_d=c_bone_d, c_cavity=c_cavity,
        eye_glow_col=c_flame, flaming_eyes=True, jaw_open_dz=0.008 * s,
    )
    add_sculpted_ribcage_spine_pelvis(
        mb_bone, s=s, hy=hy, sw=sw, c_bone=c_bone, c_bone_d=c_bone_d, n_true_ribs=5,
    )
    add_sculpted_bone_limbs(
        mb_bone, s=s, hy=hy, sw=sw, hx=hx, c_bone=c_bone, c_bone_d=c_bone_d,
        mb_claws=mb_flame, claw_color=c_aura_bright, grip_right=False,
    )

    # 2. Translucent Glowing Crimson-Red Spectral Flesh Aura encasing the ivory skeleton!
    # Anatomically sculpted muscular spectral torso shell (tapered waist, broad pectoral chest!)
    mb_aura.add_loft(
        [
            {"c": (0.0, 0.006 * s, 0.76 * s),         "rx": 0.168 * s, "ry": 0.112 * s, "n": 10, "w": pw},
            {"c": (0.0, 0.004 * s, 0.90 * s),         "rx": 0.172 * s, "ry": 0.116 * s, "n": 10, "w": {"Pelvis": 0.65, "Spine": 0.35}},
            {"c": (0.0, hy * 0.35, 1.04 * s),         "rx": 0.136 * s, "ry": 0.098 * s, "n": 10, "w": {"Spine": 1.0}},
            {"c": (0.0, hy * 0.65, 1.18 * s),         "rx": 0.188 * s, "ry": 0.128 * s, "n": 10, "w": {"Spine": 0.3, "Chest": 0.7}},
            {"c": (0.0, hy * 0.90, 1.34 * s),         "rx": 0.232 * s, "ry": 0.152 * s, "n": 10, "w": cw},
            {"c": (0.0, hy * 1.02, 1.44 * s),         "rx": 0.198 * s, "ry": 0.130 * s, "n": 10, "w": {"Chest": 0.8, "Neck": 0.2}},
            {"c": (0.0, hy * 1.12, 1.53 * s),         "rx": 0.072 * s, "ry": 0.076 * s, "n": 10, "w": {"Neck": 0.6, "Head": 0.4}},
        ],
        color=c_aura_core,
        ring_colors=[c_aura_deep, c_aura_deep, c_aura_core, c_aura_bright, c_aura_core, c_aura_deep],
        cap_bottom=True,
        cap_top=True,
        smooth=True,
        ao_strength=0.25,
    )
    # Jagged Flaming Spectral Crimson Crest sweeping back from the exposed pale ivory skull (NO helmet cap!)
    for fx_h, fz_h, flen_h, frad_h in (
        ( 0.00, 0.22, 0.28, 0.048),
        (-0.06, 0.19, 0.24, 0.038),
        ( 0.06, 0.19, 0.24, 0.038),
        (-0.08, 0.12, 0.18, 0.030),
        ( 0.08, 0.12, 0.18, 0.030),
    ):
        p0 = Vector((fx_h * s, hy_h + 0.065 * s, z_head0 + fz_h * s))
        p1 = p0 + Vector((fx_h * 0.6 * s, 0.09 * s, flen_h * 0.55 * s))
        p2 = p0 + Vector((fx_h * 0.9 * s, 0.17 * s, flen_h * s))
        mb_aura.add_horn(
            [(p0, frad_h * s, frad_h * 0.7 * s, hw), (p1, frad_h * 0.6 * s, frad_h * 0.45 * s, hw), (p2, 0.003 * s, 0.003 * s, hw)],
            color=c_aura_deep,
            tip_color=c_aura_bright,
            n_sides=5,
            smooth=True,
            ao_strength=0.15,
        )

    # Anatomically contoured muscular crimson spectral limb envelopes & curving spectral shoulder flames!
    z_sh, z_elb, z_wri = 1.40 * s, 1.13 * s, 0.88 * s
    z_hip, z_knee, z_ank = 0.86 * s, 0.46 * s, 0.10 * s
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        th, sh, ft = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        # Contoured spectral deltoid + sweeping curved flame lick
        mb_aura.add_lobe(
            (sx * sw, hy, z_sh + 0.012 * s),
            (0.082 * s, 0.078 * s, 0.080 * s),
            c_aura_core,
            {"Chest": 0.45, ua: 0.55},
            subdiv=1,
            smooth=True,
            ao_strength=0.22,
        )
        mb_aura.add_horn(
            [
                ((sx * (sw + 0.02 * s), hy + 0.01 * s, z_sh + 0.05 * s), 0.038 * s, 0.024 * s, {"Chest": 0.4, ua: 0.6}),
                ((sx * (sw + 0.08 * s), hy + 0.06 * s, z_sh + 0.14 * s), 0.024 * s, 0.016 * s, {"Chest": 0.4, ua: 0.6}),
                ((sx * (sw + 0.05 * s), hy + 0.15 * s, z_sh + 0.25 * s), 0.004 * s, 0.004 * s, {"Chest": 0.4, ua: 0.6}),
            ],
            color=c_aura_core,
            tip_color=c_aura_bright,
            n_sides=6,
            smooth=True,
            ao_strength=0.15,
        )
        # Muscular tapered arm aura (bicep bulge -> narrow elbow -> muscular forearm -> narrow wrist!)
        mb_aura.add_limb(
            [
                ((sx * sw, hy, z_sh), 0.068 * s, 0.066 * s, {"Chest": 0.25, ua: 0.75}),
                ((sx * (sw + 0.012 * s), hy + 0.008 * s, z_sh - 0.13 * s), 0.060 * s, 0.060 * s, {ua: 1.0}),
                ((sx * (sw + 0.025 * s), hy + 0.015 * s, z_elb), 0.044 * s, 0.044 * s, {ua: 0.5, fa: 0.5}),
                ((sx * (sw + 0.030 * s), hy, z_elb - 0.10 * s), 0.052 * s, 0.050 * s, {fa: 1.0}),
                ((sx * (sw + 0.035 * s), hy - 0.020 * s, z_wri), 0.036 * s, 0.036 * s, {fa: 0.8, ha: 0.2}),
            ],
            color=c_aura_core,
            ring_colors=[c_aura_core, c_aura_core, c_aura_deep, c_aura_deep],
            n_sides=8,
            smooth=True,
            ao_strength=0.22,
        )
        # Muscular tapered leg aura (quad -> knee pinch -> muscular calf -> tapered ankle!)
        mb_aura.add_limb(
            [
                ((sx * hx, 0.0, z_hip), 0.084 * s, 0.088 * s, {"Pelvis": 0.3, th: 0.7}),
                ((sx * hx, -0.005 * s, 0.66 * s), 0.078 * s, 0.082 * s, {th: 1.0}),
                ((sx * hx, -0.010 * s, z_knee), 0.052 * s, 0.054 * s, {th: 0.5, sh: 0.5}),
                ((sx * hx,  0.006 * s, 0.30 * s), 0.060 * s, 0.064 * s, {sh: 1.0}),
                ((sx * hx,  0.008 * s, z_ank + 0.05 * s), 0.038 * s, 0.040 * s, {sh: 1.0}),
            ],
            color=c_aura_core,
            ring_colors=[c_aura_core, c_aura_core, c_aura_deep, c_aura_deep],
            n_sides=8,
            smooth=True,
            ao_strength=0.22,
        )

    # Tattered glowing crimson spectral back aura mantle streaming behind (weighted across Cape chain!)
    for idx, (ox, length) in enumerate(((-0.14, 0.86), (0.0, 1.02), (0.14, 0.86))):
        p0 = Vector((ox * s, hy + 0.14 * s, 1.42 * s))
        p1 = Vector((ox * 1.15 * s, hy + 0.19 * s, 1.42 * s - length * 0.45 * s))
        p2 = Vector((ox * 1.30 * s, hy + 0.26 * s, 1.42 * s - length * 0.82 * s))
        p3 = Vector((ox * 1.25 * s, hy + 0.32 * s, 1.42 * s - length * s))
        mb_aura.add_horn(
            [
                (p0, 0.068 * s, 0.020 * s, {"Cape_Back": 1.0}),
                (p1, 0.058 * s, 0.018 * s, {"Cape_Back": 0.4, "Cape_Mid": 0.6}),
                (p2, 0.036 * s, 0.014 * s, {"Cape_Mid": 0.4, "Cape_Hem": 0.6}),
                (p3, 0.004 * s, 0.004 * s, {"Cape_Hem": 1.0}),
            ],
            color=c_aura_deep if idx != 1 else c_aura_core,
            tip_color=c_aura_bright,
            n_sides=6,
            smooth=True,
            ao_strength=0.15,
        )

    mb_bone.finalize(make_hdos_material("HDOS_Ankou_Bone", pbr="matte"), arm_obj)
    mb_aura.finalize(
        make_hdos_material("HDOS_Ankou_Aura", pbr="spectral", emissive_hex="#D01420", emissive_strength=0.72, alpha=0.56),
        arm_obj,
    )
    mb_flame.finalize(
        make_hdos_material("HDOS_Ankou_Flame", pbr="emissive", emissive_hex=c_flame, emissive_strength=2.2),
        arm_obj,
    )

    author_humanoid_with_jaw_clips(
        arm_obj, scale=s, attack_style="vampire_claw", hunch_pitch=6.0, jaw_chatter=True, has_cape_chain=True,
    )
    out = NPC_OUT_DIR / "ankou.glb"
    export_glb(out)
    return out


# ==============================================================================
# 7 & 8. ARACHNIDS (Giant Spider & Deadly Red Spider)
# ==============================================================================
def _build_spider_common(
    out_name: str,
    rig_name: str,
    scale: float,
    palette: dict,
    spiny: bool = False,
    dripping_fangs: bool = False,
    aggressive_rear: bool = False,
):
    clear_scene()
    s = scale
    z_body = 0.28 * s

    bones = [
        ("Root",     (0.0,  0.00,      0.00),         (0.0,  0.00,      0.10 * s),    None,      None),
        ("Thorax",   (0.0, -0.06 * s,  z_body),       (0.0, -0.32 * s,  z_body),      "Root",    None),
        ("Abdomen",  (0.0,  0.06 * s,  z_body + 0.02 * s), (0.0, 0.56 * s, z_body + 0.12 * s), "Thorax", None),
        ("Palp_L",   ( 0.11 * s, -0.29 * s, z_body - 0.02 * s), ( 0.18 * s, -0.46 * s, z_body - 0.08 * s), "Thorax", None),
        ("Palp_R",   (-0.11 * s, -0.29 * s, z_body - 0.02 * s), (-0.18 * s, -0.46 * s, z_body - 0.08 * s), "Thorax", None),
    ]

    # 8 articulated multi-segment legs (coxa / femur / patella / tibia / metatarsus / tarsus)
    leg_angles = [
        (-48.0, -0.24 * s, 1.08),  # Front pair (longest, reaches forward!)
        (-18.0, -0.15 * s, 1.02),
        ( 16.0, -0.06 * s, 0.96),
        ( 46.0,  0.03 * s, 1.06),  # Rear pair (long stabilizing legs!)
    ]
    leg_coords = []
    reach_mul = 1.12 if spiny else 1.00
    arch_mul = 1.15 if spiny else 1.00
    for side, sx in (("L", 1.0), ("R", -1.0)):
        for i, (deg, y0, lmul) in enumerate(leg_angles, 1):
            ang = math.radians(deg)
            ca, sa = math.cos(ang), math.sin(ang)
            r_fem = 0.30 * s * lmul * reach_mul
            r_tib = 0.50 * s * lmul * reach_mul
            r_tip = 0.62 * s * lmul * reach_mul
            p_coxa = Vector((sx * 0.14 * s, y0, z_body - 0.01 * s))
            p_knee = Vector((sx * (0.14 * s + ca * r_fem), y0 + sa * r_fem, z_body + 0.27 * s * arch_mul))
            p_mid = Vector((sx * (0.14 * s + ca * r_tib), y0 + sa * r_tib, z_body * 0.62))
            p_tip = Vector((sx * (0.14 * s + ca * r_tip), y0 + sa * r_tip, 0.0))
            u_name, l_name = f"Leg_{side}{i}_U", f"Leg_{side}{i}_L"
            bones.append((u_name, tuple(p_coxa), tuple(p_knee), "Thorax", None))
            bones.append((l_name, tuple(p_knee), tuple(p_tip), u_name, None))
            leg_coords.append((side, i, sx, p_coxa, p_knee, p_mid, p_tip, u_name, l_name))

    arm_obj = create_armature(rig_name, bones)
    mb = HdosMeshBuilder(f"{rig_name}_Chitin")
    mb_glow = HdosMeshBuilder(f"{rig_name}_Glow")

    c_thx = palette["thorax"]
    c_thx_d = palette["thorax_dark"]
    c_abd = palette["abdomen"]
    c_abd_d = palette["abdomen_dark"]
    c_stripe = palette["stripe"]
    c_leg = palette["leg"]
    c_joint = palette["joint"]
    c_fang = palette["fang"]
    c_eye = palette["eye"]

    tw = {"Thorax": 1.0}
    aw = {"Abdomen": 1.0}

    # --- Segmented Cephalothorax (Prosoma Carapace with dorsal ridge & pedicel waist!) ---
    def thx_color(fc, ri, i, n):
        if spiny and fc.z > z_body + 0.08 * s and abs(fc.x) < 0.065 * s:
            return c_stripe
        return c_thx if fc.z > z_body - 0.02 * s else c_thx_d

    mb.add_limb(
        [
            ((0.0,  0.04 * s, z_body),            0.085 * s, 0.068 * s, {"Thorax": 0.5, "Abdomen": 0.5}),
            ((0.0, -0.04 * s, z_body + 0.01 * s), 0.165 * s, 0.125 * s, tw),
            ((0.0, -0.15 * s, z_body + 0.02 * s), 0.198 * s, 0.145 * s, tw),
            ((0.0, -0.26 * s, z_body + 0.01 * s), 0.165 * s, 0.125 * s, tw),
            ((0.0, -0.34 * s, z_body - 0.01 * s), 0.112 * s, 0.090 * s, tw),
            ((0.0, -0.39 * s, z_body - 0.03 * s), 0.056 * s, 0.048 * s, tw),
        ],
        color=c_thx,
        n_sides=18,
        smooth=True,
        color_fn=thx_color,
    )
    # Armored cephalothorax dorsal crest plates
    for cy_p, cw_p, ch_p in ((-0.08, 0.14, 0.045), (-0.19, 0.17, 0.052), (-0.28, 0.13, 0.042)):
        mb.add_armor_plate(
            (0.0, cy_p * s, z_body + 0.125 * s),
            width=cw_p * s,
            height=0.09 * s,
            depth=ch_p * s,
            color=c_stripe if spiny else c_thx_d,
            trim_color=c_thx_d,
            curvature=0.18,
            weights=tw,
            rot_euler=(math.radians(90.0), 0.0, 0.0),
        )

    # --- Bulbous Striped Abdomen (Opisthosoma — 9 rings x 16 sides w/ chevron stripes & spinnerets!) ---
    def abd_stripe_fn(fc, ri, i, n):
        # Iconic arachnid dorsal chevron / hourglass stripes!
        if fc.z < z_body + 0.03 * s:
            return c_abd_d
        y_rel = (fc.y - 0.06 * s) / max(0.01, 0.65 * s)
        x_rel = abs(fc.x) / max(0.01, 0.30 * s)
        chev = y_rel - x_rel * 0.38
        if spiny:
            # Blazing crimson chevron stripes + dorsal hourglass diamond on glossy jet-black!
            if abs(x_rel) < 0.24 and (0.20 < y_rel < 0.78):
                return c_stripe
            if (0.24 < chev < 0.36) or (0.50 < chev < 0.62) or (0.74 < chev < 0.85):
                return c_stripe
            return c_abd
        else:
            # Dark glossy mahogany-brown with warm russet chevron stripes!
            if (0.22 < chev < 0.34) or (0.48 < chev < 0.60) or (0.72 < chev < 0.83):
                return c_stripe
            if abs(x_rel) < 0.16 and fc.z > z_body + 0.22 * s:
                return c_abd_d
            return c_abd

    abd_pts = [
        ((0.0, 0.04 * s, z_body + 0.01 * s), 0.090 * s, 0.075 * s, {"Thorax": 0.45, "Abdomen": 0.55}),
        ((0.0, 0.11 * s, z_body + 0.05 * s), 0.205 * s, 0.165 * s, aw),
        ((0.0, 0.20 * s, z_body + 0.08 * s), 0.270 * s, 0.220 * s, aw),
        ((0.0, 0.30 * s, z_body + 0.11 * s), 0.308 * s, 0.250 * s, aw),
        ((0.0, 0.40 * s, z_body + 0.12 * s), 0.316 * s, 0.256 * s, aw),
        ((0.0, 0.50 * s, z_body + 0.12 * s), 0.292 * s, 0.236 * s, aw),
        ((0.0, 0.60 * s, z_body + 0.10 * s), 0.228 * s, 0.186 * s, aw),
        ((0.0, 0.68 * s, z_body + 0.07 * s), 0.135 * s, 0.112 * s, aw),
        ((0.0, 0.74 * s, z_body + 0.05 * s), 0.046 * s, 0.040 * s, aw),
    ]
    mb.add_limb(abd_pts, color=c_abd, n_sides=20, smooth=True, color_fn=abd_stripe_fn)

    # Twin posterior spinnerets
    for sx in (-1.0, 1.0):
        mb.add_horn(
            [
                ((sx * 0.042 * s, 0.71 * s, z_body + 0.04 * s), 0.024 * s, 0.022 * s, aw),
                ((sx * 0.056 * s, 0.79 * s, z_body + 0.02 * s), 0.014 * s, 0.014 * s, aw),
                ((sx * 0.062 * s, 0.84 * s, z_body + 0.01 * s), 0.004 * s, 0.004 * s, aw),
            ],
            color=c_thx_d,
            tip_color=c_fang,
            n_sides=6,
            smooth=True,
        )

    # Extra jagged crimson-tipped dorsal armor spines for Deadly Red Spider!
    if spiny:
        for sy, sz, sx_s, h_sp in (
            (0.18, 0.26, 0.14, 0.10),
            (0.32, 0.32, 0.19, 0.13),
            (0.46, 0.33, 0.18, 0.12),
            (0.58, 0.28, 0.13, 0.09),
        ):
            for sx in (-1.0, 1.0):
                p0 = Vector((sx * sx_s * s, sy * s, z_body + sz * s))
                p1 = p0 + Vector((sx * 0.05 * s, 0.05 * s, h_sp * 0.55 * s))
                p2 = p0 + Vector((sx * 0.09 * s, 0.11 * s, h_sp * s))
                mb.add_horn(
                    [(p0, 0.024 * s, 0.020 * s, aw), (p1, 0.014 * s, 0.012 * s, aw), (p2, 0.003 * s, 0.003 * s, aw)],
                    color=c_abd,
                    tip_color=c_stripe,
                    n_sides=5,
                    smooth=False,
                )

    # --- Cluster of 8 Gleaming Crimson Spider Eyes (authentic arachnid 2+2+4 eye cluster!) ---
    eye_specs = [
        # (x, y, z, radius)
        (-0.044, -0.365, 0.046, 0.027),  # Anterior Median Eyes (largest!)
        ( 0.044, -0.365, 0.046, 0.027),
        (-0.095, -0.340, 0.036, 0.019),  # Anterior Lateral Eyes
        ( 0.095, -0.340, 0.036, 0.019),
        (-0.034, -0.345, 0.088, 0.017),  # Posterior Median Eyes
        ( 0.034, -0.345, 0.088, 0.017),
        (-0.084, -0.312, 0.078, 0.015),  # Posterior Lateral Eyes
        ( 0.084, -0.312, 0.078, 0.015),
    ]
    for ex, ey, ez, er in eye_specs:
        mb_glow.add_lobe(
            (ex * s, ey * s, z_body + ez * s),
            (er * s, er * s, er * s),
            c_eye,
            tw,
            subdiv=1,
            smooth=True,
            ao_strength=0.02,
        )

    # --- Venomous Fangs (Chelicerae) + Articulated Front Pedipalps! ---
    for side, sx in (("L", 1.0), ("R", -1.0)):
        pw = {f"Palp_{side}": 1.0}
        # Articulated 3-segment sensory pedipalps flanking the fangs
        mb.add_limb(
            [
                ((sx * 0.11 * s, -0.31 * s, z_body - 0.02 * s), 0.026 * s, 0.024 * s, {"Thorax": 0.4, f"Palp_{side}": 0.6}),
                ((sx * 0.18 * s, -0.42 * s, z_body + 0.01 * s), 0.022 * s, 0.020 * s, pw),
                ((sx * 0.14 * s, -0.52 * s, z_body - 0.06 * s), 0.015 * s, 0.014 * s, pw),
                ((sx * 0.10 * s, -0.56 * s, z_body - 0.12 * s), 0.008 * s, 0.008 * s, pw),
            ],
            color=c_leg,
            ring_colors=[c_leg, c_joint, c_leg],
            n_sides=7,
            smooth=True,
        )
        # Muscular chelicera fang pod + curved venomous fang
        mb.add_lobe((sx * 0.056 * s, -0.37 * s, z_body - 0.032 * s), (0.042 * s, 0.048 * s, 0.048 * s), c_thx_d, tw, subdiv=1, smooth=True)
        fang_pts = [
            ((sx * 0.062 * s, -0.40 * s, z_body - 0.055 * s), 0.024 * s, 0.024 * s, tw),
            ((sx * 0.076 * s, -0.47 * s, z_body - 0.105 * s), 0.016 * s, 0.016 * s, tw),
            ((sx * 0.040 * s, -0.49 * s, z_body - 0.175 * s), 0.004 * s, 0.004 * s, tw),
        ]
        mb.add_horn(fang_pts, color=c_fang, tip_color=c_stripe if dripping_fangs else "#100C0C", n_sides=7, smooth=True)
        if dripping_fangs:
            # Blazing crimson venom tip & hanging venom droplet bead!
            mb_glow.add_horn(
                [
                    ((sx * 0.062 * s, -0.48 * s, z_body - 0.128 * s), 0.013 * s, 0.013 * s, tw),
                    ((sx * 0.038 * s, -0.495 * s, z_body - 0.188 * s), 0.003 * s, 0.003 * s, tw),
                ],
                color=c_eye,
                tip_color="#FF5840",
                n_sides=6,
                smooth=True,
                ao_strength=0.02,
            )
            mb_glow.add_lobe(
                (sx * 0.036 * s, -0.496 * s, z_body - 0.210 * s),
                (0.011 * s, 0.011 * s, 0.017 * s),
                c_eye,
                tw,
                subdiv=1,
                smooth=True,
                ao_strength=0.02,
            )

    # --- 8 Fully Articulated Multi-Segment Arachnid Legs (Coxa / Femur / Patella / Tibia / Metatarsus / Tarsus!) ---
    for side, i, sx, p_coxa, p_knee, p_mid, p_tip, un, ln in leg_coords:
        # Coxa hip socket bulb & trochanter joint ring
        mb.add_lobe(p_coxa, (0.046 * s, 0.044 * s, 0.040 * s), c_joint, {"Thorax": 0.45, un: 0.55}, subdiv=1, smooth=True)
        p_troch = p_coxa.lerp(p_knee, 0.18)
        mb.add_lobe(p_troch, (0.036 * s, 0.036 * s, 0.034 * s), c_thx_d, {"Thorax": 0.20, un: 0.80}, subdiv=1, smooth=True)
        # Femur arching up to patella knee
        p_fem_mid = p_coxa.lerp(p_knee, 0.54) + Vector((0.0, 0.0, 0.026 * s))
        mb.add_limb(
            [
                (p_coxa,    0.034 * s, 0.034 * s, {"Thorax": 0.25, un: 0.75}),
                (p_troch,   0.030 * s, 0.030 * s, {un: 1.0}),
                (p_fem_mid, 0.033 * s, 0.033 * s, {un: 1.0}),
                (p_knee,    0.028 * s, 0.028 * s, {un: 0.55, ln: 0.45}),
            ],
            color=c_leg,
            ring_colors=[c_leg, c_leg, c_joint if spiny else c_leg],
            n_sides=10,
            smooth=True,
        )
        # Sculpted Patella Knee Cap joint collar + Metatarsus ankle joint ring
        mb.add_lobe(p_knee, (0.038 * s, 0.038 * s, 0.038 * s), c_stripe if spiny else c_joint, {un: 0.5, ln: 0.5}, subdiv=1, smooth=True)
        mb.add_lobe(p_mid, (0.026 * s, 0.026 * s, 0.026 * s), c_joint, {ln: 1.0}, subdiv=1, smooth=True)
        # Tibia + Metatarsus + Tarsus claw terminating cleanly at Z = 0.0!
        p_tars0 = p_mid.lerp(p_tip, 0.58)
        p_tars0.z = max(0.055 * s, p_tars0.z)
        mb.add_horn(
            [
                (p_knee,  0.028 * s, 0.028 * s, {un: 0.35, ln: 0.65}),
                (p_mid,   0.022 * s, 0.022 * s, {ln: 1.0}),
                (p_tars0, 0.014 * s, 0.014 * s, {ln: 1.0}),
                (p_tip,   0.003 * s, 0.003 * s, {ln: 1.0}),
            ],
            color=c_leg,
            tip_color=c_fang,
            n_sides=10,
            smooth=True,
        )
        # Sharp chitinous leg spines on femur & tibia (signature Deadly Red Spider silhouette!)
        if spiny:
            for sp_base, sp_w, sp_dir in (
                (p_fem_mid, {un: 1.0}, Vector((sx * 0.4, 0.0, 0.9)).normalized()),
                (p_knee,    {un: 0.5, ln: 0.5}, Vector((sx * 0.5, 0.0, 0.85)).normalized()),
                (p_mid,     {ln: 1.0}, Vector((sx * 0.8, 0.0, 0.55)).normalized()),
            ):
                mb.add_horn(
                    [
                        (sp_base, 0.014 * s, 0.012 * s, sp_w),
                        (sp_base + sp_dir * (0.072 * s), 0.0025 * s, 0.0025 * s, sp_w),
                    ],
                    color=c_leg,
                    tip_color=c_stripe,
                    n_sides=5,
                    smooth=False,
                )

    mb.finalize(make_hdos_material(f"HDOS_{rig_name}_Chitin", pbr="chitin"), arm_obj)
    mb_glow.finalize(make_hdos_material(f"HDOS_{rig_name}_Glow", pbr="emissive", emissive_hex=c_eye, emissive_strength=2.0), arm_obj)

    # --- Realistic Alternating Tetrapod Arachnid Animations ---
    sp_i0 = {
        "Thorax": (4, -2, -3), "Abdomen": (-6, 0, -5),
        "Palp_L": (8, 0, -10), "Palp_R": (8, 0, 10),
        "Leg_L1_U": (0, -6, -8), "Leg_R1_U": (0, 6, 8),
        "Leg_L2_U": (0, 6, 6),   "Leg_R2_U": (0, -6, -6),
        "Leg_L3_U": (0, -6, -4), "Leg_R3_U": (0, 6, 4),
        "Leg_L4_U": (0, 6, 6),   "Leg_R4_U": (0, -6, -6),
    }
    sp_i1 = {
        "Thorax": (-8, 3, 4), "Abdomen": (16, 0, 6),
        "Palp_L": (-14, 0, 14), "Palp_R": (-14, 0, -14),
        "Leg_L1_U": (0, 16, 14), "Leg_R1_U": (0, -16, -14),
        "Leg_L2_U": (0, -10, -8), "Leg_R2_U": (0, 10, 8),
        "Leg_L3_U": (0, 10, 8), "Leg_R3_U": (0, -10, -8),
        "Leg_L4_U": (0, -8, -6), "Leg_R4_U": (0, 8, 6),
    }
    author_action(arm_obj, "idle", 54, [
        (0,  sp_i0, {"Thorax": (0, 0, -0.022 * s)}),
        (27, sp_i1, {"Thorax": (0, 0,  0.044 * s)}),
        (54, sp_i0, {"Thorax": (0, 0, -0.022 * s)}),
    ])

    # Authentic alternating arachnid tetrapod scuttle (L1/R2/L3/R4 lift & sweep vs R1/L2/R3/L4!)
    w_a = {"Thorax": (2, 4, 5), "Abdomen": (4, -4, -7), "Palp_L": (-10, 0, 12), "Palp_R": (8, 0, -8)}
    w_b = {"Thorax": (2, -4, -5), "Abdomen": (4, 4, 7), "Palp_L": (8, 0, -8), "Palp_R": (-10, 0, 12)}
    for side, i in (("L", 1), ("R", 2), ("L", 3), ("R", 4)):
        sx = 1.0 if side == "L" else -1.0
        w_a[f"Leg_{side}{i}_U"], w_b[f"Leg_{side}{i}_U"] = (0, sx * 18, sx * 20), (0, -sx * 8, -sx * 16)
        w_a[f"Leg_{side}{i}_L"], w_b[f"Leg_{side}{i}_L"] = (0, -sx * 16, 0), (0, sx * 10, 0)
    for side, i in (("R", 1), ("L", 2), ("R", 3), ("L", 4)):
        sx = 1.0 if side == "L" else -1.0
        w_b[f"Leg_{side}{i}_U"], w_a[f"Leg_{side}{i}_U"] = (0, sx * 18, sx * 20), (0, -sx * 8, -sx * 16)
        w_b[f"Leg_{side}{i}_L"], w_a[f"Leg_{side}{i}_L"] = (0, -sx * 16, 0), (0, sx * 10, 0)
    author_action(arm_obj, "walk", 24, [
        (0,  w_a, {"Thorax": (0, 0,  0.022 * s)}),
        (12, w_b, {"Thorax": (0, 0, -0.015 * s)}),
        (24, w_a, {"Thorax": (0, 0,  0.022 * s)}),
    ])

    # Aggressive Rearing Lunge Attack (higher threat-rearing spread for Deadly Red Spider!)
    rear_deg = -36 if aggressive_rear else -26
    a_rear = {
        "Thorax": (rear_deg, 0, 0), "Abdomen": (18, 0, 0),
        "Palp_L": (-34, 0, 26), "Palp_R": (-34, 0, -26),
        "Leg_L1_U": (-44, 34, 28), "Leg_L1_L": (0, -24, 0),
        "Leg_R1_U": (-44, -34, -28), "Leg_R1_L": (0, 24, 0),
        "Leg_L2_U": (-24, 22, 16), "Leg_R2_U": (-24, -22, -16),
    }
    a_lunge = {
        "Thorax": (20, 0, 0), "Abdomen": (-10, 0, 0),
        "Palp_L": (24, 0, -22), "Palp_R": (24, 0, 22),
        "Leg_L1_U": (24, -12, -26), "Leg_L1_L": (0, 14, 0),
        "Leg_R1_U": (24, 12, 26), "Leg_R1_L": (0, -14, 0),
    }
    author_action(arm_obj, "attack", 27, [
        (0,  sp_i0,   {"Thorax": (0, 0, 0)}),
        (9,  a_rear,  {"Thorax": (0, 0.08 * s, 0.14 * s if aggressive_rear else 0.09 * s)}),
        (15, a_lunge, {"Thorax": (0, -0.26 * s, 0.02 * s)}),
        (20, a_lunge, {"Thorax": (0, -0.18 * s, 0.01 * s)}),
        (27, sp_i0,   {"Thorax": (0, 0, 0)}),
    ])

    d_curl = {"Root": (0, 176, 0), "Abdomen": (24, 0, 0)}
    for side, sx in (("L", 1.0), ("R", -1.0)):
        for i in range(1, 5):
            d_curl[f"Leg_{side}{i}_U"] = (0, -sx * 50, 0)
            d_curl[f"Leg_{side}{i}_L"] = (0, -sx * 58, 0)
    author_action(arm_obj, "death", 45, [
        (0,  sp_i0,  {"Root": (0, 0, 0)}),
        (10, a_rear, {"Root": (0, 0, 0.08 * s)}),
        (28, d_curl, {"Root": (0, 0, 0.42 * s)}),
        (45, d_curl, {"Root": (0, 0, 0.42 * s)}),
    ])

    out = NPC_OUT_DIR / out_name
    export_glb(out)
    return out


def build_giant_spider_glb():
    return _build_spider_common(
        out_name="giant_spider.glb",
        rig_name="GiantSpiderRig",
        scale=1.00,
        palette={
            "thorax": "#3B1E1A",
            "thorax_dark": "#221210",
            "abdomen": "#4F1F18",
            "abdomen_dark": "#24110E",
            "stripe": "#B45C30",
            "leg": "#2A1A17",
            "joint": "#6E3522",
            "fang": "#140F0F",
            "eye": "#FF2020",
        },
        spiny=False,
        dripping_fangs=False,
        aggressive_rear=False,
    )


def build_deadly_red_spider_glb():
    return _build_spider_common(
        out_name="deadly_red_spider.glb",
        rig_name="DeadlyRedSpiderRig",
        scale=1.10,
        palette={
            "thorax": "#151216",
            "thorax_dark": "#0C0A0E",
            "abdomen": "#141014",
            "abdomen_dark": "#0A080C",
            "stripe": "#E61A22",
            "leg": "#161216",
            "joint": "#C81820",
            "fang": "#100B0D",
            "eye": "#FF1E1E",
        },
        spiny=True,
        dripping_fangs=True,
        aggressive_rear=True,
    )


# ==============================================================================
# 9 & 10. SCORPIONS (Desert Scorpion & Dwarven Mine King Scorpion)
# ==============================================================================
def _build_scorpion_common(
    out_name: str,
    rig_name: str,
    scale: float,
    palette: dict,
    is_king: bool = False,
):
    clear_scene()
    s = scale
    z_body = 0.22 * s

    bones = [
        ("Root",     (0.0,  0.00,      0.00),             (0.0,  0.00,      0.10 * s),         None,      None),
        ("Body",     (0.0,  0.00,      z_body),           (0.0, -0.36 * s,  z_body),           "Root",    None),
        ("ClawL_U",  ( 0.15 * s, -0.30 * s, z_body),      ( 0.28 * s, -0.52 * s, z_body + 0.04 * s), "Body",    None),
        ("ClawL_L",  ( 0.28 * s, -0.52 * s, z_body + 0.04 * s), ( 0.19 * s, -0.84 * s, z_body + 0.08 * s), "ClawL_U", None),
        ("ClawR_U",  (-0.15 * s, -0.30 * s, z_body),      (-0.28 * s, -0.52 * s, z_body + 0.04 * s), "Body",    None),
        ("ClawR_L",  (-0.28 * s, -0.52 * s, z_body + 0.04 * s), (-0.19 * s, -0.84 * s, z_body + 0.08 * s), "ClawR_U", None),
        ("Tail_1",   (0.0,  0.32 * s, z_body + 0.02 * s), (0.0,  0.54 * s, z_body + 0.14 * s), "Body",    None),
        ("Tail_2",   (0.0,  0.54 * s, z_body + 0.14 * s), (0.0,  0.64 * s, z_body + 0.34 * s), "Tail_1",  None),
        ("Tail_3",   (0.0,  0.64 * s, z_body + 0.34 * s), (0.0,  0.52 * s, z_body + 0.54 * s), "Tail_2",  None),
        ("Tail_4",   (0.0,  0.52 * s, z_body + 0.54 * s), (0.0,  0.28 * s, z_body + 0.62 * s), "Tail_3",  None),
        ("Tail_5",   (0.0,  0.28 * s, z_body + 0.62 * s), (0.0,  0.02 * s, z_body + 0.54 * s), "Tail_4",  None),
    ]

    # 8 (4 pairs!) articulated arachnid desert walking legs
    leg_specs = []
    for side, sx in (("L", 1.0), ("R", -1.0)):
        for i, (deg, y0, lmul) in enumerate(((-36, -0.18, 0.96), (-10, -0.05, 1.02), (16, 0.08, 1.04), (40, 0.21, 1.00)), 1):
            ang = math.radians(deg)
            ca, sa = math.cos(ang), math.sin(ang)
            p0 = Vector((sx * 0.18 * s, y0 * s, z_body - 0.02 * s))
            pk = Vector((sx * (0.18 + ca * 0.21 * lmul) * s, (y0 + sa * 0.21 * lmul) * s, z_body + 0.13 * s))
            pt = Vector((sx * (0.18 + ca * 0.39 * lmul) * s, (y0 + sa * 0.39 * lmul) * s, 0.0))
            un, ln = f"Leg_{side}{i}_U", f"Leg_{side}{i}_L"
            bones.append((un, tuple(p0), tuple(pk), "Body", None))
            bones.append((ln, tuple(pk), tuple(pt), un, None))
            leg_specs.append((side, i, sx, p0, pk, pt, un, ln))

    arm_obj = create_armature(rig_name, bones)
    mb = HdosMeshBuilder(f"{rig_name}_Chitin")
    mb_glow = HdosMeshBuilder(f"{rig_name}_Glow")
    mb_crown = HdosMeshBuilder(f"{rig_name}_Crown") if is_king else None

    c_main = palette["main"]
    c_dark = palette["dark"]
    c_trim = palette["trim"]
    c_sting = palette["stinger"]
    c_eye = palette["eye"]
    bw = {"Body": 1.0}

    # --- Segmented Armored Carapace (Prosoma + 7 Overlapping Tergite Armor Plates!) ---
    # Underside sternum core
    mb.add_limb(
        [
            ((0.0,  0.34 * s, z_body),          0.11 * s, 0.075 * s, bw),
            ((0.0,  0.14 * s, z_body + 0.01 * s), 0.19 * s, 0.105 * s, bw),
            ((0.0, -0.08 * s, z_body + 0.01 * s), 0.21 * s, 0.115 * s, bw),
            ((0.0, -0.34 * s, z_body - 0.01 * s), 0.15 * s, 0.088 * s, bw),
        ],
        color=c_dark,
        n_sides=10,
        smooth=True,
    )
    # 7 distinct overlapping dorsal armored carapace segments (prosoma + mesosoma tergites!)
    tergite_specs = [
        # (y_center, width, length, z_top, col)
        (-0.28, 0.34, 0.18, 0.105, c_main),
        (-0.15, 0.42, 0.12, 0.122, c_dark),
        (-0.04, 0.45, 0.12, 0.130, c_main),
        ( 0.06, 0.44, 0.11, 0.128, c_dark),
        ( 0.16, 0.39, 0.11, 0.120, c_main),
        ( 0.25, 0.32, 0.10, 0.108, c_dark),
        ( 0.33, 0.24, 0.09, 0.098, c_main),
    ]
    for idx, (ty, tw_p, tl_p, tz_p, tcol) in enumerate(tergite_specs):
        mb.add_armor_plate(
            (0.0, ty * s, z_body + tz_p * s),
            width=tw_p * s,
            height=tl_p * s,
            depth=(0.042 if is_king else 0.032) * s,
            color=tcol,
            trim_color=c_trim,
            curvature=0.22,
            weights=bw,
            rot_euler=(math.radians(92.0), 0.0, 0.0),
        )
        # Dorsal keel ridge / jagged king dorsal spikes & lateral spurs!
        if is_king:
            mb.add_horn(
                [
                    ((0.0, ty * s, z_body + (tz_p + 0.025) * s), 0.036 * s, 0.028 * s, bw),
                    ((0.0, (ty + 0.04) * s, z_body + (tz_p + 0.125) * s), 0.005 * s, 0.005 * s, bw),
                ],
                color=c_main,
                tip_color=c_trim,
                n_sides=5,
                smooth=False,
            )
            if 1 <= idx <= 5:
                for sx in (-1.0, 1.0):
                    p_sp = Vector((sx * tw_p * 0.48 * s, ty * s, z_body + (tz_p - 0.03) * s))
                    mb.add_horn(
                        [(p_sp, 0.020 * s, 0.016 * s, bw), (p_sp + Vector((sx * 0.075 * s, 0.03 * s, 0.02 * s)), 0.003 * s, 0.003 * s, bw)],
                        color=c_dark,
                        tip_color=c_trim,
                        n_sides=5,
                        smooth=False,
                    )
        else:
            mb.add_wedge(
                (0.0, ty * s, z_body + (tz_p + 0.026) * s),
                (0.044 * s, tl_p * 0.78 * s, 0.030 * s),
                taper_top=(0.45, 0.65),
                color=c_trim,
                weights=bw,
                smooth=False,
            )

    # Anterior chelicera jaw-pinchers + gleaming eyes (+ jagged royal crown crest for King Scorpion!)
    for sx in (-1.0, 1.0):
        mb.add_horn(
            [
                ((sx * 0.055 * s, -0.36 * s, z_body - 0.02 * s), 0.024 * s, 0.020 * s, bw),
                ((sx * 0.035 * s, -0.44 * s, z_body - 0.03 * s), 0.005 * s, 0.005 * s, bw),
            ],
            color=c_sting,
            n_sides=5,
            smooth=False,
        )
        # Median + lateral eyes
        mb_glow.add_lobe((sx * 0.042 * s, -0.32 * s, z_body + 0.118 * s), (0.020 * s, 0.018 * s, 0.018 * s), c_eye, bw, subdiv=1, smooth=True, ao_strength=0.02)
        mb_glow.add_lobe((sx * 0.125 * s, -0.33 * s, z_body + 0.082 * s), (0.013 * s, 0.013 * s, 0.013 * s), c_eye, bw, subdiv=1, smooth=True, ao_strength=0.02)

    if is_king and mb_crown is not None:
        # Jagged Royal Obsidian-Crimson-Gold Crown Crest across King Scorpion's brow!
        for cx_d, cy_d, ch_d, tilt_x in ((-0.12, -0.27, 0.11, -0.35), (-0.06, -0.30, 0.15, -0.15), (0.0, -0.31, 0.19, 0.0), (0.06, -0.30, 0.15, 0.15), (0.12, -0.27, 0.11, 0.35)):
            p0 = Vector((cx_d * s, cy_d * s, z_body + 0.11 * s))
            p1 = p0 + Vector((tilt_x * 0.09 * s, 0.03 * s, ch_d * s))
            mb_crown.add_horn(
                [(p0, 0.026 * s, 0.020 * s, bw), (p1, 0.004 * s, 0.004 * s, bw)],
                color="#B8882C",
                tip_color="#F4C84E",
                n_sides=5,
                smooth=False,
            )

    # --- Twin Articulated Serrated Pincer Claws (Pedipalps) ---
    claw_mul = 1.24 if is_king else 1.00
    for side, sx in (("L", 1.0), ("R", -1.0)):
        cu, cl = f"Claw{side}_U", f"Claw{side}_L"
        cw_u = {"Body": 0.25, cu: 0.75}
        cw_l = {cl: 1.0}
        p_c0 = Vector((sx * 0.15 * s, -0.30 * s, z_body))
        p_c1 = Vector((sx * 0.28 * s, -0.52 * s, z_body + 0.04 * s))
        p_c2 = Vector((sx * 0.21 * s, -0.68 * s, z_body + 0.08 * s))
        mb.add_limb(
            [
                (p_c0, 0.046 * s * claw_mul, 0.038 * s * claw_mul, cw_u),
                (p_c1, 0.054 * s * claw_mul, 0.044 * s * claw_mul, {cu: 0.5, cl: 0.5}),
                (p_c2, 0.072 * s * claw_mul, 0.056 * s * claw_mul, cw_l),
            ],
            color=c_main,
            ring_colors=[c_dark, c_main],
            n_sides=10,
            smooth=True,
        )
        # Elbow armor spike
        mb.add_horn(
            [(p_c1, 0.024 * s * claw_mul, 0.020 * s * claw_mul, {cu: 0.5, cl: 0.5}), (p_c1 + Vector((sx * 0.08 * s, -0.02 * s, 0.03 * s)), 0.004 * s, 0.004 * s, {cu: 0.5, cl: 0.5})],
            color=c_trim,
            n_sides=5,
            smooth=False,
        )
        # Massive bulbous armored chela palm (crusher hand)
        mb.add_lobe(
            p_c2 + Vector((-sx * 0.02 * s, -0.05 * s, 0.0)),
            (0.088 * s * claw_mul, 0.118 * s * claw_mul, 0.068 * s * claw_mul),
            c_main,
            cw_l,
            subdiv=2,
            rot_euler=(0.0, 0.0, sx * math.radians(-14.0)),
            smooth=True,
        )
        # Outer fixed curved pincer blade + Inner movable curved pincer blade
        p_out0 = p_c2 + Vector((sx * 0.055 * s * claw_mul, -0.12 * s * claw_mul, 0.0))
        p_out1 = p_out0 + Vector((sx * 0.035 * s * claw_mul, -0.12 * s * claw_mul, 0.006 * s))
        p_out2 = p_out1 + Vector((-sx * 0.068 * s * claw_mul, -0.10 * s * claw_mul, 0.002 * s))
        mb.add_horn(
            [(p_out0, 0.034 * s * claw_mul, 0.028 * s * claw_mul, cw_l), (p_out1, 0.024 * s * claw_mul, 0.020 * s * claw_mul, cw_l), (p_out2, 0.004 * s, 0.004 * s, cw_l)],
            color=c_trim if is_king else c_dark,
            tip_color=c_sting,
            n_sides=7,
            smooth=True,
        )
        p_in0 = p_c2 + Vector((-sx * 0.048 * s * claw_mul, -0.12 * s * claw_mul, -0.005 * s))
        p_in1 = p_in0 + Vector((-sx * 0.045 * s * claw_mul, -0.11 * s * claw_mul, -0.005 * s))
        p_in2 = p_in1 + Vector((sx * 0.052 * s * claw_mul, -0.095 * s * claw_mul, 0.004 * s))
        mb.add_horn(
            [(p_in0, 0.028 * s * claw_mul, 0.024 * s * claw_mul, cw_l), (p_in1, 0.020 * s * claw_mul, 0.017 * s * claw_mul, cw_l), (p_in2, 0.004 * s, 0.004 * s, cw_l)],
            color=c_sting,
            tip_color="#120C0B",
            n_sides=7,
            smooth=True,
        )
        # Saw-tooth inner pincer serrations!
        for ti_t in (0.30, 0.58, 0.84):
            to_pt = p_out0.lerp(p_out1, ti_t) if ti_t < 0.65 else p_out1.lerp(p_out2, (ti_t - 0.5) * 1.5)
            mb.add_horn(
                [(to_pt, 0.011 * s * claw_mul, 0.010 * s * claw_mul, cw_l), (to_pt + Vector((-sx * 0.032 * s * claw_mul, -0.01 * s, 0.0)), 0.002 * s, 0.002 * s, cw_l)],
                color=c_sting,
                n_sides=4,
                smooth=False,
            )

    # --- 5-Segment Arching Armored Venom Tail (Metasoma) + Telson Bulb + Curved Gleaming Stinger! ---
    tail_nodes = [
        ((0.0, 0.32 * s, z_body + 0.02 * s), 0.105 * s, 0.082 * s, {"Body": 0.35, "Tail_1": 0.65}, "Tail_1"),
        ((0.0, 0.54 * s, z_body + 0.14 * s), 0.088 * s, 0.078 * s, {"Tail_1": 0.50, "Tail_2": 0.50}, "Tail_2"),
        ((0.0, 0.64 * s, z_body + 0.34 * s), 0.076 * s, 0.072 * s, {"Tail_2": 0.50, "Tail_3": 0.50}, "Tail_3"),
        ((0.0, 0.52 * s, z_body + 0.54 * s), 0.066 * s, 0.064 * s, {"Tail_3": 0.50, "Tail_4": 0.50}, "Tail_4"),
        ((0.0, 0.28 * s, z_body + 0.62 * s), 0.056 * s, 0.056 * s, {"Tail_4": 0.50, "Tail_5": 0.50}, "Tail_5"),
        ((0.0, 0.14 * s, z_body + 0.60 * s), 0.048 * s, 0.048 * s, {"Tail_5": 1.0}, "Tail_5"),
    ]
    # Sculpt each individual metasoma tail segment with bulbous armored joint rings!
    for seg_i in range(5):
        p0, rx0, ry0, w0, bname = tail_nodes[seg_i]
        p1, rx1, ry1, w1, _ = tail_nodes[seg_i + 1]
        v0, v1 = Vector(p0), Vector(p1)
        vm = v0.lerp(v1, 0.50)
        rxm = 0.5 * (rx0 + rx1) * 1.16
        rym = 0.5 * (ry0 + ry1) * 1.16
        seg_col = c_main if seg_i % 2 == 0 else c_dark
        mb.add_limb(
            [(v0, rx0 * 0.85, ry0 * 0.85, w0), (vm, rxm, rym, {bname: 1.0}), (v1, rx1 * 0.85, ry1 * 0.85, w1)],
            color=seg_col,
            ring_colors=[seg_col, c_trim if is_king else seg_col],
            n_sides=12,
            smooth=True,
        )
        # Paired dorsal tail armor ridge spines on each segment
        out_dir = (vm - Vector((0.0, 0.28 * s, z_body + 0.30 * s))).normalized()
        for sp_x in ((-0.026 * s, 0.026 * s) if is_king else (0.0,)):
            mb.add_horn(
                [(vm + Vector((sp_x, 0.0, 0.0)) + out_dir * (rym * 0.72), 0.022 * s, 0.018 * s, {bname: 1.0}),
                 (vm + Vector((sp_x * 1.3, 0.0, 0.0)) + out_dir * (rym + (0.082 if is_king else 0.036) * s), 0.003 * s, 0.003 * s, {bname: 1.0})],
                color=c_trim,
                n_sides=5,
                smooth=False,
            )

    # Swollen Venom Telson Bulb + Curved Razor Gleaming Stinger!
    t5w = {"Tail_5": 1.0}
    telson_c = Vector((0.0, 0.09 * s, z_body + 0.58 * s))
    mb.add_lobe(telson_c, (0.068 * s, 0.088 * s, 0.066 * s), c_trim if is_king else c_dark, t5w, subdiv=2, smooth=True)
    if is_king:
        mb_glow.add_lobe(telson_c + Vector((0.0, -0.01 * s, 0.048 * s)), (0.032 * s, 0.044 * s, 0.026 * s), c_eye, t5w, subdiv=1, smooth=True, ao_strength=0.05)
    # Curved razor stinger needle arcing forward and down
    sting_pts = [
        ((0.0,  0.03 * s, z_body + 0.57 * s), 0.034 * s, 0.034 * s, t5w),
        ((0.0, -0.06 * s, z_body + 0.54 * s), 0.020 * s, 0.020 * s, t5w),
        ((0.0, -0.14 * s, z_body + 0.45 * s), 0.003 * s, 0.003 * s, t5w),
    ]
    mb.add_horn(sting_pts, color=c_sting, tip_color=c_eye if is_king else "#0A0706", n_sides=8, smooth=True)
    if is_king:
        mb_glow.add_lobe((0.0, -0.145 * s, z_body + 0.435 * s), (0.012 * s, 0.012 * s, 0.018 * s), c_eye, t5w, subdiv=1, smooth=True, ao_strength=0.02)

    # --- 8 Jointed Armored Walking Legs grounded squarely at Z = 0.0! ---
    for side, i, sx, p0, pk, pt, un, ln in leg_specs:
        mb.add_lobe(p0, (0.038 * s, 0.036 * s, 0.034 * s), c_dark, {"Body": 0.4, un: 0.6}, subdiv=1, smooth=True)
        mb.add_limb(
            [(p0, 0.030 * s, 0.030 * s, {"Body": 0.25, un: 0.75}), (pk, 0.026 * s, 0.026 * s, {un: 0.5, ln: 0.5})],
            color=c_main,
            n_sides=10,
            smooth=True,
        )
        mb.add_lobe(pk, (0.032 * s, 0.032 * s, 0.032 * s), c_trim, {un: 0.5, ln: 0.5}, subdiv=1, smooth=True)
        p_tars = pk.lerp(pt, 0.62)
        p_tars.z = max(0.05 * s, p_tars.z)
        mb.add_lobe(p_tars, (0.020 * s, 0.020 * s, 0.020 * s), c_trim, {ln: 1.0}, subdiv=1, smooth=True)
        mb.add_horn(
            [(pk, 0.025 * s, 0.025 * s, {un: 0.35, ln: 0.65}), (p_tars, 0.016 * s, 0.016 * s, {ln: 1.0}), (pt, 0.003 * s, 0.003 * s, {ln: 1.0})],
            color=c_dark,
            tip_color=c_sting,
            n_sides=10,
            smooth=True,
        )

    mb.finalize(make_hdos_material(f"HDOS_{rig_name}_Chitin", pbr="chitin"), arm_obj)
    mb_glow.finalize(make_hdos_material(f"HDOS_{rig_name}_Glow", pbr="emissive", emissive_hex=c_eye, emissive_strength=2.0), arm_obj)
    if mb_crown is not None:
        mb_crown.finalize(make_hdos_material(f"HDOS_{rig_name}_Crown", pbr="gold"), arm_obj)

    # --- Expressive Scorpion 4-Clip Animations (Whipping Stinger Strike & Pincer Snap!) ---
    ia = {
        "Body": (0, 0, 0),
        "Tail_1": (-4, 0, 5), "Tail_2": (6, 0, 6), "Tail_4": (8, 0, -4),
        "ClawL_U": (-6, -8, 12), "ClawL_L": (0, 0, -10),
        "ClawR_U": (-6,  8, -12), "ClawR_L": (0, 0,  10),
    }
    ib = {
        "Body": (-3, 0, 0),
        "Tail_1": (6, 0, -6), "Tail_2": (12, 0, -6), "Tail_4": (16, 0, 6),
        "ClawL_U": (-12, -14, -8), "ClawL_L": (0, 0, 12),
        "ClawR_U": (-12,  14,  8), "ClawR_L": (0, 0, -12),
    }
    author_action(arm_obj, "idle", 54, [
        (0,  ia, {"Body": (0, 0, -0.012 * s)}),
        (27, ib, {"Body": (0, 0,  0.018 * s)}),
        (54, ia, {"Body": (0, 0, -0.012 * s)}),
    ])

    wa = {"Body": (2, 3, 5), "Tail_1": (0, 0, -8), "ClawL_U": (-8, -10, 16), "ClawR_U": (-8, 10, -8)}
    wb = {"Body": (2, -3, -5), "Tail_1": (0, 0, 8), "ClawL_U": (-8, -10, 8), "ClawR_U": (-8, 10, -16)}
    for side, i in (("L", 1), ("R", 2), ("L", 3), ("R", 4)):
        sx = 1.0 if side == "L" else -1.0
        wa[f"Leg_{side}{i}_U"], wb[f"Leg_{side}{i}_U"] = (0, sx * 16, sx * 18), (0, -sx * 8, -sx * 14)
    for side, i in (("R", 1), ("L", 2), ("R", 3), ("L", 4)):
        sx = 1.0 if side == "L" else -1.0
        wb[f"Leg_{side}{i}_U"], wa[f"Leg_{side}{i}_U"] = (0, sx * 16, sx * 18), (0, -sx * 8, -sx * 14)
    author_action(arm_obj, "walk", 24, [
        (0,  wa, {"Body": (0, 0,  0.014 * s)}),
        (12, wb, {"Body": (0, 0, -0.010 * s)}),
        (24, wa, {"Body": (0, 0,  0.014 * s)}),
    ])

    # Whipping Overhead Stinger Strike + Snapping Pincer Clamp!
    a_coil = {
        "Body": (-8, 0, 0),
        "Tail_1": (-16, 0, 0), "Tail_2": (-16, 0, 0), "Tail_3": (-12, 0, 0),
        "ClawL_U": (-12, -16, 22), "ClawL_L": (0, 0, 14),
        "ClawR_U": (-12,  16, -22), "ClawR_L": (0, 0, -14),
    }
    a_whip = {
        "Body": (8, 0, 0),
        "Tail_1": (24, 0, 0), "Tail_2": (20, 0, 0), "Tail_3": (12, 0, 0), "Tail_4": (6, 0, 0), "Tail_5": (4, 0, 0),
        "ClawL_U": (-4, 10, -18), "ClawL_L": (0, 0, -22),
        "ClawR_U": (-4, -10, 18), "ClawR_L": (0, 0,  22),
    }
    author_action(arm_obj, "attack", 27, [
        (0,  ia,     {"Body": (0, 0, 0)}),
        (8,  a_coil, {"Body": (0, 0.08 * s, 0.04 * s)}),
        (14, a_whip, {"Body": (0, -0.18 * s, 0.02 * s)}),
        (19, a_whip, {"Body": (0, -0.12 * s, 0.01 * s)}),
        (27, ia,     {"Body": (0, 0, 0)}),
    ])

    d_flip = {
        "Root": (0, 174, 0),
        "Tail_1": (20, 0, 0), "Tail_2": (26, 0, 0), "Tail_3": (24, 0, 0),
        "ClawL_U": (10, -34, -24), "ClawR_U": (10, 34, 24),
    }
    for side, sx in (("L", 1.0), ("R", -1.0)):
        for i in range(1, 5):
            d_flip[f"Leg_{side}{i}_U"] = (0, -sx * 44, 0)
            d_flip[f"Leg_{side}{i}_L"] = (0, -sx * 52, 0)
    author_action(arm_obj, "death", 45, [
        (0,  ia,     {"Root": (0, 0, 0)}),
        (11, a_coil, {"Root": (0, 0, 0.08 * s)}),
        (28, d_flip, {"Root": (0, 0, 0.30 * s)}),
        (45, d_flip, {"Root": (0, 0, 0.30 * s)}),
    ])

    out = NPC_OUT_DIR / out_name
    export_glb(out)
    return out


def build_scorpion_glb():
    return _build_scorpion_common(
        out_name="scorpion.glb",
        rig_name="ScorpionRig",
        scale=1.00,
        palette={
            "main": "#CA964A",
            "dark": "#94642A",
            "trim": "#6B441B",
            "stinger": "#281910",
            "eye": "#FFAE24",
        },
        is_king=False,
    )


def build_king_scorpion_glb():
    return _build_scorpion_common(
        out_name="king_scorpion.glb",
        rig_name="KingScorpionRig",
        scale=1.24,
        palette={
            "main": "#1E1920",
            "dark": "#110E14",
            "trim": "#C81C24",
            "stinger": "#1A0D10",
            "eye": "#FF2424",
        },
        is_king=True,
    )


# ==============================================================================
# 11. FLESH CRAWLER (2,400-3,400 tris — Stronghold Segmented Multi-Legged Horror!)
# ==============================================================================
def build_flesh_crawler_glb():
    clear_scene()
    bones = [
        ("Root",       (0.0,  0.00, 0.00), (0.0,  0.00, 0.12), None,   None),
        ("Seg1",       (0.0, -0.14, 0.42), (0.0, -0.44, 0.44), "Root", None),
        ("Seg2",       (0.0,  0.14, 0.41), (0.0,  0.42, 0.39), "Seg1", None),
        ("Seg3",       (0.0,  0.42, 0.39), (0.0,  0.70, 0.32), "Seg2", None),
        ("Seg4",       (0.0,  0.70, 0.32), (0.0,  0.94, 0.24), "Seg3", None),
        ("Head",       (0.0, -0.44, 0.44), (0.0, -0.76, 0.40), "Seg1", None),
        ("Mandible_L", ( 0.13, -0.72, 0.38), ( 0.08, -1.04, 0.34), "Head", None),
        ("Mandible_R", (-0.13, -0.72, 0.38), (-0.08, -1.04, 0.34), "Head", None),
    ]
    # 6 scurrying jointed legs (3 pairs: upper + lower leg bones for vivid insectoid scuttle!)
    leg_defs = [
        (1, -0.28, -0.46, "Seg1"),
        (2,  0.08,  0.08, "Seg2"),
        (3,  0.44,  0.60, "Seg3"),
    ]
    leg_coords = []
    for idx, y_in, y_out, seg in leg_defs:
        for side, sx in (("L", 1.0), ("R", -1.0)):
            p0 = Vector((sx * 0.27, y_in, 0.35))
            pk = Vector((sx * 0.52, (y_in + y_out) * 0.50, 0.50))
            pt = Vector((sx * 0.62, y_out, 0.0))
            un, ln = f"Leg_{side}{idx}_U", f"Leg_{side}{idx}_L"
            bones.append((un, tuple(p0), tuple(pk), seg, None))
            bones.append((ln, tuple(pk), tuple(pt), un, None))
            leg_coords.append((side, idx, sx, seg, p0, pk, pt, un, ln))

    arm_obj = create_armature("FleshCrawlerRig", bones)
    mb_flesh = HdosMeshBuilder("FleshCrawler_Flesh")
    mb_chitin = HdosMeshBuilder("FleshCrawler_Chitin")

    c_ochre = "#D0A678"
    c_flesh = "#B87E62"
    c_raw = "#8C4842"
    c_belly = "#DEC29C"
    c_plate = "#582722"
    c_plate_d = "#381816"
    c_rib = "#7C3B30"
    c_mand = "#23191A"
    c_tooth = "#DDD2B8"

    # --- 4 Articulated Pale-Ochre Fleshy Crawler Segments w/ Lateral Breathing Spiracles ---
    seg_specs = [
        (-0.24, 0.44, 0.32, 0.28, 0.24, "Seg1", 0.34),
        ( 0.10, 0.42, 0.35, 0.29, 0.25, "Seg2", 0.37),
        ( 0.44, 0.37, 0.30, 0.27, 0.22, "Seg3", 0.32),
        ( 0.74, 0.30, 0.21, 0.23, 0.16, "Seg4", 0.23),
    ]
    for si, (sy, sz, rx, ry, rz, bname, pw_plate) in enumerate(seg_specs):
        sw_b = {bname: 1.0}
        def _flesh_fn(fc, sz_c=sz):
            if fc.z < sz_c - 0.10:
                return c_belly
            if fc.z > sz_c + 0.10:
                return c_raw
            return c_ochre if (int((fc.y + 1.0) * 16) % 2 == 0) else c_flesh

        mb_flesh.add_lobe((0.0, sy, sz), (rx, ry, rz), c_ochre, sw_b, subdiv=2, smooth=True, color_fn=_flesh_fn)
        # Fleshy lateral flank folds / spiracle pods
        for sx in (-1.0, 1.0):
            mb_flesh.add_lobe((sx * (rx * 0.90), sy, sz - 0.04), (0.065, 0.105, 0.065), c_flesh, sw_b, subdiv=1, smooth=True)
            mb_chitin.add_lobe((sx * (rx * 1.02), sy, sz - 0.04), (0.022, 0.026, 0.022), c_plate_d, sw_b, subdiv=1, smooth=False)

        # Overlapping Ribbed Chitin Back Plate crowning each segment!
        mb_chitin.add_armor_plate(
            (0.0, sy, sz + rz * 0.88),
            width=pw_plate * 1.85,
            height=ry * 1.38,
            depth=0.055,
            color=c_plate if si % 2 == 0 else c_plate_d,
            trim_color=c_rib,
            curvature=0.26,
            weights=sw_b,
            rot_euler=(math.radians(94.0), 0.0, 0.0),
        )
        # Raised transverse chitin dorsal ribs & swept-back dorsal keel spine!
        for r_off in (-0.075, 0.055):
            mb_chitin.add_limb(
                [
                    ((-pw_plate * 0.82, sy + r_off, sz + rz * 0.42), 0.018, 0.018, sw_b),
                    ((-pw_plate * 0.45, sy + r_off, sz + rz * 0.92), 0.022, 0.020, sw_b),
                    (( 0.0,             sy + r_off, sz + rz * 1.04), 0.025, 0.022, sw_b),
                    (( pw_plate * 0.45, sy + r_off, sz + rz * 0.92), 0.022, 0.020, sw_b),
                    (( pw_plate * 0.82, sy + r_off, sz + rz * 0.42), 0.018, 0.018, sw_b),
                ],
                color=c_rib,
                n_sides=6,
                smooth=False,
            )
        # Hooked dorsal spine crest
        mb_chitin.add_horn(
            [
                ((0.0, sy, sz + rz * 0.98), 0.036, 0.028, sw_b),
                ((0.0, sy + 0.08, sz + rz * 1.48), 0.005, 0.005, sw_b),
            ],
            color=c_plate_d,
            tip_color=c_mand,
            n_sides=6,
            smooth=False,
        )

    # Tapered posterior tail stinger/cerci prongs on Seg4
    for sx in (-1.0, 1.0):
        mb_chitin.add_horn(
            [
                ((sx * 0.09, 0.90, 0.28), 0.028, 0.024, {"Seg4": 1.0}),
                ((sx * 0.16, 1.06, 0.24), 0.005, 0.005, {"Seg4": 1.0}),
            ],
            color=c_plate_d,
            tip_color=c_mand,
            n_sides=5,
            smooth=True,
        )

    # --- Grotesque Blind Head, Armored Brow Hood, Gaping Maw & Snapping Pincer Mandibles! ---
    hw = {"Head": 1.0}
    mb_flesh.add_lobe((0.0, -0.58, 0.42), (0.25, 0.23, 0.19), c_ochre, hw, subdiv=2, smooth=True)
    # Sloped dark ribbed chitin cephalic head shield
    mb_chitin.add_armor_plate(
        (0.0, -0.57, 0.56),
        width=0.44,
        height=0.34,
        depth=0.052,
        color=c_plate,
        trim_color=c_rib,
        curvature=0.28,
        weights=hw,
        rot_euler=(math.radians(74.0), 0.0, 0.0),
    )
    # Grotesque fleshy circular blind maw & inner jagged teeth
    mb_flesh.add_ring(
        (0.0, -0.77, 0.37),
        0.095,
        0.036,
        color=c_raw,
        major_seg=12,
        minor_seg=6,
        weights=hw,
        rot_euler=(math.radians(90.0), 0.0, 0.0),
    )
    mb_chitin.add_lobe((0.0, -0.75, 0.37), (0.082, 0.055, 0.072), "#240E10", hw, subdiv=1, smooth=True, ao_strength=0.05)
    for ti_a in range(6):
        ang = 2.0 * math.pi * ti_a / 6.0
        tx = math.cos(ang) * 0.076
        tz = 0.37 + math.sin(ang) * 0.068
        mb_flesh.add_horn(
            [((tx, -0.78, tz), 0.013, 0.013, hw), ((tx * 0.45, -0.83, 0.37 + math.sin(ang) * 0.032), 0.002, 0.002, hw)],
            color=c_tooth,
            n_sides=4,
            smooth=False,
        )
    # Twitching sensory palps + Twin Heavy Curved Serrated Pincer Mandibles!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        mw = {f"Mandible_{side}": 1.0}
        # Sensory antenna/palp above mandible
        mb_flesh.add_horn(
            [
                ((sx * 0.14, -0.70, 0.48), 0.020, 0.018, hw),
                ((sx * 0.24, -0.86, 0.52), 0.013, 0.012, hw),
                ((sx * 0.28, -0.96, 0.46), 0.004, 0.004, hw),
            ],
            color=c_flesh,
            tip_color=c_raw,
            n_sides=6,
            smooth=True,
        )
        # Heavy bold curved pincer mandible blade + inner serration teeth
        p_m0 = Vector((sx * 0.14, -0.70, 0.39))
        p_m1 = Vector((sx * 0.29, -0.89, 0.37))
        p_m2 = Vector((sx * 0.22, -1.07, 0.35))
        p_m3 = Vector((sx * 0.05, -1.14, 0.34))
        mb_chitin.add_horn(
            [
                (p_m0, 0.062, 0.052, {"Head": 0.25, f"Mandible_{side}": 0.75}),
                (p_m1, 0.050, 0.042, mw),
                (p_m2, 0.034, 0.028, mw),
                (p_m3, 0.005, 0.005, mw),
            ],
            color=c_mand,
            tip_color="#120C0C",
            n_sides=8,
            smooth=False,
        )
        for m_pt in (p_m1, p_m2):
            mb_chitin.add_horn(
                [(m_pt, 0.016, 0.014, mw), (m_pt + Vector((-sx * 0.052, -0.016, 0.0)), 0.003, 0.003, mw)],
                color=c_tooth,
                n_sides=4,
                smooth=False,
            )

    # --- 6 Scurrying Jointed Crawler Legs grounded cleanly at Z = 0.0! ---
    for side, idx, sx, seg, p0, pk, pt, un, ln in leg_coords:
        mb_flesh.add_lobe(p0, (0.068, 0.064, 0.060), c_flesh, {seg: 0.4, un: 0.6}, subdiv=1, smooth=True)
        mb_flesh.add_limb(
            [(p0, 0.052, 0.050, {seg: 0.25, un: 0.75}), (pk, 0.042, 0.040, {un: 0.5, ln: 0.5})],
            color=c_ochre,
            ring_colors=[c_flesh],
            n_sides=8,
            smooth=True,
        )
        # Armored chitin knee cap & knee spur
        mb_chitin.add_lobe(pk, (0.048, 0.046, 0.046), c_plate, {un: 0.5, ln: 0.5}, subdiv=1, smooth=True)
        mb_chitin.add_horn(
            [(pk, 0.020, 0.018, {un: 0.5, ln: 0.5}), (pk + Vector((sx * 0.04, 0.0, 0.095)), 0.004, 0.004, {un: 0.5, ln: 0.5})],
            color=c_mand,
            n_sides=5,
            smooth=False,
        )
        # Jointed dark chitin lower leg & sharp claw grounded at Z = 0.0
        p_mid = pk.lerp(pt, 0.56)
        p_mid.z = max(0.18, p_mid.z)
        mb_chitin.add_horn(
            [(pk, 0.040, 0.038, {un: 0.35, ln: 0.65}), (p_mid, 0.028, 0.028, {ln: 1.0}), (pt, 0.004, 0.004, {ln: 1.0})],
            color=c_plate_d,
            tip_color=c_mand,
            n_sides=8,
            smooth=True,
        )

    mb_flesh.finalize(make_hdos_material("HDOS_FleshCrawler_Flesh", pbr="amphibian"), arm_obj)
    mb_chitin.finalize(make_hdos_material("HDOS_FleshCrawler_Chitin", pbr="chitin"), arm_obj)

    # --- Undulating Tripod-Gait Scurrying & Lunging Bite Animations ---
    ia = {"Seg1": (2, 0, -3), "Seg2": (-2, 0, 4), "Seg3": (3, 0, -4), "Head": (-2, 0, 3), "Mandible_L": (0, 0, -10), "Mandible_R": (0, 0, 10)}
    ib = {"Seg1": (-3, 0, 3), "Seg2": (4, 0, -4), "Seg3": (-3, 0, 4), "Head": (4, 0, -3), "Mandible_L": (0, 0, 16), "Mandible_R": (0, 0, -16)}
    author_action(arm_obj, "idle", 54, [
        (0,  ia, {"Seg1": (0, 0, -0.015)}),
        (27, ib, {"Seg1": (0, 0,  0.022)}),
        (54, ia, {"Seg1": (0, 0, -0.015)}),
    ])

    wa = {
        "Seg1": (2, 3, 7), "Seg2": (0, -3, -9), "Seg3": (0, 3, 9), "Seg4": (0, -2, -12),
        "Mandible_L": (0, 0, -12), "Mandible_R": (0, 0, 12),
        "Leg_L1_U": (0, 20, 22), "Leg_L1_L": (0, -18, 0),
        "Leg_R2_U": (0, -20, -22), "Leg_R2_L": (0, 18, 0),
        "Leg_L3_U": (0, 20, 22), "Leg_L3_L": (0, -18, 0),
        "Leg_R1_U": (0, 10, 14), "Leg_L2_U": (0, -10, -14), "Leg_R3_U": (0, 10, 14),
    }
    wb = {
        "Seg1": (2, -3, -7), "Seg2": (0, 3, 9), "Seg3": (0, -3, -9), "Seg4": (0, 2, 12),
        "Mandible_L": (0, 0, 10), "Mandible_R": (0, 0, -10),
        "Leg_R1_U": (0, -20, -22), "Leg_R1_L": (0, 18, 0),
        "Leg_L2_U": (0, 20, 22), "Leg_L2_L": (0, -18, 0),
        "Leg_R3_U": (0, -20, -22), "Leg_R3_L": (0, 18, 0),
        "Leg_L1_U": (0, -10, -14), "Leg_R2_U": (0, 10, 14), "Leg_L3_U": (0, -10, -14),
    }
    author_action(arm_obj, "walk", 24, [
        (0,  wa, {"Seg1": (0, 0,  0.018)}),
        (12, wb, {"Seg1": (0, 0, -0.012)}),
        (24, wa, {"Seg1": (0, 0,  0.018)}),
    ])

    a_rear = {
        "Seg1": (-24, 0, 0), "Seg2": (12, 0, 0), "Head": (-14, 0, 0),
        "Mandible_L": (0, 0, -34), "Mandible_R": (0, 0, 34),
        "Leg_L1_U": (-30, 26, 22), "Leg_R1_U": (-30, -26, -22),
    }
    a_bite = {
        "Seg1": (16, 0, 0), "Seg2": (-8, 0, 0), "Head": (12, 0, 0),
        "Mandible_L": (0, 0, 28), "Mandible_R": (0, 0, -28),
        "Leg_L1_U": (18, -12, -16), "Leg_R1_U": (18, 12, 16),
    }
    author_action(arm_obj, "attack", 27, [
        (0,  ia,     {"Seg1": (0, 0, 0)}),
        (9,  a_rear, {"Seg1": (0, 0.06, 0.16)}),
        (15, a_bite, {"Seg1": (0, -0.24, 0.01)}),
        (20, a_bite, {"Seg1": (0, -0.16, 0.00)}),
        (27, ia,     {"Seg1": (0, 0, 0)}),
    ])

    d_curl = {
        "Root": (0, 174, 0), "Seg2": (22, 0, 0), "Seg3": (28, 0, 0), "Seg4": (30, 0, 0),
        "Mandible_L": (0, 0, 24), "Mandible_R": (0, 0, -24),
    }
    for side, sx in (("L", 1.0), ("R", -1.0)):
        for idx in (1, 2, 3):
            d_curl[f"Leg_{side}{idx}_U"] = (0, -sx * 48, 0)
            d_curl[f"Leg_{side}{idx}_L"] = (0, -sx * 56, 0)
    author_action(arm_obj, "death", 42, [
        (0,  ia,     {"Root": (0, 0, 0)}),
        (10, a_rear, {"Root": (0, 0, 0.08)}),
        (26, d_curl, {"Root": (0, 0, 0.62)}),
        (42, d_curl, {"Root": (0, 0, 0.62)}),
    ])

    out = NPC_OUT_DIR / "flesh_crawler.glb"
    export_glb(out)
    return out


# ==============================================================================
# 12. CATABLEPON (2,800-4,000 tris — Stronghold Armored Bovine-Reptilian Beast!)
# ==============================================================================
def build_catablepon_glb():
    clear_scene()
    bones = [
        ("Root",    (0.0,  0.00, 0.00), (0.0,  0.00, 0.16), None,     None),
        ("Pelvis",  (0.0,  0.22, 0.86), (0.0,  0.00, 0.90), "Root",   None),
        ("Body",    (0.0,  0.00, 0.90), (0.0, -0.46, 0.96), "Pelvis", None),
        ("Neck",    (0.0, -0.46, 0.94), (0.0, -0.74, 0.78), "Body",   None),
        ("Head",    (0.0, -0.74, 0.78), (0.0, -1.12, 0.64), "Neck",   None),
        ("Jaw",     (0.0, -0.82, 0.66), (0.0, -1.10, 0.56), "Head",   None),
        ("Tail_1",  (0.0,  0.60, 0.86), (0.0,  0.88, 0.72), "Pelvis", None),
        ("Tail_2",  (0.0,  0.88, 0.72), (0.0,  1.16, 0.58), "Tail_1", None),
        ("Tail_3",  (0.0,  1.16, 0.58), (0.0,  1.38, 0.54), "Tail_2", None),
        ("Leg_FL",  ( 0.30, -0.38, 0.80), ( 0.29, -0.36, 0.38), "Body",   None),
        ("Shin_FL", ( 0.29, -0.36, 0.38), ( 0.29, -0.40, 0.00), "Leg_FL", None),
        ("Leg_FR",  (-0.30, -0.38, 0.80), (-0.29, -0.36, 0.38), "Body",   None),
        ("Shin_FR", (-0.29, -0.36, 0.38), (-0.29, -0.40, 0.00), "Leg_FR", None),
        ("Leg_BL",  ( 0.28,  0.42, 0.80), ( 0.28,  0.48, 0.38), "Pelvis", None),
        ("Shin_BL", ( 0.28,  0.48, 0.38), ( 0.28,  0.44, 0.00), "Leg_BL", None),
        ("Leg_BR",  (-0.28,  0.42, 0.80), (-0.28,  0.48, 0.38), "Pelvis", None),
        ("Shin_BR", (-0.28,  0.48, 0.38), (-0.28,  0.44, 0.00), "Leg_BR", None),
    ]
    arm_obj = create_armature("CatableponRig", bones)
    mb_scale = HdosMeshBuilder("Catablepon_Scales")
    mb_bone = HdosMeshBuilder("Catablepon_HornsHooves")
    mb_toxic = HdosMeshBuilder("Catablepon_ToxicGlow")

    c_scale = "#48683E"
    c_scale_d = "#304929"
    c_plate = "#243A1F"
    c_belly = "#6A8254"
    c_horn = "#CFC4A8"
    c_horn_d = "#7E725A"
    c_hoof = "#20221E"
    c_toxic = "#AEFF24"

    bw = {"Body": 1.0}
    pw = {"Pelvis": 1.0}
    nw = {"Neck": 1.0}
    hw = {"Head": 1.0}
    jw = {"Jaw": 1.0}

    def scale_mottle(fc, ri, i, n):
        if fc.z < 0.68:
            return c_belly
        if fc.z > 1.15:
            return c_plate
        return c_scale if (math.sin(fc.y * 14.0 + fc.x * 16.0) > -0.2) else c_scale_d

    # --- Hulking Muscular Bovine-Reptilian Torso (deep bull shoulders tapering to reptilian haunches!) ---
    mb_scale.add_limb(
        [
            ((0.0,  0.64, 0.84), 0.24, 0.24, pw),
            ((0.0,  0.42, 0.88), 0.33, 0.32, pw),
            ((0.0,  0.16, 0.90), 0.35, 0.35, {"Pelvis": 0.6, "Body": 0.4}),
            ((0.0, -0.10, 0.96), 0.42, 0.42, bw),
            ((0.0, -0.34, 1.02), 0.44, 0.46, bw),
            ((0.0, -0.52, 0.98), 0.34, 0.36, {"Body": 0.65, "Neck": 0.35}),
        ],
        color=c_scale,
        n_sides=14,
        smooth=True,
        color_fn=scale_mottle,
    )
    # Massive hunched bull shoulder hump & scaly dewlap folds under chest/neck
    mb_scale.add_lobe((0.0, -0.32, 1.24), (0.34, 0.28, 0.22), c_scale_d, bw, subdiv=2, smooth=True)
    mb_scale.add_loft(
        [
            {"c": (0.0, -0.56, 0.58), "rx": 0.14, "ry": 0.12, "n": 10, "w": {"Body": 0.4, "Neck": 0.6}},
            {"c": (0.0, -0.46, 0.72), "rx": 0.20, "ry": 0.16, "n": 10, "w": {"Body": 0.6, "Neck": 0.4}},
            {"c": (0.0, -0.38, 0.86), "rx": 0.26, "ry": 0.18, "n": 10, "w": bw},
        ],
        color=c_belly,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )

    # --- Scaly Emerald-Olive Armored Back Ridge (overlapping dorsal osteoderm plates + curved spines!) ---
    ridge_specs = [
        ( 0.48, 1.12, 0.30, 0.17, 0.09, pw),
        ( 0.28, 1.21, 0.38, 0.19, 0.11, pw),
        ( 0.06, 1.28, 0.44, 0.20, 0.13, {"Pelvis": 0.4, "Body": 0.6}),
        (-0.16, 1.38, 0.50, 0.22, 0.16, bw),
        (-0.38, 1.41, 0.46, 0.21, 0.15, bw),
        (-0.56, 1.24, 0.34, 0.18, 0.11, {"Body": 0.45, "Neck": 0.55}),
    ]
    for py, pz, w_p, l_p, sp_h, rw in ridge_specs:
        mb_scale.add_armor_plate(
            (0.0, py, pz),
            width=w_p,
            height=l_p,
            depth=0.062,
            color=c_plate,
            trim_color=c_scale,
            curvature=0.26,
            weights=rw,
            rot_euler=(math.radians(92.0), 0.0, 0.0),
        )
        # Central bone-tipped curved dorsal crest spine + twin smaller lateral osteoderm studs
        mb_bone.add_horn(
            [((0.0, py, pz + 0.02), 0.036, 0.028, rw), ((0.0, py + 0.09, pz + sp_h), 0.006, 0.006, rw)],
            color=c_plate,
            tip_color=c_horn,
            n_sides=6,
            smooth=False,
        )
        for sx in (-1.0, 1.0):
            mb_scale.add_wedge(
                (sx * w_p * 0.40, py, pz - 0.04),
                (0.055, 0.085, 0.045),
                taper_top=(0.35, 0.45),
                color=c_plate,
                weights=rw,
                smooth=False,
            )

    # --- Heavy Drooping Neck & Lowered Horned Bovine-Reptilian Skull ---
    mb_scale.add_limb(
        [
            ((0.0, -0.46, 0.94), 0.26, 0.28, {"Body": 0.5, "Neck": 0.5}),
            ((0.0, -0.64, 0.84), 0.23, 0.24, nw),
            ((0.0, -0.76, 0.78), 0.21, 0.22, {"Neck": 0.4, "Head": 0.6}),
        ],
        color=c_scale,
        ring_colors=[c_scale, c_scale_d],
        n_sides=12,
        smooth=True,
    )
    # Broad heavy reptilian bull cranium & snout
    mb_scale.add_limb(
        [
            ((0.0, -0.72, 0.80), 0.22, 0.21, hw),
            ((0.0, -0.90, 0.76), 0.21, 0.18, hw),
            ((0.0, -1.06, 0.70), 0.17, 0.13, hw),
            ((0.0, -1.16, 0.67), 0.13, 0.10, hw),
        ],
        color=c_scale_d,
        ring_colors=[c_plate, c_scale_d, c_scale],
        n_sides=12,
        smooth=True,
    )
    # Heavy overhanging armored brow plates, snout bridge & flared dark nostrils
    mb_scale.add_armor_plate(
        (0.0, -0.84, 0.93),
        width=0.38,
        height=0.22,
        depth=0.055,
        color=c_plate,
        trim_color=c_scale,
        curvature=0.20,
        weights=hw,
        rot_euler=(math.radians(74.0), 0.0, 0.0),
    )
    for sx in (-1.0, 1.0):
        # Flared nostrils
        mb_scale.add_lobe((sx * 0.072, -1.16, 0.68), (0.036, 0.028, 0.030), "#182416", hw, subdiv=1, smooth=True)
        # Flared bovine-reptile ears tucked under horns
        mb_scale.add_horn(
            [((sx * 0.19, -0.74, 0.82), 0.038, 0.024, hw), ((sx * 0.30, -0.68, 0.78), 0.012, 0.008, hw)],
            color=c_scale_d,
            n_sides=6,
            smooth=True,
        )
        # Glowing Toxic-Green Emissive Eyes nestled fiercely under armored brow!
        mb_toxic.add_lobe((sx * 0.168, -0.92, 0.83), (0.034, 0.032, 0.030), c_toxic, hw, subdiv=2, smooth=True, ao_strength=0.02)
        # Massive Sweeping Curved Bull Horns (ringed horn ridges curving out, forward & upward!)
        mb_bone.add_horn(
            [
                ((sx * 0.16, -0.76, 0.92), 0.066, 0.064, hw),
                ((sx * 0.34, -0.84, 0.90), 0.054, 0.052, hw),
                ((sx * 0.46, -0.99, 0.94), 0.040, 0.038, hw),
                ((sx * 0.47, -1.16, 1.08), 0.022, 0.022, hw),
                ((sx * 0.43, -1.24, 1.24), 0.005, 0.005, hw),
            ],
            color=c_horn_d,
            tip_color=c_horn,
            n_sides=10,
            smooth=True,
        )
        # Horn base bone ring collars
        mb_bone.add_ring(
            (sx * 0.22, -0.79, 0.91),
            0.060,
            0.015,
            color=c_horn_d,
            major_seg=10,
            minor_seg=5,
            weights=hw,
            rot_euler=(0.0, math.radians(90.0), sx * math.radians(-22.0)),
        )

    # Articulated Lower Jaw + Fangs + Toxic Inner Maw Glow!
    mb_scale.add_limb(
        [
            ((0.0, -0.82, 0.65), 0.15, 0.10, jw),
            ((0.0, -1.02, 0.58), 0.12, 0.08, jw),
            ((0.0, -1.13, 0.56), 0.09, 0.06, jw),
        ],
        color=c_belly,
        n_sides=10,
        smooth=True,
    )
    mb_toxic.add_lobe((0.0, -1.00, 0.64), (0.075, 0.095, 0.038), c_toxic, jw, subdiv=1, smooth=True, ao_strength=0.05)
    for sx in (-1.0, 1.0):
        # Upper & lower tusks/fangs
        mb_bone.add_horn([((sx * 0.085, -1.08, 0.64), 0.016, 0.014, hw), ((sx * 0.090, -1.10, 0.57), 0.003, 0.003, hw)], color=c_horn, n_sides=5, smooth=False)
        mb_bone.add_horn([((sx * 0.075, -1.07, 0.60), 0.014, 0.013, jw), ((sx * 0.082, -1.11, 0.67), 0.003, 0.003, jw)], color=c_horn, n_sides=5, smooth=False)

    # --- Heavy Muscular Barbed Reptilian Tail (Tail_1..Tail_3) ---
    mb_scale.add_limb(
        [
            ((0.0, 0.60, 0.86), 0.135, 0.130, {"Pelvis": 0.4, "Tail_1": 0.6}),
            ((0.0, 0.88, 0.72), 0.095, 0.092, {"Tail_1": 0.5, "Tail_2": 0.5}),
            ((0.0, 1.16, 0.58), 0.062, 0.060, {"Tail_2": 0.5, "Tail_3": 0.5}),
            ((0.0, 1.40, 0.54), 0.034, 0.032, {"Tail_3": 1.0}),
        ],
        color=c_scale_d,
        ring_colors=[c_scale, c_scale_d, c_plate],
        n_sides=10,
        smooth=True,
    )
    # Tail dorsal ridge spines + Spiked Bone Tail Club at tip!
    for ty_t, tz_t, tw_t in ((0.76, 0.86, {"Tail_1": 1.0}), (1.02, 0.72, {"Tail_2": 1.0}), (1.26, 0.61, {"Tail_3": 1.0})):
        mb_bone.add_horn([((0.0, ty_t, tz_t), 0.022, 0.018, tw_t), ((0.0, ty_t + 0.06, tz_t + 0.08), 0.004, 0.004, tw_t)], color=c_plate, tip_color=c_horn, n_sides=5, smooth=False)
    mb_bone.add_lobe((0.0, 1.44, 0.54), (0.072, 0.095, 0.064), c_plate, {"Tail_3": 1.0}, subdiv=1, smooth=False)
    for sx in (-1.0, 1.0):
        mb_bone.add_horn([((sx * 0.05, 1.44, 0.55), 0.022, 0.020, {"Tail_3": 1.0}), ((sx * 0.15, 1.54, 0.58), 0.004, 0.004, {"Tail_3": 1.0})], color=c_horn_d, tip_color=c_horn, n_sides=5, smooth=False)

    # --- 4 Stout Muscular Scaled Legs with Cloven Hooves grounded squarely at Z = 0.0! ---
    for tag, sx, y0, yk, yf, parent_b, x_base in (
        ("FL",  1.0, -0.38, -0.36, -0.40, "Body",   0.30),
        ("FR", -1.0, -0.38, -0.36, -0.40, "Body",   0.30),
        ("BL",  1.0,  0.42,  0.48,  0.44, "Pelvis", 0.28),
        ("BR", -1.0,  0.42,  0.48,  0.44, "Pelvis", 0.28),
    ):
        lu, ls = f"Leg_{tag}", f"Shin_{tag}"
        lx = sx * x_base
        # Muscular tapered upper shoulder / haunch -> athletic knee -> fetlock!
        mb_scale.add_lobe((lx, y0, 0.82), (0.155, 0.175, 0.185), c_scale, {parent_b: 0.45, lu: 0.55}, subdiv=2, smooth=True)
        mb_scale.add_limb(
            [
                ((lx, y0, 0.80), 0.150, 0.165, {parent_b: 0.30, lu: 0.70}),
                ((lx, (y0 + yk) * 0.5, 0.58), 0.118, 0.128, {lu: 1.0}),
                ((lx * 0.96, yk, 0.39), 0.092, 0.098, {lu: 0.50, ls: 0.50}),
                ((lx * 0.96, yf + 0.01, 0.22), 0.072, 0.078, {ls: 1.0}),
                ((lx * 0.96, yf, 0.12), 0.078, 0.084, {ls: 1.0}),
            ],
            color=c_scale,
            ring_colors=[c_scale, c_scale, c_scale_d, c_scale_d],
            n_sides=10,
            smooth=True,
        )
        # Sculpted oval armored knee scale pad
        mb_scale.add_lobe((lx * 0.96, yk - 0.082, 0.39), (0.058, 0.036, 0.062), c_plate, {lu: 0.5, ls: 0.5}, subdiv=1, smooth=True)
        # Cloven obsidian hooves resting squarely at Z = 0.0!
        for hx_off in (-0.040, 0.040):
            mb_bone.add_loft(
                [
                    {"c": (lx * 0.96 + hx_off, yf - 0.025, 0.000), "rx": 0.042, "ry": 0.086, "n": 8, "w": {ls: 1.0}},
                    {"c": (lx * 0.96 + hx_off, yf - 0.015, 0.065), "rx": 0.040, "ry": 0.074, "n": 8, "w": {ls: 1.0}},
                    {"c": (lx * 0.96 + hx_off * 0.6, yf,   0.130), "rx": 0.036, "ry": 0.054, "n": 8, "w": {ls: 1.0}},
                ],
                color=c_hoof,
                cap_bottom=True,
                cap_top=True,
                smooth=False,
            )

    mb_scale.finalize(make_hdos_material("HDOS_Catablepon_Scales", pbr="scales"), arm_obj)
    mb_bone.finalize(make_hdos_material("HDOS_Catablepon_Horns", pbr="chitin"), arm_obj)
    mb_toxic.finalize(make_hdos_material("HDOS_Catablepon_Toxic", pbr="emissive", emissive_hex=c_toxic, emissive_strength=2.1), arm_obj)

    # --- Heavy Bull-Reptile 4-Clip Animations (Headbutt Gore + Toxic Breath Roar!) ---
    ia = {"Body": (2, -1, -2), "Neck": (4, 0, -6), "Head": (-2, 0, -6), "Jaw": (4, 0, 0), "Tail_1": (-6, 0, 14), "Tail_2": (4, 0, 18), "Tail_3": (6, 0, 14)}
    ib = {"Body": (-3, 1, 2), "Neck": (-5, 0, 6), "Head": (-6, 0, 8), "Jaw": (14, 0, 0), "Tail_1": (-8, 0, -14), "Tail_2": (4, 0, -18), "Tail_3": (6, 0, -14)}
    author_action(arm_obj, "idle", 72, [
        (0,  ia, {"Pelvis": (0, 0, -0.016)}),
        (36, ib, {"Pelvis": (0, 0,  0.024)}),
        (72, ia, {"Pelvis": (0, 0, -0.016)}),
    ])

    w1 = {
        "Body": (2, 2, -4), "Neck": (-3, 0, 4), "Head": (2, 0, 4),
        "Leg_FL": quad_leg(26), "Shin_FL": quad_leg(-12),
        "Leg_BR": quad_leg(24), "Shin_BR": quad_leg(-12),
        "Leg_FR": quad_leg(-22), "Shin_FR": quad_leg(-24),
        "Leg_BL": quad_leg(-20), "Shin_BL": quad_leg(-22),
        "Tail_1": (-4, 0, 16), "Tail_2": (4, 0, -14), "Tail_3": (4, 0, 16),
    }
    w2 = {
        "Body": (2, -2, 4), "Neck": (-3, 0, -4), "Head": (2, 0, -4),
        "Leg_FR": quad_leg(26), "Shin_FR": quad_leg(-12),
        "Leg_BL": quad_leg(24), "Shin_BL": quad_leg(-12),
        "Leg_FL": quad_leg(-22), "Shin_FL": quad_leg(-24),
        "Leg_BR": quad_leg(-20), "Shin_BR": quad_leg(-22),
        "Tail_1": (-4, 0, -16), "Tail_2": (4, 0, 14), "Tail_3": (4, 0, -16),
    }
    author_action(arm_obj, "walk", 40, [
        (0,  w1, {"Pelvis": (0, 0, -0.022)}),
        (10, ib, {"Pelvis": (0, 0,  0.024)}),
        (20, w2, {"Pelvis": (0, 0, -0.022)}),
        (30, ia, {"Pelvis": (0, 0,  0.024)}),
        (40, w1, {"Pelvis": (0, 0, -0.022)}),
    ])

    # Ferocious Horn-Lowered Headbutt Gore -> Wide Toxic-Breath Roar!
    a_low = {
        "Body": (12, 0, 0), "Neck": (32, 0, 0), "Head": (32, 0, 0), "Jaw": (6, 0, 0),
        "Leg_FL": quad_leg(-18), "Leg_FR": quad_leg(-18),
        "Leg_BL": quad_leg(18), "Leg_BR": quad_leg(18),
        "Tail_1": (16, 0, 0),
    }
    a_gore_roar = {
        "Body": (-12, 0, 0), "Neck": (-28, 0, 0), "Head": (-26, 0, 0), "Jaw": (42, 0, 0),
        "Leg_FL": quad_leg(28), "Leg_FR": quad_leg(28),
        "Tail_1": (-16, 0, 14), "Tail_2": (-10, 0, -14),
    }
    author_action(arm_obj, "attack", 33, [
        (0,  ia,          {"Pelvis": (0, 0, 0)}),
        (10, a_low,       {"Pelvis": (0, 0.10, -0.09)}),
        (17, a_gore_roar, {"Pelvis": (0, -0.22, 0.06)}),
        (24, a_gore_roar, {"Pelvis": (0, -0.15, 0.04)}),
        (33, ia,          {"Pelvis": (0, 0, 0)}),
    ])

    d_fall = {
        "Root": (0, 86, 4), "Neck": (16, 12, 12), "Head": (18, 10, 16), "Jaw": (26, 0, 0),
        "Leg_FL": quad_leg(22, -16), "Shin_FL": quad_leg(-34),
        "Leg_FR": quad_leg(-14, 16), "Shin_FR": quad_leg(-24),
        "Leg_BL": quad_leg(18, -12), "Shin_BL": quad_leg(-30),
        "Leg_BR": quad_leg(-16, 12), "Shin_BR": quad_leg(-22),
    }
    author_action(arm_obj, "death", 48, [
        (0,  ia,     {"Root": (0, 0, 0)}),
        (14, {"Root": (0, 32, 0), "Neck": (-16, 0, 0), "Jaw": (28, 0, 0)}, {"Root": (0, 0, 0.02)}),
        (32, d_fall, {"Root": (0.30, 0, 0.18)}),
        (48, d_fall, {"Root": (0.30, 0, 0.18)}),
    ])

    out = NPC_OUT_DIR / "catablepon.glb"
    export_glb(out)
    return out


# ==============================================================================
# 13. GIANT RAT (2,200-3,200 tris — Snarling Bristled Swamp/Sewer Rodent, minY=0!)
# ==============================================================================
def build_giant_rat_glb():
    clear_scene()
    bones = [
        ("Root",    (0.0,  0.00, 0.00), (0.0,  0.00, 0.10), None,      None),
        ("Body",    (0.0,  0.10, 0.26), (0.0, -0.22, 0.25), "Root",    None),
        ("Head",    (0.0, -0.24, 0.25), (0.0, -0.56, 0.19), "Body",    None),
        ("Jaw",     (0.0, -0.34, 0.20), (0.0, -0.52, 0.15), "Head",    None),
        ("Tail_1",  (0.0,  0.34, 0.20), (0.0,  0.58, 0.12), "Body",    None),
        ("Tail_2",  (0.0,  0.58, 0.12), (0.0,  0.84, 0.08), "Tail_1",  None),
        ("Tail_3",  (0.0,  0.84, 0.08), (0.0,  1.08, 0.14), "Tail_2",  None),
        ("LegFL_U", ( 0.13, -0.18, 0.21), ( 0.15, -0.19, 0.10), "Body",    None),
        ("LegFL_L", ( 0.15, -0.19, 0.10), ( 0.15, -0.23, 0.00), "LegFL_U", None),
        ("LegFR_U", (-0.13, -0.18, 0.21), (-0.15, -0.19, 0.10), "Body",    None),
        ("LegFR_L", (-0.15, -0.19, 0.10), (-0.15, -0.23, 0.00), "LegFR_U", None),
        ("LegBL_U", ( 0.16,  0.20, 0.23), ( 0.18,  0.26, 0.11), "Body",    None),
        ("LegBL_L", ( 0.18,  0.26, 0.11), ( 0.17,  0.20, 0.00), "LegBL_U", None),
        ("LegBR_U", (-0.16,  0.20, 0.23), (-0.18,  0.26, 0.11), "Body",    None),
        ("LegBR_L", (-0.18,  0.26, 0.11), (-0.17,  0.20, 0.00), "LegBR_U", None),
    ]
    arm_obj = create_armature("GiantRatRig", bones)
    mb_fur = HdosMeshBuilder("GiantRat_Fur")
    mb_skin = HdosMeshBuilder("GiantRat_PinkSkin")
    mb_eye = HdosMeshBuilder("GiantRat_Eyes")

    c_fur = "#5F5044"
    c_fur_d = "#41362E"
    c_fur_m = "#4E4339"
    c_belly = "#7D6F60"
    c_pink = "#D49096"
    c_pink_d = "#B06D74"
    c_ear_in = "#9C545D"
    c_tooth = "#F2EED6"
    c_whisk = "#CFC8BC"
    c_eye = "#E01E1E"

    bw = {"Body": 1.0}
    hw = {"Head": 1.0}
    jw = {"Jaw": 1.0}

    def fur_mottle(fc, ri, i, n):
        if fc.z < 0.16:
            return c_belly
        return c_fur if (math.sin(fc.y * 20.0 + fc.x * 24.0) > -0.15) else c_fur_d

    # --- Hunched Arched Bristled Grey-Brown Fur Rodent Body ---
    mb_fur.add_limb(
        [
            ((0.0,  0.38, 0.19), 0.125, 0.118, bw),
            ((0.0,  0.29, 0.26), 0.200, 0.190, bw),
            ((0.0,  0.17, 0.30), 0.222, 0.212, bw),
            ((0.0,  0.03, 0.31), 0.214, 0.204, bw),
            ((0.0, -0.11, 0.28), 0.178, 0.172, bw),
            ((0.0, -0.24, 0.25), 0.132, 0.125, {"Body": 0.45, "Head": 0.55}),
        ],
        color=c_fur,
        n_sides=18,
        smooth=True,
        color_fn=fur_mottle,
    )

    # Sculpted Bristled Fur Tufts along hunched spine ruff, shoulders, haunches & cheeks!
    tuft_specs = [
        # Spine bristled ridge (swept up-and-back!)
        (( 0.00, -0.20, 0.38), ( 0.0, 0.60, 0.80), 0.11, 0.046, bw),
        (( 0.00, -0.11, 0.43), ( 0.0, 0.68, 0.74), 0.13, 0.054, bw),
        (( 0.00, -0.01, 0.47), ( 0.0, 0.74, 0.66), 0.14, 0.058, bw),
        (( 0.00,  0.09, 0.49), ( 0.0, 0.80, 0.60), 0.14, 0.058, bw),
        (( 0.00,  0.19, 0.47), ( 0.0, 0.86, 0.50), 0.13, 0.052, bw),
        (( 0.00,  0.29, 0.41), ( 0.0, 0.90, 0.42), 0.12, 0.048, bw),
        (( 0.00,  0.36, 0.32), ( 0.0, 0.94, 0.30), 0.10, 0.042, bw),
        # Flank, shoulder & haunch bristled tufts
        (( 0.14, -0.14, 0.33), ( 0.5, 0.7, 0.3), 0.10, 0.046, bw),
        ((-0.14, -0.14, 0.33), (-0.5, 0.7, 0.3), 0.10, 0.046, bw),
        (( 0.19,  0.00, 0.35), ( 0.5, 0.7, 0.25), 0.11, 0.050, bw),
        ((-0.19,  0.00, 0.35), (-0.5, 0.7, 0.25), 0.11, 0.050, bw),
        (( 0.20,  0.14, 0.34), ( 0.5, 0.75, 0.2), 0.11, 0.050, bw),
        ((-0.20,  0.14, 0.34), (-0.5, 0.75, 0.2), 0.11, 0.050, bw),
        (( 0.16,  0.26, 0.31), ( 0.4, 0.82, 0.1), 0.10, 0.046, bw),
        ((-0.16,  0.26, 0.31), (-0.4, 0.82, 0.1), 0.10, 0.046, bw),
        # Cheek & crown fur ruffs
        (( 0.10, -0.34, 0.24), ( 0.6, 0.7, -0.2), 0.088, 0.038, hw),
        ((-0.10, -0.34, 0.24), (-0.6, 0.7, -0.2), 0.088, 0.038, hw),
        (( 0.07, -0.27, 0.34), ( 0.3, 0.7,  0.6), 0.088, 0.038, hw),
        ((-0.07, -0.27, 0.34), (-0.3, 0.7,  0.6), 0.088, 0.038, hw),
        (( 0.00, -0.28, 0.36), ( 0.0, 0.65, 0.75), 0.095, 0.042, hw),
    ]
    for orig, dvec, tlen, twid, tw_f in tuft_specs:
        mb_fur.add_fur_tuft(orig, direction=dvec, length=tlen, width=twid, color=c_fur_d, tip_color=c_fur_m, weights=tw_f)

    # --- Pointed Whiskered Snout, Buck Teeth, Rounded Pink Ears & Beady Ruby Eyes ---
    mb_fur.add_limb(
        [
            ((0.0, -0.23, 0.26), 0.130, 0.115, hw),
            ((0.0, -0.35, 0.25), 0.106, 0.095, hw),
            ((0.0, -0.47, 0.22), 0.072, 0.062, hw),
            ((0.0, -0.58, 0.19), 0.038, 0.032, hw),
        ],
        color=c_fur,
        ring_colors=[c_fur, c_fur_m, c_fur_d],
        n_sides=12,
        smooth=True,
    )
    # Articulated snarling lower jaw
    mb_fur.add_limb(
        [
            ((0.0, -0.35, 0.19), 0.072, 0.045, jw),
            ((0.0, -0.49, 0.16), 0.044, 0.030, jw),
            ((0.0, -0.55, 0.15), 0.024, 0.018, jw),
        ],
        color=c_belly,
        n_sides=8,
        smooth=True,
    )
    # Twitching rounded pink nose tip + snarling upper lip
    mb_skin.add_lobe((0.0, -0.60, 0.195), (0.034, 0.030, 0.028), c_pink, hw, subdiv=2, smooth=True)
    # Prominent Curved Ivory-Yellow Buck Teeth (upper pair + lower pair!)
    for sx in (-1.0, 1.0):
        mb_skin.add_horn(
            [
                ((sx * 0.016, -0.545, 0.180), 0.012, 0.011, hw),
                ((sx * 0.017, -0.562, 0.145), 0.010, 0.009, hw),
                ((sx * 0.016, -0.552, 0.112), 0.003, 0.003, hw),
            ],
            color=c_tooth,
            tip_color="#FFFBE8",
            n_sides=6,
            smooth=False,
        )
        mb_skin.add_horn(
            [
                ((sx * 0.013, -0.530, 0.152), 0.008, 0.007, jw),
                ((sx * 0.013, -0.542, 0.178), 0.003, 0.003, jw),
            ],
            color=c_tooth,
            n_sides=5,
            smooth=False,
        )
        # Sculpted Cupped Rounded Pink Rodent Ears (outer lobe + inner recessed dark-pink bowl!)
        mb_skin.add_lobe(
            (sx * 0.118, -0.295, 0.360),
            (0.064, 0.022, 0.072),
            c_pink,
            hw,
            subdiv=2,
            rot_euler=(math.radians(10.0), sx * math.radians(24.0), sx * math.radians(-22.0)),
            smooth=True,
        )
        mb_skin.add_lobe(
            (sx * 0.116, -0.312, 0.358),
            (0.044, 0.014, 0.050),
            c_ear_in,
            hw,
            subdiv=1,
            rot_euler=(math.radians(10.0), sx * math.radians(24.0), sx * math.radians(-22.0)),
            smooth=True,
        )
        # Beady gleaming ruby-red eyes with dark fur brow ridge
        mb_fur.add_lobe((sx * 0.078, -0.405, 0.292), (0.026, 0.036, 0.016), c_fur_d, hw, subdiv=1, smooth=True)
        mb_eye.add_lobe((sx * 0.086, -0.412, 0.268), (0.022, 0.022, 0.022), c_eye, hw, subdiv=2, smooth=True, ao_strength=0.02)
        # 4 Fine Curved Sculpted Whiskers per cheek!
        for wz, w_dz, w_dy in ((0.212, 0.062, 0.045), (0.200, 0.025, 0.068), (0.188, -0.012, 0.076), (0.176, -0.044, 0.058)):
            p0 = Vector((sx * 0.042, -0.555, wz))
            p1 = Vector((sx * 0.145, -0.535 + w_dy * 0.4, wz + w_dz * 0.5))
            p2 = Vector((sx * 0.255, -0.495 + w_dy, wz + w_dz))
            mb_fur.add_horn(
                [(p0, 0.005, 0.005, hw), (p1, 0.0035, 0.0035, hw), (p2, 0.0018, 0.0018, hw)],
                color=c_whisk,
                tip_color="#E8E4DC",
                n_sides=5,
                smooth=True,
            )

    # --- Long Curved Segmented Pink Rodent Tail (12 smooth banded rings!) ---
    tail_curve = [
        ((0.000, 0.34, 0.205), 0.048, {"Body": 0.35, "Tail_1": 0.65}),
        ((0.008, 0.42, 0.172), 0.043, {"Tail_1": 0.85, "Body": 0.15}),
        ((0.018, 0.50, 0.140), 0.038, {"Tail_1": 1.0}),
        ((0.024, 0.58, 0.115), 0.034, {"Tail_1": 0.50, "Tail_2": 0.50}),
        ((0.020, 0.66, 0.095), 0.030, {"Tail_2": 1.0}),
        ((0.006, 0.74, 0.082), 0.026, {"Tail_2": 1.0}),
        ((-0.014, 0.82, 0.078), 0.022, {"Tail_2": 0.50, "Tail_3": 0.50}),
        ((-0.034, 0.90, 0.088), 0.018, {"Tail_3": 1.0}),
        ((-0.048, 0.98, 0.110), 0.014, {"Tail_3": 1.0}),
        ((-0.052, 1.05, 0.140), 0.010, {"Tail_3": 1.0}),
        ((-0.044, 1.11, 0.170), 0.005, {"Tail_3": 1.0}),
    ]
    t_pts = [(p, r, r * 0.96, w) for p, r, w in tail_curve]
    t_cols = [c_pink if i % 2 == 0 else c_pink_d for i in range(len(t_pts) - 1)]
    mb_skin.add_limb(t_pts, color=c_pink, ring_colors=t_cols, n_sides=12, smooth=True)

    # --- 4 Articulated Hunched Rodent Legs & Nimble Clawed Pink Paws grounded at Z = 0.0! ---
    leg_configs = [
        # (tag, sx, p_hip, p_knee, p_ank, paw_y_off, r_hi, r_lo)
        ("FL",  1.0, ( 0.13, -0.18, 0.21), ( 0.16, -0.16, 0.10), ( 0.15, -0.22, 0.035), -0.25, 0.058, 0.034),
        ("FR", -1.0, (-0.13, -0.18, 0.21), (-0.16, -0.16, 0.10), (-0.15, -0.22, 0.035), -0.25, 0.058, 0.034),
        ("BL",  1.0, ( 0.16,  0.20, 0.24), ( 0.19,  0.28, 0.11), ( 0.17,  0.21, 0.035),  0.17, 0.082, 0.038),
        ("BR", -1.0, (-0.16,  0.20, 0.24), (-0.19,  0.28, 0.11), (-0.17,  0.21, 0.035),  0.17, 0.082, 0.038),
    ]
    for tag, sx, p_hip, p_knee, p_ank, py_paw, r_hi, r_lo in leg_configs:
        lu, ll = f"Leg{tag}_U", f"Leg{tag}_L"
        # Furred upper leg / plump haunch
        mb_fur.add_lobe(p_hip, (r_hi * 0.9, r_hi * 1.15, r_hi * 1.05), c_fur, {"Body": 0.45, lu: 0.55}, subdiv=1, smooth=True)
        mb_fur.add_limb(
            [
                (p_hip,  r_hi * 0.85, r_hi * 0.90, {"Body": 0.30, lu: 0.70}),
                (p_knee, r_lo * 1.15, r_lo * 1.15, {lu: 0.50, ll: 0.50}),
                ((p_ank[0], p_ank[1], 0.055), r_lo * 0.85, r_lo * 0.85, {ll: 1.0}),
            ],
            color=c_fur_d,
            n_sides=8,
            smooth=True,
        )
        # Nimble pink rodent paw pad grounded precisely at Z = 0.0 + 4 splayed clawed toes!
        pw_l = {ll: 1.0}
        mb_skin.add_loft(
            [
                {"c": (p_ank[0], py_paw, 0.000), "rx": 0.038, "ry": 0.054, "n": 8, "w": pw_l},
                {"c": (p_ank[0], py_paw, 0.032), "rx": 0.036, "ry": 0.048, "n": 8, "w": pw_l},
                {"c": (p_ank[0], p_ank[1], 0.058), "rx": 0.028, "ry": 0.030, "n": 8, "w": pw_l},
            ],
            color=c_pink,
            cap_bottom=True,
            cap_top=True,
            smooth=True,
        )
        for tx_o, ty_l in ((-0.026, 0.048), (-0.009, 0.058), (0.009, 0.058), (0.026, 0.048)):
            tb = Vector((p_ank[0] + tx_o, py_paw - 0.035, 0.014))
            tt = Vector((p_ank[0] + tx_o * 1.25, py_paw - 0.035 - ty_l, 0.002))
            mb_skin.add_horn([(tb, 0.009, 0.008, pw_l), (tt, 0.0025, 0.0025, pw_l)], color=c_pink_d, tip_color=c_tooth, n_sides=4, smooth=False)

    mb_fur.finalize(make_hdos_material("HDOS_GiantRat_Fur", pbr="fur"), arm_obj)
    mb_skin.finalize(make_hdos_material("HDOS_GiantRat_Skin", pbr="amphibian"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_GiantRat_Eyes", pbr="emissive", emissive_hex=c_eye, emissive_strength=1.9), arm_obj)

    # --- Twitchy Snarling Sewer Rodent 4-Clip Animations ---
    ia = {"Body": (2, 0, 0), "Head": (-6, 0, 12), "Jaw": (6, 0, 0), "Tail_1": (0, 0, 16), "Tail_2": (0, 0, 22), "Tail_3": (6, 0, 24)}
    ib = {"Body": (-2, 0, 0), "Head": (6, 0, -14), "Jaw": (18, 0, 0), "Tail_1": (0, 0, -16), "Tail_2": (0, 0, -22), "Tail_3": (-4, 0, -26)}
    author_action(arm_obj, "idle", 54, [
        (0,  ia, {"Body": (0, 0, -0.008)}),
        (16, ib, {"Body": (0, 0,  0.012)}),
        (32, {"Body": (3, 0, 2), "Head": (-12, 0, 16), "Jaw": (12, 0, 0), "Tail_1": (0, 0, 12), "Tail_2": (0, 0, -16), "Tail_3": (0, 0, 18)}, {"Body": (0, 0, 0.005)}),
        (54, ia, {"Body": (0, 0, -0.008)}),
    ])

    # Bounding hunched rodent scurry!
    w1 = {
        "Body": (10, 0, 6), "Head": (-8, 0, -4), "Jaw": (8, 0, 0),
        "LegFL_U": quad_leg(42), "LegFL_L": quad_leg(-24),
        "LegFR_U": quad_leg(36), "LegFR_L": quad_leg(-20),
        "LegBL_U": quad_leg(-34), "LegBL_L": quad_leg(-14),
        "LegBR_U": quad_leg(-30), "LegBR_L": quad_leg(-14),
        "Tail_1": (4, 0, 20), "Tail_2": (0, 0, -20), "Tail_3": (0, 0, 22),
    }
    w2 = {
        "Body": (-10, 0, -6), "Head": (8, 0, 4), "Jaw": (14, 0, 0),
        "LegFL_U": quad_leg(-30), "LegFL_L": quad_leg(-16),
        "LegFR_U": quad_leg(-28), "LegFR_L": quad_leg(-16),
        "LegBL_U": quad_leg(40), "LegBL_L": quad_leg(-24),
        "LegBR_U": quad_leg(36), "LegBR_L": quad_leg(-22),
        "Tail_1": (-6, 0, -20), "Tail_2": (0, 0, 20), "Tail_3": (0, 0, -22),
    }
    author_action(arm_obj, "walk", 20, [
        (0,  w1, {"Body": (0, 0,  0.036)}),
        (10, w2, {"Body": (0, 0, -0.018)}),
        (20, w1, {"Body": (0, 0,  0.036)}),
    ])

    a_crouch = {"Body": (-18, 0, 0), "Head": (-18, 0, 0), "Jaw": (26, 0, 0), "LegBL_U": quad_leg(30), "LegBR_U": quad_leg(30)}
    a_bite = {"Body": (20, 0, 0), "Head": (18, 0, 0), "Jaw": (38, 0, 0), "LegFL_U": quad_leg(54), "LegFR_U": quad_leg(54), "Tail_1": (-16, 0, 0)}
    author_action(arm_obj, "attack", 24, [
        (0,  ia,       {"Body": (0, 0, 0)}),
        (7,  a_crouch, {"Body": (0, 0.08, -0.04)}),
        (12, a_bite,   {"Body": (0, -0.24, 0.15)}),
        (17, a_bite,   {"Body": (0, -0.16, 0.08)}),
        (24, ia,       {"Body": (0, 0, 0)}),
    ])

    d_roll = {
        "Root": (0, 170, 0), "Head": (14, 0, 16), "Jaw": (24, 0, 0),
        "LegFL_U": quad_leg(40, -14), "LegFR_U": quad_leg(-18, 16),
        "LegBL_U": quad_leg(28, -12), "LegBR_U": quad_leg(-14, 14),
        "Tail_1": (0, 0, 28), "Tail_2": (0, 0, 32),
    }
    author_action(arm_obj, "death", 42, [
        (0,  ia,     {"Root": (0, 0, 0)}),
        (24, d_roll, {"Root": (0, 0, 0.28)}),
        (42, d_roll, {"Root": (0, 0, 0.28)}),
    ])

    out = NPC_OUT_DIR / "giant_rat.glb"
    export_glb(out)
    return out


# ==============================================================================
# REGISTRY, STRICT VALIDATION GATE & CYCLES VISUAL QA RUNNER
# ==============================================================================
PACK_SPECS = [
    # (name, builder_fn, min_tris, max_tris, allow_float)
    ("skeleton",          build_skeleton_glb,          2800, 4000, False),
    ("zombie",            build_zombie_glb,            2800, 4000, False),
    ("ghost",             build_ghost_glb,             2000, 3000, True),
    ("restless_ghost",    build_restless_ghost_glb,    2200, 3200, True),
    ("shade",             build_shade_glb,             2200, 3200, True),
    ("ankou",             build_ankou_glb,             2800, 4000, False),
    ("giant_spider",      build_giant_spider_glb,      2600, 3800, False),
    ("deadly_red_spider", build_deadly_red_spider_glb, 2800, 4000, False),
    ("scorpion",          build_scorpion_glb,          2400, 3400, False),
    ("king_scorpion",     build_king_scorpion_glb,     2800, 4000, False),
    ("flesh_crawler",     build_flesh_crawler_glb,     2400, 3400, False),
    ("catablepon",        build_catablepon_glb,        2800, 4000, False),
    ("giant_rat",         build_giant_rat_glb,         2200, 3200, False),
]


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    ap = argparse.ArgumentParser(description="Build & validate Wave 21 Undead & Arachnid HDOS NPC GLBs.")
    ap.add_argument("--only", nargs="*", default=None, help="Build only named NPCs (e.g. skeleton ankou)")
    ap.add_argument("--qa-dir", type=str, default=None, help="Render Cycles preview PNGs into this directory")
    ap.add_argument("--qa-samples", type=int, default=16, help="Cycles sample count for QA previews")
    ap.add_argument("--qa-res", type=int, default=512, help="Square resolution for individual QA preview PNGs")
    ap.add_argument("--skip-build", action="store_true", help="Skip building GLBs and only validate/render")
    return ap.parse_args(argv)


def render_studio_preview(
    glb_path,
    out_png,
    allow_float: bool = False,
    yaw_deg: float = 32.0,
    clip: str = "idle",
    frame: int = 0,
    res=(448, 448),
    samples: int = 16,
):
    """Cycles studio preview renderer safe for both grounded and floating (`allow_float=True`) GLBs."""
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
    bg.inputs["Color"].default_value = (0.34, 0.41, 0.52, 1.0)
    bg.inputs["Strength"].default_value = 0.72

    bpy.ops.mesh.primitive_plane_add(size=24.0, location=(0, 0, 0))
    fl = bpy.context.active_object
    fl_mat = bpy.data.materials.new("StudioFloor")
    fl_mat.use_nodes = True
    bsdf = fl_mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.26, 0.28, 0.25, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.90
    fl.data.materials.append(fl_mat)

    for nm, energy, col, rot in (
        ("KeySun", 3.4, (1.0, 0.95, 0.86), (48, -18, 32)),
        ("FillSun", 1.15, (0.76, 0.88, 1.0), (55, 22, -130)),
        ("RimSun", 1.35, (1.0, 0.92, 0.80), (35, 0, 180)),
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
        act = bpy.data.actions.get(clip)
        if act is not None:
            if arm.animation_data is None:
                arm.animation_data_create()
            # Clear any imported NLA tracks so the selected action drives the pose directly!
            for tr in list(arm.animation_data.nla_tracks):
                arm.animation_data.nla_tracks.remove(tr)
            arm.animation_data.action = act
            # Blender 4.5 slotted actions: explicitly bind the action's armature slot!
            slots = getattr(act, "slots", None)
            if slots and len(slots) > 0:
                try:
                    arm.animation_data.action_slot = slots[0]
                except Exception:
                    pass
            sc.frame_set(frame)

    stats = validate_npc_glb(glb_path, expected_min_tris=1, allow_float=allow_float, min_joints=1)
    h = max(0.55, stats["boundsMeters"]["maxY"])
    w_m = max(0.50, stats["boundsMeters"]["width"])
    d_m = max(0.50, stats["boundsMeters"]["depth"])
    radius = max(h * 0.95, w_m * 0.88, d_m * 0.88) * 1.38

    cam_d = bpy.data.cameras.new("StudioCam")
    cam_d.lens = 48.0
    cam_o = bpy.data.objects.new("StudioCam", cam_d)
    sc.collection.objects.link(cam_o)
    sc.camera = cam_o
    # Orbit camera cleanly around Z by yaw_deg (immune to armature Root transforms!)
    yaw_r = math.radians(yaw_deg)
    dist = radius * 1.58
    cam_o.location = Vector((math.sin(yaw_r) * dist, -math.cos(yaw_r) * dist, h * 0.68))
    target_z = max(0.22, (stats["boundsMeters"]["minY"] + h) * 0.48)
    direction = Vector((0.0, 0.0, target_z)) - cam_o.location
    cam_o.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    out_png = Path(out_png)
    out_png.parent.mkdir(parents=True, exist_ok=True)
    sc.render.filepath = str(out_png)
    bpy.ops.render.render(write_still=True)
    return out_png


def main():
    args = parse_args()
    selected = set(args.only) if args.only else None
    qa_dir = Path(args.qa_dir) if args.qa_dir else None

    failures = []
    summary = []
    for name, fn, min_t, max_t, allow_float in PACK_SPECS:
        if selected is not None and name not in selected:
            continue
        out_path = NPC_OUT_DIR / f"{name}.glb"
        if not args.skip_build:
            print(f"[BUILD] Sculpting & rigging {name}.glb ...")
            out_path = fn()

        stats = validate_npc_glb(
            out_path,
            expected_min_tris=1200,
            allow_float=allow_float,
            min_joints=4,
        )
        tris = stats["tris"]
        n_mats = len(stats["materials"])
        b = stats["boundsMeters"]
        range_ok = (min_t <= tris <= max_t)
        mats_ok = (n_mats <= 3)
        status = "OK" if (range_ok and mats_ok) else "WARN"
        if not range_ok:
            failures.append(f"{name}: tris={tris} outside target [{min_t}, {max_t}]")
        if not mats_ok:
            failures.append(f"{name}: materials={n_mats} > 3 ({stats['materials']})")

        line = (
            f"[{status}] {name:18s} tris={tris:4d} (tgt {min_t}-{max_t}) "
            f"verts={stats['verts']:4d} joints={len(stats['joints']):2d} "
            f"mats={n_mats} minY={b['minY']:+.3f} H={b['height']:.2f} W={b['width']:.2f} D={b['depth']:.2f}"
        )
        print(line)
        summary.append(line)

        if qa_dir is not None:
            # Front 3/4 hero pose (idle frame 0) + true 3/4 side attack pose for full 360 & rig verification!
            render_studio_preview(
                out_path,
                qa_dir / f"{name}_front.png",
                allow_float=allow_float,
                yaw_deg=34.0,
                clip="idle",
                frame=0,
                res=(args.qa_res, args.qa_res),
                samples=args.qa_samples,
            )
            render_studio_preview(
                out_path,
                qa_dir / f"{name}_alt.png",
                allow_float=allow_float,
                yaw_deg=-58.0,
                clip="attack",
                frame=14,
                res=(args.qa_res, args.qa_res),
                samples=args.qa_samples,
            )

    print("\n=== WAVE 21 UNDEAD & ARACHNIDS SUMMARY ===")
    for s_line in summary:
        print("  " + s_line)
    if failures:
        print("\n[FAILURES]:")
        for f in failures:
            print("  - " + f)
        sys.exit(1)
    print("\nALL SELECTED GLBS PASSED STRICT STUDIO VALIDATION!")


if __name__ == "__main__":
    main()
