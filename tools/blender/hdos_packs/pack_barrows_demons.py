#!/usr/bin/env python3
"""
Open OldRune (Wave 21 — HDOS Studio Edition)
Principal Sculptor Pack: Barrows Brothers, Demons, TzHaar, Abyssal Demon, Gargoyle & Imp.

Owns EXACTLY 15 rigged, animated HDOS GLB models in `public/assets/models/npcs/`:
  1.  barrows_brother.glb   (3,000-4,200 tris)
  2.  barrows_dharok.glb    (3,400-4,600 tris)
  3.  barrows_ahrim.glb     (3,200-4,400 tris)
  4.  barrows_karil.glb     (3,200-4,400 tris)
  5.  barrows_verac.glb     (3,400-4,600 tris)
  6.  barrows_torag.glb     (3,400-4,600 tris)
  7.  barrows_guthan.glb    (3,400-4,600 tris)
  8.  greater_demon.glb     (3,400-4,800 tris)
  9.  lesser_demon.glb      (2,800-4,000 tris)
  10. black_demon.glb       (3,600-5,000 tris)
  11. delrith.glb           (3,400-4,800 tris)
  12. tzhaar.glb            (3,000-4,200 tris)
  13. abyssal_demon.glb     (3,200-4,500 tris)
  14. gargoyle.glb          (3,200-4,400 tris)
  15. imp.glb               (2,000-3,000 tris)

Run:
  blender -b --python tools/blender/hdos_packs/pack_barrows_demons.py
  blender -b --python tools/blender/hdos_packs/pack_barrows_demons.py -- --only barrows_dharok,greater_demon
  blender -b --python tools/blender/hdos_packs/pack_barrows_demons.py -- --render-qa /tmp/w21_barrows_demons_qa
"""

import math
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
    reset_pose,
    shade_srgb,
    to_srgb,
    up_rot,
    validate_npc_glb,
)


# ==============================================================================
# ADVANCED HDOS STUDIO SCULPTING PRIMITIVES
# ==============================================================================
def add_curved_tube(
    mb: HdosMeshBuilder,
    pts_radii_weights,
    color,
    n_sides: int = 10,
    cap_start: bool = True,
    cap_end: bool = True,
    smooth: bool = True,
    ao_strength: float = 1.0,
    ring_colors=None,
    tip_color=None,
    sharp_tip: bool = False,
    flute_amp: float = 0.0,
    flute_freq: int = 6,
    rib_rings: float = 0.0,
):
    """Parallel-transport-frame curved tube with ZERO 90-deg twist artifacts."""
    n_pts = len(pts_radii_weights)
    if n_pts < 2:
        return []
    pts = [Vector(p[0]) for p in pts_radii_weights]
    tangents = []
    for i in range(n_pts):
        if i == 0:
            t = pts[1] - pts[0]
        elif i == n_pts - 1:
            t = pts[-1] - pts[-2]
        else:
            t1 = pts[i] - pts[i - 1]
            t2 = pts[i + 1] - pts[i]
            t1 = t1.normalized() if t1.length > 1e-6 else Vector((0, 0, 1))
            t2 = t2.normalized() if t2.length > 1e-6 else t1
            t = t1 + t2
        tangents.append(t.normalized() if t.length > 1e-6 else Vector((0, 0, 1)))

    t0 = tangents[0]
    ref = Vector((0.0, -1.0, 0.0)) if abs(t0.dot(Vector((0.0, -1.0, 0.0)))) < 0.85 else Vector((1.0, 0.0, 0.0))
    u = t0.cross(ref).normalized()
    v = t0.cross(u).normalized()
    frames = [(u, v)]
    for i in range(1, n_pts):
        ti = tangents[i]
        u_prev = frames[-1][0]
        u_next = u_prev - ti * u_prev.dot(ti)
        if u_next.length < 1e-5:
            alt = Vector((1.0, 0.0, 0.0)) if abs(ti.x) < 0.8 else Vector((0.0, 1.0, 0.0))
            u_next = ti.cross(alt).normalized()
        else:
            u_next.normalize()
        v_next = ti.cross(u_next).normalized()
        frames.append((u_next, v_next))

    c0 = to_srgb(color)
    c1 = to_srgb(tip_color) if tip_color is not None else c0
    n_seg = n_pts - 1
    if ring_colors is None and tip_color is not None:
        ring_colors = [lerp_srgb(c0, c1, i / max(1, n_seg)) for i in range(n_seg)]

    use_sharp = sharp_tip and n_pts >= 3
    body_count = n_pts - 1 if use_sharp else n_pts
    rings = []
    for i in range(body_count):
        pos, rx, ry, w = pts_radii_weights[i]
        c = Vector(pos)
        u_vec, v_vec = frames[i]
        rib_mul = 1.0 + (rib_rings if (i % 2 == 1) else -rib_rings * 0.5) if rib_rings > 0.0 else 1.0
        ring_pts = []
        for k in range(n_sides):
            a = (2.0 * math.pi * k / n_sides) + (math.pi / n_sides)
            fl = 1.0 + flute_amp * math.cos(a * flute_freq) if flute_amp != 0.0 else 1.0
            p = c + u_vec * (math.cos(a) * rx * fl * rib_mul) + v_vec * (math.sin(a) * ry * fl * rib_mul)
            ring_pts.append(p)
        rings.append((ring_pts, w))

    created, bm_rings = mb.add_loft(
        rings,
        color=c0,
        cap_bottom=cap_start,
        cap_top=(cap_end and not use_sharp),
        smooth=smooth,
        ao_strength=ao_strength,
        ring_colors=ring_colors[: max(0, body_count - 1)] if ring_colors else None,
    )
    if use_sharp and bm_rings:
        tip_pos, _, _, tip_w = pts_radii_weights[-1]
        apex = mb._add_vert(tip_pos, tip_w)
        last_ring = bm_rings[-1]
        for k in range(len(last_ring)):
            nk = (k + 1) % len(last_ring)
            f = mb._add_face([last_ring[k], last_ring[nk], apex], c1, ao_strength, smooth)
            if f:
                created.append(f)
        mid_c = sum(pts, Vector()) / len(pts)
        mb._ensure_outward(created, mid_c)
    return created


def add_ribbed_horn(
    mb: HdosMeshBuilder,
    pts_radii,
    color_base,
    color_tip,
    weights,
    n_sides: int = 10,
    flute_amp: float = 0.07,
    flute_freq: int = 5,
    rib_rings: float = 0.06,
    smooth: bool = True,
):
    """Curved, ribbed & fluted battle/demon horn closing smoothly to a sharp apex."""
    prw = []
    for item in pts_radii:
        if len(item) == 2:
            prw.append((item[0], item[1], item[1], weights))
        elif len(item) == 3:
            prw.append((item[0], item[1], item[2], weights))
        else:
            prw.append(item)
    return add_curved_tube(
        mb,
        prw,
        color=color_base,
        tip_color=color_tip,
        n_sides=n_sides,
        cap_start=True,
        cap_end=False,
        sharp_tip=True,
        smooth=smooth,
        flute_amp=flute_amp,
        flute_freq=flute_freq,
        rib_rings=rib_rings,
    )


def add_convex_pauldron(
    mb: HdosMeshBuilder,
    side: float,
    origin,
    s: float,
    color,
    trim_color,
    weights,
    tiers: int = 3,
    spikes: int = 0,
    size_mult: float = 1.0,
    boxy: bool = False,
):
    """
    True CONVEX arched gothic medieval pauldron wrapping smoothly OVER & DOWN
    around the deltoid shoulder (never concave/scooped!). Includes overlapping
    lames, raised outer bevel trim, rivets & optional war-spikes.
    """
    ox, oy, oz = origin
    sm = size_mult * s
    if boxy:
        # Torag-style massive fortress beveled layered shoulder bastion!
        for t in range(tiers):
            w = (0.19 - 0.020 * t) * sm
            d = (0.23 - 0.015 * t) * sm
            h = 0.090 * sm
            px = ox + side * (0.015 + 0.026 * t) * sm
            pz = oz + (0.048 - 0.074 * t) * sm
            tilt = side * math.radians(16 + 10 * t)
            mb.add_box(
                (px, oy, pz), (w, d, h),
                color=color if t == 0 else shade_srgb(color, 0.90),
                bevel=0.016 * sm, weights=weights, rot_euler=(0.0, tilt, 0.0), smooth=False,
            )
            mb.add_box(
                (px + side * 0.012 * sm, oy, pz - h * 0.44), (w * 1.06, d * 1.05, 0.022 * sm),
                color=trim_color, bevel=0.005 * sm, weights=weights, rot_euler=(0.0, tilt, 0.0), smooth=False,
            )
        return

    # True convex domed medieval pauldron shell wrapping smoothly down over the deltoid!
    # Main upper shoulder dome (flattened hemisphere cap tilted outward over shoulder)
    dome_c = Vector((ox + side * 0.015 * sm, oy, oz + 0.012 * sm))
    n_arc = 7   # front-to-back arch over shoulder
    n_lat = 4   # inner collar -> crest -> outer lip
    shell_out = []
    shell_in = []
    thick = 0.022 * sm
    rx_shell = 0.125 * sm
    ry_shell = 0.135 * sm
    rz_shell = 0.115 * sm
    for j in range(n_lat):
        # phi from top-inner (+15 deg) over crown to outer lower skirt (-105 deg)
        t_j = j / (n_lat - 1)
        phi = math.radians(22.0 + t_j * 82.0)  # angle down from +Z toward outer side
        r_out_rad = math.sin(phi)
        z_off = math.cos(phi) * rz_shell
        row_o, row_i = [], []
        for i in range(n_arc):
            u = (i / (n_arc - 1)) * 2.0 - 1.0  # -1 front, +1 back
            theta = u * math.radians(78.0)
            lx = side * (r_out_rad * math.cos(theta) * rx_shell + 0.010 * sm)
            ly = math.sin(theta) * ry_shell * (0.65 + 0.42 * r_out_rad)
            lz = z_off - 0.022 * sm * (u * u) * t_j
            nrm = Vector((side * math.cos(theta) * math.sin(phi), math.sin(theta) * 0.75, math.cos(phi))).normalized()
            p_base = dome_c + Vector((lx, ly, lz))
            row_o.append(mb._add_vert(p_base + nrm * (thick * 0.5), weights))
            row_i.append(mb._add_vert(p_base - nrm * (thick * 0.5), weights))
        shell_out.append(row_o)
        shell_in.append(row_i)

    c_main = to_srgb(color)
    c_in = shade_srgb(c_main, 0.62)
    c_trim = to_srgb(trim_color)
    faces = []
    for j in range(n_lat - 1):
        for i in range(n_arc - 1):
            is_rim = (j == n_lat - 2 or i == 0 or i == n_arc - 2)
            col_f = c_trim if is_rim else c_main
            f1 = mb._add_face([shell_out[j][i], shell_out[j][i + 1], shell_out[j + 1][i + 1], shell_out[j + 1][i]], col_f, 1.0, False)
            f2 = mb._add_face([shell_in[j][i + 1], shell_in[j][i], shell_in[j + 1][i], shell_in[j + 1][i + 1]], c_in, 1.0, False)
            if f1:
                faces.append(f1)
            if f2:
                faces.append(f2)
    # Close perimeter edges of convex pauldron shell
    for i in range(n_arc - 1):
        f_top = mb._add_face([shell_in[0][i], shell_in[0][i + 1], shell_out[0][i + 1], shell_out[0][i]], c_trim, 1.0, False)
        f_bot = mb._add_face([shell_out[-1][i], shell_out[-1][i + 1], shell_in[-1][i + 1], shell_in[-1][i]], c_trim, 1.0, False)
        if f_top:
            faces.append(f_top)
        if f_bot:
            faces.append(f_bot)
    for j in range(n_lat - 1):
        f_fr = mb._add_face([shell_in[j][0], shell_out[j][0], shell_out[j + 1][0], shell_in[j + 1][0]], c_trim, 1.0, False)
        f_bk = mb._add_face([shell_out[j][-1], shell_in[j][-1], shell_in[j + 1][-1], shell_out[j + 1][-1]], c_trim, 1.0, False)
        if f_fr:
            faces.append(f_fr)
        if f_bk:
            faces.append(f_bk)
    mb._ensure_outward(faces, dome_c + Vector((-side * 0.03 * sm, 0.0, -0.04 * sm)))

    # Additional lower overlapping lames stepping neatly down the upper arm
    for t in range(1, tiers):
        pz = oz - (0.025 + 0.062 * t) * sm
        px = ox + side * (0.042 + 0.010 * t) * sm
        mb.add_loft([
            {"c": (px, oy, pz + 0.036 * sm), "rx": (0.088 - 0.008 * t) * sm, "ry": (0.096 - 0.008 * t) * sm, "n": 10, "w": weights},
            {"c": (px + side * 0.008 * sm, oy, pz - 0.024 * sm), "rx": (0.098 - 0.008 * t) * sm, "ry": (0.104 - 0.008 * t) * sm, "n": 10, "w": weights},
        ], color=shade_srgb(color, 0.90) if t % 2 == 1 else trim_color, cap_bottom=True, cap_top=True, smooth=False)

    # Raised center ridge / rivets & optional dramatic war-spikes
    if spikes > 0:
        for i in range(spikes):
            u = (i / max(1, spikes - 1)) * 2.0 - 1.0 if spikes > 1 else 0.0
            sp_base = (ox + side * (0.068 + 0.012 * (1.0 - abs(u))) * sm, oy + u * 0.072 * sm, oz + (0.085 - 0.015 * abs(u)) * sm)
            sp_rot = (u * math.radians(-26), side * math.radians(30), 0.0)
            mb.add_cone(
                sp_base,
                radius_bottom=0.022 * sm, radius_top=0.0, height=(0.125 - 0.018 * abs(u)) * sm,
                color=trim_color, top_color=shade_srgb(trim_color, 1.25), n_sides=6,
                weights=weights, rot_euler=sp_rot, smooth=False,
            )


def add_tattered_cloak(
    mb: HdosMeshBuilder,
    origin,
    length: float,
    width_top: float,
    width_bot: float,
    color,
    inner_color,
    trim_color,
    w_top,
    w_mid,
    w_hem,
    thickness: float = 0.022,
    flare_back: float = 0.13,
    tattered: bool = True,
    ao_strength: float = 0.85,
):
    """Multi-column draped burial cloak with scalloped tattered bottom edge."""
    ox, oy, oz = origin
    c_out = to_srgb(color)
    c_in = to_srgb(inner_color) if inner_color is not None else shade_srgb(c_out, 0.68)
    c_trim = to_srgb(trim_color) if trim_color is not None else shade_srgb(c_out, 0.80)

    rows = 7
    cols = 8
    grid_f = []
    grid_b = []
    for r in range(rows):
        t = r / (rows - 1)
        hw = width_top + (width_bot - width_top) * (t ** 0.82)
        y_base = oy + flare_back * (t ** 1.15)
        w = w_top if t <= 0.28 else (w_mid if t <= 0.64 else w_hem)
        rf, rb = [], []
        for k in range(cols):
            u = (k / (cols - 1)) * 2.0 - 1.0
            x = ox + u * hw
            pleat = 0.015 * math.cos(u * math.pi * 2.5) * (t ** 0.7)
            tatter_z = ((0.070 if (k % 2 == 1) else -0.020) * length * 0.45) if (tattered and r == rows - 1) else 0.0
            z = oz - length * t + tatter_z
            y_arch = y_base - 0.026 * (u * u) + pleat
            rf.append(mb._add_vert((x, y_arch + thickness * 0.5, z), w))
            rb.append(mb._add_vert((x, y_arch - thickness * 0.5, z), w))
        grid_f.append(rf)
        grid_b.append(rb)

    faces = []
    for r in range(rows - 1):
        for k in range(cols - 1):
            is_edge = (k == 0 or k == cols - 2 or r == rows - 2)
            col_o = c_trim if is_edge else c_out
            f1 = mb._add_face([grid_f[r][k], grid_f[r][k + 1], grid_f[r + 1][k + 1], grid_f[r + 1][k]], col_o, ao_strength, True)
            f2 = mb._add_face([grid_b[r][k + 1], grid_b[r][k], grid_b[r + 1][k], grid_b[r + 1][k + 1]], c_in, ao_strength, True)
            if f1:
                faces.append(f1)
            if f2:
                faces.append(f2)
    for k in range(cols - 1):
        ft = mb._add_face([grid_b[0][k], grid_b[0][k + 1], grid_f[0][k + 1], grid_f[0][k]], c_out, ao_strength, False)
        fb = mb._add_face([grid_f[-1][k], grid_f[-1][k + 1], grid_b[-1][k + 1], grid_b[-1][k]], c_trim, ao_strength, False)
        if ft:
            faces.append(ft)
        if fb:
            faces.append(fb)
    for r in range(rows - 1):
        fl = mb._add_face([grid_b[r][0], grid_f[r][0], grid_f[r + 1][0], grid_b[r + 1][0]], c_trim, ao_strength, False)
        fr = mb._add_face([grid_f[r][-1], grid_b[r][-1], grid_b[r + 1][-1], grid_f[r + 1][-1]], c_trim, ao_strength, False)
        if fl:
            faces.append(fl)
        if fr:
            faces.append(fr)
    mb._ensure_outward(faces, Vector((ox, oy + flare_back * 0.4, oz - length * 0.5)))
    return faces


def add_bat_wing(
    mb_bone: HdosMeshBuilder,
    mb_mem: HdosMeshBuilder,
    side: float,
    origin,
    s: float,
    span: float,
    chord: float,
    bone_color,
    mem_color,
    mem_back_color,
    w_chest,
    w_upper,
    w_tip,
    folded: bool = False,
    stone: bool = False,
):
    """Articulated bat/demon/gothic-stone wing with sculpted arm spar, wrist claw, finger ribs & veined membranes."""
    o = Vector(origin)
    sp = span * s
    ch = chord * s
    smooth_flag = not stone
    n_arm = 8 if stone else 10
    n_rib = 6 if stone else 8

    if folded:
        p_sh = o
        p_el = o + Vector((side * sp * 0.34, ch * 0.24,  sp * 0.32))
        p_wr = o + Vector((side * sp * 0.62, ch * 0.34,  sp * 0.48))
        p_tp = o + Vector((side * sp * 0.94, ch * 0.44,  sp * 0.16))
        p_f1 = o + Vector((side * sp * 0.80, ch * 0.42, -ch * 0.44))
        p_f2 = o + Vector((side * sp * 0.54, ch * 0.36, -ch * 0.50))
        p_f3 = o + Vector((side * sp * 0.28, ch * 0.28, -ch * 0.46))
        p_bd = o + Vector((side * sp * 0.04, ch * 0.14, -ch * 0.42))
    else:
        p_sh = o
        p_el = o + Vector((side * sp * 0.34, ch * 0.20,  sp * 0.26))
        p_wr = o + Vector((side * sp * 0.66, ch * 0.24,  sp * 0.48))
        p_tp = o + Vector((side * sp * 1.06, ch * 0.36,  sp * 0.24))
        p_f1 = o + Vector((side * sp * 0.88, ch * 0.34, -ch * 0.32))
        p_f2 = o + Vector((side * sp * 0.58, ch * 0.28, -ch * 0.46))
        p_f3 = o + Vector((side * sp * 0.30, ch * 0.20, -ch * 0.44))
        p_bd = o + Vector((side * sp * 0.02, ch * 0.08, -ch * 0.36))

    p_sc1 = (p_f1 + p_tp) * 0.5 + Vector((-side * sp * 0.04, -ch * 0.03, ch * 0.12))
    p_sc2 = (p_f1 + p_f2) * 0.5 + Vector((0.0, -ch * 0.03, ch * 0.15))
    p_sc3 = (p_f2 + p_f3) * 0.5 + Vector((0.0, -ch * 0.02, ch * 0.14))
    p_sc4 = (p_f3 + p_bd) * 0.5 + Vector((0.0, -ch * 0.02, ch * 0.12))

    w_mid = {**{k: v * 0.5 for k, v in w_upper.items()}, **{k: v * 0.5 for k, v in w_tip.items()}}
    w_sh = {**{k: v * 0.45 for k, v in w_chest.items()}, **{k: v * 0.55 for k, v in w_upper.items()}}

    r0 = max(0.026 * s, sp * 0.036)
    add_curved_tube(
        mb_bone,
        [
            (p_sh, r0 * 1.38, r0 * 1.28, w_sh),
            ((p_sh + p_el) * 0.5, r0 * 1.15, r0 * 1.10, w_upper),
            (p_el, r0 * 1.05, r0 * 1.00, w_upper),
            (p_wr, r0 * 0.90, r0 * 0.85, w_mid),
            ((p_wr + p_tp) * 0.5, r0 * 0.58, r0 * 0.54, w_tip),
            (p_tp, r0 * 0.26, r0 * 0.26, w_tip),
        ],
        color=bone_color, n_sides=n_arm, smooth=smooth_flag,
    )
    # Wrist joint boss + curved spiked wing thumb-claw hook + secondary claw spur
    mb_bone.add_lobe(p_wr, (r0 * 1.30, r0 * 1.20, r0 * 1.30), shade_srgb(bone_color, 1.14), w_mid, subdiv=2 if not stone else 1, smooth=smooth_flag)
    p_claw_mid = p_wr + Vector((side * sp * 0.04, -ch * 0.10, sp * 0.14))
    p_claw_tip = p_wr + Vector((side * sp * 0.02, -ch * 0.22, sp * 0.22))
    add_ribbed_horn(
        mb_bone, [(p_wr, r0 * 0.54), (p_claw_mid, r0 * 0.34), (p_claw_tip, 0.004 * s)],
        color_base=bone_color, color_tip=shade_srgb(bone_color, 1.30), weights=w_mid, n_sides=6, flute_amp=0.0, rib_rings=0.0, smooth=smooth_flag,
    )
    # Radiating phalange finger ribs & raised membrane cross-veins
    for rib_origin, rib_end, rw0, rw1 in (
        (p_wr, p_f1, w_mid, w_tip),
        (p_wr, p_f2, w_mid, w_upper),
        (p_el, p_f3, w_upper, w_upper),
    ):
        rib_mid = (rib_origin + rib_end) * 0.5 + Vector((0.0, -ch * 0.04, ch * 0.04))
        add_curved_tube(
            mb_bone,
            [
                (rib_origin, r0 * 0.50, r0 * 0.45, rw0),
                (rib_mid, r0 * 0.34, r0 * 0.30, rw1),
                (rib_end, r0 * 0.12, r0 * 0.12, rw1),
            ],
            color=bone_color, n_sides=n_rib, smooth=smooth_flag,
        )
    # Sculpted vein / stone-rib crossbars across membranes
    for va, vb, vw in (
        ((p_el + p_wr) * 0.5, (p_f2 + p_f3) * 0.5, w_upper),
        ((p_wr + p_tp) * 0.5, (p_f1 + p_f2) * 0.5, w_tip),
    ):
        add_curved_tube(
            mb_mem, [(va, r0 * 0.24, r0 * 0.20, vw), (vb, r0 * 0.14, r0 * 0.14, vw)],
            color=shade_srgb(mem_color, 1.25), n_sides=5, smooth=smooth_flag,
        )

    nh = Vector((0.0, -0.88, -0.35)).normalized()
    thick = max(0.015 * s, (0.028 if stone else 0.017) * s)
    panels = [
        [(p_sh, w_sh), (p_el, w_upper), (p_sc4, w_sh), (p_bd, w_chest)],
        [(p_el, w_upper), (p_f3, w_upper), (p_sc4, w_sh)],
        [(p_el, w_upper), (p_wr, w_mid), (p_sc3, w_upper), (p_f3, w_upper)],
        [(p_wr, w_mid), (p_f2, w_upper), (p_sc3, w_upper)],
        [(p_wr, w_mid), (p_f1, w_tip), (p_sc2, w_mid), (p_f2, w_upper)],
        [(p_wr, w_mid), (p_tp, w_tip), (p_sc1, w_tip), (p_f1, w_tip)],
    ]
    for panel in panels:
        mb_mem.add_thick_sheet(
            panel, thickness=thick, normal_hint=nh,
            color_front=mem_color, color_back=mem_back_color,
            smooth=smooth_flag, ao_strength=0.85,
        )


def add_barbed_tail(
    mb_skin: HdosMeshBuilder,
    mb_tip: HdosMeshBuilder,
    root_pt,
    s: float,
    color_skin,
    color_tip,
    w_pelvis,
    w_t1,
    w_t2,
    w_t3,
    length_mult: float = 1.0,
    thick_mult: float = 1.0,
    style: str = "spade",
):
    """Sinuous segmented demonic tail with dorsal spine notches and beveled spade/fork/mace/crescent tip."""
    rx, ry, rz = root_pt
    lm = length_mult * s
    tm = thick_mult * s
    pts = [
        ((rx, ry + 0.00 * lm, rz + 0.00 * lm), 0.058 * tm, 0.056 * tm, {**{k: v * 0.35 for k, v in w_pelvis.items()}, **{k: v * 0.65 for k, v in w_t1.items()}}),
        ((rx, ry + 0.18 * lm, rz - 0.08 * lm), 0.046 * tm, 0.046 * tm, w_t1),
        ((rx, ry + 0.36 * lm, rz - 0.11 * lm), 0.038 * tm, 0.038 * tm, {**{k: v * 0.5 for k, v in w_t1.items()}, **{k: v * 0.5 for k, v in w_t2.items()}}),
        ((rx, ry + 0.54 * lm, rz - 0.04 * lm), 0.031 * tm, 0.031 * tm, w_t2),
        ((rx, ry + 0.68 * lm, rz + 0.08 * lm), 0.025 * tm, 0.025 * tm, {**{k: v * 0.4 for k, v in w_t2.items()}, **{k: v * 0.6 for k, v in w_t3.items()}}),
        ((rx, ry + 0.80 * lm, rz + 0.22 * lm), 0.018 * tm, 0.018 * tm, w_t3),
        ((rx, ry + 0.90 * lm, rz + 0.34 * lm), 0.013 * tm, 0.013 * tm, w_t3),
    ]
    add_curved_tube(
        mb_skin, pts, color=color_skin, tip_color=shade_srgb(color_skin, 0.78),
        n_sides=10, smooth=True,
    )
    for idx, wb in ((1, w_t1), (2, w_t1), (3, w_t2), (4, w_t2), (5, w_t3)):
        p = Vector(pts[idx][0])
        mb_tip.add_cone(
            p + Vector((0, 0.01 * tm, 0.028 * tm)),
            radius_bottom=0.015 * tm, radius_top=0.0, height=0.056 * tm,
            color=color_tip, n_sides=5, weights=wb, rot_euler=(math.radians(38), 0.0, 0.0), smooth=False,
        )
    tip_base = Vector(pts[-1][0])
    if style == "forked":
        for sx in (-1.0, 1.0):
            add_ribbed_horn(
                mb_tip,
                [
                    (tip_base, 0.024 * tm),
                    (tip_base + Vector((sx * 0.068 * lm, 0.07 * lm, 0.07 * lm)), 0.014 * tm),
                    (tip_base + Vector((sx * 0.095 * lm, 0.14 * lm, 0.15 * lm)), 0.003 * tm),
                ],
                color_base=color_tip, color_tip=shade_srgb(color_tip, 1.3), weights=w_t3, n_sides=6, flute_amp=0.0, rib_rings=0.0, smooth=False,
            )
    elif style == "mace":
        mb_tip.add_lobe(tip_base + Vector((0, 0.04 * lm, 0.04 * lm)), (0.048 * tm, 0.056 * tm, 0.048 * tm), color_tip, w_t3, subdiv=2, smooth=False)
        for ang_x, ang_y in ((42, 0), (42, 55), (42, -55), (10, 0), (80, 0), (42, 115), (42, -115)):
            mb_tip.add_cone(
                tip_base + Vector((0, 0.04 * lm, 0.04 * lm)),
                radius_bottom=0.020 * tm, radius_top=0.0, height=0.125 * tm,
                color=shade_srgb(color_tip, 1.25), n_sides=5, weights=w_t3,
                rot_euler=(math.radians(ang_x), math.radians(ang_y), 0.0), smooth=False,
            )
    elif style == "crescent":
        for sx in (-1.0, 1.0):
            add_ribbed_horn(
                mb_tip,
                [
                    (tip_base, 0.024 * tm),
                    (tip_base + Vector((sx * 0.088 * lm, 0.05 * lm, 0.07 * lm)), 0.016 * tm),
                    (tip_base + Vector((sx * 0.052 * lm, 0.17 * lm, 0.19 * lm)), 0.003 * tm),
                ],
                color_base=color_tip, color_tip=shade_srgb(color_tip, 1.35), weights=w_t3, n_sides=6, flute_amp=0.0, rib_rings=0.0, smooth=False,
            )
    else:
        p0 = tip_base
        p_l = tip_base + Vector(( 0.095 * tm, 0.03 * lm, 0.02 * lm))
        p_r = tip_base + Vector((-0.095 * tm, 0.03 * lm, 0.02 * lm))
        p_apex = tip_base + Vector((0.0, 0.18 * lm, 0.19 * lm))
        mb_tip.add_thick_sheet(
            [(p0, w_t3), (p_l, w_t3), (p_apex, w_t3), (p_r, w_t3)],
            thickness=0.028 * tm, normal_hint=(0.0, -0.7, 0.7),
            color_front=color_tip, color_back=shade_srgb(color_tip, 0.78), smooth=False,
        )


def add_clawed_hand(
    mb_hand: HdosMeshBuilder,
    mb_claw: HdosMeshBuilder,
    hand_pos,
    side: float,
    s: float,
    hand_color,
    claw_color,
    w_hand,
    n_claws: int = 4,
    claw_len: float = 0.11,
    palm_r: float = 0.068,
    smooth_claws: bool = True,
):
    """Sculpted demonic/beast palm with curled thumb and curved tapered razor talons."""
    hx, hy, hz = hand_pos
    pr = palm_r * s
    mb_hand.add_lobe((hx, hy, hz), (pr * 0.94, pr * 1.08, pr * 1.15), hand_color, w_hand, subdiv=2, smooth=True)
    mb_hand.add_box(
        (hx, hy - pr * 0.45, hz - pr * 0.55), (pr * 1.55, pr * 0.75, pr * 0.52),
        color=shade_srgb(hand_color, 0.90), bevel=pr * 0.14, weights=w_hand, smooth=True,
    )
    for i in range(n_claws):
        u = (i / max(1, n_claws - 1)) * 2.0 - 1.0 if n_claws > 1 else 0.0
        cx = hx + u * pr * 0.55
        cy = hy - pr * 0.52 + abs(u) * pr * 0.18
        cz = hz - pr * 0.65
        cl = claw_len * s * (1.06 - 0.16 * abs(u))
        add_ribbed_horn(
            mb_claw,
            [
                ((cx, cy, cz), pr * 0.23),
                ((cx + u * 0.010 * s, cy - cl * 0.44, cz - cl * 0.58), pr * 0.14),
                ((cx + u * 0.008 * s, cy - cl * 0.22, cz - cl * 1.02), 0.003 * s),
            ],
            color_base=claw_color, color_tip=shade_srgb(claw_color, 1.32), weights=w_hand,
            n_sides=6, flute_amp=0.0, rib_rings=0.0, smooth=smooth_claws,
        )
    tx = hx - side * pr * 0.72
    ty = hy - pr * 0.48
    tz = hz - pr * 0.12
    add_ribbed_horn(
        mb_claw,
        [
            ((tx, ty, tz), pr * 0.24),
            ((tx - side * 0.025 * s, ty - claw_len * 0.36 * s, tz - claw_len * 0.34 * s), pr * 0.14),
            ((tx - side * 0.010 * s, ty - claw_len * 0.52 * s, tz - claw_len * 0.62 * s), 0.003 * s),
        ],
        color_base=claw_color, color_tip=shade_srgb(claw_color, 1.32), weights=w_hand,
        n_sides=6, flute_amp=0.0, rib_rings=0.0, smooth=smooth_claws,
    )


def add_cloven_hoof(
    mb_hoof: HdosMeshBuilder,
    center_x: float,
    s: float,
    leg_r: float,
    color_hoof,
    w_foot,
    z_ankle: float,
):
    """Split demonic cloven hoof grounded at EXACT Z = 0.000."""
    hw = 0.070 * leg_r * s
    hl = 0.170 * s
    hz = max(0.08 * s, z_ankle * 0.92)
    mb_hoof.add_loft([
        {"c": (center_x, 0.015 * s, hz * 0.72), "rx": hw * 0.95, "ry": hw * 1.05, "n": 10, "w": w_foot},
        {"c": (center_x, 0.018 * s, hz * 1.18), "rx": hw * 0.85, "ry": hw * 0.92, "n": 10, "w": w_foot},
    ], color=shade_srgb(color_hoof, 0.86), cap_bottom=True, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        tx = center_x + sx * hw * 0.52
        tw = hw * 0.46
        mb_hoof.add_loft([
            ([
                (tx - tw,       0.060 * s, 0.000),
                (tx + tw,       0.060 * s, 0.000),
                (tx + tw * 0.95, -hl * 0.52, 0.000),
                (tx + tw * 0.35, -hl,        0.000),
                (tx - tw * 0.35, -hl,        0.000),
                (tx - tw * 0.95, -hl * 0.52, 0.000),
            ], w_foot),
            ([
                (tx - tw * 0.85,  0.052 * s, hz * 0.82),
                (tx + tw * 0.85,  0.052 * s, hz * 0.82),
                (tx + tw * 0.78, -hl * 0.34, hz * 0.64),
                (tx + tw * 0.25, -hl * 0.74, hz * 0.34),
                (tx - tw * 0.25, -hl * 0.74, hz * 0.34),
                (tx - tw * 0.78, -hl * 0.34, hz * 0.64),
            ], w_foot),
        ], color=color_hoof, cap_bottom=True, cap_top=True, smooth=False)
    mb_hoof.add_cone(
        (center_x, 0.068 * s, hz * 0.78),
        radius_bottom=0.022 * leg_r * s, radius_top=0.0, height=0.072 * s,
        color=shade_srgb(color_hoof, 1.15), n_sides=6, weights=w_foot,
        rot_euler=(math.radians(132), 0.0, 0.0), smooth=False,
    )


# ==============================================================================
# SHARED BARROWS BROTHER UNDEAD KNIGHT / MAGE / RANGER ANATOMICAL BASE
# ==============================================================================
def build_barrows_base_body(
    mb_body: HdosMeshBuilder,
    mb_plate: HdosMeshBuilder,
    s: float = 1.08,
    shoulder_w: float = 0.24,
    hip_x: float = 0.108,
    chest_w: float = 0.25,
    waist_w: float = 0.155,
    hip_w: float = 0.175,
    arm_r: float = 1.12,
    leg_r: float = 1.12,
    skin_col: str = "#7EA296",
    under_col: str = "#2A322C",
    plate_col: str = "#4D574C",
    plate_hi: str = "#6B7869",
    plate_d: str = "#2F362E",
    bare_chest: bool = False,
    bare_right_arm: bool = False,
    armored_legs: bool = True,
    armored_arms: bool = True,
    robe_sleeves: bool = False,
    barrel_belly: bool = False,
    hunch_y: float = 0.0,
):
    """High-craft HDOS Barrows wight anatomical base grounded flush at Z = 0.000."""
    sw = shoulder_w * s
    hx = hip_x * s
    hy = hunch_y * s

    z_hip = 0.86 * s
    z_knee = 0.46 * s
    z_ankle = 0.10 * s
    z_spine = z_hip + 0.16 * s
    z_chest = z_spine + 0.20 * s
    z_neck = z_chest + 0.22 * s
    z_head0 = z_neck + 0.07 * s
    z_sh = z_neck - 0.04 * s
    z_elb = z_sh - 0.27 * s
    z_wri = z_elb - 0.25 * s
    z_hand = z_wri - 0.10 * s

    # Undead neck & recessed inner skull/face core
    mb_body.add_loft([
        {"c": (0, hy, z_neck - 0.03 * s),  "rx": 0.070 * s, "ry": 0.066 * s, "n": 12, "w": {"Chest": 0.5, "Neck": 0.5}},
        {"c": (0, hy, z_head0 + 0.03 * s), "rx": 0.056 * s, "ry": 0.056 * s, "n": 12, "w": {"Neck": 0.4, "Head": 0.6}},
    ], color=skin_col, cap_bottom=True, cap_top=True, smooth=True)

    hw = {"Head": 1.0}
    mb_body.add_loft([
        {"c": (0, hy - 0.022 * s, z_head0),          "rx": 0.048 * s, "ry": 0.058 * s, "n": 12, "w": hw},
        {"c": (0, hy - 0.010 * s, z_head0 + 0.07 * s), "rx": 0.076 * s, "ry": 0.088 * s, "n": 12, "w": hw},
        {"c": (0, hy - 0.004 * s, z_head0 + 0.15 * s), "rx": 0.082 * s, "ry": 0.094 * s, "n": 12, "w": hw},
        {"c": (0, hy + 0.004 * s, z_head0 + 0.22 * s), "rx": 0.056 * s, "ry": 0.066 * s, "n": 12, "w": hw},
    ], color=shade_srgb(skin_col, 0.45), cap_bottom=True, cap_top=True, smooth=True)

    # Torso core
    t_col = skin_col if bare_chest else under_col
    belly_fx = 1.24 if barrel_belly else 1.0
    belly_fy = 1.32 if barrel_belly else 1.02
    mb_body.add_loft([
        {"c": (0, 0.0, z_hip - 0.04 * s),            "rx": hip_w * s,              "ry": 0.112 * s, "n": 16, "w": {"Pelvis": 0.85, "Spine": 0.15}},
        {"c": (0, -0.006 * s, z_spine),              "rx": waist_w * belly_fx * s, "ry": 0.108 * belly_fy * s, "n": 16, "w": {"Pelvis": 0.25, "Spine": 0.75}, "front_y": 1.18 if barrel_belly else 1.04},
        {"c": (0, hy * 0.5 - 0.006 * s, z_chest),    "rx": chest_w * 0.94 * s,     "ry": 0.130 * (1.12 if barrel_belly else 1.0) * s, "n": 16, "w": {"Spine": 0.25, "Chest": 0.75}, "keel_front": 0.018 * s},
        {"c": (0, hy - 0.004 * s, z_neck - 0.07 * s), "rx": chest_w * s,           "ry": 0.134 * s, "n": 16, "w": {"Chest": 1.0}, "keel_front": 0.020 * s},
        {"c": (0, hy + 0.002 * s, z_neck),           "rx": chest_w * 0.68 * s,     "ry": 0.095 * s, "n": 16, "w": {"Chest": 0.85, "Neck": 0.15}},
    ], color=t_col, cap_bottom=True, cap_top=True, smooth=True)

    if bare_chest:
        # Sculpted pallid spectral wight pecs, clavicles & abs (Verac)
        for sx in (-1.0, 1.0):
            mb_body.add_lobe(
                (sx * 0.098 * s, hy - 0.112 * s, z_chest + 0.085 * s),
                (0.094 * s, 0.050 * s, 0.068 * s), shade_srgb(skin_col, 1.08),
                {"Chest": 1.0}, subdiv=2, smooth=True,
            )
            for rz_off, rad_x in ((0.01, 0.044), (-0.06, 0.040), (-0.125, 0.036)):
                mb_body.add_lobe(
                    (sx * 0.044 * s, -0.100 * s, z_spine + (0.11 + rz_off) * s),
                    (rad_x * s, 0.025 * s, 0.029 * s), shade_srgb(skin_col, 0.96),
                    {"Spine": 0.8, "Chest": 0.2} if rz_off > -0.08 else {"Spine": 0.6, "Pelvis": 0.4},
                    subdiv=1, smooth=True,
                )

    # Arms, gauntlets / bell-sleeves & hands
    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh_b, ua_b, fa_b, ha_b = f"Shoulder_{side}", f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        is_bare_arm = bare_right_arm and side == "R"
        arm_col = skin_col if is_bare_arm else under_col
        mb_body.add_lobe(
            (sx * (sw - 0.01 * s), hy, z_sh - 0.015 * s),
            (0.072 * arm_r * s, 0.070 * arm_r * s, 0.068 * arm_r * s),
            arm_col, {"Chest": 0.4, sh_b: 0.3, ua_b: 0.3}, subdiv=2, smooth=True,
        )
        if robe_sleeves:
            mb_body.add_limb([
                ((sx * (sw - 0.01 * s), hy, z_sh - 0.01 * s),                    0.074 * arm_r * s, 0.072 * arm_r * s, {"Chest": 0.4, sh_b: 0.6}),
                ((sx * (sw + 0.018 * s), hy + 0.01 * s, (z_sh + z_elb) * 0.5),   0.076 * arm_r * s, 0.076 * arm_r * s, {ua_b: 1.0}),
                ((sx * (sw + 0.026 * s), hy + 0.015 * s, z_elb),                 0.086 * arm_r * s, 0.092 * arm_r * s, {ua_b: 0.45, fa_b: 0.55}),
                ((sx * (sw + 0.032 * s), hy - 0.005 * s, (z_elb + z_wri) * 0.5), 0.100 * arm_r * s, 0.110 * arm_r * s, {fa_b: 1.0}),
                ((sx * (sw + 0.035 * s), hy - 0.020 * s, z_wri + 0.02 * s),      0.094 * arm_r * s, 0.104 * arm_r * s, {fa_b: 0.85, ha_b: 0.15}),
            ], color=under_col, ring_colors=[under_col, under_col, shade_srgb(under_col, 0.86), plate_hi], n_sides=12, smooth=True)
            # Decorative metallic cuff rim on mage bell-sleeve
            mb_plate.add_ring(
                (sx * (sw + 0.035 * s), hy - 0.020 * s, z_wri + 0.025 * s),
                0.096 * arm_r * s, 0.012 * s, color=plate_hi, major_seg=12, minor_seg=5, weights={fa_b: 1.0}, smooth=False,
            )
        else:
            mb_body.add_limb([
                ((sx * (sw - 0.015 * s), hy, z_sh - 0.01 * s),               0.068 * arm_r * s, 0.066 * arm_r * s, {"Chest": 0.45, sh_b: 0.55}),
                ((sx * (sw + 0.015 * s), hy + 0.01 * s, (z_sh + z_elb) * 0.5), 0.062 * arm_r * s, 0.060 * arm_r * s, {ua_b: 1.0}),
                ((sx * (sw + 0.025 * s), hy + 0.015 * s, z_elb),             0.054 * arm_r * s, 0.054 * arm_r * s, {ua_b: 0.5, fa_b: 0.5}),
                ((sx * (sw + 0.030 * s), hy, (z_elb + z_wri) * 0.5),         0.052 * arm_r * s, 0.050 * arm_r * s, {fa_b: 1.0}),
                ((sx * (sw + 0.035 * s), hy - 0.020 * s, z_wri),             0.044 * arm_r * s, 0.042 * arm_r * s, {fa_b: 0.75, ha_b: 0.25}),
            ], color=arm_col, n_sides=12, smooth=True)

        if armored_arms and not is_bare_arm:
            # Sculpted rerebrace band, winged elbow cop & fluted vambrace + cuff
            mb_plate.add_limb([
                ((sx * (sw + 0.012 * s), hy + 0.008 * s, z_sh - 0.07 * s), 0.072 * arm_r * s, 0.070 * arm_r * s, {ua_b: 1.0}),
                ((sx * (sw + 0.022 * s), hy + 0.014 * s, z_elb + 0.04 * s), 0.064 * arm_r * s, 0.064 * arm_r * s, {ua_b: 0.85, fa_b: 0.15}),
            ], color=plate_col, n_sides=10, smooth=False)
            mb_plate.add_lobe(
                (sx * (sw + 0.034 * s), hy + 0.040 * s, z_elb),
                (0.056 * arm_r * s, 0.046 * arm_r * s, 0.056 * arm_r * s),
                plate_hi, {ua_b: 0.5, fa_b: 0.5}, subdiv=2, smooth=False,
            )
            mb_plate.add_limb([
                ((sx * (sw + 0.028 * s), hy + 0.008 * s, z_elb - 0.03 * s), 0.060 * arm_r * s, 0.060 * arm_r * s, {fa_b: 1.0}),
                ((sx * (sw + 0.032 * s), hy - 0.005 * s, (z_elb + z_wri) * 0.5), 0.058 * arm_r * s, 0.058 * arm_r * s, {fa_b: 1.0}),
                ((sx * (sw + 0.035 * s), hy - 0.018 * s, z_wri + 0.01 * s), 0.052 * arm_r * s, 0.052 * arm_r * s, {fa_b: 0.85, ha_b: 0.15}),
            ], color=plate_col, ring_colors=[plate_hi, plate_col], n_sides=10, smooth=False)
        elif is_bare_arm:
            mb_plate.add_limb([
                ((sx * (sw + 0.030 * s), hy - 0.002 * s, (z_elb + z_wri) * 0.52), 0.058 * arm_r * s, 0.058 * arm_r * s, {fa_b: 1.0}),
                ((sx * (sw + 0.035 * s), hy - 0.018 * s, z_wri + 0.01 * s),       0.052 * arm_r * s, 0.052 * arm_r * s, {fa_b: 0.8, ha_b: 0.2}),
            ], color=plate_col, n_sides=10, smooth=False)

        hx_pos = sx * (sw + 0.035 * s)
        hand_target = mb_plate if (armored_arms or is_bare_arm) else mb_body
        hand_c = plate_hi if (armored_arms or is_bare_arm) else skin_col
        hand_target.add_box(
            (hx_pos, hy - 0.035 * s, (z_wri + z_hand) * 0.5),
            (0.074 * arm_r * s, 0.090 * arm_r * s, 0.106 * s),
            color=hand_c, bevel=0.016 * s, weights={ha_b: 1.0}, smooth=not armored_arms,
        )
        hand_target.add_lobe(
            (hx_pos - sx * 0.032 * s, hy - 0.062 * s, (z_wri + z_hand) * 0.52),
            (0.018 * arm_r * s, 0.022 * arm_r * s, 0.030 * s),
            shade_srgb(hand_c, 0.90), {ha_b: 1.0}, subdiv=1, smooth=True,
        )

    # Legs, cuisses, knee poleyns, greaves & grounded sabatons (EXACT Z = 0.000!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        th_b, sh_b, ft_b = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        bx = sx * hx
        mb_body.add_limb([
            ((bx, 0.0, z_hip),                         0.094 * leg_r * s, 0.098 * leg_r * s, {"Pelvis": 0.35, th_b: 0.65}),
            ((bx, -0.008 * s, (z_hip + z_knee) * 0.5), 0.082 * leg_r * s, 0.086 * leg_r * s, {th_b: 1.0}),
            ((bx, -0.012 * s, z_knee),                 0.068 * leg_r * s, 0.072 * leg_r * s, {th_b: 0.5, sh_b: 0.5}),
            ((bx,  0.004 * s, (z_knee + z_ankle) * 0.58), 0.066 * leg_r * s, 0.070 * leg_r * s, {sh_b: 1.0}),
            ((bx,  0.008 * s, z_ankle + 0.04 * s),     0.054 * leg_r * s, 0.058 * leg_r * s, {sh_b: 0.75, ft_b: 0.25}),
        ], color=under_col, n_sides=12, smooth=True)

        if armored_legs:
            mb_plate.add_limb([
                ((bx, -0.004 * s, z_hip - 0.04 * s),       0.104 * leg_r * s, 0.108 * leg_r * s, {"Pelvis": 0.2, th_b: 0.8}),
                ((bx, -0.010 * s, (z_hip + z_knee) * 0.5), 0.092 * leg_r * s, 0.096 * leg_r * s, {th_b: 1.0}),
                ((bx, -0.012 * s, z_knee + 0.04 * s),      0.078 * leg_r * s, 0.082 * leg_r * s, {th_b: 0.75, sh_b: 0.25}),
            ], color=plate_col, ring_colors=[plate_d, plate_col], n_sides=10, smooth=False)
            # Sculpted beveled knee poleyn + side wing flange
            mb_plate.add_box(
                (bx, -0.078 * leg_r * s, z_knee), (0.098 * leg_r * s, 0.052 * leg_r * s, 0.108 * s),
                color=plate_hi, bevel=0.014 * s, weights={th_b: 0.5, sh_b: 0.5}, smooth=False,
            )
            mb_plate.add_limb([
                ((bx, -0.006 * s, z_knee - 0.04 * s),      0.076 * leg_r * s, 0.080 * leg_r * s, {sh_b: 0.9, th_b: 0.1}),
                ((bx,  0.002 * s, (z_knee + z_ankle) * 0.55), 0.074 * leg_r * s, 0.078 * leg_r * s, {sh_b: 1.0}),
                ((bx,  0.008 * s, z_ankle + 0.02 * s),     0.060 * leg_r * s, 0.064 * leg_r * s, {sh_b: 0.8, ft_b: 0.2}),
            ], color=plate_col, ring_colors=[plate_hi, plate_d], n_sides=10, smooth=False)

        boot_mb = mb_plate if armored_legs else mb_body
        boot_c = plate_d if armored_legs else shade_srgb(under_col, 0.72)
        fw = {ft_b: 1.0}
        fw_x = 0.058 * leg_r * s
        boot_mb.add_loft([
            ([
                (bx - fw_x,        0.072 * s, 0.000),
                (bx + fw_x,        0.072 * s, 0.000),
                (bx + fw_x * 1.08, -0.055 * s, 0.000),
                (bx + fw_x * 0.72, -0.185 * s, 0.000),
                (bx - fw_x * 0.72, -0.185 * s, 0.000),
                (bx - fw_x * 1.08, -0.055 * s, 0.000),
            ], fw),
            ([
                (bx - fw_x * 0.92,  0.062 * s, 0.095 * s),
                (bx + fw_x * 0.92,  0.062 * s, 0.095 * s),
                (bx + fw_x * 0.94, -0.048 * s, 0.082 * s),
                (bx + fw_x * 0.48, -0.170 * s, 0.042 * s),
                (bx - fw_x * 0.48, -0.170 * s, 0.042 * s),
                (bx - fw_x * 0.94, -0.048 * s, 0.082 * s),
            ], fw),
        ], color=boot_c, cap_bottom=True, cap_top=True, smooth=not armored_legs)
        if armored_legs:
            mb_plate.add_box(
                (bx, -0.130 * s, 0.044 * s), (fw_x * 1.15, 0.088 * s, 0.044 * s),
                color=plate_hi, bevel=0.008 * s, weights=fw, smooth=False,
            )

    return {
        "z_hip": z_hip, "z_knee": z_knee, "z_ankle": z_ankle,
        "z_spine": z_spine, "z_chest": z_chest, "z_neck": z_neck,
        "z_head0": z_head0, "z_sh": z_sh, "z_elb": z_elb, "z_wri": z_wri, "z_hand": z_hand,
        "sw": sw, "hx": hx, "hy": hy,
        "hand_r": (-sw - 0.035 * s, hy - 0.038 * s, (z_wri + z_hand) * 0.5),
        "hand_l": ( sw + 0.035 * s, hy - 0.038 * s, (z_wri + z_hand) * 0.5),
    }


def add_barrows_cuirass(
    mb_plate: HdosMeshBuilder,
    g: dict,
    s: float,
    plate_col: str,
    plate_hi: str,
    plate_d: str,
    chest_w: float = 0.265,
    waist_w: float = 0.178,
    keel: float = 0.044,
    barrel: bool = False,
    jagged: bool = False,
    tassets: bool = True,
):
    """Sculpted gothic Barrows breastplate, gorget collar, heavy waist lames, rivets & tassets."""
    hy = g["hy"]
    z_hip, z_spine, z_chest, z_neck = g["z_hip"], g["z_spine"], g["z_chest"], g["z_neck"]
    cw = {"Chest": 1.0}
    sw_w = {"Spine": 0.75, "Chest": 0.25}
    pw = {"Pelvis": 0.75, "Spine": 0.25}

    b_rx = 1.18 if barrel else 1.0
    b_ry = 1.24 if barrel else 1.0
    mb_plate.add_loft([
        {"c": (0, 0.0, z_hip + 0.03 * s),                   "rx": waist_w * b_rx * s,        "ry": 0.125 * b_ry * s, "n": 16, "w": pw, "keel_front": keel * 0.45 * s},
        {"c": (0, -0.008 * s, z_spine + 0.05 * s),          "rx": waist_w * 1.06 * b_rx * s, "ry": 0.138 * b_ry * s, "n": 16, "w": sw_w, "front_y": 1.22 if barrel else 1.05, "keel_front": keel * 0.75 * s},
        {"c": (0, hy * 0.5 - 0.010 * s, z_chest + 0.04 * s), "rx": chest_w * 0.96 * s,       "ry": 0.156 * (1.12 if barrel else 1.0) * s, "n": 16, "w": cw, "keel_front": keel * s},
        {"c": (0, hy - 0.008 * s, z_neck - 0.05 * s),       "rx": chest_w * 1.04 * s,        "ry": 0.158 * s, "n": 16, "w": cw, "keel_front": keel * 0.95 * s},
        {"c": (0, hy + 0.002 * s, z_neck + 0.01 * s),       "rx": chest_w * 0.70 * s,        "ry": 0.118 * s, "n": 16, "w": {"Chest": 0.8, "Neck": 0.2}},
    ], color=plate_col, ring_colors=[plate_d, plate_col, plate_hi, plate_col], cap_bottom=True, cap_top=True, smooth=False)

    # Multi-tiered gothic gorget collar
    mb_plate.add_loft([
        {"c": (0, hy, z_neck - 0.01 * s), "rx": 0.150 * s, "ry": 0.134 * s, "n": 14, "w": {"Chest": 0.7, "Neck": 0.3}},
        {"c": (0, hy, z_neck + 0.04 * s), "rx": 0.132 * s, "ry": 0.122 * s, "n": 14, "w": {"Neck": 0.7, "Chest": 0.3}},
        {"c": (0, hy, z_neck + 0.08 * s), "rx": 0.116 * s, "ry": 0.112 * s, "n": 14, "w": {"Neck": 0.5, "Head": 0.5}},
    ], color=plate_d, ring_colors=[plate_col, plate_hi], cap_bottom=True, cap_top=True, smooth=False)

    # Raised central breastplate keel & pectoral trim ridges
    mb_plate.add_box(
        (0.0, hy - (0.168 + keel * 0.45) * s, z_chest + 0.07 * s),
        (0.062 * s, 0.044 * s, 0.27 * s), color=plate_hi, bevel=0.010 * s, weights=cw, smooth=False,
    )
    for sx in (-1.0, 1.0):
        # Curved collar-trim rib & shoulder-strap buckle
        mb_plate.add_box(
            (sx * 0.12 * s, hy - 0.155 * s, z_neck - 0.05 * s),
            (0.115 * s, 0.032 * s, 0.028 * s), color=plate_hi, bevel=0.006 * s,
            weights=cw, rot_euler=(0, sx * math.radians(-22), sx * math.radians(16)), smooth=False,
        )
    if jagged:
        for rz in (0.00, 0.08, 0.16):
            for sx in (-1.0, 1.0):
                mb_plate.add_box(
                    (sx * (0.118 + rz * 0.25) * s, hy - 0.166 * s, z_chest + (rz - 0.03) * s),
                    (0.125 * s, 0.030 * s, 0.034 * s), color=plate_hi, bevel=0.007 * s,
                    weights=cw, rot_euler=(0.0, sx * math.radians(-18), sx * math.radians(24)), smooth=False,
                )

    # Heavy riveted armored belt + central gothic buckle
    mb_plate.add_loft([
        {"c": (0, 0.0, z_hip + 0.00 * s),  "rx": (waist_w * b_rx + 0.024) * s, "ry": (0.134 * b_ry + 0.015) * s, "n": 16, "w": {"Pelvis": 0.85, "Spine": 0.15}},
        {"c": (0, 0.0, z_hip + 0.075 * s), "rx": (waist_w * b_rx + 0.022) * s, "ry": (0.132 * b_ry + 0.015) * s, "n": 16, "w": {"Pelvis": 0.70, "Spine": 0.30}},
    ], color=plate_d, cap_bottom=True, cap_top=True, smooth=False)
    mb_plate.add_box(
        (0.0, -(0.148 * b_ry + 0.016) * s, z_hip + 0.038 * s),
        (0.092 * s, 0.042 * s, 0.080 * s), color=plate_hi, bevel=0.009 * s, weights={"Pelvis": 1.0}, smooth=False,
    )

    if tassets:
        for side, sx in (("L", 1.0), ("R", -1.0)):
            th_b = f"Thigh_{side}"
            tw = {"Pelvis": 0.55, th_b: 0.45}
            for tier in range(3):
                mb_plate.add_armor_plate(
                    center=(sx * (0.155 + 0.012 * tier) * s, -0.055 * s, z_hip - (0.06 + 0.078 * tier) * s),
                    width=0.175 * s, height=0.080 * s, depth=0.022 * s,
                    color=plate_col if tier % 2 == 0 else plate_d, trim_color=plate_hi,
                    curvature=0.22, bevel=0.008 * s, weights=tw,
                    rot_euler=(math.radians(-8), 0.0, sx * math.radians(-38)),
                )
        mb_plate.add_armor_plate(
            center=(0.0, -0.148 * b_ry * s, z_hip - 0.105 * s),
            width=0.140 * s, height=0.19 * s, depth=0.024 * s,
            color=plate_col, trim_color=plate_hi, curvature=0.18, bevel=0.008 * s,
            weights={"Pelvis": 1.0}, rot_euler=(math.radians(-10), 0.0, 0.0),
        )


def add_plateskirt(
    mb_plate: HdosMeshBuilder,
    g: dict,
    s: float,
    plate_col: str,
    plate_hi: str,
    plate_d: str,
    n_panels: int = 8,
    length: float = 0.46,
    chainskirt: bool = False,
):
    """Layered flared Barrows plateskirt (Verac) or fluted chainskirt (Guthan)."""
    z_hip = g["z_hip"]
    if chainskirt:
        mb_plate.add_loft([
            {"c": (0, 0.0, z_hip + 0.04 * s),          "rx": 0.210 * s, "ry": 0.160 * s, "n": 18, "w": {"Pelvis": 0.9, "Spine": 0.1}, "flute_amp": 0.04, "flute_freq": 9},
            {"c": (0, 0.0, z_hip - length * 0.34 * s), "rx": 0.246 * s, "ry": 0.188 * s, "n": 18, "w": {"Pelvis": 0.75, "Thigh_L": 0.125, "Thigh_R": 0.125}, "flute_amp": 0.055, "flute_freq": 9},
            {"c": (0, 0.0, z_hip - length * 0.70 * s), "rx": 0.282 * s, "ry": 0.215 * s, "n": 18, "w": {"Pelvis": 0.55, "Thigh_L": 0.225, "Thigh_R": 0.225}, "flute_amp": 0.072, "flute_freq": 9},
            {"c": (0, 0.0, z_hip - length * s),        "rx": 0.300 * s, "ry": 0.228 * s, "n": 18, "w": {"Pelvis": 0.45, "Thigh_L": 0.275, "Thigh_R": 0.275}, "flute_amp": 0.085, "flute_freq": 9},
        ], color=plate_col, ring_colors=[plate_d, plate_col, plate_hi], cap_bottom=False, cap_top=True, smooth=False)
        for i in range(8):
            ang = 2.0 * math.pi * i / 8.0 + math.pi / 8.0
            ca, sa = math.cos(ang), math.sin(ang)
            w = {"Pelvis": 0.65, "Thigh_L": 0.35} if ca > 0.15 else ({"Pelvis": 0.65, "Thigh_R": 0.35} if ca < -0.15 else {"Pelvis": 1.0})
            mb_plate.add_armor_plate(
                center=(ca * 0.242 * s, sa * 0.186 * s, z_hip - length * 0.42 * s),
                width=0.135 * s, height=length * 0.74 * s, depth=0.022 * s,
                color=plate_col if i % 2 == 0 else plate_d, trim_color=plate_hi,
                curvature=0.16, weights=w, rot_euler=(math.radians(-12), 0.0, ang + math.pi * 0.5),
            )
    else:
        for i in range(n_panels):
            ang = 2.0 * math.pi * i / n_panels
            ca, sa = math.cos(ang), math.sin(ang)
            w = {"Pelvis": 0.55, "Thigh_L": 0.45} if ca > 0.18 else ({"Pelvis": 0.55, "Thigh_R": 0.45} if ca < -0.18 else {"Pelvis": 1.0})
            for tier in range(2):
                r_mult = 1.0 + 0.14 * tier
                mb_plate.add_armor_plate(
                    center=(ca * 0.215 * r_mult * s, sa * 0.168 * r_mult * s, z_hip - (0.11 + 0.19 * tier) * s),
                    width=(0.152 + 0.022 * tier) * s, height=0.205 * s, depth=0.024 * s,
                    color=plate_col if (i + tier) % 2 == 0 else plate_d, trim_color=plate_hi,
                    curvature=0.15, bevel=0.008 * s, weights=w,
                    rot_euler=(math.radians(-14), 0.0, ang + math.pi * 0.5),
                )


def add_barrows_eyes(mb_glow: HdosMeshBuilder, hz: float, hy: float, s: float, color: str, z_off: float = 0.130, y_off: float = -0.145, x_off: float = 0.044, w_r: float = 0.024):
    hw = {"Head": 1.0}
    for sx in (-1.0, 1.0):
        mb_glow.add_lobe(
            (sx * x_off * s, hy + y_off * s, hz + z_off * s),
            (w_r * s, 0.018 * s, 0.015 * s), color, hw, subdiv=1, smooth=True, ao_strength=0.02,
        )


# ==============================================================================
# CUSTOM BARROWS BROTHER SMOOTH BEZIER 4-CLIP ANIMATION ENGINE
# ==============================================================================
def author_barrows_clips(arm_obj, scale: float, style: str = "knight_sword", has_flail: bool = False):
    s = scale
    has_cape = arm_obj.data.bones.get("Cape_Mid") is not None

    def _cape(b, sw):
        d = {"Cape_Back": cape_rot(b, sw)}
        if has_cape:
            d["Cape_Mid"] = cape_rot(b * 0.70, sw * 1.2)
            d["Cape_Hem"] = cape_rot(b * 0.55, sw * 1.4)
        return d

    def _flail(p1, s1, p2=None, s2=None):
        if not has_flail:
            return {}
        return {
            "Flail_Chain": (p1, s1, 0.0),
            "Flail_Head": (p2 if p2 is not None else p1 * 0.5, s2 if s2 is not None else s1 * 0.6, 0.0),
        }

    if style == "karil_xbow":
        # Lower tactical chest/hip crossbow poise so spiked coif & glowing eyes are 100% clear!
        arm_idle_a = {"UpperArm_R": limb_R(32, 10, -8), "Forearm_R": limb_R(30, -8, 0), "UpperArm_L": limb_L(38, -14, 12), "Forearm_L": limb_L(46, -24, 0)}
        arm_idle_b = {"UpperArm_R": limb_R(38, 12, -8), "Forearm_R": limb_R(34, -8, 0), "UpperArm_L": limb_L(42, -12, 12), "Forearm_L": limb_L(48, -22, 0)}
        stance_pitch = 8.0
    elif style == "dharok_axe":
        arm_idle_a = {"UpperArm_R": limb_R(24, 14, -14), "Forearm_R": limb_R(28, -8, 0), "UpperArm_L": limb_L(22, 12, 0), "Forearm_L": limb_L(32, -14, 0)}
        arm_idle_b = {"UpperArm_R": limb_R(30, 17, -14), "Forearm_R": limb_R(32, -6, 0), "UpperArm_L": limb_L(26, 15, 0), "Forearm_L": limb_L(36, -12, 0)}
        stance_pitch = 5.0
    elif style == "torag_hammers":
        # Outward & forward battle-ready dual hammers so both hammerheads pop boldly in front!
        arm_idle_a = {"UpperArm_R": limb_R(28, 18, 0), "Forearm_R": limb_R(40, -10, 0), "UpperArm_L": limb_L(28, 18, 0), "Forearm_L": limb_L(40, -10, 0)}
        arm_idle_b = {"UpperArm_R": limb_R(34, 22, 0), "Forearm_R": limb_R(44, -8, 0), "UpperArm_L": limb_L(34, 22, 0), "Forearm_L": limb_L(44, -8, 0)}
        stance_pitch = 6.0
    elif style == "ahrim_staff":
        arm_idle_a = {"UpperArm_R": limb_R(24, 10, 0), "Forearm_R": limb_R(36, -6, 0), "UpperArm_L": limb_L(16, 12, 0), "Forearm_L": limb_L(28, -10, 0)}
        arm_idle_b = {"UpperArm_R": limb_R(30, 12, 0), "Forearm_R": limb_R(40, -6, 0), "UpperArm_L": limb_L(24, 16, 0), "Forearm_L": limb_L(34, -8, 0)}
        stance_pitch = 3.0
    elif style == "guthan_spear":
        arm_idle_a = {"UpperArm_R": limb_R(22, 14, -8), "Forearm_R": limb_R(34, -8, 0), "UpperArm_L": limb_L(26, 10, 0), "Forearm_L": limb_L(36, -16, 0)}
        arm_idle_b = {"UpperArm_R": limb_R(26, 16, -8), "Forearm_R": limb_R(38, -6, 0), "UpperArm_L": limb_L(30, 12, 0), "Forearm_L": limb_L(40, -14, 0)}
        stance_pitch = 4.0
    elif style == "verac_flail":
        arm_idle_a = {"UpperArm_R": limb_R(22, 16, 0), "Forearm_R": limb_R(34, -8, 0), "UpperArm_L": limb_L(16, 14, 0), "Forearm_L": limb_L(28, -10, 0)}
        arm_idle_b = {"UpperArm_R": limb_R(28, 20, 0), "Forearm_R": limb_R(40, -6, 0), "UpperArm_L": limb_L(20, 18, 0), "Forearm_L": limb_L(32, -8, 0)}
        stance_pitch = 4.0
    else:
        arm_idle_a = {"UpperArm_R": limb_R(20, 12, 0), "Forearm_R": limb_R(28, -6, 0), "UpperArm_L": limb_L(26, 12, 0), "Forearm_L": limb_L(44, -18, 0)}
        arm_idle_b = {"UpperArm_R": limb_R(26, 14, 0), "Forearm_R": limb_R(32, -6, 0), "UpperArm_L": limb_L(30, 15, 0), "Forearm_L": limb_L(48, -16, 0)}
        stance_pitch = 3.0

    idle_a = {
        "Pelvis": up_rot(2 + stance_pitch * 0.2, -2, -5),
        "Spine": up_rot(stance_pitch * 0.6, 1, 3),
        "Chest": up_rot(stance_pitch * 0.3, 0, 2),
        "Head": up_rot(-stance_pitch * 0.7, 0, 6),
        **arm_idle_a,
        "Thigh_L": limb_L(8, 5, 0), "Shin_L": limb_L(-12, 0, 0),
        "Thigh_R": limb_R(4, 5, 0), "Shin_R": limb_R(-8, 0, 0),
        **_cape(6, -4), **_flail(8, 10, 6, 14),
    }
    idle_b = dict(idle_a)
    idle_b.update({
        "Pelvis": up_rot(-1 + stance_pitch * 0.2, 2, 5),
        "Spine": up_rot(-3 + stance_pitch * 0.6, -2, -4),
        "Chest": up_rot(-4 + stance_pitch * 0.3, 0, -3),
        "Head": up_rot(-stance_pitch * 0.7 - 4, 2, -9),
        **arm_idle_b,
        "Thigh_L": limb_L(5, 5, 0), "Shin_L": limb_L(-8, 0, 0),
        "Thigh_R": limb_R(8, 5, 0), "Shin_R": limb_R(-12, 0, 0),
        **_cape(12, 5), **_flail(-6, -12, -8, -16),
    })
    author_action(arm_obj, "idle", 72, [
        (0,  idle_a, {"Pelvis": (-0.010 * s, 0, -0.014 * s)}),
        (36, idle_b, {"Pelvis": ( 0.012 * s, 0,  0.022 * s)}),
        (72, idle_a, {"Pelvis": (-0.010 * s, 0, -0.014 * s)}),
    ])

    wf = 36 if style in ("karil_xbow", "ahrim_staff") else 42
    q1, q2, q3 = wf // 4, wf // 2, (3 * wf) // 4
    sw_l = 28 if style in ("karil_xbow", "ahrim_staff") else 23
    wL = {
        "Pelvis": up_rot(3 + stance_pitch * 0.2, 4, 9),
        "Spine": up_rot(4 + stance_pitch * 0.5, -2, -7),
        "Head": up_rot(-stance_pitch * 0.6, 0, 0),
        "Thigh_L": limb_L(sw_l, 4, 0), "Shin_L": limb_L(-10, 0, 0), "Foot_L": limb_L(12, 0, 0),
        "Thigh_R": limb_R(-sw_l * 0.85, 4, 0), "Shin_R": limb_R(-22, 0, 0), "Foot_R": limb_R(-14, 0, 0),
        **(arm_idle_a if style == "karil_xbow" else {
            "UpperArm_R": limb_R(32, 12, 0), "Forearm_R": limb_R(34, -6, 0),
            "UpperArm_L": limb_L(-14, 12, 0), "Forearm_L": limb_L(30, -8, 0),
        }),
        **_cape(14, -6), **_flail(-18, 12, -16, 16),
    }
    wP1 = {
        "Pelvis": up_rot(2 + stance_pitch * 0.2, 0, 0), "Spine": up_rot(3 + stance_pitch * 0.5, 0, 0), "Head": up_rot(-stance_pitch * 0.6, 0, 0),
        "Thigh_L": limb_L(6, 4, 0), "Shin_L": limb_L(-8, 0, 0),
        "Thigh_R": limb_R(12, 4, 0), "Shin_R": limb_R(-46, 0, 0),
        **(arm_idle_b if style == "karil_xbow" else {
            "UpperArm_R": limb_R(16, 12, 0), "Forearm_R": limb_R(32, -6, 0),
            "UpperArm_L": limb_L(12, 12, 0), "Forearm_L": limb_L(34, -8, 0),
        }),
        **_cape(10, 0), **_flail(8, 0, 6, 0),
    }
    wR = {
        "Pelvis": up_rot(3 + stance_pitch * 0.2, -4, -9),
        "Spine": up_rot(4 + stance_pitch * 0.5, 2, 7),
        "Head": up_rot(-stance_pitch * 0.6, 0, 0),
        "Thigh_R": limb_R(sw_l, 4, 0), "Shin_R": limb_R(-10, 0, 0), "Foot_R": limb_R(12, 0, 0),
        "Thigh_L": limb_L(-sw_l * 0.85, 4, 0), "Shin_L": limb_L(-22, 0, 0), "Foot_L": limb_L(-14, 0, 0),
        **(arm_idle_a if style == "karil_xbow" else {
            "UpperArm_L": limb_L(32, 12, 0), "Forearm_L": limb_L(36, -8, 0),
            "UpperArm_R": limb_R(-10, 14, 0), "Forearm_R": limb_R(28, -6, 0),
        }),
        **_cape(14, 6), **_flail(22, -12, 18, -16),
    }
    wP2 = dict(wP1)
    wP2.update({"Thigh_R": limb_R(6, 4, 0), "Shin_R": limb_R(-8, 0, 0), "Thigh_L": limb_L(12, 4, 0), "Shin_L": limb_L(-46, 0, 0)})
    author_action(arm_obj, "walk", wf, [
        (0,  wL,  {"Pelvis": ( 0.014 * s, 0, -0.022 * s)}),
        (q1, wP1, {"Pelvis": ( 0.000,     0,  0.024 * s)}),
        (q2, wR,  {"Pelvis": (-0.014 * s, 0, -0.022 * s)}),
        (q3, wP2, {"Pelvis": ( 0.000,     0,  0.024 * s)}),
        (wf, wL,  {"Pelvis": ( 0.014 * s, 0, -0.022 * s)}),
    ])

    if style == "dharok_axe":
        a_up = {
            "Spine": up_rot(-18, 0, -18), "Chest": up_rot(-10, 0, -12), "Head": up_rot(-10, 0, 18),
            "UpperArm_R": limb_R(156, 20, 0), "Forearm_R": limb_R(28, -12, 0),
            "UpperArm_L": limb_L(128, 6, 0), "Forearm_L": limb_L(44, -22, 0),
            "Thigh_L": limb_L(14, 8, 0), "Shin_L": limb_L(-18, 0, 0), **_cape(16, 8),
        }
        a_hit = {
            "Pelvis": up_rot(14, 0, 14), "Spine": up_rot(34, 0, 20), "Head": up_rot(-16, 0, -14),
            "UpperArm_R": limb_R(22, -6, 0), "Forearm_R": limb_R(14, 0, 0), "Hand_R": limb_R(-32, 0, 0),
            "UpperArm_L": limb_L(10, 18, 0), "Forearm_L": limb_L(32, -16, 0),
            "Thigh_L": limb_L(34, 10, 0), "Shin_L": limb_L(-42, 0, 0),
            "Thigh_R": limb_R(18, 10, 0), "Shin_R": limb_R(-30, 0, 0), **_cape(26, -8),
        }
        author_action(arm_obj, "attack", 33, [
            (0,  idle_a, {"Pelvis": (0, 0, 0)}),
            (12, a_up,   {"Pelvis": (0, 0.07 * s, 0.04 * s)}),
            (18, a_hit,  {"Pelvis": (0, -0.16 * s, -0.11 * s)}),
            (24, a_hit,  {"Pelvis": (0, -0.12 * s, -0.09 * s)}),
            (33, idle_a, {"Pelvis": (0, 0, 0)}),
        ])
    elif style == "ahrim_staff":
        # Keep Ahrim's forked glowing violet orb raised UPWARD & FORWARD throughout the entire cast arc!
        a_charge = {
            "Pelvis": up_rot(0, -2, -5),
            "Spine": up_rot(-6, 0, -10), "Chest": up_rot(-3, 0, -5), "Head": up_rot(-6, 0, 10),
            "UpperArm_R": limb_R(56, 22, 0), "Forearm_R": limb_R(28, -8, 0),
            "Hand_R": limb_R(-24, -6, 0), "Weapon_R": limb_R(-64, 0, 0),
            "UpperArm_L": limb_L(74, 24, 0), "Forearm_L": limb_L(38, -14, 0),
            "Thigh_L": limb_L(8, 5, 0), "Shin_L": limb_L(-12, 0, 0),
            "Thigh_R": limb_R(4, 5, 0), "Shin_R": limb_R(-8, 0, 0), **_cape(6, 5),
        }
        a_cast = {
            "Pelvis": up_rot(5, 0, 6),
            "Spine": up_rot(12, 0, 16), "Chest": up_rot(5, 0, 6), "Head": up_rot(-6, 0, -12),
            "UpperArm_R": limb_R(74, 14, 0), "Forearm_R": limb_R(14, -4, 0),
            "Hand_R": limb_R(-24, 0, 0), "Weapon_R": limb_R(-64, 0, 0),
            "UpperArm_L": limb_L(72, 10, 0), "Forearm_L": limb_L(16, -6, 0),
            "Thigh_L": limb_L(20, 6, 0), "Shin_L": limb_L(-22, 0, 0),
            "Thigh_R": limb_R(2, 5, 0), "Shin_R": limb_R(-6, 0, 0), **_cape(-8, -5),
        }
        a_recover = {
            "Pelvis": up_rot(3, -1, 0),
            "Spine": up_rot(5, 0, 6), "Chest": up_rot(2, 0, 3), "Head": up_rot(-3, 0, 0),
            "UpperArm_R": limb_R(40, 12, 0), "Forearm_R": limb_R(30, -6, 0),
            "Hand_R": limb_R(-10, 0, 0), "Weapon_R": limb_R(-36, 0, 0),
            "UpperArm_L": limb_L(38, 12, 0), "Forearm_L": limb_L(26, -8, 0),
            "Thigh_L": limb_L(12, 5, 0), "Shin_L": limb_L(-15, 0, 0),
            "Thigh_R": limb_R(3, 5, 0), "Shin_R": limb_R(-7, 0, 0), **_cape(2, -2),
        }
        author_action(arm_obj, "attack", 30, [
            (0,  idle_a,    {"Pelvis": (0, 0, 0)}),
            (10, a_charge,  {"Pelvis": (0,  0.04 * s,  0.05 * s)}),
            (17, a_cast,    {"Pelvis": (0, -0.10 * s, -0.04 * s)}),
            (22, a_cast,    {"Pelvis": (0, -0.07 * s, -0.03 * s)}),
            (26, a_recover, {"Pelvis": (0, -0.03 * s, -0.01 * s)}),
            (30, idle_a,    {"Pelvis": (0, 0, 0)}),
        ])
    elif style == "karil_xbow":
        a_aim = {
            "Pelvis": up_rot(10, 0, -14), "Spine": up_rot(8, 0, -10), "Head": up_rot(-10, 0, 22),
            "UpperArm_R": limb_R(62, 10, -10), "Forearm_R": limb_R(22, -8, 0),
            "UpperArm_L": limb_L(58, -18, 14), "Forearm_L": limb_L(36, -24, 0),
            "Thigh_L": limb_L(22, 8, 0), "Shin_L": limb_L(-28, 0, 0),
            "Thigh_R": limb_R(-10, 8, 0), "Shin_R": limb_R(-16, 0, 0), **_cape(10, 4),
        }
        a_kick = {
            "Pelvis": up_rot(6, 0, -12), "Spine": up_rot(-2, 0, -8), "Head": up_rot(-8, 0, 18),
            "UpperArm_R": limb_R(76, 14, -10), "Forearm_R": limb_R(18, -6, 0), "Hand_R": limb_R(14, 0, 0),
            "UpperArm_L": limb_L(70, -16, 14), "Forearm_L": limb_L(32, -22, 0),
            "Thigh_L": limb_L(18, 8, 0), "Shin_L": limb_L(-24, 0, 0),
            "Thigh_R": limb_R(-12, 8, 0), "Shin_R": limb_R(-18, 0, 0), **_cape(18, -5),
        }
        author_action(arm_obj, "attack", 27, [
            (0,  idle_a, {"Pelvis": (0, 0, 0)}),
            (8,  a_aim,  {"Pelvis": (0, -0.05 * s, -0.05 * s)}),
            (12, a_kick, {"Pelvis": (0,  0.04 * s, -0.02 * s)}),
            (18, a_aim,  {"Pelvis": (0, -0.03 * s, -0.04 * s)}),
            (27, idle_a, {"Pelvis": (0, 0, 0)}),
        ])
    elif style == "verac_flail":
        a_whirl = {
            "Spine": up_rot(-12, -6, -34), "Head": up_rot(-4, 0, 28),
            "UpperArm_R": limb_R(138, 48, 0), "Forearm_R": limb_R(28, -10, 0),
            "UpperArm_L": limb_L(46, 22, 0), "Forearm_L": limb_L(62, -18, 0),
            **_flail(-68, 36, -54, 42), **_cape(14, 10),
        }
        a_smash = {
            "Pelvis": up_rot(12, 0, 18), "Spine": up_rot(28, 6, 36), "Head": up_rot(-12, 0, -28),
            "UpperArm_R": limb_R(44, -36, 0), "Forearm_R": limb_R(18, -16, 0), "Hand_R": limb_R(-26, 0, 0),
            "UpperArm_L": limb_L(-18, 28, 0), "Forearm_L": limb_L(42, -10, 0),
            "Thigh_L": limb_L(28, 8, 0), "Shin_L": limb_L(-34, 0, 0),
            **_flail(82, -28, 56, -24), **_cape(22, -12),
        }
        author_action(arm_obj, "attack", 30, [
            (0,  idle_a,  {"Pelvis": (0, 0, 0)}),
            (10, a_whirl, {"Pelvis": (0, 0.06 * s, 0.03 * s)}),
            (16, a_smash, {"Pelvis": (0, -0.15 * s, -0.09 * s)}),
            (22, a_smash, {"Pelvis": (0, -0.10 * s, -0.06 * s)}),
            (30, idle_a,  {"Pelvis": (0, 0, 0)}),
        ])
    elif style == "torag_hammers":
        a_w1 = {
            "Spine": up_rot(-10, -4, -26), "Head": up_rot(-4, 0, 22),
            "UpperArm_R": limb_R(142, 26, 0), "Forearm_R": limb_R(32, -8, 0),
            "UpperArm_L": limb_L(32, 22, 0), "Forearm_L": limb_L(44, -10, 0), **_cape(12, 6),
        }
        a_h1 = {
            "Spine": up_rot(22, 4, 24), "Head": up_rot(-10, 0, -20),
            "UpperArm_R": limb_R(30, -18, 0), "Forearm_R": limb_R(16, -8, 0), "Hand_R": limb_R(-24, 0, 0),
            "UpperArm_L": limb_L(144, 28, 0), "Forearm_L": limb_L(32, -8, 0),
            "Thigh_L": limb_L(24, 8, 0), "Shin_L": limb_L(-30, 0, 0), **_cape(18, -6),
        }
        a_h2 = {
            "Spine": up_rot(26, -4, -22), "Head": up_rot(-10, 0, 18),
            "UpperArm_L": limb_L(26, -18, 0), "Forearm_L": limb_L(16, -8, 0), "Hand_L": limb_L(-24, 0, 0),
            "UpperArm_R": limb_R(46, 20, 0), "Forearm_R": limb_R(38, -8, 0),
            "Thigh_R": limb_R(24, 8, 0), "Shin_R": limb_R(-30, 0, 0), **_cape(22, 8),
        }
        author_action(arm_obj, "attack", 33, [
            (0,  idle_a, {"Pelvis": (0, 0, 0)}),
            (8,  a_w1,   {"Pelvis": (0, 0.05 * s, 0.02 * s)}),
            (14, a_h1,   {"Pelvis": (0, -0.12 * s, -0.07 * s)}),
            (21, a_h2,   {"Pelvis": (0, -0.14 * s, -0.09 * s)}),
            (33, idle_a, {"Pelvis": (0, 0, 0)}),
        ])
    elif style == "guthan_spear":
        a_coil = {
            "Pelvis": up_rot(4, 0, -28), "Spine": up_rot(-6, 0, -24), "Head": up_rot(0, 0, 46),
            "UpperArm_R": limb_R(-22, 22, 0), "Forearm_R": limb_R(76, -12, 0),
            "UpperArm_L": limb_L(68, 12, 0), "Forearm_L": limb_L(42, -26, 0),
            "Thigh_R": limb_R(-14, 8, 0), "Shin_R": limb_R(-22, 0, 0), **_cape(10, 8),
        }
        a_thrust = {
            "Pelvis": up_rot(14, 0, 26), "Spine": up_rot(22, 0, 24), "Head": up_rot(-12, 0, -40),
            "UpperArm_R": limb_R(92, -4, 0), "Forearm_R": limb_R(14, -4, 0), "Hand_R": limb_R(-18, 0, 0),
            "UpperArm_L": limb_L(26, 26, 0), "Forearm_L": limb_L(44, -12, 0),
            "Thigh_L": limb_L(34, 8, 0), "Shin_L": limb_L(-36, 0, 0),
            "Thigh_R": limb_R(-20, 8, 0), "Shin_R": limb_R(-12, 0, 0), **_cape(24, -10),
        }
        author_action(arm_obj, "attack", 30, [
            (0,  idle_a,   {"Pelvis": (0, 0, 0)}),
            (9,  a_coil,   {"Pelvis": (0, 0.08 * s, -0.04 * s)}),
            (15, a_thrust, {"Pelvis": (0, -0.20 * s, -0.08 * s)}),
            (21, a_thrust, {"Pelvis": (0, -0.14 * s, -0.06 * s)}),
            (30, idle_a,   {"Pelvis": (0, 0, 0)}),
        ])
    else:
        a_w = {
            "Spine": up_rot(-8, -4, -30), "Head": up_rot(4, 0, 26),
            "UpperArm_R": limb_R(128, 42, 0), "Forearm_R": limb_R(30, -10, 0),
            "UpperArm_L": limb_L(42, 14, 0), "Forearm_L": limb_L(68, -24, 0), **_cape(12, 8),
        }
        a_h = {
            "Spine": up_rot(20, 6, 34), "Head": up_rot(-8, 0, -28),
            "UpperArm_R": limb_R(36, -34, 0), "Forearm_R": limb_R(18, -18, 0), "Hand_R": limb_R(-26, 0, 0),
            "UpperArm_L": limb_L(-12, 26, 0), "Forearm_L": limb_L(52, -10, 0),
            "Thigh_L": limb_L(28, 6, 0), "Shin_L": limb_L(-28, 0, 0), **_cape(20, -8),
        }
        author_action(arm_obj, "attack", 30, [
            (0,  idle_a, {"Pelvis": (0, 0, 0)}),
            (9,  a_w,    {"Pelvis": (0, 0.05 * s, -0.02 * s)}),
            (15, a_h,    {"Pelvis": (0, -0.15 * s, -0.06 * s)}),
            (21, a_h,    {"Pelvis": (0, -0.10 * s, -0.04 * s)}),
            (30, idle_a, {"Pelvis": (0, 0, 0)}),
        ])

    d_stag = {
        "Pelvis": up_rot(-12, 6, -8), "Spine": up_rot(-22, 10, -10), "Head": up_rot(-24, 0, 0),
        "UpperArm_R": limb_R(46, 38, 0), "Forearm_R": limb_R(54, 0, 0),
        "UpperArm_L": limb_L(42, 34, 0), "Forearm_L": limb_L(58, 0, 0),
        "Thigh_L": limb_L(28, 8, 0), "Shin_L": limb_L(-42, 0, 0),
        "Thigh_R": limb_R(16, 8, 0), "Shin_R": limb_R(-30, 0, 0),
        **_cape(14, 6), **_flail(24, 18, 20, 22),
    }
    d_flat = {
        "Root": up_rot(-88, 0, 8), "Spine": up_rot(-6, 4, 0), "Head": up_rot(12, 8, 12),
        "UpperArm_R": limb_R(16, 66, 0), "Forearm_R": limb_R(18, 0, 0),
        "UpperArm_L": limb_L(12, 58, 0), "Forearm_L": limb_L(22, 0, 0),
        "Thigh_L": limb_L(8, 14, 0), "Shin_L": limb_L(-14, 0, 0),
        "Thigh_R": limb_R(4, 10, 0), "Shin_R": limb_R(-10, 0, 0),
        **_cape(4, 0), **_flail(76, 12, 42, 10),
    }
    author_action(arm_obj, "death", 48, [
        (0,  idle_a, {"Root": (0, 0, 0), "Pelvis": (0, 0, 0)}),
        (12, d_stag, {"Root": (0, 0.08 * s, 0), "Pelvis": (0, 0, -0.14 * s)}),
        (30, d_flat, {"Root": (0, 0.45 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
        (48, d_flat, {"Root": (0, 0.45 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
    ])
    reset_pose(arm_obj)


# ==============================================================================
# 1. BARROWS BROTHER (Spectral Translucent Ancient Knight Fallback)
# ==============================================================================
def build_barrows_brother_glb():
    clear_scene()
    s = 1.08
    arm_obj = create_armature(
        "BarrowsBrotherRig",
        make_human_bone_defs(scale=s, shoulder_w=0.24, hip_x=0.108, cape_chain=True),
    )
    mb_cloak = HdosMeshBuilder("Barrows_SpectralCloak")
    mb_plate = HdosMeshBuilder("Barrows_SpectralPlate")
    mb_glow = HdosMeshBuilder("Barrows_WightGlow")

    c_p, c_p_hi, c_p_d = "#4C6054", "#728C7C", "#2A362F"
    c_spec, c_cloak, c_glow, c_horn = "#76AA98", "#344A40", "#66FFB8", "#B4BAAC"

    g = build_barrows_base_body(
        mb_cloak, mb_plate, s=s, shoulder_w=0.24, hip_x=0.108,
        skin_col=c_spec, under_col=c_cloak, plate_col=c_p, plate_hi=c_p_hi, plate_d=c_p_d,
    )
    add_barrows_cuirass(mb_plate, g, s, c_p, c_p_hi, c_p_d, chest_w=0.26, waist_w=0.175, keel=0.044, tassets=True)
    mb_glow.add_wedge((0.0, -0.200 * s, g["z_chest"] + 0.07 * s), (0.042 * s, 0.022 * s, 0.22 * s), taper_top=(0.3, 0.4), color=c_glow, weights={"Chest": 1.0}, smooth=False)

    # Horned gothic Barrows great-helm
    hw = {"Head": 1.0}
    hz = g["z_head0"]
    mb_plate.add_loft([
        {"c": (0, -0.010 * s, hz - 0.015 * s), "rx": 0.112 * s, "ry": 0.126 * s, "n": 16, "w": hw, "keel_front": 0.028 * s},
        {"c": (0, -0.008 * s, hz + 0.10 * s),  "rx": 0.122 * s, "ry": 0.136 * s, "n": 16, "w": hw, "keel_front": 0.032 * s},
        {"c": (0, -0.004 * s, hz + 0.21 * s),  "rx": 0.118 * s, "ry": 0.130 * s, "n": 16, "w": hw, "keel_front": 0.020 * s},
        {"c": (0,  0.004 * s, hz + 0.29 * s),  "rx": 0.064 * s, "ry": 0.076 * s, "n": 16, "w": hw},
    ], color=c_p, ring_colors=[c_p_d, c_p_hi, c_p], cap_bottom=True, cap_top=True, smooth=False)
    mb_plate.add_box((0.0, -0.02 * s, hz + 0.295 * s), (0.030 * s, 0.24 * s, 0.056 * s), color=c_p_hi, bevel=0.007 * s, weights=hw, smooth=False)
    mb_plate.add_box((0.0, -0.148 * s, hz + 0.168 * s), (0.172 * s, 0.044 * s, 0.028 * s), color=c_p_hi, bevel=0.006 * s, weights=hw, smooth=False)
    add_barrows_eyes(mb_glow, hz, 0.0, s, c_glow, z_off=0.132, y_off=-0.150, x_off=0.044)
    for sx in (-1.0, 1.0):
        add_ribbed_horn(
            mb_plate,
            [
                ((sx * 0.095 * s, -0.01 * s, hz + 0.20 * s), 0.038 * s),
                ((sx * 0.195 * s, -0.03 * s, hz + 0.26 * s), 0.028 * s),
                ((sx * 0.255 * s, -0.10 * s, hz + 0.36 * s), 0.016 * s),
                ((sx * 0.220 * s, -0.15 * s, hz + 0.46 * s), 0.004 * s),
            ],
            color_base=c_p_d, color_tip=c_horn, weights=hw, n_sides=10,
        )

    # Convex domed gothic pauldrons w/ war-spike
    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_convex_pauldron(
            mb_plate, sx, (sx * 0.245 * s, 0.0, g["z_sh"] + 0.01 * s), s,
            c_p, c_p_hi, {"Chest": 0.45, f"Shoulder_{side}": 0.25, f"UpperArm_{side}": 0.30},
            tiers=2, spikes=1, size_mult=1.08,
        )

    add_tattered_cloak(
        mb_cloak, origin=(0.0, 0.138 * s, g["z_sh"] + 0.03 * s),
        length=1.12 * s, width_top=0.22 * s, width_bot=0.36 * s,
        color=c_cloak, inner_color=c_spec, trim_color=c_p_hi,
        w_top={"Cape_Back": 1.0}, w_mid={"Cape_Mid": 1.0}, w_hem={"Cape_Hem": 1.0}, tattered=True,
    )

    # Ancient Burial Greatsword (broad heroically angled diamond blade!)
    hr = Vector(g["hand_r"])
    wr = {"Weapon_R": 1.0}
    add_curved_tube(
        mb_cloak,
        [(hr + Vector((0, 0.15 * s, -0.11 * s)), 0.023 * s, 0.023 * s, wr),
         (hr + Vector((0, -0.12 * s, 0.12 * s)), 0.025 * s, 0.025 * s, wr)],
        color="#362C26", n_sides=10, smooth=True,
    )
    mb_plate.add_lobe(hr + Vector((0, 0.18 * s, -0.14 * s)), (0.040 * s, 0.040 * s, 0.040 * s), c_p_hi, wr, subdiv=2, smooth=False)
    mb_plate.add_box(hr + Vector((0, -0.13 * s, 0.13 * s)), (0.30 * s, 0.048 * s, 0.044 * s), color=c_p_hi, bevel=0.008 * s, weights=wr, rot_euler=(math.radians(40), 0, 0), smooth=False)
    b_dir = Vector((-0.08, -0.72, 0.69)).normalized()
    b_start = hr + Vector((0, -0.14 * s, 0.14 * s))
    blade_rings = []
    for dist, bw, bt in ((0.0, 0.072, 0.022), (0.35, 0.066, 0.020), (0.72, 0.056, 0.016), (0.98, 0.032, 0.010), (1.14, 0.004, 0.004)):
        c_pt = b_start + b_dir * (dist * s)
        u_w = Vector((0.88, 0.34, 0.34)).normalized()
        v_t = b_dir.cross(u_w).normalized()
        blade_rings.append(([c_pt + u_w * (bw * s), c_pt + v_t * (bt * s), c_pt - u_w * (bw * s), c_pt - v_t * (bt * s)], wr))
    mb_plate.add_loft(blade_rings, color=c_p_hi, ring_colors=[c_p, c_p_hi, c_p_hi, c_horn], cap_bottom=True, cap_top=True, smooth=False)

    # Heraldic Crypt Kite Shield angled forward-left so boss & silhouette shine!
    hl = Vector(g["hand_l"])
    mb_plate.add_shield(
        center=(hl.x + 0.085 * s, hl.y - 0.04 * s, hl.z + 0.14 * s),
        width=0.46 * s, height=0.62 * s, thickness=0.038 * s,
        color_face=c_p_d, color_rim=c_p_hi, color_boss=c_horn,
        style="kite", weights={"Shield_L": 1.0}, rot_euler=(0, 0, math.radians(-58)),
    )

    mb_cloak.finalize(make_hdos_material("HDOS_Barrows_SpectralCloak", pbr="spectral", emissive_hex="#267A5E", emissive_strength=0.35, alpha=0.78), arm_obj)
    mb_plate.finalize(make_hdos_material("HDOS_Barrows_SpectralPlate", pbr="metal", alpha=0.86), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_Barrows_WightGlow", pbr="emissive", emissive_hex="#5CFFAE", emissive_strength=1.85), arm_obj)

    author_barrows_clips(arm_obj, scale=s, style="knight_sword")
    out = NPC_OUT_DIR / "barrows_brother.glb"
    export_glb(out)
    return out


# ==============================================================================
# 2. BARROWS DHAROK (Flat-Horned Helm, Spiked Plate, Colossal Curved Greataxe!)
# ==============================================================================
def build_barrows_dharok_glb():
    clear_scene()
    s = 1.11
    arm_obj = create_armature(
        "BarrowsDharokRig",
        make_human_bone_defs(scale=s, shoulder_w=0.26, hip_x=0.114, cape_chain=True),
    )
    mb_cloth = HdosMeshBuilder("Dharok_Cloth")
    mb_plate = HdosMeshBuilder("Dharok_Plate")
    mb_glow = HdosMeshBuilder("Dharok_Eyes")

    c_p, c_p_hi, c_p_d = "#564D40", "#7A6F5E", "#312B23"
    c_spec, c_wood, c_glow, c_edge = "#7E9C8E", "#3E2E22", "#68FFB8", "#A89F8E"

    g = build_barrows_base_body(
        mb_cloth, mb_plate, s=s, shoulder_w=0.26, hip_x=0.114,
        chest_w=0.27, waist_w=0.165, hip_w=0.185, arm_r=1.20, leg_r=1.18,
        skin_col=c_spec, under_col="#2D2824", plate_col=c_p, plate_hi=c_p_hi, plate_d=c_p_d,
    )
    add_barrows_cuirass(
        mb_plate, g, s, c_p, c_p_hi, c_p_d,
        chest_w=0.285, waist_w=0.185, keel=0.052, jagged=True, tassets=True,
    )

    # ICONIC DHAROK FLAT-HORNED HEAVY BARROWS HELM
    hw = {"Head": 1.0}
    hz = g["z_head0"]
    mb_plate.add_loft([
        {"c": (0, -0.012 * s, hz - 0.015 * s), "rx": 0.120 * s, "ry": 0.132 * s, "n": 16, "w": hw, "keel_front": 0.032 * s},
        {"c": (0, -0.010 * s, hz + 0.11 * s),  "rx": 0.132 * s, "ry": 0.144 * s, "n": 16, "w": hw, "keel_front": 0.038 * s},
        {"c": (0, -0.004 * s, hz + 0.22 * s),  "rx": 0.128 * s, "ry": 0.138 * s, "n": 16, "w": hw, "keel_front": 0.026 * s},
        {"c": (0,  0.002 * s, hz + 0.280 * s), "rx": 0.102 * s, "ry": 0.114 * s, "n": 16, "w": hw},
    ], color=c_p, ring_colors=[c_p_d, c_p_hi, c_p], cap_bottom=True, cap_top=True, smooth=False)
    mb_plate.add_box((0.0, -0.160 * s, hz + 0.170 * s), (0.195 * s, 0.048 * s, 0.034 * s), color=c_p_hi, bevel=0.006 * s, weights=hw, smooth=False)
    mb_plate.add_box((0.0, -0.158 * s, hz + 0.072 * s), (0.172 * s, 0.048 * s, 0.074 * s), color=c_p_d, bevel=0.008 * s, weights=hw, smooth=False)
    mb_plate.add_box((0.0, -0.175 * s, hz + 0.125 * s), (0.024 * s, 0.024 * s, 0.098 * s), color=c_edge, weights=hw, smooth=False)
    add_barrows_eyes(mb_glow, hz, 0.0, s, c_glow, z_off=0.130, y_off=-0.160, x_off=0.048, w_r=0.024)

    # Dharok's Iconic Thick FLAT-EDGED Curved Battle Horns
    for sx in (-1.0, 1.0):
        add_curved_tube(
            mb_plate,
            [
                ((sx * 0.105 * s, -0.01 * s, hz + 0.205 * s), 0.046 * s, 0.025 * s, hw),
                ((sx * 0.235 * s, -0.02 * s, hz + 0.238 * s), 0.040 * s, 0.022 * s, hw),
                ((sx * 0.320 * s, -0.06 * s, hz + 0.325 * s), 0.030 * s, 0.016 * s, hw),
                ((sx * 0.285 * s, -0.11 * s, hz + 0.445 * s), 0.012 * s, 0.008 * s, hw),
            ],
            color=c_p_d, tip_color=c_edge, n_sides=8, cap_end=True, smooth=False,
        )

    # MASSIVE CONVEX SPIKED PAULDRONS
    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_convex_pauldron(
            mb_plate, sx, (sx * 0.268 * s, 0.0, g["z_sh"] + 0.015 * s), s,
            c_p, c_p_hi, {"Chest": 0.45, f"Shoulder_{side}": 0.25, f"UpperArm_{side}": 0.30},
            tiers=3, spikes=3, size_mult=1.20,
        )

    add_tattered_cloak(
        mb_cloth, origin=(0.0, 0.152 * s, g["z_sh"] + 0.03 * s),
        length=1.10 * s, width_top=0.25 * s, width_bot=0.38 * s,
        color="#362F28", inner_color="#4E463B", trim_color=c_p_hi,
        w_top={"Cape_Back": 1.0}, w_mid={"Cape_Mid": 1.0}, w_hem={"Cape_Hem": 1.0}, tattered=True,
    )

    # COLOSSAL CURVED TWO-HANDED DHAROK'S GREATAXE (angled 42 deg outward so massive crescent blade shines from front & 3/4!)
    hr = Vector(g["hand_r"])
    wr = {"Weapon_R": 1.0}
    haft_pts = [
        (hr + Vector(( 0.08 * s,  0.30 * s, -0.44 * s)), 0.025 * s, 0.027 * s, wr),
        (hr + Vector(( 0.04 * s,  0.14 * s, -0.20 * s)), 0.026 * s, 0.028 * s, wr),
        (hr + Vector(( 0.00 * s,  0.00 * s,  0.00 * s)), 0.028 * s, 0.030 * s, wr),
        (hr + Vector((-0.05 * s, -0.16 * s,  0.26 * s)), 0.030 * s, 0.033 * s, wr),
        (hr + Vector((-0.09 * s, -0.28 * s,  0.56 * s)), 0.033 * s, 0.036 * s, wr),
        (hr + Vector((-0.11 * s, -0.34 * s,  0.86 * s)), 0.036 * s, 0.040 * s, wr),
        (hr + Vector((-0.10 * s, -0.32 * s,  1.08 * s)), 0.028 * s, 0.032 * s, wr),
    ]
    add_curved_tube(mb_cloth, haft_pts, color=c_wood, tip_color="#281E16", n_sides=10, smooth=True)
    mb_plate.add_cone(
        hr + Vector((0.08 * s, 0.30 * s, -0.44 * s)),
        0.034 * s, 0.0, 0.11 * s, color=c_p_hi, n_sides=6, weights=wr,
        rot_euler=(math.radians(144), math.radians(-10), 0), smooth=False,
    )
    for idx in (1, 3, 5):
        p = Vector(haft_pts[idx][0])
        mb_plate.add_ring(p, 0.036 * s, 0.011 * s, color=c_p_hi, major_seg=8, minor_seg=5, weights=wr, rot_euler=(math.radians(30), 0, 0), smooth=False)

    # Colossal Sweeping Crescent Bearded Greataxe Blade turned 42 deg around Z so the HUGE blade face pops heroically!
    head_c = Vector(haft_pts[5][0])
    blade_fwd = Vector((-0.68, -0.73, 0.0)).normalized()   # outward-forward!
    blade_side = Vector((0.73, -0.68, 0.0)).normalized()   # thickness normal!
    mb_plate.add_box(head_c + Vector((0, 0, 0.02 * s)), (0.105 * s, 0.145 * s, 0.36 * s), color=c_p_d, bevel=0.014 * s, weights=wr, rot_euler=(0, 0, math.radians(-42)), smooth=False)
    mb_plate.add_cone(head_c + Vector((0, 0, 0.23 * s)), 0.040 * s, 0.0, 0.22 * s, color=c_edge, n_sides=6, weights=wr, smooth=False)
    # Counter-spike beak on back of socket
    q_bk = Vector((0, 0, 1)).rotation_difference(-blade_fwd)
    mb_plate.add_cone(head_c - blade_fwd * (0.07 * s) + Vector((0, 0, 0.05 * s)), 0.046 * s, 0.0, 0.24 * s, color=c_p_hi, n_sides=6, weights=wr, rot_euler=q_bk.to_euler("XYZ"), smooth=False)
    # Dramatic huge curved bearded crescent blade loft (concave executioner sweep!)
    axe_rings = []
    for reach, zt, zb, ht in (
        (0.05,  0.20, -0.15, 0.038),
        (0.16,  0.29, -0.22, 0.032),
        (0.28,  0.41, -0.35, 0.024),
        (0.42,  0.50, -0.45, 0.014),
        (0.52,  0.55, -0.50, 0.004),
    ):
        c_row = head_c + blade_fwd * (reach * s)
        pts = [
            c_row - blade_side * (ht * s) + Vector((0, 0, zb * s)),
            c_row + blade_side * (ht * s) + Vector((0, 0, zb * s)),
            c_row + blade_side * (ht * s) + Vector((0, 0, zt * s)),
            c_row - blade_side * (ht * s) + Vector((0, 0, zt * s)),
        ]
        axe_rings.append((pts, wr))
    mb_plate.add_loft(axe_rings, color=c_p, ring_colors=[c_p_d, c_p, c_p_hi, c_edge], cap_bottom=True, cap_top=True, smooth=False)
    # Glowing Barrows rune etchings on both cheeks of the greataxe blade
    for sx in (-1.0, 1.0):
        mb_glow.add_box(
            head_c + blade_fwd * (0.24 * s) + blade_side * (sx * 0.031 * s) + Vector((0, 0, 0.02 * s)),
            (0.008 * s, 0.16 * s, 0.038 * s), color=c_glow, weights=wr, rot_euler=(0, 0, math.radians(-42)), smooth=False,
        )

    mb_cloth.finalize(make_hdos_material("HDOS_Dharok_Cloth", pbr="matte"), arm_obj)
    mb_plate.finalize(make_hdos_material("HDOS_Dharok_Plate", pbr="metal"), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_Dharok_Glow", pbr="emissive", emissive_hex="#5CFFAE", emissive_strength=1.9), arm_obj)

    author_barrows_clips(arm_obj, scale=s, style="dharok_axe")
    out = NPC_OUT_DIR / "barrows_dharok.glb"
    export_glb(out)
    return out


# ==============================================================================
# 3. BARROWS AHRIM (Pointed Hooded Cowl, Tattered Layered Robes, Arcane Staff!)
# ==============================================================================
def build_barrows_ahrim_glb():
    clear_scene()
    s = 1.08
    arm_obj = create_armature(
        "BarrowsAhrimRig",
        make_human_bone_defs(scale=s, shoulder_w=0.225, hip_x=0.104, cape_chain=True),
    )
    mb_robe = HdosMeshBuilder("Ahrim_Robes")
    mb_metal = HdosMeshBuilder("Ahrim_Metal")
    mb_arcane = HdosMeshBuilder("Ahrim_Arcane")

    c_r, c_r_hi, c_r_d = "#473E38", "#665A51", "#2A2420"
    c_trim, c_iron, c_iron_hi = "#5A5248", "#484440", "#7A736A"
    c_spec = "#829A94"

    g = build_barrows_base_body(
        mb_robe, mb_metal, s=s, shoulder_w=0.225, hip_x=0.104,
        chest_w=0.23, waist_w=0.145, hip_w=0.165, arm_r=1.02, leg_r=1.00,
        skin_col=c_spec, under_col=c_r, plate_col=c_iron, plate_hi=c_iron_hi, plate_d="#2B2724",
        armored_legs=False, armored_arms=False, robe_sleeves=True,
    )

    cw = {"Chest": 1.0}
    z_hip, z_spine, z_chest, z_neck, hz = g["z_hip"], g["z_spine"], g["z_chest"], g["z_neck"], g["z_head0"]
    # Layered Armored Mage Robetop with sculpted draped shoulder mantle
    mb_robe.add_loft([
        {"c": (0, 0.0, z_hip + 0.02 * s),          "rx": 0.195 * s, "ry": 0.138 * s, "n": 16, "w": {"Pelvis": 0.8, "Spine": 0.2}, "flute_amp": 0.04, "flute_freq": 8},
        {"c": (0, -0.006 * s, z_spine + 0.05 * s), "rx": 0.180 * s, "ry": 0.130 * s, "n": 16, "w": {"Spine": 0.8, "Chest": 0.2}, "flute_amp": 0.035, "flute_freq": 8},
        {"c": (0, -0.008 * s, z_chest + 0.05 * s), "rx": 0.248 * s, "ry": 0.154 * s, "n": 16, "w": cw},
        {"c": (0, -0.004 * s, z_neck - 0.02 * s),  "rx": 0.275 * s, "ry": 0.165 * s, "n": 16, "w": cw},
        {"c": (0,  0.002 * s, z_neck + 0.05 * s),  "rx": 0.162 * s, "ry": 0.146 * s, "n": 16, "w": {"Chest": 0.65, "Neck": 0.35}},
    ], color=c_r, ring_colors=[c_r_d, c_r, c_r_hi, c_trim], cap_bottom=True, cap_top=True, smooth=True)

    # Armored bronze-iron mage chest plastron strips, convex shoulder mantle & occult clasp
    for sx in (-1.0, 1.0):
        mb_metal.add_armor_plate(
            center=(sx * 0.112 * s, -0.152 * s, z_chest + 0.08 * s),
            width=0.118 * s, height=0.26 * s, depth=0.022 * s,
            color=c_iron, trim_color=c_iron_hi, curvature=0.22,
            weights=cw, rot_euler=(0, 0, sx * math.radians(-18)),
        )
        add_convex_pauldron(
            mb_metal, sx, (sx * 0.232 * s, 0.0, g["z_sh"] + 0.02 * s), s,
            c_iron, c_iron_hi, {"Chest": 0.5, f"Shoulder_{'L' if sx > 0 else 'R'}": 0.25, f"UpperArm_{'L' if sx > 0 else 'R'}": 0.25},
            tiers=2, spikes=0, size_mult=0.95,
        )
    # Waist sash + glowing arcane chest rune amulet + iron belt buckle
    mb_arcane.add_lobe((0.0, -0.166 * s, z_chest + 0.10 * s), (0.028 * s, 0.018 * s, 0.036 * s), "#C484FF", cw, subdiv=1, smooth=True, ao_strength=0.02)
    mb_robe.add_loft([
        {"c": (0, 0.0, z_hip - 0.01 * s), "rx": 0.208 * s, "ry": 0.150 * s, "n": 16, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, z_hip + 0.07 * s), "rx": 0.202 * s, "ry": 0.146 * s, "n": 16, "w": {"Pelvis": 0.8, "Spine": 0.2}},
    ], color=c_r_d, cap_bottom=True, cap_top=True, smooth=True)
    mb_metal.add_ring((0.0, -0.158 * s, z_hip + 0.03 * s), 0.046 * s, 0.014 * s, color=c_iron_hi, major_seg=10, minor_seg=6, weights={"Pelvis": 1.0}, rot_euler=(math.radians(90), 0, 0), smooth=False)
    mb_robe.add_armor_plate((0.0, -0.198 * s, z_hip - 0.26 * s), 0.160 * s, 0.50 * s, 0.022 * s, color=c_r_hi, trim_color=c_r_d, curvature=0.14, weights={"Pelvis": 0.7, "Thigh_L": 0.15, "Thigh_R": 0.15})

    # FLARED TATTERED LAYERED BARROWS ROBESKIRT (high-res fluted folds + metal lappets)
    mb_robe.add_loft([
        {"c": (0, 0.0, z_hip + 0.01 * s), "rx": 0.202 * s, "ry": 0.148 * s, "n": 18, "w": {"Pelvis": 0.9, "Spine": 0.1}, "flute_amp": 0.038, "flute_freq": 9},
        {"c": (0, 0.0, z_hip - 0.24 * s), "rx": 0.248 * s, "ry": 0.192 * s, "n": 18, "w": {"Pelvis": 0.65, "Thigh_L": 0.175, "Thigh_R": 0.175}, "flute_amp": 0.058, "flute_freq": 9},
        {"c": (0, 0.0, z_hip - 0.50 * s), "rx": 0.298 * s, "ry": 0.232 * s, "n": 18, "w": {"Pelvis": 0.35, "Thigh_L": 0.20, "Thigh_R": 0.20, "Shin_L": 0.25}, "flute_amp": 0.078, "flute_freq": 9},
        {"c": (0, 0.0, 0.14 * s),         "rx": 0.340 * s, "ry": 0.268 * s, "n": 18, "w": {"Shin_L": 0.50, "Shin_R": 0.50}, "flute_amp": 0.098, "flute_freq": 9},
    ], color=c_r, ring_colors=[c_r_d, c_r, c_r_hi], cap_bottom=False, cap_top=True, smooth=True)
    for i in range(8):
        ang = 2.0 * math.pi * i / 8.0
        mb_metal.add_armor_plate(
            (math.cos(ang) * 0.275 * s, math.sin(ang) * 0.215 * s, z_hip - 0.36 * s),
            width=0.095 * s, height=0.22 * s, depth=0.018 * s, color=c_iron, trim_color=c_iron_hi,
            curvature=0.14, weights={"Pelvis": 0.5, "Thigh_L": 0.5} if math.cos(ang) >= 0 else {"Pelvis": 0.5, "Thigh_R": 0.5},
            rot_euler=(math.radians(-12), 0, ang + math.pi * 0.5),
        )

    # ICONIC POINTED HOODED BARROWS MAGE COWL (open shadowed face framing blazing arcane eyes!)
    hw = {"Head": 1.0}
    mb_robe.add_loft([
        {"c": (0,  0.005 * s, hz - 0.03 * s), "rx": 0.155 * s, "ry": 0.152 * s, "n": 16, "w": {"Neck": 0.35, "Head": 0.65}, "front_y": 0.80},
        {"c": (0,  0.002 * s, hz + 0.08 * s), "rx": 0.152 * s, "ry": 0.158 * s, "n": 16, "w": hw, "front_y": 0.74},
        {"c": (0, -0.004 * s, hz + 0.20 * s), "rx": 0.142 * s, "ry": 0.165 * s, "n": 16, "w": hw, "front_y": 1.08},
        {"c": (0,  0.052 * s, hz + 0.31 * s), "rx": 0.088 * s, "ry": 0.115 * s, "n": 16, "w": hw},
        {"c": (0,  0.170 * s, hz + 0.41 * s), "rx": 0.026 * s, "ry": 0.034 * s, "n": 16, "w": hw},
    ], color=c_r, ring_colors=[c_r_d, c_r, c_r_hi, c_r_d], cap_bottom=True, cap_top=True, smooth=True)
    # Draped hood shoulder collar folds & metallic brow arch
    mb_robe.add_loft([
        {"c": (0, 0.0, z_neck - 0.04 * s), "rx": 0.285 * s, "ry": 0.210 * s, "n": 16, "w": cw, "flute_amp": 0.06, "flute_freq": 8},
        {"c": (0, 0.0, z_neck + 0.06 * s), "rx": 0.168 * s, "ry": 0.155 * s, "n": 16, "w": {"Chest": 0.5, "Neck": 0.5}},
    ], color=c_r_hi, ring_colors=[c_r_d], cap_bottom=True, cap_top=True, smooth=True)
    mb_robe.add_lobe((0.0, -0.105 * s, hz + 0.115 * s), (0.092 * s, 0.042 * s, 0.095 * s), "#0E0A12", hw, subdiv=2, smooth=True, ao_strength=0.05)
    mb_metal.add_armor_plate((0.0, -0.172 * s, hz + 0.210 * s), 0.215 * s, 0.038 * s, 0.020 * s, color=c_iron_hi, trim_color=c_iron, curvature=0.38, weights=hw)
    # Clearly visible piercing glowing violet-arcane eyes beneath overhanging hood!
    add_barrows_eyes(mb_arcane, hz, 0.0, s, "#E0B4FF", z_off=0.130, y_off=-0.156, x_off=0.044, w_r=0.026)

    add_tattered_cloak(
        mb_robe, origin=(0.0, 0.148 * s, g["z_sh"] + 0.04 * s),
        length=1.12 * s, width_top=0.22 * s, width_bot=0.35 * s,
        color=c_r_d, inner_color=c_r, trim_color=c_r_hi,
        w_top={"Cape_Back": 1.0}, w_mid={"Cape_Mid": 1.0}, w_hem={"Cape_Hem": 1.0}, tattered=True,
    )

    # GLOWING DARK ARCANE AHRIM'S STAFF
    hr = Vector(g["hand_r"])
    wr = {"Weapon_R": 1.0}
    staff_pts = [
        (hr + Vector((0.02 * s,  0.14 * s, -0.56 * s)), 0.021 * s, 0.021 * s, wr),
        (hr + Vector((0.01 * s,  0.07 * s, -0.26 * s)), 0.023 * s, 0.023 * s, wr),
        (hr + Vector((0.00 * s,  0.00 * s,  0.00 * s)), 0.025 * s, 0.025 * s, wr),
        (hr + Vector((-0.01 * s, -0.09 * s,  0.34 * s)), 0.026 * s, 0.026 * s, wr),
        (hr + Vector((0.00 * s, -0.18 * s,  0.68 * s)), 0.029 * s, 0.029 * s, wr),
        (hr + Vector((0.00 * s, -0.23 * s,  0.96 * s)), 0.034 * s, 0.034 * s, wr),
    ]
    add_curved_tube(mb_metal, staff_pts, color=c_iron, tip_color=c_iron_hi, n_sides=10, flute_amp=0.09, flute_freq=5, smooth=False)
    st_top = Vector(staff_pts[-1][0])
    mb_metal.add_cone(Vector(staff_pts[0][0]), 0.026 * s, 0.0, 0.10 * s, color=c_iron_hi, n_sides=6, weights=wr, rot_euler=(math.radians(168), 0, 0), smooth=False)
    for idx in (1, 3, 5):
        mb_metal.add_ring(Vector(staff_pts[idx][0]), 0.040 * s, 0.013 * s, color=c_iron_hi, major_seg=10, minor_seg=5, weights=wr, smooth=False)
    for sx in (-1.0, 1.0):
        add_ribbed_horn(
            mb_metal,
            [
                (st_top + Vector((sx * 0.025 * s, 0.0, 0.01 * s)), 0.026 * s),
                (st_top + Vector((sx * 0.125 * s, -0.02 * s, 0.10 * s)), 0.020 * s),
                (st_top + Vector((sx * 0.145 * s, -0.04 * s, 0.24 * s)), 0.014 * s),
                (st_top + Vector((sx * 0.070 * s, -0.05 * s, 0.35 * s)), 0.004 * s),
            ],
            color_base=c_iron, color_tip=c_iron_hi, weights=wr, n_sides=8, smooth=False,
        )
    orb_c = st_top + Vector((0.0, -0.03 * s, 0.18 * s))
    mb_arcane.add_lobe(orb_c, (0.072 * s, 0.072 * s, 0.090 * s), "#C880FF", wr, subdiv=2, smooth=True, ao_strength=0.02)
    mb_arcane.add_ring(orb_c, 0.100 * s, 0.011 * s, color="#E8C0FF", major_seg=14, minor_seg=6, weights=wr, rot_euler=(math.radians(55), math.radians(25), 0), smooth=True, ao_strength=0.02)
    mb_arcane.add_ring(orb_c, 0.096 * s, 0.009 * s, color="#B060FF", major_seg=12, minor_seg=5, weights=wr, rot_euler=(math.radians(-45), math.radians(-30), 0), smooth=True, ao_strength=0.02)

    mb_robe.finalize(make_hdos_material("HDOS_Ahrim_Robes", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Ahrim_Metal", pbr="metal"), arm_obj)
    mb_arcane.finalize(make_hdos_material("HDOS_Ahrim_Arcane", pbr="emissive", emissive_hex="#9A4EFF", emissive_strength=2.15), arm_obj)

    author_barrows_clips(arm_obj, scale=s, style="ahrim_staff")
    out = NPC_OUT_DIR / "barrows_ahrim.glb"
    export_glb(out)
    return out


# ==============================================================================
# 4. BARROWS KARIL (Spiked Coif, Studded Leathers, Heavy Repeating Crossbow!)
# ==============================================================================
def build_barrows_karil_glb():
    clear_scene()
    s = 1.06
    arm_obj = create_armature(
        "BarrowsKarilRig",
        make_human_bone_defs(scale=s, shoulder_w=0.225, hip_x=0.104, hunch_y=-0.03, cape_chain=True),
    )
    mb_leather = HdosMeshBuilder("Karil_Leather")
    mb_iron = HdosMeshBuilder("Karil_Iron")
    mb_glow = HdosMeshBuilder("Karil_Glow")

    c_l, c_l_hi, c_l_d = "#3D332D", "#584A42", "#241E1A"
    c_ir, c_ir_hi, c_ir_d = "#525854", "#828A84", "#303432"
    c_spec, c_glow = "#7E9E90", "#68FFB8"

    g = build_barrows_base_body(
        mb_leather, mb_iron, s=s, shoulder_w=0.225, hip_x=0.104,
        chest_w=0.23, waist_w=0.145, hip_w=0.165, arm_r=1.02, leg_r=1.04,
        skin_col=c_spec, under_col=c_l_d, plate_col=c_ir, plate_hi=c_ir_hi, plate_d=c_ir_d,
        armored_legs=False, armored_arms=False, hunch_y=-0.03,
    )
    hy, hz = g["hy"], g["z_head0"]
    z_hip, z_spine, z_chest, z_neck = g["z_hip"], g["z_spine"], g["z_chest"], g["z_neck"]
    cw = {"Chest": 1.0}

    # DARK STUDDED BARROWS LEATHERTOP + QUILTED PANELS + BANDOLIER + IRON RIVETS
    mb_leather.add_loft([
        {"c": (0, 0.0, z_hip + 0.02 * s),        "rx": 0.178 * s, "ry": 0.128 * s, "n": 16, "w": {"Pelvis": 0.8, "Spine": 0.2}},
        {"c": (0, hy * 0.4, z_spine + 0.05 * s), "rx": 0.172 * s, "ry": 0.124 * s, "n": 16, "w": {"Spine": 0.8, "Chest": 0.2}},
        {"c": (0, hy * 0.8, z_chest + 0.05 * s), "rx": 0.246 * s, "ry": 0.150 * s, "n": 16, "w": cw, "keel_front": 0.026 * s},
        {"c": (0, hy, z_neck - 0.04 * s),        "rx": 0.256 * s, "ry": 0.150 * s, "n": 16, "w": cw},
        {"c": (0, hy, z_neck + 0.02 * s),        "rx": 0.148 * s, "ry": 0.122 * s, "n": 16, "w": {"Chest": 0.7, "Neck": 0.3}},
    ], color=c_l, ring_colors=[c_l_d, c_l, c_l_hi, c_l], cap_bottom=True, cap_top=True, smooth=True)

    # Diagonal studded ammo bandolier + reinforced leather chest plates + iron stud array
    add_curved_tube(
        mb_leather,
        [
            (( 0.18 * s, hy - 0.128 * s, z_neck - 0.04 * s), 0.032 * s, 0.016 * s, cw),
            (( 0.04 * s, hy - 0.168 * s, z_chest + 0.06 * s), 0.034 * s, 0.016 * s, cw),
            ((-0.12 * s, -0.142 * s,     z_spine + 0.02 * s), 0.032 * s, 0.016 * s, {"Spine": 0.7, "Pelvis": 0.3}),
        ],
        color=c_l_hi, n_sides=8, smooth=False,
    )
    for row_z, y_p in ((z_chest + 0.14 * s, hy - 0.160 * s), (z_chest + 0.04 * s, hy - 0.166 * s), (z_spine + 0.07 * s, hy * 0.5 - 0.136 * s)):
        for sx in (-0.13, -0.065, 0.0, 0.065, 0.13):
            mb_iron.add_lobe((sx * s, y_p, row_z), (0.015 * s, 0.013 * s, 0.015 * s), c_ir_hi, cw if row_z > z_chest else {"Spine": 1.0}, subdiv=1, smooth=False)

    # Convex spiked leather shoulder guards + studded bracers + leather shin guards
    for side, sx in (("L", 1.0), ("R", -1.0)):
        sw_w = {"Chest": 0.45, f"Shoulder_{side}": 0.25, f"UpperArm_{side}": 0.30}
        add_convex_pauldron(mb_leather, sx, (sx * 0.232 * s, hy, g["z_sh"] + 0.015 * s), s, c_l_hi, c_l_d, sw_w, tiers=2, spikes=0, size_mult=0.98)
        for sp_y in (-0.055, 0.0, 0.055):
            mb_iron.add_cone((sx * 0.285 * s, hy + sp_y * s, g["z_sh"] + 0.072 * s), 0.018 * s, 0.0, 0.098 * s, color=c_ir_hi, n_sides=6, weights=sw_w, rot_euler=(sp_y * 4.0, sx * math.radians(32), 0), smooth=False)
        fa_b = f"Forearm_{side}"
        mb_leather.add_limb([
            ((sx * (g["sw"] + 0.028 * s), hy + 0.006 * s, g["z_elb"] - 0.03 * s), 0.058 * s, 0.058 * s, {fa_b: 1.0}),
            ((sx * (g["sw"] + 0.035 * s), hy - 0.018 * s, g["z_wri"] + 0.01 * s), 0.050 * s, 0.050 * s, {fa_b: 0.8, f"Hand_{side}": 0.2}),
        ], color=c_l_hi, n_sides=10, smooth=True)
        # Studded leather shin greaves & knee pads
        sh_b = f"Shin_{side}"
        mb_leather.add_box((sx * g["hx"], -0.070 * s, g["z_knee"]), (0.088 * s, 0.044 * s, 0.092 * s), color=c_l_hi, bevel=0.012 * s, weights={f"Thigh_{side}": 0.5, sh_b: 0.5}, smooth=True)

    # DARK STUDDED LEATHERSKIRT + BELT POUCHES + BOLT QUIVER
    mb_leather.add_loft([
        {"c": (0, 0.0, z_hip + 0.04 * s), "rx": 0.198 * s, "ry": 0.145 * s, "n": 16, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, z_hip - 0.16 * s), "rx": 0.236 * s, "ry": 0.175 * s, "n": 16, "w": {"Pelvis": 0.6, "Thigh_L": 0.2, "Thigh_R": 0.2}, "flute_amp": 0.055, "flute_freq": 8},
        {"c": (0, 0.0, z_hip - 0.38 * s), "rx": 0.274 * s, "ry": 0.202 * s, "n": 16, "w": {"Pelvis": 0.4, "Thigh_L": 0.3, "Thigh_R": 0.3}, "flute_amp": 0.075, "flute_freq": 8},
    ], color=c_l, ring_colors=[c_l_d, c_l_hi], cap_bottom=False, cap_top=True, smooth=True)
    for i in range(10):
        ang = 2.0 * math.pi * i / 10.0
        mb_iron.add_lobe((math.cos(ang) * 0.264 * s, math.sin(ang) * 0.194 * s, z_hip - 0.33 * s), (0.016 * s, 0.016 * s, 0.016 * s), c_ir_hi, {"Pelvis": 1.0}, subdiv=1, smooth=False)
    for sx in (-1.0, 1.0):
        mb_leather.add_box((sx * 0.185 * s, -0.075 * s, z_hip - 0.02 * s), (0.076 * s, 0.095 * s, 0.115 * s), color=c_l_hi, bevel=0.014 * s, weights={"Pelvis": 1.0}, smooth=True)
    mb_iron.add_box((0.0, -0.158 * s, z_hip + 0.03 * s), (0.084 * s, 0.036 * s, 0.072 * s), color=c_ir_hi, bevel=0.008 * s, weights={"Pelvis": 1.0}, smooth=False)

    # Back bolt-rack quiver
    add_curved_tube(
        mb_leather,
        [
            (( 0.11 * s, hy + 0.165 * s, z_spine + 0.06 * s), 0.060 * s, 0.046 * s, cw),
            ((-0.07 * s, hy + 0.178 * s, z_neck  + 0.05 * s), 0.068 * s, 0.052 * s, cw),
        ],
        color=c_l_hi, n_sides=10, smooth=True,
    )
    for bx in (-0.03, 0.0, 0.03):
        mb_iron.add_cone(((-0.07 + bx) * s, hy + 0.178 * s, z_neck + 0.05 * s), 0.012 * s, 0.0, 0.12 * s, color=c_ir_hi, n_sides=6, weights=cw, rot_euler=(0, math.radians(-22), 0), smooth=False)

    # ICONIC SPIKED LEATHER COIF
    hw = {"Head": 1.0}
    hy_h = hy * 1.15
    mb_leather.add_loft([
        {"c": (0, hy_h - 0.015 * s, hz - 0.02 * s), "rx": 0.120 * s, "ry": 0.132 * s, "n": 16, "w": hw},
        {"c": (0, hy_h - 0.012 * s, hz + 0.10 * s), "rx": 0.124 * s, "ry": 0.140 * s, "n": 16, "w": hw, "front_y": 1.08},
        {"c": (0, hy_h - 0.004 * s, hz + 0.21 * s), "rx": 0.114 * s, "ry": 0.130 * s, "n": 16, "w": hw},
        {"c": (0, hy_h + 0.022 * s, hz + 0.30 * s), "rx": 0.054 * s, "ry": 0.074 * s, "n": 16, "w": hw},
    ], color=c_l, ring_colors=[c_l_d, c_l, c_l_hi], cap_bottom=True, cap_top=True, smooth=True)
    mb_leather.add_lobe((0.0, hy_h - 0.095 * s, hz + 0.115 * s), (0.074 * s, 0.038 * s, 0.078 * s), "#121010", hw, subdiv=1, smooth=True, ao_strength=0.05)
    mb_iron.add_armor_plate((0.0, hy_h - 0.148 * s, hz + 0.178 * s), 0.180 * s, 0.038 * s, 0.018 * s, color=c_ir_hi, trim_color=c_ir_d, curvature=0.36, weights=hw)
    # Row of bold curved iron mohawk spikes along coif crown ridge + side temple spikes
    for idx, (sy_o, sz_o, pitch) in enumerate(((-0.08, 0.23, 28), (-0.02, 0.285, 8), (0.05, 0.295, -16), (0.11, 0.25, -42))):
        mb_iron.add_cone(
            (0.0, hy_h + sy_o * s, hz + sz_o * s), 0.020 * s, 0.0, (0.120 - 0.01 * abs(idx - 1)) * s,
            color=c_ir_hi, n_sides=6, weights=hw, rot_euler=(math.radians(pitch), 0.0, 0.0), smooth=False,
        )
    for sx in (-1.0, 1.0):
        mb_iron.add_cone((sx * 0.108 * s, hy_h - 0.02 * s, hz + 0.20 * s), 0.018 * s, 0.0, 0.105 * s, color=c_ir_hi, n_sides=6, weights=hw, rot_euler=(0, sx * math.radians(52), 0), smooth=False)
    add_barrows_eyes(mb_glow, hz, hy_h, s, c_glow, z_off=0.132, y_off=-0.132, x_off=0.040, w_r=0.023)

    add_tattered_cloak(
        mb_leather, origin=(0.0, hy + 0.142 * s, g["z_sh"] + 0.02 * s),
        length=0.92 * s, width_top=0.20 * s, width_bot=0.32 * s,
        color=c_l_d, inner_color=c_l, trim_color=c_l_hi,
        w_top={"Cape_Back": 1.0}, w_mid={"Cape_Mid": 1.0}, w_hem={"Cape_Hem": 1.0}, tattered=True,
    )

    # HEAVY REPEATING KARIL'S CROSSBOW
    hr = Vector(g["hand_r"])
    wr = {"Weapon_R": 1.0}
    xb_c = hr + Vector((0.02 * s, -0.18 * s, 0.02 * s))
    mb_leather.add_box(xb_c + Vector((0, 0.14 * s, -0.02 * s)), (0.070 * s, 0.34 * s, 0.090 * s), color=c_l_hi, bevel=0.012 * s, weights=wr, smooth=False)
    mb_iron.add_box(xb_c + Vector((0, -0.18 * s, 0.01 * s)), (0.084 * s, 0.46 * s, 0.074 * s), color=c_ir, bevel=0.012 * s, weights=wr, smooth=False)
    mb_iron.add_box(xb_c + Vector((0, -0.08 * s, 0.108 * s)), (0.098 * s, 0.23 * s, 0.118 * s), color=c_ir_d, bevel=0.012 * s, weights=wr, smooth=False)
    mb_iron.add_box(xb_c + Vector((0, -0.08 * s, 0.172 * s)), (0.110 * s, 0.24 * s, 0.024 * s), color=c_ir_hi, bevel=0.005 * s, weights=wr, smooth=False)
    mb_iron.add_ring(xb_c + Vector((0, 0.06 * s, -0.055 * s)), 0.038 * s, 0.009 * s, color=c_ir_hi, major_seg=10, minor_seg=5, weights=wr, rot_euler=(0, math.radians(90), 0), smooth=False)
    for sx in (-1.0, 1.0):
        add_curved_tube(
            mb_iron,
            [
                (xb_c + Vector((sx * 0.03 * s, -0.35 * s, 0.02 * s)), 0.026 * s, 0.034 * s, wr),
                (xb_c + Vector((sx * 0.20 * s, -0.31 * s, 0.02 * s)), 0.022 * s, 0.030 * s, wr),
                (xb_c + Vector((sx * 0.36 * s, -0.21 * s, 0.02 * s)), 0.015 * s, 0.022 * s, wr),
                (xb_c + Vector((sx * 0.45 * s, -0.25 * s, 0.02 * s)), 0.009 * s, 0.013 * s, wr),
            ],
            color=c_ir_hi, tip_color=c_ir_d, n_sides=8, smooth=False,
        )
        add_curved_tube(
            mb_leather,
            [(xb_c + Vector((sx * 0.44 * s, -0.24 * s, 0.02 * s)), 0.006 * s, 0.006 * s, wr),
             (xb_c + Vector((0.0, -0.02 * s, 0.02 * s)), 0.006 * s, 0.006 * s, wr)],
            color="#B8B09C", n_sides=6, smooth=False,
        )
    mb_glow.add_cone(xb_c + Vector((0.0, -0.41 * s, 0.02 * s)), 0.017 * s, 0.0, 0.15 * s, color=c_glow, n_sides=6, weights=wr, rot_euler=(math.radians(90), 0, 0), smooth=False)

    mb_leather.finalize(make_hdos_material("HDOS_Karil_Leather", pbr="matte"), arm_obj)
    mb_iron.finalize(make_hdos_material("HDOS_Karil_Iron", pbr="metal"), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_Karil_Glow", pbr="emissive", emissive_hex="#5CFFAE", emissive_strength=1.9), arm_obj)

    author_barrows_clips(arm_obj, scale=s, style="karil_xbow")
    out = NPC_OUT_DIR / "barrows_karil.glb"
    export_glb(out)
    return out


# ==============================================================================
# 5. BARROWS VERAC (Tall Curved-Horn Helm, Diagonal Brassard, Swinging Flail!)
# ==============================================================================
def build_barrows_verac_glb():
    clear_scene()
    s = 1.09
    bones = make_human_bone_defs(scale=s, shoulder_w=0.25, hip_x=0.110, cape_chain=True)
    sw = 0.25 * s
    z_hand = (0.86 + 0.16 + 0.20 + 0.22 - 0.04 - 0.27 - 0.25 - 0.10) * s
    flail_top = Vector((-sw - 0.035 * s, -0.44 * s, z_hand + 0.56 * s))
    flail_mid = flail_top + Vector((0.0, -0.05 * s, -0.26 * s))
    flail_ball = flail_mid + Vector((0.0, -0.04 * s, -0.24 * s))
    bones.extend([
        ("Flail_Chain", flail_top, flail_mid, "Weapon_R", None),
        ("Flail_Head",  flail_mid, flail_ball, "Flail_Chain", None),
    ])
    arm_obj = create_armature("BarrowsVeracRig", bones)

    mb_flesh = HdosMeshBuilder("Verac_FleshCloth")
    mb_plate = HdosMeshBuilder("Verac_Plate")
    mb_glow = HdosMeshBuilder("Verac_Glow")

    c_p, c_p_hi, c_p_d = "#556066", "#809098", "#2E353A"
    c_spec, c_leather, c_glow, c_horn = "#86A49C", "#362C28", "#68FFB8", "#C8C4B4"

    g = build_barrows_base_body(
        mb_flesh, mb_plate, s=s, shoulder_w=0.25, hip_x=0.110,
        chest_w=0.265, waist_w=0.158, hip_w=0.178, arm_r=1.18, leg_r=1.15,
        skin_col=c_spec, under_col="#2E3634", plate_col=c_p, plate_hi=c_p_hi, plate_d=c_p_d,
        bare_chest=True, bare_right_arm=True, armored_legs=True, armored_arms=True,
    )
    hz = g["z_head0"]
    z_hip, z_spine, z_chest, z_neck = g["z_hip"], g["z_spine"], g["z_chest"], g["z_neck"]
    cw = {"Chest": 1.0}

    # ICONIC VERAC'S BRASSARD: Convex Left Spiked Pauldron + Diagonal Chain-Strap across Bare Chest!
    add_convex_pauldron(
        mb_plate, 1.0, (0.258 * s, 0.0, g["z_sh"] + 0.015 * s), s,
        c_p, c_p_hi, {"Chest": 0.45, "Shoulder_L": 0.25, "UpperArm_L": 0.30},
        tiers=3, spikes=2, size_mult=1.22,
    )
    for sy_sign in (-1.0, 1.0):
        strap_pts = [
            (( 0.21 * s, sy_sign * 0.128 * s, z_neck - 0.02 * s), 0.044 * s, 0.018 * s, cw),
            (( 0.09 * s, sy_sign * 0.162 * s, z_chest + 0.08 * s), 0.048 * s, 0.018 * s, cw),
            ((-0.04 * s, sy_sign * 0.150 * s, z_spine + 0.06 * s), 0.046 * s, 0.018 * s, {"Spine": 0.8, "Chest": 0.2}),
            ((-0.16 * s, sy_sign * 0.134 * s, z_hip + 0.05 * s),   0.042 * s, 0.018 * s, {"Pelvis": 0.75, "Spine": 0.25}),
        ]
        add_curved_tube(mb_plate, strap_pts, color=c_p_hi, tip_color=c_p_d, n_sides=6, smooth=False)
        for i in range(4):
            t = (i + 0.5) / 4.0
            p_link = Vector(strap_pts[0][0]).lerp(Vector(strap_pts[-1][0]), t) + Vector((0, sy_sign * 0.024 * s, 0))
            mb_plate.add_ring(
                p_link, 0.024 * s, 0.008 * s, color=c_horn, major_seg=8, minor_seg=4,
                weights=cw if t < 0.55 else {"Spine": 0.7, "Pelvis": 0.3},
                rot_euler=(math.radians(90), math.radians(45 if i % 2 == 0 else -45), 0), smooth=False,
            )
    mb_plate.add_loft([
        {"c": (0, 0.0, z_hip - 0.01 * s), "rx": 0.198 * s, "ry": 0.138 * s, "n": 14, "w": {"Pelvis": 0.85, "Spine": 0.15}},
        {"c": (0, 0.0, z_hip + 0.08 * s), "rx": 0.195 * s, "ry": 0.136 * s, "n": 14, "w": {"Pelvis": 0.70, "Spine": 0.30}},
    ], color=c_p_d, cap_bottom=True, cap_top=True, smooth=False)
    mb_plate.add_box((0.0, -0.152 * s, z_hip + 0.035 * s), (0.095 * s, 0.036 * s, 0.082 * s), color=c_p_hi, bevel=0.008 * s, weights={"Pelvis": 1.0}, smooth=False)

    # HEAVY LAYERED VERAC'S PLATESKIRT (6 broad overlapping gothic panels -> crisp silhouette & clean tri budget!)
    add_plateskirt(mb_plate, g, s, c_p, c_p_hi, c_p_d, n_panels=6, length=0.45, chainskirt=False)

    # ICONIC VERAC TALL CURVED-HORN VISOR HELM
    hw = {"Head": 1.0}
    mb_plate.add_loft([
        {"c": (0, -0.010 * s, hz - 0.015 * s), "rx": 0.106 * s, "ry": 0.122 * s, "n": 14, "w": hw, "keel_front": 0.034 * s},
        {"c": (0, -0.010 * s, hz + 0.11 * s),  "rx": 0.114 * s, "ry": 0.130 * s, "n": 14, "w": hw, "keel_front": 0.042 * s},
        {"c": (0, -0.005 * s, hz + 0.24 * s),  "rx": 0.108 * s, "ry": 0.124 * s, "n": 14, "w": hw, "keel_front": 0.030 * s},
        {"c": (0,  0.002 * s, hz + 0.33 * s),  "rx": 0.068 * s, "ry": 0.082 * s, "n": 14, "w": hw},
    ], color=c_p, ring_colors=[c_p_d, c_p_hi, c_p], cap_bottom=True, cap_top=True, smooth=False)
    mb_plate.add_box((0.0, -0.160 * s, hz + 0.175 * s), (0.145 * s, 0.042 * s, 0.026 * s), color=c_p_hi, bevel=0.006 * s, weights=hw, smooth=False)
    mb_plate.add_box((0.0, -0.166 * s, hz + 0.105 * s), (0.024 * s, 0.024 * s, 0.145 * s), color=c_p_hi, weights=hw, smooth=False)
    add_barrows_eyes(mb_glow, hz, 0.0, s, c_glow, z_off=0.138, y_off=-0.155, x_off=0.038, w_r=0.022)
    for sx in (-1.0, 1.0):
        add_ribbed_horn(
            mb_plate,
            [
                ((sx * 0.095 * s, -0.01 * s, hz + 0.23 * s), 0.034 * s),
                ((sx * 0.190 * s, -0.04 * s, hz + 0.31 * s), 0.026 * s),
                ((sx * 0.225 * s, -0.06 * s, hz + 0.44 * s), 0.018 * s),
                ((sx * 0.165 * s, -0.09 * s, hz + 0.56 * s), 0.005 * s),
            ],
            color_base=c_p_d, color_tip=c_horn, weights=hw, n_sides=8,
        )

    # SWINGING SPIKED BALL-AND-CHAIN VERAC'S FLAIL (lean forged 8x4 chain links -> sweet-spot tri budget!)
    hr = Vector(g["hand_r"])
    wr = {"Weapon_R": 1.0}
    w_ch = {"Flail_Chain": 1.0}
    w_hd = {"Flail_Head": 1.0}
    add_curved_tube(
        mb_flesh,
        [(hr + Vector((0.0, 0.24 * s, -0.28 * s)), 0.022 * s, 0.022 * s, wr),
         (hr, 0.024 * s, 0.024 * s, wr),
         (flail_top, 0.028 * s, 0.028 * s, wr)],
        color=c_leather, n_sides=8, smooth=True,
    )
    mb_plate.add_lobe(hr + Vector((0.0, 0.25 * s, -0.29 * s)), (0.034 * s, 0.034 * s, 0.034 * s), c_p_hi, wr, subdiv=1, smooth=False)
    mb_plate.add_ring(flail_top, 0.038 * s, 0.013 * s, color=c_p_hi, major_seg=8, minor_seg=4, weights=wr, rot_euler=(0, math.radians(90), 0), smooth=False)

    n_links = 6
    for i in range(n_links):
        t = (i + 0.5) / n_links
        if t < 0.55:
            lp = flail_top.lerp(flail_mid, t / 0.55)
            lw = w_ch
        else:
            lp = flail_mid.lerp(flail_ball, (t - 0.55) / 0.45)
            lw = {"Flail_Chain": 0.35, "Flail_Head": 0.65} if t < 0.80 else w_hd
        mb_plate.add_ring(
            lp, 0.032 * s, 0.010 * s, color=c_p_hi if i % 2 == 0 else c_p,
            major_seg=8, minor_seg=4, weights=lw,
            rot_euler=(0.0, math.radians(90), math.radians(90 if i % 2 == 1 else 0)), smooth=False,
        )

    ball_c = flail_ball + Vector((0.0, -0.02 * s, -0.06 * s))
    mb_plate.add_lobe(ball_c, (0.118 * s, 0.118 * s, 0.118 * s), c_p_d, w_hd, subdiv=2, smooth=False)
    mb_plate.add_ring(ball_c, 0.115 * s, 0.015 * s, color=c_p_hi, major_seg=10, minor_seg=4, weights=w_hd, smooth=False)
    spike_dirs = [
        (0, 0, -1), (1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0),
        (0.7, 0.7, -0.5), (-0.7, 0.7, -0.5), (0.7, -0.7, -0.5), (-0.7, -0.7, -0.5), (0.65, -0.65, 0.5),
    ]
    for dx, dy, dz in spike_dirs:
        v = Vector((dx, dy, dz)).normalized()
        q = Vector((0, 0, 1)).rotation_difference(v)
        mb_plate.add_cone(
            ball_c + v * (0.10 * s), 0.022 * s, 0.0, 0.108 * s,
            color=c_horn, n_sides=5, weights=w_hd, rot_euler=q.to_euler("XYZ"), smooth=False,
        )

    mb_flesh.finalize(make_hdos_material("HDOS_Verac_FleshCloth", pbr="matte"), arm_obj)
    mb_plate.finalize(make_hdos_material("HDOS_Verac_Plate", pbr="metal"), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_Verac_Glow", pbr="emissive", emissive_hex="#5CFFAE", emissive_strength=1.9), arm_obj)

    author_barrows_clips(arm_obj, scale=s, style="verac_flail", has_flail=True)
    out = NPC_OUT_DIR / "barrows_verac.glb"
    export_glb(out)
    return out


# ==============================================================================
# 6. BARROWS TORAG (Flat-Top Squared Helm, Fortress Plate, Dual Warhammers!)
# ==============================================================================
def build_barrows_torag_glb():
    clear_scene()
    s = 1.09
    arm_obj = create_armature(
        "BarrowsToragRig",
        make_human_bone_defs(scale=s, shoulder_w=0.275, hip_x=0.120, cape_chain=True),
    )
    mb_cloth = HdosMeshBuilder("Torag_Cloth")
    mb_plate = HdosMeshBuilder("Torag_Plate")
    mb_glow = HdosMeshBuilder("Torag_Glow")

    c_p, c_p_hi, c_p_d = "#4A525C", "#768290", "#292E34"
    c_spec, c_wood, c_glow = "#7C9892", "#3A2C22", "#68FFB8"

    g = build_barrows_base_body(
        mb_cloth, mb_plate, s=s, shoulder_w=0.275, hip_x=0.120,
        chest_w=0.29, waist_w=0.18, hip_w=0.195, arm_r=1.26, leg_r=1.26,
        skin_col=c_spec, under_col="#262A2E", plate_col=c_p, plate_hi=c_p_hi, plate_d=c_p_d,
    )
    add_barrows_cuirass(
        mb_plate, g, s, c_p, c_p_hi, c_p_d,
        chest_w=0.305, waist_w=0.198, keel=0.042, tassets=True,
    )
    cw = {"Chest": 1.0}
    for sx in (-1.0, 1.0):
        mb_plate.add_box(
            (sx * 0.128 * s, -0.172 * s, g["z_chest"] + 0.08 * s),
            (0.148 * s, 0.048 * s, 0.22 * s), color=c_p_hi, bevel=0.012 * s,
            weights=cw, rot_euler=(0, 0, sx * math.radians(14)), smooth=False,
        )

    # ICONIC TORAG FLAT-TOP SQUARED HEAVY IRON HELM
    hw = {"Head": 1.0}
    hz = g["z_head0"]
    mb_plate.add_box((0.0, -0.008 * s, hz + 0.135 * s), (0.248 * s, 0.270 * s, 0.272 * s), color=c_p, bevel=0.024 * s, weights=hw, smooth=False)
    mb_plate.add_box((0.0, -0.010 * s, hz + 0.275 * s), (0.280 * s, 0.296 * s, 0.046 * s), color=c_p_hi, bevel=0.012 * s, weights=hw, smooth=False)
    mb_plate.add_box((0.0, -0.152 * s, hz + 0.190 * s), (0.260 * s, 0.044 * s, 0.038 * s), color=c_p_hi, bevel=0.008 * s, weights=hw, smooth=False)
    mb_plate.add_box((0.0, -0.148 * s, hz + 0.072 * s), (0.214 * s, 0.048 * s, 0.088 * s), color=c_p_d, bevel=0.008 * s, weights=hw, smooth=False)
    for rx in (-0.056, 0.0, 0.056):
        mb_plate.add_box((rx * s, -0.170 * s, hz + 0.072 * s), (0.018 * s, 0.020 * s, 0.078 * s), color=c_p_hi, weights=hw, smooth=False)
    for sx in (-1.0, 1.0):
        mb_plate.add_box((sx * 0.142 * s, -0.01 * s, hz + 0.14 * s), (0.036 * s, 0.135 * s, 0.135 * s), color=c_p_hi, bevel=0.008 * s, weights=hw, smooth=False)
    add_barrows_eyes(mb_glow, hz, 0.0, s, c_glow, z_off=0.142, y_off=-0.148, x_off=0.052, w_r=0.024)

    # MASSIVE FORTRESS BOXY LAYERED PAULDRONS
    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_convex_pauldron(
            mb_plate, sx, (sx * 0.292 * s, 0.0, g["z_sh"] + 0.02 * s), s,
            c_p, c_p_hi, {"Chest": 0.45, f"Shoulder_{side}": 0.25, f"UpperArm_{side}": 0.30},
            tiers=3, spikes=0, size_mult=1.26, boxy=True,
        )

    add_tattered_cloak(
        mb_cloth, origin=(0.0, 0.160 * s, g["z_sh"] + 0.03 * s),
        length=1.08 * s, width_top=0.26 * s, width_bot=0.38 * s,
        color="#2B3038", inner_color="#3E4652", trim_color=c_p_hi,
        w_top={"Cape_Back": 1.0}, w_mid={"Cape_Mid": 1.0}, w_hem={"Cape_Hem": 1.0}, tattered=True,
    )

    # TWIN DUAL-WIELDED TORAG'S HAMMERS (angled outward & forward so BOTH anvil warhammers dominate!)
    for side, sx, h_pos, w_h in (
        ("R", -1.0, Vector(g["hand_r"]), {"Weapon_R": 1.0}),
        ("L",  1.0, Vector(g["hand_l"]), {"Hand_L": 1.0}),
    ):
        hm_dir = Vector((sx * 0.32, -0.82, 0.48)).normalized()
        p_butt = h_pos - hm_dir * (0.24 * s)
        p_head = h_pos + hm_dir * (0.58 * s)
        add_curved_tube(
            mb_cloth,
            [(p_butt, 0.025 * s, 0.025 * s, w_h), (h_pos, 0.028 * s, 0.028 * s, w_h), (p_head, 0.032 * s, 0.032 * s, w_h)],
            color=c_wood, n_sides=10, smooth=True,
        )
        q_hm = Vector((0, 0, 1)).rotation_difference(hm_dir)
        mb_plate.add_lobe(p_butt, (0.040 * s, 0.040 * s, 0.040 * s), c_p_hi, w_h, subdiv=2, smooth=False)
        mb_plate.add_ring(p_head - hm_dir * (0.07 * s), 0.044 * s, 0.015 * s, color=c_p_hi, major_seg=10, minor_seg=5, weights=w_h, rot_euler=q_hm.to_euler("XYZ"), smooth=False)
        # Colossal beveled double-headed octagonal anvil warhammer head!
        # Strike axis perpendicular to shaft (pointing up-forward & down-back)
        strike_axis = Vector((sx * -0.18, 0.50, 0.85)).normalized()
        q_head = Vector((0, 0, 1)).rotation_difference(strike_axis)
        e_head = q_head.to_euler("XYZ")
        mb_plate.add_box(p_head, (0.155 * s, 0.165 * s, 0.40 * s), color=c_p, bevel=0.028 * s, weights=w_h, rot_euler=e_head, smooth=False)
        for sz in (-1.0, 1.0):
            mb_plate.add_box(p_head + strike_axis * (sz * 0.205 * s), (0.182 * s, 0.192 * s, 0.052 * s), color=c_p_hi, bevel=0.012 * s, weights=w_h, rot_euler=e_head, smooth=False)
        mb_plate.add_cone(p_head + hm_dir * (0.08 * s), 0.038 * s, 0.0, 0.13 * s, color=c_p_hi, n_sides=6, weights=w_h, rot_euler=q_hm.to_euler("XYZ"), smooth=False)

    mb_cloth.finalize(make_hdos_material("HDOS_Torag_Cloth", pbr="matte"), arm_obj)
    mb_plate.finalize(make_hdos_material("HDOS_Torag_Plate", pbr="metal"), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_Torag_Glow", pbr="emissive", emissive_hex="#5CFFAE", emissive_strength=1.9), arm_obj)

    author_barrows_clips(arm_obj, scale=s, style="torag_hammers")
    out = NPC_OUT_DIR / "barrows_torag.glb"
    export_glb(out)
    return out


# ==============================================================================
# 7. BARROWS GUTHAN (Wide-Horned Helm, Barrel Plate, Chainskirt, Barbed Warspear!)
# ==============================================================================
def build_barrows_guthan_glb():
    clear_scene()
    s = 1.09
    arm_obj = create_armature(
        "BarrowsGuthanRig",
        make_human_bone_defs(scale=s, shoulder_w=0.255, hip_x=0.114, cape_chain=True),
    )
    mb_cloth = HdosMeshBuilder("Guthan_Cloth")
    mb_plate = HdosMeshBuilder("Guthan_Plate")
    mb_glow = HdosMeshBuilder("Guthan_Glow")

    c_p, c_p_hi, c_p_d = "#4D5C4E", "#758B76", "#2B342C"
    c_spec, c_wood, c_glow, c_horn = "#7CA894", "#3B2D22", "#58FFA4", "#CFC9B2"

    g = build_barrows_base_body(
        mb_cloth, mb_plate, s=s, shoulder_w=0.255, hip_x=0.114,
        chest_w=0.275, waist_w=0.185, hip_w=0.190, arm_r=1.18, leg_r=1.16,
        skin_col=c_spec, under_col="#273028", plate_col=c_p, plate_hi=c_p_hi, plate_d=c_p_d,
        barrel_belly=True,
    )
    add_barrows_cuirass(
        mb_plate, g, s, c_p, c_p_hi, c_p_d,
        chest_w=0.285, waist_w=0.195, keel=0.038, barrel=True, tassets=False,
    )
    add_plateskirt(mb_plate, g, s, c_p, c_p_hi, c_p_d, length=0.46, chainskirt=True)

    # ICONIC GUTHAN WIDE-HORNED HEAVY HELM (crisp visor slit, no brow overlap!)
    hw = {"Head": 1.0}
    hz = g["z_head0"]
    mb_plate.add_loft([
        {"c": (0, -0.010 * s, hz - 0.015 * s), "rx": 0.116 * s, "ry": 0.130 * s, "n": 16, "w": hw, "keel_front": 0.026 * s},
        {"c": (0, -0.008 * s, hz + 0.11 * s),  "rx": 0.126 * s, "ry": 0.140 * s, "n": 16, "w": hw, "keel_front": 0.030 * s},
        {"c": (0, -0.004 * s, hz + 0.21 * s),  "rx": 0.118 * s, "ry": 0.132 * s, "n": 16, "w": hw},
        {"c": (0,  0.004 * s, hz + 0.290 * s), "rx": 0.072 * s, "ry": 0.088 * s, "n": 16, "w": hw},
    ], color=c_p, ring_colors=[c_p_d, c_p_hi, c_p], cap_bottom=True, cap_top=True, smooth=False)
    mb_plate.add_box((0.0, -0.152 * s, hz + 0.172 * s), (0.184 * s, 0.044 * s, 0.028 * s), color=c_p_hi, bevel=0.006 * s, weights=hw, smooth=False)
    mb_plate.add_box((0.0, -0.154 * s, hz + 0.068 * s), (0.168 * s, 0.044 * s, 0.072 * s), color=c_p_d, bevel=0.008 * s, weights=hw, smooth=False)
    add_barrows_eyes(mb_glow, hz, 0.0, s, c_glow, z_off=0.130, y_off=-0.158, x_off=0.046, w_r=0.023)

    # Guthan's Iconic WIDE OUTWARD-SWEEPING BULL HORNS
    for sx in (-1.0, 1.0):
        add_ribbed_horn(
            mb_plate,
            [
                ((sx * 0.105 * s, -0.01 * s, hz + 0.20 * s), 0.042 * s),
                ((sx * 0.250 * s, -0.02 * s, hz + 0.22 * s), 0.034 * s),
                ((sx * 0.385 * s, -0.06 * s, hz + 0.28 * s), 0.022 * s),
                ((sx * 0.435 * s, -0.14 * s, hz + 0.36 * s), 0.005 * s),
            ],
            color_base=c_p_d, color_tip=c_horn, weights=hw, n_sides=10,
        )

    # Convex heavy rounded 3-tier pauldrons
    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_convex_pauldron(
            mb_plate, sx, (sx * 0.260 * s, 0.0, g["z_sh"] + 0.015 * s), s,
            c_p, c_p_hi, {"Chest": 0.45, f"Shoulder_{side}": 0.25, f"UpperArm_{side}": 0.30},
            tiers=3, spikes=1, size_mult=1.15,
        )

    add_tattered_cloak(
        mb_cloth, origin=(0.0, 0.155 * s, g["z_sh"] + 0.03 * s),
        length=1.08 * s, width_top=0.24 * s, width_bot=0.36 * s,
        color="#2B3A30", inner_color="#405647", trim_color=c_p_hi,
        w_top={"Cape_Back": 1.0}, w_mid={"Cape_Mid": 1.0}, w_hem={"Cape_Hem": 1.0}, tattered=True,
    )

    # LONG BARBED GUTHAN'S WARSPEAR (heroically angled forward-outward so full serrated head frames cleanly!)
    hr = Vector(g["hand_r"])
    wr = {"Weapon_R": 1.0}
    sp_dir = Vector((-0.24, -0.84, 0.48)).normalized()
    p_butt = hr - sp_dir * (0.64 * s)
    p_head = hr + sp_dir * (0.98 * s)
    add_curved_tube(
        mb_cloth,
        [
            (p_butt,                   0.021 * s, 0.021 * s, wr),
            (hr,                       0.025 * s, 0.025 * s, wr),
            (hr + sp_dir * (0.50 * s), 0.026 * s, 0.026 * s, wr),
            (p_head,                   0.028 * s, 0.028 * s, wr),
        ],
        color=c_wood, n_sides=10, smooth=True,
    )
    q_sp = Vector((0, 0, 1)).rotation_difference(sp_dir)
    q_sp_rev = Vector((0, 0, 1)).rotation_difference(-sp_dir)
    mb_plate.add_cone(p_butt, 0.028 * s, 0.0, 0.14 * s, color=c_p_hi, n_sides=6, weights=wr, rot_euler=q_sp_rev.to_euler("XYZ"), smooth=False)
    mb_plate.add_ring(p_head, 0.040 * s, 0.014 * s, color=c_p_hi, major_seg=10, minor_seg=5, weights=wr, rot_euler=q_sp.to_euler("XYZ"), smooth=False)
    mb_plate.add_box(p_head, (0.26 * s, 0.044 * s, 0.046 * s), color=c_p_hi, bevel=0.008 * s, weights=wr, rot_euler=q_sp.to_euler("XYZ"), smooth=False)

    # Multi-Barbed Serrated Warspear Head
    u_lat = sp_dir.cross(Vector((0, 0, 1))).normalized()
    v_thk = sp_dir.cross(u_lat).normalized()
    spear_rings = []
    for dist, bw, bt in ((0.0, 0.058, 0.022), (0.14, 0.092, 0.024), (0.30, 0.064, 0.018), (0.48, 0.034, 0.012), (0.64, 0.004, 0.004)):
        c_pt = p_head + sp_dir * (dist * s)
        spear_rings.append(([c_pt + u_lat * (bw * s), c_pt + v_thk * (bt * s), c_pt - u_lat * (bw * s), c_pt - v_thk * (bt * s)], wr))
    mb_plate.add_loft(spear_rings, color=c_p_hi, ring_colors=[c_p, c_p_hi, c_horn, c_horn], cap_bottom=True, cap_top=True, smooth=False)
    # Twin tiers of jagged downward-curving war-barbs along both edges!
    for tier_d, spread in ((0.18, 0.165), (0.34, 0.115)):
        for sx in (-1.0, 1.0):
            add_ribbed_horn(
                mb_plate,
                [
                    (p_head + sp_dir * (tier_d * s) + u_lat * (sx * 0.045 * s), 0.020 * s),
                    (p_head + sp_dir * ((tier_d - 0.08) * s) + u_lat * (sx * spread * 0.78 * s), 0.014 * s),
                    (p_head + sp_dir * ((tier_d - 0.22) * s) + u_lat * (sx * spread * s), 0.004 * s),
                ],
                color_base=c_p_d, color_tip=c_horn, weights=wr, n_sides=6, smooth=False,
            )
    mb_glow.add_lobe(p_head + sp_dir * (0.12 * s), (0.024 * s, 0.024 * s, 0.024 * s), c_glow, wr, subdiv=1, smooth=True, ao_strength=0.02)

    mb_cloth.finalize(make_hdos_material("HDOS_Guthan_Cloth", pbr="matte"), arm_obj)
    mb_plate.finalize(make_hdos_material("HDOS_Guthan_Plate", pbr="metal"), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_Guthan_Glow", pbr="emissive", emissive_hex="#48FFA0", emissive_strength=1.9), arm_obj)

    author_barrows_clips(arm_obj, scale=s, style="guthan_spear")
    out = NPC_OUT_DIR / "barrows_guthan.glb"
    export_glb(out)
    return out


# ==============================================================================
# SHARED MUSCULAR DEMON RIG, SEAMLESS ANATOMY & EXPRESSIVE ANIMATION ENGINE
# ==============================================================================
def make_demon_bone_defs(
    scale: float = 1.65,
    shoulder_w: float = 0.29,
    hip_x: float = 0.125,
    hunch_y: float = -0.055,
    leg_ratio: float = 0.96,
    torso_ratio: float = 1.02,
    has_wings: bool = False,
    has_tail: bool = True,
    has_jaw: bool = True,
):
    s = scale
    hy = hunch_y * s
    defs = make_human_bone_defs(
        scale=s, shoulder_w=shoulder_w, hip_x=hip_x, hunch_y=hunch_y,
        leg_ratio=leg_ratio, torso_ratio=torso_ratio, tail_bones=has_tail,
    )
    z_hip = 0.86 * s * leg_ratio
    z_spine = z_hip + 0.16 * s * torso_ratio
    z_chest = z_spine + 0.20 * s * torso_ratio
    z_neck = z_chest + 0.22 * s * torso_ratio
    z_head0 = z_neck + 0.07 * s
    z_sh = z_neck - 0.04 * s

    if has_jaw:
        defs.append((
            "Jaw",
            (0.0, hy * 1.15 - 0.03 * s, z_head0 + 0.06 * s),
            (0.0, hy * 1.15 - 0.16 * s, z_head0 + 0.02 * s),
            "Head", None,
        ))
    if has_wings:
        defs.extend([
            ("Wing_L_1", ( 0.16 * s, hy + 0.14 * s, z_sh - 0.02 * s), ( 0.62 * s, hy + 0.30 * s, z_sh + 0.32 * s), "Chest",    None),
            ("Wing_L_2", ( 0.62 * s, hy + 0.30 * s, z_sh + 0.32 * s), ( 1.12 * s, hy + 0.44 * s, z_sh + 0.16 * s), "Wing_L_1", None),
            ("Wing_R_1", (-0.16 * s, hy + 0.14 * s, z_sh - 0.02 * s), (-0.62 * s, hy + 0.30 * s, z_sh + 0.32 * s), "Chest",    None),
            ("Wing_R_2", (-0.62 * s, hy + 0.30 * s, z_sh + 0.32 * s), (-1.12 * s, hy + 0.44 * s, z_sh + 0.16 * s), "Wing_R_1", None),
        ])
    return defs


def build_demon_body(
    mb_hide: HdosMeshBuilder,
    mb_horn: HdosMeshBuilder,
    mb_eye: HdosMeshBuilder,
    s: float,
    c_hide: str,
    c_hide_hi: str,
    c_hide_d: str,
    c_horn: str,
    c_horn_tip: str,
    c_eye: str,
    c_fang: str = "#EFE8D4",
    shoulder_w: float = 0.29,
    hip_x: float = 0.125,
    hunch_y: float = -0.055,
    leg_ratio: float = 0.96,
    torso_ratio: float = 1.02,
    bulk: float = 1.0,
    ribbed: bool = True,
    n_dorsal: int = 6,
    horn_style: str = "ram",
    tail_style: str = "spade",
    scar_color=None,
    torso_n: int = 16,
    limb_n: int = 12,
):
    """High-craft HDOS muscular demon with seamless organic skin shading & sculpted anatomy."""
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
    z_sh = z_neck - 0.04 * s
    z_elb = z_sh - 0.27 * s * torso_ratio
    z_wri = z_elb - 0.25 * s * torso_ratio
    z_hand = z_wri - 0.10 * s

    c_mid_hi = lerp_srgb(c_hide, c_hide_hi, 0.55)
    c_mid_d = lerp_srgb(c_hide, c_hide_d, 0.45)

    # Seamless sculpted muscular V-tapered demonic torso (smooth vertical tone transition, ZERO shorts band!)
    mb_hide.add_loft([
        {"c": (0, 0.01 * s, z_hip - 0.07 * s),      "rx": 0.175 * bulk * s, "ry": 0.128 * bulk * s, "n": torso_n, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.00 * s, z_hip + 0.04 * s),      "rx": 0.188 * bulk * s, "ry": 0.132 * bulk * s, "n": torso_n, "w": {"Pelvis": 0.65, "Spine": 0.35}},
        {"c": (0, hy * 0.25, z_spine + 0.04 * s),   "rx": 0.176 * bulk * s, "ry": 0.124 * bulk * s, "n": torso_n, "w": {"Spine": 0.85, "Chest": 0.15}, "flute_amp": 0.045 if ribbed else 0.0, "flute_freq": 6},
        {"c": (0, hy * 0.65, z_chest + 0.02 * s),   "rx": 0.278 * bulk * s, "ry": 0.174 * bulk * s, "n": torso_n, "w": {"Spine": 0.20, "Chest": 0.80}, "keel_front": 0.034 * bulk * s, "flute_amp": 0.042 if ribbed else 0.0, "flute_freq": 6},
        {"c": (0, hy, z_sh + 0.01 * s),             "rx": 0.344 * bulk * s, "ry": 0.195 * bulk * s, "n": torso_n, "w": {"Chest": 1.0}, "keel_front": 0.040 * bulk * s},
        {"c": (0, hy + 0.01 * s, z_neck + 0.04 * s), "rx": 0.205 * bulk * s, "ry": 0.146 * bulk * s, "n": torso_n, "w": {"Chest": 0.65, "Neck": 0.35}},
    ], color=c_hide, ring_colors=[c_mid_d, c_hide, c_mid_hi, c_hide_hi, c_mid_d], cap_bottom=True, cap_top=True, smooth=True)

    # Sculpted muscular pectoral slabs, obliques, lats, trapezius & subtle rib striations
    cw = {"Chest": 1.0}
    for sx in (-1.0, 1.0):
        mb_hide.add_lobe(
            (sx * 0.128 * bulk * s, hy - 0.132 * bulk * s, z_chest + 0.11 * s),
            (0.122 * bulk * s, 0.068 * bulk * s, 0.092 * bulk * s),
            c_hide_hi, cw, subdiv=2, rot_euler=(0, 0, sx * math.radians(14)), smooth=True,
        )
        # Sculpted iliac / oblique transition smoothly connecting waist into powerful thighs!
        mb_hide.add_lobe(
            (sx * 0.125 * bulk * s, -0.02 * s, z_hip + 0.03 * s),
            (0.095 * bulk * s, 0.098 * bulk * s, 0.092 * s),
            c_hide, {"Pelvis": 0.65, "Spine": 0.35}, subdiv=1, smooth=True,
        )
        # Trapezius bull-neck ridge
        mb_hide.add_lobe(
            (sx * 0.130 * bulk * s, hy + 0.038 * s, z_neck + 0.01 * s),
            (0.108 * bulk * s, 0.090 * bulk * s, 0.074 * s),
            c_mid_d, {"Chest": 0.6, "Neck": 0.4}, subdiv=2, smooth=True,
        )
        # Subtle blended abdominal slabs (wider & flatter so they read as muscular plates, not beads!)
        for ri, rz_o in enumerate((0.02, -0.065)):
            mb_hide.add_lobe(
                (sx * 0.058 * bulk * s, hy * 0.4 - 0.114 * bulk * s, z_spine + (0.12 + rz_o) * s),
                (0.056 * bulk * s, 0.026 * bulk * s, 0.044 * s),
                c_mid_hi if ri == 0 else c_hide,
                {"Spine": 0.85, "Chest": 0.15} if ri == 0 else {"Spine": 0.65, "Pelvis": 0.35},
                subdiv=1, smooth=True,
            )
        if ribbed:
            for rk in range(3):
                rz = z_spine + (0.075 + rk * 0.062) * s
                add_curved_tube(
                    mb_hide,
                    [
                        ((sx * 0.135 * bulk * s, hy * 0.4 - 0.112 * bulk * s, rz), 0.022 * bulk * s, 0.016 * s, {"Spine": 0.6, "Chest": 0.4}),
                        ((sx * 0.228 * bulk * s, hy * 0.4 + 0.01 * s, rz + 0.020 * s), 0.020 * bulk * s, 0.015 * s, {"Spine": 0.5, "Chest": 0.5}),
                        ((sx * 0.155 * bulk * s, hy * 0.4 + 0.125 * bulk * s, rz + 0.036 * s), 0.015 * bulk * s, 0.013 * s, {"Chest": 0.7, "Spine": 0.3}),
                    ],
                    color=scar_color if (scar_color and rk == 1) else c_mid_hi,
                    n_sides=6, smooth=True,
                )

    # Dorsal spine fin array down neck, chest & lumbar back
    for i in range(n_dorsal):
        t = i / max(1, n_dorsal - 1)
        dz = z_neck - 0.02 * s - t * (z_neck - z_hip - 0.06 * s)
        dy = hy * (1.0 - t) + (0.175 + 0.028 * math.sin(t * math.pi)) * bulk * s
        sp_h = (0.165 + 0.060 * math.sin(t * math.pi)) * bulk * s
        wb = {"Chest": 1.0} if t < 0.55 else ({"Spine": 1.0} if t < 0.82 else {"Pelvis": 1.0})
        mb_horn.add_cone(
            (0.0, dy, dz), radius_bottom=0.030 * bulk * s, radius_top=0.0, height=sp_h,
            color=c_horn, top_color=c_horn_tip, n_sides=6, weights=wb,
            rot_euler=(math.radians(56 + t * 22), 0.0, 0.0), smooth=False,
        )

    # Thick muscular bull neck
    mb_hide.add_loft([
        {"c": (0, hy, z_neck - 0.02 * s),         "rx": 0.130 * bulk * s, "ry": 0.120 * bulk * s, "n": 12, "w": {"Chest": 0.55, "Neck": 0.45}},
        {"c": (0, hy * 1.10, z_head0 + 0.03 * s), "rx": 0.106 * bulk * s, "ry": 0.104 * bulk * s, "n": 12, "w": {"Neck": 0.55, "Head": 0.45}},
    ], color=c_mid_d, cap_bottom=True, cap_top=True, smooth=True)

    # FIERCE DEMONIC HEAD + ARTICULATED FANGED JAW + GLOWING EYES + MASSIVE HORNS
    hw = {"Head": 1.0}
    jw = {"Jaw": 1.0}
    hy_h = hy * 1.15
    hz = z_head0
    mb_hide.add_loft([
        {"c": (0, hy_h - 0.048 * s, hz + 0.06 * s),  "rx": 0.098 * s, "ry": 0.125 * s, "n": 16, "w": hw, "front_y": 1.20},
        {"c": (0, hy_h - 0.026 * s, hz + 0.13 * s),  "rx": 0.122 * s, "ry": 0.140 * s, "n": 16, "w": hw, "front_y": 1.18},
        {"c": (0, hy_h - 0.005 * s, hz + 0.21 * s),  "rx": 0.118 * s, "ry": 0.136 * s, "n": 16, "w": hw, "front_y": 1.08},
        {"c": (0, hy_h + 0.015 * s, hz + 0.280 * s), "rx": 0.076 * s, "ry": 0.096 * s, "n": 16, "w": hw},
    ], color=c_hide, ring_colors=[c_mid_d, c_hide, c_hide_hi], cap_bottom=True, cap_top=True, smooth=True)
    # Sculpted snarling snout ridge
    mb_hide.add_box((0.0, hy_h - 0.148 * s, hz + 0.118 * s), (0.056 * s, 0.054 * s, 0.046 * s), color=c_mid_d, bevel=0.010 * s, weights=hw, smooth=True)
    for sx in (-1.0, 1.0):
        # Heavy angled furrowed brow ridge
        mb_hide.add_box(
            (sx * 0.058 * s, hy_h - 0.148 * s, hz + 0.178 * s), (0.092 * s, 0.056 * s, 0.038 * s),
            color=c_hide_d, bevel=0.009 * s, weights=hw,
            rot_euler=(math.radians(10), sx * math.radians(26), sx * math.radians(-18)), smooth=True,
        )
        # Blazing emissive demon eyes tucked cleanly below brow!
        mb_eye.add_lobe(
            (sx * 0.050 * s, hy_h - 0.148 * s, hz + 0.140 * s), (0.030 * s, 0.022 * s, 0.018 * s),
            c_eye, hw, subdiv=2, rot_euler=(0, sx * math.radians(18), 0), smooth=True, ao_strength=0.02,
        )
        # Long swept pointed devil ears
        add_ribbed_horn(
            mb_hide,
            [
                ((sx * 0.105 * s, hy_h + 0.00 * s, hz + 0.13 * s), 0.032 * s),
                ((sx * 0.200 * s, hy_h + 0.07 * s, hz + 0.18 * s), 0.020 * s),
                ((sx * 0.285 * s, hy_h + 0.14 * s, hz + 0.24 * s), 0.004 * s),
            ],
            color_base=c_mid_d, color_tip=c_hide, weights=hw, n_sides=6, flute_amp=0.0, rib_rings=0.0, smooth=True,
        )
        # Upper canine fangs & outer teeth
        mb_horn.add_cone((sx * 0.046 * s, hy_h - 0.156 * s, hz + 0.080 * s), 0.016 * s, 0.0, 0.052 * s, color=c_fang, n_sides=5, weights=hw, rot_euler=(math.radians(180), 0, 0), smooth=False)
        mb_horn.add_cone((sx * 0.020 * s, hy_h - 0.160 * s, hz + 0.080 * s), 0.010 * s, 0.0, 0.030 * s, color=c_fang, n_sides=5, weights=hw, rot_euler=(math.radians(180), 0, 0), smooth=False)

    # Articulated snarling lower Jaw + upward-jutting demon tusks!
    mb_hide.add_box((0.0, hy_h - 0.100 * s, hz + 0.028 * s), (0.152 * s, 0.148 * s, 0.068 * s), color=c_mid_d, bevel=0.016 * s, weights=jw, smooth=True)
    mb_hide.add_box((0.0, hy_h - 0.120 * s, hz + 0.064 * s), (0.122 * s, 0.100 * s, 0.032 * s), color="#1A0508", weights=jw, smooth=False)
    for sx in (-1.0, 1.0):
        mb_horn.add_cone((sx * 0.050 * s, hy_h - 0.160 * s, hz + 0.046 * s), 0.016 * s, 0.0, 0.058 * s, color=c_fang, n_sides=5, weights=jw, rot_euler=(math.radians(-16), sx * math.radians(-10), 0), smooth=False)
        mb_horn.add_cone((sx * 0.020 * s, hy_h - 0.164 * s, hz + 0.048 * s), 0.011 * s, 0.0, 0.034 * s, color=c_fang, n_sides=5, weights=jw, rot_euler=(math.radians(-10), 0, 0), smooth=False)

    # MASSIVE SWEPT RIBBED HORNS (12-sided high-craft studio horns!)
    for sx in (-1.0, 1.0):
        if horn_style == "ram":
            pts_h = [
                ((sx * 0.088 * s, hy_h - 0.01 * s, hz + 0.22 * s), 0.058 * s),
                ((sx * 0.215 * s, hy_h + 0.05 * s, hz + 0.30 * s), 0.050 * s),
                ((sx * 0.350 * s, hy_h + 0.10 * s, hz + 0.36 * s), 0.040 * s),
                ((sx * 0.405 * s, hy_h + 0.04 * s, hz + 0.49 * s), 0.028 * s),
                ((sx * 0.325 * s, hy_h - 0.08 * s, hz + 0.61 * s), 0.016 * s),
                ((sx * 0.225 * s, hy_h - 0.17 * s, hz + 0.69 * s), 0.004 * s),
            ]
        elif horn_style == "obsidian_giant":
            pts_h = [
                ((sx * 0.095 * s, hy_h - 0.01 * s, hz + 0.22 * s), 0.064 * s),
                ((sx * 0.255 * s, hy_h + 0.08 * s, hz + 0.34 * s), 0.052 * s),
                ((sx * 0.400 * s, hy_h + 0.18 * s, hz + 0.49 * s), 0.038 * s),
                ((sx * 0.430 * s, hy_h + 0.12 * s, hz + 0.65 * s), 0.024 * s),
                ((sx * 0.345 * s, hy_h - 0.02 * s, hz + 0.78 * s), 0.005 * s),
            ]
            add_ribbed_horn(
                mb_horn,
                [
                    ((sx * 0.10 * s, hy_h + 0.02 * s, hz + 0.15 * s), 0.032 * s),
                    ((sx * 0.23 * s, hy_h + 0.08 * s, hz + 0.19 * s), 0.020 * s),
                    ((sx * 0.29 * s, hy_h + 0.04 * s, hz + 0.28 * s), 0.004 * s),
                ],
                color_base=c_horn, color_tip=c_horn_tip, weights=hw, n_sides=8,
            )
        elif horn_style == "delrith":
            pts_h = [
                ((sx * 0.085 * s, hy_h - 0.01 * s, hz + 0.22 * s), 0.054 * s),
                ((sx * 0.200 * s, hy_h + 0.04 * s, hz + 0.34 * s), 0.042 * s),
                ((sx * 0.285 * s, hy_h + 0.06 * s, hz + 0.50 * s), 0.028 * s),
                ((sx * 0.255 * s, hy_h - 0.04 * s, hz + 0.66 * s), 0.015 * s),
                ((sx * 0.195 * s, hy_h - 0.10 * s, hz + 0.75 * s), 0.004 * s),
            ]
        else:  # "bull" (Lesser Demon)
            pts_h = [
                ((sx * 0.080 * s, hy_h - 0.01 * s, hz + 0.21 * s), 0.048 * s),
                ((sx * 0.200 * s, hy_h + 0.02 * s, hz + 0.28 * s), 0.038 * s),
                ((sx * 0.280 * s, hy_h - 0.02 * s, hz + 0.40 * s), 0.024 * s),
                ((sx * 0.220 * s, hy_h - 0.10 * s, hz + 0.52 * s), 0.004 * s),
            ]
        add_ribbed_horn(mb_horn, pts_h, color_base=c_horn, color_tip=c_horn_tip, weights=hw, n_sides=12, flute_amp=0.07, rib_rings=0.07)

    # MUSCULAR CLAWED ARMS & SEAMLESS POWERFUL HOOFED LEGS
    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh_b, ua_b, fa_b, ha_b = f"Shoulder_{side}", f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        th_b, sh_l, ft_b = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"

        # Sculpted deltoid cap + biceps peak + muscular forearm
        mb_hide.add_lobe(
            (sx * sw, hy, z_sh), (0.138 * bulk * s, 0.130 * bulk * s, 0.128 * bulk * s),
            c_mid_hi, {"Chest": 0.4, sh_b: 0.3, ua_b: 0.3}, subdiv=2, smooth=True,
        )
        mb_hide.add_limb([
            ((sx * (sw - 0.02 * s), hy, z_sh),                               0.114 * bulk * s, 0.112 * bulk * s, {"Chest": 0.35, ua_b: 0.65}),
            ((sx * (sw + 0.015 * s), hy + 0.01 * s, (z_sh + z_elb) * 0.5),   0.112 * bulk * s, 0.116 * bulk * s, {ua_b: 1.0}),
            ((sx * (sw + 0.025 * s), hy + 0.015 * s, z_elb),                 0.090 * bulk * s, 0.092 * bulk * s, {ua_b: 0.5, fa_b: 0.5}),
            ((sx * (sw + 0.032 * s), hy - 0.005 * s, (z_elb + z_wri) * 0.52), 0.096 * bulk * s, 0.098 * bulk * s, {fa_b: 1.0}),
            ((sx * (sw + 0.035 * s), hy - 0.020 * s, z_wri),                 0.074 * bulk * s, 0.076 * bulk * s, {fa_b: 0.75, ha_b: 0.25}),
        ], color=c_hide, ring_colors=[c_hide, c_mid_hi, c_hide, c_mid_d], n_sides=limb_n, smooth=True)
        mb_horn.add_cone(
            (sx * (sw + 0.048 * s), hy + 0.070 * bulk * s, z_elb), 0.028 * bulk * s, 0.0, 0.115 * bulk * s,
            color=c_horn, top_color=c_horn_tip, n_sides=6, weights={ua_b: 0.4, fa_b: 0.6},
            rot_euler=(math.radians(105), sx * math.radians(24), 0), smooth=False,
        )
        add_clawed_hand(
            mb_hide, mb_horn,
            (sx * (sw + 0.035 * s), hy - 0.038 * s, (z_wri + z_hand) * 0.5),
            side=sx, s=s, hand_color=c_mid_d, claw_color=c_horn,
            w_hand={ha_b: 1.0}, n_claws=4, claw_len=0.120 * bulk, palm_r=0.076 * bulk,
        )

        # Seamless muscular thighs & digitigrade-hinted calves + cloven hooves at EXACT Z = 0.000
        bx = sx * hx
        mb_hide.add_limb([
            ((bx, 0.0, z_hip + 0.02 * s),              0.126 * bulk * s, 0.132 * bulk * s, {"Pelvis": 0.45, th_b: 0.55}),
            ((bx, -0.018 * s, (z_hip + z_knee) * 0.52), 0.118 * bulk * s, 0.124 * bulk * s, {th_b: 1.0}),
            ((bx, -0.028 * s, z_knee),                 0.090 * bulk * s, 0.096 * bulk * s, {th_b: 0.5, sh_l: 0.5}),
            ((bx,  0.020 * s, (z_knee + z_ankle) * 0.58), 0.094 * bulk * s, 0.100 * bulk * s, {sh_l: 1.0}),
            ((bx,  0.018 * s, z_ankle + 0.02 * s),     0.066 * bulk * s, 0.070 * bulk * s, {sh_l: 0.75, ft_b: 0.25}),
        ], color=c_hide, ring_colors=[c_hide, c_mid_hi, c_hide, c_mid_d], n_sides=limb_n, smooth=True)
        # Sculpted calf gastrocnemius & quad bulge
        mb_hide.add_lobe((bx, -0.055 * bulk * s, (z_hip + z_knee) * 0.55), (0.078 * bulk * s, 0.068 * bulk * s, 0.115 * s), c_mid_hi, {th_b: 1.0}, subdiv=1, smooth=True)
        mb_horn.add_cone(
            (bx, -0.098 * bulk * s, z_knee), 0.024 * bulk * s, 0.0, 0.068 * bulk * s,
            color=c_horn, n_sides=6, weights={th_b: 0.5, sh_l: 0.5}, rot_euler=(math.radians(-68), 0, 0), smooth=False,
        )
        add_cloven_hoof(mb_horn, bx, s, leg_r=1.08 * bulk, color_hoof=c_horn, w_foot={ft_b: 1.0}, z_ankle=z_ankle)

    # Barbed spade / forked / mace tail
    add_barbed_tail(
        mb_hide, mb_horn,
        root_pt=(0.0, 0.12 * bulk * s, z_hip - 0.02 * s),
        s=s, color_skin=c_mid_d, color_tip=c_horn,
        w_pelvis={"Pelvis": 1.0}, w_t1={"Tail_1": 1.0}, w_t2={"Tail_2": 1.0}, w_t3={"Tail_3": 1.0},
        length_mult=1.04, thick_mult=1.06 * bulk, style=tail_style,
    )

    return {
        "z_hip": z_hip, "z_knee": z_knee, "z_ankle": z_ankle,
        "z_spine": z_spine, "z_chest": z_chest, "z_neck": z_neck,
        "z_head0": z_head0, "z_sh": z_sh, "z_elb": z_elb, "z_wri": z_wri, "z_hand": z_hand,
        "sw": sw, "hx": hx, "hy": hy, "hy_h": hy_h,
    }


def author_demon_clips(
    arm_obj,
    scale: float,
    style: str = "greater_rend",
    hunch_pitch: float = 8.0,
    has_wings: bool = False,
    has_tail: bool = True,
    has_jaw: bool = True,
    heavy: bool = True,
):
    s = scale
    hp = hunch_pitch

    def _w(lu, lt, ru=None, rt=None, yaw=0.0):
        if not has_wings:
            return {}
        ru_v = -lu if ru is None else ru
        rt_v = -lt if rt is None else rt
        return {
            "Wing_L_1": (0.0, lu, yaw), "Wing_L_2": (0.0, lt, yaw * 0.5),
            "Wing_R_1": (0.0, ru_v, -yaw), "Wing_R_2": (0.0, rt_v, -yaw * 0.5),
        }

    def _t(y1, y2, y3, p1=-10):
        if not has_tail:
            return {}
        return {"Tail_1": (p1, 0, y1), "Tail_2": (16, 0, y2), "Tail_3": (22, 0, y3)}

    def _j(open_deg):
        return {"Jaw": (open_deg, 0, 0)} if has_jaw else {}

    if style == "abyssal_scythe":
        arm_a = {"UpperArm_R": limb_R(28, 16, 0), "Forearm_R": limb_R(46, -18, 0), "UpperArm_L": limb_L(28, 16, 0), "Forearm_L": limb_L(46, -18, 0)}
        arm_b = {"UpperArm_R": limb_R(36, 20, 0), "Forearm_R": limb_R(52, -22, 0), "UpperArm_L": limb_L(36, 20, 0), "Forearm_L": limb_L(52, -22, 0)}
    else:
        arm_a = {"UpperArm_R": limb_R(14, 14, 0), "Forearm_R": limb_R(30, -10, 0), "UpperArm_L": limb_L(14, 14, 0), "Forearm_L": limb_L(30, -10, 0)}
        arm_b = {"UpperArm_R": limb_R(20, 18, 0), "Forearm_R": limb_R(36, -12, 0), "UpperArm_L": limb_L(20, 18, 0), "Forearm_L": limb_L(36, -12, 0)}

    idle_a = {
        "Pelvis": up_rot(2 + hp * 0.2, -2, -4),
        "Spine": up_rot(hp * 0.65, 1, 3),
        "Chest": up_rot(hp * 0.35, 0, 2),
        "Head": up_rot(-hp * 0.70, 0, 7),
        **arm_a,
        "Thigh_L": limb_L(10, 6, 0), "Shin_L": limb_L(-15, 0, 0),
        "Thigh_R": limb_R(6, 6, 0),  "Shin_R": limb_R(-10, 0, 0),
        **_w(-8, -6, yaw=6), **_t(18, 26, 28), **_j(6),
    }
    idle_b = dict(idle_a)
    idle_b.update({
        "Pelvis": up_rot(-1 + hp * 0.2, 2, 4),
        "Spine": up_rot(-5 + hp * 0.65, -2, -4),
        "Chest": up_rot(-6 + hp * 0.35, 0, -3),
        "Head": up_rot(-hp * 0.70 - 6, 2, -10),
        **arm_b,
        "Thigh_L": limb_L(6, 6, 0), "Shin_L": limb_L(-10, 0, 0),
        "Thigh_R": limb_R(10, 6, 0), "Shin_R": limb_R(-15, 0, 0),
        **_w(12, 10, yaw=-4), **_t(-18, -26, -28), **_j(16),
    })
    author_action(arm_obj, "idle", 72, [
        (0,  idle_a, {"Pelvis": (-0.012 * s, 0, -0.018 * s)}),
        (36, idle_b, {"Pelvis": ( 0.014 * s, 0,  0.026 * s)}),
        (72, idle_a, {"Pelvis": (-0.012 * s, 0, -0.018 * s)}),
    ])

    wf = 42 if heavy else 32
    q1, q2, q3 = wf // 4, wf // 2, (3 * wf) // 4
    sw_l = 24 if heavy else 30
    wL = {
        "Pelvis": up_rot(4 + hp * 0.25, 4, 10), "Spine": up_rot(4 + hp * 0.6, -2, -8), "Head": up_rot(-hp * 0.7, 0, 0),
        "Thigh_L": limb_L(sw_l, 6, 0), "Shin_L": limb_L(-12, 0, 0), "Foot_L": limb_L(12, 0, 0),
        "Thigh_R": limb_R(-sw_l * 0.85, 6, 0), "Shin_R": limb_R(-22, 0, 0), "Foot_R": limb_R(-16, 0, 0),
        "UpperArm_R": limb_R(34, 14, 0), "Forearm_R": limb_R(36, -8, 0),
        "UpperArm_L": limb_L(-16, 16, 0), "Forearm_L": limb_L(32, -10, 0),
        **_w(-14, -10, yaw=8), **_t(26, -22, 26, -14), **_j(10),
    }
    wP1 = {
        "Pelvis": up_rot(2 + hp * 0.25, 0, 0), "Spine": up_rot(3 + hp * 0.6, 0, 0), "Head": up_rot(-hp * 0.7, 0, 0),
        "Thigh_L": limb_L(6, 6, 0), "Shin_L": limb_L(-8, 0, 0),
        "Thigh_R": limb_R(12, 6, 0), "Shin_R": limb_R(-48, 0, 0),
        "UpperArm_R": limb_R(12, 14, 0), "Forearm_R": limb_R(34, -8, 0),
        "UpperArm_L": limb_L(12, 14, 0), "Forearm_L": limb_L(34, -8, 0),
        **_w(14, 12, yaw=-4), **_t(0, 0, 0, -12), **_j(6),
    }
    wR = {
        "Pelvis": up_rot(4 + hp * 0.25, -4, -10), "Spine": up_rot(4 + hp * 0.6, 2, 8), "Head": up_rot(-hp * 0.7, 0, 0),
        "Thigh_R": limb_R(sw_l, 6, 0), "Shin_R": limb_R(-12, 0, 0), "Foot_R": limb_R(12, 0, 0),
        "Thigh_L": limb_L(-sw_l * 0.85, 6, 0), "Shin_L": limb_L(-22, 0, 0), "Foot_L": limb_L(-16, 0, 0),
        "UpperArm_L": limb_L(34, 14, 0), "Forearm_L": limb_L(36, -8, 0),
        "UpperArm_R": limb_R(-16, 16, 0), "Forearm_R": limb_R(32, -10, 0),
        **_w(-14, -10, yaw=8), **_t(-26, 22, -26, -14), **_j(10),
    }
    wP2 = dict(wP1)
    wP2.update({"Thigh_R": limb_R(6, 6, 0), "Shin_R": limb_R(-8, 0, 0), "Thigh_L": limb_L(12, 6, 0), "Shin_L": limb_L(-48, 0, 0)})
    author_action(arm_obj, "walk", wf, [
        (0,  wL,  {"Pelvis": ( 0.016 * s, 0, -0.026 * s)}),
        (q1, wP1, {"Pelvis": ( 0.000,     0,  0.028 * s)}),
        (q2, wR,  {"Pelvis": (-0.016 * s, 0, -0.026 * s)}),
        (q3, wP2, {"Pelvis": ( 0.000,     0,  0.028 * s)}),
        (wf, wL,  {"Pelvis": ( 0.016 * s, 0, -0.026 * s)}),
    ])

    if style in ("black_smash", "delrith_slam", "gargoyle_crush"):
        a_rear = {
            "Spine": up_rot(-22 + hp * 0.3, 0, 0), "Chest": up_rot(-14, 0, 0), "Head": up_rot(-22, 0, 0),
            "UpperArm_R": limb_R(154, 34, 0), "Forearm_R": limb_R(32, -14, 0),
            "UpperArm_L": limb_L(154, 34, 0), "Forearm_L": limb_L(32, -14, 0),
            "Thigh_L": limb_L(16, 10, 0), "Shin_L": limb_L(-24, 0, 0),
            "Thigh_R": limb_R(16, 10, 0), "Shin_R": limb_R(-24, 0, 0),
            **_w(-34, -22, yaw=-16), **_t(0, 12, 18, 16), **_j(42),
        }
        a_slam = {
            "Pelvis": up_rot(18, 0, 0), "Spine": up_rot(38 + hp * 0.4, 0, 0), "Chest": up_rot(18, 0, 0), "Head": up_rot(-12, 0, 0),
            "UpperArm_R": limb_R(46, -12, 0), "Forearm_R": limb_R(16, -10, 0),
            "UpperArm_L": limb_L(46, -12, 0), "Forearm_L": limb_L(16, -10, 0),
            "Thigh_L": limb_L(36, 12, 0), "Shin_L": limb_L(-48, 0, 0),
            "Thigh_R": limb_R(36, 12, 0), "Shin_R": limb_R(-48, 0, 0),
            **_w(26, 18, yaw=22), **_t(0, -18, -22, -26), **_j(24),
        }
        author_action(arm_obj, "attack", 33, [
            (0,  idle_a, {"Pelvis": (0, 0, 0)}),
            (11, a_rear, {"Pelvis": (0, 0.08 * s, 0.08 * s)}),
            (17, a_slam, {"Pelvis": (0, -0.18 * s, -0.14 * s)}),
            (23, a_slam, {"Pelvis": (0, -0.14 * s, -0.11 * s)}),
            (33, idle_a, {"Pelvis": (0, 0, 0)}),
        ])
    elif style == "abyssal_scythe":
        a_wind = {
            "Spine": up_rot(-10 + hp * 0.5, 0, -12), "Head": up_rot(-20, 0, 12),
            "UpperArm_R": limb_R(118, 68, 0), "Forearm_R": limb_R(46, -10, 0),
            "UpperArm_L": limb_L(118, 68, 0), "Forearm_L": limb_L(46, -10, 0),
            "Thigh_L": limb_L(24, 10, 0), "Shin_L": limb_L(-34, 0, 0),
            **_t(28, 34, 38, -20), **_j(38),
        }
        a_xslash = {
            "Pelvis": up_rot(14, 0, 10), "Spine": up_rot(34 + hp * 0.5, 0, 16), "Head": up_rot(-16, 0, -12),
            "UpperArm_R": limb_R(74, -44, 0), "Forearm_R": limb_R(28, -28, 0),
            "UpperArm_L": limb_L(74, -44, 0), "Forearm_L": limb_L(28, -28, 0),
            "Thigh_L": limb_L(34, 8, 0), "Shin_L": limb_L(-40, 0, 0),
            "Thigh_R": limb_R(-18, 8, 0), "Shin_R": limb_R(-14, 0, 0),
            **_t(-32, -38, -42, -28), **_j(18),
        }
        author_action(arm_obj, "attack", 27, [
            (0,  idle_a,   {"Pelvis": (0, 0, 0)}),
            (8,  a_wind,   {"Pelvis": (0, 0.08 * s, -0.05 * s)}),
            (13, a_xslash, {"Pelvis": (0, -0.22 * s, -0.08 * s)}),
            (18, a_xslash, {"Pelvis": (0, -0.15 * s, -0.05 * s)}),
            (27, idle_a,   {"Pelvis": (0, 0, 0)}),
        ])
    else:
        a_rear = {
            "Spine": up_rot(-16 + hp * 0.4, -4, -22), "Head": up_rot(-18, 0, 18),
            "UpperArm_R": limb_R(136, 48, 0), "Forearm_R": limb_R(42, -12, 0),
            "UpperArm_L": limb_L(96, 52, 0),  "Forearm_L": limb_L(52, -14, 0),
            **_w(-32, -20, yaw=-14), **_t(28, 32, 34, 12), **_j(40),
        }
        a_rend = {
            "Pelvis": up_rot(12, 0, 16), "Spine": up_rot(28 + hp * 0.5, 4, 28), "Head": up_rot(-14, 0, -22),
            "UpperArm_R": limb_R(52, -38, 0), "Forearm_R": limb_R(22, -20, 0),
            "UpperArm_L": limb_L(68, -28, 0), "Forearm_L": limb_L(28, -18, 0),
            "Thigh_L": limb_L(30, 8, 0), "Shin_L": limb_L(-34, 0, 0),
            **_w(24, 16, yaw=20), **_t(-32, -34, -36, -24), **_j(22),
        }
        author_action(arm_obj, "attack", 30, [
            (0,  idle_a, {"Pelvis": (0, 0, 0)}),
            (10, a_rear, {"Pelvis": (0, 0.08 * s, 0.06 * s)}),
            (16, a_rend, {"Pelvis": (0, -0.18 * s, -0.08 * s)}),
            (22, a_rend, {"Pelvis": (0, -0.12 * s, -0.05 * s)}),
            (30, idle_a, {"Pelvis": (0, 0, 0)}),
        ])

    d_stag = {
        "Pelvis": up_rot(-14, 6, -8), "Spine": up_rot(-24, 10, -10), "Head": up_rot(-26, 0, 0),
        "UpperArm_R": limb_R(48, 44, 0), "Forearm_R": limb_R(56, 0, 0),
        "UpperArm_L": limb_L(44, 40, 0), "Forearm_L": limb_L(58, 0, 0),
        "Thigh_L": limb_L(28, 10, 0), "Shin_L": limb_L(-44, 0, 0),
        "Thigh_R": limb_R(18, 10, 0), "Shin_R": limb_R(-32, 0, 0),
        **_w(-22, -16, yaw=12), **_t(22, 26, 20), **_j(36),
    }
    d_flat = {
        "Root": up_rot(-88, 0, 8), "Spine": up_rot(-6, 4, 0), "Head": up_rot(14, 8, 12),
        "UpperArm_R": limb_R(18, 68, 0), "Forearm_R": limb_R(20, 0, 0),
        "UpperArm_L": limb_L(14, 60, 0), "Forearm_L": limb_L(22, 0, 0),
        "Thigh_L": limb_L(10, 16, 0), "Shin_L": limb_L(-16, 0, 0),
        "Thigh_R": limb_R(6, 12, 0),  "Shin_R": limb_R(-12, 0, 0),
        **_w(32, 24, yaw=24), **_t(14, 18, 14, 14), **_j(24),
    }
    author_action(arm_obj, "death", 48, [
        (0,  idle_a, {"Root": (0, 0, 0), "Pelvis": (0, 0, 0)}),
        (12, d_stag, {"Root": (0, 0.08 * s, 0), "Pelvis": (0, 0, -0.14 * s)}),
        (30, d_flat, {"Root": (0, 0.46 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
        (48, d_flat, {"Root": (0, 0.46 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
    ])
    reset_pose(arm_obj)


# ==============================================================================
# 8. GREATER DEMON (Towering Crimson-Horned Winged Muscular Demon!)
# ==============================================================================
def build_greater_demon_glb():
    clear_scene()
    s = 1.72
    arm_obj = create_armature(
        "GreaterDemonRig",
        make_demon_bone_defs(scale=s, shoulder_w=0.30, hip_x=0.130, hunch_y=-0.055, has_wings=True, has_tail=True, has_jaw=True),
    )
    mb_hide = HdosMeshBuilder("GreaterDemon_Hide")
    mb_horn = HdosMeshBuilder("GreaterDemon_Horns")
    mb_eye = HdosMeshBuilder("GreaterDemon_Eyes")

    c_red, c_red_hi, c_red_d = "#90161C", "#BE2A2C", "#4E0B10"
    c_horn, c_horn_tip, c_wing = "#1E1922", "#584C50", "#4A0D16"

    g = build_demon_body(
        mb_hide, mb_horn, mb_eye, s=s,
        c_hide=c_red, c_hide_hi=c_red_hi, c_hide_d=c_red_d,
        c_horn=c_horn, c_horn_tip=c_horn_tip, c_eye="#FFBA18",
        shoulder_w=0.30, hip_x=0.130, hunch_y=-0.055, bulk=1.06,
        ribbed=True, n_dorsal=7, horn_style="ram", tail_style="spade",
        torso_n=16, limb_n=12,
    )
    # Shoulder bone ridges & jagged forearm bracer-spurs
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa = f"UpperArm_{side}", f"Forearm_{side}"
        for oy, h_sp in ((-0.04, 0.14), (0.04, 0.16)):
            mb_horn.add_cone(
                (sx * (g["sw"] + 0.04 * s), g["hy"] + oy * s, g["z_sh"] + 0.09 * s),
                0.028 * s, 0.0, h_sp * s, color=c_horn, top_color=c_horn_tip, n_sides=6,
                weights={"Chest": 0.4, ua: 0.6}, rot_euler=(oy * 2.5, sx * math.radians(34), 0), smooth=False,
            )
        mb_horn.add_cone(
            (sx * (g["sw"] + 0.105 * s), g["hy"] + 0.01 * s, (g["z_elb"] + g["z_wri"]) * 0.52),
            0.024 * s, 0.0, 0.105 * s, color=c_horn, top_color=c_horn_tip, n_sides=6,
            weights={fa: 1.0}, rot_euler=(0, sx * math.radians(74), 0), smooth=False,
        )

    # Broad Veined Demonic Bat Wings (~3.1m wingspan!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_bat_wing(
            mb_horn, mb_hide, side=sx,
            origin=(sx * 0.16 * s, g["hy"] + 0.14 * s, g["z_sh"] - 0.02 * s),
            s=s, span=1.12, chord=0.74,
            bone_color=c_horn, mem_color=c_wing, mem_back_color=c_red_d,
            w_chest={"Chest": 1.0}, w_upper={f"Wing_{side}_1": 1.0}, w_tip={f"Wing_{side}_2": 1.0},
            folded=False, stone=False,
        )

    mb_hide.finalize(make_hdos_material("HDOS_GreaterDemon_Hide", pbr="scales"), arm_obj)
    mb_horn.finalize(make_hdos_material("HDOS_GreaterDemon_Horns", pbr="chitin"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_GreaterDemon_Eyes", pbr="emissive", emissive_hex="#FFB414", emissive_strength=2.2), arm_obj)

    author_demon_clips(arm_obj, scale=s, style="greater_rend", hunch_pitch=8.0, has_wings=True, has_tail=True, has_jaw=True, heavy=True)
    out = NPC_OUT_DIR / "greater_demon.glb"
    export_glb(out)
    return out


# ==============================================================================
# 9. LESSER DEMON (Iconic Red Horned Karamja Volcano Demon!)
# ==============================================================================
def build_lesser_demon_glb():
    clear_scene()
    s = 1.48
    arm_obj = create_armature(
        "LesserDemonRig",
        make_demon_bone_defs(scale=s, shoulder_w=0.275, hip_x=0.120, hunch_y=-0.068, has_wings=False, has_tail=True, has_jaw=True),
    )
    mb_hide = HdosMeshBuilder("LesserDemon_Hide")
    mb_horn = HdosMeshBuilder("LesserDemon_Horns")
    mb_eye = HdosMeshBuilder("LesserDemon_Eyes")

    c_red, c_red_hi, c_red_d = "#BA2222", "#E24234", "#761014"
    c_horn, c_horn_tip = "#201B22", "#72665C"

    g = build_demon_body(
        mb_hide, mb_horn, mb_eye, s=s,
        c_hide=c_red, c_hide_hi=c_red_hi, c_hide_d=c_red_d,
        c_horn=c_horn, c_horn_tip=c_horn_tip, c_eye="#FFE824",
        shoulder_w=0.275, hip_x=0.120, hunch_y=-0.068, bulk=0.98,
        ribbed=True, n_dorsal=6, horn_style="bull", tail_style="forked",
        torso_n=16, limb_n=12,
    )
    # Shoulder ridges & forearm bone-spurs
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa = f"UpperArm_{side}", f"Forearm_{side}"
        for oy, h_sp in ((-0.03, 0.115), (0.04, 0.10)):
            mb_horn.add_cone(
                (sx * 0.295 * s, g["hy"] + oy * s, g["z_sh"] + 0.085 * s),
                0.026 * s, 0.0, h_sp * s, color=c_horn, top_color=c_horn_tip, n_sides=6,
                weights={"Chest": 0.4, ua: 0.6}, rot_euler=(oy * 2.5, sx * math.radians(38), 0), smooth=False,
            )
        mb_horn.add_cone(
            (sx * (g["sw"] + 0.095 * s), g["hy"] + 0.01 * s, (g["z_elb"] + g["z_wri"]) * 0.50),
            0.022 * s, 0.0, 0.092 * s, color=c_horn, top_color=c_horn_tip, n_sides=6,
            weights={fa: 1.0}, rot_euler=(0, sx * math.radians(74), 0), smooth=False,
        )

    mb_hide.finalize(make_hdos_material("HDOS_LesserDemon_Hide", pbr="scales"), arm_obj)
    mb_horn.finalize(make_hdos_material("HDOS_LesserDemon_Horns", pbr="chitin"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_LesserDemon_Eyes", pbr="emissive", emissive_hex="#FFE620", emissive_strength=2.2), arm_obj)

    author_demon_clips(arm_obj, scale=s, style="lesser_hook", hunch_pitch=11.0, has_wings=False, has_tail=True, has_jaw=True, heavy=False)
    out = NPC_OUT_DIR / "lesser_demon.glb"
    export_glb(out)
    return out


# ==============================================================================
# 10. BLACK DEMON (Colossal Pitch-Black Obsidian Demon w/ Scarred Charcoal Muscle & Molten Eyes!)
# ==============================================================================
def build_black_demon_glb():
    clear_scene()
    s = 1.80
    arm_obj = create_armature(
        "BlackDemonRig",
        make_demon_bone_defs(scale=s, shoulder_w=0.33, hip_x=0.138, hunch_y=-0.060, has_wings=False, has_tail=True, has_jaw=True),
    )
    mb_hide = HdosMeshBuilder("BlackDemon_Hide")
    mb_obs = HdosMeshBuilder("BlackDemon_Obsidian")
    mb_molt = HdosMeshBuilder("BlackDemon_Molten")

    c_blk, c_blk_hi, c_blk_d = "#1E1B24", "#363242", "#100E14"
    c_obs, c_obs_tip, c_scar = "#131118", "#5C546A", "#4A3C48"

    g = build_demon_body(
        mb_hide, mb_obs, mb_molt, s=s,
        c_hide=c_blk, c_hide_hi=c_blk_hi, c_hide_d=c_blk_d,
        c_horn=c_obs, c_horn_tip=c_obs_tip, c_eye="#FF2610",
        c_fang="#D8CFC2", shoulder_w=0.33, hip_x=0.138, hunch_y=-0.060, bulk=1.18,
        ribbed=True, n_dorsal=8, horn_style="obsidian_giant", tail_style="mace",
        scar_color=c_scar, torso_n=16, limb_n=12,
    )

    # Colossal Layered Obsidian Shoulder Spurs, Armored Ridge Plates, Forearm Blades & Glowing Battle-Scar Slashes!
    cw = {"Chest": 1.0}
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa = f"UpperArm_{side}", f"Forearm_{side}"
        th_b, sh_l = f"Thigh_{side}", f"Shin_{side}"
        # Layered obsidian shoulder ridge carapace + 3 giant curved obsidian bone-spurs!
        mb_obs.add_armor_plate(
            (sx * (g["sw"] + 0.02 * s), g["hy"] + 0.02 * s, g["z_sh"] + 0.07 * s),
            width=0.22 * s, height=0.16 * s, depth=0.036 * s,
            color=c_obs, trim_color=c_obs_tip, curvature=0.26, weights={"Chest": 0.4, ua: 0.6},
            rot_euler=(0, sx * math.radians(32), sx * math.radians(-85)),
        )
        for yo, zo, h_sp, ang_y in ((-0.06, 0.11, 0.24, 22), (0.03, 0.13, 0.29, 36), (0.11, 0.07, 0.20, 52)):
            add_ribbed_horn(
                mb_obs,
                [
                    ((sx * (g["sw"] + 0.02 * s), g["hy"] + yo * s, g["z_sh"] + zo * s), 0.042 * s),
                    ((sx * (g["sw"] + (0.02 + h_sp * 0.45) * s), g["hy"] + (yo + 0.02) * s, g["z_sh"] + (zo + h_sp * 0.65) * s), 0.024 * s),
                    ((sx * (g["sw"] + (0.02 + h_sp * 0.72) * s), g["hy"] + (yo + 0.01) * s, g["z_sh"] + (zo + h_sp * 1.05) * s), 0.004 * s),
                ],
                color_base=c_obs, color_tip=c_obs_tip, weights={"Chest": 0.4, ua: 0.6}, n_sides=6,
            )
        # Triple jagged obsidian forearm bone-blade fins + wrist knuckle-plates
        for fz_t, fin_w in ((0.28, 0.105), (0.56, 0.118), (0.82, 0.088)):
            fz = g["z_elb"] * (1.0 - fz_t) + g["z_wri"] * fz_t
            mb_obs.add_wedge(
                (sx * (g["sw"] + 0.118 * s), g["hy"] + 0.02 * s, fz),
                (fin_w * s, 0.030 * s, 0.105 * s), taper_top=(0.15, 0.25),
                color=c_obs_tip, weights={fa: 1.0}, rot_euler=(0, sx * math.radians(68), 0), smooth=False,
            )
        # Obsidian shin/knee ridge blades
        for k_z, k_len in ((g["z_knee"] + 0.02 * s, 0.115), ((g["z_knee"] + g["z_ankle"]) * 0.55, 0.095)):
            mb_obs.add_cone(
                (sx * g["hx"], -0.105 * s, k_z), 0.032 * s, 0.0, k_len * s,
                color=c_obs, top_color=c_obs_tip, n_sides=6,
                weights={th_b: 0.4, sh_l: 0.6} if k_z > g["z_knee"] - 0.05 * s else {sh_l: 1.0},
                rot_euler=(math.radians(-62), 0, 0), smooth=False,
            )
        # Obsidian back-shoulder scapular bone crests
        mb_obs.add_wedge(
            (sx * 0.175 * s, g["hy"] + 0.185 * s, g["z_chest"] + 0.13 * s),
            (0.065 * s, 0.145 * s, 0.22 * s), taper_top=(0.2, 0.2),
            color=c_obs_tip, weights=cw, rot_euler=(math.radians(52), sx * math.radians(-18), 0), smooth=False,
        )

    # Organic triple diagonal battle-claw molten ember scars slashing across charcoal pectoral!
    for idx, (xo, zo, slen) in enumerate(((-0.04, 0.11, 0.22), (0.015, 0.08, 0.26), (0.07, 0.05, 0.18))):
        add_curved_tube(
            mb_molt,
            [
                (((xo - 0.065) * s, g["hy"] - 0.205 * s, g["z_chest"] + (zo + 0.065) * s), 0.008 * s, 0.008 * s, cw),
                ((xo * s,           g["hy"] - 0.228 * s, g["z_chest"] + zo * s),            0.012 * s, 0.010 * s, cw),
                (((xo + 0.065) * s, g["hy"] - 0.205 * s, g["z_chest"] + (zo - 0.075) * s), 0.006 * s, 0.006 * s, cw),
            ],
            color="#FF3010", tip_color="#FF6A18", n_sides=5, smooth=True, ao_strength=0.02,
        )

    mb_hide.finalize(make_hdos_material("HDOS_BlackDemon_Hide", pbr="scales"), arm_obj)
    mb_obs.finalize(make_hdos_material("HDOS_BlackDemon_Obsidian", pbr="chitin"), arm_obj)
    mb_molt.finalize(make_hdos_material("HDOS_BlackDemon_Molten", pbr="emissive", emissive_hex="#FF220E", emissive_strength=2.4), arm_obj)

    author_demon_clips(arm_obj, scale=s, style="black_smash", hunch_pitch=10.0, has_wings=False, has_tail=True, has_jaw=True, heavy=True)
    out = NPC_OUT_DIR / "black_demon.glb"
    export_glb(out)
    return out


# ==============================================================================
# 11. DELRITH (Varrock Stone Circle Boss — Obsidian-Crimson + Purple Arcane Runes!)
# ==============================================================================
def build_delrith_glb():
    clear_scene()
    s = 1.66
    arm_obj = create_armature(
        "DelrithRig",
        make_demon_bone_defs(scale=s, shoulder_w=0.30, hip_x=0.128, hunch_y=-0.055, has_wings=False, has_tail=True, has_jaw=True),
    )
    mb_hide = HdosMeshBuilder("Delrith_Hide")
    mb_iron = HdosMeshBuilder("Delrith_HornsIron")
    mb_rune = HdosMeshBuilder("Delrith_ArcaneRunes")

    c_hide, c_hide_hi, c_hide_d = "#3A141D", "#621F2D", "#1B090F"
    c_horn, c_horn_tip, c_shackle = "#1C1822", "#5C5468", "#484452"
    c_rune = "#DE48FF"

    g = build_demon_body(
        mb_hide, mb_iron, mb_rune, s=s,
        c_hide=c_hide, c_hide_hi=c_hide_hi, c_hide_d=c_hide_d,
        c_horn=c_horn, c_horn_tip=c_horn_tip, c_eye="#FF66FF",
        shoulder_w=0.30, hip_x=0.128, hunch_y=-0.055, bulk=1.08,
        ribbed=True, n_dorsal=6, horn_style="delrith", tail_style="spade",
        torso_n=14, limb_n=10,
    )

    cw = {"Chest": 1.0}
    hw = {"Head": 1.0}
    hy, hy_h, hz = g["hy"], g["hy_h"], g["z_head0"]

    # GLOWING PURPLE/MAGENTA ARCANE SUMMONING RUNES ON CHEST & HORNS!
    chest_c = Vector((0.0, hy - 0.215 * s, g["z_chest"] + 0.085 * s))
    mb_rune.add_ring(chest_c, 0.108 * s, 0.012 * s, color=c_rune, major_seg=12, minor_seg=5, weights=cw, rot_euler=(math.radians(90), 0, 0), smooth=False, ao_strength=0.02)
    mb_rune.add_ring(chest_c, 0.055 * s, 0.010 * s, color="#FF96FF", major_seg=8, minor_seg=4, weights=cw, rot_euler=(math.radians(90), 0, 0), smooth=False, ao_strength=0.02)
    for ang_d in (0, 60, 120):
        mb_rune.add_box(chest_c, (0.018 * s, 0.016 * s, 0.22 * s), color=c_rune, weights=cw, rot_euler=(0, math.radians(ang_d), 0), smooth=False, ao_strength=0.02)
    for sx in (-1.0, 1.0):
        for xo, zo, ang in ((0.145, 0.14, 28), (0.165, 0.05, -24), (0.115, -0.05, 16)):
            mb_rune.add_box(
                (sx * xo * s, hy - 0.188 * s, g["z_chest"] + zo * s),
                (0.068 * s, 0.016 * s, 0.018 * s), color=c_rune, weights=cw,
                rot_euler=(0, sx * math.radians(ang), sx * math.radians(18)), smooth=False, ao_strength=0.02,
            )
        for hp_c, r_ring, tilt_y in (
            ((sx * 0.155 * s, hy_h + 0.02 * s, hz + 0.29 * s), 0.052 * s, sx * -46),
            ((sx * 0.255 * s, hy_h + 0.05 * s, hz + 0.44 * s), 0.036 * s, sx * -26),
            ((sx * 0.268 * s, hy_h + 0.01 * s, hz + 0.59 * s), 0.022 * s, sx *  12),
        ):
            mb_rune.add_ring(
                hp_c, r_ring, 0.009 * s, color=c_rune, major_seg=10, minor_seg=4,
                weights=hw, rot_euler=(0, math.radians(tilt_y), 0), smooth=False, ao_strength=0.02,
            )

    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, sh_l = f"UpperArm_{side}", f"Forearm_{side}", f"Shin_{side}"
        add_ribbed_horn(
            mb_iron,
            [
                ((sx * 0.25 * s, hy + 0.03 * s, g["z_sh"] + 0.08 * s), 0.042 * s),
                ((sx * 0.37 * s, hy + 0.08 * s, g["z_sh"] + 0.18 * s), 0.028 * s),
                ((sx * 0.44 * s, hy + 0.06 * s, g["z_sh"] + 0.31 * s), 0.006 * s),
            ],
            color_base=c_horn, color_tip=c_horn_tip, weights={"Chest": 0.45, ua: 0.55}, n_sides=6,
        )
        w_pos = Vector((sx * (g["sw"] + 0.035 * s), hy - 0.018 * s, g["z_wri"] + 0.02 * s))
        mb_iron.add_ring(w_pos, 0.086 * s, 0.024 * s, color=c_shackle, major_seg=10, minor_seg=5, weights={fa: 1.0}, smooth=False)
        for li in range(2):
            mb_iron.add_ring(
                w_pos + Vector((sx * 0.092 * s, 0.0, -(0.04 + 0.055 * li) * s)),
                0.028 * s, 0.009 * s, color=c_horn_tip, major_seg=8, minor_seg=4,
                weights={fa: 1.0}, rot_euler=(math.radians(90), 0, math.radians(90 * li)), smooth=False,
            )
        mb_iron.add_ring((sx * g["hx"], 0.015 * s, g["z_ankle"] + 0.09 * s), 0.078 * s, 0.020 * s, color=c_shackle, major_seg=10, minor_seg=4, weights={sh_l: 1.0}, smooth=False)

    mb_hide.finalize(make_hdos_material("HDOS_Delrith_Hide", pbr="scales"), arm_obj)
    mb_iron.finalize(make_hdos_material("HDOS_Delrith_Iron", pbr="metal"), arm_obj)
    mb_rune.finalize(make_hdos_material("HDOS_Delrith_Runes", pbr="emissive", emissive_hex="#D636FF", emissive_strength=2.3), arm_obj)

    author_demon_clips(arm_obj, scale=s, style="delrith_slam", hunch_pitch=8.0, has_wings=False, has_tail=True, has_jaw=True, heavy=True)
    out = NPC_OUT_DIR / "delrith.glb"
    export_glb(out)
    return out


# ==============================================================================
# 12. TZHAAR (TzHaar-Hur-Tel — Interlocking Jagged Basalt-Obsidian over Narrow Magma Fissures!)
# ==============================================================================
def build_tzhaar_glb():
    clear_scene()
    s = 1.12
    arm_obj = create_armature(
        "TzHaarRig",
        make_human_bone_defs(scale=s, shoulder_w=0.280, hip_x=0.122, hunch_y=-0.062, leg_ratio=0.95, torso_ratio=1.02),
    )
    mb_rock = HdosMeshBuilder("TzHaar_Basalt")
    mb_obs = HdosMeshBuilder("TzHaar_Obsidian")
    mb_magma = HdosMeshBuilder("TzHaar_Magma")

    c_bas, c_bas_hi, c_bas_d = "#2B252C", "#48404E", "#19151C"
    c_obs, c_obs_hi = "#141118", "#3A3346"
    c_lava, c_lava_hot = "#FF5808", "#FFB224"

    sw = 0.280 * s
    hx = 0.122 * s
    hy = -0.062 * s
    z_hip = 0.86 * s * 0.95
    z_knee = 0.46 * s * 0.95
    z_ankle = 0.10 * s * 0.95
    z_spine = z_hip + 0.16 * s * 1.02
    z_chest = z_spine + 0.20 * s * 1.02
    z_neck = z_chest + 0.22 * s * 1.02
    z_head0 = z_neck + 0.07 * s
    z_sh = z_neck - 0.04 * s
    z_elb = z_sh - 0.27 * s * 1.02
    z_wri = z_elb - 0.25 * s * 1.02
    z_hand = z_wri - 0.10 * s

    # INCANDESCENT INNER MAGMA CORE (tightly recessed so ONLY narrow volcanic cracks/seams glow!)
    mb_magma.add_loft([
        {"c": (0, 0.0, z_hip - 0.04 * s),        "rx": 0.155 * s, "ry": 0.112 * s, "n": 12, "w": {"Pelvis": 1.0}},
        {"c": (0, hy * 0.4, z_spine + 0.04 * s), "rx": 0.155 * s, "ry": 0.110 * s, "n": 12, "w": {"Spine": 1.0}},
        {"c": (0, hy * 0.8, z_chest + 0.04 * s), "rx": 0.228 * s, "ry": 0.145 * s, "n": 12, "w": {"Chest": 1.0}},
        {"c": (0, hy, z_sh + 0.02 * s),          "rx": 0.255 * s, "ry": 0.152 * s, "n": 12, "w": {"Chest": 1.0}},
        {"c": (0, hy, z_neck + 0.05 * s),        "rx": 0.108 * s, "ry": 0.098 * s, "n": 12, "w": {"Neck": 0.6, "Head": 0.4}},
    ], color=c_lava, ring_colors=[c_lava, c_lava_hot, c_lava, c_lava_hot], cap_bottom=True, cap_top=True, smooth=True, ao_strength=0.04)

    # TIGHTLY INTERLOCKING SCULPTED BASALT-OBSIDIAN VOLCANIC TORSO CARAPACE!
    cw = {"Chest": 1.0}
    spw = {"Spine": 1.0}
    pw = {"Pelvis": 1.0}
    # Main faceted dark basalt torso hull (fluted volcanic ridges wrapping closely around magma core)
    mb_rock.add_loft([
        {"c": (0, 0.0, z_hip - 0.03 * s),        "rx": 0.172 * s, "ry": 0.125 * s, "n": 12, "w": pw, "flute_amp": 0.08, "flute_freq": 6},
        {"c": (0, hy * 0.4, z_spine + 0.04 * s), "rx": 0.168 * s, "ry": 0.122 * s, "n": 12, "w": spw, "flute_amp": 0.09, "flute_freq": 6},
        {"c": (0, hy * 0.8, z_chest + 0.04 * s), "rx": 0.242 * s, "ry": 0.154 * s, "n": 12, "w": cw, "flute_amp": 0.08, "flute_freq": 6},
        {"c": (0, hy, z_sh + 0.02 * s),          "rx": 0.268 * s, "ry": 0.160 * s, "n": 12, "w": cw, "flute_amp": 0.07, "flute_freq": 6},
    ], color=c_bas_d, ring_colors=[c_bas_d, c_bas, c_bas_d], cap_bottom=True, cap_top=True, smooth=False)

    # Sculpted jagged overlapping basalt chest plates leaving sharp narrow incandescent magma seams!
    for sx in (-1.0, 1.0):
        # Upper angled volcanic pectoral crag slab
        mb_rock.add_lobe(
            (sx * 0.132 * s, hy - 0.112 * s, z_chest + 0.12 * s),
            (0.135 * s, 0.095 * s, 0.118 * s), c_bas, cw, subdiv=2, jitter=0.10, seed=int(12 + sx * 5),
            rot_euler=(math.radians(-8), sx * math.radians(-14), sx * math.radians(18)), smooth=False,
        )
        # Sharp obsidian upper-chest volcanic ridge fin
        mb_obs.add_wedge(
            (sx * 0.155 * s, hy - 0.162 * s, z_chest + 0.19 * s), (0.145 * s, 0.052 * s, 0.105 * s),
            taper_top=(0.45, 0.35), color=c_obs_hi, weights=cw,
            rot_euler=(0, sx * math.radians(-22), sx * math.radians(18)), smooth=False,
        )
        # Hunched dorsal basalt back-crag boulder
        mb_rock.add_lobe(
            (sx * 0.135 * s, hy + 0.125 * s, z_chest + 0.13 * s),
            (0.135 * s, 0.105 * s, 0.145 * s), c_bas_d, cw, subdiv=2, jitter=0.12, seed=int(24 + sx * 7), smooth=False,
        )
        # Layered volcanic abdominal & rib slabs
        for ri, (rz_o, r_rad) in enumerate(((0.09, 0.088), (0.00, 0.082), (-0.08, 0.076))):
            mb_rock.add_lobe(
                (sx * 0.090 * s, hy * 0.4 - 0.092 * s, z_spine + rz_o * s),
                (r_rad * s, 0.068 * s, 0.052 * s), c_bas if ri % 2 == 0 else c_bas_hi,
                spw if ri < 2 else {"Spine": 0.45, "Pelvis": 0.55}, subdiv=1, jitter=0.10, seed=int(40 + ri * 7 + sx), smooth=False,
            )
    # Razor-thin glowing magma fissure veins carved directly across the chest plates!
    mb_magma.add_wedge((0.0, hy - 0.195 * s, z_chest + 0.11 * s), (0.022 * s, 0.018 * s, 0.24 * s), taper_top=(0.35, 0.5), color=c_lava_hot, weights=cw, smooth=False, ao_strength=0.02)
    for sx in (-1.0, 1.0):
        mb_magma.add_box((sx * 0.095 * s, hy - 0.175 * s, z_chest + 0.03 * s), (0.14 * s, 0.018 * s, 0.016 * s), color=c_lava, weights=cw, rot_euler=(0, sx * math.radians(18), sx * math.radians(16)), smooth=False, ao_strength=0.02)
        mb_magma.add_box((sx * 0.085 * s, hy * 0.4 - 0.148 * s, z_spine + 0.04 * s), (0.12 * s, 0.016 * s, 0.014 * s), color=c_lava, weights=spw, rot_euler=(0, sx * math.radians(-14), sx * math.radians(12)), smooth=False, ao_strength=0.02)

    # Jagged volcanic dorsal obsidian crag ridge down hunched back!
    for i, (dz, dy, wb) in enumerate((
        (z_neck + 0.04 * s, hy + 0.16 * s, cw),
        (z_chest + 0.14 * s, hy + 0.21 * s, cw),
        (z_chest + 0.00 * s, hy + 0.19 * s, cw),
        (z_spine + 0.07 * s, hy * 0.5 + 0.16 * s, spw),
        (z_hip + 0.05 * s, 0.15 * s, pw),
    )):
        mb_obs.add_wedge(
            (0.0, dy, dz), (0.072 * s, 0.135 * s, 0.185 * s), taper_top=(0.20, 0.22),
            color=c_obs_hi if i % 2 == 0 else c_bas_hi, weights=wb, rot_euler=(math.radians(50), 0, 0), smooth=False,
        )

    # Layered faceted volcanic basalt loin-skirt slabs
    for i in range(8):
        ang = 2.0 * math.pi * i / 8.0 + math.pi / 8.0
        ca, sa = math.cos(ang), math.sin(ang)
        w = {"Pelvis": 0.65, "Thigh_L": 0.35} if ca > 0.15 else ({"Pelvis": 0.65, "Thigh_R": 0.35} if ca < -0.15 else pw)
        mb_rock.add_armor_plate(
            (ca * 0.192 * s, sa * 0.152 * s, z_hip - 0.09 * s),
            width=0.135 * s, height=0.25 * s, depth=0.042 * s,
            color=c_bas_d if i % 2 == 0 else c_bas, trim_color=c_obs_hi,
            curvature=0.16, weights=w, rot_euler=(math.radians(-12), 0, ang + math.pi * 0.5),
        )

    # ICONIC TZHAAR VOLCANIC HEAD (Jagged Basalt Brow Plates & Crown Spines over Glowing Lava Eyes/Fissure!)
    hw = {"Head": 1.0}
    hy_h = hy * 1.15
    hz = z_head0
    # Inner magma face glow
    mb_magma.add_lobe((0.0, hy_h - 0.015 * s, hz + 0.115 * s), (0.088 * s, 0.098 * s, 0.100 * s), c_lava_hot, hw, subdiv=2, smooth=True, ao_strength=0.02)
    # Heavy angular faceted basalt skull & brow overhang
    mb_rock.add_lobe((0.0, hy_h + 0.005 * s, hz + 0.165 * s), (0.128 * s, 0.138 * s, 0.115 * s), c_bas, hw, subdiv=2, jitter=0.08, seed=71, smooth=False)
    mb_rock.add_box((0.0, hy_h - 0.030 * s, hz + 0.210 * s), (0.245 * s, 0.255 * s, 0.072 * s), color=c_bas_hi, bevel=0.016 * s, weights=hw, rot_euler=(math.radians(12), 0, 0), smooth=False)
    # Carved basalt jaw & nose bridge leaving blazing orange eye slits & lava mouth crack!
    mb_rock.add_box((0.0, hy_h - 0.045 * s, hz + 0.028 * s), (0.178 * s, 0.198 * s, 0.068 * s), color=c_bas_d, bevel=0.014 * s, weights=hw, smooth=False)
    mb_rock.add_box((0.0, hy_h - 0.132 * s, hz + 0.132 * s), (0.044 * s, 0.048 * s, 0.105 * s), color=c_bas_hi, bevel=0.008 * s, weights=hw, smooth=False)
    mb_magma.add_box((0.0, hy_h - 0.138 * s, hz + 0.068 * s), (0.085 * s, 0.018 * s, 0.016 * s), color="#FFD848", weights=hw, smooth=False, ao_strength=0.02)
    for sx in (-1.0, 1.0):
        mb_rock.add_box((sx * 0.108 * s, hy_h - 0.03 * s, hz + 0.122 * s), (0.064 * s, 0.185 * s, 0.105 * s), color=c_bas, bevel=0.012 * s, weights=hw, smooth=False)
        mb_magma.add_lobe((sx * 0.052 * s, hy_h - 0.135 * s, hz + 0.140 * s), (0.028 * s, 0.020 * s, 0.018 * s), "#FFE252", hw, subdiv=1, smooth=True, ao_strength=0.02)
        # Iconic swept jagged volcanic obsidian crown horns/fins flaring back from brow!
        add_curved_tube(
            mb_obs,
            [
                ((sx * 0.095 * s, hy_h - 0.02 * s, hz + 0.22 * s), 0.048 * s, 0.028 * s, hw),
                ((sx * 0.195 * s, hy_h + 0.08 * s, hz + 0.29 * s), 0.038 * s, 0.022 * s, hw),
                ((sx * 0.265 * s, hy_h + 0.21 * s, hz + 0.36 * s), 0.018 * s, 0.012 * s, hw),
            ],
            color=c_obs, tip_color=c_bas_hi, n_sides=8, sharp_tip=True, smooth=False,
        )
    mb_obs.add_wedge((0.0, hy_h + 0.06 * s, hz + 0.31 * s), (0.048 * s, 0.24 * s, 0.14 * s), taper_top=(0.30, 0.40), color=c_obs_hi, weights=hw, rot_euler=(math.radians(-18), 0, 0), smooth=False)

    # VOLCANIC CRAG ARMS, NARROW MAGMA JOINT CREVICES & BASALT PILLAR LEGS (Z = 0.000!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh_b, ua_b, fa_b, ha_b = f"Shoulder_{side}", f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        th_b, sh_l, ft_b = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"

        # Narrow magma shoulder core wrapped tightly by sculpted craggy volcanic shoulder boulder!
        mb_magma.add_lobe((sx * sw, hy, z_sh - 0.01 * s), (0.072 * s, 0.070 * s, 0.070 * s), c_lava, {"Chest": 0.45, sh_b: 0.25, ua_b: 0.30}, subdiv=1, smooth=True, ao_strength=0.04)
        mb_rock.add_lobe(
            (sx * (sw + 0.02 * s), hy, z_sh + 0.04 * s), (0.142 * s, 0.138 * s, 0.125 * s),
            c_bas_hi, {"Chest": 0.45, sh_b: 0.25, ua_b: 0.30}, subdiv=2, jitter=0.14, seed=int(100 + sx * 11), smooth=False,
        )
        mb_obs.add_wedge(
            (sx * (sw + 0.08 * s), hy, z_sh + 0.14 * s), (0.092 * s, 0.15 * s, 0.15 * s), taper_top=(0.22, 0.32),
            color=c_obs_hi, weights={"Chest": 0.4, ua_b: 0.6}, rot_euler=(0, sx * math.radians(30), 0), smooth=False,
        )
        # Arm magma core + tightly overlapping jagged basalt bicep & heavy forearm crags
        mb_magma.add_limb([
            ((sx * sw, hy, z_sh - 0.02 * s), 0.056 * s, 0.056 * s, {ua_b: 1.0}),
            ((sx * (sw + 0.025 * s), hy + 0.015 * s, z_elb), 0.052 * s, 0.052 * s, {ua_b: 0.5, fa_b: 0.5}),
            ((sx * (sw + 0.035 * s), hy - 0.020 * s, z_wri), 0.046 * s, 0.046 * s, {fa_b: 0.8, ha_b: 0.2}),
        ], color=c_lava, n_sides=8, smooth=True, ao_strength=0.04)
        mb_rock.add_lobe((sx * (sw + 0.015 * s), hy + 0.008 * s, (z_sh + z_elb) * 0.5), (0.095 * s, 0.098 * s, 0.128 * s), c_bas, {ua_b: 1.0}, subdiv=2, jitter=0.10, seed=int(120 + sx * 9), smooth=False)
        mb_rock.add_lobe((sx * (sw + 0.032 * s), hy - 0.005 * s, (z_elb + z_wri) * 0.50), (0.102 * s, 0.106 * s, 0.138 * s), c_bas_hi, {fa_b: 1.0}, subdiv=2, jitter=0.10, seed=int(140 + sx * 9), smooth=False)
        mb_obs.add_wedge((sx * (sw + 0.095 * s), hy + 0.03 * s, z_elb), (0.068 * s, 0.088 * s, 0.12 * s), taper_top=(0.2, 0.2), color=c_obs_hi, weights={fa_b: 1.0}, rot_euler=(math.radians(95), sx * math.radians(24), 0), smooth=False)

        h_c = Vector((sx * (sw + 0.035 * s), hy - 0.038 * s, (z_wri + z_hand) * 0.5))
        mb_rock.add_box(h_c, (0.125 * s, 0.135 * s, 0.132 * s), color=c_bas_d, bevel=0.020 * s, weights={ha_b: 1.0}, smooth=False)
        for fi in (-1, 0, 1):
            mb_obs.add_box(h_c + Vector((fi * 0.038 * s, -0.046 * s, -0.072 * s)), (0.032 * s, 0.045 * s, 0.070 * s), color=c_obs_hi, bevel=0.006 * s, weights={ha_b: 1.0}, smooth=False)

        # Stout overlapping basalt-obsidian legs with narrow glowing knee crack + wide boulder feet at Z = 0.000!
        bx = sx * hx
        mb_magma.add_limb([
            ((bx, 0.0, z_hip),                   0.070 * s, 0.074 * s, {"Pelvis": 0.3, th_b: 0.7}),
            ((bx, -0.01 * s, z_knee),            0.066 * s, 0.070 * s, {th_b: 0.5, sh_l: 0.5}),
            ((bx,  0.01 * s, z_ankle + 0.03 * s), 0.058 * s, 0.062 * s, {sh_l: 0.8, ft_b: 0.2}),
        ], color=c_lava, n_sides=8, smooth=True, ao_strength=0.04)
        mb_rock.add_lobe((bx, -0.006 * s, (z_hip + z_knee) * 0.52), (0.118 * s, 0.122 * s, 0.190 * s), c_bas, {th_b: 1.0}, subdiv=2, jitter=0.09, seed=int(160 + sx * 5), smooth=False)
        mb_obs.add_wedge((bx, -0.095 * s, z_knee + 0.02 * s), (0.095 * s, 0.055 * s, 0.105 * s), taper_top=(0.55, 0.45), color=c_obs_hi, weights={th_b: 0.5, sh_l: 0.5}, smooth=False)
        mb_rock.add_lobe((bx,  0.006 * s, (z_knee + z_ankle) * 0.54), (0.108 * s, 0.114 * s, 0.180 * s), c_bas_hi, {sh_l: 1.0}, subdiv=2, jitter=0.09, seed=int(180 + sx * 5), smooth=False)

        fw = {ft_b: 1.0}
        fx = 0.098 * s
        mb_rock.add_loft([
            ([
                (bx - fx,        0.095 * s, 0.000),
                (bx + fx,        0.095 * s, 0.000),
                (bx + fx * 1.08, -0.065 * s, 0.000),
                (bx + fx * 0.78, -0.195 * s, 0.000),
                (bx - fx * 0.78, -0.195 * s, 0.000),
                (bx - fx * 1.08, -0.065 * s, 0.000),
            ], fw),
            ([
                (bx - fx * 0.88,  0.080 * s, 0.118 * s),
                (bx + fx * 0.88,  0.080 * s, 0.118 * s),
                (bx + fx * 0.90, -0.055 * s, 0.108 * s),
                (bx + fx * 0.58, -0.165 * s, 0.068 * s),
                (bx - fx * 0.58, -0.165 * s, 0.068 * s),
                (bx - fx * 0.90, -0.055 * s, 0.108 * s),
            ], fw),
        ], color=c_bas_d, cap_bottom=True, cap_top=True, smooth=False)

    # OBSIDIAN MERCHANT / CRAFTER STAFF (Toktz-mej-tal volcanic staff in Weapon_R!)
    hr = Vector((-sw - 0.035 * s, hy - 0.038 * s, (z_wri + z_hand) * 0.5))
    wr = {"Weapon_R": 1.0}
    st_pts = [
        (hr + Vector((0.0,  0.14 * s, -0.56 * s)), 0.028 * s, 0.028 * s, wr),
        (hr + Vector((0.0,  0.06 * s, -0.24 * s)), 0.030 * s, 0.030 * s, wr),
        (hr + Vector((0.0,  0.00 * s,  0.00 * s)), 0.032 * s, 0.032 * s, wr),
        (hr + Vector((0.0, -0.10 * s,  0.38 * s)), 0.035 * s, 0.035 * s, wr),
        (hr + Vector((0.0, -0.20 * s,  0.76 * s)), 0.039 * s, 0.039 * s, wr),
        (hr + Vector((0.0, -0.26 * s,  1.02 * s)), 0.045 * s, 0.045 * s, wr),
    ]
    add_curved_tube(mb_obs, st_pts, color=c_obs, tip_color=c_obs_hi, n_sides=10, flute_amp=0.10, flute_freq=5, smooth=False)
    for idx in (1, 3, 4):
        mb_magma.add_ring(Vector(st_pts[idx][0]), 0.040 * s, 0.010 * s, color=c_lava_hot, major_seg=10, minor_seg=5, weights=wr, smooth=False, ao_strength=0.02)
    top_p = Vector(st_pts[-1][0])
    mb_magma.add_lobe(top_p + Vector((0, -0.03 * s, 0.16 * s)), (0.075 * s, 0.075 * s, 0.118 * s), c_lava_hot, wr, subdiv=2, smooth=False, ao_strength=0.02)
    for i in range(4):
        ang = math.pi * 0.5 * i + math.pi * 0.25
        ca, sa = math.cos(ang), math.sin(ang)
        mb_obs.add_wedge(
            top_p + Vector((ca * 0.098 * s, -0.03 * s + sa * 0.098 * s, 0.14 * s)),
            (0.038 * s, 0.080 * s, 0.30 * s), taper_top=(0.22, 0.15),
            color=c_obs_hi, weights=wr, rot_euler=(sa * math.radians(-18), ca * math.radians(18), ang), smooth=False,
        )

    mb_rock.finalize(make_hdos_material("HDOS_TzHaar_Basalt", pbr="stone"), arm_obj, crease_angle_deg=26.0)
    mb_obs.finalize(make_hdos_material("HDOS_TzHaar_Obsidian", pbr="chitin"), arm_obj, crease_angle_deg=26.0)
    mb_magma.finalize(make_hdos_material("HDOS_TzHaar_Magma", pbr="emissive", emissive_hex="#FF5A0A", emissive_strength=2.2), arm_obj)

    author_barrows_clips(arm_obj, scale=s, style="ahrim_staff")
    out = NPC_OUT_DIR / "tzhaar.glb"
    export_glb(out)
    return out


# ==============================================================================
# 13. ABYSSAL DEMON (Sleek Pitch-Black Predator — Swept Dorsal Fins, Giant Scythe-Claw Arms!)
# ==============================================================================
def build_abyssal_demon_glb():
    clear_scene()
    s = 1.18
    arm_obj = create_armature(
        "AbyssalDemonRig",
        make_demon_bone_defs(
            scale=s, shoulder_w=0.235, hip_x=0.108, hunch_y=-0.095,
            leg_ratio=1.04, torso_ratio=1.02, has_wings=False, has_tail=True, has_jaw=True,
        ),
    )
    mb_hide = HdosMeshBuilder("Abyssal_Hide")
    mb_blade = HdosMeshBuilder("Abyssal_Blades")
    mb_eye = HdosMeshBuilder("Abyssal_Eyes")

    c_blk, c_blk_hi, c_blk_d = "#18131F", "#30253C", "#0B0810"
    c_cr, c_blade, c_blade_hi, c_fang = "#4E1424", "#15111C", "#625276", "#F2ECDE"

    sw = 0.235 * s
    hx = 0.108 * s
    hy = -0.095 * s
    z_hip = 0.86 * s * 1.04
    z_knee = 0.46 * s * 1.04
    z_ankle = 0.10 * s * 1.04
    z_spine = z_hip + 0.16 * s * 1.02
    z_chest = z_spine + 0.20 * s * 1.02
    z_neck = z_chest + 0.22 * s * 1.02
    z_head0 = z_neck + 0.07 * s
    z_sh = z_neck - 0.04 * s
    z_elb = z_sh - 0.27 * s * 1.02
    z_wri = z_elb - 0.25 * s * 1.02
    z_hand = z_wri - 0.10 * s

    # Sleek, Whip-Lean Sculpted Hunched Pitch-Black Torso + Ribcage Ridges!
    mb_hide.add_loft([
        {"c": (0, 0.0, z_hip - 0.06 * s),        "rx": 0.155 * s, "ry": 0.112 * s, "n": 16, "w": {"Pelvis": 1.0}},
        {"c": (0, hy * 0.25, z_spine + 0.02 * s), "rx": 0.128 * s, "ry": 0.098 * s, "n": 16, "w": {"Spine": 0.85, "Pelvis": 0.15}, "flute_amp": 0.06, "flute_freq": 8},
        {"c": (0, hy * 0.65, z_chest + 0.02 * s), "rx": 0.222 * s, "ry": 0.140 * s, "n": 16, "w": {"Chest": 0.85, "Spine": 0.15}, "keel_front": 0.038 * s, "flute_amp": 0.055, "flute_freq": 8},
        {"c": (0, hy, z_sh + 0.02 * s),          "rx": 0.268 * s, "ry": 0.150 * s, "n": 16, "w": {"Chest": 1.0}, "keel_front": 0.044 * s},
        {"c": (0, hy * 1.06, z_neck + 0.04 * s), "rx": 0.125 * s, "ry": 0.108 * s, "n": 16, "w": {"Chest": 0.5, "Neck": 0.5}},
    ], color=c_blk, ring_colors=[c_blk_d, c_cr, c_blk, c_blk_hi], cap_bottom=True, cap_top=True, smooth=True)

    # Sculpted sinewy pectorals, jagged abyssal rib-bands, abdominal tendons & neck muscles
    for sx in (-1.0, 1.0):
        mb_hide.add_lobe((sx * 0.102 * s, hy - 0.108 * s, z_chest + 0.09 * s), (0.096 * s, 0.052 * s, 0.072 * s), c_blk_hi, {"Chest": 1.0}, subdiv=2, smooth=True)
        mb_hide.add_lobe((sx * 0.105 * s, hy + 0.03 * s, z_neck + 0.01 * s), (0.085 * s, 0.072 * s, 0.062 * s), c_blk_d, {"Chest": 0.6, "Neck": 0.4}, subdiv=2, smooth=True)
        for rz_o in (0.04, -0.05):
            mb_hide.add_lobe((sx * 0.048 * s, hy * 0.35 - 0.092 * s, z_spine + (0.08 + rz_o) * s), (0.044 * s, 0.024 * s, 0.036 * s), c_cr, {"Spine": 0.75, "Pelvis": 0.25}, subdiv=1, smooth=True)
        for rk in range(4):
            rz = z_spine + (0.04 + rk * 0.058) * s
            add_curved_tube(
                mb_hide,
                [
                    ((sx * 0.09 * s, hy * 0.4 - 0.095 * s, rz), 0.017 * s, 0.013 * s, {"Spine": 0.55, "Chest": 0.45}),
                    ((sx * 0.18 * s, hy * 0.4 + 0.005 * s, rz + 0.02 * s), 0.016 * s, 0.012 * s, {"Spine": 0.5, "Chest": 0.5}),
                    ((sx * 0.12 * s, hy * 0.4 + 0.105 * s, rz + 0.035 * s), 0.012 * s, 0.010 * s, {"Chest": 0.7, "Spine": 0.3}),
                ],
                color=c_cr if rk % 2 == 1 else c_blk_hi, n_sides=8, smooth=True,
            )
    mb_hide.add_loft([
        {"c": (0, hy, z_neck - 0.01 * s),         "rx": 0.088 * s, "ry": 0.086 * s, "n": 12, "w": {"Neck": 0.7, "Chest": 0.3}},
        {"c": (0, hy * 1.15, z_head0 + 0.04 * s), "rx": 0.076 * s, "ry": 0.082 * s, "n": 12, "w": {"Neck": 0.4, "Head": 0.6}},
    ], color=c_blk_d, cap_bottom=True, cap_top=True, smooth=True)

    # RAZOR-SHARP DORSAL SPINE FINS (7 sweeping large obsidian shark-blades + flanking vertebra ridges!)
    for i in range(7):
        t = i / 6.0
        dz = z_neck + 0.03 * s - t * (z_neck - z_hip - 0.03 * s)
        dy = hy * (1.0 - t) + (0.142 + 0.032 * math.sin(t * math.pi)) * s
        fin_h = (0.24 + 0.11 * math.sin(t * math.pi)) * s
        wb = {"Chest": 1.0} if t < 0.5 else ({"Spine": 1.0} if t < 0.8 else {"Pelvis": 1.0})
        add_curved_tube(
            mb_blade,
            [
                ((0.0, dy - 0.02 * s, dz), 0.022 * s, 0.056 * s, wb),
                ((0.0, dy + fin_h * 0.52, dz + fin_h * 0.46), 0.014 * s, 0.038 * s, wb),
                ((0.0, dy + fin_h * 1.08, dz + fin_h * 0.70), 0.003 * s, 0.005 * s, wb),
            ],
            color=c_blade, tip_color=c_blade_hi, n_sides=8, sharp_tip=True, smooth=False,
        )
        if 1 <= i <= 5:
            for sx in (-1.0, 1.0):
                mb_blade.add_cone((sx * 0.055 * s, dy - 0.01 * s, dz), 0.016 * s, 0.0, 0.085 * s, color=c_blade_hi, n_sides=5, weights=wb, rot_euler=(math.radians(52), sx * math.radians(24), 0), smooth=False)

    # ELONGATED PREDATOR SKULL HEAD + FLARED CHEEKS + JAGGED FANGED GRIN + GLOWING CRIMSON EYES!
    hw = {"Head": 1.0}
    jw = {"Jaw": 1.0}
    hy_h = hy * 1.15
    hz = z_head0
    add_curved_tube(
        mb_hide,
        [
            ((0.0, hy_h - 0.16 * s, hz + 0.09 * s), 0.072 * s, 0.056 * s, hw),
            ((0.0, hy_h - 0.05 * s, hz + 0.135 * s), 0.104 * s, 0.092 * s, hw),
            ((0.0, hy_h + 0.08 * s, hz + 0.20 * s), 0.088 * s, 0.082 * s, hw),
            ((0.0, hy_h + 0.22 * s, hz + 0.26 * s), 0.048 * s, 0.050 * s, hw),
            ((0.0, hy_h + 0.36 * s, hz + 0.30 * s), 0.008 * s, 0.010 * s, hw),
        ],
        color=c_blk, tip_color=c_blk_hi, n_sides=12, sharp_tip=True, smooth=True,
    )
    # Sculpted jagged cheekbone crests & articulated hinged predator lower jaw
    for sx in (-1.0, 1.0):
        mb_blade.add_wedge((sx * 0.098 * s, hy_h - 0.065 * s, hz + 0.11 * s), (0.042 * s, 0.125 * s, 0.040 * s), taper_top=(0.3, 0.4), color=c_blk_hi, weights=hw, rot_euler=(0, 0, sx * math.radians(22)), smooth=False)
    mb_hide.add_box((0.0, hy_h - 0.125 * s, hz + 0.036 * s), (0.132 * s, 0.168 * s, 0.052 * s), color=c_blk_d, bevel=0.014 * s, weights=jw, smooth=True)
    mb_hide.add_box((0.0, hy_h - 0.135 * s, hz + 0.062 * s), (0.108 * s, 0.125 * s, 0.028 * s), color="#3A0610", weights=jw, smooth=False)
    # 12 razor needle fangs (upper & lower wide jagged predator grin!)
    for fx, fy_off in ((-0.056, 0.022), (-0.034, 0.008), (-0.012, 0.0), (0.012, 0.0), (0.034, 0.008), (0.056, 0.022)):
        mb_blade.add_cone(
            (fx * s, hy_h - (0.184 - fy_off) * s, hz + 0.084 * s), 0.010 * s, 0.0, (0.040 + 0.014 * (abs(fx) > 0.025)) * s,
            color=c_fang, n_sides=5, weights=hw, rot_euler=(math.radians(176), 0, 0), smooth=False,
        )
        mb_blade.add_cone(
            (fx * s, hy_h - (0.186 - fy_off) * s, hz + 0.048 * s), 0.009 * s, 0.0, (0.036 + 0.012 * (abs(fx) > 0.025)) * s,
            color=c_fang, n_sides=5, weights=jw, rot_euler=(math.radians(-12), 0, 0), smooth=False,
        )
    for sx in (-1.0, 1.0):
        # Blazing narrow slit glowing crimson eyes!
        mb_eye.add_lobe(
            (sx * 0.050 * s, hy_h - 0.145 * s, hz + 0.136 * s), (0.034 * s, 0.020 * s, 0.015 * s),
            "#FF2034", hw, subdiv=2, rot_euler=(0, sx * math.radians(24), sx * math.radians(-16)), smooth=True, ao_strength=0.02,
        )
        # Twin sweeping curved razor Abyssal Demon horns (12-sided high detail!)
        add_ribbed_horn(
            mb_blade,
            [
                ((sx * 0.072 * s, hy_h + 0.01 * s, hz + 0.19 * s), 0.042 * s),
                ((sx * 0.175 * s, hy_h + 0.12 * s, hz + 0.32 * s), 0.032 * s),
                ((sx * 0.235 * s, hy_h + 0.28 * s, hz + 0.46 * s), 0.018 * s),
                ((sx * 0.185 * s, hy_h + 0.44 * s, hz + 0.58 * s), 0.004 * s),
            ],
            color_base=c_blade, color_tip=c_blade_hi, weights=hw, n_sides=10,
        )

    # MASSIVE CURVED TWIN SCYTHE-CLAW FOREARMS + SLEEK ELONGATED LEGS
    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh_b, ua_b, fa_b, ha_b = f"Shoulder_{side}", f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        th_b, sh_l, ft_b = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"

        # Angular spiked shoulder carapace & dual dorsal-shoulder blades
        mb_hide.add_lobe((sx * sw, hy, z_sh), (0.095 * s, 0.090 * s, 0.088 * s), c_blk_hi, {"Chest": 0.4, sh_b: 0.3, ua_b: 0.3}, subdiv=2, smooth=True)
        for yo, h_sp, ay in ((-0.02, 0.185, 34), (0.04, 0.145, 54)):
            add_ribbed_horn(
                mb_blade,
                [
                    ((sx * (sw + 0.03 * s), hy + yo * s, z_sh + 0.04 * s), 0.026 * s),
                    ((sx * (sw + 0.11 * s), hy + (yo + 0.05) * s, z_sh + (0.04 + h_sp * 0.6) * s), 0.015 * s),
                    ((sx * (sw + 0.15 * s), hy + (yo + 0.09) * s, z_sh + (0.04 + h_sp) * s), 0.003 * s),
                ],
                color_base=c_blade, color_tip=c_blade_hi, weights={"Chest": 0.3, ua_b: 0.7}, n_sides=6, flute_amp=0.0, rib_rings=0.0, smooth=False,
            )

        p_elb = Vector((sx * (sw + 0.025 * s), hy + 0.015 * s, z_elb))
        p_wri = Vector((sx * (sw + 0.035 * s), hy - 0.020 * s, z_wri))
        p_hand = Vector((sx * (sw + 0.035 * s), hy - 0.042 * s, z_hand))
        mb_hide.add_limb([
            ((sx * sw, hy, z_sh), 0.072 * s, 0.072 * s, {"Chest": 0.3, ua_b: 0.7}),
            ((sx * (sw + 0.015 * s), hy + 0.01 * s, (z_sh + z_elb) * 0.5), 0.060 * s, 0.062 * s, {ua_b: 1.0}),
            (p_elb, 0.052 * s, 0.054 * s, {ua_b: 0.5, fa_b: 0.5}),
            ((p_elb + p_wri) * 0.5, 0.060 * s, 0.064 * s, {fa_b: 1.0}),
            (p_wri, 0.048 * s, 0.054 * s, {fa_b: 0.65, ha_b: 0.35}),
        ], color=c_blk, ring_colors=[c_blk_d, c_blk_hi, c_blk, c_cr], n_sides=12, smooth=True)

        # Sweeping elbow backward blade fin
        add_ribbed_horn(
            mb_blade,
            [
                (p_elb + Vector((sx * 0.02 * s, 0.03 * s, 0.01 * s)), 0.026 * s),
                (p_elb + Vector((sx * 0.06 * s, 0.14 * s, 0.02 * s)), 0.016 * s),
                (p_elb + Vector((sx * 0.08 * s, 0.24 * s, 0.07 * s)), 0.003 * s),
            ],
            color_base=c_blade, color_tip=c_blade_hi, weights={fa_b: 1.0}, n_sides=6, flute_amp=0.0, rib_rings=0.0, smooth=False,
        )

        # MASSIVE SIGNATURE CURVED MANTIS / SCYTHE-CLAW FOREARM BLADE (sweeping boldly forward & outward!)
        scythe_spine = [
            (p_wri + Vector((0.0,  0.00 * s,  0.09 * s)), 0.024 * s, 0.072 * s, {fa_b: 0.75, ha_b: 0.25}),
            (p_hand + Vector((sx * 0.03 * s, -0.08 * s,  0.02 * s)), 0.022 * s, 0.086 * s, {fa_b: 0.3, ha_b: 0.7}),
            (p_hand + Vector((sx * 0.08 * s, -0.26 * s, -0.06 * s)), 0.017 * s, 0.082 * s, {ha_b: 1.0}),
            (p_hand + Vector((sx * 0.07 * s, -0.46 * s, -0.18 * s)), 0.013 * s, 0.060 * s, {ha_b: 1.0}),
            (p_hand + Vector((sx * 0.01 * s, -0.56 * s, -0.34 * s)), 0.003 * s, 0.005 * s, {ha_b: 1.0}),
        ]
        add_curved_tube(mb_blade, scythe_spine, color=c_blade, tip_color=c_blade_hi, n_sides=8, sharp_tip=True, smooth=False)
        # Raised obsidian forearm bracer-ridge + 3 jagged inner scythe-teeth + secondary grappling talon!
        mb_blade.add_armor_plate(
            (p_elb + p_wri) * 0.5 + Vector((sx * 0.045 * s, 0.0, 0.0)),
            width=0.11 * s, height=0.22 * s, depth=0.024 * s,
            color=c_blade, trim_color=c_blade_hi, curvature=0.26, weights={fa_b: 1.0},
            rot_euler=(0, 0, sx * math.radians(-90)),
        )
        for tooth_p in (
            p_hand + Vector((sx * 0.05 * s, -0.16 * s, -0.07 * s)),
            p_hand + Vector((sx * 0.07 * s, -0.29 * s, -0.13 * s)),
            p_hand + Vector((sx * 0.06 * s, -0.41 * s, -0.20 * s)),
        ):
            mb_blade.add_cone(tooth_p, 0.016 * s, 0.0, 0.082 * s, color=c_cr, n_sides=5, weights={ha_b: 1.0}, rot_euler=(math.radians(150), 0, 0), smooth=False)
        add_ribbed_horn(
            mb_blade,
            [
                (p_hand + Vector((-sx * 0.015 * s, -0.02 * s, 0.01 * s)), 0.024 * s),
                (p_hand + Vector((-sx * 0.030 * s, -0.19 * s, -0.09 * s)), 0.015 * s),
                (p_hand + Vector((-sx * 0.025 * s, -0.32 * s, -0.25 * s)), 0.003 * s),
            ],
            color_base=c_cr, color_tip=c_blade_hi, weights={ha_b: 1.0}, n_sides=8, flute_amp=0.0, rib_rings=0.0, smooth=False,
        )

        # Sleek sinewy predator legs w/ sculpted thigh/calf muscle lobes, blade-spurs & razor hooves (EXACT Z = 0.000!)
        bx = sx * hx
        mb_hide.add_limb([
            ((bx, 0.0, z_hip),                            0.092 * s, 0.100 * s, {"Pelvis": 0.35, th_b: 0.65}),
            ((bx, -0.02 * s, (z_hip + z_knee) * 0.5),     0.080 * s, 0.088 * s, {th_b: 1.0}),
            ((bx, -0.032 * s, z_knee),                    0.064 * s, 0.070 * s, {th_b: 0.5, sh_l: 0.5}),
            ((bx,  0.026 * s, (z_knee + z_ankle) * 0.56), 0.066 * s, 0.072 * s, {sh_l: 1.0}),
            ((bx,  0.022 * s, z_ankle + 0.02 * s),        0.048 * s, 0.054 * s, {sh_l: 0.8, ft_b: 0.2}),
        ], color=c_blk, ring_colors=[c_blk_d, c_blk_hi, c_blk, c_blk_d], n_sides=14, smooth=True)
        mb_hide.add_lobe((bx, -0.038 * s, (z_hip + z_knee) * 0.52), (0.066 * s, 0.062 * s, 0.125 * s), c_blk_hi, {th_b: 1.0}, subdiv=2, smooth=True)
        mb_hide.add_lobe((bx,  0.048 * s, (z_knee + z_ankle) * 0.60), (0.058 * s, 0.056 * s, 0.110 * s), c_cr, {sh_l: 1.0}, subdiv=2, smooth=True)
        mb_blade.add_cone((bx, -0.078 * s, z_knee), 0.022 * s, 0.0, 0.110 * s, color=c_blade_hi, n_sides=6, weights={th_b: 0.5, sh_l: 0.5}, rot_euler=(math.radians(-62), 0, 0), smooth=False)
        mb_blade.add_cone((bx,  0.072 * s, z_ankle + 0.12 * s), 0.018 * s, 0.0, 0.105 * s, color=c_blade_hi, n_sides=6, weights={sh_l: 1.0}, rot_euler=(math.radians(108), 0, 0), smooth=False)
        add_cloven_hoof(mb_blade, bx, s, leg_r=0.94, color_hoof=c_blade, w_foot={ft_b: 1.0}, z_ankle=z_ankle)

    # Whip-thin segmented abyssal tail ending in double crescent razor blade
    add_barbed_tail(
        mb_hide, mb_blade,
        root_pt=(0.0, 0.11 * s, z_hip - 0.02 * s),
        s=s, color_skin=c_blk_d, color_tip=c_blade_hi,
        w_pelvis={"Pelvis": 1.0}, w_t1={"Tail_1": 1.0}, w_t2={"Tail_2": 1.0}, w_t3={"Tail_3": 1.0},
        length_mult=1.14, thick_mult=0.80, style="crescent",
    )

    mb_hide.finalize(make_hdos_material("HDOS_Abyssal_Hide", pbr="scales"), arm_obj)
    mb_blade.finalize(make_hdos_material("HDOS_Abyssal_Blades", pbr="chitin"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_Abyssal_Eyes", pbr="emissive", emissive_hex="#FF1A2A", emissive_strength=2.4), arm_obj)

    author_demon_clips(arm_obj, scale=s, style="abyssal_scythe", hunch_pitch=16.0, has_wings=False, has_tail=True, has_jaw=True, heavy=False)
    out = NPC_OUT_DIR / "abyssal_demon.glb"
    export_glb(out)
    return out


# ==============================================================================
# 14. GARGOYLE (Winged Gothic Cathedral Stone Beast — Sculpted Granite Muscle & Stone Bat Wings!)
# ==============================================================================
def build_gargoyle_glb():
    clear_scene()
    s = 1.08
    arm_obj = create_armature(
        "GargoyleRig",
        make_demon_bone_defs(
            scale=s, shoulder_w=0.268, hip_x=0.118, hunch_y=-0.075,
            leg_ratio=0.95, torso_ratio=1.00, has_wings=True, has_tail=True, has_jaw=True,
        ),
    )
    mb_stone = HdosMeshBuilder("Gargoyle_Granite")
    mb_trim = HdosMeshBuilder("Gargoyle_DarkSlate")
    mb_eye = HdosMeshBuilder("Gargoyle_Eyes")

    c_st, c_st_hi, c_st_d = "#626A74", "#8A94A0", "#3B414A"
    c_sl, c_sl_hi = "#343A44", "#5A6270"

    sw = 0.268 * s
    hx = 0.118 * s
    hy = -0.075 * s
    z_hip = 0.86 * s * 0.95
    z_knee = 0.46 * s * 0.95
    z_ankle = 0.10 * s * 0.95
    z_spine = z_hip + 0.16 * s
    z_chest = z_spine + 0.20 * s
    z_neck = z_chest + 0.22 * s
    z_head0 = z_neck + 0.07 * s
    z_sh = z_neck - 0.04 * s
    z_elb = z_sh - 0.27 * s
    z_wri = z_elb - 0.25 * s
    z_hand = z_wri - 0.10 * s

    # CHISELED ANATOMICAL GOTHIC GRANITE TORSO (faceted stone sculpture, NOT boxy robot!)
    mb_stone.add_loft([
        {"c": (0, 0.0, z_hip - 0.06 * s),        "rx": 0.175 * s, "ry": 0.128 * s, "n": 14, "w": {"Pelvis": 1.0}},
        {"c": (0, hy * 0.3, z_spine + 0.03 * s), "rx": 0.165 * s, "ry": 0.118 * s, "n": 14, "w": {"Spine": 0.85, "Pelvis": 0.15}, "flute_amp": 0.06, "flute_freq": 7},
        {"c": (0, hy * 0.7, z_chest + 0.03 * s), "rx": 0.268 * s, "ry": 0.168 * s, "n": 14, "w": {"Chest": 0.85, "Spine": 0.15}, "keel_front": 0.040 * s},
        {"c": (0, hy, z_sh + 0.02 * s),          "rx": 0.312 * s, "ry": 0.178 * s, "n": 14, "w": {"Chest": 1.0}, "keel_front": 0.044 * s},
        {"c": (0, hy, z_neck + 0.04 * s),        "rx": 0.168 * s, "ry": 0.134 * s, "n": 14, "w": {"Chest": 0.6, "Neck": 0.4}},
    ], color=c_st, ring_colors=[c_st_d, c_st, c_st_hi, c_st], cap_bottom=True, cap_top=True, smooth=False)

    # Sculpted gothic carved-granite pectoral muscles, rib arches, trapezius & fracture seams!
    cw = {"Chest": 1.0}
    for sx in (-1.0, 1.0):
        mb_stone.add_lobe(
            (sx * 0.122 * s, hy - 0.128 * s, z_chest + 0.105 * s),
            (0.115 * s, 0.065 * s, 0.088 * s), c_st_hi, cw, subdiv=2, jitter=0.06, seed=int(15 + sx * 3),
            rot_euler=(0, 0, sx * math.radians(14)), smooth=False,
        )
        mb_stone.add_lobe(
            (sx * 0.135 * s, hy + 0.035 * s, z_neck + 0.01 * s),
            (0.105 * s, 0.092 * s, 0.075 * s), c_st_d, {"Chest": 0.6, "Neck": 0.4}, subdiv=2, jitter=0.06, seed=int(25 + sx * 3), smooth=False,
        )
        # Carved gothic stone rib striations
        for rk in range(3):
            rz = z_spine + (0.06 + rk * 0.056) * s
            add_curved_tube(
                mb_stone,
                [
                    ((sx * 0.11 * s, hy * 0.4 - 0.105 * s, rz), 0.020 * s, 0.016 * s, {"Spine": 0.6, "Chest": 0.4}),
                    ((sx * 0.20 * s, hy * 0.4 + 0.01 * s, rz + 0.02 * s), 0.018 * s, 0.014 * s, {"Spine": 0.5, "Chest": 0.5}),
                ],
                color=c_st_hi, n_sides=6, smooth=False,
            )
    # Dark weathered granite masonry fracture cracks & gothic spine ridge
    mb_trim.add_wedge((0.0, hy - 0.190 * s, z_chest + 0.08 * s), (0.022 * s, 0.018 * s, 0.24 * s), taper_top=(0.3, 0.5), color="#22262E", weights=cw, rot_euler=(0, math.radians(14), 0), smooth=False)
    for dz, dy, wb in ((z_neck, hy + 0.16 * s, cw), (z_chest + 0.10 * s, hy + 0.19 * s, cw), (z_chest - 0.04 * s, hy + 0.17 * s, cw), (z_spine + 0.04 * s, hy * 0.4 + 0.14 * s, {"Spine": 1.0})):
        mb_trim.add_wedge((0.0, dy, dz), (0.050 * s, 0.105 * s, 0.145 * s), taper_top=(0.22, 0.22), color=c_sl_hi, weights=wb, rot_euler=(math.radians(55), 0, 0), smooth=False)

    # Thick carved stone neck
    mb_stone.add_loft([
        {"c": (0, hy, z_neck - 0.02 * s),         "rx": 0.114 * s, "ry": 0.108 * s, "n": 12, "w": {"Chest": 0.5, "Neck": 0.5}},
        {"c": (0, hy * 1.15, z_head0 + 0.03 * s), "rx": 0.098 * s, "ry": 0.100 * s, "n": 12, "w": {"Neck": 0.5, "Head": 0.5}},
    ], color=c_st_d, cap_bottom=True, cap_top=True, smooth=False)

    # GOTHIC CATHEDRAL GARGOYLE HEAD
    hw = {"Head": 1.0}
    jw = {"Jaw": 1.0}
    hy_h = hy * 1.15
    hz = z_head0
    mb_stone.add_loft([
        {"c": (0, hy_h - 0.038 * s, hz + 0.06 * s),  "rx": 0.098 * s, "ry": 0.120 * s, "n": 12, "w": hw, "front_y": 1.16},
        {"c": (0, hy_h - 0.022 * s, hz + 0.14 * s),  "rx": 0.118 * s, "ry": 0.136 * s, "n": 12, "w": hw, "front_y": 1.15},
        {"c": (0, hy_h - 0.005 * s, hz + 0.22 * s),  "rx": 0.110 * s, "ry": 0.128 * s, "n": 12, "w": hw},
        {"c": (0, hy_h + 0.010 * s, hz + 0.280 * s), "rx": 0.070 * s, "ry": 0.088 * s, "n": 12, "w": hw},
    ], color=c_st, ring_colors=[c_st_d, c_st_hi, c_st], cap_bottom=True, cap_top=True, smooth=False)
    mb_stone.add_box((0.0, hy_h - 0.146 * s, hz + 0.182 * s), (0.212 * s, 0.070 * s, 0.046 * s), color=c_st_hi, bevel=0.010 * s, weights=hw, smooth=False)
    mb_stone.add_box((0.0, hy_h - 0.150 * s, hz + 0.112 * s), (0.070 * s, 0.058 * s, 0.054 * s), color=c_st_hi, bevel=0.008 * s, weights=hw, smooth=False)
    mb_stone.add_box((0.0, hy_h - 0.108 * s, hz + 0.034 * s), (0.154 * s, 0.140 * s, 0.066 * s), color=c_st_d, bevel=0.012 * s, weights=jw, smooth=False)
    mb_trim.add_box((0.0, hy_h - 0.120 * s, hz + 0.064 * s), (0.118 * s, 0.092 * s, 0.028 * s), color="#1A1D22", weights=jw, smooth=False)
    for sx in (-1.0, 1.0):
        mb_eye.add_lobe(
            (sx * 0.050 * s, hy_h - 0.140 * s, hz + 0.144 * s), (0.028 * s, 0.020 * s, 0.017 * s),
            "#DCF6FF", hw, subdiv=2, smooth=True, ao_strength=0.02,
        )
        mb_stone.add_cone((sx * 0.044 * s, hy_h - 0.154 * s, hz + 0.080 * s), 0.015 * s, 0.0, 0.044 * s, color=c_st_hi, n_sides=5, weights=hw, rot_euler=(math.radians(180), 0, 0), smooth=False)
        mb_stone.add_cone((sx * 0.046 * s, hy_h - 0.156 * s, hz + 0.048 * s), 0.015 * s, 0.0, 0.048 * s, color=c_st_hi, n_sides=5, weights=jw, smooth=False)
        add_ribbed_horn(
            mb_trim,
            [
                ((sx * 0.088 * s, hy_h - 0.01 * s, hz + 0.20 * s), 0.046 * s),
                ((sx * 0.200 * s, hy_h + 0.06 * s, hz + 0.29 * s), 0.036 * s),
                ((sx * 0.275 * s, hy_h + 0.14 * s, hz + 0.41 * s), 0.022 * s),
                ((sx * 0.240 * s, hy_h + 0.16 * s, hz + 0.52 * s), 0.005 * s),
            ],
            color_base=c_sl, color_tip=c_st_hi, weights=hw, n_sides=8, smooth=False,
        )
        add_ribbed_horn(
            mb_stone,
            [
                ((sx * 0.105 * s, hy_h + 0.00 * s, hz + 0.13 * s), 0.030 * s),
                ((sx * 0.245 * s, hy_h + 0.09 * s, hz + 0.20 * s), 0.006 * s),
            ],
            color_base=c_st_d, color_tip=c_st_hi, weights=hw, n_sides=6, flute_amp=0.0, rib_rings=0.0, smooth=False,
        )

    # FOLDED / ARCHED CARVED STONE BAT-WINGS!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_bat_wing(
            mb_stone, mb_trim, side=sx,
            origin=(sx * 0.16 * s, hy + 0.14 * s, z_sh - 0.02 * s),
            s=s, span=1.20, chord=0.78,
            bone_color=c_st_hi, mem_color=c_st_d, mem_back_color=c_sl,
            w_chest={"Chest": 1.0}, w_upper={f"Wing_{side}_1": 1.0}, w_tip={f"Wing_{side}_2": 1.0},
            folded=True, stone=True,
        )

    # HEAVY CRUSHING CHISELED GRANITE ARMS, CLAWED FISTS & SPLAYED STONE TALON FEET (Z = 0.000!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh_b, ua_b, fa_b, ha_b = f"Shoulder_{side}", f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        th_b, sh_l, ft_b = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"

        # Faceted sculpted granite deltoid, bicep/forearm muscle crags & massive crushing forearms
        mb_stone.add_lobe((sx * sw, hy, z_sh), (0.130 * s, 0.124 * s, 0.120 * s), c_st_hi, {"Chest": 0.4, sh_b: 0.3, ua_b: 0.3}, subdiv=2, jitter=0.08, seed=int(50 + sx * 5), smooth=False)
        mb_stone.add_lobe((sx * (sw + 0.02 * s), hy - 0.01 * s, (z_sh + z_elb) * 0.5), (0.095 * s, 0.098 * s, 0.105 * s), c_st, {ua_b: 1.0}, subdiv=2, jitter=0.06, seed=int(60 + sx * 5), smooth=False)
        mb_stone.add_lobe((sx * (sw + 0.034 * s), hy - 0.01 * s, (z_elb + z_wri) * 0.5), (0.105 * s, 0.108 * s, 0.115 * s), c_st_hi, {fa_b: 1.0}, subdiv=2, jitter=0.06, seed=int(70 + sx * 5), smooth=False)
        mb_stone.add_limb([
            ((sx * sw, hy, z_sh - 0.02 * s), 0.100 * s, 0.100 * s, {"Chest": 0.3, ua_b: 0.7}),
            ((sx * (sw + 0.015 * s), hy + 0.01 * s, (z_sh + z_elb) * 0.5), 0.098 * s, 0.102 * s, {ua_b: 1.0}),
            ((sx * (sw + 0.024 * s), hy + 0.015 * s, z_elb), 0.090 * s, 0.092 * s, {ua_b: 0.5, fa_b: 0.5}),
            ((sx * (sw + 0.032 * s), hy - 0.005 * s, (z_elb + z_wri) * 0.50), 0.112 * s, 0.114 * s, {fa_b: 1.0}),
            ((sx * (sw + 0.035 * s), hy - 0.020 * s, z_wri), 0.090 * s, 0.092 * s, {fa_b: 0.75, ha_b: 0.25}),
        ], color=c_st, ring_colors=[c_st_d, c_st, c_st_hi, c_st_hi], n_sides=10, smooth=False)
        mb_trim.add_cone((sx * (sw + 0.045 * s), hy + 0.072 * s, z_elb), 0.030 * s, 0.0, 0.125 * s, color=c_sl_hi, n_sides=6, weights={ua_b: 0.4, fa_b: 0.6}, rot_euler=(math.radians(105), sx * math.radians(24), 0), smooth=False)
        mb_trim.add_cone((sx * (sw + 0.065 * s), hy + 0.02 * s, z_sh + 0.08 * s), 0.028 * s, 0.0, 0.120 * s, color=c_sl_hi, n_sides=6, weights={"Chest": 0.4, ua_b: 0.6}, rot_euler=(0, sx * math.radians(32), 0), smooth=False)
        # Heavy crushing stone claws!
        add_clawed_hand(
            mb_stone, mb_trim,
            (sx * (sw + 0.035 * s), hy - 0.040 * s, (z_wri + z_hand) * 0.5),
            side=sx, s=s, hand_color=c_st_hi, claw_color=c_sl_hi,
            w_hand={ha_b: 1.0}, n_claws=4, claw_len=0.135, palm_r=0.092, smooth_claws=False,
        )

        # Muscular chiseled granite thighs & calves + splayed 3-talon stone feet resting at EXACT Z = 0.000!
        bx = sx * hx
        mb_stone.add_limb([
            ((bx, 0.0, z_hip + 0.01 * s),                 0.116 * s, 0.122 * s, {"Pelvis": 0.35, th_b: 0.65}),
            ((bx, -0.016 * s, (z_hip + z_knee) * 0.5),    0.106 * s, 0.112 * s, {th_b: 1.0}),
            ((bx, -0.022 * s, z_knee),                    0.088 * s, 0.092 * s, {th_b: 0.5, sh_l: 0.5}),
            ((bx,  0.016 * s, (z_knee + z_ankle) * 0.58), 0.090 * s, 0.094 * s, {sh_l: 1.0}),
            ((bx,  0.016 * s, z_ankle + 0.02 * s),        0.070 * s, 0.074 * s, {sh_l: 0.8, ft_b: 0.2}),
        ], color=c_st, ring_colors=[c_st, c_st_hi, c_st, c_st_d], n_sides=10, smooth=False)
        mb_stone.add_lobe((bx, -0.035 * s, (z_hip + z_knee) * 0.52), (0.092 * s, 0.088 * s, 0.135 * s), c_st_hi, {th_b: 1.0}, subdiv=2, jitter=0.06, seed=int(80 + sx * 5), smooth=False)
        mb_trim.add_wedge((bx, -0.092 * s, z_knee), (0.072 * s, 0.048 * s, 0.088 * s), taper_top=(0.5, 0.4), color=c_sl_hi, weights={th_b: 0.5, sh_l: 0.5}, smooth=False)

        fw = {ft_b: 1.0}
        fx = 0.088 * s
        mb_stone.add_loft([
            ([
                (bx - fx,        0.080 * s, 0.000),
                (bx + fx,        0.080 * s, 0.000),
                (bx + fx * 1.15, -0.060 * s, 0.000),
                (bx + fx * 0.72, -0.185 * s, 0.000),
                (bx - fx * 0.72, -0.185 * s, 0.000),
                (bx - fx * 1.15, -0.060 * s, 0.000),
            ], fw),
            ([
                (bx - fx * 0.85,  0.068 * s, 0.108 * s),
                (bx + fx * 0.85,  0.068 * s, 0.108 * s),
                (bx + fx * 0.88, -0.048 * s, 0.090 * s),
                (bx + fx * 0.45, -0.155 * s, 0.044 * s),
                (bx - fx * 0.45, -0.155 * s, 0.044 * s),
                (bx - fx * 0.88, -0.048 * s, 0.090 * s),
            ], fw),
        ], color=c_st_d, cap_bottom=True, cap_top=True, smooth=False)
        for ti in (-1, 0, 1):
            mb_trim.add_cone(
                (bx + ti * 0.054 * s, -0.165 * s, 0.025 * s), 0.020 * s, 0.0, 0.078 * s,
                color=c_sl_hi, n_sides=5, weights=fw, rot_euler=(math.radians(82), 0, ti * math.radians(-14)), smooth=False,
            )

    # Barbed carved granite cathedral tail
    add_barbed_tail(
        mb_stone, mb_trim,
        root_pt=(0.0, 0.12 * s, z_hip - 0.02 * s),
        s=s, color_skin=c_st_d, color_tip=c_sl_hi,
        w_pelvis={"Pelvis": 1.0}, w_t1={"Tail_1": 1.0}, w_t2={"Tail_2": 1.0}, w_t3={"Tail_3": 1.0},
        length_mult=0.94, thick_mult=1.04, style="spade",
    )

    mb_stone.finalize(make_hdos_material("HDOS_Gargoyle_Granite", pbr="stone"), arm_obj, crease_angle_deg=26.0)
    mb_trim.finalize(make_hdos_material("HDOS_Gargoyle_DarkSlate", pbr="chitin"), arm_obj, crease_angle_deg=26.0)
    mb_eye.finalize(make_hdos_material("HDOS_Gargoyle_Eyes", pbr="emissive", emissive_hex="#C8EEFF", emissive_strength=2.0), arm_obj)

    author_demon_clips(arm_obj, scale=s, style="gargoyle_crush", hunch_pitch=14.0, has_wings=True, has_tail=True, has_jaw=True, heavy=True)
    out = NPC_OUT_DIR / "gargoyle.glb"
    export_glb(out)
    return out


# ==============================================================================
# 15. IMP (Mischievous Miniature Red Demon — Cheeky Grin, Wrapped Pointed Hood/Ears, Forked Tail!)
# ==============================================================================
def build_imp_glb():
    clear_scene()
    s = 0.495
    arm_obj = create_armature(
        "ImpRig",
        make_human_bone_defs(
            scale=s, shoulder_w=0.225, hip_x=0.112, hunch_y=-0.060,
            leg_ratio=0.92, torso_ratio=1.00, tail_bones=True,
        ),
    )
    mb_body = HdosMeshBuilder("Imp_Body")
    mb_horn = HdosMeshBuilder("Imp_Horns")
    mb_eye = HdosMeshBuilder("Imp_Eyes")

    c_red, c_red_hi, c_red_d = "#CE2222", "#EC4E3E", "#8A1014"
    c_hood, c_hood_hi, c_hood_d, c_cloth = "#64181E", "#84222A", "#380C10", "#3D281A"
    c_horn, c_gold, c_fang = "#201B22", "#E4AF2E", "#FAF4DE"

    hy = -0.060 * s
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

    # Wiry cheeky pot-bellied crimson imp torso
    mb_body.add_loft([
        {"c": (0, 0.0, z_hip - 0.04 * s),          "rx": 0.182 * s, "ry": 0.138 * s, "n": 14, "w": {"Pelvis": 1.0}},
        {"c": (0, -0.024 * s, z_spine + 0.02 * s), "rx": 0.210 * s, "ry": 0.168 * s, "n": 14, "w": {"Pelvis": 0.35, "Spine": 0.65}, "front_y": 1.26},
        {"c": (0, hy * 0.5, z_chest),              "rx": 0.220 * s, "ry": 0.150 * s, "n": 14, "w": {"Spine": 0.3, "Chest": 0.7}},
        {"c": (0, hy, z_sh + 0.02 * s),            "rx": 0.248 * s, "ry": 0.148 * s, "n": 14, "w": {"Chest": 1.0}},
        {"c": (0, hy, z_neck + 0.02 * s),          "rx": 0.135 * s, "ry": 0.114 * s, "n": 14, "w": {"Chest": 0.5, "Neck": 0.5}},
    ], color=c_red, ring_colors=[c_cloth, c_red_hi, c_red, c_hood], cap_bottom=True, cap_top=True, smooth=True)

    # Tattered leather loincloth flaps + leather waist belt & brass buckle!
    mb_body.add_loft([
        {"c": (0, 0.0, z_hip + 0.00 * s), "rx": 0.208 * s, "ry": 0.158 * s, "n": 14, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, z_hip + 0.06 * s), "rx": 0.205 * s, "ry": 0.154 * s, "n": 14, "w": {"Pelvis": 0.75, "Spine": 0.25}},
    ], color=c_cloth, cap_bottom=True, cap_top=True, smooth=True)
    for sy in (-1.0, 1.0):
        mb_body.add_wedge(
            (0.0, sy * 0.145 * s, z_hip - 0.125 * s), (0.22 * s, 0.038 * s, 0.24 * s),
            taper_top=(1.15, 0.85), color=c_cloth, weights={"Pelvis": 1.0}, smooth=True,
        )
    mb_horn.add_box((0.0, -0.164 * s, z_hip + 0.03 * s), (0.092 * s, 0.036 * s, 0.076 * s), color=c_gold, bevel=0.008 * s, weights={"Pelvis": 1.0}, smooth=False)

    # Scalloped tattered mischievous jester-hood shoulder collar!
    mb_body.add_loft([
        {"c": (0, hy, z_sh - 0.04 * s),   "rx": 0.295 * s, "ry": 0.215 * s, "n": 14, "w": {"Chest": 1.0}, "flute_amp": 0.14, "flute_freq": 7},
        {"c": (0, hy, z_neck + 0.03 * s), "rx": 0.172 * s, "ry": 0.152 * s, "n": 14, "w": {"Chest": 0.5, "Neck": 0.5}},
    ], color=c_hood, ring_colors=[c_hood_hi], cap_bottom=True, cap_top=True, smooth=True)

    # OVERSIZED EXPRESSIVE MISCHIEVOUS IMP HEAD + WRAPPED POINTED HOOD + EARS + TINY HORNS!
    hw = {"Head": 1.0}
    hy_h = hy * 1.15
    hs = 1.26 * s
    mb_body.add_loft([
        {"c": (0, hy_h - 0.046 * hs, z_head0 - 0.01 * hs), "rx": 0.050 * hs, "ry": 0.060 * hs, "n": 14, "w": hw, "front_y": 1.20},
        {"c": (0, hy_h - 0.022 * hs, z_head0 + 0.05 * hs), "rx": 0.100 * hs, "ry": 0.114 * hs, "n": 14, "w": hw, "front_y": 1.16},
        {"c": (0, hy_h - 0.010 * hs, z_head0 + 0.12 * hs), "rx": 0.124 * hs, "ry": 0.128 * hs, "n": 14, "w": hw, "front_y": 1.08},
        {"c": (0, hy_h + 0.004 * hs, z_head0 + 0.19 * hs), "rx": 0.114 * hs, "ry": 0.120 * hs, "n": 14, "w": hw},
        {"c": (0, hy_h + 0.010 * hs, z_head0 + 0.24 * hs), "rx": 0.064 * hs, "ry": 0.074 * hs, "n": 14, "w": hw},
    ], color=c_red, cap_bottom=True, cap_top=True, smooth=True)

    # Draped Pointed Imp Hood framing forehead & trailing cheekily behind head!
    add_curved_tube(
        mb_body,
        [
            ((0.0, hy_h - 0.020 * hs, z_head0 + 0.185 * hs), 0.132 * hs, 0.112 * hs, hw),
            ((0.0, hy_h + 0.055 * hs, z_head0 + 0.235 * hs), 0.112 * hs, 0.100 * hs, hw),
            ((0.0, hy_h + 0.165 * hs, z_head0 + 0.295 * hs), 0.068 * hs, 0.064 * hs, hw),
            ((0.0, hy_h + 0.295 * hs, z_head0 + 0.275 * hs), 0.032 * hs, 0.030 * hs, hw),
            ((0.0, hy_h + 0.390 * hs, z_head0 + 0.205 * hs), 0.006 * hs, 0.006 * hs, hw),
        ],
        color=c_hood, tip_color=c_hood_d, n_sides=12, sharp_tip=True, smooth=True,
    )
    # Little gold tassel bell at the floppy tip of the pointed imp hood!
    mb_horn.add_lobe((0.0, hy_h + 0.392 * hs, z_head0 + 0.198 * hs), (0.022 * hs, 0.022 * hs, 0.022 * hs), c_gold, hw, subdiv=1, smooth=True)

    # Hooked pointed imp nose + wide cheeky fanged grin!
    add_curved_tube(
        mb_body,
        [
            ((0.0, hy_h - 0.112 * hs, z_head0 + 0.116 * hs), 0.030 * hs, 0.028 * hs, hw),
            ((0.0, hy_h - 0.178 * hs, z_head0 + 0.098 * hs), 0.018 * hs, 0.016 * hs, hw),
            ((0.0, hy_h - 0.196 * hs, z_head0 + 0.068 * hs), 0.006 * hs, 0.006 * hs, hw),
        ],
        color=c_red_d, n_sides=8, sharp_tip=True, smooth=True,
    )
    mb_body.add_box((0.0, hy_h - 0.122 * hs, z_head0 + 0.052 * hs), (0.136 * hs, 0.024 * hs, 0.030 * hs), color="#240507", weights=hw, smooth=False)
    for sx in (-1.0, 1.0):
        # Cheeky sharp fangs & mischievous grin teeth
        mb_horn.add_cone((sx * 0.048 * hs, hy_h - 0.132 * hs, z_head0 + 0.066 * hs), 0.014 * hs, 0.0, 0.036 * hs, color=c_fang, n_sides=5, weights=hw, rot_euler=(math.radians(176), 0, 0), smooth=False)
        mb_horn.add_cone((sx * 0.020 * hs, hy_h - 0.132 * hs, z_head0 + 0.066 * hs), 0.010 * hs, 0.0, 0.026 * hs, color=c_fang, n_sides=5, weights=hw, rot_euler=(math.radians(176), 0, 0), smooth=False)
        mb_horn.add_cone((sx * 0.034 * hs, hy_h - 0.132 * hs, z_head0 + 0.038 * hs), 0.010 * hs, 0.0, 0.024 * hs, color=c_fang, n_sides=5, weights=hw, smooth=False)
        # Long swept-back pointed devil ears
        add_ribbed_horn(
            mb_body,
            [
                ((sx * 0.108 * hs, hy_h + 0.00 * hs, z_head0 + 0.118 * hs), 0.034 * hs),
                ((sx * 0.225 * hs, hy_h + 0.05 * hs, z_head0 + 0.168 * hs), 0.022 * hs),
                ((sx * 0.325 * hs, hy_h + 0.12 * hs, z_head0 + 0.215 * hs), 0.005 * hs),
            ],
            color_base=c_red, color_tip=c_red_d, weights=hw, n_sides=8, flute_amp=0.0, rib_rings=0.0, smooth=True,
        )
        # Tiny curved ribbed black Imp horns poking cleanly through front brow of hood!
        add_ribbed_horn(
            mb_horn,
            [
                ((sx * 0.062 * hs, hy_h - 0.052 * hs, z_head0 + 0.205 * hs), 0.034 * hs),
                ((sx * 0.120 * hs, hy_h - 0.038 * hs, z_head0 + 0.288 * hs), 0.025 * hs),
                ((sx * 0.145 * hs, hy_h + 0.012 * hs, z_head0 + 0.355 * hs), 0.015 * hs),
                ((sx * 0.110 * hs, hy_h - 0.002 * hs, z_head0 + 0.408 * hs), 0.004 * hs),
            ],
            color_base=c_horn, color_tip="#524854", weights=hw, n_sides=10,
        )
        mb_body.add_box(
            (sx * 0.050 * hs, hy_h - 0.128 * hs, z_head0 + 0.158 * hs), (0.064 * hs, 0.026 * hs, 0.019 * hs),
            color=c_red_d, bevel=0.004 * hs, weights=hw, rot_euler=(0, sx * math.radians(22), 0), smooth=True,
        )
        mb_eye.add_lobe(
            (sx * 0.048 * hs, hy_h - 0.122 * hs, z_head0 + 0.126 * hs), (0.029 * hs, 0.021 * hs, 0.022 * hs),
            "#FFEA28", hw, subdiv=2, smooth=True, ao_strength=0.02,
        )

    # Nimble clawed imp limbs w/ leather wrist wraps & cloven hooves at EXACT Z = 0.000!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha, th, sh_l, ft = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}", f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        mb_body.add_limb([
            ((sx * 0.22 * s, hy, z_sh),               0.074 * s, 0.072 * s, {"Chest": 0.35, ua: 0.65}),
            ((sx * 0.250 * s, hy + 0.015 * s, z_elb), 0.058 * s, 0.058 * s, {ua: 0.5, fa: 0.5}),
            ((sx * 0.260 * s, hy - 0.020 * s, z_wri), 0.050 * s, 0.050 * s, {fa: 0.75, ha: 0.25}),
        ], color=c_red, n_sides=12, smooth=True)
        # Leather wrist cuffs
        mb_body.add_ring((sx * 0.260 * s, hy - 0.018 * s, z_wri + 0.02 * s), 0.054 * s, 0.015 * s, color=c_cloth, major_seg=10, minor_seg=5, weights={fa: 1.0}, smooth=True)
        add_clawed_hand(
            mb_body, mb_horn,
            (sx * 0.260 * s, hy - 0.040 * s, (z_wri + z_hand) * 0.5),
            side=sx, s=s, hand_color=c_red_d, claw_color=c_horn,
            w_hand={ha: 1.0}, n_claws=3, claw_len=0.105, palm_r=0.064,
        )
        bx = sx * 0.112 * s
        mb_body.add_limb([
            ((bx, 0.0, z_hip),                     0.090 * s, 0.094 * s, {"Pelvis": 0.3, th: 0.7}),
            ((bx, -0.022 * s, z_knee),             0.070 * s, 0.074 * s, {th: 0.5, sh_l: 0.5}),
            ((bx,  0.022 * s, z_ankle + 0.02 * s), 0.054 * s, 0.058 * s, {sh_l: 0.8, ft: 0.2}),
        ], color=c_red, n_sides=12, smooth=True)
        add_cloven_hoof(mb_horn, bx, s, leg_r=1.02, color_hoof=c_horn, w_foot={ft: 1.0}, z_ankle=z_ankle)

    # Playful sinuous FORKED crimson imp tail!
    add_barbed_tail(
        mb_body, mb_horn,
        root_pt=(0.0, 0.11 * s, z_hip - 0.02 * s),
        s=s, color_skin=c_red_d, color_tip=c_horn,
        w_pelvis={"Pelvis": 1.0}, w_t1={"Tail_1": 1.0}, w_t2={"Tail_2": 1.0}, w_t3={"Tail_3": 1.0},
        length_mult=1.08, thick_mult=0.84, style="forked",
    )

    mb_body.finalize(make_hdos_material("HDOS_Imp_Body", pbr="matte"), arm_obj)
    mb_horn.finalize(make_hdos_material("HDOS_Imp_Horns", pbr="chitin"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_Imp_Eyes", pbr="emissive", emissive_hex="#FFE824", emissive_strength=2.2), arm_obj)

    crouch_a = {
        "Pelvis": up_rot(10, 0, 0), "Spine": up_rot(20, 0, 0), "Chest": up_rot(10, 0, 0),
        "Head": up_rot(-26, 4, 10),
        "UpperArm_R": limb_R(46, 18, 0), "Forearm_R": limb_R(76, -24, 0),
        "UpperArm_L": limb_L(46, 18, 0), "Forearm_L": limb_L(76, -24, 0),
        "Thigh_L": limb_L(34, 12, 0), "Shin_L": limb_L(-48, 0, 0), "Foot_L": limb_L(14, 0, 0),
        "Thigh_R": limb_R(32, 12, 0), "Shin_R": limb_R(-46, 0, 0), "Foot_R": limb_R(14, 0, 0),
        "Tail_1": (-10, 0, 24), "Tail_2": (18, 0, 30), "Tail_3": (24, 0, 36),
    }
    crouch_b = dict(crouch_a)
    crouch_b.update({
        "Spine": up_rot(24, 0, -8), "Head": up_rot(-28, -6, -16),
        "UpperArm_R": limb_R(58, 12, 0), "Forearm_R": limb_R(84, -30, 0),
        "UpperArm_L": limb_L(40, 22, 0), "Forearm_L": limb_L(68, -20, 0),
        "Tail_1": (-16, 0, -26), "Tail_2": (22, 0, -32), "Tail_3": (28, 0, -38),
    })
    author_action(arm_obj, "idle", 54, [
        (0,  crouch_a, {"Pelvis": (0, 0, -0.052)}),
        (18, crouch_b, {"Pelvis": (0, 0, -0.032)}),
        (36, crouch_a, {"Pelvis": (0, 0, -0.058)}),
        (54, crouch_a, {"Pelvis": (0, 0, -0.052)}),
    ])

    hop_coil = dict(crouch_a)
    hop_coil.update({
        "Pelvis": up_rot(16, 4, 8), "Spine": up_rot(26, -4, -6),
        "Thigh_L": limb_L(48, 14, 0), "Shin_L": limb_L(-68, 0, 0),
        "Thigh_R": limb_R(46, 14, 0), "Shin_R": limb_R(-66, 0, 0),
        "UpperArm_R": limb_R(18, 28, 0), "Forearm_R": limb_R(84, -14, 0),
        "UpperArm_L": limb_L(18, 28, 0), "Forearm_L": limb_L(84, -14, 0),
        "Tail_1": (-24, 0, 28), "Tail_2": (26, 0, -28), "Tail_3": (28, 0, 34),
    })
    hop_air = {
        "Pelvis": up_rot(-6, -4, -8), "Spine": up_rot(10, 4, 8), "Head": up_rot(-12, 0, 0),
        "Thigh_L": limb_L(32, 16, 0), "Shin_L": limb_L(-24, 0, 0), "Foot_L": limb_L(-22, 0, 0),
        "Thigh_R": limb_R(-26, 14, 0), "Shin_R": limb_R(-18, 0, 0), "Foot_R": limb_R(-24, 0, 0),
        "UpperArm_R": limb_R(96, 36, 0), "Forearm_R": limb_R(36, -12, 0),
        "UpperArm_L": limb_L(74, 34, 0), "Forearm_L": limb_L(48, -12, 0),
        "Tail_1": (-30, 0, -28), "Tail_2": (18, 0, 32), "Tail_3": (24, 0, -34),
    }
    hop_air2 = dict(hop_air)
    hop_air2.update({
        "Pelvis": up_rot(-6, 4, 8),
        "Thigh_R": limb_R(32, 16, 0), "Shin_R": limb_R(-24, 0, 0), "Foot_R": limb_R(-22, 0, 0),
        "Thigh_L": limb_L(-26, 14, 0), "Shin_L": limb_L(-18, 0, 0), "Foot_L": limb_L(-24, 0, 0),
        "UpperArm_L": limb_L(96, 36, 0), "UpperArm_R": limb_R(74, 34, 0),
        "Tail_1": (-30, 0, 28), "Tail_2": (18, 0, -32),
    })
    author_action(arm_obj, "walk", 24, [
        (0,  hop_coil, {"Pelvis": ( 0.014, 0, -0.075)}),
        (6,  hop_air,  {"Pelvis": (-0.010, 0,  0.085)}),
        (12, hop_coil, {"Pelvis": (-0.014, 0, -0.075)}),
        (18, hop_air2, {"Pelvis": ( 0.010, 0,  0.085)}),
        (24, hop_coil, {"Pelvis": ( 0.014, 0, -0.075)}),
    ])

    imp_coil = dict(crouch_a)
    imp_coil.update({
        "Spine": up_rot(30, 0, -14), "Head": up_rot(-26, 0, 14),
        "UpperArm_R": limb_R(-24, 28, 0), "Forearm_R": limb_R(96, 0, 0),
        "UpperArm_L": limb_L(52, 24, 0),  "Forearm_L": limb_L(74, -14, 0),
        "Thigh_L": limb_L(52, 14, 0), "Shin_L": limb_L(-74, 0, 0),
        "Thigh_R": limb_R(52, 14, 0), "Shin_R": limb_R(-74, 0, 0),
        "Tail_1": (16, 0, 22), "Tail_2": (30, 0, 28),
    })
    imp_jab = {
        "Pelvis": up_rot(18, 0, 14), "Spine": up_rot(28, 0, 24), "Head": up_rot(-16, 0, -18),
        "UpperArm_R": limb_R(118, -16, 0), "Forearm_R": limb_R(10, -8, 0),
        "UpperArm_L": limb_L(-18, 36, 0),  "Forearm_L": limb_L(64, -10, 0),
        "Thigh_L": limb_L(-20, 10, 0), "Shin_L": limb_L(-14, 0, 0),
        "Thigh_R": limb_R(28, 10, 0),  "Shin_R": limb_R(-34, 0, 0),
        "Tail_1": (-32, 0, -32), "Tail_2": (26, 0, 36), "Tail_3": (28, 0, 40),
    }
    author_action(arm_obj, "attack", 24, [
        (0,  crouch_a, {"Pelvis": (0, 0, -0.052)}),
        (6,  imp_coil, {"Pelvis": (0, 0.05, -0.105)}),
        (11, imp_jab,  {"Pelvis": (0, -0.19, 0.08)}),
        (16, imp_jab,  {"Pelvis": (0, -0.13, 0.02)}),
        (24, crouch_a, {"Pelvis": (0, 0, -0.052)}),
    ])

    author_action(arm_obj, "death", 45, [
        (0,  crouch_a, {"Root": (0, 0, 0), "Pelvis": (0, 0, -0.052)}),
        (12, {"Root": up_rot(-28, 16, 95), "UpperArm_R": limb_R(124, 48, 0), "UpperArm_L": limb_L(124, 48, 0), "Tail_1": (-28, 0, 38)}, {"Root": (0, 0.04, 0.14), "Pelvis": (0, 0, 0)}),
        (28, {"Root": up_rot(-88, 0, 175), "UpperArm_R": limb_R(14, 72, 0), "UpperArm_L": limb_L(14, 72, 0), "Thigh_L": limb_L(20, 26, 0), "Thigh_R": limb_R(16, 22, 0), "Tail_1": (12, 0, 26), "Tail_2": (18, 0, 32)}, {"Root": (0, 0.18, 0.09), "Pelvis": (0, 0, 0)}),
        (45, {"Root": up_rot(-88, 0, 175), "UpperArm_R": limb_R(14, 72, 0), "UpperArm_L": limb_L(14, 72, 0), "Thigh_L": limb_L(20, 26, 0), "Thigh_R": limb_R(16, 22, 0), "Tail_1": (12, 0, 26), "Tail_2": (18, 0, 32)}, {"Root": (0, 0.18, 0.09), "Pelvis": (0, 0, 0)}),
    ])
    reset_pose(arm_obj)

    out = NPC_OUT_DIR / "imp.glb"
    export_glb(out)
    return out


# ==============================================================================
# MASTER MANIFEST, STRICT VALIDATION GATE & CYCLES QA RENDER HARNESS
# ==============================================================================
MODEL_SPECS = [
    ("barrows_brother", build_barrows_brother_glb, 3000, 4200, False),
    ("barrows_dharok",  build_barrows_dharok_glb,  3400, 4600, False),
    ("barrows_ahrim",   build_barrows_ahrim_glb,   3200, 4400, False),
    ("barrows_karil",   build_barrows_karil_glb,   3200, 4400, False),
    ("barrows_verac",   build_barrows_verac_glb,   3400, 4600, False),
    ("barrows_torag",   build_barrows_torag_glb,   3400, 4600, False),
    ("barrows_guthan",  build_barrows_guthan_glb,  3400, 4600, False),
    ("greater_demon",   build_greater_demon_glb,   3400, 4800, False),
    ("lesser_demon",    build_lesser_demon_glb,    2800, 4000, False),
    ("black_demon",     build_black_demon_glb,     3600, 5000, False),
    ("delrith",         build_delrith_glb,         3400, 4800, False),
    ("tzhaar",          build_tzhaar_glb,          3000, 4200, False),
    ("abyssal_demon",   build_abyssal_demon_glb,   3200, 4500, False),
    ("gargoyle",        build_gargoyle_glb,        3200, 4400, False),
    ("imp",             build_imp_glb,             2000, 3000, False),
]


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    only_set = None
    qa_dir = None
    qa_only = False
    qa_samples = 16
    qa_res = 480

    i = 0
    while i < len(argv):
        arg = argv[i]
        if arg == "--only" and i + 1 < len(argv):
            only_set = {x.strip() for x in argv[i + 1].split(",") if x.strip()}
            i += 2
        elif arg == "--render-qa" and i + 1 < len(argv):
            qa_dir = Path(argv[i + 1])
            i += 2
        elif arg == "--qa-only":
            qa_only = True
            i += 1
        elif arg == "--samples" and i + 1 < len(argv):
            qa_samples = int(argv[i + 1])
            i += 2
        elif arg == "--res" and i + 1 < len(argv):
            qa_res = int(argv[i + 1])
            i += 2
        else:
            i += 1

    targets = [spec for spec in MODEL_SPECS if only_set is None or spec[0] in only_set]
    failures = []
    results = []

    print(f"\n{'='*88}")
    print(f"OPEN OLDRUNE WAVE 21 — BARROWS & DEMONS STUDIO PACK ({len(targets)} models)")
    print(f"{'='*88}")

    for mid, fn, min_t, max_t, allow_f in targets:
        glb_path = NPC_OUT_DIR / f"{mid}.glb"
        if not qa_only:
            glb_path = fn()
        try:
            st = validate_npc_glb(glb_path, expected_min_tris=min_t, allow_float=allow_f)
            tris = st["tris"]
            n_mats = len(st["materials"])
            min_y = st["boundsMeters"]["minY"]
            h = st["boundsMeters"]["height"]
            w = st["boundsMeters"]["width"]
            in_range = (min_t <= tris <= max_t)
            mat_ok = (n_mats <= 3)
            status = "PASS" if (in_range and mat_ok) else "WARN"
            if not in_range:
                failures.append(f"{mid}: tris={tris} outside [{min_t}, {max_t}]")
            if not mat_ok:
                failures.append(f"{mid}: materials={n_mats} > 3 ({st['materials']})")
            print(
                f"  [{status}] {mid:16s} | tris={tris:4d} [{min_t}-{max_t}] | mats={n_mats} | "
                f"joints={len(st['joints']):2d} | H={h:4.2f}m W={w:4.2f}m | minY={min_y:+.4f} | "
                f"KB={st['bytes']//1024:3d}"
            )
            results.append((mid, glb_path, st))
        except Exception as exc:
            failures.append(f"{mid}: {exc}")
            print(f"  [FAIL] {mid:16s} | {exc}")

    if qa_dir is not None:
        qa_dir.mkdir(parents=True, exist_ok=True)
        print(f"\nRendering Cycles QA previews into {qa_dir} (res={qa_res}x{qa_res}, samples={qa_samples})...")
        for mid, glb_path, _ in results:
            render_quick_preview(glb_path, qa_dir / f"{mid}_hero.png", yaw_deg=26.0, clip="idle", frame=0, res=(qa_res, qa_res), samples=qa_samples)
            render_quick_preview(glb_path, qa_dir / f"{mid}_atk.png",  yaw_deg=-34.0, clip="attack", frame=15, res=(qa_res, qa_res), samples=qa_samples)

    print(f"{'='*88}")
    if failures:
        print(f"ISSUES FOUND ({len(failures)}):")
        for f in failures:
            print(f"  - {f}")
        sys.exit(1)
    else:
        print(f"ALL {len(results)} GLBs PASSED STRICT VALIDATION, TRI BUDGETS & <=3 MATERIALS!")


if __name__ == "__main__":
    main()
