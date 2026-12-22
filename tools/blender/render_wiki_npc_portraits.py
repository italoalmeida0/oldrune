#!/usr/bin/env python3
"""
Open OldRune — Headless 3D Wiki NPC & Boss Studio Portrait Renderer
Renders 256x256 WebP (q=86) studio portraits for all rigged NPC/monster GLBs
in public/assets/models/npcs/ -> public/assets/wiki/npcs/<stem>.webp.

Usage:
  blender --background --python-exit-code 1 --python tools/blender/render_wiki_npc_portraits.py
Optional filter (comma-separated model stems):
  blender --background --python-exit-code 1 --python tools/blender/render_wiki_npc_portraits.py -- --only guard,cow,elvarg_dragon
"""

import bpy
import math
import sys
from mathutils import Vector, Matrix
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
NPC_GLB_DIR = REPO_ROOT / "public" / "assets" / "models" / "npcs"
OUT_DIR = REPO_ROOT / "public" / "assets" / "wiki" / "npcs"

RES = 256
SAMPLES = 32
WEBP_QUALITY = 86
LENS_MM = 50.0
SENSOR_MM = 36.0
FILL_RATIO = 0.80  # ~10% clean padding on every edge so horns/wings/plumes/weapons never touch borders

HOVER_MODELS = {"death_reaper", "ghost", "restless_ghost", "shade", "fairy"}
WATERLINE_MODELS = {"duck"}


def setup_studio_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = SAMPLES
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 12

    scene.render.resolution_x = RES
    scene.render.resolution_y = RES
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True

    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.quality = WEBP_QUALITY

    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Base Contrast"
    scene.view_settings.exposure = 0.22

    # Subtle studio world ambient for realistic metallic/scale reflections
    world = bpy.data.worlds.new("WikiStudioWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.34, 0.30, 0.26, 1.0)
    bg.inputs["Strength"].default_value = 0.52

    # Compositor: deterministic dark-obsidian radial vignette backdrop (#18120c corners -> #34281b warm center halo)
    bg_img = bpy.data.images.new("StudioBackdrop", width=RES, height=RES, alpha=True, float_buffer=True)
    # Linear values calibrated for AgX Base Contrast (+0.22 exposure) -> exact #18120c edges, #34281b warm spotlight center
    edge_col = (0.0115, 0.0072, 0.0038)
    ctr_col = (0.0440, 0.0305, 0.0165)
    pixels = [0.0] * (RES * RES * 4)
    for py in range(RES):
        dy = (py / (RES - 1) - 0.50) * 2.0
        for px in range(RES):
            dx = (px / (RES - 1) - 0.50) * 2.0
            r2 = dx * dx + dy * dy
            glow = math.exp(-r2 * 1.65)
            idx = (py * RES + px) * 4
            pixels[idx + 0] = edge_col[0] + (ctr_col[0] - edge_col[0]) * glow
            pixels[idx + 1] = edge_col[1] + (ctr_col[1] - edge_col[1]) * glow
            pixels[idx + 2] = edge_col[2] + (ctr_col[2] - edge_col[2]) * glow
            pixels[idx + 3] = 1.0
    bg_img.pixels.foreach_set(pixels)
    bg_img.pack()

    scene.use_nodes = True
    cnt = scene.node_tree
    cnt.nodes.clear()

    rl = cnt.nodes.new("CompositorNodeRLayers")
    rl.location = (-260, 120)

    bg_node = cnt.nodes.new("CompositorNodeImage")
    bg_node.location = (-260, -140)
    bg_node.image = bg_img

    alpha_over = cnt.nodes.new("CompositorNodeAlphaOver")
    alpha_over.location = (80, 40)
    alpha_over.premul = 1.0

    comp = cnt.nodes.new("CompositorNodeComposite")
    comp.location = (320, 40)

    cnt.links.new(bg_node.outputs["Image"], alpha_over.inputs[1])
    cnt.links.new(rl.outputs["Image"], alpha_over.inputs[2])
    cnt.links.new(alpha_over.outputs["Image"], comp.inputs["Image"])

    # Shadow-catcher ground disc for crisp grounded contact shadow
    bpy.ops.mesh.primitive_circle_add(vertices=48, radius=1.0, fill_type="NGON", location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.name = "StudioShadowFloor"
    floor.is_shadow_catcher = True
    fmat = bpy.data.materials.new("ShadowFloorMat")
    fmat.use_nodes = True
    bsdf = fmat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.14, 0.11, 0.08, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.92
    floor.data.materials.append(fmat)

    # Camera
    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = LENS_MM
    cam_data.sensor_width = SENSOR_MM
    cam_data.clip_start = 0.02
    cam_data.clip_end = 500.0
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    # 3-Point Gilded Medieval Studio Lighting Rig (auto-scaled per model)
    def make_area(name, color, energy):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.shape = "DISK"
        ld.color = color
        ld.energy = energy
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        return lo

    key_light = make_area("KeyLight", (1.00, 0.90, 0.76), 1.0)    # Warm gilded key
    fill_light = make_area("FillLight", (0.86, 0.90, 1.00), 1.0)  # Soft cool-neutral fill
    rim_light = make_area("RimLight", (0.68, 0.84, 1.00), 1.0)    # Crisp cool rim separating dark silhouettes
    warm_rim = make_area("WarmRim", (1.00, 0.72, 0.40), 1.0)      # Subtle warm gold edge accent

    return scene, cam_obj, floor, (key_light, fill_light, rim_light, warm_rim)


def aim_object_at(obj, target: Vector):
    direction = target - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def collect_visible_mesh_vertices(objects, depsgraph):
    verts = []
    min_z = float("inf")
    for o in objects:
        if o.type != "MESH":
            continue
        if o.name.startswith("Icosphere") or o.hide_viewport or o.hide_render:
            continue
        ev = o.evaluated_get(depsgraph)
        me = ev.to_mesh()
        if me is None:
            continue
        mw = ev.matrix_world
        for v in me.vertices:
            p = mw @ v.co
            verts.append(p)
            if p.z < min_z:
                min_z = p.z
        ev.to_mesh_clear()
    return verts, min_z


def fit_camera_to_vertices(cam_obj, verts, az_deg: float, pitch_deg: float):
    """
    Solve exact perspective camera position & target so every single vertex fits
    with FILL_RATIO coverage (~14% total padding) on the tightest axis.
    """
    xs = [p.x for p in verts]
    ys = [p.y for p in verts]
    zs = [p.z for p in verts]
    center = Vector(((min(xs) + max(xs)) * 0.5, (min(ys) + max(ys)) * 0.5, (min(zs) + max(zs)) * 0.5))
    ext = Vector((max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)))
    radius = max(0.25, ext.length * 0.5)

    # Front is -Y in Blender Z-up. Azimuth rotates toward -X (character right, showing front + weapon + depth)
    az = math.radians(az_deg)
    el = math.radians(pitch_deg)
    back_v = Vector((
        math.sin(az) * math.cos(el),
        -math.cos(az) * math.cos(el),
        math.sin(el),
    )).normalized()
    world_up = Vector((0.0, 0.0, 1.0))
    right_v = world_up.cross(back_v).normalized()
    up_v = back_v.cross(right_v).normalized()

    tan_half = (SENSOR_MM * 0.5) / LENS_MM
    target = center.copy()
    dist = radius / (tan_half * FILL_RATIO) + radius

    # 6 fixed-point iterations converge perspective projection bounds to <0.1% error
    for _ in range(6):
        cam_pos = target + back_v * dist
        u_min = v_min = float("inf")
        u_max = v_max = float("-inf")
        max_req_dist = 0.1
        for p in verts:
            rel = p - target
            u = rel.dot(right_v)
            v = rel.dot(up_v)
            w = rel.dot(back_v)  # positive toward camera
            depth = max(0.05, dist - w)
            nu = u / (depth * tan_half)
            nv = v / (depth * tan_half)
            if nu < u_min:
                u_min = nu
            if nu > u_max:
                u_max = nu
            if nv < v_min:
                v_min = nv
            if nv > v_max:
                v_max = nv
            req_u = abs(u) / (tan_half * FILL_RATIO) + w
            req_v = abs(v) / (tan_half * FILL_RATIO) + w
            if req_u > max_req_dist:
                max_req_dist = req_u
            if req_v > max_req_dist:
                max_req_dist = req_v

        # Recenter target optically in image plane (dead-centered so crowns/horns & boots both have equal margin!)
        u_mid = (u_min + u_max) * 0.5
        v_mid = (v_min + v_max) * 0.5
        target += right_v * (u_mid * dist * tan_half * 0.85)
        target += up_v * (v_mid * dist * tan_half * 0.85)

        span = max(u_max - u_min, v_max - v_min)
        if span > 1e-4:
            dist = max(max_req_dist, dist * (span / (2.0 * FILL_RATIO)), radius * 1.15)

    cam_obj.location = target + back_v * dist
    aim_object_at(cam_obj, target)
    return target, radius, ext, (right_v, up_v, back_v)


def position_studio_lights(lights, target: Vector, radius: float, basis):
    key_light, fill_light, rim_light, warm_rim = lights
    right_v, up_v, back_v = basis
    r = max(0.55, radius)

    # Key light: warm gilded hero spotlight front-right-high (scales energy ~ r^2 for constant irradiance!)
    key_light.location = target + back_v * (3.2 * r) + right_v * (2.4 * r) + up_v * (2.7 * r)
    key_light.data.size = 2.6 * r
    key_light.data.energy = 125.0 * (r ** 2)
    aim_object_at(key_light, target)

    # Fill light: soft cool-neutral fill from camera left-low (keeps dark armor/demons/legs crisp & readable!)
    fill_light.location = target + back_v * (3.0 * r) - right_v * (3.2 * r) + up_v * (0.9 * r)
    fill_light.data.size = 4.2 * r
    fill_light.data.energy = 74.0 * (r ** 2)
    aim_object_at(fill_light, target)

    # Rim light: crisp cool silhouette rim from back-left-high (carves dark dragons, wraiths & knights off backdrop!)
    rim_light.location = target - back_v * (2.8 * r) - right_v * (2.1 * r) + up_v * (2.4 * r)
    rim_light.data.size = 2.2 * r
    rim_light.data.energy = 152.0 * (r ** 2)
    aim_object_at(rim_light, target)

    # Warm gold edge kicker from back-right-mid
    warm_rim.location = target - back_v * (2.4 * r) + right_v * (2.5 * r) + up_v * (1.2 * r)
    warm_rim.data.size = 2.0 * r
    warm_rim.data.energy = 62.0 * (r ** 2)
    aim_object_at(warm_rim, target)


def render_all():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    only_filter = None
    if "--only" in sys.argv:
        idx = sys.argv.index("--only")
        if idx + 1 < len(sys.argv):
            only_filter = {s.strip() for s in sys.argv[idx + 1].split(",") if s.strip()}

    glbs = sorted(NPC_GLB_DIR.glob("*.glb"))
    if only_filter is not None:
        glbs = [p for p in glbs if p.stem in only_filter]

    scene, cam_obj, floor, lights = setup_studio_scene()
    studio_objs = set(bpy.data.objects)
    studio_mats = set(bpy.data.materials)

    print(f"=== Rendering {len(glbs)} Wiki 3D Studio NPC Portraits ({RES}x{RES} WebP q={WEBP_QUALITY}) ===")

    rendered = []
    for i, glb_path in enumerate(glbs, 1):
        stem = glb_path.stem
        before_objs = set(bpy.data.objects)
        before_acts = set(bpy.data.actions)

        bpy.ops.import_scene.gltf(filepath=str(glb_path))
        added_objs = [o for o in bpy.data.objects if o not in before_objs]
        added_acts = [a for a in bpy.data.actions if a not in before_acts]

        # Hide glTF bone-display Icosphere helpers from rendering
        for o in added_objs:
            if o.name.startswith("Icosphere"):
                o.hide_render = True
                o.hide_viewport = True

        # Apply heroic 'idle' pose (frame 0) w/ Blender 4.5 slotted-action binding so NPCs look alive & grounded
        arm = next((o for o in added_objs if o.type == "ARMATURE"), None)
        if arm is not None:
            if arm.animation_data is None:
                arm.animation_data_create()
            arm.animation_data.use_nla = False
            idle_act = next((a for a in added_acts if a.name == "idle" or a.name.split(".")[0] == "idle"), None)
            if idle_act is not None:
                arm.animation_data.action = idle_act
                if hasattr(arm.animation_data, "action_slot") and hasattr(idle_act, "slots") and len(idle_act.slots) > 0:
                    arm.animation_data.action_slot = idle_act.slots[0]
        scene.frame_set(0)
        bpy.context.view_layer.update()
        deps = bpy.context.evaluated_depsgraph_get()

        verts, min_z = collect_visible_mesh_vertices(added_objs, deps)
        if not verts:
            print(f"  [WARN] {stem}: no visible mesh vertices!")
            continue

        # For swimming waterline models (e.g. legless Mallard Drake), frame the above-water silhouette cleanly
        frame_verts = [p for p in verts if p.z >= -0.005] if stem in WATERLINE_MODELS else verts
        if not frame_verts:
            frame_verts = verts

        # Measure shape to select best 3/4 heroic front angle (wider angle for long quadrupeds/creatures)
        xs = [p.x for p in frame_verts]
        ys = [p.y for p in frame_verts]
        zs = [p.z for p in frame_verts]
        w_x = max(xs) - min(xs)
        l_y = max(ys) - min(ys)
        h_z = max(zs) - min(zs)

        if stem in WATERLINE_MODELS:
            az_deg = -36.0
            pitch_deg = 15.0
        elif l_y > max(w_x, h_z) * 1.18:
            # Quadrupeds, wolves, cows, dragons, rats: slightly wider 3/4 view shows full silhouette + face!
            az_deg = -32.0
            pitch_deg = 13.0
        elif w_x > h_z * 1.15:
            # Wide-winged bosses & spiders (KBD, Elvarg, Gargoyle, Giant Spider): crisp 22 deg heroic angle!
            az_deg = -22.0
            pitch_deg = 14.0
        else:
            # Standard humanoids & tall bosses (Guard, Dark Wizard, Graardor, Count Draynor, Abyssal Demon): classic 25 deg 3/4!
            az_deg = -25.0
            pitch_deg = 11.0

        # Seat shadow-catcher floor cleanly:
        #  - Hovering models cast a floating shadow on z=0 beneath them
        #  - Waterline models float cleanly at z=-0.002
        #  - Grounded models rest flush on min_z - 0.003
        if stem in HOVER_MODELS:
            floor_z = min(0.0, min_z - 0.003)
        elif stem in WATERLINE_MODELS:
            floor_z = -0.002
        else:
            floor_z = min_z - 0.003

        floor.location = (
            (min(xs) + max(xs)) * 0.5,
            (min(ys) + max(ys)) * 0.5,
            floor_z,
        )
        floor_r = max(1.0, max(w_x, l_y, h_z) * 2.8)
        floor.scale = (floor_r, floor_r, 1.0)

        target, radius, _, basis = fit_camera_to_vertices(cam_obj, frame_verts, az_deg, pitch_deg)
        position_studio_lights(lights, target, radius, basis)

        out_path = OUT_DIR / f"{stem}.webp"
        scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)
        kb = out_path.stat().st_size / 1024.0
        rendered.append((stem, kb, w_x, h_z, l_y))
        print(f"  [{i:3d}/{len(glbs)}] OK {stem:22s} -> {out_path.name:26s} ({kb:5.1f} KB | az={az_deg:.0f} el={pitch_deg:.0f})")

        # Clean up imported datablocks to keep memory flat across all renders
        for o in added_objs:
            bpy.data.objects.remove(o, do_unlink=True)
        for a in added_acts:
            if a.users == 0:
                bpy.data.actions.remove(a)
        for me in list(bpy.data.meshes):
            if me.users == 0:
                bpy.data.meshes.remove(me)
        for ar in list(bpy.data.armatures):
            if ar.users == 0:
                bpy.data.armatures.remove(ar)
        for m in list(bpy.data.materials):
            if m not in studio_mats and m.users == 0:
                bpy.data.materials.remove(m)

    total_kb = sum(r[1] for r in rendered)
    print(f"=== COMPLETE: {len(rendered)}/{len(glbs)} NPC WebP portraits rendered ({total_kb:.1f} KB total) ===")


if __name__ == "__main__":
    render_all()
