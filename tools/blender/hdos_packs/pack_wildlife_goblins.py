#!/usr/bin/env python3
"""
Open OldRune (HDOS Studio Edition — Wave 21)
Wildlife & Goblinoid Sculptor Pack (`tools/blender/hdos_packs/pack_wildlife_goblins.py`).

Generates 17 studio-grade rigged & smoothly BEZIER-animated HDOS GLBs in
`public/assets/models/npcs/`:
  Farmyard & Waterfowl (5):
    1. cow.glb              (2,400–3,400 tris, grounded minY=0.0)
    2. chicken.glb          (1,800–2,600 tris, grounded minY=0.0)
    3. sheep_woolly.glb     (2,200–3,200 tris, grounded minY=0.0)
    4. sheep_sheared.glb    (1,800–2,600 tris, grounded minY=0.0)
    5. duck.glb             (1,600–2,400 tris, SWIMMING MALLARD, ZERO LEGS, minY≈-0.04, maxY≈+0.42)
  Swamp & Coastal (3):
    6. frog.glb             (1,800–2,600 tris, grounded minY=0.0)
    7. giant_frog.glb       (2,800–3,800 tris, grounded minY=0.0)
    8. seagull.glb          (1,600–2,400 tris, grounded minY=0.0)
  Wilderness Beasts & Mythical (5):
    9. bear.glb             (2,600–3,600 tris, grounded minY=0.0)
   10. grizzly_bear.glb     (2,800–4,000 tris, grounded minY=0.0)
   11. wolf.glb             (2,400–3,400 tris, grounded minY=0.0)
   12. stray_dog.glb        (2,200–3,200 tris, grounded minY=0.0)
   13. unicorn.glb          (2,600–3,800 tris, grounded minY=0.0)
  Goblinoids (4):
   14. goblin.glb           (2,600–3,600 tris, grounded minY=0.0)
   15. goblin_lvl5.glb      (2,800–3,800 tris, grounded minY=0.0)
   16. goblin_general.glb   (3,000–4,200 tris, grounded minY=0.0)
   17. hobgoblin.glb        (2,800–3,800 tris, grounded minY=0.0)

Usage:
  blender --background --python tools/blender/hdos_packs/pack_wildlife_goblins.py
  blender --background --python tools/blender/hdos_packs/pack_wildlife_goblins.py -- --only cow,duck --qa-dir /tmp/w21_wildlife_goblins_qa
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
    hex_to_srgb,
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
# TARGET TRIANGLE BUDGETS & VALIDATION METADATA (EXACT 17 GLBs)
# ==============================================================================
SPEC_META = {
    "cow":            {"min_tris": 2400, "max_tris": 3400, "submerged": False},
    "chicken":        {"min_tris": 1800, "max_tris": 2600, "submerged": False},
    "sheep_woolly":   {"min_tris": 2200, "max_tris": 3200, "submerged": False},
    "sheep_sheared":  {"min_tris": 1800, "max_tris": 2600, "submerged": False},
    "duck":           {"min_tris": 1600, "max_tris": 2400, "submerged": True},
    "frog":           {"min_tris": 1800, "max_tris": 2600, "submerged": False},
    "giant_frog":     {"min_tris": 2800, "max_tris": 3800, "submerged": False},
    "seagull":        {"min_tris": 1600, "max_tris": 2400, "submerged": False},
    "bear":           {"min_tris": 2600, "max_tris": 3600, "submerged": False},
    "grizzly_bear":   {"min_tris": 2800, "max_tris": 4000, "submerged": False},
    "wolf":           {"min_tris": 2400, "max_tris": 3400, "submerged": False},
    "stray_dog":      {"min_tris": 2200, "max_tris": 3200, "submerged": False},
    "unicorn":        {"min_tris": 2600, "max_tris": 3800, "submerged": False},
    "goblin":         {"min_tris": 2600, "max_tris": 3600, "submerged": False},
    "goblin_lvl5":    {"min_tris": 2800, "max_tris": 3800, "submerged": False},
    "goblin_general": {"min_tris": 3000, "max_tris": 4200, "submerged": False},
    "hobgoblin":      {"min_tris": 2800, "max_tris": 3800, "submerged": False},
}


# ==============================================================================
# STUDIO ANATOMICAL SCULPTING HELPERS
# ==============================================================================
def author_checked_action(arm_obj, clip_name: str, frame_end: int, keyframes):
    """Author smooth BEZIER action while verifying every referenced bone exists."""
    valid_bones = set(arm_obj.pose.bones.keys())
    for kf in keyframes:
        for d in kf[1:]:
            if isinstance(d, dict):
                missing = [bn for bn in d.keys() if bn not in valid_bones]
                if missing:
                    raise ValueError(
                        f"Action '{clip_name}' on '{arm_obj.name}' references missing bones: {missing}"
                    )
    return author_action(
        arm_obj,
        clip_name,
        frame_end,
        keyframes,
        interpolation="BEZIER",
        handle_type="AUTO_CLAMPED",
    )


def add_spine_loft(
    mb: HdosMeshBuilder,
    sections,
    color,
    n_sides: int = 14,
    cap_start: bool = True,
    cap_end: bool = True,
    smooth: bool = True,
    ao_strength: float = 1.0,
    ring_colors=None,
    color_fn=None,
    bottom_color=None,
    top_color=None,
):
    """
    Twist-free organic sagittal-plane loft for quadruped/avian/amphibian torsos,
    necks, and snouts. Cross-sections stay strictly symmetric around X=0 with
    independent dorsal (`rz_top`) and ventral (`rz_bot`) sculpting + subtle back
    ridge / belly shaping (`ridge`, `belly_flat`, `pinch_top`, `hull`).

    Each item in `sections` is a dict:
      {
        "y": float, "z": float, "rx": float,
        "rz_top": float, "rz_bot": float,
        "w": dict,
        "x": float (optional, default 0.0),
        "pitch_deg": float (optional cross-section tilt around X, overrides tangent),
        "ridge": float (optional dorsal spine ridge boost),
        "belly_flat": float (0..0.45 flattens underside),
        "pinch_top": float (0..0.4 narrows upper back like a horse/wolf),
        "hull": float (0..0.4 boat-hull breast/keel curve),
      }
    """
    centers = [Vector((s.get("x", 0.0), s["y"], s["z"])) for s in sections]
    n_sec = len(sections)
    rings = []
    for i, s in enumerate(sections):
        c = centers[i]
        if "pitch_deg" in s and s["pitch_deg"] is not None:
            pr = math.radians(s["pitch_deg"])
            # Tang in YZ plane pointing along -Y rotated by pitch_deg
            tang = Vector((0.0, -math.cos(pr), math.sin(pr))).normalized()
        else:
            if i == 0:
                tang = (centers[1] - centers[0]).normalized()
            elif i == n_sec - 1:
                tang = (centers[-1] - centers[-2]).normalized()
            else:
                t1 = (centers[i] - centers[i - 1]).normalized()
                t2 = (centers[i + 1] - centers[i]).normalized()
                tang = t1 + t2
                tang = tang.normalized() if tang.length > 1e-5 else t1
        # Keep +X strictly lateral, compute up vector perpendicular to tang in YZ plane
        side_x = Vector((1.0, 0.0, 0.0))
        up_v = side_x.cross(tang)
        if up_v.length < 1e-5:
            up_v = Vector((0.0, 0.0, 1.0))
        else:
            up_v.normalize()
        # Ensure up_v generally points +Z unless vertical
        if up_v.z < 0.0 and abs(tang.z) < 0.92:
            up_v = -up_v

        rx = s["rx"]
        rz_top = s.get("rz_top", s.get("rz", rx))
        rz_bot = s.get("rz_bot", s.get("rz", rx))
        ridge = s.get("ridge", 0.0)
        belly_flat = s.get("belly_flat", 0.0)
        pinch_top = s.get("pinch_top", 0.0)
        hull = s.get("hull", 0.0)
        w = s.get("w")

        pts = []
        for k in range(n_sides):
            a = 2.0 * math.pi * k / n_sides
            ca = math.cos(a)
            sa = math.sin(a)
            lx = ca * rx
            if sa >= 0.0:
                lz = sa * rz_top
                if pinch_top > 0.0:
                    lx *= 1.0 - pinch_top * (sa ** 1.4)
                if ridge != 0.0:
                    lz += ridge * (sa ** 3.0)
            else:
                sa_n = -sa
                lz = -sa_n * rz_bot
                if belly_flat > 0.0:
                    lz *= 1.0 - belly_flat * (sa_n ** 2.2)
                if hull > 0.0:
                    lx *= 1.0 - hull * (sa_n ** 1.8)
            pts.append(c + side_x * lx + up_v * lz)
        rings.append((pts, w))

    created, bm_rings = mb.add_loft(
        rings,
        color=color,
        cap_bottom=cap_start,
        cap_top=cap_end,
        smooth=smooth,
        ao_strength=ao_strength,
        ring_colors=ring_colors,
        top_color=top_color,
        bottom_color=bottom_color,
        color_fn=color_fn,
    )
    # Also apply color_fn to end-cap faces when no explicit cap color override was supplied
    if color_fn is not None and top_color is None and bottom_color is None:
        for f in created:
            if f.is_valid and not f.smooth:
                ov = color_fn(f.calc_center_median(), -1, 0, n_sides)
                if ov is not None:
                    mb.face_colors[f] = to_srgb(ov)
    return created, bm_rings


def add_feather_blade(
    mb: HdosMeshBuilder,
    origin,
    direction,
    up_hint=(0.0, 0.0, 1.0),
    length: float = 0.14,
    width: float = 0.042,
    thickness: float = 0.008,
    arch: float = 0.012,
    color_base="#ECE8DC",
    color_tip=None,
    weights=None,
    ao_strength: float = 0.9,
    n_segs: int = 3,
):
    """Sculpted gently arched scalloped bird feather blade (clean diamond airfoil)."""
    o = Vector(origin)
    d = Vector(direction).normalized()
    u_ref = Vector(up_hint).normalized()
    if abs(d.dot(u_ref)) > 0.95:
        u_ref = Vector((1.0, 0.0, 0.0))
    lat = d.cross(u_ref).normalized()
    up = lat.cross(d).normalized()

    c0 = to_srgb(color_base)
    c1 = to_srgb(color_tip) if color_tip is not None else shade_srgb(c0, 0.86)

    if n_segs <= 3:
        profile = (
            (0.00, 0.58, 0.88, 0.00),
            (0.45, 1.00, 1.00, arch * 0.95),
            (1.00, 0.24, 0.35, arch * 0.65),
        )
        seg_cols = [c0, c1]
    else:
        profile = (
            (0.00, 0.55, 0.85, 0.00),
            (0.35, 1.00, 1.00, arch * 0.75),
            (0.74, 0.86, 0.78, arch * 1.00),
            (1.00, 0.22, 0.35, arch * 0.65),
        )
        seg_cols = [c0, lerp_srgb(c0, c1, 0.45), c1]
    rings = []
    for t, w_mul, th_mul, z_arc in profile:
        c = o + d * (length * t) + up * z_arc
        hw = width * 0.5 * w_mul
        ht = thickness * 0.5 * th_mul
        ring = [
            c - lat * hw,
            c + up * ht,
            c + lat * hw,
            c - up * (ht * 0.75),
        ]
        rings.append((ring, weights))

    faces, _ = mb.add_loft(
        rings,
        color=c0,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
        ao_strength=ao_strength,
        ring_colors=seg_cols,
    )
    return faces


def add_pauldron_dome(
    mb: HdosMeshBuilder,
    center,
    sx: float,
    rx: float,
    ry: float,
    rz: float,
    color,
    rim_color,
    weights,
):
    """Snugly fitted domed armored shoulder pauldron hugging the deltoid cap."""
    cx, cy, cz = center
    mb.add_loft(
        [
            {"c": (cx + sx * rx * 0.18, cy, cz - rz * 0.52), "rx": rx * 1.12, "ry": ry * 1.08, "n": 10, "w": weights},
            {"c": (cx + sx * rx * 0.08, cy, cz - rz * 0.14), "rx": rx * 1.05, "ry": ry * 1.02, "n": 10, "w": weights},
            {"c": (cx - sx * rx * 0.04, cy, cz + rz * 0.30), "rx": rx * 0.86, "ry": ry * 0.85, "n": 10, "w": weights},
            {"c": (cx - sx * rx * 0.14, cy, cz + rz * 0.58), "rx": rx * 0.48, "ry": ry * 0.48, "n": 10, "w": weights},
        ],
        color=color,
        ring_colors=[rim_color, color, color],
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )


def add_eye_unit(
    mb_body: HdosMeshBuilder,
    pos,
    radius: float,
    iris_color="#2A2018",
    pupil_color="#0D0D10",
    lid_color=None,
    weights=None,
    gaze=(0.0, -1.0, 0.0),
    pupil_shape: str = "round",
    mb_eye: HdosMeshBuilder = None,
    catchlight: bool = True,
    lid_scale: float = 1.24,
):
    """Expressive sculpted eye with optional eyelid brow, iris, pupil & white catchlight."""
    c = Vector(pos)
    g = Vector(gaze).normalized()
    up = Vector((0.0, 0.0, 1.0))
    if abs(g.dot(up)) > 0.92:
        up = Vector((0.0, -1.0, 0.0))
    lat = up.cross(g).normalized()
    up = g.cross(lat).normalized()

    eye_target = mb_eye if mb_eye is not None else mb_body
    # Eyeball dome
    eye_target.add_lobe(
        c,
        (radius, radius, radius),
        iris_color,
        weights,
        subdiv=2,
        smooth=True,
        ao_strength=0.12 if mb_eye is not None else 0.25,
    )
    # Pupil positioned flush on gaze surface
    p_pos = c + g * (radius * 0.84)
    if pupil_shape == "horiz":
        pr = (radius * 0.56, radius * 0.28, radius * 0.24)
    elif pupil_shape == "slit":
        pr = (radius * 0.22, radius * 0.30, radius * 0.62)
    else:
        pr = (radius * 0.52, radius * 0.32, radius * 0.52)
    # Align pupil lobe to gaze frame
    rot_e = g.to_track_quat("-Y", "Z").to_euler("XYZ")
    mb_body.add_lobe(
        p_pos,
        pr,
        pupil_color,
        weights,
        subdiv=1,
        smooth=True,
        rot_euler=rot_e,
        ao_strength=0.05,
    )
    if catchlight and radius >= 0.011:
        cl_pos = c + g * (radius * 0.88) + up * (radius * 0.32) + lat * (radius * 0.22)
        mb_body.add_lobe(
            cl_pos,
            (radius * 0.20, radius * 0.16, radius * 0.20),
            "#FAF9F6",
            weights,
            subdiv=1,
            smooth=True,
            ao_strength=0.0,
        )
    if lid_color is not None:
        lid_pos = c - g * (radius * 0.16) + up * (radius * 0.42)
        mb_body.add_lobe(
            lid_pos,
            (radius * lid_scale, radius * 0.95, radius * 0.55),
            lid_color,
            weights,
            subdiv=1,
            smooth=True,
            rot_euler=rot_e,
            ao_strength=0.9,
        )


def add_hoof_leg(
    mb: HdosMeshBuilder,
    hip_pt,
    knee_pt,
    ankle_pt,
    foot_pt,
    r_hip,
    r_knee,
    r_ankle,
    r_hoof,
    col_upper,
    col_lower,
    col_hoof,
    w_hip_blend,
    w_upper,
    w_knee_blend,
    w_lower,
    n_sides: int = 10,
    cloven: bool = True,
    fetlock_color=None,
):
    """Sculpted ungulate leg grounded cleanly at Z=0.0 with cloven or solid hoof."""
    hp = Vector(hip_pt)
    kp = Vector(knee_pt)
    ap = Vector(ankle_pt)
    fp = Vector((foot_pt[0], foot_pt[1], 0.0))
    hoof_top_z = max(0.045, ap.z * 0.55)
    hoof_top = Vector((fp.x, fp.y + 0.008, hoof_top_z))

    # Main upper-to-fetlock leg column
    mb.add_limb(
        [
            (hp, r_hip[0], r_hip[1], w_hip_blend),
            (hp.lerp(kp, 0.52), (r_hip[0] + r_knee[0]) * 0.48, (r_hip[1] + r_knee[1]) * 0.50, w_upper),
            (kp, r_knee[0] * 1.06, r_knee[1] * 1.08, w_knee_blend),
            (ap, r_ankle[0], r_ankle[1], w_lower),
            (hoof_top, r_hoof[0] * 0.88, r_hoof[1] * 0.88, w_lower),
        ],
        color=col_lower,
        ring_colors=[col_upper, col_upper, col_lower, col_lower],
        n_sides=n_sides,
        smooth=True,
    )
    # Optional unicorn feathered fetlock tufts above hoof
    if fetlock_color is not None:
        for dx, dy in ((-0.028, 0.025), (0.028, 0.025), (0.0, 0.042)):
            mb.add_fur_tuft(
                (ap.x + dx, ap.y + dy, ap.z + 0.04),
                direction=(dx * 1.4, 0.55, -1.0),
                length=0.11,
                width=0.040,
                color=fetlock_color,
                tip_color=shade_srgb(fetlock_color, 0.90),
                weights=w_lower,
            )

    # Hoof grounded flush at Z = 0.000
    if cloven:
        for sx in (-1.0, 1.0):
            cx = fp.x + sx * (r_hoof[0] * 0.44)
            mb.add_loft(
                [
                    {"c": (cx, fp.y - 0.012, 0.000), "rx": r_hoof[0] * 0.48, "ry": r_hoof[1] * 0.98, "n": 8, "w": w_lower, "front_y": 1.18},
                    {"c": (cx, fp.y - 0.004, hoof_top_z * 0.52), "rx": r_hoof[0] * 0.45, "ry": r_hoof[1] * 0.90, "n": 8, "w": w_lower},
                    {"c": (cx, fp.y + 0.006, hoof_top_z + 0.008), "rx": r_hoof[0] * 0.40, "ry": r_hoof[1] * 0.78, "n": 8, "w": w_lower},
                ],
                color=col_hoof,
                cap_bottom=True,
                cap_top=True,
                smooth=True,
            )
    else:
        mb.add_loft(
            [
                {"c": (fp.x, fp.y - 0.014, 0.000), "rx": r_hoof[0] * 1.06, "ry": r_hoof[1] * 1.12, "n": 10, "w": w_lower, "front_y": 1.15},
                {"c": (fp.x, fp.y - 0.004, hoof_top_z * 0.55), "rx": r_hoof[0] * 0.98, "ry": r_hoof[1] * 1.00, "n": 10, "w": w_lower},
                {"c": (fp.x, fp.y + 0.008, hoof_top_z + 0.010), "rx": r_hoof[0] * 0.86, "ry": r_hoof[1] * 0.88, "n": 10, "w": w_lower},
            ],
            color=col_hoof,
            cap_bottom=True,
            cap_top=True,
            smooth=True,
        )


def add_paw(
    mb: HdosMeshBuilder,
    center_xy,
    rx: float,
    ry: float,
    height: float,
    color_paw,
    color_claw,
    weights,
    n_toes: int = 4,
    claw_len: float = 0.055,
    claw_r: float = 0.012,
    claw_mb: HdosMeshBuilder = None,
):
    """Grounded sculpted paw with central pad, bulbous toe knuckles & curved claws at Z=0.0."""
    cx, cy = center_xy
    # Flat-bottomed main paw pad sitting on Z=0.000
    mb.add_loft(
        [
            {"c": (cx, cy, 0.000), "rx": rx * 0.92, "ry": ry * 0.92, "n": 10, "w": weights, "front_y": 1.12},
            {"c": (cx, cy, height * 0.45), "rx": rx * 1.04, "ry": ry * 1.04, "n": 10, "w": weights, "front_y": 1.12},
            {"c": (cx, cy + ry * 0.08, height), "rx": rx * 0.78, "ry": ry * 0.78, "n": 10, "w": weights},
        ],
        color=color_paw,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )
    c_target = claw_mb if claw_mb is not None else mb
    for ti in range(n_toes):
        u = (ti / max(1, n_toes - 1)) * 2.0 - 1.0
        tx = cx + u * rx * 0.76
        ty = cy - ry * (0.86 - 0.14 * (u * u))
        tr = rx * 0.28
        tz = max(tr * 0.72, height * 0.42)
        mb.add_lobe(
            (tx, ty, tz),
            (tr * 0.85, tr * 1.15, tz),
            shade_srgb(color_paw, 0.94),
            weights,
            subdiv=1,
            smooth=True,
        )
        if claw_len > 0.004:
            p0 = (tx, ty - tr * 0.75, tz * 0.88)
            p1 = (tx, ty - tr * 0.75 - claw_len * 0.62, max(0.014, tz * 0.68))
            p2 = (tx, ty - tr * 0.75 - claw_len, 0.006)
            c_target.add_horn(
                [(p0, claw_r), (p1, claw_r * 0.68), (p2, 0.002)],
                color=color_claw,
                tip_color=shade_srgb(color_claw, 0.74),
                n_sides=6,
                weights=weights,
                smooth=True,
            )


def add_webbed_foot(
    mb: HdosMeshBuilder,
    ankle_xy,
    toe_len: float,
    spread_deg: float,
    color_toe,
    color_web,
    weights,
    toe_r: float = 0.012,
    n_toes: int = 3,
    rear_toe_len: float = 0.0,
    yaw_deg: float = 0.0,
):
    """Grounded sculpted bird or frog webbed foot sitting cleanly at Z=0.000."""
    ax, ay = ankle_xy
    yaw = math.radians(yaw_deg)
    toe_tips = []
    # Heel pad resting on Z=0.000
    mb.add_loft(
        [
            {"c": (ax, ay, 0.000), "rx": toe_r * 1.4, "ry": toe_r * 1.5, "n": 8, "w": weights},
            {"c": (ax, ay, toe_r * 1.8), "rx": toe_r * 1.2, "ry": toe_r * 1.2, "n": 8, "w": weights},
        ],
        color=color_toe,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )
    for i in range(n_toes):
        u = (i / max(1, n_toes - 1)) * 2.0 - 1.0
        ang = yaw + math.radians(u * spread_deg)
        l_cur = toe_len * (1.0 - 0.14 * (u * u))
        dx = math.sin(ang) * l_cur
        dy = -math.cos(ang) * l_cur
        p0 = Vector((ax, ay, toe_r * 1.05))
        p1 = Vector((ax + dx * 0.55, ay + dy * 0.55, toe_r * 0.95))
        p2 = Vector((ax + dx, ay + dy, toe_r * 0.72))
        toe_tips.append(p2)
        mb.add_limb(
            [
                (p0, toe_r * 0.95, toe_r * 0.90, weights),
                (p1, toe_r * 0.85, toe_r * 0.78, weights),
                (p2, toe_r * 0.58, toe_r * 0.54, weights),
            ],
            color=color_toe,
            n_sides=6,
            smooth=True,
        )
        # Toe pad / knuckle sitting on Z=0.000
        mb.add_lobe(
            (p2.x, p2.y, toe_r * 0.65),
            (toe_r * 0.82, toe_r * 0.95, toe_r * 0.65),
            shade_srgb(color_toe, 0.90),
            weights,
            subdiv=1,
            smooth=True,
        )
    # Translucent-toned thin webbing sheets between adjacent toes
    if color_web is not None and len(toe_tips) >= 2:
        heel = Vector((ax, ay, toe_r * 0.55))
        for i in range(len(toe_tips) - 1):
            t0 = toe_tips[i]
            t1 = toe_tips[i + 1]
            m0 = heel.lerp(t0, 0.86)
            m1 = heel.lerp(t1, 0.86)
            mid_sc = heel.lerp((m0 + m1) * 0.5, 0.82)
            mb.add_thick_sheet(
                [
                    (heel, weights),
                    ((m0.x, m0.y, toe_r * 0.52), weights),
                    ((mid_sc.x, mid_sc.y, toe_r * 0.50), weights),
                    ((m1.x, m1.y, toe_r * 0.52), weights),
                ],
                thickness=max(0.004, toe_r * 0.45),
                normal_hint=(0.0, 0.0, 1.0),
                color_front=color_web,
                color_back=shade_srgb(color_web, 0.84),
                smooth=True,
                ao_strength=0.6,
            )
    if rear_toe_len > 0.004:
        dx = -math.sin(yaw) * rear_toe_len
        dy = math.cos(yaw) * rear_toe_len
        mb.add_limb(
            [
                ((ax, ay, toe_r * 1.1), toe_r * 0.85, toe_r * 0.85, weights),
                ((ax + dx, ay + dy, toe_r * 0.7), toe_r * 0.55, toe_r * 0.55, weights),
            ],
            color=color_toe,
            n_sides=6,
            smooth=True,
        )


def add_spiral_horn(
    mb: HdosMeshBuilder,
    base_pt,
    tip_pt,
    r_base: float,
    r_tip: float,
    turns: float,
    n_rings: int,
    n_sides: int,
    flute_amp: float,
    color_base,
    color_tip,
    weights,
):
    """True helical spiraled unicorn horn with twisted longitudinal ridge flutes."""
    p0 = Vector(base_pt)
    p1 = Vector(tip_pt)
    axis = (p1 - p0).normalized()
    ref = Vector((1.0, 0.0, 0.0))
    if abs(axis.dot(ref)) > 0.9:
        ref = Vector((0.0, 0.0, 1.0))
    u_vec = axis.cross(ref).normalized()
    v_vec = u_vec.cross(axis).normalized()

    c0 = to_srgb(color_base)
    c1 = to_srgb(color_tip)
    rings = []
    seg_cols = []
    for ri in range(n_rings):
        t = ri / max(1, n_rings - 1)
        c = p0.lerp(p1, t)
        r = r_base * ((1.0 - t) ** 0.92) + r_tip * t
        twist = 2.0 * math.pi * turns * t
        pts = []
        for k in range(n_sides):
            a = 2.0 * math.pi * k / n_sides
            # 3-start helical ridge spiral along the horn
            flute = 1.0 + flute_amp * math.cos(3.0 * (a - twist))
            rr = r * flute
            pts.append(c + u_vec * (math.cos(a) * rr) + v_vec * (math.sin(a) * rr))
        rings.append((pts, weights))
        if ri < n_rings - 1:
            seg_cols.append(lerp_srgb(c0, c1, t))
    faces, bm_rings = mb.add_loft(
        rings,
        color=c0,
        cap_bottom=True,
        cap_top=False,
        smooth=True,
        ring_colors=seg_cols,
    )
    apex = mb._add_vert(p1 + axis * (r_tip * 2.5), weights)
    last_r = bm_rings[-1]
    for i in range(len(last_r)):
        j = (i + 1) % len(last_r)
        f = mb._add_face([last_r[i], last_r[j], apex], c1, 1.0, True)
        if f:
            faces.append(f)
    mb._ensure_outward(faces, p0.lerp(p1, 0.5))
    return faces


def add_rivet_row(mb: HdosMeshBuilder, points, radius: float, color, weights):
    for pt in points:
        mb.add_lobe(pt, (radius, radius, radius), color, weights, subdiv=1, smooth=True)


# ==============================================================================
# GROUP A: FARMYARD & WATERFOWL (5 GLBs)
# ==============================================================================

# ------------------------------------------------------------------------------
# 1. COW (2,400–3,400 tris — Lumbridge creamy-white & brown-patched dairy cow!)
# ------------------------------------------------------------------------------
def build_cow_glb():
    clear_scene()
    bones = [
        ("Root",    (0.0,  0.00, 0.00), (0.0,  0.00, 0.16), None,      None),
        ("Pelvis",  (0.0,  0.34, 0.78), (0.0,  0.02, 0.80), "Root",    None),
        ("Spine",   (0.0,  0.02, 0.80), (0.0, -0.44, 0.84), "Pelvis",  None),
        ("Neck",    (0.0, -0.44, 0.84), (0.0, -0.70, 0.92), "Spine",   None),
        ("Head",    (0.0, -0.70, 0.92), (0.0, -1.02, 0.84), "Neck",    None),
        ("Tail_1",  (0.0,  0.58, 0.90), (0.0,  0.68, 0.62), "Pelvis",  None),
        ("Tail_2",  (0.0,  0.68, 0.62), (0.0,  0.70, 0.30), "Tail_1",  None),
        ("LegFL_U", ( 0.20, -0.38, 0.68), ( 0.20, -0.38, 0.35), "Spine",   None),
        ("LegFL_L", ( 0.20, -0.38, 0.35), ( 0.20, -0.38, 0.02), "LegFL_U", None),
        ("LegFR_U", (-0.20, -0.38, 0.68), (-0.20, -0.38, 0.35), "Spine",   None),
        ("LegFR_L", (-0.20, -0.38, 0.35), (-0.20, -0.38, 0.02), "LegFR_U", None),
        ("LegBL_U", ( 0.20,  0.42, 0.70), ( 0.20,  0.47, 0.36), "Pelvis",  None),
        ("LegBL_L", ( 0.20,  0.47, 0.36), ( 0.20,  0.43, 0.02), "LegBL_U", None),
        ("LegBR_U", (-0.20,  0.42, 0.70), (-0.20,  0.47, 0.36), "Pelvis",  None),
        ("LegBR_L", (-0.20,  0.47, 0.36), (-0.20,  0.43, 0.02), "LegBR_U", None),
    ]
    arm_obj = create_armature("CowRig", bones)
    mb = HdosMeshBuilder("Cow_Body")
    mb_metal = HdosMeshBuilder("Cow_Bell")

    c_cream = "#F4EEE0"
    c_cream_s = "#E5DBC8"
    c_brown = "#6A4024"
    c_brown_d = "#4C2B16"
    c_pink = "#E9A4AC"
    c_pink_d = "#CF808B"
    c_horn = "#E4DAC0"
    c_horn_tip = "#4C443B"
    c_hoof = "#2D2724"
    c_collar = "#563218"
    c_brass = "#E4B83A"

    pw = {"Pelvis": 1.0}
    sw = {"Spine": 1.0}
    nw = {"Neck": 1.0}
    hw = {"Head": 1.0}

    # Organic dairy-cow brown patch pattern (iconic Lumbridge brown-and-cream cow!)
    patches = (
        (Vector(( 0.22,  0.14, 0.86)), 0.29),
        (Vector((-0.24, -0.22, 0.90)), 0.31),
        (Vector(( 0.02,  0.46, 0.92)), 0.24),
        (Vector((-0.18,  0.32, 0.76)), 0.20),
        (Vector(( 0.16, -0.44, 0.88)), 0.22),
    )

    def cow_patch_color(fc, *_args):
        for pc, pr in patches:
            d = (fc - pc).length
            if d < pr * 0.78:
                return c_brown_d if fc.z > 0.98 else c_brown
            if d < pr:
                return c_brown
        if fc.z < 0.56:
            return c_cream_s
        return c_cream

    # Plump sculpted dairy-cow torso: rounded rump, deep milk-full barrel, raised shoulder withers, chest brisket
    torso_secs = [
        {"y":  0.61, "z": 0.84, "rx": 0.14, "rz_top": 0.14, "rz_bot": 0.16, "w": pw, "pitch_deg": 0.0},
        {"y":  0.52, "z": 0.83, "rx": 0.26, "rz_top": 0.21, "rz_bot": 0.24, "w": pw, "pitch_deg": 0.0},
        {"y":  0.34, "z": 0.81, "rx": 0.32, "rz_top": 0.24, "rz_bot": 0.29, "w": pw, "ridge": 0.025, "pitch_deg": 0.0},
        {"y":  0.12, "z": 0.79, "rx": 0.35, "rz_top": 0.24, "rz_bot": 0.33, "w": {"Pelvis": 0.55, "Spine": 0.45}, "ridge": 0.02, "pitch_deg": 0.0},
        {"y": -0.10, "z": 0.80, "rx": 0.34, "rz_top": 0.25, "rz_bot": 0.32, "w": {"Pelvis": 0.20, "Spine": 0.80}, "ridge": 0.02, "pitch_deg": 0.0},
        {"y": -0.32, "z": 0.83, "rx": 0.32, "rz_top": 0.28, "rz_bot": 0.30, "w": sw, "ridge": 0.035, "pitch_deg": 0.0},
        {"y": -0.50, "z": 0.84, "rx": 0.24, "rz_top": 0.23, "rz_bot": 0.24, "w": {"Spine": 0.70, "Neck": 0.30}, "pitch_deg": 0.0},
        {"y": -0.59, "z": 0.82, "rx": 0.15, "rz_top": 0.15, "rz_bot": 0.16, "w": {"Spine": 0.45, "Neck": 0.55}, "pitch_deg": 0.0},
    ]
    add_spine_loft(mb, torso_secs, color=c_cream, n_sides=16, color_fn=cow_patch_color)

    # Sculpted muscular shoulder & hip haunch masses
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.23, -0.34, 0.79), (0.13, 0.17, 0.19), c_brown if sx < 0 else c_cream, sw, subdiv=2, smooth=True)
        mb.add_lobe((sx * 0.22,  0.40, 0.81), (0.14, 0.19, 0.19), c_cream if sx < 0 else c_brown, pw, subdiv=2, smooth=True)

    # Muscular arched neck with characteristic hanging dairy dewlap skin fold
    neck_secs = [
        {"y": -0.45, "z": 0.85, "rx": 0.18, "rz_top": 0.19, "rz_bot": 0.22, "w": {"Spine": 0.40, "Neck": 0.60}},
        {"y": -0.58, "z": 0.88, "rx": 0.16, "rz_top": 0.17, "rz_bot": 0.22, "w": nw},
        {"y": -0.71, "z": 0.92, "rx": 0.145, "rz_top": 0.16, "rz_bot": 0.17, "w": {"Neck": 0.50, "Head": 0.50}},
    ]
    add_spine_loft(mb, neck_secs, color=c_cream, n_sides=12, color_fn=lambda fc, *_: c_brown if (fc.x > 0.03 and fc.z > 0.84) else c_cream)
    # Soft dewlap fold hanging beneath throat
    mb.add_lobe((0.0, -0.58, 0.69), (0.065, 0.16, 0.10), c_cream_s, nw, subdiv=2, smooth=True)

    # Leather neck strap collar + gleaming brass Lumbridge cowbell!
    mb.add_ring(
        (0.0, -0.59, 0.86),
        major_radius=0.185,
        minor_radius=0.022,
        color=c_collar,
        major_seg=14,
        minor_seg=6,
        weights=nw,
        rot_euler=(math.radians(76), 0.0, 0.0),
    )
    mb_metal.add_loft(
        [
            {"c": (0.0, -0.63, 0.575), "rx": 0.060, "ry": 0.044, "n": 10, "w": nw},
            {"c": (0.0, -0.63, 0.635), "rx": 0.052, "ry": 0.038, "n": 10, "w": nw},
            {"c": (0.0, -0.62, 0.695), "rx": 0.034, "ry": 0.026, "n": 10, "w": nw},
        ],
        color=c_brass,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )
    mb_metal.add_lobe((0.0, -0.63, 0.575), (0.018, 0.018, 0.022), "#9E7820", nw, subdiv=1, smooth=True)  # Clapper

    # Expressive bovine head: broad brow crown, white blaze, warm brown cheek patch, wide soft pink muzzle!
    def cow_head_color(fc, *_args):
        if fc.y < -0.945:
            return c_pink
        if fc.y < -0.90 and fc.z < 0.84:
            return c_pink_d
        if abs(fc.x) < 0.055 and fc.z > 0.88:
            return c_cream  # Cute white forehead blaze
        if fc.x > 0.045 and fc.y > -0.92:
            return c_brown
        if fc.x < -0.055 and fc.z > 0.94:
            return c_brown_d
        return c_cream

    head_secs = [
        {"y": -0.68, "z": 0.96, "rx": 0.145, "rz_top": 0.145, "rz_bot": 0.135, "w": {"Neck": 0.25, "Head": 0.75}, "pitch_deg": -14.0},
        {"y": -0.80, "z": 0.94, "rx": 0.150, "rz_top": 0.140, "rz_bot": 0.125, "w": hw, "pitch_deg": -18.0},
        {"y": -0.92, "z": 0.89, "rx": 0.122, "rz_top": 0.108, "rz_bot": 0.105, "w": hw, "pitch_deg": -20.0},
        {"y": -1.03, "z": 0.83, "rx": 0.132, "rz_top": 0.092, "rz_bot": 0.088, "w": hw, "belly_flat": 0.20, "pitch_deg": -16.0},
        {"y": -1.09, "z": 0.81, "rx": 0.100, "rz_top": 0.068, "rz_bot": 0.062, "w": hw, "pitch_deg": -14.0},
    ]
    add_spine_loft(mb, head_secs, color=c_cream, n_sides=14, color_fn=cow_head_color)
    # Soft pink snout nostrils & lower chin lip
    mb.add_lobe((0.0, -1.03, 0.755), (0.086, 0.065, 0.036), c_pink_d, hw, subdiv=1, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.054, -1.088, 0.822), (0.022, 0.016, 0.018), "#5E3238", hw, subdiv=1, smooth=True)
        # Expressive dark cow eyes with soft lid & white highlight
        add_eye_unit(
            mb,
            (sx * 0.126, -0.845, 0.968),
            radius=0.026,
            iris_color="#3E2818",
            pupil_color="#0E0C0C",
            lid_color=c_brown if sx > 0 else c_cream_s,
            weights=hw,
            gaze=(sx * 0.62, -0.78, 0.04),
            pupil_shape="horiz",
            catchlight=True,
        )
        # Sculpted floppy cupped ears (outer brown/cream, inner pink!)
        ear_col = c_brown if sx > 0 else c_brown_d
        mb.add_limb(
            [
                ((sx * 0.135, -0.73, 1.00), 0.036, 0.024, hw),
                ((sx * 0.235, -0.74, 0.985), 0.044, 0.020, hw),
                ((sx * 0.305, -0.76, 0.945), 0.026, 0.014, hw),
                ((sx * 0.335, -0.77, 0.915), 0.008, 0.006, hw),
            ],
            color=ear_col,
            n_sides=8,
            smooth=True,
        )
        mb.add_lobe(
            (sx * 0.225, -0.762, 0.972),
            (0.052, 0.012, 0.022),
            c_pink,
            hw,
            subdiv=1,
            rot_euler=(0.0, sx * math.radians(18), sx * math.radians(-12)),
            smooth=True,
        )
        # Curved ivory horns sweeping outward then gracefully up & forward
        mb.add_horn(
            [
                ((sx * 0.095, -0.72, 1.065), 0.034),
                ((sx * 0.175, -0.74, 1.110), 0.027),
                ((sx * 0.225, -0.78, 1.185), 0.018),
                ((sx * 0.210, -0.83, 1.265), 0.004),
            ],
            color=c_horn,
            tip_color=c_horn_tip,
            n_sides=8,
            weights=hw,
            smooth=True,
        )
    # Fluffy brown crown tuft between horns
    for dx, dy in ((-0.03, -0.75), (0.0, -0.77), (0.03, -0.75)):
        mb.add_fur_tuft((dx, dy, 1.08), (dx * 0.8, -0.7, 0.5), 0.085, 0.045, c_brown, c_cream, hw)

    # Dangling pink dairy udder with 4 tapered sculpted teats!
    mb.add_lobe((0.0, 0.23, 0.505), (0.145, 0.155, 0.105), c_pink, pw, subdiv=2, smooth=True)
    for tx in (-0.058, 0.058):
        for ty in (0.175, 0.285):
            mb.add_cone(
                (tx, ty, 0.435),
                radius_bottom=0.017,
                radius_top=0.011,
                height=0.068,
                color=c_pink_d,
                n_sides=7,
                weights=pw,
                rot_euler=(math.radians(180), 0.0, 0.0),
                smooth=True,
            )

    # Long swishing articulated tail with multi-tuft bushy brown switch
    mb.add_limb(
        [
            ((0.0, 0.60, 0.89), 0.036, 0.036, {"Pelvis": 0.40, "Tail_1": 0.60}),
            ((0.0, 0.70, 0.74), 0.026, 0.026, {"Tail_1": 1.0}),
            ((0.0, 0.75, 0.56), 0.022, 0.022, {"Tail_1": 0.45, "Tail_2": 0.55}),
            ((0.0, 0.76, 0.34), 0.018, 0.018, {"Tail_2": 1.0}),
        ],
        color=c_cream,
        n_sides=8,
        smooth=True,
    )
    mb.add_lobe((0.0, 0.76, 0.275), (0.048, 0.050, 0.092), c_brown_d, {"Tail_2": 1.0}, subdiv=2, smooth=True)
    for ang_i in range(4):
        ang = ang_i * math.pi * 0.5 + 0.4
        mb.add_fur_tuft(
            (math.cos(ang) * 0.022, 0.76 + math.sin(ang) * 0.022, 0.24),
            (math.cos(ang) * 0.25, math.sin(ang) * 0.25, -1.0),
            0.10,
            0.036,
            c_brown,
            c_brown_d,
            {"Tail_2": 1.0},
        )

    # 4 articulated dairy cow legs with cloven hooves planted cleanly at Z=0.000
    for tag, sx, y0, yk, yf, parent_b, col_u in (
        ("FL",  1.0, -0.38, -0.37, -0.38, "Spine",  c_cream),
        ("FR", -1.0, -0.38, -0.37, -0.38, "Spine",  c_brown),
        ("BL",  1.0,  0.42,  0.47,  0.43, "Pelvis", c_brown),
        ("BR", -1.0,  0.42,  0.47,  0.43, "Pelvis", c_cream),
    ):
        lu, ll = f"Leg{tag}_U", f"Leg{tag}_L"
        add_hoof_leg(
            mb,
            hip_pt=(sx * 0.165, y0, 0.72),
            knee_pt=(sx * 0.195, yk, 0.35),
            ankle_pt=(sx * 0.195, yf, 0.11),
            foot_pt=(sx * 0.195, yf, 0.00),
            r_hip=(0.088, 0.102),
            r_knee=(0.058, 0.064),
            r_ankle=(0.046, 0.050),
            r_hoof=(0.060, 0.068),
            col_upper=col_u,
            col_lower=c_cream,
            col_hoof=c_hoof,
            w_hip_blend={parent_b: 0.35, lu: 0.65},
            w_upper={lu: 1.0},
            w_knee_blend={lu: 0.50, ll: 0.50},
            w_lower={ll: 1.0},
            n_sides=10,
            cloven=True,
        )

    mb.finalize(make_hdos_material("HDOS_Cow", pbr="fur"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Cow_Bell", pbr="gold"), arm_obj)

    # 1. Idle (90f): Iconic grazing head-dip to nibble grass, chew, look up & swish tail!
    i_up = {
        "Pelvis": (0, 0, 0), "Spine": (2, 0, 0), "Neck": (8, 0, 4), "Head": (10, 0, 6),
        "Tail_1": (-6, 16, 0), "Tail_2": (-8, 26, 0),
    }
    i_graze1 = {
        "Pelvis": (2, 2, 0), "Spine": (6, 2, 0), "Neck": (46, 0, 8), "Head": (24, 0, 10),
        "Tail_1": (-8, -22, 0), "Tail_2": (-10, -32, 0),
    }
    i_graze2 = {
        "Pelvis": (2, -2, 0), "Spine": (7, -2, 0), "Neck": (50, 0, -8), "Head": (20, 0, -10),
        "Tail_1": (-6, 22, 0), "Tail_2": (-8, 30, 0),
    }
    i_look = {
        "Pelvis": (-1, 1, 0), "Spine": (-2, 0, -3), "Neck": (-4, 0, -12), "Head": (-4, 0, -14),
        "Tail_1": (-6, -16, 0), "Tail_2": (-8, -22, 0),
    }
    author_checked_action(arm_obj, "idle", 90, [
        (0,  i_up,     {"Pelvis": (0, 0,  0.008)}),
        (24, i_graze1, {"Pelvis": (0, 0, -0.016)}),
        (46, i_graze2, {"Pelvis": (0, 0, -0.014)}),
        (68, i_look,   {"Pelvis": (0, 0,  0.014)}),
        (90, i_up,     {"Pelvis": (0, 0,  0.008)}),
    ])

    # 2. Walk (40f): Authentic 4-beat bovine walk (BL -> FL -> BR -> FR phase offsets!)
    w0 = {
        "Pelvis": (1, 2, -3), "Spine": (2, -2, 3), "Neck": (10, 0, 4), "Head": (6, 0, 2),
        "LegBL_U": quad_leg(24),  "LegBL_L": quad_leg(-10),
        "LegFL_U": quad_leg(6),   "LegFL_L": quad_leg(-30),
        "LegBR_U": quad_leg(-20), "LegBR_L": quad_leg(-20),
        "LegFR_U": quad_leg(-6),  "LegFR_L": quad_leg(-4),
        "Tail_1": (-10, 14, 0), "Tail_2": (-8, 18, 0),
    }
    w1 = {
        "Pelvis": (0, 0, 0), "Spine": (1, 0, 0), "Neck": (14, 0, 0), "Head": (8, 0, 0),
        "LegBL_U": quad_leg(6),   "LegBL_L": quad_leg(-6),
        "LegFL_U": quad_leg(24),  "LegFL_L": quad_leg(-10),
        "LegBR_U": quad_leg(4),   "LegBR_L": quad_leg(-34),
        "LegFR_U": quad_leg(-22), "LegFR_L": quad_leg(-18),
        "Tail_1": (-8, 0, 0), "Tail_2": (-6, -4, 0),
    }
    w2 = {
        "Pelvis": (1, -2, 3), "Spine": (2, 2, -3), "Neck": (10, 0, -4), "Head": (6, 0, -2),
        "LegBR_U": quad_leg(24),  "LegBR_L": quad_leg(-10),
        "LegFR_U": quad_leg(6),   "LegFR_L": quad_leg(-30),
        "LegBL_U": quad_leg(-20), "LegBL_L": quad_leg(-20),
        "LegFL_U": quad_leg(-6),  "LegFL_L": quad_leg(-4),
        "Tail_1": (-10, -14, 0), "Tail_2": (-8, -18, 0),
    }
    w3 = {
        "Pelvis": (0, 0, 0), "Spine": (1, 0, 0), "Neck": (14, 0, 0), "Head": (8, 0, 0),
        "LegBR_U": quad_leg(6),   "LegBR_L": quad_leg(-6),
        "LegFR_U": quad_leg(24),  "LegFR_L": quad_leg(-10),
        "LegBL_U": quad_leg(4),   "LegBL_L": quad_leg(-34),
        "LegFL_U": quad_leg(-22), "LegFL_L": quad_leg(-18),
        "Tail_1": (-8, 0, 0), "Tail_2": (-6, 4, 0),
    }
    author_checked_action(arm_obj, "walk", 40, [
        (0,  w0, {"Pelvis": (0, 0, -0.016)}),
        (10, w1, {"Pelvis": (0, 0,  0.018)}),
        (20, w2, {"Pelvis": (0, 0, -0.016)}),
        (30, w3, {"Pelvis": (0, 0,  0.018)}),
        (40, w0, {"Pelvis": (0, 0, -0.016)}),
    ])

    # 3. Attack (28f): Head-lowering horn gore butt!
    a_wind = {
        "Spine": (-6, 0, 0), "Neck": (38, 0, 0), "Head": (28, 0, 0),
        "LegFL_U": quad_leg(-18), "LegFR_U": quad_leg(-18), "Tail_1": (16, 0, 0),
    }
    a_gore = {
        "Spine": (10, 0, 0), "Neck": (-22, 0, 6), "Head": (-24, 0, 8),
        "LegFL_U": quad_leg(24), "LegFR_U": quad_leg(24), "Tail_1": (22, -16, 0),
    }
    author_checked_action(arm_obj, "attack", 28, [
        (0,  i_up,   {"Pelvis": (0, 0, 0)}),
        (9,  a_wind, {"Pelvis": (0,  0.08, -0.04)}),
        (15, a_gore, {"Pelvis": (0, -0.18,  0.03)}),
        (28, i_up,   {"Pelvis": (0, 0, 0)}),
    ])

    # 4. Death (48f): Stagger & side collapse
    d1 = {
        "Pelvis": (10, 18, 0), "Neck": (32, 12, 0),
        "LegFL_U": quad_leg(36), "LegFL_L": quad_leg(-72),
        "LegFR_U": quad_leg(30), "LegFR_L": quad_leg(-68),
    }
    d2 = {
        "Root": (0, 86, 4), "Neck": (18, 8, 0), "Head": (14, 0, 0),
        "LegFL_U": quad_leg(22, -14), "LegFR_U": quad_leg(-12, 14),
        "LegBL_U": quad_leg(18, -12), "LegBR_U": quad_leg(-10, 12),
    }
    author_checked_action(arm_obj, "death", 48, [
        (0,  i_up, {"Root": (0, 0, 0), "Pelvis": (0, 0, 0)}),
        (14, d1,   {"Root": (0, 0, 0), "Pelvis": (0, 0, -0.22)}),
        (32, d2,   {"Root": (0.28, 0, 0.28), "Pelvis": (0, 0, 0)}),
        (48, d2,   {"Root": (0.28, 0, 0.28), "Pelvis": (0, 0, 0)}),
    ])

    out = NPC_OUT_DIR / "cow.glb"
    export_glb(out)
    return out


# ------------------------------------------------------------------------------
# 2. CHICKEN (1,800–2,600 tris — Plump Lumbridge hen w/ scalloped feathers!)
# ------------------------------------------------------------------------------
def build_chicken_glb():
    clear_scene()
    bones = [
        ("Root",    (0.0,  0.00, 0.00), (0.0,  0.00, 0.08), None,      None),
        ("Body",    (0.0,  0.02, 0.25), (0.0, -0.16, 0.30), "Root",    None),
        ("Neck",    (0.0, -0.14, 0.32), (0.0, -0.18, 0.46), "Body",    None),
        ("Head",    (0.0, -0.18, 0.46), (0.0, -0.26, 0.52), "Neck",    None),
        ("Tail",    (0.0,  0.18, 0.31), (0.0,  0.32, 0.46), "Body",    None),
        ("Wing_L",  ( 0.13, -0.02, 0.28), ( 0.22,  0.08, 0.25), "Body", None),
        ("Wing_R",  (-0.13, -0.02, 0.28), (-0.22,  0.08, 0.25), "Body", None),
        ("LegL_U",  ( 0.072, 0.00, 0.19), ( 0.072, 0.02, 0.10), "Body", None),
        ("LegL_L",  ( 0.072, 0.02, 0.10), ( 0.072,-0.01, 0.01), "LegL_U", None),
        ("LegR_U",  (-0.072, 0.00, 0.19), (-0.072, 0.02, 0.10), "Body", None),
        ("LegR_L",  (-0.072, 0.02, 0.10), (-0.072,-0.01, 0.01), "LegR_U", None),
    ]
    arm_obj = create_armature("ChickenRig", bones)
    mb = HdosMeshBuilder("Chicken_Body")

    c_white = "#F5F1E5"
    c_cream = "#E6DEC8"
    c_buff = "#D5C3A2"
    c_comb = "#CE2422"
    c_comb_d = "#9B1818"
    c_beak = "#EBA524"
    c_foot = "#E09622"

    bw, nw, hw, tw = {"Body": 1.0}, {"Neck": 1.0}, {"Head": 1.0}, {"Tail": 1.0}

    # Plump farmyard hen pear-shaped torso
    body_secs = [
        {"y":  0.22, "z": 0.31, "rx": 0.078, "rz_top": 0.075, "rz_bot": 0.068, "w": {"Body": 0.55, "Tail": 0.45}},
        {"y":  0.12, "z": 0.27, "rx": 0.145, "rz_top": 0.120, "rz_bot": 0.115, "w": bw},
        {"y": -0.02, "z": 0.25, "rx": 0.160, "rz_top": 0.125, "rz_bot": 0.132, "w": bw},
        {"y": -0.14, "z": 0.28, "rx": 0.135, "rz_top": 0.115, "rz_bot": 0.120, "w": {"Body": 0.75, "Neck": 0.25}},
        {"y": -0.21, "z": 0.31, "rx": 0.075, "rz_top": 0.070, "rz_bot": 0.072, "w": {"Body": 0.40, "Neck": 0.60}},
    ]
    add_spine_loft(
        mb,
        body_secs,
        color=c_white,
        n_sides=14,
        color_fn=lambda fc, *_: c_cream if fc.z < 0.22 else (c_buff if (fc.y > 0.13 and fc.z > 0.30) else c_white),
    )

    # Feathered arched neck + scalloped hackle feather collar!
    mb.add_limb(
        [
            ((0.0, -0.14, 0.32), 0.088, 0.085, {"Body": 0.40, "Neck": 0.60}),
            ((0.0, -0.17, 0.40), 0.066, 0.068, nw),
            ((0.0, -0.19, 0.48), 0.056, 0.060, {"Neck": 0.40, "Head": 0.60}),
        ],
        color=c_white,
        n_sides=12,
        smooth=True,
    )
    for ki in range(8):
        ang = 2.0 * math.pi * ki / 8.0
        ox = math.cos(ang) * 0.068
        oy = -0.16 + math.sin(ang) * 0.068
        add_feather_blade(
            mb,
            origin=(ox, oy, 0.38),
            direction=(math.cos(ang) * 0.45, math.sin(ang) * 0.45, -1.0),
            up_hint=(math.cos(ang), math.sin(ang), 0.3),
            length=0.078,
            width=0.036,
            thickness=0.008,
            arch=0.006,
            color_base=c_white,
            color_tip=c_cream,
            weights={"Neck": 0.65, "Body": 0.35},
        )

    # Expressive round hen head, scalloped 5-lobe crimson comb, twin wattles, eyes & two-part golden beak
    mb.add_lobe((0.0, -0.20, 0.505), (0.066, 0.078, 0.068), c_white, hw, subdiv=2, smooth=True)
    # 5-lobe scalloped crimson comb ridge along crown
    for ci, (cy, cz, rz) in enumerate((
        (-0.255, 0.562, 0.026),
        (-0.228, 0.580, 0.038),
        (-0.198, 0.588, 0.044),
        (-0.168, 0.580, 0.038),
        (-0.142, 0.564, 0.028),
    )):
        mb.add_lobe((0.0, cy, cz), (0.015, 0.020, rz), c_comb if ci % 2 == 0 else c_comb_d, hw, subdiv=1, smooth=True)
    # Twin crimson wattles + cute cheek ear-lobes
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.020, -0.248, 0.448), (0.015, 0.018, 0.030), c_comb, hw, subdiv=1, smooth=True)
        mb.add_lobe((sx * 0.056, -0.198, 0.482), (0.014, 0.016, 0.014), c_comb_d, hw, subdiv=1, smooth=True)
        add_eye_unit(
            mb,
            (sx * 0.055, -0.232, 0.518),
            radius=0.016,
            iris_color="#E4A222",
            pupil_color="#101012",
            lid_color=c_cream,
            weights=hw,
            gaze=(sx * 0.72, -0.68, 0.05),
            catchlight=True,
        )
    # Sculpted hooked upper & lower golden beak
    mb.add_horn(
        [
            ((0.0, -0.268, 0.506), 0.024, 0.018, hw),
            ((0.0, -0.312, 0.502), 0.016, 0.012, hw),
            ((0.0, -0.348, 0.488), 0.003, 0.003, hw),
        ],
        color=c_beak,
        tip_color="#C97E18",
        n_sides=7,
        weights=hw,
        smooth=True,
    )
    mb.add_horn(
        [
            ((0.0, -0.266, 0.486), 0.018, 0.012, hw),
            ((0.0, -0.304, 0.482), 0.012, 0.008, hw),
            ((0.0, -0.330, 0.480), 0.003, 0.003, hw),
        ],
        color="#D68E1A",
        tip_color="#B46F14",
        n_sides=6,
        weights=hw,
        smooth=True,
    )

    # Layered scalloped wing plumage on Wing_L & Wing_R
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ww = {f"Wing_{side}": 1.0}
        # Wing shoulder pillow
        mb.add_lobe(
            (sx * 0.145, 0.00, 0.275),
            (0.044, 0.120, 0.072),
            c_white,
            ww,
            subdiv=2,
            rot_euler=(0.0, sx * math.radians(-14), sx * math.radians(-10)),
            smooth=True,
        )
        # Upper covert feather row (4 overlapping blades)
        for fi in range(4):
            fy = -0.055 + fi * 0.042
            fz = 0.285 - fi * 0.010
            add_feather_blade(
                mb,
                origin=(sx * 0.168, fy, fz),
                direction=(sx * 0.12, 0.94, -0.30 - fi * 0.04),
                up_hint=(sx * 0.95, 0.0, 0.30),
                length=0.115,
                width=0.044,
                thickness=0.008,
                arch=0.010,
                color_base=c_white,
                color_tip=c_cream,
                weights=ww,
            )
        # Lower primary flight feather row (4 longer scalloped tips)
        for fi in range(4):
            fy = -0.025 + fi * 0.038
            fz = 0.252 - fi * 0.010
            add_feather_blade(
                mb,
                origin=(sx * 0.172, fy, fz),
                direction=(sx * 0.06, 0.96, -0.22 - fi * 0.03),
                up_hint=(sx * 0.96, 0.0, 0.25),
                length=0.145,
                width=0.040,
                thickness=0.007,
                arch=0.012,
                color_base=c_cream,
                color_tip=c_buff,
                weights=ww,
            )

    # Plump fanned layered tail plumage (7 fanned scalloped blades + curved upper coverts!)
    for ti in range(7):
        u = (ti / 6.0) * 2.0 - 1.0
        ang_x = u * 0.38
        ang_z = 0.72 - 0.16 * (u * u)
        add_feather_blade(
            mb,
            origin=(u * 0.045, 0.205, 0.315),
            direction=(ang_x, 0.78, ang_z),
            up_hint=(0.0, -0.5, 0.86),
            length=0.195 - 0.028 * (u * u),
            width=0.048,
            thickness=0.009,
            arch=-0.018,
            color_base=c_white,
            color_tip=c_buff if ti in (0, 3, 6) else c_cream,
            weights=tw,
        )
    for ti in (-1, 0, 1):
        add_feather_blade(
            mb,
            origin=(ti * 0.032, 0.195, 0.340),
            direction=(ti * 0.16, 0.65, 0.85),
            up_hint=(0.0, -0.6, 0.8),
            length=0.165,
            width=0.042,
            thickness=0.008,
            arch=-0.024,
            color_base=c_cream,
            color_tip=c_buff,
            weights=tw,
        )

    # Feathered drumsticks + nimble golden shanks + 3-forward & 1-rear scratching toes at Z=0.000
    for side, sx in (("L", 1.0), ("R", -1.0)):
        lu, ll = f"Leg{side}_U", f"Leg{side}_L"
        mb.add_lobe((sx * 0.072, 0.00, 0.175), (0.046, 0.056, 0.058), c_cream, {"Body": 0.35, lu: 0.65}, subdiv=2, smooth=True)
        mb.add_limb(
            [
                ((sx * 0.072,  0.005, 0.155), 0.022, 0.022, {lu: 1.0}),
                ((sx * 0.072,  0.022, 0.095), 0.014, 0.014, {lu: 0.50, ll: 0.50}),
                ((sx * 0.072, -0.008, 0.014), 0.012, 0.012, {ll: 1.0}),
            ],
            color=c_foot,
            n_sides=8,
            smooth=True,
        )
        add_webbed_foot(
            mb,
            ankle_xy=(sx * 0.072, -0.008),
            toe_len=0.088,
            spread_deg=32.0,
            color_toe=c_foot,
            color_web=None,
            weights={ll: 1.0},
            toe_r=0.009,
            n_toes=3,
            rear_toe_len=0.040,
        )

    mb.finalize(make_hdos_material("HDOS_Chicken", pbr="matte"), arm_obj)

    # 1. Idle (72f): Lively farmyard double-peck + alert look around!
    i_alert = {"Body": (0, 0, 0), "Neck": (-6, 0, 8), "Head": (6, 0, 12), "Tail": (6, 0, 4)}
    i_peck = {"Body": (24, 0, 0), "Neck": (46, 0, 0), "Head": (28, 0, 0), "Tail": (16, 0, 0), "Wing_L": (0, -8, 0), "Wing_R": (0, 8, 0)}
    i_mid = {"Body": (10, 0, 0), "Neck": (18, 0, -4), "Head": (10, 0, -6), "Tail": (8, 0, -4)}
    i_look = {"Body": (-4, 0, 0), "Neck": (-10, 0, -16), "Head": (4, 0, -18), "Tail": (-6, 0, -6)}
    author_checked_action(arm_obj, "idle", 72, [
        (0,  i_alert, {"Body": (0, 0,  0.000)}),
        (14, i_peck,  {"Body": (0, 0, -0.028)}),
        (22, i_mid,   {"Body": (0, 0, -0.006)}),
        (30, i_peck,  {"Body": (0, 0, -0.028)}),
        (48, i_look,  {"Body": (0, 0,  0.012)}),
        (72, i_alert, {"Body": (0, 0,  0.000)}),
    ])

    # 2. Walk (24f): Classic head-bobbing scratching chicken strut!
    w1 = {
        "Body": (4, 6, -5), "Neck": (-12, 0, 4), "Head": (12, 0, 2), "Tail": (10, 0, 10),
        "LegL_U": quad_leg(34), "LegL_L": quad_leg(-24),
        "LegR_U": quad_leg(-22), "LegR_L": quad_leg(-10),
        "Wing_L": (0, -6, 0), "Wing_R": (0, 4, 0),
    }
    w2 = {
        "Body": (4, -6, 5), "Neck": (14, 0, -4), "Head": (-10, 0, -2), "Tail": (10, 0, -10),
        "LegR_U": quad_leg(34), "LegR_L": quad_leg(-24),
        "LegL_U": quad_leg(-22), "LegL_L": quad_leg(-10),
        "Wing_L": (0, -4, 0), "Wing_R": (0, 6, 0),
    }
    author_checked_action(arm_obj, "walk", 24, [
        (0,  w1, {"Body": (0, 0,  0.012)}),
        (6,  {"Body": (2, 0, 0), "Neck": (4, 0, 0)}, {"Body": (0, 0, -0.008)}),
        (12, w2, {"Body": (0, 0,  0.012)}),
        (18, {"Body": (2, 0, 0), "Neck": (-6, 0, 0)}, {"Body": (0, 0, -0.008)}),
        (24, w1, {"Body": (0, 0,  0.012)}),
    ])

    # 3. Attack (26f): Furious flapping flutter-hop & beak strike!
    a_up = {
        "Body": (-18, 0, 0), "Neck": (-16, 0, 0), "Head": (-10, 0, 0), "Tail": (-14, 0, 0),
        "Wing_L": (0, -78, 12), "Wing_R": (0, 78, -12),
        "LegL_U": quad_leg(28), "LegR_U": quad_leg(28),
    }
    a_flap = {
        "Body": (16, 0, 0), "Neck": (26, 0, 0), "Head": (18, 0, 0), "Tail": (16, 0, 0),
        "Wing_L": (0, 24, -10), "Wing_R": (0, -24, 10),
        "LegL_U": quad_leg(-18), "LegR_U": quad_leg(-18),
    }
    author_checked_action(arm_obj, "attack", 26, [
        (0,  i_alert, {"Body": (0, 0, 0)}),
        (7,  a_up,    {"Body": (0,  0.02, 0.14)}),
        (13, a_flap,  {"Body": (0, -0.10, 0.08)}),
        (18, a_up,    {"Body": (0, -0.04, 0.06)}),
        (26, i_alert, {"Body": (0, 0, 0)}),
    ])

    # 4. Death (38f): Flutter-flop on side
    d_end = {
        "Root": (0, 86, 6), "Neck": (24, 12, 10), "Head": (14, 0, 0),
        "Wing_L": (0, -48, 0), "Wing_R": (0, 48, 0),
        "LegL_U": quad_leg(24), "LegR_U": quad_leg(-18),
    }
    author_checked_action(arm_obj, "death", 38, [
        (0,  i_alert, {"Root": (0, 0, 0)}),
        (10, a_up,    {"Root": (0, 0, 0.08)}),
        (24, d_end,   {"Root": (0.14, 0, 0.14)}),
        (38, d_end,   {"Root": (0.14, 0, 0.14)}),
    ])

    out = NPC_OUT_DIR / "chicken.glb"
    export_glb(out)
    return out


# ------------------------------------------------------------------------------
# 3 & 4. SHEEP WOOLLY (2,200–3,200 tris) & SHEEP SHEARED (1,800–2,600 tris)
# ------------------------------------------------------------------------------
def _build_sheep_common(woolly: bool):
    clear_scene()
    bones = [
        ("Root",    (0.0,  0.00, 0.00), (0.0,  0.00, 0.12), None,      None),
        ("Pelvis",  (0.0,  0.22, 0.50), (0.0,  0.00, 0.52), "Root",    None),
        ("Spine",   (0.0,  0.00, 0.52), (0.0, -0.28, 0.55), "Pelvis",  None),
        ("Neck",    (0.0, -0.28, 0.56), (0.0, -0.44, 0.67), "Spine",   None),
        ("Head",    (0.0, -0.44, 0.67), (0.0, -0.66, 0.61), "Neck",    None),
        ("Tail",    (0.0,  0.38, 0.52), (0.0,  0.48, 0.38), "Pelvis",  None),
        ("LegFL_U", ( 0.135, -0.22, 0.44), ( 0.135, -0.22, 0.22), "Spine",   None),
        ("LegFL_L", ( 0.135, -0.22, 0.22), ( 0.135, -0.22, 0.02), "LegFL_U", None),
        ("LegFR_U", (-0.135, -0.22, 0.44), (-0.135, -0.22, 0.22), "Spine",   None),
        ("LegFR_L", (-0.135, -0.22, 0.22), (-0.135, -0.22, 0.02), "LegFR_U", None),
        ("LegBL_U", ( 0.135,  0.24, 0.44), ( 0.135,  0.27, 0.22), "Pelvis",  None),
        ("LegBL_L", ( 0.135,  0.27, 0.22), ( 0.135,  0.25, 0.02), "LegBL_U", None),
        ("LegBR_U", (-0.135,  0.24, 0.44), (-0.135,  0.27, 0.22), "Pelvis",  None),
        ("LegBR_L", (-0.135,  0.27, 0.22), (-0.135,  0.25, 0.02), "LegBR_U", None),
    ]
    arm_obj = create_armature("SheepWoollyRig" if woolly else "SheepShearedRig", bones)
    mb = HdosMeshBuilder("Sheep_Body")

    c_wool = "#F2ECE0"
    c_wool_hi = "#FAF7F0"
    c_wool_sh = "#DCD3C0"
    c_skin = "#EDD0C4"
    c_skin_sh = "#DAB5A8"
    c_face = "#322F34"
    c_face_hi = "#49444C"
    c_nose = "#221E22"
    c_hoof = "#242225"

    pw = {"Pelvis": 1.0}
    sw = {"Spine": 1.0}
    nw = {"Neck": 1.0}
    hw = {"Head": 1.0}
    tw = {"Tail": 1.0}

    if woolly:
        # Solid inner core so zero gaps appear between cloud wool puffs
        core_secs = [
            {"y":  0.39, "z": 0.54, "rx": 0.16, "rz_top": 0.16, "rz_bot": 0.15, "w": pw},
            {"y":  0.22, "z": 0.54, "rx": 0.26, "rz_top": 0.23, "rz_bot": 0.21, "w": pw},
            {"y":  0.00, "z": 0.54, "rx": 0.28, "rz_top": 0.24, "rz_bot": 0.22, "w": {"Pelvis": 0.5, "Spine": 0.5}},
            {"y": -0.22, "z": 0.56, "rx": 0.26, "rz_top": 0.23, "rz_bot": 0.21, "w": sw},
            {"y": -0.36, "z": 0.59, "rx": 0.16, "rz_top": 0.16, "rz_bot": 0.15, "w": {"Spine": 0.5, "Neck": 0.5}},
        ]
        add_spine_loft(mb, core_secs, color=c_wool_sh, n_sides=12)

        # Fluffy cloud-sculpted multi-lobe fleece coat (smooth subdiv=2 pillowy wool clouds!)
        puff_specs = [
            # Dorsal cloud puffs (brightest sunlit cream, smooth subdiv=2)
            (( 0.00,  0.28, 0.72), (0.17, 0.15, 0.14), c_wool_hi, pw, 11, 2),
            (( 0.00,  0.08, 0.75), (0.19, 0.17, 0.15), c_wool_hi, {"Pelvis": 0.5, "Spine": 0.5}, 12, 2),
            (( 0.00, -0.14, 0.75), (0.18, 0.16, 0.15), c_wool_hi, sw, 13, 2),
            (( 0.00, -0.31, 0.71), (0.15, 0.14, 0.13), c_wool_hi, {"Spine": 0.55, "Neck": 0.45}, 14, 2),
            # Upper flank puffs (smooth subdiv=2)
            (( 0.21,  0.24, 0.63), (0.14, 0.16, 0.14), c_wool, pw, 15, 2),
            ((-0.21,  0.24, 0.63), (0.14, 0.16, 0.14), c_wool, pw, 16, 2),
            (( 0.23,  0.02, 0.63), (0.15, 0.16, 0.15), c_wool, {"Pelvis": 0.5, "Spine": 0.5}, 17, 2),
            ((-0.23,  0.02, 0.63), (0.15, 0.16, 0.15), c_wool, {"Pelvis": 0.5, "Spine": 0.5}, 18, 2),
            (( 0.21, -0.20, 0.63), (0.14, 0.15, 0.14), c_wool, sw, 19, 2),
            ((-0.21, -0.20, 0.63), (0.14, 0.15, 0.14), c_wool, sw, 20, 2),
            # Lower belly/side puffs
            (( 0.19,  0.16, 0.48), (0.13, 0.16, 0.13), c_wool_sh, pw, 21, 2),
            ((-0.19,  0.16, 0.48), (0.13, 0.16, 0.13), c_wool_sh, pw, 22, 2),
            (( 0.20, -0.10, 0.48), (0.14, 0.17, 0.13), c_wool_sh, sw, 23, 2),
            ((-0.20, -0.10, 0.48), (0.14, 0.17, 0.13), c_wool_sh, sw, 24, 2),
            # Front woolly chest ruff & rear rump puffs
            (( 0.00, -0.36, 0.55), (0.16, 0.13, 0.14), c_wool, {"Spine": 0.6, "Neck": 0.4}, 27, 2),
            (( 0.00, -0.35, 0.66), (0.14, 0.12, 0.12), c_wool_hi, nw, 28, 2),
            (( 0.00,  0.40, 0.58), (0.16, 0.13, 0.14), c_wool, pw, 29, 2),
            (( 0.00,  0.02, 0.39), (0.18, 0.22, 0.10), c_wool_sh, {"Pelvis": 0.5, "Spine": 0.5}, 30, 1),
        ]
        for p_pos, p_rad, p_col, p_w, seed, sub in puff_specs:
            mb.add_lobe(p_pos, p_rad, p_col, p_w, subdiv=sub, jitter=0.05, seed=seed, smooth=True)
        # Cute fluffy bobtail
        mb.add_lobe((0.0, 0.47, 0.50), (0.072, 0.082, 0.095), c_wool, tw, subdiv=2, jitter=0.06, seed=31, smooth=True)
        # Fluffy forehead wool cap & woollen neck ruff
        mb.add_lobe((0.0, -0.44, 0.79), (0.105, 0.105, 0.072), c_wool_hi, hw, subdiv=2, jitter=0.07, seed=32, smooth=True)
        mb.add_lobe((0.0, -0.52, 0.78), (0.075, 0.068, 0.052), c_wool_hi, hw, subdiv=1, jitter=0.07, seed=33, smooth=True)
    else:
        # Comical freshly shorn slender cream-pink sheep body with subtle ribs/hip/shoulder anatomy!
        shorn_secs = [
            {"y":  0.37, "z": 0.52, "rx": 0.095, "rz_top": 0.095, "rz_bot": 0.090, "w": pw},
            {"y":  0.26, "z": 0.53, "rx": 0.165, "rz_top": 0.148, "rz_bot": 0.140, "w": pw, "ridge": 0.014},
            {"y":  0.10, "z": 0.52, "rx": 0.155, "rz_top": 0.142, "rz_bot": 0.135, "w": {"Pelvis": 0.6, "Spine": 0.4}, "ridge": 0.012},
            {"y": -0.06, "z": 0.52, "rx": 0.162, "rz_top": 0.145, "rz_bot": 0.148, "w": {"Pelvis": 0.2, "Spine": 0.8}, "ridge": 0.012},
            {"y": -0.22, "z": 0.54, "rx": 0.170, "rz_top": 0.155, "rz_bot": 0.150, "w": sw, "ridge": 0.016},
            {"y": -0.34, "z": 0.56, "rx": 0.120, "rz_top": 0.120, "rz_bot": 0.115, "w": {"Spine": 0.55, "Neck": 0.45}},
            {"y": -0.40, "z": 0.58, "rx": 0.088, "rz_top": 0.088, "rz_bot": 0.085, "w": nw},
        ]
        add_spine_loft(
            mb,
            shorn_secs,
            color=c_skin,
            n_sides=16,
            color_fn=lambda fc, *_: c_skin_sh if fc.z < 0.46 else c_skin,
        )
        # Subtle bony haunches & shoulder blades on the skinny shorn sheep
        for sx in (-1.0, 1.0):
            mb.add_lobe((sx * 0.13,  0.24, 0.51), (0.072, 0.115, 0.115), c_skin, pw, subdiv=2, smooth=True)
            mb.add_lobe((sx * 0.13, -0.21, 0.53), (0.070, 0.105, 0.112), c_skin, sw, subdiv=2, smooth=True)
        # Slender bare neck
        mb.add_limb(
            [
                ((0.0, -0.32, 0.57), 0.082, 0.088, {"Spine": 0.4, "Neck": 0.6}),
                ((0.0, -0.40, 0.64), 0.068, 0.072, nw),
                ((0.0, -0.46, 0.69), 0.064, 0.068, {"Neck": 0.4, "Head": 0.6}),
            ],
            color=c_skin,
            n_sides=12,
            smooth=True,
        )
        # Skinny bare little tail + comical leftover wool pom-pom tuft on tip!
        mb.add_limb(
            [
                ((0.0, 0.36, 0.53), 0.032, 0.032, {"Pelvis": 0.4, "Tail": 0.6}),
                ((0.0, 0.44, 0.44), 0.022, 0.022, tw),
                ((0.0, 0.48, 0.36), 0.016, 0.016, tw),
            ],
            color=c_skin_sh,
            n_sides=8,
            smooth=True,
        )
        # Comical tiny leftover wool tufts (head pom-pom, tail tip, neck ruff, ankle puffs!)
        for tp, tr, tw_d, sd in (
            ((0.0, -0.45, 0.775), (0.062, 0.064, 0.044), hw, 41),
            ((0.03, -0.48, 0.768), (0.038, 0.036, 0.032), hw, 42),
            ((0.0,  0.48, 0.345), (0.044, 0.046, 0.048), tw, 43),
            ((0.0, -0.35, 0.655), (0.062, 0.048, 0.040), nw, 44),
            ((0.0, -0.26, 0.692), (0.052, 0.055, 0.036), sw, 45),
        ):
            mb.add_lobe(tp, tr, c_wool_hi, tw_d, subdiv=2, jitter=0.09, seed=sd, smooth=True)

    # Matching cute dark sheep head, muzzle, floppy bent ears & gentle expressive eyes!
    head_secs = [
        {"y": -0.41, "z": 0.69, "rx": 0.098, "rz_top": 0.095, "rz_bot": 0.088, "w": {"Neck": 0.25, "Head": 0.75}, "pitch_deg": -22.0},
        {"y": -0.51, "z": 0.67, "rx": 0.102, "rz_top": 0.092, "rz_bot": 0.082, "w": hw, "pitch_deg": -24.0},
        {"y": -0.62, "z": 0.62, "rx": 0.078, "rz_top": 0.072, "rz_bot": 0.066, "w": hw, "pitch_deg": -22.0},
        {"y": -0.71, "z": 0.58, "rx": 0.062, "rz_top": 0.052, "rz_bot": 0.046, "w": hw, "pitch_deg": -18.0},
    ]
    add_spine_loft(
        mb,
        head_secs,
        color=c_face,
        n_sides=14,
        color_fn=lambda fc, *_: c_nose if fc.y < -0.67 else (c_face_hi if fc.z > 0.66 else c_face),
    )
    # Cute dark snout tip & nostrils
    mb.add_lobe((0.0, -0.725, 0.578), (0.042, 0.026, 0.028), c_nose, hw, subdiv=1, smooth=True)
    for sx in (-1.0, 1.0):
        add_eye_unit(
            mb,
            (sx * 0.088, -0.545, 0.692),
            radius=0.020,
            iris_color="#B88E46",
            pupil_color="#0D0C0E",
            lid_color=c_face_hi,
            weights=hw,
            gaze=(sx * 0.68, -0.72, 0.06),
            pupil_shape="horiz",
            catchlight=True,
        )
        # Cute floppy curved sheep ears
        mb.add_limb(
            [
                ((sx * 0.095, -0.45, 0.725), 0.026, 0.018, hw),
                ((sx * 0.175, -0.46, 0.695), 0.032, 0.016, hw),
                ((sx * 0.225, -0.48, 0.635), 0.022, 0.012, hw),
                ((sx * 0.242, -0.49, 0.595), 0.008, 0.006, hw),
            ],
            color=c_face,
            n_sides=8,
            smooth=True,
        )
        mb.add_lobe(
            (sx * 0.170, -0.478, 0.682),
            (0.036, 0.009, 0.018),
            "#6B525A",
            hw,
            subdiv=1,
            rot_euler=(0.0, sx * math.radians(28), sx * math.radians(-10)),
            smooth=True,
        )

    # 4 slender articulated dark sheep legs with cloven hooves at Z=0.000
    for tag, sx, y0, yk, yf, pb in (
        ("FL",  1.0, -0.22, -0.21, -0.22, "Spine"),
        ("FR", -1.0, -0.22, -0.21, -0.22, "Spine"),
        ("BL",  1.0,  0.24,  0.27,  0.25, "Pelvis"),
        ("BR", -1.0,  0.24,  0.27,  0.25, "Pelvis"),
    ):
        lu, ll = f"Leg{tag}_U", f"Leg{tag}_L"
        add_hoof_leg(
            mb,
            hip_pt=(sx * (0.115 if woolly else 0.100), y0, 0.47),
            knee_pt=(sx * 0.125, yk, 0.22),
            ankle_pt=(sx * 0.125, yf, 0.075),
            foot_pt=(sx * 0.125, yf, 0.000),
            r_hip=(0.050 if woolly else 0.044, 0.058 if woolly else 0.052),
            r_knee=(0.036, 0.040),
            r_ankle=(0.029, 0.031),
            r_hoof=(0.040, 0.046),
            col_upper=c_wool_sh if woolly else c_skin_sh,
            col_lower=c_face,
            col_hoof=c_hoof,
            w_hip_blend={pb: 0.35, lu: 0.65},
            w_upper={lu: 1.0},
            w_knee_blend={lu: 0.50, ll: 0.50},
            w_lower={ll: 1.0},
            n_sides=10,
            cloven=True,
        )
        # Cute little leftover ankle wool cuff on freshly sheared sheep!
        if not woolly:
            mb.add_lobe((sx * 0.125, yf, 0.115), (0.040, 0.042, 0.026), c_wool, {ll: 1.0}, subdiv=1, jitter=0.08, seed=50 + int(sx * 3), smooth=True)

    mb.finalize(make_hdos_material("HDOS_SheepWoolly" if woolly else "HDOS_SheepSheared", pbr="fur" if woolly else "matte"), arm_obj)

    # 1. Idle (80f): Grazing head-dip (plus cute cold shiver on freshly shorn sheep!)
    i_up = {"Pelvis": (0, 0, 0), "Spine": (2, 0, 0), "Neck": (6, 0, 4), "Head": (6, 0, 6), "Tail": (-6, 0, 8)}
    i_dip = {"Pelvis": (2, 1, 0), "Spine": (8, 0, 0), "Neck": (42, 0, -6), "Head": (24, 0, -8), "Tail": (4, 0, -10)}
    i_look = {"Pelvis": (-1, -1, 0), "Spine": (-2, 0, 4), "Neck": (-6, 0, 12), "Head": (-2, 0, 16), "Tail": (8, 0, 12)}
    if woolly:
        author_checked_action(arm_obj, "idle", 80, [
            (0,  i_up,   {"Pelvis": (0, 0,  0.006)}),
            (26, i_dip,  {"Pelvis": (0, 0, -0.012)}),
            (46, i_dip,  {"Pelvis": (0, 0, -0.010)}),
            (64, i_look, {"Pelvis": (0, 0,  0.012)}),
            (80, i_up,   {"Pelvis": (0, 0,  0.006)}),
        ])
    else:
        # Cute brisk shiver + grazing dip!
        s_a = {"Pelvis": (0, 5, 0), "Spine": (4, -6, 3), "Neck": (10, 4, 4), "Head": (6, -4, 4), "Tail": (12, 0, 14)}
        s_b = {"Pelvis": (0, -5, 0), "Spine": (4, 6, -3), "Neck": (10, -4, -4), "Head": (6, 4, -4), "Tail": (12, 0, -14)}
        author_checked_action(arm_obj, "idle", 72, [
            (0,  i_up,  {"Pelvis": (0, 0,  0.006)}),
            (18, i_dip, {"Pelvis": (0, 0, -0.012)}),
            (36, i_up,  {"Pelvis": (0, 0,  0.006)}),
            (42, s_a,   {"Pelvis": (0, 0,  0.002)}),
            (47, s_b,   {"Pelvis": (0, 0,  0.002)}),
            (52, s_a,   {"Pelvis": (0, 0,  0.002)}),
            (58, i_look,{"Pelvis": (0, 0,  0.010)}),
            (72, i_up,  {"Pelvis": (0, 0,  0.006)}),
        ])

    # 2. Walk (30f): Bouncy jaunty sheep trot!
    w1 = {
        "Pelvis": (2, 3, -4), "Spine": (2, -3, 4), "Neck": (-4, 0, 4), "Head": (4, 0, 4), "Tail": (10, 0, 14),
        "LegFL_U": quad_leg(28), "LegFL_L": quad_leg(-16),
        "LegBR_U": quad_leg(26), "LegBR_L": quad_leg(-14),
        "LegFR_U": quad_leg(-24), "LegFR_L": quad_leg(-24),
        "LegBL_U": quad_leg(-22), "LegBL_L": quad_leg(-22),
    }
    w2 = {
        "Pelvis": (2, -3, 4), "Spine": (2, 3, -4), "Neck": (-4, 0, -4), "Head": (4, 0, -4), "Tail": (10, 0, -14),
        "LegFR_U": quad_leg(28), "LegFR_L": quad_leg(-16),
        "LegBL_U": quad_leg(26), "LegBL_L": quad_leg(-14),
        "LegFL_U": quad_leg(-24), "LegFL_L": quad_leg(-24),
        "LegBR_U": quad_leg(-22), "LegBR_L": quad_leg(-22),
    }
    author_checked_action(arm_obj, "walk", 30, [
        (0,  w1,   {"Pelvis": (0, 0, -0.014)}),
        (8,  i_up, {"Pelvis": (0, 0,  0.022)}),
        (15, w2,   {"Pelvis": (0, 0, -0.014)}),
        (23, i_up, {"Pelvis": (0, 0,  0.022)}),
        (30, w1,   {"Pelvis": (0, 0, -0.014)}),
    ])

    # 3. Attack (24f): Playful wool-ram headbutt!
    author_checked_action(arm_obj, "attack", 24, [
        (0,  i_up, {"Pelvis": (0, 0, 0)}),
        (8,  {"Spine": (-8, 0, 0), "Neck": (32, 0, 0), "Head": (30, 0, 0), "LegFL_U": quad_leg(-20), "LegFR_U": quad_leg(-20)}, {"Pelvis": (0,  0.07, -0.02)}),
        (14, {"Spine": (12, 0, 0), "Neck": (-20, 0, 0), "Head": (-22, 0, 0), "LegFL_U": quad_leg(24), "LegFR_U": quad_leg(24)}, {"Pelvis": (0, -0.14,  0.04)}),
        (24, i_up, {"Pelvis": (0, 0, 0)}),
    ])

    # 4. Death (42f): Tumble onto side
    d2 = {
        "Root": (0, 86, 6), "Neck": (16, 8, 0), "Head": (12, 0, 0),
        "LegFL_U": quad_leg(24, -14), "LegFR_U": quad_leg(-14, 14),
        "LegBL_U": quad_leg(18, -12), "LegBR_U": quad_leg(-12, 12),
    }
    author_checked_action(arm_obj, "death", 42, [
        (0,  i_up, {"Root": (0, 0, 0)}),
        (12, {"Root": (0, 32, 0), "Neck": (22, 10, 0)}, {"Root": (0, 0, -0.04)}),
        (28, d2, {"Root": (0.20, 0, 0.20)}),
        (42, d2, {"Root": (0.20, 0, 0.20)}),
    ])

    out = NPC_OUT_DIR / ("sheep_woolly.glb" if woolly else "sheep_sheared.glb")
    export_glb(out)
    return out


def build_sheep_woolly_glb():
    return _build_sheep_common(woolly=True)


def build_sheep_sheared_glb():
    return _build_sheep_common(woolly=False)


# ------------------------------------------------------------------------------
# 5. DUCK (1,600–2,400 tris — CRITICAL HARD RULE: SWIMMING MALLARD DRAKE,
#    ZERO DRY-LAND LEGS/FEET, WATERLINE AT Y=0.0, minY ≈ -0.04m, maxY ≈ +0.42m!)
# ------------------------------------------------------------------------------
def build_duck_glb():
    clear_scene()
    # ZERO leg bones, ZERO feet — pure buoyant swimming Mallard Drake!
    bones = [
        ("Root",      (0.0,  0.00, 0.00), (0.0,  0.00, 0.08), None,     None),
        ("Body",      (0.0,  0.04, 0.11), (0.0, -0.18, 0.13), "Root",   None),
        ("Neck",      (0.0, -0.18, 0.17), (0.0, -0.22, 0.31), "Body",   None),
        ("Head",      (0.0, -0.22, 0.31), (0.0, -0.26, 0.39), "Neck",   None),
        ("Bill",      (0.0, -0.29, 0.33), (0.0, -0.43, 0.31), "Head",   None),
        ("Tail",      (0.0,  0.24, 0.15), (0.0,  0.36, 0.21), "Body",   None),
        ("Tail_Tip",  (0.0,  0.36, 0.21), (0.0,  0.45, 0.26), "Tail",   None),
        ("Wing_L",    ( 0.14, -0.03, 0.14), ( 0.19,  0.11, 0.14), "Body",   None),
        ("WingTip_L", ( 0.19,  0.11, 0.14), ( 0.16,  0.24, 0.16), "Wing_L", None),
        ("Wing_R",    (-0.14, -0.03, 0.14), (-0.19,  0.11, 0.14), "Body",   None),
        ("WingTip_R", (-0.19,  0.11, 0.14), (-0.16,  0.24, 0.16), "Wing_R", None),
    ]
    arm_obj = create_armature("DuckRig", bones)
    mb = HdosMeshBuilder("Duck_Plumage")
    mb_irid = HdosMeshBuilder("Duck_Iridescent")

    c_cream = "#DDD6C5"
    c_flank = "#C6BEB0"
    c_belly = "#B8AE9A"
    c_chest = "#733420"
    c_chest_d = "#552315"
    c_back = "#766858"
    c_back_d = "#4F443A"
    c_white = "#F8F7F2"
    c_black = "#1B1E22"
    c_green = "#156B40"
    c_green_hi = "#1F8D54"
    c_spec = "#2155B8"
    c_bill = "#EEAA22"
    c_bill_tip = "#302A22"

    bw, nw, hw = {"Body": 1.0}, {"Neck": 1.0}, {"Head": 1.0}

    # Buoyant boat-hull mallard body seated IN the water:
    # Lower hull dips smoothly to z = 0.085 - 0.125 = -0.040m below Z=0.000 waterline!
    def hull_color(fc, *_args):
        if fc.z < 0.015:
            return c_belly
        if fc.y < -0.10:
            return c_chest_d if fc.z < 0.08 else c_chest
        if fc.y > 0.22 and fc.z < 0.14:
            return c_black  # Crisp drake black undertail coverts!
        if fc.z > 0.165:
            return c_back
        return c_cream if fc.z > 0.06 else c_flank

    hull_secs = [
        {"y":  0.31, "z": 0.175, "rx": 0.062, "rz_top": 0.046, "rz_bot": 0.056, "w": {"Body": 0.45, "Tail": 0.55}, "pitch_deg": 0.0},
        {"y":  0.21, "z": 0.125, "rx": 0.132, "rz_top": 0.085, "rz_bot": 0.118, "w": bw, "hull": 0.18, "pitch_deg": 0.0},
        {"y":  0.06, "z": 0.086, "rx": 0.168, "rz_top": 0.116, "rz_bot": 0.128, "w": bw, "hull": 0.14, "belly_flat": 0.02, "pitch_deg": 0.0},
        {"y": -0.08, "z": 0.086, "rx": 0.164, "rz_top": 0.118, "rz_bot": 0.128, "w": bw, "hull": 0.16, "belly_flat": 0.02, "pitch_deg": 0.0},
        {"y": -0.20, "z": 0.118, "rx": 0.134, "rz_top": 0.105, "rz_bot": 0.118, "w": {"Body": 0.78, "Neck": 0.22}, "hull": 0.22, "pitch_deg": 0.0},
        {"y": -0.275, "z": 0.145, "rx": 0.072, "rz_top": 0.060, "rz_bot": 0.065, "w": {"Body": 0.55, "Neck": 0.45}, "pitch_deg": 0.0},
        {"y": -0.295, "z": 0.148, "rx": 0.022, "rz_top": 0.020, "rz_bot": 0.022, "w": {"Body": 0.50, "Neck": 0.50}, "pitch_deg": 0.0},
    ]
    add_spine_loft(mb, hull_secs, color=c_cream, n_sides=16, top_color=c_chest, bottom_color=c_back_d, color_fn=hull_color)

    # Chestnut lower neck + crisp narrow snow-white mallard neck ring!
    mb.add_limb(
        [
            ((0.0, -0.190, 0.170), 0.082, 0.085, {"Body": 0.35, "Neck": 0.65}),
            ((0.0, -0.202, 0.212), 0.066, 0.068, {"Body": 0.10, "Neck": 0.90}),
            ((0.0, -0.210, 0.236), 0.060, 0.063, nw),
            ((0.0, -0.216, 0.258), 0.058, 0.061, nw),
        ],
        color=c_chest,
        ring_colors=[c_chest, c_white, c_white],
        n_sides=14,
        smooth=True,
    )
    # Crisp raised white collar ring detail
    mb.add_ring(
        (0.0, -0.208, 0.238),
        major_radius=0.057,
        minor_radius=0.011,
        color=c_white,
        major_seg=14,
        minor_seg=6,
        weights=nw,
        rot_euler=(math.radians(-8), 0.0, 0.0),
    )

    # Iridescent emerald-green upper neck & sculpted mallard drake head (maxZ ≈ 0.415m!)
    mb_irid.add_limb(
        [
            ((0.0, -0.214, 0.250), 0.059, 0.062, nw),
            ((0.0, -0.224, 0.315), 0.058, 0.062, {"Neck": 0.35, "Head": 0.65}),
        ],
        color=c_green,
        n_sides=14,
        smooth=True,
    )
    head_secs = [
        {"y": -0.175, "z": 0.345, "rx": 0.054, "rz_top": 0.052, "rz_bot": 0.044, "w": hw, "pitch_deg": 0.0},
        {"y": -0.228, "z": 0.352, "rx": 0.072, "rz_top": 0.064, "rz_bot": 0.056, "w": hw, "pitch_deg": 0.0},
        {"y": -0.280, "z": 0.346, "rx": 0.058, "rz_top": 0.054, "rz_bot": 0.046, "w": hw, "pitch_deg": 0.0},
        {"y": -0.312, "z": 0.336, "rx": 0.040, "rz_top": 0.032, "rz_bot": 0.028, "w": hw, "pitch_deg": 0.0},
    ]
    add_spine_loft(
        mb_irid,
        head_secs,
        color=c_green,
        n_sides=14,
        color_fn=lambda fc, *_: c_green_hi if fc.z > 0.372 else c_green,
    )
    for sx in (-1.0, 1.0):
        add_eye_unit(
            mb,
            (sx * 0.057, -0.264, 0.365),
            radius=0.015,
            iris_color="#2A1E14",
            pupil_color="#0D0D10",
            lid_color=None,
            weights=hw,
            gaze=(sx * 0.72, -0.68, 0.08),
            catchlight=True,
        )

    # Sculpted spatulate golden mallard bill with subtle nostrils & dark nail tip!
    bill_secs = [
        {"y": -0.300, "z": 0.332, "rx": 0.038, "rz_top": 0.024, "rz_bot": 0.014, "w": {"Head": 0.50, "Bill": 0.50}, "belly_flat": 0.35, "pitch_deg": -6.0},
        {"y": -0.358, "z": 0.324, "rx": 0.036, "rz_top": 0.016, "rz_bot": 0.010, "w": {"Bill": 1.0}, "belly_flat": 0.40, "pitch_deg": -4.0},
        {"y": -0.415, "z": 0.320, "rx": 0.038, "rz_top": 0.012, "rz_bot": 0.008, "w": {"Bill": 1.0}, "belly_flat": 0.40, "pitch_deg": -2.0},
        {"y": -0.436, "z": 0.318, "rx": 0.024, "rz_top": 0.008, "rz_bot": 0.006, "w": {"Bill": 1.0}, "pitch_deg": 0.0},
    ]
    add_spine_loft(
        mb,
        bill_secs,
        color=c_bill,
        n_sides=12,
        color_fn=lambda fc, *_: c_bill_tip if fc.y < -0.418 else c_bill,
    )
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.014, -0.340, 0.339), (0.006, 0.010, 0.004), "#8C5E12", {"Bill": 1.0}, subdiv=1, smooth=True)

    # Layered sculpted folded primary & secondary wing feathers + metallic cobalt-blue speculum patch!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ww = {f"Wing_{side}": 1.0}
        wtw = {f"Wing_{side}": 0.35, f"WingTip_{side}": 0.65}
        wt = {f"WingTip_{side}": 1.0}
        # Wing shoulder pillow snugly cradling the hull
        mb.add_lobe(
            (sx * 0.155, -0.01, 0.145),
            (0.044, 0.145, 0.072),
            c_back,
            ww,
            subdiv=2,
            rot_euler=(0.0, sx * math.radians(-14), sx * math.radians(-8)),
            smooth=True,
        )
        # Upper scalloped shoulder covert feathers (4 layered blades)
        for fi in range(4):
            fy = -0.075 + fi * 0.048
            add_feather_blade(
                mb,
                origin=(sx * 0.172, fy, 0.176 - fi * 0.006),
                direction=(sx * 0.08, 0.98, -0.14),
                up_hint=(sx * 0.92, 0.0, 0.38),
                length=0.115,
                width=0.042,
                thickness=0.008,
                arch=0.008,
                color_base=c_back,
                color_tip=c_flank,
                weights=ww,
            )
        # Metallic cobalt-blue speculum patch framed by crisp white & jet-black wing bars!
        for fi in range(3):
            fy = -0.010 + fi * 0.036
            add_feather_blade(
                mb_irid,
                origin=(sx * 0.184, fy, 0.140 - fi * 0.004),
                direction=(sx * 0.04, 0.99, -0.04),
                up_hint=(sx * 0.98, 0.0, 0.18),
                length=0.088,
                width=0.030,
                thickness=0.007,
                arch=0.005,
                color_base=c_spec,
                color_tip="#183D8C",
                weights=wtw,
            )
        # Crisp white speculum border bars (leading & trailing edges)
        mb.add_wedge(
            (sx * 0.188, 0.048, 0.160), (0.014, 0.112, 0.012),
            taper_top=(0.9, 0.9), color=c_white, weights=wtw, smooth=False,
        )
        mb.add_wedge(
            (sx * 0.188, 0.056, 0.118), (0.014, 0.118, 0.012),
            taper_top=(0.9, 0.9), color=c_white, weights=wtw, smooth=False,
        )
        # Tapered dark primary wingtip feathers crossing neatly toward upturned tail
        for fi in range(3):
            add_feather_blade(
                mb,
                origin=(sx * (0.166 - fi * 0.012), 0.125 + fi * 0.022, 0.146 + fi * 0.008),
                direction=(-sx * 0.24, 0.96, 0.16),
                up_hint=(sx * 0.78, 0.0, 0.62),
                length=0.145 - fi * 0.012,
                width=0.034,
                thickness=0.007,
                arch=0.008,
                color_base=c_back_d,
                color_tip="#362E28",
                weights=wt,
            )

    # Upturned layered fanned tail + signature curled glossy black-green drake tail feather!
    for ti in range(5):
        u = (ti / 4.0) * 2.0 - 1.0
        add_feather_blade(
            mb,
            origin=(u * 0.038, 0.265, 0.168),
            direction=(u * 0.28, 0.88, 0.38),
            up_hint=(0.0, -0.35, 0.94),
            length=0.155 - 0.022 * (u * u),
            width=0.040,
            thickness=0.008,
            arch=0.008,
            color_base=c_white if abs(u) > 0.6 else c_back,
            color_tip=c_white if abs(u) > 0.4 else c_back_d,
            weights={"Tail": 0.55, "Tail_Tip": 0.45},
        )
    # Iconic curled drake tail curl feather curving forward-upward!
    mb_irid.add_horn(
        [
            ((0.0, 0.295, 0.195), 0.018, 0.014, {"Tail": 0.5, "Tail_Tip": 0.5}),
            ((0.0, 0.365, 0.228), 0.016, 0.012, {"Tail_Tip": 1.0}),
            ((0.0, 0.388, 0.268), 0.013, 0.010, {"Tail_Tip": 1.0}),
            ((0.0, 0.348, 0.285), 0.009, 0.008, {"Tail_Tip": 1.0}),
            ((0.0, 0.316, 0.266), 0.003, 0.003, {"Tail_Tip": 1.0}),
        ],
        color=c_black,
        tip_color=c_green,
        n_sides=7,
        weights={"Tail_Tip": 1.0},
        smooth=True,
    )

    mb.finalize(make_hdos_material("HDOS_Duck", pbr="matte"), arm_obj)
    mb_irid.finalize(make_hdos_material("HDOS_Duck_Iridescent", pbr="chitin"), arm_obj)

    # 1. Idle (72f): Serene buoyant bobbing, curious head turn & gentle bill quack!
    ia = {"Body": (0, -2, 0), "Neck": (0, 0, -5), "Head": (0, 0, -5), "Tail": (6, 0, -4), "Wing_L": (0, 0, 0), "Wing_R": (0, 0, 0)}
    ib = {"Body": (3,  2, 0), "Neck": (-5, 0, 14), "Head": (4, 0, 14), "Bill": (12, 0, 0), "Tail": (-5, 0, 10), "Wing_L": (0, -3, 0), "Wing_R": (0, 3, 0)}
    author_checked_action(arm_obj, "idle", 72, [
        (0,  ia, {"Body": (0, 0,  0.000)}),
        (36, ib, {"Body": (0, 0,  0.012)}),
        (72, ia, {"Body": (0, 0,  0.000)}),
    ])
    # 2. Walk (36f): Serene buoyant paddling water glide (ZERO walking legs!)
    sw_a = {"Body": (3,  4, -3), "Neck": ( 6, 0,  4), "Head": (-4, 0,  3), "Tail": (4, 0,  14), "Wing_L": (0, -3, 0), "Wing_R": (0,  2, 0)}
    sw_b = {"Body": (1, -4,  3), "Neck": (-4, 0, -4), "Head": ( 4, 0, -3), "Tail": (4, 0, -14), "Wing_L": (0, -2, 0), "Wing_R": (0,  3, 0)}
    author_checked_action(arm_obj, "walk", 36, [
        (0,  sw_a, {"Body": (0, 0,  0.007)}),
        (9,  {"Body": (4, 0, 0), "Neck": (2, 0, 0), "Tail": (6, 0, 0)}, {"Body": (0, 0, -0.005)}),
        (18, sw_b, {"Body": (0, 0,  0.007)}),
        (27, {"Body": (4, 0, 0), "Neck": (2, 0, 0), "Tail": (6, 0, 0)}, {"Body": (0, 0, -0.005)}),
        (36, sw_a, {"Body": (0, 0,  0.007)}),
    ])
    # 3. Attack (24f): Water-tread wing-flare splash & bill lunge!
    author_checked_action(arm_obj, "attack", 24, [
        (0,  ia, {"Body": (0, 0, 0)}),
        (8,  {"Body": (-10, 0, 0), "Neck": (-14, 0, 0), "Wing_L": (0, -64, 0), "Wing_R": (0, 64, 0)}, {"Body": (0, 0.02, 0.04)}),
        (14, {"Body": (14, 0, 0), "Neck": (24, 0, 0), "Head": (12, 0, 0), "Bill": (18, 0, 0), "Wing_L": (0, 18, 0), "Wing_R": (0, -18, 0)}, {"Body": (0, -0.08, 0.01)}),
        (24, ia, {"Body": (0, 0, 0)}),
    ])
    # 4. Death (36f): Rolls limp on side right on the water surface!
    d_end = {"Root": (0, 148, 0), "Neck": (20, 0, 16), "Wing_L": (0, -28, 0), "Wing_R": (0, 28, 0)}
    author_checked_action(arm_obj, "death", 36, [
        (0,  ia,    {"Root": (0, 0, 0)}),
        (20, d_end, {"Root": (0, 0, 0.08)}),
        (36, d_end, {"Root": (0, 0, 0.08)}),
    ])

    out = NPC_OUT_DIR / "duck.glb"
    export_glb(out)
    return out


# ==============================================================================
# GROUP B: SWAMP & COASTAL (3 GLBs)
# ==============================================================================

# ------------------------------------------------------------------------------
# 6. FROG (1,800–2,600 tris — Glossy emerald swamp frog w/ webbed toes!)
# ------------------------------------------------------------------------------
def build_frog_glb():
    clear_scene()
    s = 0.40
    bones = [
        ("Root",        (0.0,  0.00, 0.00),         (0.0,  0.00, 0.10 * s), None,          None),
        ("Body",        (0.0,  0.10 * s, 0.42 * s), (0.0, -0.26 * s, 0.68 * s), "Root",    None),
        ("Throat",      (0.0, -0.34 * s, 0.48 * s), (0.0, -0.54 * s, 0.44 * s), "Body",    None),
        ("Head",        (0.0, -0.24 * s, 0.72 * s), (0.0, -0.62 * s, 0.74 * s), "Body",    None),
        ("FrontLeg_L",  ( 0.30 * s, -0.22 * s, 0.48 * s), ( 0.38 * s, -0.36 * s, 0.04 * s), "Body", None),
        ("FrontLeg_R",  (-0.30 * s, -0.22 * s, 0.48 * s), (-0.38 * s, -0.36 * s, 0.04 * s), "Body", None),
        ("HindThigh_L", ( 0.28 * s,  0.22 * s, 0.34 * s), ( 0.48 * s, -0.02 * s, 0.46 * s), "Body", None),
        ("HindShin_L",  ( 0.48 * s, -0.02 * s, 0.46 * s), ( 0.44 * s,  0.30 * s, 0.06 * s), "HindThigh_L", None),
        ("HindThigh_R", (-0.28 * s,  0.22 * s, 0.34 * s), (-0.48 * s, -0.02 * s, 0.46 * s), "Body", None),
        ("HindShin_R",  (-0.48 * s, -0.02 * s, 0.46 * s), (-0.44 * s,  0.30 * s, 0.06 * s), "HindThigh_R", None),
    ]
    arm_obj = create_armature("FrogRig", bones)
    mb = HdosMeshBuilder("Frog_Body")
    mb_eye = HdosMeshBuilder("Frog_Eyes")

    c_em = "#46B236"
    c_lime = "#6ECE48"
    c_dark = "#1F5A18"
    c_spot = "#164412"
    c_belly = "#EFE8A8"
    c_web = "#8CC254"
    c_gold = "#F9CE26"

    bw, hw = {"Body": 1.0}, {"Head": 1.0}
    spots = (
        Vector(( 0.00,  0.04 * s, 0.80 * s)),
        Vector(( 0.24 * s,  0.16 * s, 0.64 * s)),
        Vector((-0.24 * s,  0.16 * s, 0.64 * s)),
        Vector(( 0.18 * s, -0.10 * s, 0.82 * s)),
        Vector((-0.18 * s, -0.10 * s, 0.82 * s)),
        Vector(( 0.00,  0.34 * s, 0.54 * s)),
    )

    def frog_col(fc, *_args):
        if fc.z < 0.34 * s + max(0.0, -fc.y) * 0.22:
            return c_belly
        for sp in spots:
            if (fc - sp).length < 0.13 * s:
                return c_spot
        if abs(fc.x) < 0.08 * s and fc.z > 0.52 * s:
            return c_lime
        return c_em

    # Glossy arched crouched swamp-frog torso
    torso_secs = [
        {"y":  0.54 * s, "z": 0.26 * s, "rx": 0.14 * s, "rz_top": 0.12 * s, "rz_bot": 0.10 * s, "w": bw, "pitch_deg": 28.0},
        {"y":  0.34 * s, "z": 0.40 * s, "rx": 0.38 * s, "rz_top": 0.28 * s, "rz_bot": 0.22 * s, "w": bw, "ridge": 0.02 * s, "pitch_deg": 24.0},
        {"y":  0.08 * s, "z": 0.54 * s, "rx": 0.45 * s, "rz_top": 0.32 * s, "rz_bot": 0.26 * s, "w": bw, "ridge": 0.025 * s, "pitch_deg": 18.0},
        {"y": -0.18 * s, "z": 0.64 * s, "rx": 0.41 * s, "rz_top": 0.28 * s, "rz_bot": 0.24 * s, "w": {"Body": 0.65, "Head": 0.35}, "pitch_deg": 10.0},
        {"y": -0.38 * s, "z": 0.70 * s, "rx": 0.32 * s, "rz_top": 0.20 * s, "rz_bot": 0.18 * s, "w": {"Body": 0.20, "Head": 0.80}, "pitch_deg": 4.0},
    ]
    add_spine_loft(mb, torso_secs, color=c_em, n_sides=14, color_fn=frog_col)

    # Raised dorsal lateral folds & glossy swamp spots
    for sx in (-1.0, 1.0):
        mb.add_limb(
            [
                ((sx * 0.18 * s,  0.36 * s, 0.58 * s), 0.032 * s, 0.024 * s, bw),
                ((sx * 0.22 * s,  0.06 * s, 0.76 * s), 0.036 * s, 0.026 * s, bw),
                ((sx * 0.19 * s, -0.22 * s, 0.84 * s), 0.030 * s, 0.022 * s, {"Body": 0.5, "Head": 0.5}),
            ],
            color=c_lime,
            n_sides=7,
            smooth=True,
        )
    for sp_p, sp_r in (
        (( 0.00,      0.10 * s, 0.83 * s), (0.075 * s, 0.080 * s, 0.026 * s)),
        (( 0.25 * s,  0.22 * s, 0.66 * s), (0.068 * s, 0.072 * s, 0.026 * s)),
        ((-0.25 * s,  0.22 * s, 0.66 * s), (0.068 * s, 0.072 * s, 0.026 * s)),
        (( 0.18 * s, -0.10 * s, 0.85 * s), (0.060 * s, 0.065 * s, 0.024 * s)),
        ((-0.18 * s, -0.10 * s, 0.85 * s), (0.060 * s, 0.065 * s, 0.024 * s)),
    ):
        mb.add_lobe(sp_p, sp_r, c_spot, bw, subdiv=1, smooth=True)

    # Inflatable creamy vocal throat sac!
    mb.add_lobe((0.0, -0.44 * s, 0.49 * s), (0.30 * s, 0.24 * s, 0.20 * s), c_belly, {"Body": 0.20, "Throat": 0.80}, subdiv=2, smooth=True)

    # Wide rounded frog head + broad smile crease + nostrils + bulgy golden eyes on brow ridges!
    head_secs = [
        {"y": -0.32 * s, "z": 0.72 * s, "rx": 0.34 * s, "rz_top": 0.22 * s, "rz_bot": 0.15 * s, "w": hw, "belly_flat": 0.25, "pitch_deg": 0.0},
        {"y": -0.52 * s, "z": 0.72 * s, "rx": 0.32 * s, "rz_top": 0.19 * s, "rz_bot": 0.13 * s, "w": hw, "belly_flat": 0.30, "pitch_deg": 0.0},
        {"y": -0.70 * s, "z": 0.69 * s, "rx": 0.22 * s, "rz_top": 0.12 * s, "rz_bot": 0.08 * s, "w": hw, "belly_flat": 0.35, "pitch_deg": 0.0},
        {"y": -0.78 * s, "z": 0.67 * s, "rx": 0.12 * s, "rz_top": 0.07 * s, "rz_bot": 0.05 * s, "w": hw, "pitch_deg": 0.0},
    ]
    add_spine_loft(
        mb,
        head_secs,
        color=c_em,
        n_sides=14,
        color_fn=lambda fc, *_: c_belly if fc.z < 0.63 * s else c_em,
    )
    # Dark grin line around wide frog snout
    mb.add_limb(
        [
            (( 0.31 * s, -0.44 * s, 0.62 * s), 0.014 * s, 0.014 * s, hw),
            (( 0.24 * s, -0.68 * s, 0.63 * s), 0.014 * s, 0.014 * s, hw),
            (( 0.00 * s, -0.78 * s, 0.64 * s), 0.014 * s, 0.014 * s, hw),
            ((-0.24 * s, -0.68 * s, 0.63 * s), 0.014 * s, 0.014 * s, hw),
            ((-0.31 * s, -0.44 * s, 0.62 * s), 0.014 * s, 0.014 * s, hw),
        ],
        color=c_dark,
        n_sides=6,
        smooth=True,
    )
    for sx in (-1.0, 1.0):
        # Nostril bump
        mb.add_lobe((sx * 0.09 * s, -0.72 * s, 0.77 * s), (0.028 * s, 0.024 * s, 0.022 * s), c_dark, hw, subdiv=1, smooth=True)
        # Raised amphibian brow turret + bulgy golden-black eye!
        mb.add_lobe((sx * 0.21 * s, -0.45 * s, 0.94 * s), (0.125 * s, 0.130 * s, 0.125 * s), c_dark, hw, subdiv=2, smooth=True)
        add_eye_unit(
            mb,
            (sx * 0.22 * s, -0.50 * s, 0.96 * s),
            radius=0.095 * s,
            iris_color=c_gold,
            pupil_color="#0E0E10",
            lid_color=c_em,
            weights=hw,
            gaze=(sx * 0.38, -0.90, 0.14),
            pupil_shape="horiz",
            mb_eye=mb_eye,
            catchlight=True,
        )

    # Splayed front arms + muscular folded springy hind legs & webbed toes grounded at Z=0.000
    for side, sx in (("L", 1.0), ("R", -1.0)):
        fl, ht, hs = f"FrontLeg_{side}", f"HindThigh_{side}", f"HindShin_{side}"
        mb.add_limb(
            [
                ((sx * 0.30 * s, -0.22 * s, 0.48 * s), 0.105 * s, 0.105 * s, {"Body": 0.30, fl: 0.70}),
                ((sx * 0.40 * s, -0.28 * s, 0.26 * s), 0.082 * s, 0.082 * s, {fl: 1.0}),
                ((sx * 0.36 * s, -0.38 * s, 0.04 * s), 0.068 * s, 0.068 * s, {fl: 1.0}),
            ],
            color=c_em,
            n_sides=8,
            smooth=True,
        )
        add_webbed_foot(
            mb,
            ankle_xy=(sx * 0.36 * s, -0.38 * s),
            toe_len=0.22 * s,
            spread_deg=44.0,
            color_toe=c_dark,
            color_web=c_web,
            weights={fl: 1.0},
            toe_r=0.024 * s,
            n_toes=3,
            yaw_deg=-sx * 18.0,
        )
        # Muscular folded Z-shaped jumping hind leg w/ smooth rounded knee/thigh cap!
        mb.add_limb(
            [
                ((sx * 0.24 * s,  0.24 * s, 0.34 * s), 0.155 * s, 0.140 * s, {"Body": 0.35, ht: 0.65}),
                ((sx * 0.44 * s,  0.02 * s, 0.43 * s), 0.142 * s, 0.130 * s, {ht: 0.60, hs: 0.40}),
                ((sx * 0.44 * s,  0.28 * s, 0.08 * s), 0.092 * s, 0.092 * s, {hs: 1.0}),
            ],
            color=c_em,
            n_sides=10,
            smooth=True,
            color_fn=lambda fc, *_: c_spot if fc.z > 0.34 * s and abs(fc.y) < 0.08 * s else (c_dark if fc.z < 0.15 * s else c_em),
        )
        mb.add_lobe((sx * 0.44 * s, 0.01 * s, 0.43 * s), (0.145 * s, 0.150 * s, 0.135 * s), c_em, {ht: 0.6, hs: 0.4}, subdiv=2, smooth=True)
        add_webbed_foot(
            mb,
            ankle_xy=(sx * 0.46 * s, 0.26 * s),
            toe_len=0.38 * s,
            spread_deg=34.0,
            color_toe=c_dark,
            color_web=c_web,
            weights={hs: 1.0},
            toe_r=0.026 * s,
            n_toes=3,
            yaw_deg=-sx * 24.0,
        )

    mb.finalize(make_hdos_material("HDOS_Frog_Skin", pbr="amphibian"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_Frog_Eyes", pbr="emissive", emissive_hex="#F0C018", emissive_strength=1.05), arm_obj)

    # 1. Idle (54f): Puffed vocal throat croak & curious head tilt!
    ia = {"Body": (4, 0, 0), "Head": (4, 0, -6), "FrontLeg_L": (4, 0, 0), "FrontLeg_R": (4, 0, 0)}
    ib = {"Body": (-14, 0, 0), "Head": (-12, 0, 10), "FrontLeg_L": (-14, 0, 0), "FrontLeg_R": (-14, 0, 0), "HindThigh_L": (10, 0, 0), "HindThigh_R": (10, 0, 0)}
    ic = {"Body": (-6, 0, 5), "Head": (-6, 0, -10), "FrontLeg_L": (-6, 0, 0), "FrontLeg_R": (-6, 0, 0)}
    author_checked_action(arm_obj, "idle", 54, [
        (0,  ia, {"Body": (0, 0, -0.012)}, {"Throat": (1.0,  1.0,  1.0)}),
        (18, ib, {"Body": (0, 0,  0.032)}, {"Throat": (1.62, 1.62, 1.50)}),
        (34, ic, {"Body": (0, 0,  0.010)}, {"Throat": (1.14, 1.14, 1.10)}),
        (54, ia, {"Body": (0, 0, -0.012)}, {"Throat": (1.0,  1.0,  1.0)}),
    ])
    # 2. Walk (24f): Lively springy amphibian hop!
    hop_air = {
        "Body": (-22, 0, 0), "Head": (-10, 0, 0),
        "HindThigh_L": (44, 0, 0), "HindShin_L": (-58, 0, 0),
        "HindThigh_R": (44, 0, 0), "HindShin_R": (-58, 0, 0),
        "FrontLeg_L": (-38, 0, 0), "FrontLeg_R": (-38, 0, 0),
    }
    author_checked_action(arm_obj, "walk", 24, [
        (0,  ia, {"Body": (0, 0, 0.00)}),
        (6,  {"Body": (12, 0, 0)}, {"Body": (0, 0, -0.04)}),
        (13, hop_air, {"Body": (0, -0.05, 0.22)}),
        (20, {"Body": (10, 0, 0)}, {"Body": (0, 0, -0.03)}),
        (24, ia, {"Body": (0, 0, 0.00)}),
    ])
    # 3. Attack (24f): Springing bite lunge!
    author_checked_action(arm_obj, "attack", 24, [
        (0,  ia, {"Body": (0, 0, 0)}),
        (10, hop_air, {"Body": (0, -0.15, 0.18)}),
        (24, ia, {"Body": (0, 0, 0)}),
    ])
    # 4. Death (36f): Flips belly-up
    d_up = {"Root": (0, 174, 0), "FrontLeg_L": (26, 24, 0), "FrontLeg_R": (26, -24, 0)}
    author_checked_action(arm_obj, "death", 36, [
        (0,  ia,   {"Root": (0, 0, 0)}),
        (20, d_up, {"Root": (0, 0, 0.26)}),
        (36, d_up, {"Root": (0, 0, 0.26)}),
    ])

    out = NPC_OUT_DIR / "frog.glb"
    export_glb(out)
    return out


# ------------------------------------------------------------------------------
# 7. GIANT FROG (2,800–3,800 tris — Massive warty Lumbridge Swamp Giant Frog!)
# ------------------------------------------------------------------------------
def build_giant_frog_glb():
    clear_scene()
    bones = [
        ("Root",        (0.0,  0.00, 0.00), (0.0,  0.00, 0.14), None,          None),
        ("Body",        (0.0,  0.14, 0.44), (0.0, -0.28, 0.72), "Root",        None),
        ("Throat",      (0.0, -0.36, 0.56), (0.0, -0.58, 0.48), "Body",        None),
        ("Head",        (0.0, -0.26, 0.78), (0.0, -0.70, 0.80), "Body",        None),
        ("Jaw",         (0.0, -0.30, 0.64), (0.0, -0.68, 0.62), "Head",        None),
        ("Tongue",      (0.0, -0.38, 0.68), (0.0, -0.48, 0.68), "Jaw",         None),
        ("FrontLeg_L",  ( 0.36, -0.24, 0.52), ( 0.44, -0.36, 0.24), "Body",       None),
        ("FrontFoot_L", ( 0.44, -0.36, 0.24), ( 0.44, -0.48, 0.02), "FrontLeg_L", None),
        ("FrontLeg_R",  (-0.36, -0.24, 0.52), (-0.44, -0.36, 0.24), "Body",       None),
        ("FrontFoot_R", (-0.44, -0.36, 0.24), (-0.44, -0.48, 0.02), "FrontLeg_R", None),
        ("HindThigh_L", ( 0.34,  0.22, 0.38), ( 0.54, -0.02, 0.50), "Body",       None),
        ("HindShin_L",  ( 0.54, -0.02, 0.50), ( 0.48,  0.34, 0.08), "HindThigh_L",None),
        ("HindFoot_L",  ( 0.48,  0.34, 0.08), ( 0.54, -0.04, 0.02), "HindShin_L", None),
        ("HindThigh_R", (-0.34,  0.22, 0.38), (-0.54, -0.02, 0.50), "Body",       None),
        ("HindShin_R",  (-0.54, -0.02, 0.50), (-0.48,  0.34, 0.08), "HindThigh_R",None),
        ("HindFoot_R",  (-0.48,  0.34, 0.08), (-0.54, -0.04, 0.02), "HindShin_R", None),
    ]
    arm_obj = create_armature("GiantFrogRig", bones)
    mb = HdosMeshBuilder("GiantFrog_Body")
    mb_eye = HdosMeshBuilder("GiantFrog_Eyes")

    c_green = "#447C2A"
    c_green_d = "#264E18"
    c_spot = "#1B3A10"
    c_lime = "#6AA23C"
    c_wart = "#2A4A1C"
    c_cream = "#E8DEA2"
    c_cream_d = "#CFC282"
    c_web = "#6A8C3C"
    c_gold = "#F8C81E"
    c_mouth = "#8D303E"
    c_tongue = "#E25C72"

    bw, hw, jw = {"Body": 1.0}, {"Head": 1.0}, {"Jaw": 1.0}
    spot_centers = (
        Vector(( 0.00,  0.08, 0.82)), Vector(( 0.26,  0.18, 0.72)), Vector((-0.26,  0.18, 0.72)),
        Vector(( 0.20, -0.10, 0.88)), Vector((-0.20, -0.10, 0.88)), Vector(( 0.00,  0.34, 0.58)),
        Vector(( 0.36, -0.02, 0.54)), Vector((-0.36, -0.02, 0.54)), Vector(( 0.00, -0.34, 0.96)),
    )

    def gf_color(fc, *_args):
        if abs(fc.x) < 0.36 and fc.z < 0.38 + max(0.0, -fc.y) * 0.24:
            return c_cream if fc.z > 0.24 else c_cream_d
        for sc in spot_centers:
            if (fc - sc).length < 0.135:
                return c_spot
        if abs(fc.x) < 0.08 and fc.z > 0.58:
            return c_lime
        return c_green

    # Massive chunky Lumbridge Swamp Giant Frog torso
    torso_secs = [
        {"y":  0.60, "z": 0.28, "rx": 0.18, "rz_top": 0.15, "rz_bot": 0.13, "w": bw, "pitch_deg": 24.0},
        {"y":  0.42, "z": 0.42, "rx": 0.42, "rz_top": 0.32, "rz_bot": 0.26, "w": bw, "ridge": 0.03, "pitch_deg": 22.0},
        {"y":  0.14, "z": 0.56, "rx": 0.50, "rz_top": 0.36, "rz_bot": 0.31, "w": bw, "ridge": 0.035, "pitch_deg": 18.0},
        {"y": -0.16, "z": 0.68, "rx": 0.46, "rz_top": 0.32, "rz_bot": 0.28, "w": {"Body": 0.70, "Head": 0.30}, "pitch_deg": 10.0},
        {"y": -0.38, "z": 0.74, "rx": 0.36, "rz_top": 0.24, "rz_bot": 0.22, "w": {"Body": 0.20, "Head": 0.80}, "pitch_deg": 4.0},
    ]
    add_spine_loft(mb, torso_secs, color=c_green, n_sides=16, color_fn=gf_color)

    # Raised bumpy swamp warts, dorsal ridges & parotoid poison glands behind eyes!
    wart_list = (
        (( 0.00,  0.08, 0.90), (0.085, 0.095, 0.038), c_spot, bw),
        (( 0.24,  0.18, 0.76), (0.078, 0.086, 0.040), c_spot, bw),
        ((-0.24,  0.18, 0.76), (0.078, 0.086, 0.040), c_spot, bw),
        (( 0.16,  0.38, 0.62), (0.068, 0.072, 0.036), c_wart, bw),
        ((-0.16,  0.38, 0.62), (0.068, 0.072, 0.036), c_wart, bw),
        (( 0.22, -0.12, 0.87), (0.072, 0.076, 0.036), c_spot, bw),
        ((-0.22, -0.12, 0.87), (0.072, 0.076, 0.036), c_spot, bw),
        (( 0.36,  0.02, 0.62), (0.064, 0.070, 0.038), c_wart, bw),
        ((-0.36,  0.02, 0.62), (0.064, 0.070, 0.038), c_wart, bw),
        (( 0.00,  0.30, 0.74), (0.060, 0.068, 0.032), c_wart, bw),
        # Large kidney-shaped parotoid glands behind eyes!
        (( 0.28, -0.26, 0.88), (0.085, 0.130, 0.055), c_green_d, {"Body": 0.4, "Head": 0.6}),
        ((-0.28, -0.26, 0.88), (0.085, 0.130, 0.055), c_green_d, {"Body": 0.4, "Head": 0.6}),
    )
    for wp, wr, wc, ww in wart_list:
        mb.add_lobe(wp, wr, wc, ww, subdiv=2, jitter=0.06, seed=17, smooth=True)

    # Huge creamy inflatable vocal throat pouch!
    mb.add_lobe((0.0, -0.46, 0.49), (0.31, 0.25, 0.21), c_cream, {"Body": 0.22, "Throat": 0.78}, subdiv=2, smooth=True)

    # Broad domed upper head + wide gaping hinged maw + elastic rosy tongue!
    mb.add_loft(
        [
            {"c": (0.0, -0.36, 0.68), "rx": 0.36, "ry": 0.26, "n": 14, "w": hw, "front_y": 1.48},
            {"c": (0.0, -0.44, 0.77), "rx": 0.35, "ry": 0.27, "n": 14, "w": hw, "front_y": 1.42},
            {"c": (0.0, -0.44, 0.88), "rx": 0.29, "ry": 0.23, "n": 14, "w": hw, "front_y": 1.28},
            {"c": (0.0, -0.40, 0.96), "rx": 0.17, "ry": 0.15, "n": 14, "w": hw},
        ],
        color=c_green,
        bottom_color=c_mouth,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
        color_fn=gf_color,
    )
    # Articulated wide Lower Jaw (cream chin + rosy crimson maw interior!)
    mb.add_loft(
        [
            {"c": (0.0, -0.40, 0.56), "rx": 0.33, "ry": 0.22, "n": 14, "w": jw, "front_y": 1.38},
            {"c": (0.0, -0.43, 0.65), "rx": 0.34, "ry": 0.24, "n": 14, "w": jw, "front_y": 1.42},
        ],
        color=c_cream,
        top_color=c_mouth,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )
    # Coiled elastic frog tongue tucked inside maw (scales forward on attack!)
    mb.add_lobe((0.0, -0.48, 0.665), (0.12, 0.14, 0.042), c_tongue, {"Tongue": 1.0}, subdiv=2, smooth=True)

    # Raised nostrils + massive bulging golden eyes on brow turrets (top Z ≈ 1.15m!)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.11, -0.73, 0.84), (0.036, 0.032, 0.026), c_green_d, hw, subdiv=1, smooth=True)
        mb.add_lobe((sx * 0.22, -0.44, 1.02), (0.135, 0.140, 0.135), c_green_d, hw, subdiv=2, smooth=True)
        add_eye_unit(
            mb,
            (sx * 0.24, -0.50, 1.03),
            radius=0.105,
            iris_color=c_gold,
            pupil_color="#0E0C0E",
            lid_color=c_green,
            weights=hw,
            gaze=(sx * 0.36, -0.92, 0.12),
            pupil_shape="horiz",
            mb_eye=mb_eye,
            catchlight=True,
        )

    # Thick muscular forelegs & massive crouched jumping hind legs with wide 4-toed webbed feet at Z=0.000
    for side, sx in (("L", 1.0), ("R", -1.0)):
        fl, ff = f"FrontLeg_{side}", f"FrontFoot_{side}"
        ht, hs, hf = f"HindThigh_{side}", f"HindShin_{side}", f"HindFoot_{side}"

        mb.add_limb(
            [
                ((sx * 0.35, -0.24, 0.52), 0.125, 0.125, {"Body": 0.30, fl: 0.70}),
                ((sx * 0.44, -0.34, 0.24), 0.100, 0.100, {fl: 0.55, ff: 0.45}),
                ((sx * 0.42, -0.44, 0.05), 0.082, 0.082, {ff: 1.0}),
            ],
            color=c_green,
            n_sides=10,
            smooth=True,
            color_fn=lambda fc, *_: c_green_d if fc.z < 0.20 else c_green,
        )
        add_webbed_foot(
            mb,
            ankle_xy=(sx * 0.42, -0.44),
            toe_len=0.22,
            spread_deg=46.0,
            color_toe=c_green_d,
            color_web=c_web,
            weights={ff: 1.0},
            toe_r=0.025,
            n_toes=4,
            yaw_deg=-sx * 16.0,
        )

        # Massive folded muscular hind thigh + rounded knee cap + shin + webbed jumper foot
        mb.add_limb(
            [
                ((sx * 0.28,  0.24, 0.38), 0.185, 0.168, {"Body": 0.35, ht: 0.65}),
                ((sx * 0.50,  0.02, 0.48), 0.172, 0.160, {ht: 0.55, hs: 0.45}),
                ((sx * 0.47,  0.32, 0.10), 0.115, 0.115, {hs: 0.70, hf: 0.30}),
            ],
            color=c_green,
            n_sides=12,
            smooth=True,
            color_fn=lambda fc, *_: c_spot if fc.z > 0.36 and abs(fc.y) < 0.10 else (c_green_d if fc.z < 0.18 else c_green),
        )
        # Smooth organic muscular knee & haunch rounding + raised warts
        mb.add_lobe((sx * 0.50, 0.01, 0.47), (0.175, 0.180, 0.162), c_green, {ht: 0.6, hs: 0.4}, subdiv=2, smooth=True)
        mb.add_lobe((sx * 0.55, 0.06, 0.48), (0.048, 0.062, 0.044), c_spot, {ht: 1.0}, subdiv=1, smooth=True)
        add_webbed_foot(
            mb,
            ankle_xy=(sx * 0.48, 0.30),
            toe_len=0.38,
            spread_deg=34.0,
            color_toe=c_green_d,
            color_web=c_web,
            weights={hf: 1.0},
            toe_r=0.028,
            n_toes=4,
            yaw_deg=-sx * 22.0,
        )

    mb.finalize(make_hdos_material("HDOS_GiantFrog_Hide", pbr="amphibian"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_GiantFrog_Eyes", pbr="emissive", emissive_hex="#F0C018", emissive_strength=1.05), arm_obj)

    # 1. Idle (66f): Deep rumbling croak with massive vocal pouch inflation!
    ia = {"Body": (4, 0, 0), "Head": (3, 0, -5), "Jaw": (2, 0, 0), "FrontLeg_L": (4, 0, 0), "FrontLeg_R": (4, 0, 0)}
    ib = {
        "Body": (-12, 0, 0), "Head": (-10, 0, 8), "Jaw": (12, 0, 0),
        "FrontLeg_L": (-12, 0, 0), "FrontLeg_R": (-12, 0, 0),
        "HindThigh_L": (10, 0, 0), "HindThigh_R": (10, 0, 0),
    }
    ic = {"Body": (-4, 0, 4), "Head": (-4, 0, -8), "Jaw": (4, 0, 0)}
    author_checked_action(arm_obj, "idle", 66, [
        (0,  ia, {"Body": (0, 0, -0.018)}, {"Throat": (1.0,  1.0,  1.0),  "Tongue": (1.0, 1.0, 1.0)}),
        (22, ib, {"Body": (0, 0,  0.042)}, {"Throat": (1.68, 1.68, 1.56), "Tongue": (1.0, 1.0, 1.0)}),
        (42, ic, {"Body": (0, 0,  0.012)}, {"Throat": (1.16, 1.16, 1.12), "Tongue": (1.0, 1.0, 1.0)}),
        (66, ia, {"Body": (0, 0, -0.018)}, {"Throat": (1.0,  1.0,  1.0),  "Tongue": (1.0, 1.0, 1.0)}),
    ])
    # 2. Walk (28f): Heavy earth-shaking giant frog hop!
    crouch = {"Body": (16, 0, 0), "Head": (8, 0, 0), "HindThigh_L": (-14, 0, 0), "HindThigh_R": (-14, 0, 0)}
    hop_air = {
        "Body": (-24, 0, 0), "Head": (-12, 0, 0), "Jaw": (10, 0, 0),
        "HindThigh_L": (46, 0, 0), "HindShin_L": (-60, 0, 0),
        "HindThigh_R": (46, 0, 0), "HindShin_R": (-60, 0, 0),
        "FrontLeg_L": (-38, 0, 0), "FrontLeg_R": (-38, 0, 0),
    }
    author_checked_action(arm_obj, "walk", 28, [
        (0,  ia,      {"Body": (0, 0,  0.00)}),
        (7,  crouch,  {"Body": (0, 0, -0.10)}),
        (15, hop_air, {"Body": (0, -0.10, 0.36)}),
        (23, crouch,  {"Body": (0, 0, -0.08)}),
        (28, ia,      {"Body": (0, 0,  0.00)}),
    ])
    # 3. Attack (32f): Heavy leap-slam & wide gaping maw tongue-lash!
    a_lash = {
        "Body": (-22, 0, 0), "Head": (-18, 0, 0), "Jaw": (42, 0, 0),
        "HindThigh_L": (48, 0, 0), "HindShin_L": (-56, 0, 0),
        "HindThigh_R": (48, 0, 0), "HindShin_R": (-56, 0, 0),
        "FrontLeg_L": (-42, 0, 0), "FrontLeg_R": (-42, 0, 0),
    }
    a_slam = {
        "Body": (18, 0, 0), "Head": (14, 0, 0), "Jaw": (12, 0, 0),
        "FrontLeg_L": (16, 0, 0), "FrontLeg_R": (16, 0, 0),
    }
    author_checked_action(arm_obj, "attack", 32, [
        (0,  ia,     {"Body": (0,  0.00,  0.00)}, {"Tongue": (1.0, 1.0, 1.0)}),
        (7,  crouch, {"Body": (0,  0.08, -0.12)}, {"Tongue": (1.0, 1.0, 1.0)}),
        (15, a_lash, {"Body": (0, -0.26,  0.34)}, {"Tongue": (1.1, 3.6, 1.1)}),
        (22, a_slam, {"Body": (0, -0.18, -0.10)}, {"Tongue": (1.0, 1.0, 1.0)}),
        (32, ia,     {"Body": (0,  0.00,  0.00)}, {"Tongue": (1.0, 1.0, 1.0)}),
    ])
    # 4. Death (44f): Rolls belly-up with splayed legs
    d_up = {
        "Root": (0, 174, 0), "Jaw": (26, 0, 0),
        "FrontLeg_L": (28, 28, 0), "FrontLeg_R": (28, -28, 0),
        "HindThigh_L": (26, 18, 0), "HindThigh_R": (26, -18, 0),
    }
    author_checked_action(arm_obj, "death", 44, [
        (0,  ia,   {"Root": (0, 0, 0)}),
        (14, hop_air, {"Root": (0, 0, 0.14)}),
        (28, d_up, {"Root": (0, 0, 0.72)}),
        (44, d_up, {"Root": (0, 0, 0.72)}),
    ])

    out = NPC_OUT_DIR / "giant_frog.glb"
    export_glb(out)
    return out


# ------------------------------------------------------------------------------
# 8. SEAGULL (1,600–2,400 tris — Port Sarim coastal gull w/ grounded webbed feet)
# ------------------------------------------------------------------------------
def build_seagull_glb():
    clear_scene()
    bones = [
        ("Root",      (0.0,  0.00, 0.00), (0.0,  0.00, 0.10), None,      None),
        ("Body",      (0.0,  0.02, 0.28), (0.0, -0.16, 0.34), "Root",    None),
        ("Neck",      (0.0, -0.15, 0.35), (0.0, -0.18, 0.46), "Body",    None),
        ("Head",      (0.0, -0.18, 0.46), (0.0, -0.24, 0.53), "Neck",    None),
        ("Beak",      (0.0, -0.26, 0.47), (0.0, -0.39, 0.46), "Head",    None),
        ("Tail",      (0.0,  0.22, 0.26), (0.0,  0.40, 0.25), "Body",    None),
        ("Wing_L",    ( 0.12, -0.02, 0.32), ( 0.24,  0.14, 0.29), "Body",   None),
        ("WingTip_L", ( 0.24,  0.14, 0.29), ( 0.16,  0.34, 0.26), "Wing_L", None),
        ("Wing_R",    (-0.12, -0.02, 0.32), (-0.24,  0.14, 0.29), "Body",   None),
        ("WingTip_R", (-0.24,  0.14, 0.29), (-0.16,  0.34, 0.26), "Wing_R", None),
        ("Leg_L",     ( 0.062, 0.00, 0.18), ( 0.062,-0.02, 0.01), "Body",   None),
        ("Leg_R",     (-0.062, 0.00, 0.18), (-0.062,-0.02, 0.01), "Body",   None),
    ]
    arm_obj = create_armature("SeagullRig", bones)
    mb = HdosMeshBuilder("Seagull_Body")

    c_white = "#F6F7F8"
    c_pearl = "#E0E6EE"
    c_grey = "#8C98A6"
    c_grey_d = "#6F7C8C"
    c_tip = "#1D2128"
    c_beak = "#EFA822"
    c_red = "#DA2E22"
    c_foot = "#E68C28"
    c_web = "#ECA448"

    bw, nw, hw = {"Body": 1.0}, {"Neck": 1.0}, {"Head": 1.0}

    # Sleek aerodynamic white coastal gull body
    body_secs = [
        {"y":  0.26, "z": 0.265, "rx": 0.056, "rz_top": 0.044, "rz_bot": 0.042, "w": {"Body": 0.55, "Tail": 0.45}, "pitch_deg": 10.0},
        {"y":  0.12, "z": 0.280, "rx": 0.118, "rz_top": 0.092, "rz_bot": 0.095, "w": bw, "hull": 0.16, "pitch_deg": 10.0},
        {"y": -0.04, "z": 0.305, "rx": 0.132, "rz_top": 0.104, "rz_bot": 0.115, "w": bw, "hull": 0.18, "pitch_deg": 12.0},
        {"y": -0.17, "z": 0.352, "rx": 0.094, "rz_top": 0.082, "rz_bot": 0.088, "w": {"Body": 0.65, "Neck": 0.35}, "pitch_deg": 24.0},
        {"y": -0.22, "z": 0.382, "rx": 0.060, "rz_top": 0.056, "rz_bot": 0.056, "w": {"Body": 0.30, "Neck": 0.70}, "pitch_deg": 35.0},
    ]
    add_spine_loft(
        mb,
        body_secs,
        color=c_white,
        n_sides=14,
        color_fn=lambda fc, *_: c_grey if (fc.z > 0.36 and fc.y > -0.10) else (c_pearl if fc.z < 0.25 else c_white),
    )

    # Graceful white neck + sleek rounded gull head
    mb.add_limb(
        [
            ((0.0, -0.16, 0.35), 0.064, 0.066, {"Body": 0.35, "Neck": 0.65}),
            ((0.0, -0.185, 0.42), 0.056, 0.058, nw),
            ((0.0, -0.20, 0.48), 0.052, 0.056, {"Neck": 0.35, "Head": 0.65}),
        ],
        color=c_white,
        n_sides=12,
        smooth=True,
    )
    head_secs = [
        {"y": -0.155, "z": 0.492, "rx": 0.052, "rz_top": 0.050, "rz_bot": 0.044, "w": hw, "pitch_deg": 0.0},
        {"y": -0.205, "z": 0.498, "rx": 0.064, "rz_top": 0.058, "rz_bot": 0.052, "w": hw, "pitch_deg": 0.0},
        {"y": -0.258, "z": 0.488, "rx": 0.048, "rz_top": 0.044, "rz_bot": 0.038, "w": hw, "pitch_deg": 0.0},
        {"y": -0.285, "z": 0.478, "rx": 0.030, "rz_top": 0.026, "rz_bot": 0.022, "w": hw, "pitch_deg": 0.0},
    ]
    add_spine_loft(mb, head_secs, color=c_white, n_sides=12)
    for sx in (-1.0, 1.0):
        add_eye_unit(
            mb,
            (sx * 0.052, -0.236, 0.506),
            radius=0.015,
            iris_color="#F0CA38",
            pupil_color="#101216",
            lid_color=c_pearl,
            weights=hw,
            gaze=(sx * 0.72, -0.68, 0.06),
            catchlight=True,
        )

    # Hooked golden gull beak with iconic red herring-gull gonys spot on lower mandible!
    beak_secs = [
        {"y": -0.275, "z": 0.480, "rx": 0.022, "rz_top": 0.020, "rz_bot": 0.016, "w": {"Head": 0.45, "Beak": 0.55}, "pitch_deg": -4.0},
        {"y": -0.340, "z": 0.476, "rx": 0.016, "rz_top": 0.016, "rz_bot": 0.015, "w": {"Beak": 1.0}, "pitch_deg": -6.0},
        {"y": -0.382, "z": 0.468, "rx": 0.011, "rz_top": 0.013, "rz_bot": 0.011, "w": {"Beak": 1.0}, "pitch_deg": -24.0},
        {"y": -0.405, "z": 0.450, "rx": 0.004, "rz_top": 0.005, "rz_bot": 0.004, "w": {"Beak": 1.0}, "pitch_deg": -42.0},
    ]
    add_spine_loft(
        mb,
        beak_secs,
        color=c_beak,
        n_sides=10,
        color_fn=lambda fc, *_: c_red if (fc.y < -0.335 and fc.y > -0.388 and fc.z < 0.472) else c_beak,
    )

    # Layered slate-grey coastal wing coverts & sleek jet-black primary wingtips w/ tiny white mirror spots!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ww = {f"Wing_{side}": 1.0}
        wtw = {f"Wing_{side}": 0.35, f"WingTip_{side}": 0.65}
        wt = {f"WingTip_{side}": 1.0}
        # Wing mantle saddle
        mb.add_lobe(
            (sx * 0.126, 0.01, 0.315),
            (0.036, 0.145, 0.064),
            c_grey,
            ww,
            subdiv=2,
            rot_euler=(0.0, sx * math.radians(-12), sx * math.radians(-8)),
            smooth=True,
        )
        # Upper slate-grey covert feathers (4 layered blades)
        for fi in range(4):
            fy = -0.060 + fi * 0.048
            add_feather_blade(
                mb,
                origin=(sx * 0.142, fy, 0.326 - fi * 0.010),
                direction=(sx * 0.08, 0.98, -0.16),
                up_hint=(sx * 0.92, 0.0, 0.38),
                length=0.135,
                width=0.040,
                thickness=0.007,
                arch=0.008,
                color_base=c_grey,
                color_tip=c_grey_d,
                weights=ww,
            )
        # Crisp white trailing secondary edge feathers
        for fi in range(3):
            fy = 0.030 + fi * 0.044
            add_feather_blade(
                mb,
                origin=(sx * 0.146, fy, 0.296 - fi * 0.008),
                direction=(sx * 0.04, 0.98, -0.14),
                up_hint=(sx * 0.96, 0.0, 0.26),
                length=0.118,
                width=0.036,
                thickness=0.006,
                arch=0.006,
                color_base=c_grey_d,
                color_tip=c_white,
                weights=wtw,
            )
        # Long crossing jet-black primary wingtips extending past tail with white mirror dots!
        for fi in range(4):
            add_feather_blade(
                mb,
                origin=(sx * (0.135 - fi * 0.012), 0.155 + fi * 0.024, 0.278 - fi * 0.005),
                direction=(-sx * 0.22, 0.97, -0.08),
                up_hint=(sx * 0.72, 0.0, 0.68),
                length=0.225 - fi * 0.012,
                width=0.032,
                thickness=0.006,
                arch=0.008,
                color_base=c_tip,
                color_tip="#14171C",
                weights=wt,
            )
        mb.add_lobe((sx * 0.072, 0.362, 0.258), (0.012, 0.018, 0.008), c_white, wt, subdiv=1, smooth=True)

    # Crisp fanned snowy-white tail (5 layered blades)
    for ti in range(5):
        u = (ti / 4.0) * 2.0 - 1.0
        add_feather_blade(
            mb,
            origin=(u * 0.030, 0.235, 0.262),
            direction=(u * 0.24, 0.97, -0.06),
            up_hint=(0.0, 0.0, 1.0),
            length=0.175 - 0.018 * (u * u),
            width=0.038,
            thickness=0.006,
            arch=0.004,
            color_base=c_white,
            color_tip=c_pearl,
            weights={"Tail": 1.0},
        )

    # Slender coastal orange-gold legs & grounded webbed feet at exact minZ = 0.000!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        lw = {f"Leg_{side}": 1.0}
        mb.add_lobe((sx * 0.062, 0.00, 0.195), (0.030, 0.034, 0.038), c_white, {"Body": 0.45, f"Leg_{side}": 0.55}, subdiv=1, smooth=True)
        mb.add_limb(
            [
                ((sx * 0.062,  0.005, 0.185), 0.015, 0.015, lw),
                ((sx * 0.062,  0.014, 0.105), 0.012, 0.012, lw),
                ((sx * 0.062, -0.012, 0.014), 0.011, 0.011, lw),
            ],
            color=c_foot,
            n_sides=8,
            smooth=True,
        )
        add_webbed_foot(
            mb,
            ankle_xy=(sx * 0.062, -0.012),
            toe_len=0.088,
            spread_deg=34.0,
            color_toe=c_foot,
            color_web=c_web,
            weights=lw,
            toe_r=0.0085,
            n_toes=3,
            rear_toe_len=0.026,
        )

    mb.finalize(make_hdos_material("HDOS_Seagull", pbr="matte"), arm_obj)

    # 1. Idle (72f): Alert Port Sarim coastal look-around & occasional gull squawk!
    ia = {"Body": (0, 0, 0), "Neck": (0, 0, -6), "Head": (0, 0, -8), "Tail": (2, 0, 0)}
    ib = {"Body": (2, 0, 0), "Neck": (-6, 0, 18), "Head": (6, 0, 24), "Beak": (10, 0, 0), "Tail": (6, 0, 4)}
    ic = {"Body": (-2, 0, 0), "Neck": (-4, 0, -20), "Head": (4, 0, -24), "Tail": (-4, 0, -4)}
    author_checked_action(arm_obj, "idle", 72, [
        (0,  ia, {"Body": (0, 0,  0.000)}),
        (24, ib, {"Body": (0, 0,  0.008)}),
        (48, ic, {"Body": (0, 0,  0.004)}),
        (72, ia, {"Body": (0, 0,  0.000)}),
    ])
    # 2. Walk (24f): Brisk coastal gull strut
    author_checked_action(arm_obj, "walk", 24, [
        (0,  {"Body": (4, 6, -4), "Leg_L": quad_leg(30), "Leg_R": quad_leg(-26), "Neck": (-6, 0, 4), "Head": (6, 0, 4)}, {"Body": (0, 0, 0.010)}),
        (12, {"Body": (4, -6, 4), "Leg_L": quad_leg(-26), "Leg_R": quad_leg(30), "Neck": (6, 0, -4), "Head": (-6, 0, -4)}, {"Body": (0, 0, 0.010)}),
        (24, {"Body": (4, 6, -4), "Leg_L": quad_leg(30), "Leg_R": quad_leg(-26), "Neck": (-6, 0, 4), "Head": (6, 0, 4)}, {"Body": (0, 0, 0.010)}),
    ])
    # 3. Attack (26f): Dramatic flapping coastal swoop-peck!
    a_rise = {
        "Body": (-16, 0, 0), "Neck": (-14, 0, 0), "Head": (-8, 0, 0),
        "Wing_L": (0, -76, 16), "WingTip_L": (0, -24, 0),
        "Wing_R": (0, 76, -16), "WingTip_R": (0, 24, 0),
    }
    a_swoop = {
        "Body": (18, 0, 0), "Neck": (26, 0, 0), "Head": (18, 0, 0), "Beak": (16, 0, 0),
        "Wing_L": (0, 22, -10), "WingTip_L": (0, 12, 0),
        "Wing_R": (0, -22, 10), "WingTip_R": (0, -12, 0),
    }
    author_checked_action(arm_obj, "attack", 26, [
        (0,  ia,      {"Body": (0,  0.00, 0.00)}),
        (8,  a_rise,  {"Body": (0,  0.02, 0.18)}),
        (15, a_swoop, {"Body": (0, -0.14, 0.08)}),
        (26, ia,      {"Body": (0,  0.00, 0.00)}),
    ])
    # 4. Death (36f): Crumpled gull on side
    d_end = {"Root": (0, 88, 0), "Wing_L": (0, -48, 0), "Wing_R": (0, 48, 0), "Neck": (20, 0, 16)}
    author_checked_action(arm_obj, "death", 36, [
        (0,  ia,    {"Root": (0, 0, 0)}),
        (22, d_end, {"Root": (0.14, 0, 0.12)}),
        (36, d_end, {"Root": (0.14, 0, 0.12)}),
    ])

    out = NPC_OUT_DIR / "seagull.glb"
    export_glb(out)
    return out


# ==============================================================================
# GROUP C: WILDERNESS BEASTS & MYTHICAL (5 GLBs)
# ==============================================================================

# ------------------------------------------------------------------------------
# 9 & 10. BEAR (Black Bear, 2,600–3,600 tris) & GRIZZLY BEAR (2,800–4,000 tris)
# ------------------------------------------------------------------------------
def _build_bear_common(grizzly: bool):
    clear_scene()
    s = 1.14 if grizzly else 0.98
    bones = [
        ("Root",    (0.0,  0.00, 0.00),              (0.0,  0.00, 0.16 * s),        None,      None),
        ("Pelvis",  (0.0,  0.40 * s, 0.80 * s),      (0.0,  0.00, 0.84 * s),        "Root",    None),
        ("Spine",   (0.0,  0.00, 0.84 * s),          (0.0, -0.46 * s, 0.94 * s),    "Pelvis",  None),
        ("Neck",    (0.0, -0.46 * s, 0.94 * s),      (0.0, -0.68 * s, 1.00 * s),    "Spine",   None),
        ("Head",    (0.0, -0.68 * s, 1.00 * s),      (0.0, -1.04 * s, 0.96 * s),    "Neck",    None),
        ("Jaw",     (0.0, -0.74 * s, 0.90 * s),      (0.0, -1.02 * s, 0.86 * s),    "Head",    None),
        ("LegFL_U", ( 0.28 * s, -0.38 * s, 0.78 * s),( 0.28 * s, -0.38 * s, 0.38 * s),"Spine", None),
        ("LegFL_L", ( 0.28 * s, -0.38 * s, 0.38 * s),( 0.28 * s, -0.40 * s, 0.04 * s),"LegFL_U",None),
        ("LegFR_U", (-0.28 * s, -0.38 * s, 0.78 * s),(-0.28 * s, -0.38 * s, 0.38 * s),"Spine", None),
        ("LegFR_L", (-0.28 * s, -0.38 * s, 0.38 * s),(-0.28 * s, -0.40 * s, 0.04 * s),"LegFR_U",None),
        ("LegBL_U", ( 0.26 * s,  0.46 * s, 0.76 * s),( 0.26 * s,  0.50 * s, 0.36 * s),"Pelvis",None),
        ("LegBL_L", ( 0.26 * s,  0.50 * s, 0.36 * s),( 0.26 * s,  0.46 * s, 0.04 * s),"LegBL_U",None),
        ("LegBR_U", (-0.26 * s,  0.46 * s, 0.76 * s),(-0.26 * s,  0.50 * s, 0.36 * s),"Pelvis",None),
        ("LegBR_L", (-0.26 * s,  0.50 * s, 0.36 * s),(-0.26 * s,  0.46 * s, 0.04 * s),"LegBR_U",None),
    ]
    arm_obj = create_armature("GrizzlyBearRig" if grizzly else "BlackBearRig", bones)
    mb = HdosMeshBuilder("GrizzlyBear_Body" if grizzly else "BlackBear_Body")
    mb_acc = HdosMeshBuilder("GrizzlyBear_Accents" if grizzly else "BlackBear_Accents")

    if grizzly:
        c_fur = "#6F4A2B"
        c_fur_d = "#472D18"
        c_fur_hi = "#9C754E"  # Silver-frosted grizzled ruff tips!
        c_snout = "#9C744E"
        c_nose = "#1A1514"
        c_claw = "#E5DCC4"
        c_eye = "#E08822"
    else:
        c_fur = "#1C1D22"     # Sleek glossy jet-black forest bear!
        c_fur_d = "#121318"
        c_fur_hi = "#2E3038"
        c_snout = "#946E4A"   # Iconic black-bear tawny muzzle!
        c_nose = "#0E0D0E"
        c_claw = "#DCD4C2"
        c_eye = "#D28226"
    c_fang = "#F4EFE0"
    c_gum = "#8A323A"

    pw, sw, nw, hw, jw = {"Pelvis": 1.0}, {"Spine": 1.0}, {"Neck": 1.0}, {"Head": 1.0}, {"Jaw": 1.0}

    def bear_coat_color(fc, *_args):
        if grizzly and fc.z > 1.08 * s and -0.58 * s < fc.y < 0.10 * s:
            return c_fur_hi
        if fc.z < 0.56 * s:
            return c_fur_d
        return c_fur

    # Heavy powerful ursine barrel torso + broad humped shoulders!
    hump_boost = 0.075 if grizzly else 0.032
    torso_secs = [
        {"y":  0.68 * s, "z": 0.80 * s, "rx": 0.22 * s, "rz_top": 0.20 * s, "rz_bot": 0.19 * s, "w": pw, "pitch_deg": 0.0},
        {"y":  0.46 * s, "z": 0.84 * s, "rx": 0.37 * s, "rz_top": 0.32 * s, "rz_bot": 0.30 * s, "w": pw, "pitch_deg": 0.0},
        {"y":  0.14 * s, "z": 0.86 * s, "rx": 0.42 * s, "rz_top": 0.35 * s, "rz_bot": 0.36 * s, "w": {"Pelvis": 0.55, "Spine": 0.45}, "pitch_deg": 0.0},
        {"y": -0.16 * s, "z": 0.90 * s, "rx": 0.43 * s, "rz_top": (0.38 + hump_boost) * s, "rz_bot": 0.37 * s, "w": {"Pelvis": 0.15, "Spine": 0.85}, "ridge": 0.04 * s, "pitch_deg": 0.0},
        {"y": -0.40 * s, "z": 0.94 * s, "rx": 0.41 * s, "rz_top": (0.39 + hump_boost) * s, "rz_bot": 0.35 * s, "w": sw, "ridge": 0.05 * s, "pitch_deg": 0.0},
        {"y": -0.60 * s, "z": 0.96 * s, "rx": 0.28 * s, "rz_top": 0.27 * s, "rz_bot": 0.26 * s, "w": {"Spine": 0.55, "Neck": 0.45}, "pitch_deg": 0.0},
    ]
    add_spine_loft(mb, torso_secs, color=c_fur, n_sides=16, color_fn=bear_coat_color)

    # Massive shoulder hump mass blended seamlessly into muscular dorsal spine!
    mb.add_lobe(
        (0.0, -0.28 * s, (1.19 + hump_boost * 0.55) * s),
        ((0.35 if grizzly else 0.30) * s, (0.32 if grizzly else 0.28) * s, (0.20 if grizzly else 0.14) * s),
        c_fur_hi if grizzly else c_fur,
        sw,
        subdiv=2,
        jitter=0.05,
        seed=71 if grizzly else 72,
        smooth=True,
    )
    # Stubby bear tail
    mb.add_lobe((0.0, 0.74 * s, 0.85 * s), (0.095 * s, 0.11 * s, 0.095 * s), c_fur_d, pw, subdiv=1, smooth=True)

    # Layered shaggy fur tufts along neck/shoulder ruff & haunches (extra lush on Grizzly!)
    ruff_count = 14 if grizzly else 8
    for ri in range(ruff_count):
        a = -math.pi * 0.78 + (math.pi * 1.56 * ri / max(1, ruff_count - 1))
        rx_p = math.sin(a) * (0.32 if grizzly else 0.28) * s
        rz_p = (0.98 + math.cos(a) * 0.26) * s
        mb.add_fur_tuft(
            (rx_p, -0.50 * s, rz_p),
            direction=(math.sin(a) * 0.45, 0.78, math.cos(a) * 0.28 - 0.18),
            length=(0.24 if grizzly else 0.15) * s,
            width=(0.11 if grizzly else 0.085) * s,
            color=c_fur_hi if grizzly else c_fur,
            tip_color=c_fur_d,
            weights={"Spine": 0.45, "Neck": 0.55},
        )
    if grizzly:
        # Extra grizzly dorsal shaggy mane tufts along shoulder hump & elbows!
        for hy_off, hx_off in ((-0.36, 0.0), (-0.22, 0.14), (-0.22, -0.14), (-0.06, 0.0)):
            mb.add_fur_tuft(
                (hx_off * s, hy_off * s, 1.38 * s),
                direction=(hx_off * 0.5, 0.85, 0.22),
                length=0.22 * s,
                width=0.115 * s,
                color=c_fur_hi,
                tip_color=c_fur,
                weights=sw,
            )

    # Broad bear skull, furry cheek ruffs, rounded tufted ears, tawny snout & articulated fanged roaring jaw!
    mb.add_lobe((0.0, -0.73 * s, 1.03 * s), (0.255 * s, 0.245 * s, 0.225 * s), c_fur, hw, subdiv=2, smooth=True)
    # Prominent brow & cheek jowls
    mb.add_lobe((0.0, -0.82 * s, 1.13 * s), (0.18 * s, 0.12 * s, 0.078 * s), c_fur_d, hw, subdiv=1, smooth=True)
    for sx in (-1.0, 1.0):
        # Cheek fur ruffs
        mb.add_fur_tuft(
            (sx * 0.22 * s, -0.74 * s, 0.98 * s),
            (sx * 0.72, 0.55, -0.25),
            (0.16 if grizzly else 0.11) * s,
            0.082 * s,
            c_fur_hi if grizzly else c_fur_d,
            c_fur_d,
            hw,
        )
        # Rounded furry bear ears w/ dark inner hollows
        mb.add_lobe((sx * 0.175 * s, -0.69 * s, 1.24 * s), (0.070 * s, 0.044 * s, 0.072 * s), c_fur_d, hw, subdiv=2, smooth=True)
        mb.add_lobe((sx * 0.175 * s, -0.725 * s, 1.235 * s), (0.042 * s, 0.020 * s, 0.044 * s), "#3A2820", hw, subdiv=1, smooth=True)
        # Fierce alert bear eyes
        add_eye_unit(
            mb,
            (sx * 0.128 * s, -0.905 * s, 1.085 * s),
            radius=0.026 * s,
            iris_color=c_eye,
            pupil_color="#0D0B0C",
            lid_color=c_fur_d,
            weights=hw,
            gaze=(sx * 0.32, -0.94, 0.02),
            catchlight=True,
        )

    # Tapered tawny bear snout & glossy wet black nose + nostrils
    snout_secs = [
        {"y": -0.82 * s, "z": 1.01 * s, "rx": 0.145 * s, "rz_top": 0.115 * s, "rz_bot": 0.082 * s, "w": hw, "pitch_deg": -8.0},
        {"y": -0.97 * s, "z": 0.99 * s, "rx": 0.115 * s, "rz_top": 0.090 * s, "rz_bot": 0.062 * s, "w": hw, "pitch_deg": -8.0},
        {"y": -1.10 * s, "z": 0.97 * s, "rx": 0.082 * s, "rz_top": 0.068 * s, "rz_bot": 0.045 * s, "w": hw, "pitch_deg": -6.0},
    ]
    add_spine_loft(mb, snout_secs, color=c_snout, n_sides=12)
    mb_acc.add_lobe((0.0, -1.14 * s, 1.00 * s), (0.056 * s, 0.042 * s, 0.040 * s), c_nose, hw, subdiv=2, smooth=True)
    # Battle-scarred facial slash across grizzly snout & brow!
    if grizzly:
        mb_acc.add_limb(
            [
                ((-0.095 * s, -0.95 * s, 1.11 * s), 0.011 * s, 0.008 * s, hw),
                ((-0.030 * s, -1.02 * s, 1.06 * s), 0.012 * s, 0.008 * s, hw),
                (( 0.045 * s, -1.09 * s, 1.01 * s), 0.010 * s, 0.007 * s, hw),
            ],
            color="#C88A82",
            n_sides=6,
            smooth=True,
        )

    # Articulated roaring lower jaw + inner rosy tongue + 4 sharp ivory canine fangs!
    mb.add_loft(
        [
            {"c": (0.0, -0.82 * s, 0.87 * s), "rx": 0.115 * s, "ry": 0.125 * s, "n": 10, "w": jw, "front_y": 1.45},
            {"c": (0.0, -0.86 * s, 0.915 * s), "rx": 0.105 * s, "ry": 0.120 * s, "n": 10, "w": jw, "front_y": 1.45},
        ],
        color=c_snout,
        top_color=c_gum,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )
    mb_acc.add_lobe((0.0, -0.94 * s, 0.918 * s), (0.052 * s, 0.088 * s, 0.022 * s), "#D85C66", jw, subdiv=1, smooth=True)
    for sx in (-1.0, 1.0):
        # Upper canine fangs
        mb_acc.add_horn(
            [((sx * 0.058 * s, -1.035 * s, 0.945 * s), 0.017 * s), ((sx * 0.058 * s, -1.045 * s, 0.878 * s), 0.003 * s)],
            color=c_fang, tip_color=c_fang, n_sides=6, weights=hw, smooth=True,
        )
        # Lower canine fangs
        mb_acc.add_horn(
            [((sx * 0.048 * s, -1.010 * s, 0.910 * s), 0.014 * s), ((sx * 0.048 * s, -1.020 * s, 0.958 * s), 0.003 * s)],
            color=c_fang, tip_color=c_fang, n_sides=6, weights=jw, smooth=True,
        )

    # Heavy trunk-like shaggy plantigrade bear limbs tucked smoothly into muscular shoulders & haunches!
    claw_l = (0.115 if grizzly else 0.072) * s
    for tag, sx, y0, yk, yf, pb in (
        ("FL",  1.0, -0.38 * s, -0.37 * s, -0.40 * s, "Spine"),
        ("FR", -1.0, -0.38 * s, -0.37 * s, -0.40 * s, "Spine"),
        ("BL",  1.0,  0.46 * s,  0.50 * s,  0.46 * s, "Pelvis"),
        ("BR", -1.0,  0.46 * s,  0.50 * s,  0.46 * s, "Pelvis"),
    ):
        lu, ll = f"Leg{tag}_U", f"Leg{tag}_L"
        # Organic muscular shoulder / haunch dome bridging torso seamlessly into upper limb
        mb.add_lobe(
            (sx * 0.24 * s, y0, 0.78 * s),
            (0.185 * s, 0.215 * s, 0.215 * s),
            c_fur,
            {pb: 0.45, lu: 0.55},
            subdiv=2,
            smooth=True,
        )
        mb.add_limb(
            [
                ((sx * 0.20 * s, y0, 0.80 * s), 0.145 * s, 0.165 * s, {pb: 0.40, lu: 0.60}),
                ((sx * 0.25 * s, y0, 0.62 * s), 0.158 * s, 0.168 * s, {lu: 1.0}),
                ((sx * 0.25 * s, yk, 0.38 * s), 0.138 * s, 0.148 * s, {lu: 0.50, ll: 0.50}),
                ((sx * 0.25 * s, yf, 0.11 * s), 0.122 * s, 0.132 * s, {ll: 1.0}),
            ],
            color=c_fur_d,
            ring_colors=[c_fur, c_fur, c_fur_d],
            n_sides=12,
            smooth=True,
        )
        # Shaggy elbow/hock fur tufts
        mb.add_fur_tuft(
            (sx * 0.26 * s, yk + 0.12 * s, 0.44 * s),
            (sx * 0.25, 0.75, -0.55),
            (0.18 if grizzly else 0.12) * s,
            0.078 * s,
            c_fur_hi if grizzly else c_fur,
            c_fur_d,
            {lu: 0.6, ll: 0.4},
        )
        if grizzly:
            mb.add_fur_tuft(
                (sx * 0.30 * s, y0 + 0.04 * s, 0.66 * s),
                (sx * 0.35, 0.70, -0.60),
                0.18 * s,
                0.088 * s,
                c_fur_hi,
                c_fur,
                {pb: 0.3, lu: 0.7},
            )
        add_paw(
            mb,
            center_xy=(sx * 0.25 * s, yf - 0.05 * s),
            rx=0.132 * s,
            ry=0.165 * s,
            height=0.110 * s,
            color_paw=c_fur_d,
            color_claw=c_claw,
            weights={ll: 1.0},
            n_toes=4,
            claw_len=claw_l,
            claw_r=0.015 * s,
            claw_mb=mb_acc,
        )

    mb.finalize(make_hdos_material("HDOS_GrizzlyBear" if grizzly else "HDOS_BlackBear", pbr="fur"), arm_obj)
    mb_acc.finalize(make_hdos_material("HDOS_GrizzlyBear_Acc" if grizzly else "HDOS_BlackBear_Acc", pbr="matte"), arm_obj)

    # 1. Idle (78f): Heavy ursine breathing, sniffing sway & jaw grumble
    ia = {"Pelvis": (0, 0, 0), "Spine": (2, 0, 3), "Neck": (4, 0, 6), "Head": (-2, 0, 6), "Jaw": (4, 0, 0)}
    ib = {"Pelvis": (0, 0, 0), "Spine": (-3, 0, -3), "Neck": (-5, 0, -8), "Head": (-6, 0, -10), "Jaw": (12, 0, 0)}
    author_checked_action(arm_obj, "idle", 78, [
        (0,  ia, {"Pelvis": (0, 0, -0.016 * s)}),
        (39, ib, {"Pelvis": (0, 0,  0.020 * s)}),
        (78, ia, {"Pelvis": (0, 0, -0.016 * s)}),
    ])

    # 2. Walk (40f): Heavy lumbering rolling-shoulder bear stride!
    w1 = {
        "Pelvis": (2, 4, -5), "Spine": (2, -4, 5), "Neck": (-4, 0, 5), "Head": (4, 0, 4),
        "LegFL_U": quad_leg(24), "LegFL_L": quad_leg(-14),
        "LegBR_U": quad_leg(22), "LegBR_L": quad_leg(-12),
        "LegFR_U": quad_leg(-20), "LegFR_L": quad_leg(-22),
        "LegBL_U": quad_leg(-18), "LegBL_L": quad_leg(-20),
    }
    w2 = {
        "Pelvis": (2, -4, 5), "Spine": (2, 4, -5), "Neck": (-4, 0, -5), "Head": (4, 0, -4),
        "LegFR_U": quad_leg(24), "LegFR_L": quad_leg(-14),
        "LegBL_U": quad_leg(22), "LegBL_L": quad_leg(-12),
        "LegFL_U": quad_leg(-20), "LegFL_L": quad_leg(-22),
        "LegBR_U": quad_leg(-18), "LegBR_L": quad_leg(-20),
    }
    author_checked_action(arm_obj, "walk", 40, [
        (0,  w1, {"Pelvis": (0, 0, -0.022 * s)}),
        (10, ib, {"Pelvis": (0, 0,  0.022 * s)}),
        (20, w2, {"Pelvis": (0, 0, -0.022 * s)}),
        (30, ia, {"Pelvis": (0, 0,  0.022 * s)}),
        (40, w1, {"Pelvis": (0, 0, -0.022 * s)}),
    ])

    # 3. Attack (34f): Terrifying roaring upright hind-leg maul / claw swipe (hind paws planted on ground!)
    rear_pitch = -44 if grizzly else -38
    a_rear = {
        "Pelvis": (rear_pitch, 0, 0), "Spine": (-16, 0, -10), "Neck": (-6, 0, 6), "Head": (24, 0, 6), "Jaw": (42, 0, 0),
        "LegFL_U": quad_leg(66, -24), "LegFL_L": quad_leg(-46),
        "LegFR_U": quad_leg(78,  22), "LegFR_L": quad_leg(-38),
        "LegBL_U": quad_leg(rear_pitch * 0.92), "LegBL_L": quad_leg(4),
        "LegBR_U": quad_leg(rear_pitch * 0.92), "LegBR_L": quad_leg(4),
    }
    a_maul = {
        "Pelvis": (8, 0, 0), "Spine": (18, 0, 14), "Neck": (16, 0, -8), "Head": (8, 0, -8), "Jaw": (14, 0, 0),
        "LegFL_U": quad_leg(44, 12), "LegFL_L": quad_leg(-14),
        "LegFR_U": quad_leg(28, -10), "LegFR_L": quad_leg(-12),
    }
    author_checked_action(arm_obj, "attack", 34, [
        (0,  ia,     {"Pelvis": (0,  0.00,      0.00)}),
        (12, a_rear, {"Pelvis": (0,  0.06 * s, -0.02 * s)}),
        (20, a_maul, {"Pelvis": (0, -0.20 * s, -0.04 * s)}),
        (25, a_maul, {"Pelvis": (0, -0.14 * s, -0.03 * s)}),
        (34, ia,     {"Pelvis": (0,  0.00,      0.00)}),
    ])

    # 4. Death (48f): Heavy roaring stagger & collapse onto flank
    d1 = {"Root": (0, 32, 0), "Neck": (18, 12, 0), "Jaw": (30, 0, 0)}
    d2 = {
        "Root": (0, 86, 6), "Neck": (16, 10, 0), "Head": (18, 8, 0), "Jaw": (16, 0, 0),
        "LegFL_U": quad_leg(24, -18), "LegFR_U": quad_leg(-14, 16),
        "LegBL_U": quad_leg(18, -14), "LegBR_U": quad_leg(-12, 14),
    }
    author_checked_action(arm_obj, "death", 48, [
        (0,  ia, {"Root": (0, 0, 0)}),
        (15, d1, {"Root": (0, 0, -0.06 * s)}),
        (32, d2, {"Root": (0.34 * s, 0, 0.30 * s)}),
        (48, d2, {"Root": (0.34 * s, 0, 0.30 * s)}),
    ])

    out = NPC_OUT_DIR / ("grizzly_bear.glb" if grizzly else "bear.glb")
    export_glb(out)
    return out


def build_bear_glb():
    return _build_bear_common(grizzly=False)


def build_grizzly_bear_glb():
    return _build_bear_common(grizzly=True)


# ------------------------------------------------------------------------------
# 11. WOLF (2,400–3,400 tris — Predatory timber wolf w/ thick ruff & bared fangs!)
# ------------------------------------------------------------------------------
def build_wolf_glb():
    clear_scene()
    bones = [
        ("Root",    (0.0,  0.00, 0.00), (0.0,  0.00, 0.14), None,      None),
        ("Pelvis",  (0.0,  0.34, 0.62), (0.0,  0.00, 0.64), "Root",    None),
        ("Spine",   (0.0,  0.00, 0.64), (0.0, -0.40, 0.70), "Pelvis",  None),
        ("Neck",    (0.0, -0.40, 0.70), (0.0, -0.60, 0.84), "Spine",   None),
        ("Head",    (0.0, -0.60, 0.84), (0.0, -0.96, 0.80), "Neck",    None),
        ("Jaw",     (0.0, -0.66, 0.74), (0.0, -0.94, 0.71), "Head",    None),
        ("Tail_1",  (0.0,  0.52, 0.66), (0.0,  0.78, 0.54), "Pelvis",  None),
        ("Tail_2",  (0.0,  0.78, 0.54), (0.0,  1.00, 0.42), "Tail_1",  None),
        ("LegFL_U", ( 0.145, -0.35, 0.60), ( 0.145, -0.35, 0.30), "Spine",   None),
        ("LegFL_L", ( 0.145, -0.35, 0.30), ( 0.145, -0.37, 0.02), "LegFL_U", None),
        ("LegFR_U", (-0.145, -0.35, 0.60), (-0.145, -0.35, 0.30), "Spine",   None),
        ("LegFR_L", (-0.145, -0.35, 0.30), (-0.145, -0.37, 0.02), "LegFR_U", None),
        ("LegBL_U", ( 0.145,  0.40, 0.60), ( 0.145,  0.46, 0.30), "Pelvis",  None),
        ("LegBL_L", ( 0.145,  0.46, 0.30), ( 0.145,  0.42, 0.02), "LegBL_U", None),
        ("LegBR_U", (-0.145,  0.40, 0.60), (-0.145,  0.46, 0.30), "Pelvis",  None),
        ("LegBR_L", (-0.145,  0.46, 0.30), (-0.145,  0.42, 0.02), "LegBR_U", None),
    ]
    arm_obj = create_armature("WolfRig", bones)
    mb = HdosMeshBuilder("Wolf_Body")
    mb_eye = HdosMeshBuilder("Wolf_Eyes")

    c_dark = "#3D424C"
    c_slate = "#646C78"
    c_silver = "#9DA4AE"
    c_cream = "#DDDCD2"
    c_nose = "#16161A"
    c_fang = "#F8F6EE"
    c_amber = "#F8B624"

    pw, sw, nw, hw, jw = {"Pelvis": 1.0}, {"Spine": 1.0}, {"Neck": 1.0}, {"Head": 1.0}, {"Jaw": 1.0}

    def wolf_coat(fc, *_args):
        if fc.z < 0.56 - max(0.0, -fc.y) * 0.14:
            return c_cream
        if fc.z > 0.77 and abs(fc.x) < 0.13:
            return c_dark
        if fc.z < 0.66:
            return c_silver
        return c_slate

    # Lean athletic canine torso: deep predatory ribcage, tucked-up waist, muscular haunches!
    torso_secs = [
        {"y":  0.54, "z": 0.64, "rx": 0.125, "rz_top": 0.125, "rz_bot": 0.115, "w": pw, "pitch_deg": 0.0},
        {"y":  0.38, "z": 0.65, "rx": 0.188, "rz_top": 0.175, "rz_bot": 0.165, "w": pw, "pitch_deg": 0.0},
        {"y":  0.14, "z": 0.66, "rx": 0.168, "rz_top": 0.165, "rz_bot": 0.135, "w": {"Pelvis": 0.55, "Spine": 0.45}, "pitch_deg": 0.0},
        {"y": -0.14, "z": 0.67, "rx": 0.215, "rz_top": 0.200, "rz_bot": 0.235, "w": {"Pelvis": 0.15, "Spine": 0.85}, "pinch_top": 0.12, "pitch_deg": 0.0},
        {"y": -0.38, "z": 0.70, "rx": 0.228, "rz_top": 0.220, "rz_bot": 0.240, "w": sw, "pinch_top": 0.14, "pitch_deg": 0.0},
        {"y": -0.52, "z": 0.75, "rx": 0.168, "rz_top": 0.172, "rz_bot": 0.168, "w": {"Spine": 0.50, "Neck": 0.50}, "pitch_deg": 18.0},
    ]
    add_spine_loft(mb, torso_secs, color=c_slate, n_sides=14, color_fn=wolf_coat)

    # Thick sculpted lupine neck & shoulder hackle ruff!
    mb.add_limb(
        [
            ((0.0, -0.44, 0.74), 0.145, 0.155, {"Spine": 0.35, "Neck": 0.65}),
            ((0.0, -0.58, 0.84), 0.120, 0.125, {"Neck": 0.45, "Head": 0.55}),
        ],
        color=c_slate,
        n_sides=12,
        smooth=True,
        color_fn=lambda fc, *_: c_cream if fc.z < 0.74 else (c_dark if fc.z > 0.88 else c_slate),
    )
    for ri in range(12):
        a = -math.pi * 0.85 + (math.pi * 1.70 * ri / 11.0)
        rx_p = math.sin(a) * 0.175
        rz_p = 0.78 + math.cos(a) * 0.165
        t_col = c_cream if math.cos(a) < -0.25 else (c_dark if math.cos(a) > 0.55 else c_silver)
        mb.add_fur_tuft(
            (rx_p, -0.46, rz_p),
            direction=(math.sin(a) * 0.48, 0.82, math.cos(a) * 0.22 - 0.16),
            length=0.19,
            width=0.072,
            color=t_col,
            tip_color=c_cream if math.cos(a) < 0.0 else c_dark,
            weights={"Spine": 0.4, "Neck": 0.6},
        )

    # Sharp predatory lupine head: pointed erect ears, cheek ruffs, amber eyes, tapered snout & bared fangs!
    head_secs = [
        {"y": -0.56, "z": 0.86, "rx": 0.135, "rz_top": 0.122, "rz_bot": 0.095, "w": hw, "pitch_deg": -4.0},
        {"y": -0.70, "z": 0.86, "rx": 0.132, "rz_top": 0.114, "rz_bot": 0.085, "w": hw, "pitch_deg": -8.0},
        {"y": -0.84, "z": 0.83, "rx": 0.076, "rz_top": 0.068, "rz_bot": 0.044, "w": hw, "pitch_deg": -6.0},
        {"y": -0.98, "z": 0.81, "rx": 0.052, "rz_top": 0.046, "rz_bot": 0.032, "w": hw, "pitch_deg": -4.0},
        {"y": -1.03, "z": 0.80, "rx": 0.036, "rz_top": 0.030, "rz_bot": 0.024, "w": hw, "pitch_deg": 0.0},
    ]
    add_spine_loft(
        mb,
        head_secs,
        color=c_slate,
        n_sides=14,
        color_fn=lambda fc, *_: c_cream if fc.z < 0.805 else (c_dark if (abs(fc.x) < 0.055 and fc.z > 0.86) else c_slate),
    )
    mb.add_lobe((0.0, -1.04, 0.815), (0.032, 0.025, 0.024), c_nose, hw, subdiv=1, smooth=True)

    # Articulated snarling lower jaw + tongue + sharp bared ivory fangs!
    mb.add_loft(
        [
            {"c": (0.0, -0.74, 0.740), "rx": 0.072, "ry": 0.085, "n": 10, "w": jw, "front_y": 1.65},
            {"c": (0.0, -0.76, 0.775), "rx": 0.064, "ry": 0.080, "n": 10, "w": jw, "front_y": 1.65},
        ],
        color=c_cream,
        top_color="#8C323C",
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )
    for sx in (-1.0, 1.0):
        # Upper & lower sharp lupine fangs
        mb.add_horn([((sx * 0.036, -0.945, 0.790), 0.011), ((sx * 0.036, -0.952, 0.742), 0.002)], c_fang, c_fang, 6, hw)
        mb.add_horn([((sx * 0.030, -0.922, 0.768), 0.009), ((sx * 0.030, -0.928, 0.805), 0.002)], c_fang, c_fang, 6, jw)
        # Sculpted triangular erect pointed wolf ears w/ pale inner fuzz
        mb.add_wedge(
            (sx * 0.086, -0.60, 1.015), (0.056, 0.050, 0.145),
            taper_top=(0.14, 0.20), color=c_dark, weights=hw,
            rot_euler=(math.radians(-8), sx * math.radians(-14), sx * math.radians(-10)), smooth=True,
        )
        mb.add_wedge(
            (sx * 0.084, -0.620, 1.005), (0.032, 0.018, 0.102),
            taper_top=(0.14, 0.25), color=c_cream, weights=hw,
            rot_euler=(math.radians(-8), sx * math.radians(-14), sx * math.radians(-10)), smooth=True,
        )
        # Swept lupine cheek tufts
        mb.add_fur_tuft((sx * 0.12, -0.66, 0.81), (sx * 0.65, 0.75, -0.22), 0.11, 0.052, c_cream, c_silver, hw)
        # Piercing glowing amber wolf eyes!
        add_eye_unit(
            mb,
            (sx * 0.088, -0.745, 0.902),
            radius=0.021,
            iris_color=c_amber,
            pupil_color="#0D0C0E",
            lid_color=c_dark,
            weights=hw,
            gaze=(sx * 0.42, -0.90, 0.06),
            pupil_shape="slit",
            mb_eye=mb_eye,
            catchlight=True,
        )

    # Lush bushy wolf tail w/ dark charcoal tip!
    mb.add_limb(
        [
            ((0.0, 0.52, 0.66), 0.052, 0.052, {"Pelvis": 0.35, "Tail_1": 0.65}),
            ((0.0, 0.66, 0.60), 0.088, 0.082, {"Tail_1": 1.0}),
            ((0.0, 0.80, 0.52), 0.095, 0.088, {"Tail_1": 0.45, "Tail_2": 0.55}),
            ((0.0, 0.96, 0.44), 0.066, 0.062, {"Tail_2": 1.0}),
            ((0.0, 1.07, 0.39), 0.018, 0.018, {"Tail_2": 1.0}),
        ],
        color=c_slate,
        ring_colors=[c_slate, c_silver, c_dark, c_dark],
        n_sides=10,
        smooth=True,
    )
    for ti in range(4):
        mb.add_fur_tuft(
            (0.0, 0.68 + ti * 0.085, 0.56 - ti * 0.042),
            (0.0, 0.72, -0.68),
            0.12,
            0.054,
            c_silver if ti < 2 else c_dark,
            c_dark,
            {"Tail_1": 1.0} if ti < 2 else {"Tail_2": 1.0},
        )

    # 4 lean athletic wolf legs tucked smoothly into muscular shoulders/haunches at Z=0.000
    for tag, sx, y0, yk, yf, pb in (
        ("FL",  1.0, -0.35, -0.34, -0.37, "Spine"),
        ("FR", -1.0, -0.35, -0.34, -0.37, "Spine"),
        ("BL",  1.0,  0.40,  0.47,  0.42, "Pelvis"),
        ("BR", -1.0,  0.40,  0.47,  0.42, "Pelvis"),
    ):
        lu, ll = f"Leg{tag}_U", f"Leg{tag}_L"
        mb.add_lobe((sx * 0.132, y0, 0.60), (0.085, 0.125, 0.130), c_slate, {pb: 0.45, lu: 0.55}, subdiv=2, smooth=True)
        mb.add_limb(
            [
                ((sx * 0.112, y0, 0.62), 0.066, 0.082, {pb: 0.40, lu: 0.60}),
                ((sx * 0.140, y0, 0.48), 0.070, 0.082, {lu: 1.0}),
                ((sx * 0.140, yk, 0.30), 0.050, 0.056, {lu: 0.50, ll: 0.50}),
                ((sx * 0.140, yf, 0.06), 0.040, 0.044, {ll: 1.0}),
            ],
            color=c_slate,
            ring_colors=[c_slate, c_silver, c_cream],
            n_sides=10,
            smooth=True,
        )
        mb.add_fur_tuft(
            (sx * 0.140, yk + 0.05, 0.34),
            (0.0, 0.65, -0.75),
            0.11,
            0.042,
            c_silver,
            c_cream,
            {lu: 0.5, ll: 0.5},
        )
        add_paw(
            mb,
            center_xy=(sx * 0.140, yf - 0.032),
            rx=0.052,
            ry=0.074,
            height=0.052,
            color_paw=c_cream,
            color_claw="#2C2C32",
            weights={ll: 1.0},
            n_toes=4,
            claw_len=0.028,
            claw_r=0.007,
        )

    mb.finalize(make_hdos_material("HDOS_Wolf", pbr="fur"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_Wolf_Eyes", pbr="emissive", emissive_hex="#F0AA1C", emissive_strength=1.10), arm_obj)

    # 1. Idle (72f): Prowling alert breath, predatory head scan & bushy tail sway
    ia = {"Spine": (2, 0, 2), "Neck": (-4, 0, 6), "Head": (4, 0, 8), "Jaw": (4, 0, 0), "Tail_1": (-6, 0, 14), "Tail_2": (-6, 0, 18)}
    ib = {"Spine": (-3, 0, -2), "Neck": (-8, 0, -8), "Head": (2, 0, -10), "Jaw": (10, 0, 0), "Tail_1": (-8, 0, -14), "Tail_2": (-8, 0, -18)}
    author_checked_action(arm_obj, "idle", 72, [
        (0,  ia, {"Pelvis": (0, 0, -0.014)}),
        (36, ib, {"Pelvis": (0, 0,  0.016)}),
        (72, ia, {"Pelvis": (0, 0, -0.014)}),
    ])
    # 2. Walk (28f): Swift athletic wolf lope!
    l_ext = {
        "Pelvis": (8, 0, 0), "Spine": (-10, 0, 0), "Neck": (6, 0, 0), "Head": (-4, 0, 0),
        "LegFL_U": quad_leg(42), "LegFL_L": quad_leg(-14),
        "LegFR_U": quad_leg(34), "LegFR_L": quad_leg(-22),
        "LegBL_U": quad_leg(-36), "LegBL_L": quad_leg(-14),
        "LegBR_U": quad_leg(-42), "LegBR_L": quad_leg(-10),
        "Tail_1": (12, 0, 8), "Tail_2": (6, 0, 12),
    }
    l_gath = {
        "Pelvis": (-10, 0, 0), "Spine": (14, 0, 0), "Neck": (-8, 0, 0), "Head": (6, 0, 0),
        "LegFL_U": quad_leg(-28), "LegFL_L": quad_leg(-38),
        "LegFR_U": quad_leg(-34), "LegFR_L": quad_leg(-32),
        "LegBL_U": quad_leg(36), "LegBL_L": quad_leg(-28),
        "LegBR_U": quad_leg(30), "LegBR_L": quad_leg(-34),
        "Tail_1": (-10, 0, -8), "Tail_2": (-8, 0, -12),
    }
    author_checked_action(arm_obj, "walk", 28, [
        (0,  l_ext,  {"Pelvis": (0, 0,  0.036)}),
        (14, l_gath, {"Pelvis": (0, 0, -0.022)}),
        (28, l_ext,  {"Pelvis": (0, 0,  0.036)}),
    ])
    # 3. Attack (28f): Predatory crouch & leaping fang-snap lunge!
    a_crouch = {
        "Pelvis": (-8, 0, 0), "Spine": (12, 0, 0), "Neck": (-16, 0, 0), "Head": (-8, 0, 0), "Jaw": (34, 0, 0),
        "LegFL_U": quad_leg(24), "LegFL_L": quad_leg(-46), "LegFR_U": quad_leg(24), "LegFR_L": quad_leg(-46),
        "LegBL_U": quad_leg(30), "LegBR_U": quad_leg(30),
    }
    a_snap = {
        "Pelvis": (10, 0, 0), "Spine": (-10, 0, 0), "Neck": (14, 0, 0), "Head": (12, 0, 0), "Jaw": (2, 0, 0),
        "LegFL_U": quad_leg(54), "LegFL_L": quad_leg(-16), "LegFR_U": quad_leg(54), "LegFR_L": quad_leg(-16),
        "LegBL_U": quad_leg(-42), "LegBR_U": quad_leg(-42), "Tail_1": (16, 0, 0),
    }
    author_checked_action(arm_obj, "attack", 28, [
        (0,  ia,       {"Pelvis": (0,  0.00,  0.00)}),
        (8,  a_crouch, {"Pelvis": (0,  0.12, -0.09)}),
        (15, a_snap,   {"Pelvis": (0, -0.26,  0.16)}),
        (21, a_snap,   {"Pelvis": (0, -0.14,  0.02)}),
        (28, ia,       {"Pelvis": (0,  0.00,  0.00)}),
    ])
    # 4. Death (42f)
    d2 = {
        "Root": (0, 86, 6), "Neck": (14, 10, 0), "Head": (16, 8, 0), "Jaw": (18, 0, 0),
        "LegFL_U": quad_leg(22, -16), "LegFR_U": quad_leg(-14, 16),
        "LegBL_U": quad_leg(18, -12), "LegBR_U": quad_leg(-12, 12),
    }
    author_checked_action(arm_obj, "death", 42, [
        (0,  ia, {"Root": (0, 0, 0)}),
        (13, {"Root": (0, 34, 0), "Jaw": (28, 0, 0)}, {"Root": (0, 0, -0.04)}),
        (28, d2, {"Root": (0.22, 0, 0.18)}),
        (42, d2, {"Root": (0.22, 0, 0.18)}),
    ])

    out = NPC_OUT_DIR / "wolf.glb"
    export_glb(out)
    return out


# ------------------------------------------------------------------------------
# 12. STRAY DOG (2,200–3,200 tris — Endearing scruffy Varrock Stray Dog!)
# ------------------------------------------------------------------------------
def build_stray_dog_glb():
    clear_scene()
    s = 0.74
    bones = [
        ("Root",    (0.0,  0.00, 0.00),          (0.0,  0.00, 0.12 * s),       None,      None),
        ("Pelvis",  (0.0,  0.30 * s, 0.56 * s),  (0.0,  0.00, 0.58 * s),       "Root",    None),
        ("Spine",   (0.0,  0.00, 0.58 * s),      (0.0, -0.36 * s, 0.62 * s),   "Pelvis",  None),
        ("Neck",    (0.0, -0.36 * s, 0.62 * s),  (0.0, -0.52 * s, 0.80 * s),   "Spine",   None),
        ("Head",    (0.0, -0.52 * s, 0.80 * s),  (0.0, -0.82 * s, 0.78 * s),   "Neck",    None),
        ("Jaw",     (0.0, -0.58 * s, 0.71 * s),  (0.0, -0.80 * s, 0.69 * s),   "Head",    None),
        ("Tail_1",  (0.0,  0.46 * s, 0.62 * s),  (0.0,  0.64 * s, 0.78 * s),   "Pelvis",  None),
        ("Tail_2",  (0.0,  0.64 * s, 0.78 * s),  (0.0,  0.58 * s, 0.96 * s),   "Tail_1",  None),
        ("LegFL_U", ( 0.14 * s, -0.31 * s, 0.54 * s), ( 0.14 * s, -0.31 * s, 0.27 * s), "Spine",   None),
        ("LegFL_L", ( 0.14 * s, -0.31 * s, 0.27 * s), ( 0.14 * s, -0.33 * s, 0.02 * s), "LegFL_U", None),
        ("LegFR_U", (-0.14 * s, -0.31 * s, 0.54 * s), (-0.14 * s, -0.31 * s, 0.27 * s), "Spine",   None),
        ("LegFR_L", (-0.14 * s, -0.31 * s, 0.27 * s), (-0.14 * s, -0.33 * s, 0.02 * s), "LegFR_U", None),
        ("LegBL_U", ( 0.14 * s,  0.35 * s, 0.54 * s), ( 0.14 * s,  0.40 * s, 0.27 * s), "Pelvis",  None),
        ("LegBL_L", ( 0.14 * s,  0.40 * s, 0.27 * s), ( 0.14 * s,  0.37 * s, 0.02 * s), "LegBL_U", None),
        ("LegBR_U", (-0.14 * s,  0.35 * s, 0.54 * s), (-0.14 * s,  0.40 * s, 0.27 * s), "Pelvis",  None),
        ("LegBR_L", (-0.14 * s,  0.40 * s, 0.27 * s), (-0.14 * s,  0.37 * s, 0.02 * s), "LegBR_U", None),
    ]
    arm_obj = create_armature("StrayDogRig", bones)
    mb = HdosMeshBuilder("StrayDog_Body")

    c_tan = "#B27B46"
    c_brown = "#613E22"
    c_brown_d = "#472B16"
    c_cream = "#E5DBC5"
    c_cream_d = "#CFC3A8"
    c_nose = "#201A18"
    c_tongue = "#E26C7C"

    pw, sw, nw, hw, jw = {"Pelvis": 1.0}, {"Spine": 1.0}, {"Neck": 1.0}, {"Head": 1.0}, {"Jaw": 1.0}

    dog_patches = (
        (Vector(( 0.14 * s,  0.12 * s, 0.64 * s)), 0.24 * s),
        (Vector((-0.14 * s, -0.20 * s, 0.66 * s)), 0.22 * s),
        (Vector(( 0.00,      0.38 * s, 0.64 * s)), 0.19 * s),
    )

    def mutt_color(fc, *_args):
        if fc.z < 0.50 * s:
            return c_cream
        for pc, pr in dog_patches:
            if (fc - pc).length < pr:
                return c_brown
        return c_tan

    # Scruffy endearing skinny-ribbed Varrock stray mutt torso!
    torso_secs = [
        {"y":  0.48 * s, "z": 0.59 * s, "rx": 0.105 * s, "rz_top": 0.105 * s, "rz_bot": 0.095 * s, "w": pw, "pitch_deg": 0.0},
        {"y":  0.32 * s, "z": 0.59 * s, "rx": 0.155 * s, "rz_top": 0.148 * s, "rz_bot": 0.135 * s, "w": pw, "pitch_deg": 0.0},
        {"y":  0.08 * s, "z": 0.59 * s, "rx": 0.142 * s, "rz_top": 0.140 * s, "rz_bot": 0.115 * s, "w": {"Pelvis": 0.55, "Spine": 0.45}, "pitch_deg": 0.0},
        {"y": -0.16 * s, "z": 0.61 * s, "rx": 0.175 * s, "rz_top": 0.165 * s, "rz_bot": 0.175 * s, "w": {"Pelvis": 0.15, "Spine": 0.85}, "pitch_deg": 0.0},
        {"y": -0.35 * s, "z": 0.63 * s, "rx": 0.172 * s, "rz_top": 0.162 * s, "rz_bot": 0.175 * s, "w": sw, "pitch_deg": 0.0},
        {"y": -0.46 * s, "z": 0.68 * s, "rx": 0.125 * s, "rz_top": 0.128 * s, "rz_bot": 0.132 * s, "w": {"Spine": 0.50, "Neck": 0.50}, "pitch_deg": 24.0},
    ]
    add_spine_loft(mb, torso_secs, color=c_tan, n_sides=14, color_fn=mutt_color)

    # Soft scruffy ragamuffin tufts along back & draped chest ruff!
    for tp, td, tc, tw_d in (
        (( 0.00,      0.16 * s, 0.72 * s), ( 0.08, 0.78, 0.60), c_brown, pw),
        ((-0.07 * s, -0.06 * s, 0.73 * s), (-0.22, 0.75, 0.62), c_tan,   sw),
        (( 0.07 * s, -0.22 * s, 0.75 * s), ( 0.22, 0.75, 0.62), c_brown, sw),
        (( 0.00,     -0.43 * s, 0.56 * s), ( 0.00, -0.18, -0.98), c_cream, {"Spine": 0.5, "Neck": 0.5}),
        (( 0.07 * s, -0.40 * s, 0.58 * s), ( 0.16, -0.15, -0.97), c_cream, {"Spine": 0.5, "Neck": 0.5}),
        ((-0.07 * s, -0.40 * s, 0.58 * s), (-0.16, -0.15, -0.97), c_cream, {"Spine": 0.5, "Neck": 0.5}),
    ):
        mb.add_fur_tuft(tp, td, 0.11 * s, 0.052 * s, tc, c_cream_d, tw_d)

    # Arched scruffy neck
    mb.add_limb(
        [
            ((0.0, -0.38 * s, 0.66 * s), 0.125 * s, 0.135 * s, {"Spine": 0.35, "Neck": 0.65}),
            ((0.0, -0.47 * s, 0.75 * s), 0.110 * s, 0.115 * s, nw),
            ((0.0, -0.53 * s, 0.82 * s), 0.105 * s, 0.110 * s, {"Neck": 0.40, "Head": 0.60}),
        ],
        color=c_tan,
        n_sides=12,
        smooth=True,
        color_fn=lambda fc, *_: c_cream if fc.y < -0.44 * s and fc.z < 0.74 * s else c_tan,
    )

    # Adorable expressive mutt head: brown eye-patch, big soulful eyes, cream muzzle, cute button nose & panting pink tongue!
    def dog_head_col(fc, *_args):
        if fc.y < -0.74 * s:
            return c_cream
        if fc.x > 0.02 * s and fc.z > 0.79 * s and fc.y > -0.76 * s:
            return c_brown  # Endearing dark brown eye patch!
        if abs(fc.x) < 0.04 * s and fc.z > 0.82 * s:
            return c_cream  # Cute forehead stripe
        return c_tan

    head_secs = [
        {"y": -0.49 * s, "z": 0.84 * s, "rx": 0.135 * s, "rz_top": 0.132 * s, "rz_bot": 0.105 * s, "w": hw, "pitch_deg": -2.0},
        {"y": -0.62 * s, "z": 0.84 * s, "rx": 0.138 * s, "rz_top": 0.126 * s, "rz_bot": 0.095 * s, "w": hw, "pitch_deg": -6.0},
        {"y": -0.75 * s, "z": 0.81 * s, "rx": 0.088 * s, "rz_top": 0.072 * s, "rz_bot": 0.052 * s, "w": hw, "pitch_deg": -4.0},
        {"y": -0.88 * s, "z": 0.79 * s, "rx": 0.068 * s, "rz_top": 0.055 * s, "rz_bot": 0.038 * s, "w": hw, "pitch_deg": 0.0},
    ]
    add_spine_loft(mb, head_secs, color=c_tan, n_sides=14, color_fn=dog_head_col)
    # Cute dark wet button nose
    mb.add_lobe((0.0, -0.905 * s, 0.808 * s), (0.040 * s, 0.030 * s, 0.030 * s), c_nose, hw, subdiv=2, smooth=True)
    # Friendly slightly open jaw + cute panting pink tongue!
    mb.add_lobe((0.0, -0.75 * s, 0.720 * s), (0.064 * s, 0.125 * s, 0.040 * s), c_cream, jw, subdiv=2, smooth=True)
    mb.add_lobe((0.0, -0.82 * s, 0.735 * s), (0.040 * s, 0.082 * s, 0.018 * s), c_tongue, jw, subdiv=1, rot_euler=(math.radians(22), 0, 0), smooth=True)

    # Scruffy eyebrow tufts, soulful big dark eyes & FLOPPY BENT MUTT EARS!
    for sx in (-1.0, 1.0):
        add_eye_unit(
            mb,
            (sx * 0.088 * s, -0.685 * s, 0.885 * s),
            radius=0.028 * s,
            iris_color="#3E2412",
            pupil_color="#0C0A0C",
            lid_color=c_brown if sx > 0 else c_tan,
            weights=hw,
            gaze=(sx * 0.36, -0.92, 0.06),
            catchlight=True,
        )
        # Cute scruffy eyebrow & beard/cheek tufts
        mb.add_fur_tuft((sx * 0.08 * s, -0.67 * s, 0.925 * s), (sx * 0.45, -0.75, 0.45), 0.065 * s, 0.032 * s, c_cream, c_tan, hw)
        mb.add_fur_tuft((sx * 0.115 * s, -0.62 * s, 0.77 * s), (sx * 0.75, 0.35, -0.55), 0.088 * s, 0.042 * s, c_cream, c_tan, hw)
        # Iconic FLOPPY BENT MUTT EARS (rises slightly at base then folds over & hangs softly!)
        ear_col = c_brown_d if sx > 0 else c_brown
        mb.add_limb(
            [
                ((sx * 0.105 * s, -0.56 * s, 0.935 * s), 0.042 * s, 0.026 * s, hw),
                ((sx * 0.168 * s, -0.57 * s, 0.955 * s), 0.052 * s, 0.022 * s, hw),
                ((sx * 0.210 * s, -0.61 * s, 0.855 * s), 0.054 * s, 0.020 * s, hw),
                ((sx * 0.205 * s, -0.64 * s, 0.765 * s), 0.036 * s, 0.015 * s, hw),
                ((sx * 0.195 * s, -0.65 * s, 0.725 * s), 0.016 * s, 0.010 * s, hw),
            ],
            color=ear_col,
            n_sides=8,
            smooth=True,
        )

    # Happy upward-curved wagging shaggy tail!
    mb.add_limb(
        [
            ((0.0, 0.46 * s, 0.62 * s), 0.048 * s, 0.048 * s, {"Pelvis": 0.35, "Tail_1": 0.65}),
            ((0.0, 0.58 * s, 0.72 * s), 0.058 * s, 0.054 * s, {"Tail_1": 1.0}),
            ((0.0, 0.64 * s, 0.85 * s), 0.052 * s, 0.048 * s, {"Tail_1": 0.40, "Tail_2": 0.60}),
            ((0.0, 0.59 * s, 0.96 * s), 0.038 * s, 0.036 * s, {"Tail_2": 1.0}),
            ((0.0, 0.53 * s, 1.01 * s), 0.014 * s, 0.014 * s, {"Tail_2": 1.0}),
        ],
        color=c_tan,
        ring_colors=[c_brown, c_tan, c_cream, c_cream],
        n_sides=8,
        smooth=True,
    )
    for ti in range(3):
        mb.add_fur_tuft(
            (0.0, (0.60 + ti * 0.02) * s, (0.76 + ti * 0.08) * s),
            (0.0, 0.85, -0.50),
            0.095 * s,
            0.044 * s,
            c_cream if ti == 2 else c_tan,
            c_cream_d,
            {"Tail_1": 1.0} if ti == 0 else {"Tail_2": 1.0},
        )

    # 4 agile patchy mutt legs tucked smoothly into shoulders/haunches at Z=0.000
    for tag, sx, y0, yk, yf, pb, col_u in (
        ("FL",  1.0, -0.31 * s, -0.30 * s, -0.33 * s, "Spine",  c_tan),
        ("FR", -1.0, -0.31 * s, -0.30 * s, -0.33 * s, "Spine",  c_brown),
        ("BL",  1.0,  0.35 * s,  0.41 * s,  0.37 * s, "Pelvis", c_brown),
        ("BR", -1.0,  0.35 * s,  0.41 * s,  0.37 * s, "Pelvis", c_tan),
    ):
        lu, ll = f"Leg{tag}_U", f"Leg{tag}_L"
        mb.add_lobe((sx * 0.120 * s, y0, 0.54 * s), (0.075 * s, 0.112 * s, 0.115 * s), col_u, {pb: 0.45, lu: 0.55}, subdiv=2, smooth=True)
        mb.add_limb(
            [
                ((sx * 0.105 * s, y0, 0.56 * s), 0.062 * s, 0.074 * s, {pb: 0.40, lu: 0.60}),
                ((sx * 0.130 * s, y0, 0.43 * s), 0.066 * s, 0.074 * s, {lu: 1.0}),
                ((sx * 0.132 * s, yk, 0.27 * s), 0.050 * s, 0.054 * s, {lu: 0.50, ll: 0.50}),
                ((sx * 0.132 * s, yf, 0.05 * s), 0.042 * s, 0.046 * s, {ll: 1.0}),
            ],
            color=col_u,
            ring_colors=[col_u, col_u, c_cream],
            n_sides=10,
            smooth=True,
        )
        add_paw(
            mb,
            center_xy=(sx * 0.132 * s, yf - 0.03 * s),
            rx=0.056 * s,
            ry=0.075 * s,
            height=0.052 * s,
            color_paw=c_cream,
            color_claw="#4A3E36",
            weights={ll: 1.0},
            n_toes=4,
            claw_len=0.018 * s,
            claw_r=0.007 * s,
        )

    mb.finalize(make_hdos_material("HDOS_StrayDog", pbr="fur"), arm_obj)

    # 1. Idle (60f): Happy panting & vigorous curved tail wag!
    ia = {"Spine": (2, 0, 2), "Neck": (-4, 0, 8), "Head": (6, 4, 10), "Jaw": (10, 0, 0), "Tail_1": (8, 0, 28), "Tail_2": (6, 0, 34)}
    ib = {"Spine": (-2, 0, -2), "Neck": (-6, 0, -8), "Head": (4, -4, -10), "Jaw": (18, 0, 0), "Tail_1": (8, 0, -28), "Tail_2": (6, 0, -34)}
    author_checked_action(arm_obj, "idle", 60, [
        (0,  ia, {"Pelvis": (0, 0, -0.008)}),
        (15, {**ia, "Tail_1": (8, 0, -28), "Tail_2": (6, 0, -34), "Jaw": (18, 0, 0)}, {"Pelvis": (0, 0, 0.010)}),
        (30, ib, {"Pelvis": (0, 0, -0.008)}),
        (45, {**ib, "Tail_1": (8, 0, 28), "Tail_2": (6, 0, 34), "Jaw": (10, 0, 0)}, {"Pelvis": (0, 0, 0.010)}),
        (60, ia, {"Pelvis": (0, 0, -0.008)}),
    ])
    # 2. Walk (26f): Playful bouncy Varrock trot!
    w1 = {
        "Pelvis": (2, 4, -5), "Spine": (2, -4, 5), "Neck": (-6, 0, 6), "Head": (4, 0, 6), "Jaw": (14, 0, 0),
        "LegFL_U": quad_leg(32), "LegFL_L": quad_leg(-18),
        "LegBR_U": quad_leg(28), "LegBR_L": quad_leg(-14),
        "LegFR_U": quad_leg(-26), "LegFR_L": quad_leg(-26),
        "LegBL_U": quad_leg(-24), "LegBL_L": quad_leg(-24),
        "Tail_1": (14, 0, 24), "Tail_2": (8, 0, 28),
    }
    w2 = {
        "Pelvis": (2, -4, 5), "Spine": (2, 4, -5), "Neck": (-6, 0, -6), "Head": (4, 0, -6), "Jaw": (14, 0, 0),
        "LegFR_U": quad_leg(32), "LegFR_L": quad_leg(-18),
        "LegBL_U": quad_leg(28), "LegBL_L": quad_leg(-14),
        "LegFL_U": quad_leg(-26), "LegFL_L": quad_leg(-26),
        "LegBR_U": quad_leg(-24), "LegBR_L": quad_leg(-24),
        "Tail_1": (14, 0, -24), "Tail_2": (8, 0, -28),
    }
    author_checked_action(arm_obj, "walk", 26, [
        (0,  w1, {"Pelvis": (0, 0, -0.012)}),
        (7,  ia, {"Pelvis": (0, 0,  0.022)}),
        (13, w2, {"Pelvis": (0, 0, -0.012)}),
        (20, ib, {"Pelvis": (0, 0,  0.022)}),
        (26, w1, {"Pelvis": (0, 0, -0.012)}),
    ])
    # 3. Attack (24f): Quick yapping lunge-nip!
    author_checked_action(arm_obj, "attack", 24, [
        (0,  ia, {"Pelvis": (0, 0, 0)}),
        (8,  {"Spine": (10, 0, 0), "Neck": (-14, 0, 0), "Jaw": (34, 0, 0), "Tail_1": (16, 0, 0)}, {"Pelvis": (0,  0.06, -0.04)}),
        (14, {"Spine": (-8, 0, 0), "Neck": (16, 0, 0), "Head": (12, 0, 0), "Jaw": (4, 0, 0)}, {"Pelvis": (0, -0.14,  0.06)}),
        (24, ia, {"Pelvis": (0, 0, 0)}),
    ])
    # 4. Death (38f): Flops onto side
    d2 = {
        "Root": (0, 86, 6), "Neck": (14, 10, 0), "Head": (14, 8, 0),
        "LegFL_U": quad_leg(24, -14), "LegFR_U": quad_leg(-12, 14),
        "LegBL_U": quad_leg(18, -12), "LegBR_U": quad_leg(-10, 12),
    }
    author_checked_action(arm_obj, "death", 38, [
        (0,  ia, {"Root": (0, 0, 0)}),
        (12, {"Root": (0, 34, 0)}, {"Root": (0, 0, -0.03)}),
        (26, d2, {"Root": (0.18, 0, 0.14)}),
        (38, d2, {"Root": (0.18, 0, 0.14)}),
    ])

    out = NPC_OUT_DIR / "stray_dog.glb"
    export_glb(out)
    return out


# ------------------------------------------------------------------------------
# 13. UNICORN (2,600–3,800 tris — Noble mythical white stallion w/ spiral horn!)
# ------------------------------------------------------------------------------
def build_unicorn_glb():
    clear_scene()
    bones = [
        ("Root",    (0.0,  0.00, 0.00), (0.0,  0.00, 0.16), None,      None),
        ("Pelvis",  (0.0,  0.42, 1.08), (0.0,  0.02, 1.08), "Root",    None),
        ("Spine",   (0.0,  0.02, 1.08), (0.0, -0.52, 1.16), "Pelvis",  None),
        ("Neck",    (0.0, -0.50, 1.16), (0.0, -0.78, 1.60), "Spine",   None),
        ("Head",    (0.0, -0.78, 1.60), (0.0, -1.16, 1.44), "Neck",    None),
        ("Tail_1",  (0.0,  0.66, 1.16), (0.0,  0.84, 0.84), "Pelvis",  None),
        ("Tail_2",  (0.0,  0.84, 0.84), (0.0,  0.88, 0.40), "Tail_1",  None),
        ("LegFL_U", ( 0.185, -0.45, 0.96), ( 0.185, -0.45, 0.48), "Spine",   None),
        ("LegFL_L", ( 0.185, -0.45, 0.48), ( 0.185, -0.45, 0.02), "LegFL_U", None),
        ("LegFR_U", (-0.185, -0.45, 0.96), (-0.185, -0.45, 0.48), "Spine",   None),
        ("LegFR_L", (-0.185, -0.45, 0.48), (-0.185, -0.45, 0.02), "LegFR_U", None),
        ("LegBL_U", ( 0.185,  0.48, 0.98), ( 0.185,  0.54, 0.48), "Pelvis",  None),
        ("LegBL_L", ( 0.185,  0.54, 0.48), ( 0.185,  0.50, 0.02), "LegBL_U", None),
        ("LegBR_U", (-0.185,  0.48, 0.98), (-0.185,  0.54, 0.48), "Pelvis",  None),
        ("LegBR_L", (-0.185,  0.54, 0.48), (-0.185,  0.50, 0.02), "LegBR_U", None),
    ]
    arm_obj = create_armature("UnicornRig", bones)
    mb = HdosMeshBuilder("Unicorn_Body")
    mb_horn = HdosMeshBuilder("Unicorn_Horn")

    c_white = "#F6F5F0"
    c_shade = "#E2E6EE"
    c_mane = "#DCE4F2"
    c_mane_hi = "#F4F7FC"
    c_muzzle = "#D8D2CE"
    c_hoof = "#343942"
    c_horn0 = "#F5E8C4"
    c_horn1 = "#EAC358"

    pw, sw, nw, hw = {"Pelvis": 1.0}, {"Spine": 1.0}, {"Neck": 1.0}, {"Head": 1.0}

    # Graceful muscular equine stallion barrel: sculpted croup, sleek barrel, proud chest & withers!
    torso_secs = [
        {"y":  0.70, "z": 1.12, "rx": 0.145, "rz_top": 0.155, "rz_bot": 0.145, "w": pw, "pitch_deg": 0.0},
        {"y":  0.52, "z": 1.12, "rx": 0.275, "rz_top": 0.265, "rz_bot": 0.245, "w": pw, "pitch_deg": 0.0},
        {"y":  0.24, "z": 1.09, "rx": 0.270, "rz_top": 0.245, "rz_bot": 0.245, "w": {"Pelvis": 0.65, "Spine": 0.35}, "pitch_deg": 0.0},
        {"y": -0.06, "z": 1.08, "rx": 0.255, "rz_top": 0.235, "rz_bot": 0.265, "w": {"Pelvis": 0.20, "Spine": 0.80}, "pitch_deg": 0.0},
        {"y": -0.36, "z": 1.13, "rx": 0.275, "rz_top": 0.295, "rz_bot": 0.295, "w": sw, "ridge": 0.035, "pitch_deg": 0.0},
        {"y": -0.58, "z": 1.16, "rx": 0.220, "rz_top": 0.235, "rz_bot": 0.245, "w": {"Spine": 0.65, "Neck": 0.35}, "pitch_deg": 0.0},
        {"y": -0.68, "z": 1.14, "rx": 0.140, "rz_top": 0.145, "rz_bot": 0.150, "w": {"Spine": 0.45, "Neck": 0.55}, "pitch_deg": 0.0},
    ]
    add_spine_loft(
        mb,
        torso_secs,
        color=c_white,
        n_sides=16,
        color_fn=lambda fc, *_: c_shade if fc.z < 0.90 else c_white,
    )
    # Sculpted muscular equine croup & shoulder blades
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.18,  0.48, 1.08), (0.125, 0.205, 0.195), c_white, pw, subdiv=2, smooth=True)
        mb.add_lobe((sx * 0.19, -0.42, 1.10), (0.115, 0.175, 0.195), c_white, sw, subdiv=2, smooth=True)

    # Proud deeply arched stallion neck
    neck_secs = [
        {"y": -0.50, "z": 1.18, "rx": 0.165, "rz_top": 0.220, "rz_bot": 0.185, "w": {"Spine": 0.40, "Neck": 0.60}, "pinch_top": 0.22},
        {"y": -0.62, "z": 1.34, "rx": 0.142, "rz_top": 0.195, "rz_bot": 0.160, "w": nw, "pinch_top": 0.25},
        {"y": -0.73, "z": 1.50, "rx": 0.118, "rz_top": 0.155, "rz_bot": 0.130, "w": {"Neck": 0.60, "Head": 0.40}, "pinch_top": 0.24},
        {"y": -0.79, "z": 1.61, "rx": 0.105, "rz_top": 0.128, "rz_bot": 0.110, "w": {"Neck": 0.25, "Head": 0.75}, "pinch_top": 0.18},
    ]
    add_spine_loft(mb, neck_secs, color=c_white, n_sides=14)

    # Flowing sculpted multi-lock silvery-ivory stallion mane cascading gracefully along arched crest!
    for mi in range(9):
        t = mi / 8.0
        my = -0.36 - t * 0.40
        mz = 1.36 + math.sin(t * math.pi * 0.65) * 0.36
        side_drape = 0.045 + 0.025 * math.sin(mi * 1.4)
        mb.add_fur_tuft(
            (0.0, my, mz),
            direction=(side_drape * 2.5, 0.55, -0.75),
            length=0.28 + 0.06 * math.sin(t * math.pi),
            width=0.072,
            color=c_mane_hi if mi % 2 == 0 else c_mane,
            tip_color=c_mane,
            weights=nw if t < 0.78 else {"Neck": 0.4, "Head": 0.6},
        )
        # Opposite crest lock for rich silhouette from both sides!
        mb.add_fur_tuft(
            (0.0, my, mz),
            direction=(-side_drape * 2.2, 0.65, -0.70),
            length=0.22 + 0.04 * math.sin(t * math.pi),
            width=0.060,
            color=c_mane,
            tip_color=c_shade,
            weights=nw if t < 0.78 else {"Neck": 0.4, "Head": 0.6},
        )
    # Noble flowing forelock swept past the horn base
    mb.add_fur_tuft((0.0, -0.78, 1.72), (0.18, -0.78, -0.60), 0.19, 0.058, c_mane_hi, c_mane, hw)

    # Refined sculpted noble equine head: cheek jawbone, tapered bridge, velvety muzzle, dark expressive eyes & alert ears!
    head_secs = [
        {"y": -0.75, "z": 1.62, "rx": 0.125, "rz_top": 0.130, "rz_bot": 0.145, "w": hw, "pitch_deg": -28.0},
        {"y": -0.89, "z": 1.55, "rx": 0.112, "rz_top": 0.105, "rz_bot": 0.115, "w": hw, "pitch_deg": -30.0},
        {"y": -1.04, "z": 1.46, "rx": 0.082, "rz_top": 0.078, "rz_bot": 0.080, "w": hw, "pitch_deg": -28.0},
        {"y": -1.16, "z": 1.39, "rx": 0.072, "rz_top": 0.066, "rz_bot": 0.064, "w": hw, "pitch_deg": -22.0},
        {"y": -1.21, "z": 1.37, "rx": 0.054, "rz_top": 0.048, "rz_bot": 0.046, "w": hw, "pitch_deg": -16.0},
    ]
    add_spine_loft(
        mb,
        head_secs,
        color=c_white,
        n_sides=14,
        color_fn=lambda fc, *_: c_muzzle if fc.y < -1.13 else c_white,
    )
    for sx in (-1.0, 1.0):
        # Flared nostrils
        mb.add_lobe((sx * 0.045, -1.185, 1.402), (0.016, 0.014, 0.016), "#6C6468", hw, subdiv=1, smooth=True)
        # Expressive dark noble eyes
        add_eye_unit(
            mb,
            (sx * 0.102, -0.905, 1.585),
            radius=0.025,
            iris_color="#2A2438",
            pupil_color="#0A0A0E",
            lid_color=c_shade,
            weights=hw,
            gaze=(sx * 0.68, -0.72, 0.05),
            catchlight=True,
        )
        # Alert sculpted pointed equine ears
        mb.add_wedge(
            (sx * 0.078, -0.765, 1.755), (0.042, 0.048, 0.145),
            taper_top=(0.14, 0.22), color=c_white, weights=hw,
            rot_euler=(math.radians(-10), sx * math.radians(-14), sx * math.radians(-8)), smooth=True,
        )
        mb.add_wedge(
            (sx * 0.076, -0.782, 1.748), (0.022, 0.016, 0.105),
            taper_top=(0.14, 0.25), color="#E6C8CE", weights=hw,
            rot_euler=(math.radians(-10), sx * math.radians(-14), sx * math.radians(-8)), smooth=True,
        )

    # GLEAMING SPIRALED IVORY-GOLD UNICORN FOREHEAD HORN!
    add_spiral_horn(
        mb_horn,
        base_pt=(0.0, -0.84, 1.665),
        tip_pt=(0.0, -1.11, 2.025),
        r_base=0.036,
        r_tip=0.005,
        turns=3.25,
        n_rings=14,
        n_sides=12,
        flute_amp=0.18,
        color_base=c_horn0,
        color_tip=c_horn1,
        weights=hw,
    )

    # Lush multi-strand flowing silver-white unicorn tail!
    mb.add_limb(
        [
            ((0.0, 0.66, 1.16), 0.052, 0.052, {"Pelvis": 0.40, "Tail_1": 0.60}),
            ((0.0, 0.81, 0.94), 0.095, 0.088, {"Tail_1": 1.0}),
            ((0.0, 0.87, 0.66), 0.092, 0.082, {"Tail_1": 0.35, "Tail_2": 0.65}),
            ((0.0, 0.89, 0.42), 0.068, 0.058, {"Tail_2": 1.0}),
            ((0.0, 0.87, 0.26), 0.022, 0.022, {"Tail_2": 1.0}),
        ],
        color=c_mane_hi,
        ring_colors=[c_mane_hi, c_mane, c_mane_hi, c_mane],
        n_sides=10,
        smooth=True,
    )
    for sx in (-1.0, 1.0):
        mb.add_fur_tuft((sx * 0.045, 0.82, 0.86), (sx * 0.22, 0.25, -0.94), 0.44, 0.068, c_mane_hi, c_mane, {"Tail_1": 0.5, "Tail_2": 0.5})
        mb.add_fur_tuft((sx * 0.035, 0.88, 0.54), (sx * 0.16, 0.18, -0.96), 0.36, 0.056, c_mane, c_shade, {"Tail_2": 1.0})

    # 4 slender sculpted equine legs w/ mythic feathered fetlocks & sleek dark hooves at Z=0.000!
    for tag, sx, y0, yk, yf, pb in (
        ("FL",  1.0, -0.45, -0.44, -0.45, "Spine"),
        ("FR", -1.0, -0.45, -0.44, -0.45, "Spine"),
        ("BL",  1.0,  0.48,  0.54,  0.50, "Pelvis"),
        ("BR", -1.0,  0.48,  0.54,  0.50, "Pelvis"),
    ):
        lu, ll = f"Leg{tag}_U", f"Leg{tag}_L"
        add_hoof_leg(
            mb,
            hip_pt=(sx * 0.150, y0, 1.00),
            knee_pt=(sx * 0.180, yk, 0.48),
            ankle_pt=(sx * 0.180, yf, 0.12),
            foot_pt=(sx * 0.180, yf, 0.00),
            r_hip=(0.088, 0.104),
            r_knee=(0.054, 0.060),
            r_ankle=(0.042, 0.046),
            r_hoof=(0.058, 0.066),
            col_upper=c_white,
            col_lower=c_white,
            col_hoof=c_hoof,
            w_hip_blend={pb: 0.35, lu: 0.65},
            w_upper={lu: 1.0},
            w_knee_blend={lu: 0.50, ll: 0.50},
            w_lower={ll: 1.0},
            n_sides=10,
            cloven=False,
            fetlock_color=c_mane_hi,
        )

    mb.finalize(make_hdos_material("HDOS_Unicorn", pbr="fur"), arm_obj)
    mb_horn.finalize(make_hdos_material("HDOS_Unicorn_Horn", pbr="gold"), arm_obj)

    # 1. Idle (78f): Regal stallion head-toss, graceful breathing & flowing tail swish
    ia = {"Spine": (1, 0, 2), "Neck": (-4, 0, 6), "Head": (4, 0, 8), "Tail_1": (-6, 12, 0), "Tail_2": (-6, 18, 0)}
    ib = {"Spine": (-2, 0, -2), "Neck": (-10, 0, -6), "Head": (-6, 0, -8), "Tail_1": (-6, -12, 0), "Tail_2": (-6, -18, 0)}
    author_checked_action(arm_obj, "idle", 78, [
        (0,  ia, {"Pelvis": (0, 0, -0.012)}),
        (39, ib, {"Pelvis": (0, 0,  0.018)}),
        (78, ia, {"Pelvis": (0, 0, -0.012)}),
    ])
    # 2. Walk (36f): Graceful high-stepping equine prance!
    w1 = {
        "Pelvis": (2, 2, -4), "Spine": (2, -2, 4), "Neck": (-8, 0, 4), "Head": (8, 0, 4),
        "LegFL_U": quad_leg(34), "LegFL_L": quad_leg(-24),
        "LegBR_U": quad_leg(28), "LegBR_L": quad_leg(-14),
        "LegFR_U": quad_leg(-26), "LegFR_L": quad_leg(-26),
        "LegBL_U": quad_leg(-24), "LegBL_L": quad_leg(-24),
        "Tail_1": (12, 10, 0), "Tail_2": (8, 16, 0),
    }
    w2 = {
        "Pelvis": (2, -2, 4), "Spine": (2, 2, -4), "Neck": (-8, 0, -4), "Head": (8, 0, -4),
        "LegFR_U": quad_leg(34), "LegFR_L": quad_leg(-24),
        "LegBL_U": quad_leg(28), "LegBL_L": quad_leg(-14),
        "LegFL_U": quad_leg(-26), "LegFL_L": quad_leg(-26),
        "LegBR_U": quad_leg(-24), "LegBR_L": quad_leg(-24),
        "Tail_1": (12, -10, 0), "Tail_2": (8, -16, 0),
    }
    author_checked_action(arm_obj, "walk", 36, [
        (0,  w1, {"Pelvis": (0, 0, -0.018)}),
        (9,  ib, {"Pelvis": (0, 0,  0.026)}),
        (18, w2, {"Pelvis": (0, 0, -0.018)}),
        (27, ia, {"Pelvis": (0, 0,  0.026)}),
        (36, w1, {"Pelvis": (0, 0, -0.018)}),
    ])
    # 3. Attack (34f): Majestic rearing horn-strike (hind hooves planted solidly on the ground!)
    a_rear = {
        "Pelvis": (-38, 0, 0), "Spine": (-14, 0, 0), "Neck": (-10, 0, 0), "Head": (18, 0, 0),
        "LegFL_U": quad_leg(68, -10), "LegFL_L": quad_leg(-72),
        "LegFR_U": quad_leg(58,  10), "LegFR_L": quad_leg(-62),
        "LegBL_U": quad_leg(-36), "LegBL_L": quad_leg(4),
        "LegBR_U": quad_leg(-36), "LegBR_L": quad_leg(4),
        "Tail_1": (24, 0, 0), "Tail_2": (18, 0, 0),
    }
    a_strike = {
        "Pelvis": (8, 0, 0), "Spine": (12, 0, 0), "Neck": (34, 0, 0), "Head": (32, 0, 0),
        "LegFL_U": quad_leg(26), "LegFL_L": quad_leg(-10),
        "LegFR_U": quad_leg(26), "LegFR_L": quad_leg(-10),
        "Tail_1": (16, 0, 0),
    }
    author_checked_action(arm_obj, "attack", 34, [
        (0,  ia,       {"Pelvis": (0,  0.00,  0.00)}),
        (11, a_rear,   {"Pelvis": (0,  0.06, -0.02)}),
        (19, a_strike, {"Pelvis": (0, -0.20, -0.04)}),
        (24, a_strike, {"Pelvis": (0, -0.14, -0.03)}),
        (34, ia,       {"Pelvis": (0,  0.00,  0.00)}),
    ])
    # 4. Death (48f)
    d2 = {
        "Root": (0, 86, 6), "Neck": (22, 12, 0), "Head": (16, 6, 0),
        "LegFL_U": quad_leg(24, -14), "LegFR_U": quad_leg(-12, 14),
        "LegBL_U": quad_leg(18, -12), "LegBR_U": quad_leg(-10, 12),
    }
    author_checked_action(arm_obj, "death", 48, [
        (0,  ia, {"Root": (0, 0, 0)}),
        (15, {"Root": (0, 32, 0), "Neck": (24, 12, 0)}, {"Root": (0, 0, -0.08)}),
        (32, d2, {"Root": (0.30, 0, 0.28)}),
        (48, d2, {"Root": (0.30, 0, 0.28)}),
    ])

    out = NPC_OUT_DIR / "unicorn.glb"
    export_glb(out)
    return out


# ==============================================================================
# GROUP D: GOBLINOIDS (4 GLBs)
# ==============================================================================

def _add_goblin_head_base(
    mb: HdosMeshBuilder,
    mb_eye: HdosMeshBuilder,
    s: float,
    hy: float,
    hz: float,
    c_skin: str,
    c_skin_d: str,
    c_skin_hi: str,
    c_eye: str,
    c_tooth: str = "#EFE8CE",
    ear_scale: float = 1.0,
    warty: bool = False,
    ear_rings_mb: HdosMeshBuilder = None,
    ear_ring_col: str = "#DFB034",
):
    """Shared studio goblin head sculptor: bulbous skull, hooked nose, huge swept ears, jagged grin & wicked eyes."""
    hw = {"Head": 1.0}
    cy = hy * 1.15
    # Expressive oversized cranium & pronounced chin/jaw
    mb.add_loft(
        [
            {"c": (0.0, cy - 0.055 * s, hz - 0.005 * s), "rx": 0.110 * s, "ry": 0.125 * s, "n": 14, "w": hw, "front_y": 1.18},
            {"c": (0.0, cy - 0.030 * s, hz + 0.085 * s), "rx": 0.158 * s, "ry": 0.172 * s, "n": 14, "w": hw, "front_y": 1.18},
            {"c": (0.0, cy - 0.015 * s, hz + 0.175 * s), "rx": 0.178 * s, "ry": 0.188 * s, "n": 14, "w": hw, "front_y": 1.12},
            {"c": (0.0, cy + 0.005 * s, hz + 0.275 * s), "rx": 0.162 * s, "ry": 0.172 * s, "n": 14, "w": hw},
            {"c": (0.0, cy + 0.020 * s, hz + 0.355 * s), "rx": 0.092 * s, "ry": 0.102 * s, "n": 14, "w": hw},
        ],
        color=c_skin,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
        color_fn=lambda fc, *_: c_skin_d if fc.z < hz + 0.06 * s else (c_skin_hi if fc.z > hz + 0.26 * s else c_skin),
    )
    # Sculpted cheekbones & jagged dark mouth cavity + uneven grinning teeth!
    mb.add_lobe((0.0, cy - 0.182 * s, hz + 0.072 * s), (0.105 * s, 0.042 * s, 0.028 * s), "#2B1416", hw, subdiv=1, smooth=True)
    # Lower protruding mischievous goblin chin
    mb.add_lobe((0.0, cy - 0.165 * s, hz + 0.035 * s), (0.095 * s, 0.068 * s, 0.042 * s), c_skin_d, hw, subdiv=1, smooth=True)
    # Jagged crooked teeth along grin!
    for ti, tx in enumerate((-0.072, -0.042, -0.014, 0.016, 0.046, 0.074)):
        tz_base = hz + (0.088 if ti % 2 == 0 else 0.056) * s
        t_dir = 180.0 if ti % 2 == 0 else 0.0
        t_h = (0.036 if abs(tx) > 0.055 else 0.024) * s
        mb.add_cone(
            (tx * s, cy - 0.212 * s, tz_base),
            radius_bottom=0.012 * s,
            radius_top=0.002 * s,
            height=t_h,
            color=c_tooth,
            n_sides=5,
            weights=hw,
            rot_euler=(math.radians(t_dir), 0.0, 0.0),
            smooth=False,
        )

    # Big crooked hooked knobby goblin nose!
    mb.add_limb(
        [
            ((0.0, cy - 0.165 * s, hz + 0.175 * s), 0.056 * s, 0.054 * s, hw),
            ((0.008 * s, cy - 0.265 * s, hz + 0.148 * s), 0.052 * s, 0.048 * s, hw),
            ((-0.006 * s, cy - 0.340 * s, hz + 0.105 * s), 0.042 * s, 0.038 * s, hw),
            ((0.0, cy - 0.355 * s, hz + 0.058 * s), 0.024 * s, 0.022 * s, hw),
        ],
        color=c_skin_hi,
        ring_colors=[c_skin, c_skin_hi, c_skin_d],
        n_sides=9,
        smooth=True,
    )
    if warty:
        for wp in (
            (0.032 * s, cy - 0.31 * s, hz + 0.13 * s),
            (-0.085 * s, cy - 0.16 * s, hz + 0.12 * s),
            (0.105 * s, cy - 0.12 * s, hz + 0.23 * s),
        ):
            mb.add_lobe(wp, (0.022 * s, 0.022 * s, 0.020 * s), c_skin_d, hw, subdiv=1, smooth=True)

    # Huge expressive swept-back pointed goblin ears + furious angled brow ridges + wicked eyes!
    for sx in (-1.0, 1.0):
        es = ear_scale
        mb.add_limb(
            [
                ((sx * 0.155 * s, cy + 0.005 * s, hz + 0.165 * s), 0.052 * s, 0.058 * s, hw),
                ((sx * (0.31 * es) * s, cy + (0.065 * es) * s, hz + (0.205 + 0.02 * es) * s), 0.042 * s, 0.036 * s, hw),
                ((sx * (0.48 * es) * s, cy + (0.145 * es) * s, hz + (0.245 + 0.03 * es) * s), 0.024 * s, 0.018 * s, hw),
                ((sx * (0.58 * es) * s, cy + (0.195 * es) * s, hz + (0.265 + 0.04 * es) * s), 0.008 * s, 0.007 * s, hw),
            ],
            color=c_skin,
            ring_colors=[c_skin, c_skin_hi, c_skin_d],
            n_sides=8,
            smooth=True,
        )
        # Inner darker ear trough
        mb.add_lobe(
            (sx * (0.33 * es) * s, cy + (0.042 * es) * s, hz + 0.202 * s),
            (0.095 * es * s, 0.014 * s, 0.024 * s),
            c_skin_d,
            hw,
            subdiv=1,
            rot_euler=(0.0, sx * math.radians(-14), sx * math.radians(-22)),
            smooth=True,
        )
        if ear_rings_mb is not None:
            ear_rings_mb.add_ring(
                (sx * (0.34 * es) * s, cy + (0.06 * es) * s, hz + 0.155 * s),
                major_radius=0.034 * s,
                minor_radius=0.009 * s,
                color=ear_ring_col,
                major_seg=10,
                minor_seg=6,
                weights=hw,
                rot_euler=(math.radians(78), 0.0, sx * math.radians(-25)),
            )
        # Wicked yellow/amber eyes with vertical slit pupils + heavy mischievous brow ridge!
        add_eye_unit(
            mb,
            (sx * 0.074 * s, cy - 0.186 * s, hz + 0.195 * s),
            radius=0.036 * s,
            iris_color=c_eye,
            pupil_color="#120E0E",
            lid_color=None,
            weights=hw,
            gaze=(sx * 0.24, -0.96, 0.04),
            pupil_shape="slit",
            mb_eye=mb_eye,
            catchlight=True,
        )
        mb.add_wedge(
            (sx * 0.078 * s, cy - 0.198 * s, hz + 0.242 * s),
            (0.096 * s, 0.044 * s, 0.034 * s),
            taper_top=(0.82, 0.72),
            color=c_skin_d,
            weights=hw,
            rot_euler=(math.radians(8), sx * math.radians(20), sx * math.radians(-10)),
            smooth=True,
        )


def _add_goblin_clawed_hand(mb: HdosMeshBuilder, center, s: float, sx: float, c_skin: str, c_claw: str, weights):
    """Sculpted goblin fist with 4 knobby fingers."""
    c = Vector(center)
    mb.add_lobe(c, (0.068 * s, 0.075 * s, 0.068 * s), c_skin, weights, subdiv=2, smooth=True)
    for fi in range(3):
        fy = c.y - 0.045 * s + fi * 0.030 * s
        mb.add_horn(
            [
                ((c.x - sx * 0.02 * s, fy, c.z - 0.045 * s), 0.020 * s),
                ((c.x - sx * 0.04 * s, fy - 0.02 * s, c.z - 0.095 * s), 0.014 * s),
                ((c.x - sx * 0.02 * s, fy - 0.01 * s, c.z - 0.118 * s), 0.004 * s),
            ],
            color=c_skin,
            tip_color=c_claw,
            n_sides=6,
            weights=weights,
            smooth=True,
        )


def _add_grounded_goblin_boot(mb: HdosMeshBuilder, fx: float, s: float, c_boot: str, c_sole: str, weights, toe_cap_mb=None, toe_cap_col=None):
    """Grounded flat-sole goblin war-boot planted cleanly at exact minZ = 0.000!"""
    mb.add_loft(
        [
            {"c": (fx, -0.055 * s, 0.000),      "rx": 0.076 * s, "ry": 0.132 * s, "n": 10, "w": weights, "front_y": 1.24},
            {"c": (fx, -0.052 * s, 0.024 * s),  "rx": 0.080 * s, "ry": 0.136 * s, "n": 10, "w": weights, "front_y": 1.24},
            {"c": (fx, -0.044 * s, 0.068 * s),  "rx": 0.070 * s, "ry": 0.118 * s, "n": 10, "w": weights, "front_y": 1.18},
            {"c": (fx, -0.015 * s, 0.118 * s),  "rx": 0.066 * s, "ry": 0.084 * s, "n": 10, "w": weights},
        ],
        color=c_boot,
        ring_colors=[c_sole, c_boot, c_boot],
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )
    if toe_cap_mb is not None and toe_cap_col is not None:
        toe_cap_mb.add_lobe(
            (fx, -0.175 * s, 0.042 * s),
            (0.064 * s, 0.048 * s, 0.036 * s),
            toe_cap_col,
            weights,
            subdiv=1,
            smooth=True,
        )


# ------------------------------------------------------------------------------
# 14. GOBLIN (2,600–3,600 tris — Iconic Lumbridge Level-2 green goblin!)
# ------------------------------------------------------------------------------
def build_goblin_glb():
    clear_scene()
    s = 0.72
    sw = 0.31
    hy = -0.12 * s
    arm_obj = create_armature("GoblinRig", make_human_bone_defs(scale=s, shoulder_w=sw, hip_x=0.13, hunch_y=-0.12))
    mb = HdosMeshBuilder("Goblin_Body")
    mb_metal = HdosMeshBuilder("Goblin_Metal")
    mb_eye = HdosMeshBuilder("Goblin_Eyes")

    c_skin = "#78A430"
    c_skin_d = "#50741D"
    c_skin_hi = "#92BC44"
    c_tunic = "#7B4E2B"
    c_tunic_d = "#56341B"
    c_patch1 = "#62683E"
    c_patch2 = "#8E623C"
    c_rope = "#9E8254"
    c_boot = "#422917"
    c_iron = "#68707A"
    c_bronze = "#B8823A"

    # Stout pot-bellied hunched torso w/ ragged patched leather tunic & scalloped tattered hem!
    mb.add_loft(
        [
            {"c": (0.0,  0.00,       0.66 * s), "rx": 0.285 * s, "ry": 0.215 * s, "n": 14, "w": {"Pelvis": 1.0}},
            {"c": (0.0, -0.055 * s,  0.88 * s), "rx": 0.315 * s, "ry": 0.258 * s, "n": 14, "w": {"Pelvis": 0.45, "Spine": 0.55}, "front_y": 1.28},
            {"c": (0.0, hy * 0.55,   1.12 * s), "rx": 0.320 * s, "ry": 0.240 * s, "n": 14, "w": {"Spine": 0.40, "Chest": 0.60}, "front_y": 1.15},
            {"c": (0.0, hy * 0.92,   1.34 * s), "rx": 0.325 * s, "ry": 0.215 * s, "n": 14, "w": {"Chest": 1.0}},
            {"c": (0.0, hy * 1.00,   1.46 * s), "rx": 0.205 * s, "ry": 0.160 * s, "n": 14, "w": {"Chest": 0.80, "Neck": 0.20}},
        ],
        color=c_tunic,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
        color_fn=lambda fc, *_: (
            c_patch1 if (fc.x > 0.06 * s and 0.92 * s < fc.z < 1.18 * s)
            else (c_patch2 if (fc.x < -0.07 * s and 1.12 * s < fc.z < 1.32 * s) else c_tunic)
        ),
    )
    # Ragged scalloped tattered tunic skirt flaps hanging over hips!
    for fi in range(8):
        a = 2.0 * math.pi * fi / 8.0 + 0.2
        fx = math.cos(a) * 0.27 * s
        fy = math.sin(a) * 0.21 * s
        f_col = c_patch1 if fi in (1, 5) else (c_tunic_d if fi % 2 == 0 else c_tunic)
        mb.add_wedge(
            (fx, fy, 0.58 * s),
            (0.145 * s, 0.045 * s, 0.20 * s),
            taper_top=(1.15, 1.0),
            color=f_col,
            weights={"Pelvis": 0.65, "Thigh_L" if fx > 0 else "Thigh_R": 0.35},
            rot_euler=(math.radians(10 * math.sin(a)), math.radians(-10 * math.cos(a)), a + math.pi * 0.5),
            smooth=False,
        )
    # Knotted rope belt + dangling loot pouch + brass belt buckle!
    mb.add_ring(
        (0.0, -0.04 * s, 0.86 * s),
        major_radius=0.295 * s,
        minor_radius=0.030 * s,
        color=c_rope,
        major_seg=14,
        minor_seg=6,
        weights={"Pelvis": 0.55, "Spine": 0.45},
    )
    mb_metal.add_box(
        (0.0, -0.345 * s, 0.86 * s),
        (0.105 * s, 0.040 * s, 0.088 * s),
        color=c_bronze,
        bevel=0.010 * s,
        weights={"Pelvis": 0.5, "Spine": 0.5},
    )
    mb.add_lobe((0.27 * s, -0.10 * s, 0.74 * s), (0.078 * s, 0.085 * s, 0.105 * s), c_tunic_d, {"Pelvis": 1.0}, subdiv=2, smooth=True)
    # Ragged stitched leather shoulder strap across chest
    mb.add_limb(
        [
            ((-0.24 * s, hy - 0.12 * s, 1.40 * s), 0.036 * s, 0.020 * s, {"Chest": 1.0}),
            (( 0.00 * s, hy - 0.24 * s, 1.16 * s), 0.038 * s, 0.020 * s, {"Spine": 0.5, "Chest": 0.5}),
            (( 0.24 * s, -0.16 * s,     0.88 * s), 0.036 * s, 0.020 * s, {"Pelvis": 0.5, "Spine": 0.5}),
        ],
        color=c_tunic_d,
        n_sides=8,
        smooth=True,
    )

    # Neck & oversized iconic Lumbridge Goblin head!
    mb.add_limb(
        [
            ((0.0, hy, 1.42 * s), 0.115 * s, 0.110 * s, {"Chest": 0.4, "Neck": 0.6}),
            ((0.0, hy * 1.15, 1.50 * s), 0.105 * s, 0.105 * s, {"Neck": 0.4, "Head": 0.6}),
        ],
        color=c_skin_d,
        n_sides=10,
        smooth=True,
    )
    _add_goblin_head_base(mb, mb_eye, s, hy, 1.48 * s, c_skin, c_skin_d, c_skin_hi, c_eye="#FFE628", ear_scale=1.08, warty=True)

    # Sinewy hunched arms with tattered sleeves, clawed hands & chunky bow-legs w/ grounded boots!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        th, sh, ft = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        mb.add_lobe((sx * sw * s, hy, 1.38 * s), (0.105 * s, 0.105 * s, 0.095 * s), c_tunic, {"Chest": 0.4, ua: 0.6}, subdiv=2, smooth=True)
        mb.add_limb(
            [
                ((sx * sw * s, hy, 1.38 * s),               0.096 * s, 0.096 * s, {ua: 1.0}),
                ((sx * (sw + 0.025) * s, hy + 0.015 * s, 1.12 * s), 0.078 * s, 0.078 * s, {ua: 0.5, fa: 0.5}),
                ((sx * (sw + 0.035) * s, hy - 0.020 * s, 0.87 * s), 0.068 * s, 0.068 * s, {fa: 0.8, ha: 0.2}),
                ((sx * (sw + 0.035) * s, hy - 0.040 * s, 0.77 * s), 0.068 * s, 0.072 * s, {ha: 1.0}),
            ],
            color=c_skin,
            ring_colors=[c_tunic, c_skin, c_skin],
            n_sides=10,
            smooth=True,
        )
        # Leather wrist wraps
        mb.add_ring((sx * (sw + 0.035) * s, hy - 0.02 * s, 0.90 * s), 0.068 * s, 0.018 * s, c_boot, 10, 6, {fa: 1.0})
        _add_goblin_clawed_hand(mb, (sx * (sw + 0.035) * s, hy - 0.045 * s, 0.75 * s), s, sx, c_skin, c_skin_d, {ha: 1.0})

        # Chunky bow-legs
        mb.add_limb(
            [
                ((sx * 0.14 * s,  0.00,      0.84 * s), 0.114 * s, 0.114 * s, {th: 1.0}),
                ((sx * 0.17 * s, -0.02 * s,  0.46 * s), 0.090 * s, 0.092 * s, {th: 0.5, sh: 0.5}),
                ((sx * 0.13 * s,  0.01 * s,  0.12 * s), 0.074 * s, 0.076 * s, {sh: 1.0}),
            ],
            color=c_skin,
            ring_colors=[c_skin, c_skin_d],
            n_sides=10,
            smooth=True,
        )
        mb.add_ring((sx * 0.135 * s, 0.005 * s, 0.19 * s), 0.076 * s, 0.018 * s, c_rope, 10, 6, {sh: 1.0})
        _add_grounded_goblin_boot(mb, sx * 0.13 * s, s, c_boot, "#2A1B10", {ft: 1.0})

    # Crude gnarled iron-banded spiked wooden goblin club in Weapon_R!
    def build_club_wood(m):
        m.add_loft(
            [
                {"c": (0.0, 0.0, -0.20 * s), "rx": 0.032 * s, "ry": 0.032 * s, "n": 10},
                {"c": (0.0, 0.0,  0.08 * s), "rx": 0.030 * s, "ry": 0.030 * s, "n": 10},
                {"c": (0.01 * s, 0.0, 0.36 * s), "rx": 0.056 * s, "ry": 0.054 * s, "n": 10, "flute_amp": 0.08},
                {"c": (-0.01 * s, 0.01 * s, 0.62 * s), "rx": 0.092 * s, "ry": 0.086 * s, "n": 10, "flute_amp": 0.10},
                {"c": (0.0, 0.0,  0.76 * s), "rx": 0.072 * s, "ry": 0.068 * s, "n": 10},
                {"c": (0.0, 0.0,  0.82 * s), "rx": 0.036 * s, "ry": 0.034 * s, "n": 10},
            ],
            color="#6A4424",
            ring_colors=["#4A2E16", "#6A4424", "#78502C", "#5E3B1E", "#4A2E16"],
            cap_bottom=True,
            cap_top=True,
            smooth=True,
        )

    def build_club_iron(m):
        for bz, br in ((0.44 * s, 0.068 * s), (0.66 * s, 0.090 * s)):
            m.add_ring((0.0, 0.0, bz), major_radius=br, minor_radius=0.014 * s, color=c_iron, major_seg=10, minor_seg=6)
        # Crude driven iron nails / spikes poking out of the club head!
        for ang_deg, sz in ((20, 0.56), (110, 0.64), (200, 0.58), (290, 0.68), (65, 0.72), (245, 0.74)):
            ar = math.radians(ang_deg)
            bx = math.cos(ar) * 0.080 * s
            by = math.sin(ar) * 0.080 * s
            m.add_horn(
                [((bx, by, sz * s), 0.016 * s), ((bx * 1.95, by * 1.95, (sz + 0.02) * s), 0.003 * s)],
                color=c_iron, tip_color="#3E444C", n_sides=5, smooth=False,
            )

    add_socket_attachment_to_mb(mb, arm_obj, "Weapon_R", build_club_wood)
    add_socket_attachment_to_mb(mb_metal, arm_obj, "Weapon_R", build_club_iron)

    # Small crude iron shoulder rivets
    for sx in (-1.0, 1.0):
        mb_metal.add_lobe((sx * 0.30 * s, hy - 0.08 * s, 1.38 * s), (0.034 * s, 0.034 * s, 0.034 * s), c_bronze, {"Chest": 1.0}, subdiv=1, smooth=True)

    mb.finalize(make_hdos_material("HDOS_Goblin", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Goblin_Metal", pbr="metal"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_Goblin_Eyes", pbr="emissive", emissive_hex="#FFE022", emissive_strength=1.20), arm_obj)

    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", hunch_pitch=16.0)
    out = NPC_OUT_DIR / "goblin.glb"
    export_glb(out)
    return out


# ------------------------------------------------------------------------------
# 15. GOBLIN LVL 5 (2,800–3,800 tris — Riveted iron helm, plate, spear & shield!)
# ------------------------------------------------------------------------------
def build_goblin_lvl5_glb():
    clear_scene()
    s = 0.78
    sw = 0.32
    hy = -0.12 * s
    arm_obj = create_armature("GoblinLvl5Rig", make_human_bone_defs(scale=s, shoulder_w=sw, hip_x=0.135, hunch_y=-0.12))
    mb = HdosMeshBuilder("GoblinLvl5_Body")
    mb_metal = HdosMeshBuilder("GoblinLvl5_Metal")
    mb_eye = HdosMeshBuilder("GoblinLvl5_Eyes")

    c_skin = "#648E26"
    c_skin_d = "#426216"
    c_skin_hi = "#7CA638"
    c_leather = "#3D291C"
    c_wood = "#6B4526"
    c_wood_d = "#4A2E18"
    c_iron = "#5B626C"
    c_iron_d = "#3D424A"
    c_iron_hi = "#848C98"
    c_rivet = "#B8843A"

    # Under-jerkin & leather hip skirt
    mb.add_loft(
        [
            {"c": (0.0,  0.00,      0.64 * s), "rx": 0.275 * s, "ry": 0.205 * s, "n": 14, "w": {"Pelvis": 1.0}},
            {"c": (0.0, -0.04 * s,  0.88 * s), "rx": 0.305 * s, "ry": 0.235 * s, "n": 14, "w": {"Pelvis": 0.4, "Spine": 0.6}, "front_y": 1.20},
            {"c": (0.0, hy * 0.60,  1.14 * s), "rx": 0.305 * s, "ry": 0.215 * s, "n": 14, "w": {"Spine": 0.4, "Chest": 0.6}},
            {"c": (0.0, hy,         1.45 * s), "rx": 0.200 * s, "ry": 0.150 * s, "n": 14, "w": {"Chest": 0.8, "Neck": 0.2}},
        ],
        color=c_leather,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )

    # Riveted patched iron chestplate cuirass!
    mb_metal.add_loft(
        [
            {"c": (0.0, -0.048 * s, 0.90 * s), "rx": 0.332 * s, "ry": 0.260 * s, "n": 14, "w": {"Pelvis": 0.35, "Spine": 0.65}, "front_y": 1.24},
            {"c": (0.0, hy * 0.62,  1.14 * s), "rx": 0.352 * s, "ry": 0.246 * s, "n": 14, "w": {"Spine": 0.35, "Chest": 0.65}, "keel_front": 0.036 * s},
            {"c": (0.0, hy * 0.96,  1.36 * s), "rx": 0.358 * s, "ry": 0.228 * s, "n": 14, "w": {"Chest": 1.0}, "keel_front": 0.040 * s},
            {"c": (0.0, hy * 0.99,  1.46 * s), "rx": 0.248 * s, "ry": 0.178 * s, "n": 14, "w": {"Chest": 0.85, "Neck": 0.15}},
        ],
        color=c_iron,
        ring_colors=[c_iron_d, c_iron, c_iron_hi],
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )
    # Patched riveted iron chest band + bronze rivets + waist buckle!
    mb_metal.add_armor_plate(
        (0.05 * s, hy * 0.78 - 0.232 * s, 1.21 * s),
        width=0.20 * s, height=0.18 * s, depth=0.022 * s,
        color=c_iron_hi, trim_color=c_iron_d, curvature=0.24,
        weights={"Chest": 1.0}, rot_euler=(math.radians(-4), 0.0, math.radians(-10)),
    )
    add_rivet_row(
        mb_metal,
        [
            (-0.18 * s, hy * 0.85 - 0.245 * s, 1.32 * s),
            ( 0.00 * s, hy * 0.85 - 0.275 * s, 1.33 * s),
            ( 0.18 * s, hy * 0.85 - 0.245 * s, 1.32 * s),
            (-0.16 * s, hy * 0.60 - 0.265 * s, 1.12 * s),
            ( 0.16 * s, hy * 0.60 - 0.265 * s, 1.12 * s),
            (-0.14 * s, -0.285 * s,            0.94 * s),
            ( 0.14 * s, -0.285 * s,            0.94 * s),
        ],
        radius=0.018 * s,
        color=c_rivet,
        weights={"Chest": 0.7, "Spine": 0.3},
    )
    mb_metal.add_box((0.0, -0.320 * s, 0.91 * s), (0.125 * s, 0.048 * s, 0.088 * s), color=c_rivet, bevel=0.010 * s, weights={"Pelvis": 0.5, "Spine": 0.5})

    # Head + fierce goblin face + RIVETED PATCHED IRON HELM (pointed ears sticking out proudly below rim!)
    hw = {"Head": 1.0}
    hz = 1.48 * s
    cy = hy * 1.15
    _add_goblin_head_base(mb, mb_eye, s, hy, hz, c_skin, c_skin_d, c_skin_hi, c_eye="#FFBA18", ear_scale=1.06, warty=False)

    # Riveted iron helm bowl + brow band + nasal guard + cheek flaps + notched crest!
    mb_metal.add_loft(
        [
            {"c": (0.0, cy - 0.012 * s, hz + 0.215 * s), "rx": 0.194 * s, "ry": 0.204 * s, "n": 14, "w": hw, "front_y": 1.08},
            {"c": (0.0, cy + 0.000 * s, hz + 0.295 * s), "rx": 0.184 * s, "ry": 0.194 * s, "n": 14, "w": hw},
            {"c": (0.0, cy + 0.010 * s, hz + 0.372 * s), "rx": 0.132 * s, "ry": 0.142 * s, "n": 14, "w": hw},
            {"c": (0.0, cy + 0.018 * s, hz + 0.415 * s), "rx": 0.056 * s, "ry": 0.064 * s, "n": 14, "w": hw},
        ],
        color=c_iron,
        ring_colors=[c_iron_d, c_iron, c_iron_hi],
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )
    mb_metal.add_ring((0.0, cy - 0.005 * s, hz + 0.222 * s), 0.194 * s, 0.020 * s, c_iron_hi, 14, 6, hw)
    # Iron nasal guard + helmet crest fin + rivets around brow band
    mb_metal.add_wedge((0.0, cy - 0.214 * s, hz + 0.190 * s), (0.044 * s, 0.032 * s, 0.128 * s), taper_top=(0.9, 0.7), color=c_iron_hi, weights=hw, smooth=False)
    mb_metal.add_wedge((0.0, cy + 0.005 * s, hz + 0.435 * s), (0.036 * s, 0.295 * s, 0.135 * s), taper_top=(0.30, 0.72), color=c_rivet, weights=hw, rot_euler=(math.radians(8), 0, 0), smooth=False)
    add_rivet_row(
        mb_metal,
        [(math.sin(math.radians(a)) * 0.206 * s, cy - math.cos(math.radians(a)) * 0.212 * s, hz + 0.232 * s) for a in (-70, -35, 0, 35, 70)],
        radius=0.016 * s,
        color=c_rivet,
        weights=hw,
    )

    # Armored arms, riveted pauldrons, bracers, bow-legs, shin greaves & grounded iron-toed boots!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        th, sh, ft = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        # Snugly fitted domed iron pauldron + rooted bronze shoulder spike!
        add_pauldron_dome(
            mb_metal,
            center=(sx * (sw + 0.015) * s, hy, 1.38 * s),
            sx=sx, rx=0.128 * s, ry=0.128 * s, rz=0.115 * s,
            color=c_iron_hi, rim_color=c_rivet, weights={"Chest": 0.4, ua: 0.6},
        )
        mb_metal.add_cone((sx * (sw + 0.055) * s, hy, 1.435 * s), 0.028 * s, 0.003 * s, 0.095 * s, c_rivet, 6, {"Chest": 0.4, ua: 0.6}, (0, sx * math.radians(38), 0))
        mb.add_limb(
            [
                ((sx * sw * s, hy, 1.38 * s),               0.096 * s, 0.096 * s, {ua: 1.0}),
                ((sx * (sw + 0.025) * s, hy + 0.015 * s, 1.12 * s), 0.080 * s, 0.080 * s, {ua: 0.5, fa: 0.5}),
                ((sx * (sw + 0.035) * s, hy - 0.020 * s, 0.87 * s), 0.070 * s, 0.070 * s, {fa: 0.8, ha: 0.2}),
                ((sx * (sw + 0.035) * s, hy - 0.040 * s, 0.77 * s), 0.070 * s, 0.074 * s, {ha: 1.0}),
            ],
            color=c_skin,
            ring_colors=[c_leather, c_skin, c_skin],
            n_sides=10,
            smooth=True,
        )
        # Riveted iron bracers
        mb_metal.add_loft(
            [
                {"c": (sx * (sw + 0.034) * s, hy - 0.016 * s, 0.88 * s), "rx": 0.080 * s, "ry": 0.080 * s, "n": 10, "w": {fa: 1.0}},
                {"c": (sx * (sw + 0.030) * s, hy + 0.002 * s, 1.04 * s), "rx": 0.086 * s, "ry": 0.086 * s, "n": 10, "w": {fa: 1.0}},
            ],
            color=c_iron, cap_bottom=True, cap_top=True, smooth=True,
        )
        _add_goblin_clawed_hand(mb, (sx * (sw + 0.035) * s, hy - 0.045 * s, 0.75 * s), s, sx, c_skin, c_skin_d, {ha: 1.0})

        # Sturdy legs + iron shin greaves + iron-capped grounded boots
        mb.add_limb(
            [
                ((sx * 0.145 * s,  0.00,     0.84 * s), 0.114 * s, 0.114 * s, {th: 1.0}),
                ((sx * 0.175 * s, -0.02 * s, 0.46 * s), 0.092 * s, 0.094 * s, {th: 0.5, sh: 0.5}),
                ((sx * 0.135 * s,  0.01 * s, 0.12 * s), 0.076 * s, 0.078 * s, {sh: 1.0}),
            ],
            color=c_leather,
            ring_colors=[c_leather, c_skin_d],
            n_sides=10,
            smooth=True,
        )
        mb_metal.add_loft(
            [
                {"c": (sx * 0.138 * s, 0.005 * s, 0.13 * s), "rx": 0.084 * s, "ry": 0.088 * s, "n": 10, "w": {sh: 1.0}},
                {"c": (sx * 0.165 * s, -0.012 * s, 0.42 * s), "rx": 0.096 * s, "ry": 0.100 * s, "n": 10, "w": {sh: 0.85, th: 0.15}},
            ],
            color=c_iron, cap_bottom=True, cap_top=True, smooth=True,
        )
        _add_grounded_goblin_boot(mb, sx * 0.135 * s, s, c_leather, "#221810", {ft: 1.0}, toe_cap_mb=mb_metal, toe_cap_col=c_iron_hi)

    # War-Spear in Weapon_R (wood shaft + leather wrap + iron spearhead w/ side lugs!)
    def build_spear_wood(m):
        m.add_loft(
            [
                {"c": (0, 0, -0.66 * s), "rx": 0.022 * s, "ry": 0.022 * s, "n": 10},
                {"c": (0, 0,  0.00),     "rx": 0.028 * s, "ry": 0.028 * s, "n": 10},
                {"c": (0, 0,  0.86 * s), "rx": 0.024 * s, "ry": 0.024 * s, "n": 10},
            ],
            color=c_wood, ring_colors=[c_wood, c_leather], cap_bottom=True, cap_top=True, smooth=True,
        )

    def build_spear_metal(m):
        m.add_cone((0, 0, -0.66 * s), 0.026 * s, 0.006 * s, 0.10 * s, c_iron_d, 8, rot_euler=(math.radians(180), 0, 0))
        m.add_ring((0, 0, 0.84 * s), 0.032 * s, 0.012 * s, c_rivet, 10, 6)
        m.add_diamond_blade(
            [
                (0, 0, 0.85 * s, 0.068 * s, 0.028 * s),
                (0, 0, 1.02 * s, 0.118 * s, 0.026 * s),
                (0, 0, 1.24 * s, 0.044 * s, 0.014 * s),
            ],
            color_edge=c_iron_hi,
            color_spine=c_iron_d,
        )
        for sx in (-1.0, 1.0):
            m.add_horn([((sx * 0.024 * s, 0, 0.88 * s), 0.014 * s), ((sx * 0.092 * s, 0, 0.94 * s), 0.003 * s)], c_iron_hi, c_iron_d, 5)

    add_socket_attachment_to_mb(mb, arm_obj, "Weapon_R", build_spear_wood)
    add_socket_attachment_to_mb(mb_metal, arm_obj, "Weapon_R", build_spear_metal)

    # Studded Wooden War-Shield mounted on Shield_L (boss & studs facing OUTWARD-LEFT +X!)
    sh_b = arm_obj.data.bones["Shield_L"]
    sh_c = sh_b.head_local + Vector((0.055 * s, -0.02 * s, 0.02 * s))
    sh_rot = (0.0, 0.0, math.radians(78))
    sh_w = {"Shield_L": 1.0}
    mb.add_shield(
        sh_c, width=0.52 * s, height=0.52 * s, thickness=0.038 * s,
        color_face=c_wood, color_rim=c_wood_d, color_boss=c_wood_d,
        style="round", weights=sh_w, rot_euler=sh_rot,
    )
    # Iron rim + boss + 6 gleaming iron studs on outward shield face!
    rmat_sh = Euler(sh_rot, "XYZ").to_matrix()
    mb_metal.add_ring(
        sh_c + rmat_sh @ Vector((0.0, -0.022 * s, 0.0)),
        major_radius=0.255 * s, minor_radius=0.018 * s,
        color=c_iron_hi, major_seg=14, minor_seg=6, weights=sh_w,
        rot_euler=(math.radians(90), 0.0, math.radians(78)),
    )
    mb_metal.add_lobe(sh_c + rmat_sh @ Vector((0.0, -0.044 * s, 0.0)), (0.088 * s, 0.048 * s, 0.088 * s), c_iron_hi, sh_w, subdiv=2, rot_euler=sh_rot, smooth=True)
    stud_pts = [
        sh_c + rmat_sh @ Vector((math.cos(a) * 0.175 * s, -0.038 * s, math.sin(a) * 0.175 * s))
        for a in (i * math.pi / 3.0 for i in range(6))
    ]
    add_rivet_row(mb_metal, stud_pts, 0.022 * s, c_rivet, sh_w)

    mb.finalize(make_hdos_material("HDOS_GoblinLvl5", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_GoblinLvl5_Metal", pbr="metal"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_GoblinLvl5_Eyes", pbr="emissive", emissive_hex="#FFB018", emissive_strength=1.20), arm_obj)

    author_humanoid_4_clips(arm_obj, scale=s, attack_style="slash", hunch_pitch=15.0)
    out = NPC_OUT_DIR / "goblin_lvl5.glb"
    export_glb(out)
    return out


# ------------------------------------------------------------------------------
# 16. GOBLIN GENERAL (3,000–4,200 tris — General Wartface / Bentnoze!)
# ------------------------------------------------------------------------------
def build_goblin_general_glb():
    clear_scene()
    s = 0.86
    sw = 0.34
    hy = -0.11 * s
    arm_obj = create_armature(
        "GoblinGeneralRig",
        make_human_bone_defs(scale=s, shoulder_w=sw, hip_x=0.14, hunch_y=-0.11, cape_chain=True),
    )
    mb = HdosMeshBuilder("GoblinGeneral_Body")
    mb_metal = HdosMeshBuilder("GoblinGeneral_Metal")
    mb_gold = HdosMeshBuilder("GoblinGeneral_Brass")

    c_skin = "#588222"
    c_skin_d = "#3C5A14"
    c_skin_hi = "#749E32"
    c_crimson = "#A21E24"
    c_crimson_d = "#6E1216"
    c_orange = "#CC5A1E"
    c_leather = "#362317"
    c_steel = "#66707E"
    c_steel_d = "#3D434D"
    c_steel_hi = "#9AA4B2"
    c_brass = "#D9A434"
    c_brass_hi = "#F2C654"

    # Armored goblin-mail under-tunic & leather waist tassets
    mb.add_loft(
        [
            {"c": (0.0,  0.00,      0.62 * s), "rx": 0.295 * s, "ry": 0.215 * s, "n": 14, "w": {"Pelvis": 1.0}},
            {"c": (0.0, -0.04 * s,  0.88 * s), "rx": 0.320 * s, "ry": 0.245 * s, "n": 14, "w": {"Pelvis": 0.4, "Spine": 0.6}, "front_y": 1.22},
            {"c": (0.0, hy * 0.60,  1.15 * s), "rx": 0.320 * s, "ry": 0.225 * s, "n": 14, "w": {"Spine": 0.4, "Chest": 0.6}},
            {"c": (0.0, hy,         1.46 * s), "rx": 0.210 * s, "ry": 0.160 * s, "n": 14, "w": {"Chest": 0.8, "Neck": 0.2}},
        ],
        color=c_orange,
        ring_colors=[c_crimson_d, c_leather, c_orange],
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )

    # Ornate Goblin-Mail Steel & Brass Cuirass + Heavy War Belt!
    mb_metal.add_loft(
        [
            {"c": (0.0, -0.045 * s, 0.90 * s), "rx": 0.345 * s, "ry": 0.268 * s, "n": 14, "w": {"Pelvis": 0.35, "Spine": 0.65}, "front_y": 1.24},
            {"c": (0.0, hy * 0.62,  1.15 * s), "rx": 0.368 * s, "ry": 0.254 * s, "n": 14, "w": {"Spine": 0.35, "Chest": 0.65}, "keel_front": 0.042 * s},
            {"c": (0.0, hy * 0.96,  1.38 * s), "rx": 0.376 * s, "ry": 0.236 * s, "n": 14, "w": {"Chest": 1.0}, "keel_front": 0.046 * s},
            {"c": (0.0, hy * 0.99,  1.47 * s), "rx": 0.260 * s, "ry": 0.185 * s, "n": 14, "w": {"Chest": 0.85, "Neck": 0.15}},
        ],
        color=c_steel,
        ring_colors=[c_steel_d, c_steel, c_steel_hi],
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )
    # Ornate Brass Chest Trim, Collar Gorget & War-Buckle!
    mb_gold.add_ring((0.0, hy, 1.465 * s), 0.245 * s, 0.028 * s, c_brass, 14, 6, {"Chest": 0.9, "Neck": 0.1})
    mb_gold.add_wedge((0.0, hy * 0.85 - 0.285 * s, 1.22 * s), (0.068 * s, 0.045 * s, 0.32 * s), taper_top=(0.55, 0.65), color=c_brass_hi, weights={"Chest": 1.0}, smooth=False)
    mb_gold.add_box((0.0, -0.342 * s, 0.90 * s), (0.155 * s, 0.056 * s, 0.105 * s), color=c_brass_hi, bevel=0.014 * s, weights={"Pelvis": 0.5, "Spine": 0.5})
    for sx in (-1.0, 1.0):
        # Brass cape clasps on upper chest + waist fauld plates
        mb_gold.add_lobe((sx * 0.22 * s, hy - 0.19 * s, 1.41 * s), (0.046 * s, 0.028 * s, 0.046 * s), c_brass_hi, {"Chest": 1.0}, subdiv=1, smooth=True)
        mb_metal.add_armor_plate(
            (sx * 0.22 * s, -0.14 * s, 0.72 * s),
            width=0.22 * s, height=0.24 * s, depth=0.028 * s,
            color=c_steel, trim_color=c_brass, curvature=0.20,
            weights={"Pelvis": 0.6, f"Thigh_{'L' if sx > 0 else 'R'}": 0.4},
            rot_euler=(math.radians(8), 0.0, sx * math.radians(-26)),
        )

    # Dramatic Tattered Crimson War-Cape (3-bone cloth chain: Cape_Back -> Cape_Mid -> Cape_Hem!)
    mb.add_cape(
        origin=(0.0, hy + 0.185 * s, 1.44 * s),
        length=1.18 * s,
        width_top=0.32 * s,
        width_bot=0.46 * s,
        color=c_crimson,
        inner_color=c_crimson_d,
        trim_color=c_orange,
        weights_top={"Cape_Back": 1.0},
        weights_mid={"Cape_Mid": 1.0},
        weights_hem={"Cape_Hem": 1.0},
        thickness=0.028 * s,
        flare_back=0.19 * s,
    )
    # Tattered jagged hem shreds hanging from Cape_Hem!
    for ti, u in enumerate((-0.78, -0.40, 0.0, 0.40, 0.78)):
        shred_l = (0.14 + 0.05 * (ti % 2)) * s
        mb.add_wedge(
            (u * 0.40 * s, hy + 0.37 * s, 0.26 * s - shred_l * 0.42),
            (0.11 * s, 0.024 * s, shred_l),
            taper_top=(1.0, 1.0),
            color=c_crimson_d if ti % 2 == 0 else c_crimson,
            weights={"Cape_Hem": 1.0},
            rot_euler=(math.radians(180 + 10), 0.0, 0.0),
            smooth=False,
        )

    # Warty Warlord Goblin Head w/ Brass Ear-Rings + ORNATE OVERSIZED PLUMED BRASS WAR-HELM!
    hw = {"Head": 1.0}
    hz = 1.48 * s
    cy = hy * 1.15
    _add_goblin_head_base(
        mb, mb_gold, s, hy, hz, c_skin, c_skin_d, c_skin_hi,
        c_eye="#FFB218", ear_scale=1.12, warty=True, ear_rings_mb=mb_gold, ear_ring_col=c_brass_hi,
    )

    # Oversized Ornate Brass War-Helm (wide flared crown + riveted steel dome + horns + sweeping crimson plume!)
    mb_gold.add_loft(
        [
            {"c": (0.0, cy - 0.015 * s, hz + 0.210 * s), "rx": 0.215 * s, "ry": 0.225 * s, "n": 14, "w": hw, "front_y": 1.10},
            {"c": (0.0, cy + 0.000 * s, hz + 0.305 * s), "rx": 0.205 * s, "ry": 0.215 * s, "n": 14, "w": hw},
            {"c": (0.0, cy + 0.012 * s, hz + 0.395 * s), "rx": 0.145 * s, "ry": 0.155 * s, "n": 14, "w": hw},
            {"c": (0.0, cy + 0.020 * s, hz + 0.445 * s), "rx": 0.068 * s, "ry": 0.078 * s, "n": 14, "w": hw},
        ],
        color=c_brass,
        ring_colors=[c_brass_hi, c_brass, c_brass_hi],
        cap_bottom=True,
        cap_top=True,
        smooth=True,
    )
    mb_metal.add_ring((0.0, cy - 0.008 * s, hz + 0.220 * s), 0.215 * s, 0.024 * s, c_steel_hi, 14, 6, hw)
    mb_gold.add_wedge((0.0, cy - 0.238 * s, hz + 0.185 * s), (0.056 * s, 0.036 * s, 0.145 * s), taper_top=(0.85, 0.7), color=c_brass_hi, weights=hw, smooth=False)
    # Flared brass helm war-horns curving proudly outward-upward!
    for sx in (-1.0, 1.0):
        mb_gold.add_horn(
            [
                ((sx * 0.175 * s, cy - 0.02 * s, hz + 0.315 * s), 0.044 * s),
                ((sx * 0.295 * s, cy - 0.04 * s, hz + 0.385 * s), 0.030 * s),
                ((sx * 0.345 * s, cy - 0.08 * s, hz + 0.495 * s), 0.006 * s),
            ],
            color=c_brass_hi, tip_color=c_steel_hi, n_sides=8, weights=hw, smooth=True,
        )
    # Ornate crest holder + dramatic sweeping multi-lock crimson war-plume!
    mb_gold.add_box((0.0, cy + 0.01 * s, hz + 0.475 * s), (0.064 * s, 0.24 * s, 0.075 * s), color=c_brass_hi, bevel=0.012 * s, weights=hw)
    for pi in range(6):
        t = pi / 5.0
        py = cy - 0.08 * s + t * 0.28 * s
        pz = hz + 0.51 * s + math.sin(t * math.pi) * 0.08 * s
        mb.add_fur_tuft(
            (0.0, py, pz),
            direction=(0.0, 0.65 + t * 0.35, 0.65 - t * 0.95),
            length=(0.24 + 0.08 * t) * s,
            width=0.095 * s,
            color=c_crimson if pi % 2 == 0 else c_orange,
            tip_color=c_crimson_d,
            weights=hw,
        )

    # Massive Spiked Goblin-Mail Pauldrons, Armored Limbs & Plated War-Boots at Z=0.000!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        th, sh, ft = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        # Snugly fitted giant spiked goblin-mail pauldron (steel dome + brass rim + 3 rooted spikes!)
        add_pauldron_dome(
            mb_metal,
            center=(sx * (sw + 0.02) * s, hy, 1.39 * s),
            sx=sx, rx=0.150 * s, ry=0.145 * s, rz=0.130 * s,
            color=c_steel_hi, rim_color=c_brass_hi, weights={"Chest": 0.4, ua: 0.6},
        )
        for sp_dy, sp_dz, sp_ang in ((-0.065, 0.04, 34), (0.0, 0.065, 22), (0.065, 0.04, 34)):
            mb_gold.add_cone(
                (sx * (sw + 0.06) * s, hy + sp_dy * s, (1.40 + sp_dz) * s),
                0.028 * s, 0.003 * s, 0.118 * s, c_brass_hi, 6,
                {"Chest": 0.4, ua: 0.6}, (sp_dy * 2.5, sx * math.radians(sp_ang), 0.0),
            )
        mb.add_limb(
            [
                ((sx * sw * s, hy, 1.38 * s),               0.102 * s, 0.102 * s, {ua: 1.0}),
                ((sx * (sw + 0.025) * s, hy + 0.015 * s, 1.12 * s), 0.084 * s, 0.084 * s, {ua: 0.5, fa: 0.5}),
                ((sx * (sw + 0.035) * s, hy - 0.020 * s, 0.87 * s), 0.074 * s, 0.074 * s, {fa: 0.8, ha: 0.2}),
                ((sx * (sw + 0.035) * s, hy - 0.040 * s, 0.77 * s), 0.076 * s, 0.078 * s, {ha: 1.0}),
            ],
            color=c_skin, ring_colors=[c_leather, c_skin, c_steel_d], n_sides=10, smooth=True,
        )
        mb_metal.add_loft(
            [
                {"c": (sx * (sw + 0.034) * s, hy - 0.018 * s, 0.87 * s), "rx": 0.086 * s, "ry": 0.086 * s, "n": 10, "w": {fa: 1.0}},
                {"c": (sx * (sw + 0.030) * s, hy + 0.002 * s, 1.06 * s), "rx": 0.094 * s, "ry": 0.094 * s, "n": 10, "w": {fa: 1.0}},
            ],
            color=c_steel, cap_bottom=True, cap_top=True, smooth=True,
        )
        _add_goblin_clawed_hand(mb_metal, (sx * (sw + 0.035) * s, hy - 0.045 * s, 0.75 * s), s, sx, c_steel_d, c_steel_hi, {ha: 1.0})

        mb.add_limb(
            [
                ((sx * 0.15 * s,  0.00,     0.84 * s), 0.118 * s, 0.118 * s, {th: 1.0}),
                ((sx * 0.18 * s, -0.02 * s, 0.46 * s), 0.096 * s, 0.098 * s, {th: 0.5, sh: 0.5}),
                ((sx * 0.14 * s,  0.01 * s, 0.12 * s), 0.080 * s, 0.082 * s, {sh: 1.0}),
            ],
            color=c_leather, n_sides=10, smooth=True,
        )
        mb_metal.add_loft(
            [
                {"c": (sx * 0.142 * s, 0.005 * s, 0.13 * s), "rx": 0.088 * s, "ry": 0.092 * s, "n": 10, "w": {sh: 1.0}},
                {"c": (sx * 0.172 * s, -0.014 * s, 0.45 * s), "rx": 0.104 * s, "ry": 0.106 * s, "n": 10, "w": {sh: 0.8, th: 0.2}},
            ],
            color=c_steel, cap_bottom=True, cap_top=True, smooth=True,
        )
        mb_gold.add_lobe((sx * 0.172 * s, -0.105 * s, 0.46 * s), (0.056 * s, 0.036 * s, 0.056 * s), c_brass_hi, {th: 0.5, sh: 0.5}, subdiv=1, smooth=True)
        _add_grounded_goblin_boot(mb, sx * 0.14 * s, s, c_leather, "#1F1610", {ft: 1.0}, toe_cap_mb=mb_gold, toe_cap_col=c_brass)

    # Heavy Broadsword in Weapon_R!
    def build_sword_grip(m):
        m.add_loft(
            [{"c": (0, 0, -0.22 * s), "rx": 0.026 * s, "ry": 0.026 * s, "n": 8}, {"c": (0, 0, 0.12 * s), "rx": 0.030 * s, "ry": 0.030 * s, "n": 8}],
            color=c_leather, cap_bottom=True, cap_top=True, smooth=True,
        )

    def build_sword_brass(m):
        m.add_lobe((0, 0, -0.25 * s), (0.048 * s, 0.048 * s, 0.048 * s), c_brass_hi, subdiv=1, smooth=True)
        m.add_box((0, 0, 0.13 * s), (0.058 * s, 0.30 * s, 0.052 * s), color=c_brass_hi, bevel=0.012 * s)

    def build_sword_blade(m):
        m.add_diamond_blade(
            [
                (0, 0, 0.15 * s, 0.145 * s, 0.038 * s),
                (0, 0, 0.52 * s, 0.138 * s, 0.034 * s),
                (0, 0, 0.88 * s, 0.118 * s, 0.026 * s),
                (0, 0, 1.06 * s, 0.052 * s, 0.014 * s),
            ],
            color_edge=c_steel_hi,
            color_spine=c_steel_d,
        )

    add_socket_attachment_to_mb(mb, arm_obj, "Weapon_R", build_sword_grip)
    add_socket_attachment_to_mb(mb_gold, arm_obj, "Weapon_R", build_sword_brass)
    add_socket_attachment_to_mb(mb_metal, arm_obj, "Weapon_R", build_sword_blade)

    # Heavy Ornate Bossed War-Shield mounted on Shield_L (ornate crimson face & brass spike facing OUTWARD-LEFT +X!)
    sh_b = arm_obj.data.bones["Shield_L"]
    sh_c = sh_b.head_local + Vector((0.065 * s, -0.02 * s, 0.02 * s))
    sh_rot = (0.0, 0.0, math.radians(78))
    sh_w = {"Shield_L": 1.0}
    rmat_sh = Euler(sh_rot, "XYZ").to_matrix()
    mb_metal.add_shield(
        sh_c, width=0.56 * s, height=0.68 * s, thickness=0.044 * s,
        color_face=c_steel_d, color_rim=c_steel_hi, color_boss=c_steel_hi,
        style="kite", weights=sh_w, rot_euler=sh_rot,
    )
    # Ornate crimson heraldic face inlay + brass spiked central boss + corner rivets!
    mb.add_wedge(
        sh_c + rmat_sh @ Vector((0.0, -0.030 * s, 0.02 * s)),
        (0.32 * s, 0.018 * s, 0.42 * s),
        taper_top=(0.95, 0.95), color=c_crimson, weights=sh_w, rot_euler=sh_rot, smooth=False,
    )
    mb_gold.add_lobe(sh_c + rmat_sh @ Vector((0.0, -0.052 * s, 0.04 * s)), (0.105 * s, 0.055 * s, 0.105 * s), c_brass_hi, sh_w, subdiv=2, rot_euler=sh_rot, smooth=True)
    mb_gold.add_cone(
        sh_c + rmat_sh @ Vector((0.0, -0.088 * s, 0.04 * s)),
        0.042 * s, 0.004 * s, 0.125 * s, c_brass_hi, 7, sh_w,
        rot_euler=(math.radians(90), 0.0, math.radians(78)),
    )
    add_rivet_row(
        mb_gold,
        [sh_c + rmat_sh @ Vector((rx * s, -0.038 * s, rz * s)) for rx, rz in ((-0.20, 0.24), (0.0, 0.28), (0.20, 0.24), (-0.18, -0.14), (0.18, -0.14), (0.0, -0.28))],
        0.024 * s, c_brass_hi, sh_w,
    )

    mb.finalize(make_hdos_material("HDOS_GoblinGen", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_GoblinGen_Metal", pbr="metal"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_GoblinGen_Gold", pbr="gold"), arm_obj)

    author_humanoid_4_clips(arm_obj, scale=s, attack_style="slash", hunch_pitch=14.0, heavy=True, has_cape_chain=True)
    out = NPC_OUT_DIR / "goblin_general.glb"
    export_glb(out)
    return out


# ------------------------------------------------------------------------------
# 17. HOBGOBLIN (2,800–3,800 tris — Muscular hunched orange-tan brute!)
# ------------------------------------------------------------------------------
def build_hobgoblin_glb():
    clear_scene()
    s = 0.94
    sw = 0.32
    hy = -0.16 * s
    arm_obj = create_armature("HobgoblinRig", make_human_bone_defs(scale=s, shoulder_w=sw, hip_x=0.13, hunch_y=-0.16))
    mb = HdosMeshBuilder("Hobgoblin_Body")
    mb_metal = HdosMeshBuilder("Hobgoblin_Metal")
    mb_eye = HdosMeshBuilder("Hobgoblin_Eyes")

    c_skin = "#C97B40"
    c_skin_d = "#945224"
    c_skin_hi = "#DF9458"
    c_hair = "#2C1E14"
    c_hide = "#583920"
    c_hide_d = "#3D2614"
    c_fur = "#4A3422"
    c_tusk = "#F2EBD4"
    c_wood = "#684426"
    c_iron = "#6A727E"
    c_iron_d = "#424852"
    c_iron_hi = "#929BA8"

    # Hulking muscular hunched brute torso (bare sculpted pectorals & back trap hump!)
    mb.add_loft(
        [
            {"c": (0.0,  0.00,      0.72 * s), "rx": 0.215 * s, "ry": 0.165 * s, "n": 14, "w": {"Pelvis": 1.0}},
            {"c": (0.0, -0.03 * s,  0.96 * s), "rx": 0.230 * s, "ry": 0.178 * s, "n": 14, "w": {"Pelvis": 0.4, "Spine": 0.6}, "front_y": 1.15},
            {"c": (0.0, hy * 0.55,  1.20 * s), "rx": 0.295 * s, "ry": 0.215 * s, "n": 14, "w": {"Spine": 0.35, "Chest": 0.65}, "front_y": 1.12},
            {"c": (0.0, hy * 0.95,  1.42 * s), "rx": 0.335 * s, "ry": 0.228 * s, "n": 14, "w": {"Chest": 1.0}, "back_y": 1.18},
            {"c": (0.0, hy * 1.02,  1.52 * s), "rx": 0.220 * s, "ry": 0.170 * s, "n": 14, "w": {"Chest": 0.75, "Neck": 0.25}},
        ],
        color=c_skin,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
        color_fn=lambda fc, *_: c_skin_d if fc.z < 0.96 * s else (c_skin_hi if (fc.y < hy * 0.5 - 0.10 * s and fc.z > 1.18 * s) else c_skin),
    )
    # Sculpted muscular pectorals, shoulder trap hump & upper back bristles!
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.135 * s, hy * 0.85 - 0.165 * s, 1.32 * s), (0.125 * s, 0.088 * s, 0.105 * s), c_skin_hi, {"Chest": 1.0}, subdiv=2, smooth=True)
    mb.add_lobe((0.0, hy + 0.12 * s, 1.48 * s), (0.21 * s, 0.14 * s, 0.13 * s), c_skin_d, {"Chest": 0.75, "Neck": 0.25}, subdiv=2, smooth=True)
    for bi in range(4):
        mb.add_fur_tuft((0.0, hy + 0.17 * s, (1.52 - bi * 0.08) * s), (0.0, 0.85, 0.45), 0.12 * s, 0.055 * s, c_hair, c_fur, {"Chest": 1.0})

    # Jagged leather loincloth, fur belt & diagonal studded leather chest harness!
    mb.add_loft(
        [
            {"c": (0.0, 0.0, 0.62 * s), "rx": 0.245 * s, "ry": 0.185 * s, "n": 14, "w": {"Pelvis": 0.55, "Thigh_L": 0.225, "Thigh_R": 0.225}},
            {"c": (0.0, 0.0, 0.92 * s), "rx": 0.238 * s, "ry": 0.182 * s, "n": 14, "w": {"Pelvis": 1.0}},
        ],
        color=c_hide, ring_colors=[c_fur, c_hide], cap_bottom=True, cap_top=True, smooth=True,
    )
    # Jagged hanging leather loincloth flaps front & back
    for ly, l_rot in ((-0.19 * s, -8), (0.18 * s, 10)):
        mb.add_wedge((0.0, ly, 0.54 * s), (0.24 * s, 0.042 * s, 0.30 * s), taper_top=(0.85, 1.0), color=c_hide_d, weights={"Pelvis": 1.0}, rot_euler=(math.radians(l_rot), 0, 0), smooth=False)
    mb.add_ring((0.0, -0.01 * s, 0.91 * s), 0.240 * s, 0.032 * s, c_hide_d, 14, 6, {"Pelvis": 0.6, "Spine": 0.4})
    mb_metal.add_box((0.0, -0.255 * s, 0.91 * s), (0.115 * s, 0.045 * s, 0.095 * s), color=c_iron_hi, bevel=0.012 * s, weights={"Pelvis": 0.6, "Spine": 0.4})
    # Diagonal studded leather harness across muscular chest
    harness_pts = [
        (( 0.24 * s, hy - 0.13 * s, 1.44 * s), 0.042 * s, 0.022 * s, {"Chest": 1.0}),
        (( 0.04 * s, hy - 0.24 * s, 1.24 * s), 0.044 * s, 0.024 * s, {"Chest": 0.7, "Spine": 0.3}),
        ((-0.18 * s, -0.18 * s,     0.94 * s), 0.042 * s, 0.022 * s, {"Spine": 0.5, "Pelvis": 0.5}),
    ]
    mb.add_limb(harness_pts, color=c_hide_d, n_sides=8, smooth=True)
    add_rivet_row(mb_metal, [(0.16 * s, hy - 0.20 * s, 1.36 * s), (0.02 * s, hy - 0.255 * s, 1.22 * s), (-0.11 * s, -0.21 * s, 1.04 * s)], 0.020 * s, c_iron_hi, {"Chest": 0.6, "Spine": 0.4})

    # Brutish Heavy-Jawed Hobgoblin Head: heavy ridged brow, fierce amber-red eyes, protruding lower tusks, jagged ears & wild mohawk!
    hw = {"Head": 1.0}
    hz = 1.48 * s
    cy = hy * 1.15
    mb.add_loft(
        [
            {"c": (0.0, cy - 0.045 * s, hz - 0.01 * s), "rx": 0.125 * s, "ry": 0.135 * s, "n": 14, "w": hw, "front_y": 1.24},
            {"c": (0.0, cy - 0.025 * s, hz + 0.09 * s), "rx": 0.148 * s, "ry": 0.162 * s, "n": 14, "w": hw, "front_y": 1.20},
            {"c": (0.0, cy - 0.010 * s, hz + 0.19 * s), "rx": 0.152 * s, "ry": 0.165 * s, "n": 14, "w": hw, "front_y": 1.12},
            {"c": (0.0, cy + 0.010 * s, hz + 0.28 * s), "rx": 0.115 * s, "ry": 0.130 * s, "n": 14, "w": hw},
        ],
        color=c_skin, cap_bottom=True, cap_top=True, smooth=True,
    )
    # Heavy overhanging brutish brow ridge + wide heavy underbite jaw + flattened snout!
    mb.add_wedge((0.0, cy - 0.165 * s, hz + 0.198 * s), (0.245 * s, 0.088 * s, 0.056 * s), taper_top=(0.82, 0.72), color=c_skin_d, weights=hw, smooth=True)
    mb.add_lobe((0.0, cy - 0.160 * s, hz + 0.048 * s), (0.135 * s, 0.095 * s, 0.068 * s), c_skin_d, hw, subdiv=2, smooth=True)
    mb.add_lobe((0.0, cy - 0.205 * s, hz + 0.125 * s), (0.058 * s, 0.052 * s, 0.044 * s), c_skin_hi, hw, subdiv=1, smooth=True)
    mb.add_lobe((0.0, cy - 0.205 * s, hz + 0.082 * s), (0.092 * s, 0.032 * s, 0.022 * s), "#2B1214", hw, subdiv=1, smooth=True)
    # Wild coarse dark bristle mohawk crest!
    for mi in range(5):
        mb.add_fur_tuft(
            (0.0, cy - 0.06 * s + mi * 0.055 * s, hz + 0.28 * s - mi * 0.015 * s),
            (0.0, 0.55 + mi * 0.10, 0.82 - mi * 0.15),
            0.14 * s, 0.062 * s, c_hair, c_fur, hw,
        )
    for sx in (-1.0, 1.0):
        # Prominent curved ivory lower tusks jutting up over upper lip!
        mb.add_horn(
            [
                ((sx * 0.066 * s, cy - 0.215 * s, hz + 0.062 * s), 0.022 * s),
                ((sx * 0.074 * s, cy - 0.245 * s, hz + 0.108 * s), 0.016 * s),
                ((sx * 0.068 * s, cy - 0.242 * s, hz + 0.165 * s), 0.003 * s),
            ],
            color=c_tusk, tip_color="#D4C8A6", n_sides=7, weights=hw, smooth=True,
        )
        # Fierce deep-set glowing amber-red eyes beneath heavy brow!
        add_eye_unit(
            mb,
            (sx * 0.068 * s, cy - 0.168 * s, hz + 0.162 * s),
            radius=0.028 * s,
            iris_color="#FF5618",
            pupil_color="#120808",
            lid_color=None,
            weights=hw,
            gaze=(sx * 0.20, -0.98, 0.0),
            pupil_shape="slit",
            mb_eye=mb_eye,
            catchlight=True,
        )
        # Swept-back jagged pointed goblinoid ears
        mb.add_limb(
            [
                ((sx * 0.140 * s, cy + 0.01 * s, hz + 0.155 * s), 0.044 * s, 0.048 * s, hw),
                ((sx * 0.285 * s, cy + 0.08 * s, hz + 0.195 * s), 0.032 * s, 0.028 * s, hw),
                ((sx * 0.395 * s, cy + 0.15 * s, hz + 0.225 * s), 0.008 * s, 0.007 * s, hw),
            ],
            color=c_skin, ring_colors=[c_skin, c_skin_d], n_sides=8, smooth=True,
        )

    # Asymmetric Snugly-Fitted Spiked Iron Pauldron on Left Shoulder + Jagged Leather Right Shoulder Cap!
    add_pauldron_dome(
        mb_metal,
        center=((sw + 0.02) * s, hy, 1.40 * s),
        sx=1.0, rx=0.145 * s, ry=0.142 * s, rz=0.125 * s,
        color=c_iron, rim_color=c_iron_hi, weights={"Chest": 0.4, "UpperArm_L": 0.6},
    )
    for sp_dy, sp_dz, sp_ang in ((-0.06, 0.04, 34), (0.0, 0.065, 22), (0.06, 0.04, 34)):
        mb_metal.add_cone(
            ((sw + 0.06) * s, hy + sp_dy * s, (1.41 + sp_dz) * s),
            0.026 * s, 0.003 * s, 0.120 * s, c_iron_hi, 6,
            {"Chest": 0.4, "UpperArm_L": 0.6}, (sp_dy * 2.4, math.radians(sp_ang), 0.0),
        )
    add_pauldron_dome(
        mb,
        center=((-sw - 0.015) * s, hy, 1.40 * s),
        sx=-1.0, rx=0.128 * s, ry=0.125 * s, rz=0.105 * s,
        color=c_hide, rim_color=c_fur, weights={"Chest": 0.4, "UpperArm_R": 0.6},
    )

    # Heavy muscular brute arms, bound leather bracers, thick bow-legs & heavy grounded boots!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        th, sh, ft = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        mb.add_limb(
            [
                ((sx * sw * s, hy, 1.40 * s),               0.112 * s, 0.112 * s, {ua: 1.0}),
                ((sx * (sw + 0.025) * s, hy + 0.015 * s, 1.12 * s), 0.094 * s, 0.094 * s, {ua: 0.5, fa: 0.5}),
                ((sx * (sw + 0.035) * s, hy - 0.020 * s, 0.87 * s), 0.082 * s, 0.082 * s, {fa: 0.8, ha: 0.2}),
                ((sx * (sw + 0.035) * s, hy - 0.040 * s, 0.77 * s), 0.080 * s, 0.084 * s, {ha: 1.0}),
            ],
            color=c_skin, ring_colors=[c_skin_hi, c_skin, c_skin_d], n_sides=10, smooth=True,
        )
        # Bound leather forearm wraps w/ iron band
        mb.add_loft(
            [
                {"c": (sx * (sw + 0.034) * s, hy - 0.016 * s, 0.88 * s), "rx": 0.090 * s, "ry": 0.090 * s, "n": 10, "w": {fa: 1.0}},
                {"c": (sx * (sw + 0.030) * s, hy + 0.000 * s, 1.04 * s), "rx": 0.094 * s, "ry": 0.094 * s, "n": 10, "w": {fa: 1.0}},
            ],
            color=c_hide, cap_bottom=True, cap_top=True, smooth=True,
        )
        mb_metal.add_ring((sx * (sw + 0.032) * s, hy - 0.010 * s, 0.96 * s), 0.094 * s, 0.014 * s, c_iron_hi, 10, 6, {fa: 1.0})
        _add_goblin_clawed_hand(mb, (sx * (sw + 0.035) * s, hy - 0.045 * s, 0.75 * s), s, sx, c_skin, c_hair, {ha: 1.0})

        # Thick muscular hobgoblin legs + leather shin bindings + grounded war-boots
        mb.add_limb(
            [
                ((sx * 0.145 * s,  0.00,     0.85 * s), 0.122 * s, 0.122 * s, {th: 1.0}),
                ((sx * 0.165 * s, -0.02 * s, 0.46 * s), 0.098 * s, 0.100 * s, {th: 0.5, sh: 0.5}),
                ((sx * 0.135 * s,  0.01 * s, 0.12 * s), 0.080 * s, 0.082 * s, {sh: 1.0}),
            ],
            color=c_skin, ring_colors=[c_skin, c_skin_d], n_sides=10, smooth=True,
        )
        mb.add_ring((sx * 0.145 * s, -0.005 * s, 0.25 * s), 0.088 * s, 0.022 * s, c_hide_d, 8, 5, {sh: 1.0})
        mb.add_ring((sx * 0.155 * s, -0.012 * s, 0.36 * s), 0.094 * s, 0.022 * s, c_hide, 8, 5, {sh: 1.0})
        _add_grounded_goblin_boot(mb, sx * 0.135 * s, s, c_hide_d, "#22160E", {ft: 1.0})

    # Long Notched Brute Spear in Weapon_R!
    def build_hg_shaft(m):
        m.add_loft(
            [
                {"c": (0, 0, -0.74 * s), "rx": 0.024 * s, "ry": 0.024 * s, "n": 10},
                {"c": (0, 0,  0.00),     "rx": 0.030 * s, "ry": 0.030 * s, "n": 10},
                {"c": (0, 0,  0.96 * s), "rx": 0.026 * s, "ry": 0.026 * s, "n": 10},
            ],
            color=c_wood, ring_colors=[c_wood, c_hide_d], cap_bottom=True, cap_top=True, smooth=True,
        )

    def build_hg_spearhead(m):
        m.add_cone((0, 0, -0.74 * s), 0.028 * s, 0.006 * s, 0.11 * s, c_iron_d, 8, rot_euler=(math.radians(180), 0, 0))
        m.add_ring((0, 0, 0.94 * s), 0.036 * s, 0.014 * s, c_iron_d, 10, 6)
        # Broad wicked notched iron brute spearhead!
        m.add_diamond_blade(
            [
                (0, 0, 0.95 * s, 0.084 * s, 0.030 * s),
                (0, 0, 1.08 * s, 0.148 * s, 0.028 * s),
                (0, 0, 1.15 * s, 0.095 * s, 0.024 * s),  # Wicked battle notch!
                (0, 0, 1.25 * s, 0.125 * s, 0.022 * s),
                (0, 0, 1.44 * s, 0.038 * s, 0.012 * s),
            ],
            color_edge=c_iron_hi,
            color_spine=c_iron_d,
        )

    add_socket_attachment_to_mb(mb, arm_obj, "Weapon_R", build_hg_shaft)
    add_socket_attachment_to_mb(mb_metal, arm_obj, "Weapon_R", build_hg_spearhead)

    # Battered Iron-Rimmed Spiked Wooden Buckler on Shield_L (rim & spike facing OUTWARD-LEFT +X!)
    sh_b = arm_obj.data.bones["Shield_L"]
    sh_c = sh_b.head_local + Vector((0.055 * s, -0.02 * s, 0.02 * s))
    sh_rot = (0.0, 0.0, math.radians(78))
    sh_w = {"Shield_L": 1.0}
    rmat_sh = Euler(sh_rot, "XYZ").to_matrix()
    mb.add_shield(
        sh_c, width=0.46 * s, height=0.46 * s, thickness=0.036 * s,
        color_face=c_wood, color_rim=c_hide_d, color_boss=c_hide_d,
        style="round", weights=sh_w, rot_euler=sh_rot,
    )
    mb_metal.add_ring(
        sh_c + rmat_sh @ Vector((0.0, -0.022 * s, 0.0)),
        major_radius=0.225 * s, minor_radius=0.018 * s,
        color=c_iron, major_seg=12, minor_seg=6, weights=sh_w,
        rot_euler=(math.radians(90), 0.0, math.radians(78)),
    )
    mb_metal.add_lobe(sh_c + rmat_sh @ Vector((0.0, -0.044 * s, 0.0)), (0.078 * s, 0.044 * s, 0.078 * s), c_iron_d, sh_w, subdiv=1, rot_euler=sh_rot, smooth=True)
    mb_metal.add_cone(
        sh_c + rmat_sh @ Vector((0.0, -0.075 * s, 0.0)),
        0.034 * s, 0.004 * s, 0.105 * s, c_iron_hi, 6, sh_w,
        rot_euler=(math.radians(90), 0.0, math.radians(78)),
    )

    mb.finalize(make_hdos_material("HDOS_Hobgoblin", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Hobgoblin_Metal", pbr="metal"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_Hobgoblin_Eyes", pbr="emissive", emissive_hex="#FF4810", emissive_strength=1.25), arm_obj)

    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", hunch_pitch=18.0, heavy=True)
    out = NPC_OUT_DIR / "hobgoblin.glb"
    export_glb(out)
    return out


# ==============================================================================
# BUILDER REGISTRY, VALIDATION & QA PREVIEW RUNNER
# ==============================================================================
BUILDERS = {
    "cow":            build_cow_glb,
    "chicken":        build_chicken_glb,
    "sheep_woolly":   build_sheep_woolly_glb,
    "sheep_sheared":  build_sheep_sheared_glb,
    "duck":           build_duck_glb,
    "frog":           build_frog_glb,
    "giant_frog":     build_giant_frog_glb,
    "seagull":        build_seagull_glb,
    "bear":           build_bear_glb,
    "grizzly_bear":   build_grizzly_bear_glb,
    "wolf":           build_wolf_glb,
    "stray_dog":      build_stray_dog_glb,
    "unicorn":        build_unicorn_glb,
    "goblin":         build_goblin_glb,
    "goblin_lvl5":    build_goblin_lvl5_glb,
    "goblin_general": build_goblin_general_glb,
    "hobgoblin":      build_hobgoblin_glb,
}


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    p = argparse.ArgumentParser(description="Build & validate Wave 21 Wildlife & Goblinoid HDOS GLBs.")
    p.add_argument("--only", type=str, default="", help="Comma-separated list of model names to build.")
    p.add_argument("--qa-dir", type=str, default="", help="Optional directory to render Cycles QA previews into.")
    p.add_argument("--samples", type=int, default=16, help="Cycles samples for QA previews.")
    p.add_argument("--res", type=int, default=512, help="Square resolution for QA previews.")
    p.add_argument("--strict-tris", action="store_true", help="Fail if triangle count falls outside target min..max.")
    p.add_argument("--render-only", action="store_true", help="Skip building and only render QA previews of existing GLBs.")
    return p.parse_args(argv)


def render_studio_shot(
    glb_path,
    out_png,
    yaw_deg: float = 34.0,
    clip: str = "idle",
    frame: int = 0,
    res=(512, 512),
    samples: int = 16,
    water_plane: bool = False,
):
    """Orbiting sunlit Cycles QA renderer (works reliably with quaternion-rigged GLBs)."""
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
    bg.inputs["Strength"].default_value = 0.78

    bpy.ops.mesh.primitive_plane_add(size=24.0, location=(0, 0, 0))
    fl = bpy.context.active_object
    fl_mat = bpy.data.materials.new("StudioFloor")
    fl_mat.use_nodes = True
    bsdf = fl_mat.node_tree.nodes.get("Principled BSDF")
    if water_plane:
        bsdf.inputs["Base Color"].default_value = (0.14, 0.38, 0.52, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.18
        bsdf.inputs["Specular IOR Level"].default_value = 0.65
    else:
        bsdf.inputs["Base Color"].default_value = (0.28, 0.30, 0.27, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.90
    fl.data.materials.append(fl_mat)

    for nm, energy, col, rot in (
        ("KeySun", 3.4, (1.0, 0.95, 0.86), (48, -18, 32)),
        ("FillSun", 1.2, (0.76, 0.88, 1.0), (55, 22, -130)),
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
        act = bpy.data.actions.get(clip)
        if act is not None:
            if arm.animation_data is None:
                arm.animation_data_create()
            arm.animation_data.action = act
            sc.frame_set(frame)

    stats = validate_npc_glb(glb_path, expected_min_tris=1, allow_submerged=True, allow_float=True, min_joints=1)
    h = max(0.45, stats["boundsMeters"]["height"])
    w_m = max(0.45, stats["boundsMeters"]["width"])
    d_m = max(0.45, stats["boundsMeters"]["depth"])
    radius = max(h, w_m, d_m) * 1.38
    yr = math.radians(yaw_deg)

    cam_d = bpy.data.cameras.new("StudioCam")
    cam_d.lens = 45.0
    cam_o = bpy.data.objects.new("StudioCam", cam_d)
    sc.collection.objects.link(cam_o)
    sc.camera = cam_o
    cam_o.location = Vector((math.sin(yr) * radius * 1.55, -math.cos(yr) * radius * 1.55, h * 0.68))
    direction = Vector((0.0, 0.0, h * 0.46)) - cam_o.location
    cam_o.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    out_png = Path(out_png)
    out_png.parent.mkdir(parents=True, exist_ok=True)
    sc.render.filepath = str(out_png)
    bpy.ops.render.render(write_still=True)
    return out_png


def main():
    args = parse_args()
    targets = list(BUILDERS.keys())
    if args.only:
        req = [t.strip() for t in args.only.split(",") if t.strip()]
        unknown = [t for t in req if t not in BUILDERS]
        if unknown:
            raise SystemExit(f"Unknown model(s): {unknown}. Valid: {list(BUILDERS.keys())}")
        targets = req

    failures = []
    summaries = []
    for name in targets:
        meta = SPEC_META[name]
        glb_path = NPC_OUT_DIR / f"{name}.glb"
        if not args.render_only:
            glb_path = BUILDERS[name]()
        stats = validate_npc_glb(
            glb_path,
            expected_min_tris=meta["min_tris"] if args.strict_tris else 800,
            allow_submerged=meta["submerged"],
            allow_float=False,
            min_joints=6,
        )
        tris = stats["tris"]
        n_mats = len(stats["materials"])
        b = stats["boundsMeters"]
        tri_ok = meta["min_tris"] <= tris <= meta["max_tris"]
        mat_ok = n_mats <= 3
        duck_ok = True
        if name == "duck":
            # Verify duck hard rules: zero leg joints, minY in [-0.055, -0.025], maxY in [0.38, 0.46]
            leg_joints = [j for j in stats["joints"] if "leg" in j.lower() or "foot" in j.lower() or "shin" in j.lower()]
            duck_ok = (len(leg_joints) == 0) and (-0.055 <= b["minY"] <= -0.025) and (0.37 <= b["maxY"] <= 0.46)
            if not duck_ok:
                failures.append(f"duck hard-rule fail: leg_joints={leg_joints}, minY={b['minY']}, maxY={b['maxY']}")

        flag = "OK"
        if not tri_ok:
            flag = f"TRI_OUT({meta['min_tris']}..{meta['max_tris']})"
            if args.strict_tris:
                failures.append(f"{name}: tris={tris} outside [{meta['min_tris']}, {meta['max_tris']}]")
        if not mat_ok:
            flag = f"MAT_OUT({n_mats}>3)"
            failures.append(f"{name}: {n_mats} materials > 3")

        line = (
            f"[{flag:20s}] {name:15s} tris={tris:4d} ({meta['min_tris']}-{meta['max_tris']}) "
            f"mats={n_mats} joints={len(stats['joints']):2d} "
            f"W={b['width']:.2f} H={b['height']:.2f} D={b['depth']:.2f} "
            f"minY={b['minY']:+.3f} maxY={b['maxY']:+.3f}"
        )
        print(line, flush=True)
        summaries.append((name, stats))

        if args.qa_dir:
            qa_dir = Path(args.qa_dir)
            render_studio_shot(
                glb_path,
                qa_dir / f"{name}_front.png",
                yaw_deg=34.0,
                clip="idle",
                frame=0,
                res=(args.res, args.res),
                samples=args.samples,
                water_plane=(name == "duck"),
            )
            # Also render true side-profile / attack showcase views!
            if name in ("duck", "cow", "chicken", "sheep_woolly", "unicorn", "bear", "grizzly_bear", "wolf", "goblin_general", "hobgoblin"):
                is_rear = name in ("bear", "grizzly_bear", "unicorn")
                render_studio_shot(
                    glb_path,
                    qa_dir / f"{name}_side.png",
                    yaw_deg=82.0 if not is_rear else 48.0,
                    clip="attack" if is_rear else "idle",
                    frame=12 if is_rear else 0,
                    res=(args.res, args.res),
                    samples=args.samples,
                    water_plane=(name == "duck"),
                )

    print(f"\nBuilt & validated {len(summaries)}/{len(targets)} models.", flush=True)
    if failures:
        print("FAILURES:", flush=True)
        for f in failures:
            print("  -", f, flush=True)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
