"""
Quant Command Desk — Blender 4.5 LTS Procedural Workstation Builder & Draco GLB Exporter.

Builds the canonical 3-monitor obsidian PC workstation matching the verified 6-scene
Scroll-3D storyboard (Scenes 01..06):
  - Matte obsidian desk with subtle drawers & beveled apron
  - Back wall with continuous narrow dark walnut acoustic slats (~16.5 slats across 32" screen)
  - Left dark-framed floor-to-ceiling window + recessed Ho Chi Minh City night bokeh backdrop
  - Centered matte-black floating shelf with warm 2800K LED strip, wireframe icosahedron, and ceramic vessel
  - Single centered matte-black VESA column with rear cantilevered arms for all 3 monitors
  - Left 24" vertical (portrait), Center 32" main, and Right 27" monitors with exact 0..1 UV screen planes
  - Canonical Scene 05 stealth matte-black PC tower (perforated front mesh, smoked-glass left side,
    dual-tower fin cooler, RAM, horizontal GPU with single emerald #10B981 LED strip + 2 cyan dots,
    combed black GPU power cables, PSU shroud)
  - Foreground props: charcoal wool felt mat, 75% mechanical keyboard with emerald ESC & ENTER keycaps,
    brushed aluminum rotary dial, ergonomic wireless mouse, ribbed Vietnamese iced milk coffee,
    matte-black hardcover notebook + pen, and minimalist warm 2800K T-bar desk lamp.

Coordinate convention:
  Blender Z-up, -Y = front (viewer side), +Y = back (wall side), Z = 0.0 = tabletop surface.
  glTF export (`export_yup=True`) maps Blender (X, Y, Z) -> Three.js (X, Z, -Y).

Run headless:
  "D:\Blender 4.5\blender.exe" --background --python blender/workstation/build_workstation.py -- ^
      --glb-out public/models/workstation.glb ^
      --blend-out blender/workstation/workstation.blend
"""

import argparse
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector


# ---------------------------------------------------------------------------
# Canonical Workstation Dimensions (meters, tabletop at Z = 0.0)
# ---------------------------------------------------------------------------
DESK_W = 2.52
DESK_D = 0.94
DESK_FRONT_Y = -0.42
DESK_BACK_Y = 0.52
DESK_THICK = 0.044

WALL_Y = 0.535
SLAT_BACK_Y = 0.525
SLAT_DEPTH = 0.022
SLAT_WIDTH = 0.026
SLAT_PITCH = 0.0425  # ~16.5 slats across the 0.70m center monitor

# Center 32" monitor (16:9)
MON_C_W = 0.698
MON_C_H = 0.393
MON_C_POS = (0.0, 0.275, 0.405)

# Left 24" vertical monitor (9:16)
MON_L_W = 0.296
MON_L_H = 0.526
MON_L_YAW = math.radians(14.5)  # Angled inward toward viewer
MON_L_POS = (-0.534, 0.228, 0.415)

# Right 27" horizontal monitor (16:9)
MON_R_W = 0.596
MON_R_H = 0.336
MON_R_YAW = math.radians(-14.5)  # Angled inward toward viewer
MON_R_POS = (0.678, 0.194, 0.376)

# Floating shelf (centered strictly over 32" center monitor)
SHELF_W = 1.06
SHELF_D = 0.21
SHELF_H = 0.040
SHELF_Z = 0.855

# Stealth PC tower (far right, clear air gap past right monitor)
PC_W = 0.216
PC_D = 0.420
PC_H = 0.415
PC_FEET_H = 0.015
PC_X = 1.085
PC_Y = 0.085


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--glb-out", default="public/models/workstation.glb")
    parser.add_argument("--blend-out", default="blender/workstation/workstation.blend")
    parser.add_argument("--preview-out", default="")
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_smooth(obj, smooth=True):
    if obj.type != "MESH":
        return
    obj.data.polygons.foreach_set("use_smooth", [smooth] * len(obj.data.polygons))
    obj.data.update()


def link_obj(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def make_pbr_material(
    name,
    base_color=(0.05, 0.05, 0.06, 1.0),
    metallic=0.0,
    roughness=0.5,
    emission_color=None,
    emission_strength=0.0,
    alpha=1.0,
    coat_weight=0.0,
    coat_roughness=0.1,
    double_sided=False,
    color_image=None,
    roughness_image=None,
    normal_image=None,
    normal_strength=0.4,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (400, 0)

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (80, 0)
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if coat_weight > 0.0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if emission_color is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (
            emission_color[0],
            emission_color[1],
            emission_color[2],
            1.0,
        )
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if alpha < 0.999:
        mat.blend_method = "BLEND"

    if color_image is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.location = (-360, 200)
        tex.image = color_image
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if emission_color is not None and emission_strength > 0.0:
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])

    if roughness_image is not None:
        rtex = nt.nodes.new("ShaderNodeTexImage")
        rtex.location = (-360, -40)
        rtex.image = roughness_image
        nt.links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])

    if normal_image is not None:
        ntex = nt.nodes.new("ShaderNodeTexImage")
        ntex.location = (-520, -300)
        ntex.image = normal_image
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.location = (-220, -300)
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_image_from_rgba(name, rgba_uint8, colorspace="sRGB"):
    h, w, _ = rgba_uint8.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True, float_buffer=False)
    img.colorspace_settings.name = colorspace
    # Blender expects bottom-up flat float buffer
    flipped = np.flipud(rgba_uint8).astype(np.float32) / 255.0
    img.pixels.foreach_set(flipped.ravel())
    img.pack()
    return img


# ---------------------------------------------------------------------------
# Procedural High-Craft Textures (lightweight, zero external asset dependency)
# ---------------------------------------------------------------------------
def build_procedural_textures():
    textures = {}

    # 1. Dark Smoked Walnut Wood Grain (for vertical acoustic slats — cool charcoal-walnut, not orange cedar)
    w, h = 256, 512
    rng = np.random.default_rng(42)
    x = np.linspace(0, 1, w)[None, :]
    y = np.linspace(0, 1, h)[:, None]
    streak = (
        0.55 * np.sin(x * 46.0 + 1.4 * np.sin(y * 5.0))
        + 0.30 * np.sin(x * 112.0 + 0.8 * np.sin(y * 11.0))
        + 0.15 * rng.normal(0, 0.35, (h, w))
    )
    grain = np.clip(0.5 + 0.25 * streak, 0.0, 1.0)
    r = np.clip((34 + 24 * grain), 0, 255).astype(np.uint8)
    g = np.clip((30 + 21 * grain), 0, 255).astype(np.uint8)
    b = np.clip((28 + 18 * grain), 0, 255).astype(np.uint8)
    a = np.full((h, w), 255, dtype=np.uint8)
    textures["walnut_color"] = make_image_from_rgba("Tex_Walnut_Color", np.dstack([r, g, b, a]), "sRGB")

    # 2. PC Perforated Gunmetal Front Mesh (crisp dark gunmetal micro-dot grid, visible in S01/S04/S05/S06)
    mw, mh = 512, 1024
    yy, xx = np.mgrid[0:mh, 0:mw]
    cell = 8.0
    row_idx = (yy // cell).astype(np.int32)
    ox = ((xx + (row_idx % 2) * (cell * 0.5)) % cell) - cell * 0.5
    oy = (yy % cell) - cell * 0.5
    dist = np.sqrt(ox * ox + oy * oy)
    in_mesh = (xx > 34) & (xx < mw - 34) & (yy > 34) & (yy < mh - 34)
    hole_mask = np.clip((2.55 - dist) / 0.82, 0.0, 1.0) * in_mesh.astype(np.float32)

    base_metal = np.where(in_mesh, 84.0, 62.0)
    hole_dark = 6.0
    val = (base_metal * (1.0 - hole_mask) + hole_dark * hole_mask).astype(np.uint8)
    rgba_mesh = np.dstack([val, (val * 1.02).clip(0, 255).astype(np.uint8), (val * 1.06).clip(0, 255).astype(np.uint8), np.full((mh, mw), 255, dtype=np.uint8)])
    textures["pc_mesh_color"] = make_image_from_rgba("Tex_PC_Mesh_Color", rgba_mesh, "sRGB")

    # Normal map for perforated holes
    gx = np.zeros((mh, mw), dtype=np.float32)
    gy = np.zeros((mh, mw), dtype=np.float32)
    gx[:, 1:-1] = (hole_mask[:, 2:] - hole_mask[:, :-2]) * 2.0
    gy[1:-1, :] = (hole_mask[2:, :] - hole_mask[:-2, :]) * 2.0
    nx = np.clip((-gx * 0.5 + 0.5) * 255, 0, 255).astype(np.uint8)
    ny = np.clip((gy * 0.5 + 0.5) * 255, 0, 255).astype(np.uint8)
    nz = np.full((mh, mw), 245, dtype=np.uint8)
    textures["pc_mesh_normal"] = make_image_from_rgba("Tex_PC_Mesh_Normal", np.dstack([nx, ny, nz, np.full((mh, mw), 255, dtype=np.uint8)]), "Non-Color")

    # 3. Ho Chi Minh City Night Skyline Bokeh (quiet midnight sky top half + subtle small bokeh lower half, soft screen blend)
    cw, ch = 512, 768
    cy, cx = np.mgrid[0:ch, 0:cw].astype(np.float32)
    ny_norm = cy / ch  # 0 at top, 1 at bottom
    sky_r = 7.0 + 11.0 * (ny_norm ** 1.8)
    sky_g = 12.0 + 16.0 * (ny_norm ** 1.6)
    sky_b = 24.0 + 26.0 * (ny_norm ** 1.4)
    img_f = np.dstack([sky_r, sky_g, sky_b]) / 255.0

    # Silhouetted dark skyscrapers in lower 52% with subtle tiny window light dots
    rng_city = np.random.default_rng(77)
    for bx in range(0, cw, 30):
        bw = int(rng_city.integers(22, 46))
        btop = int(rng_city.integers(int(ch * 0.46), int(ch * 0.72)))
        x0, x1 = max(0, bx), min(cw, bx + bw)
        img_f[btop:ch, x0:x1, :] *= 0.45
        # Subtle clustered building window pixels
        for wy in range(btop + 10, ch - 12, 14):
            for wx in range(x0 + 4, x1 - 4, 8):
                if rng_city.random() < 0.24:
                    wcol = np.array([0.85, 0.68, 0.42]) if rng_city.random() < 0.75 else np.array([0.48, 0.75, 0.92])
                    br = float(rng_city.uniform(0.14, 0.34))
                    img_f[wy : min(ch, wy + 3), wx : min(cw, wx + 4), :] = np.maximum(
                        img_f[wy : min(ch, wy + 3), wx : min(cw, wx + 4), :],
                        wcol * br,
                    )

    # Restrained cinematic lower-half bokeh discs using soft screen blending (zero white clipping!)
    palette = [
        (0.95, 0.74, 0.45),  # warm 2800K street amber
        (0.96, 0.86, 0.66),  # soft warm ivory
        (0.88, 0.56, 0.32),  # deep warm sodium
        (0.42, 0.74, 0.92),  # cool twilight cyan
    ]
    weights = [0.44, 0.24, 0.18, 0.14]
    for _ in range(110):
        px = float(rng_city.uniform(16, cw - 16))
        py = float(rng_city.uniform(ch * 0.48, ch * 0.97))
        rad = float(rng_city.uniform(3.2, 9.8))
        bright = float(rng_city.uniform(0.16, 0.46))
        c_idx = int(rng_city.choice(len(palette), p=weights))
        col = np.array(palette[c_idx], dtype=np.float32)

        y0 = max(0, int(py - rad * 2.2))
        y1 = min(ch, int(py + rad * 2.2) + 1)
        x0 = max(0, int(px - rad * 2.2))
        x1 = min(cw, int(px + rad * 2.2) + 1)
        dy = cy[y0:y1, x0:x1] - py
        dx = cx[y0:y1, x0:x1] - px
        d = np.sqrt(dx * dx + dy * dy) / rad
        disc = (np.clip(1.0 - (d ** 3.0), 0.0, 1.0) * 0.65 + np.exp(-d * d * 0.75) * 0.35) * bright
        layer = disc[:, :, None] * col[None, None, :]
        # Screen blend prevents white-out stacking
        patch = img_f[y0:y1, x0:x1, :]
        img_f[y0:y1, x0:x1, :] = 1.0 - (1.0 - patch) * (1.0 - np.clip(layer, 0.0, 0.82))

    city_rgb = np.clip(img_f * 255.0, 0, 255).astype(np.uint8)
    city_rgba = np.dstack([city_rgb, np.full((ch, cw), 255, dtype=np.uint8)])
    textures["city_bokeh"] = make_image_from_rgba("Tex_City_Bokeh", city_rgba, "sRGB")

    # 4. Vietnamese Iced Milk Coffee Swirl Gradient (dark espresso base -> warm caramel condensed milk top)
    sw, sh = 128, 128
    sy, sx = np.mgrid[0:sh, 0:sw].astype(np.float32)
    v_norm = sy / sh  # 0 top, 1 bottom
    u_norm = sx / sw
    swirl = 0.06 * np.sin(u_norm * 4.0 * math.pi + v_norm * 5.0)
    mix_t = np.clip((1.0 - v_norm + swirl - 0.15) / 0.72, 0.0, 1.0)
    # Bottom rich dark espresso -> top creamy caramel milk
    cr = (22 + 128 * (mix_t ** 1.35))
    cg = (11 + 82 * (mix_t ** 1.45))
    cb = (6 + 44 * (mix_t ** 1.55))
    coffee_rgba = np.dstack([
        np.clip(cr, 0, 255).astype(np.uint8),
        np.clip(cg, 0, 255).astype(np.uint8),
        np.clip(cb, 0, 255).astype(np.uint8),
        np.full((sh, sw), 255, dtype=np.uint8),
    ])
    textures["coffee_swirl"] = make_image_from_rgba("Tex_Coffee_Swirl", coffee_rgba, "sRGB")

    # 5. Architectural Metal Pegboard Panel (staggered IKEA Skadis vertical pill slots + normal map)
    pw, ph = 512, 420
    pyy, pxx = np.mgrid[0:ph, 0:pw].astype(np.float32)
    cell_x = 34.0
    cell_y = 42.0
    row_i = np.floor(pyy / cell_y).astype(np.int32)
    local_x = ((pxx + (row_i % 2) * (cell_x * 0.5)) % cell_x) - cell_x * 0.5
    local_y = (pyy % cell_y) - cell_y * 0.5
    # Vertical capsule SDF (half-length 6.5px, radius 3.2px)
    dy_cap = np.maximum(np.abs(local_y) - 6.5, 0.0)
    dist_slot = np.sqrt(local_x * local_x + dy_cap * dy_cap)
    margin = (pxx > 24) & (pxx < pw - 24) & (pyy > 24) & (pyy < ph - 24)
    slot_mask = np.clip((3.4 - dist_slot) / 1.1, 0.0, 1.0) * margin.astype(np.float32)

    board_col = 48.0
    slot_col = 9.0
    pv = (board_col * (1.0 - slot_mask) + slot_col * slot_mask).astype(np.uint8)
    peg_rgba = np.dstack([
        pv,
        np.clip(pv * 1.04, 0, 255).astype(np.uint8),
        np.clip(pv * 1.10, 0, 255).astype(np.uint8),
        np.full((ph, pw), 255, dtype=np.uint8),
    ])
    textures["pegboard_color"] = make_image_from_rgba("Tex_Pegboard_Color", peg_rgba, "sRGB")

    pgx = np.zeros((ph, pw), dtype=np.float32)
    pgy = np.zeros((ph, pw), dtype=np.float32)
    pgx[:, 1:-1] = (slot_mask[:, 2:] - slot_mask[:, :-2]) * 2.2
    pgy[1:-1, :] = (slot_mask[2:, :] - slot_mask[:-2, :]) * 2.2
    pnx = np.clip((-pgx * 0.5 + 0.5) * 255, 0, 255).astype(np.uint8)
    pny = np.clip((pgy * 0.5 + 0.5) * 255, 0, 255).astype(np.uint8)
    pnz = np.full((ph, pw), 245, dtype=np.uint8)
    textures["pegboard_normal"] = make_image_from_rgba(
        "Tex_Pegboard_Normal",
        np.dstack([pnx, pny, pnz, np.full((ph, pw), 255, dtype=np.uint8)]),
        "Non-Color",
    )

    # 6. Technical Reference Card Print Texture (crisp schematic blocks for pegboard tray cards)
    cw2, ch2 = 192, 256
    card_img = np.zeros((ch2, cw2, 4), dtype=np.uint8)
    card_img[:, :, 0] = 28
    card_img[:, :, 1] = 36
    card_img[:, :, 2] = 48
    card_img[:, :, 3] = 255
    # Fine border
    card_img[10:13, 10:cw2 - 10, :3] = [56, 189, 248]
    card_img[ch2 - 13:ch2 - 10, 10:cw2 - 10, :3] = [16, 185, 129]
    card_img[10:ch2 - 10, 10:13, :3] = [70, 95, 120]
    card_img[10:ch2 - 10, cw2 - 13:cw2 - 10, :3] = [70, 95, 120]
    # Header bar + emerald badge + subtle horizontal schematic lines
    card_img[26:44, 24:118, :3] = [16, 185, 129]
    card_img[26:44, 128:168, :3] = [245, 158, 11]
    for ry in range(66, 150, 18):
        end_x = 162 if (ry // 18) % 2 == 0 else 132
        card_img[ry:ry + 4, 24:end_x, :3] = [148, 163, 184]
    # Mini schematic diagram box at bottom
    card_img[164:224, 24:168, :3] = [15, 23, 34]
    card_img[164:167, 24:168, :3] = [56, 189, 248]
    card_img[221:224, 24:168, :3] = [56, 189, 248]
    card_img[180:208, 42:78, :3] = [16, 185, 129]
    card_img[192:196, 78:114, :3] = [148, 163, 184]
    card_img[180:208, 114:150, :3] = [56, 189, 248]
    textures["spec_card_print"] = make_image_from_rgba("Tex_Spec_Card_Print", card_img, "sRGB")

    return textures


# ---------------------------------------------------------------------------
# Geometry Helpers
# ---------------------------------------------------------------------------
def create_box(name, size_xyz, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0, bevel_segs=2, mat=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size_xyz), verts=bm.verts)
    if bevel > 0.0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            segments=bevel_segs,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
    bm.normal_update()
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    # Add clean box-projected UVs
    bm_uv = bmesh.new()
    bm_uv.from_mesh(mesh)
    uv_layer = bm_uv.loops.layers.uv.verify()
    sx, sy, sz = max(size_xyz[0], 1e-4), max(size_xyz[1], 1e-4), max(size_xyz[2], 1e-4)
    for face in bm_uv.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x / sx + 0.5, co.y / sy + 0.5)
            elif ay >= ax and ay >= az:
                loop[uv_layer].uv = (co.x / sx + 0.5, co.z / sz + 0.5)
            else:
                loop[uv_layer].uv = (co.y / sy + 0.5, co.z / sz + 0.5)
    bm_uv.to_mesh(mesh)
    bm_uv.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat is not None:
        obj.data.materials.append(mat)
    set_smooth(obj, bevel > 0.0)
    return link_obj(obj)


def create_cylinder(name, radius, depth, segments=28, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0, mat=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=radius,
        depth=depth,
    )
    if bevel > 0.0:
        cap_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-5]
        bmesh.ops.bevel(
            bm,
            geom=cap_edges,
            offset=bevel,
            segments=2,
            profile=0.5,
            affect="EDGES",
            clamp_overlap=True,
        )
    bm.normal_update()
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat is not None:
        obj.data.materials.append(mat)
    set_smooth(obj, True)
    return link_obj(obj)


def create_screen_quad(name, width, height, mat=None):
    """Creates a clean 2-triangle screen plane in local XZ facing -Y (Three.js +Z) with exact upright 0..1 UVs."""
    bm = bmesh.new()
    hw, hh = width * 0.5, height * 0.5
    v_bl = bm.verts.new((-hw, 0.0, -hh))
    v_br = bm.verts.new((hw, 0.0, -hh))
    v_tr = bm.verts.new((hw, 0.0, hh))
    v_tl = bm.verts.new((-hw, 0.0, hh))
    face = bm.faces.new((v_bl, v_br, v_tr, v_tl))
    bm.normal_update()
    # Ensure normal faces -Y (viewer direction in Blender -> +Z in Three.js)
    if face.normal.y > 0:
        face.normal_flip()
    uv_layer = bm.loops.layers.uv.verify()
    uv_map = {
        v_bl: (0.0, 0.0),
        v_br: (1.0, 0.0),
        v_tr: (1.0, 1.0),
        v_tl: (0.0, 1.0),
    }
    for loop in face.loops:
        loop[uv_layer].uv = uv_map[loop.vert]

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    if mat is not None:
        obj.data.materials.append(mat)
    set_smooth(obj, False)
    return link_obj(obj)


def join_objects(objs, final_name, mat=None, smooth=False):
    """Merges a list of mesh objects cleanly using bmesh while preserving crisp hard-surface shading."""
    bm = bmesh.new()
    for obj in objs:
        mesh_copy = obj.data.copy()
        mesh_copy.transform(obj.matrix_world)
        bm.from_mesh(mesh_copy)
        bpy.data.meshes.remove(mesh_copy)
        bpy.data.objects.remove(obj, do_unlink=True)
    bm.normal_update()
    mesh = bpy.data.meshes.new(final_name)
    bm.to_mesh(mesh)
    bm.free()
    out = bpy.data.objects.new(final_name, mesh)
    if mat is not None:
        out.data.materials.append(mat)
    set_smooth(out, smooth)
    return link_obj(out)


def join_objects_at_pivot(objs, final_name, pivot_loc, mat=None, smooth=False):
    """Merges objects built around local (0,0,0) into a single mesh whose origin sits cleanly at pivot_loc."""
    bm = bmesh.new()
    for obj in objs:
        mesh_copy = obj.data.copy()
        mesh_copy.transform(obj.matrix_basis)
        bm.from_mesh(mesh_copy)
        bpy.data.meshes.remove(mesh_copy)
        bpy.data.objects.remove(obj, do_unlink=True)
    bm.normal_update()
    mesh = bpy.data.meshes.new(final_name)
    bm.to_mesh(mesh)
    bm.free()
    out = bpy.data.objects.new(final_name, mesh)
    out.location = pivot_loc
    if mat is not None:
        out.data.materials.append(mat)
    set_smooth(out, smooth)
    return link_obj(out)


def create_fan_rotor(name, radius, blade_count, axis, pivot_loc, mats, parent=None):
    """Builds a centered multi-blade fan rotor for smooth zero-wobble rotation in Three.js.
    axis='Y': vertical fan facing -Y (Blender Y shaft -> Three.js Z shaft).
    axis='Z': horizontal top fan facing -Z (Blender Z shaft -> Three.js Y shaft).
    """
    parts = []
    hub_r = radius * 0.34
    blade_len = radius * 0.58
    blade_w = radius * 0.25
    blade_mid = hub_r + blade_len * 0.44

    if axis == "Y":
        parts.append(
            create_cylinder(
                f"_{name}_hub",
                hub_r,
                0.018,
                segments=22,
                loc=(0.0, 0.0, 0.0),
                rot=(math.radians(90), 0.0, 0.0),
                bevel=0.0018,
                mat=mats["pc_metal"],
            )
        )
        # Subtle machined spoke ridge on hub face so rotation is immediately readable under glass
        parts.append(
            create_box(
                f"_{name}_cap_mark",
                (hub_r * 1.15, 0.0025, 0.0032),
                loc=(0.0, -0.0095, 0.0),
                mat=mats["brushed_aluminum"],
            )
        )
        for bi in range(blade_count):
            ang = (2.0 * math.pi * bi) / blade_count
            bx = math.cos(ang) * blade_mid
            bz = math.sin(ang) * blade_mid
            parts.append(
                create_box(
                    f"_{name}_b_{bi}",
                    (blade_len, 0.0032, blade_w),
                    loc=(bx, 0.0, bz),
                    rot=(math.radians(24), -ang, 0.0),
                    mat=mats["pc_metal"],
                )
            )
    else:
        parts.append(
            create_cylinder(
                f"_{name}_hub",
                hub_r,
                0.016,
                segments=20,
                loc=(0.0, 0.0, 0.0),
                rot=(0.0, 0.0, 0.0),
                bevel=0.0015,
                mat=mats["pc_metal"],
            )
        )
        for bi in range(blade_count):
            ang = (2.0 * math.pi * bi) / blade_count
            bx = math.cos(ang) * blade_mid
            by = math.sin(ang) * blade_mid
            parts.append(
                create_box(
                    f"_{name}_b_{bi}",
                    (blade_len, blade_w, 0.0030),
                    loc=(bx, by, 0.0),
                    rot=(math.radians(24), 0.0, ang),
                    mat=mats["pc_metal"],
                )
            )

    bpy.context.view_layer.update()
    rotor = join_objects_at_pivot(parts, name, pivot_loc, mat=mats["pc_metal"], smooth=False)
    if parent is not None:
        rotor.parent = parent
    return rotor


# ---------------------------------------------------------------------------
# Workstation Sub-Assemblies
# ---------------------------------------------------------------------------
def build_room_and_desk(mats):
    # Back studio wall (starts cleanly at X = -1.09 so the left floor-to-ceiling window stays 100% OPEN!)
    create_box(
        "Wall_Back",
        (3.85, 0.06, 3.0),
        loc=(0.835, WALL_Y + 0.03, 0.75),
        mat=mats["wall_matte"],
    )
    # Matte left structural wall pillar between window frame (X = -1.09) and acoustic slat zone (X = -0.73)
    create_box(
        "Wall_Left_Pillar",
        (0.36, 0.09, 3.0),
        loc=(-0.91, WALL_Y + 0.015, 0.75),
        mat=mats["wall_matte"],
    )

    # Acoustic felt backing panel (continuous across full desk + PC span)
    create_box(
        "Acoustic_Felt_Back",
        (2.42, 0.014, 2.15),
        loc=(0.47, SLAT_BACK_Y + 0.007, 0.78),
        mat=mats["acoustic_felt"],
    )

    # Continuous narrow vertical dark walnut acoustic slats (~16.5 slats across 32" center monitor)
    slats = []
    x_start = -0.715
    x_end = 1.655
    count = int(round((x_end - x_start) / SLAT_PITCH)) + 1
    for i in range(count):
        sx = x_start + i * SLAT_PITCH
        slat = create_box(
            f"_slat_{i}",
            (SLAT_WIDTH, SLAT_DEPTH, 2.12),
            loc=(sx, SLAT_BACK_Y - SLAT_DEPTH * 0.5, 0.78),
            bevel=0.0022,
            bevel_segs=1,
            mat=mats["walnut_slat"],
        )
        slats.append(slat)
    bpy.context.view_layer.update()
    join_objects(slats, "Acoustic_Slats", mat=mats["walnut_slat"])

    # Left Floor-to-Ceiling Window + Ho Chi Minh City Night Bokeh Plane (OPEN aperture X: -2.10 .. -1.09!)
    create_box("Window_Frame_Right", (0.045, 0.14, 2.8), loc=(-1.10, 0.49, 0.75), mat=mats["matte_metal"])
    create_box("Window_Frame_MidV", (0.030, 0.09, 2.8), loc=(-1.58, 0.51, 0.75), mat=mats["matte_metal"])
    create_box("Window_Frame_MidH1", (1.10, 0.08, 0.030), loc=(-1.60, 0.51, 0.96), mat=mats["matte_metal"])
    create_box("Window_Frame_MidH2", (1.10, 0.08, 0.030), loc=(-1.60, 0.51, -0.02), mat=mats["matte_metal"])
    # Left side wall enclosing window reveal
    create_box("Wall_Far_Left", (0.08, 2.2, 3.0), loc=(-2.12, 0.0, 0.75), mat=mats["wall_matte"])

    # Recessed night city bokeh plane (positioned outside open window aperture for real scroll parallax)
    city_plane = create_screen_quad("City_Night_Backdrop", width=1.65, height=2.55, mat=mats["city_bokeh"])
    city_plane.location = (-1.62, 1.05, 0.62)

    # Floating Shelf (STRICTLY centered over 32" center monitor)
    create_box(
        "Floating_Shelf",
        (SHELF_W, SHELF_D, SHELF_H),
        loc=(0.0, WALL_Y - SHELF_D * 0.5 - 0.018, SHELF_Z + SHELF_H * 0.5),
        bevel=0.003,
        bevel_segs=2,
        mat=mats["shelf_matte"],
    )
    # Recessed warm 2800K LED strip underside of shelf
    create_box(
        "Shelf_LED_Strip",
        (SHELF_W - 0.06, 0.018, 0.006),
        loc=(0.0, WALL_Y - 0.075, SHELF_Z - 0.001),
        mat=mats["led_warm"],
    )

    # Matte Obsidian Desk Top + Left/Right Pedestal Drawers
    create_box(
        "Desk_Top",
        (DESK_W, DESK_D, DESK_THICK),
        loc=(0.06, (DESK_FRONT_Y + DESK_BACK_Y) * 0.5, -DESK_THICK * 0.5),
        bevel=0.004,
        bevel_segs=2,
        mat=mats["desk_obsidian"],
    )
    # Left and right recessed drawer pedestals (matching S01 & S06 lower edges)
    for side, dx in [("Left", -0.96), ("Right", 1.08)]:
        create_box(
            f"Desk_Pedestal_{side}",
            (0.44, 0.78, 0.68),
            loc=(dx, 0.06, -DESK_THICK - 0.34),
            bevel=0.003,
            bevel_segs=1,
            mat=mats["desk_drawer"],
        )
        # Subtle recessed drawer front handle groove
        create_box(
            f"Desk_DrawerFace_{side}",
            (0.40, 0.016, 0.14),
            loc=(dx, DESK_FRONT_Y + 0.095, -DESK_THICK - 0.10),
            bevel=0.002,
            bevel_segs=1,
            mat=mats["desk_obsidian"],
        )


def create_botanical_leaf(name, length, width, loc, rot, mat):
    """Builds a sculpted curved heart-shaped pothos leaf (4-band organic camber, smooth macro silhouette)."""
    bm = bmesh.new()
    # Petiole notch -> rounded basal lobes -> full mid-blade -> graceful arched pointed tip
    v_base = bm.verts.new((0.0, 0.0, 0.0))
    v_l0 = bm.verts.new((-width * 0.28, -length * 0.05, 0.003))
    v_r0 = bm.verts.new((width * 0.28, -length * 0.05, 0.003))
    v_c1 = bm.verts.new((0.0, -length * 0.22, -0.001))
    v_l1 = bm.verts.new((-width * 0.49, -length * 0.24, 0.004))
    v_r1 = bm.verts.new((width * 0.49, -length * 0.24, 0.004))
    v_c2 = bm.verts.new((0.0, -length * 0.50, -0.003))
    v_l2 = bm.verts.new((-width * 0.46, -length * 0.52, 0.001))
    v_r2 = bm.verts.new((width * 0.46, -length * 0.52, 0.001))
    v_c3 = bm.verts.new((0.0, -length * 0.78, -0.007))
    v_l3 = bm.verts.new((-width * 0.26, -length * 0.78, -0.005))
    v_r3 = bm.verts.new((width * 0.26, -length * 0.78, -0.005))
    v_tip = bm.verts.new((0.0, -length, -0.013))

    bm.faces.new((v_base, v_l0, v_l1, v_c1))
    bm.faces.new((v_base, v_c1, v_r1, v_r0))
    bm.faces.new((v_l1, v_l2, v_c2, v_c1))
    bm.faces.new((v_c1, v_c2, v_r2, v_r1))
    bm.faces.new((v_l2, v_l3, v_c3, v_c2))
    bm.faces.new((v_c2, v_c3, v_r3, v_r2))
    bm.faces.new((v_l3, v_tip, v_c3))
    bm.faces.new((v_c3, v_tip, v_r3))
    bm.normal_update()

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat is not None:
        obj.data.materials.append(mat)
    set_smooth(obj, True)
    return link_obj(obj)


def build_wall_and_shelf_decor(mats):
    """Builds curated interactive wall & shelf storytelling decor (Package B):
      - Left Wall: Architectural perforated pegboard + studio headphones + esports gamepad + spec tray
      - Floating Shelf: Luminous levitating polyhedron, Saigon LED Dot-Matrix clock, VHE Trophy prism,
        and fluted ceramic planter with cascading trailing pothos vines
      - Right Wall: Dual museum-framed gallery posters with cantilevered warm brass picture lights
    """
    shelf_top = SHELF_Z + SHELF_H  # 0.895m
    slat_front_y = SLAT_BACK_Y - SLAT_DEPTH  # 0.503m

    # -----------------------------------------------------------------------
    # 1. FLOATING SHELF HERO DISPLAY (X: -0.53 .. +0.53, Z_top = 0.895)
    # -----------------------------------------------------------------------

    # 1A. Left: Magnetic Levitation Base + Satin Titanium Wireframe Polyhedron + Luminous Core
    poly_x, poly_y = -0.365, WALL_Y - 0.118
    poly_z = shelf_top + 0.090
    create_cylinder(
        "Shelf_Poly_Base",
        0.044,
        0.011,
        segments=32,
        loc=(poly_x, poly_y, shelf_top + 0.0055),
        bevel=0.002,
        mat=mats["matte_metal"],
    )
    create_cylinder(
        "Shelf_Poly_Ring",
        0.036,
        0.0025,
        segments=32,
        loc=(poly_x, poly_y, shelf_top + 0.0118),
        mat=mats["led_emerald"],
    )

    bm_ico = bmesh.new()
    bmesh.ops.create_icosphere(bm_ico, subdivisions=1, radius=0.064)
    mesh_ico = bpy.data.meshes.new("Shelf_Polyhedron")
    bm_ico.to_mesh(mesh_ico)
    bm_ico.free()
    ico_obj = link_obj(bpy.data.objects.new("Shelf_Polyhedron", mesh_ico))
    ico_obj.location = (poly_x, poly_y, poly_z)
    ico_obj.rotation_euler = (math.radians(18), math.radians(24), math.radians(14))
    wf_mod = ico_obj.modifiers.new(name="Wireframe", type="WIREFRAME")
    wf_mod.thickness = 0.0062
    wf_mod.use_even_offset = True
    ico_obj.data.materials.append(mats["satin_titanium"])
    bpy.context.view_layer.objects.active = ico_obj
    ico_obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=wf_mod.name)
    ico_obj.select_set(False)
    set_smooth(ico_obj, False)

    # Faceted glowing crystal core inside the wireframe icosahedron
    bm_core = bmesh.new()
    bmesh.ops.create_icosphere(bm_core, subdivisions=1, radius=0.030)
    mesh_core = bpy.data.meshes.new("Shelf_Poly_Core")
    bm_core.to_mesh(mesh_core)
    bm_core.free()
    core_obj = link_obj(bpy.data.objects.new("Shelf_Poly_Core", mesh_core))
    core_obj.location = (poly_x, poly_y, poly_z)
    core_obj.rotation_euler = (math.radians(-12), math.radians(32), math.radians(20))
    core_obj.data.materials.append(mats["poly_core"])
    set_smooth(core_obj, False)

    # 1B. Center: Live Saigon LED Dot-Matrix Display (separate brushed titanium perimeter rim!)
    dm_w, dm_h, dm_d = 0.258, 0.116, 0.042
    dm_x, dm_y, dm_z = 0.0, WALL_Y - 0.125, shelf_top + dm_h * 0.5 + 0.004
    dm_body_parts = [
        create_box("_dm_body", (dm_w, dm_d, dm_h), loc=(dm_x, dm_y, dm_z), bevel=0.004, bevel_segs=2, mat=mats["pc_chassis"]),
        create_box("_dm_foot", (dm_w * 0.72, dm_d * 0.78, 0.006), loc=(dm_x, dm_y + 0.004, shelf_top + 0.003), bevel=0.0015, mat=mats["pc_chassis"]),
    ]
    dm_rim_parts = [
        create_box("_dm_rim_t", (dm_w - 0.006, 0.005, 0.0055), loc=(dm_x, dm_y - dm_d * 0.5 - 0.0005, dm_z + dm_h * 0.5 - 0.004), bevel=0.001, mat=mats["satin_titanium"]),
        create_box("_dm_rim_b", (dm_w - 0.006, 0.005, 0.0055), loc=(dm_x, dm_y - dm_d * 0.5 - 0.0005, dm_z - dm_h * 0.5 + 0.004), bevel=0.001, mat=mats["satin_titanium"]),
        create_box("_dm_rim_l", (0.0055, 0.005, dm_h - 0.006), loc=(dm_x - dm_w * 0.5 + 0.004, dm_y - dm_d * 0.5 - 0.0005, dm_z), bevel=0.001, mat=mats["satin_titanium"]),
        create_box("_dm_rim_r", (0.0055, 0.005, dm_h - 0.006), loc=(dm_x + dm_w * 0.5 - 0.004, dm_y - dm_d * 0.5 - 0.0005, dm_z), bevel=0.001, mat=mats["satin_titanium"]),
    ]
    bpy.context.view_layer.update()
    join_objects(dm_body_parts, "Shelf_DotMatrix_Frame", mat=mats["pc_chassis"], smooth=False)
    join_objects(dm_rim_parts, "Shelf_DotMatrix_Rim", mat=mats["satin_titanium"], smooth=False)

    dm_screen = create_screen_quad("Screen_DotMatrix", width=0.236, height=0.096, mat=mats["poster_placeholder"])
    dm_screen.location = (dm_x, dm_y - dm_d * 0.5 - 0.0015, dm_z)

    # 1C. Right-Mid: Top 25 VHE Smoked Crystal Award Prism + Engraved Gold-Foil Face
    tr_x, tr_y = 0.212, WALL_Y - 0.112
    tr_yaw = math.radians(-8)
    tr_root = bpy.data.objects.new("Shelf_Trophy_Root", None)
    tr_root.location = (tr_x, tr_y, shelf_top)
    tr_root.rotation_euler = (0.0, 0.0, tr_yaw)
    link_obj(tr_root)

    tr_base = create_box(
        "Shelf_Trophy_Base",
        (0.074, 0.036, 0.013),
        loc=(0.0, 0.0, 0.0065),
        bevel=0.002,
        mat=mats["brushed_brass"],
    )
    tr_base.parent = tr_root
    tr_prism = create_box(
        "Shelf_Trophy",
        (0.064, 0.016, 0.088),
        loc=(0.0, 0.001, 0.057),
        bevel=0.0025,
        mat=mats["trophy_glass"],
    )
    tr_prism.parent = tr_root
    tr_face = create_screen_quad(
        "Shelf_Trophy_Face",
        width=0.056,
        height=0.078,
        mat=mats["poster_placeholder"],
    )
    tr_face.location = (0.0, -0.0076, 0.057)
    tr_face.parent = tr_root
    tr_accent = create_box(
        "Shelf_Trophy_Accent",
        (0.056, 0.004, 0.0035),
        loc=(0.0, -0.009, 0.0145),
        mat=mats["led_warm"],
    )
    tr_accent.parent = tr_root

    # 1D. Right: Sculpted Fluted Stone Planter + Trailing Botanical Pothos Vine
    pot_x, pot_y = 0.378, WALL_Y - 0.128
    bm_pot = bmesh.new()
    prof = [
        (0.036, 0.000),
        (0.046, 0.016),
        (0.051, 0.048),
        (0.050, 0.074),
        (0.046, 0.088),
        (0.041, 0.088),
        (0.040, 0.068),
    ]
    p_segs = 48
    rings = []
    for rad, pz in prof:
        ring = []
        for k in range(p_segs):
            ang = 2.0 * math.pi * k / p_segs
            flute = 0.0014 * math.cos(24.0 * ang) if 0.012 < pz < 0.072 else 0.0
            r_eff = rad + flute
            ring.append(bm_pot.verts.new((r_eff * math.cos(ang), r_eff * math.sin(ang), pz)))
        rings.append(ring)
    bm_pot.faces.new(list(reversed(rings[0])))
    for ri in range(len(rings) - 1):
        r0, r1 = rings[ri], rings[ri + 1]
        for k in range(p_segs):
            kn = (k + 1) % p_segs
            bm_pot.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
    bm_pot.faces.new(rings[-1])
    bm_pot.normal_update()
    mesh_pot = bpy.data.meshes.new("Shelf_Planter")
    bm_pot.to_mesh(mesh_pot)
    bm_pot.free()
    pot_obj = link_obj(bpy.data.objects.new("Shelf_Planter", mesh_pot))
    pot_obj.location = (pot_x, pot_y, shelf_top)
    pot_obj.data.materials.append(mats["ceramic_stone"])
    set_smooth(pot_obj, True)

    # Brushed brass collar band (cleanly seated above flute termination, zero overlap) + dark soil disc
    create_cylinder(
        "Shelf_Planter_Band",
        0.0492,
        0.0065,
        segments=36,
        loc=(pot_x, pot_y, shelf_top + 0.081),
        bevel=0.0012,
        mat=mats["brushed_brass"],
    )
    create_cylinder(
        "Shelf_Planter_Soil",
        0.041,
        0.006,
        segments=24,
        loc=(pot_x, pot_y, shelf_top + 0.074),
        mat=mats["plant_soil"],
    )

    # Trailing Pothos foliage pivoted cleanly at planter rim for organic rustle/sway animation
    plant_pivot = (pot_x, pot_y, shelf_top + 0.078)
    leaf_dark_parts = []
    leaf_light_parts = []
    stem_parts = []

    # Crown leaves radiating around the pot top
    crown_specs = [
        # (dx, dy, dz, yaw_deg, pitch_deg, roll_deg, length, width, is_light)
        (-0.015, -0.025, 0.025, -26, 22, 8, 0.068, 0.044, True),
        (0.016, -0.028, 0.022, 24, 18, -10, 0.066, 0.042, False),
        (0.000, -0.018, 0.044, 4, 34, 4, 0.062, 0.040, True),
        (-0.032, -0.006, 0.034, -68, 28, 12, 0.064, 0.042, False),
        (0.034, -0.004, 0.032, 66, 26, -12, 0.064, 0.041, True),
        (-0.024, 0.018, 0.052, -128, 38, 8, 0.058, 0.038, False),
        (0.024, 0.018, 0.050, 124, 36, -8, 0.058, 0.038, True),
        (0.000, 0.010, 0.062, 168, 44, 0, 0.054, 0.036, False),
        (-0.012, -0.010, 0.058, -18, 46, 6, 0.054, 0.036, True),
        (0.014, -0.012, 0.056, 20, 42, -6, 0.052, 0.035, False),
    ]
    for idx, (dx, dy, dz, yaw_d, pitch_d, roll_d, llen, lwid, is_light) in enumerate(crown_specs):
        # Short arching stem from pot center to leaf base
        slen = math.hypot(dx, dy, dz)
        if slen > 0.005:
            mid = (dx * 0.5, dy * 0.5, dz * 0.5)
            v_dir = Vector((dx, dy, dz)).normalized()
            quat = Vector((0, 0, 1)).rotation_difference(v_dir)
            stem_parts.append(
                create_cylinder(
                    f"_pstem_c_{idx}",
                    0.0020,
                    slen,
                    segments=6,
                    loc=mid,
                    rot=quat.to_euler(),
                    mat=mats["plant_stem"],
                )
            )
        leaf = create_botanical_leaf(
            f"_pleaf_c_{idx}",
            llen,
            lwid,
            loc=(dx, dy, dz),
            rot=(math.radians(pitch_d), math.radians(roll_d), math.radians(yaw_d)),
            mat=mats["plant_leaf_light"] if is_light else mats["plant_leaf_dark"],
        )
        if is_light:
            leaf_light_parts.append(leaf)
        else:
            leaf_dark_parts.append(leaf)

    # 3 Graceful Trailing Vines draping organically over pot rim and front shelf edge (well above monitors: Z >= 0.745)
    vine_paths = [
        # Left-front cascading vine
        [
            (-0.012, -0.012, 0.006),
            (-0.024, -0.044, 0.020),
            (-0.034, -0.072, -0.008),
            (-0.044, -0.098, -0.058),
            (-0.052, -0.106, -0.118),
            (-0.046, -0.108, -0.172),
            (-0.050, -0.106, -0.215),
        ],
        # Center-front cascading vine
        [
            (0.002, -0.014, 0.006),
            (0.006, -0.048, 0.018),
            (0.008, -0.078, -0.014),
            (0.002, -0.104, -0.068),
            (-0.006, -0.110, -0.132),
            (0.004, -0.108, -0.188),
        ],
        # Right-front shorter cascading vine
        [
            (0.016, -0.012, 0.008),
            (0.032, -0.044, 0.020),
            (0.048, -0.068, -0.008),
            (0.062, -0.096, -0.052),
            (0.068, -0.102, -0.108),
            (0.062, -0.100, -0.155),
        ],
    ]
    for vi, pts in enumerate(vine_paths):
        for si in range(len(pts) - 1):
            p0 = Vector(pts[si])
            p1 = Vector(pts[si + 1])
            seg_v = p1 - p0
            seg_l = seg_v.length
            mid = (p0 + p1) * 0.5
            quat = Vector((0, 0, 1)).rotation_difference(seg_v.normalized())
            stem_parts.append(
                create_cylinder(
                    f"_pstem_v{vi}_{si}",
                    0.0019,
                    seg_l + 0.003,
                    segments=6,
                    loc=mid,
                    rot=quat.to_euler(),
                    mat=mats["plant_stem"],
                )
            )
            if si >= 1:
                side_sign = -1 if (si + vi) % 2 == 0 else 1
                scale_t = max(0.68, 1.0 - si * 0.07)
                is_light = (si + vi) % 2 == 0
                leaf = create_botanical_leaf(
                    f"_pleaf_v{vi}_{si}",
                    0.056 * scale_t,
                    0.038 * scale_t,
                    loc=(p1.x + side_sign * 0.006, p1.y - 0.004, p1.z + 0.006),
                    rot=(
                        math.radians(-42 - si * 4),
                        math.radians(side_sign * 22),
                        math.radians(side_sign * 34),
                    ),
                    mat=mats["plant_leaf_light"] if is_light else mats["plant_leaf_dark"],
                )
                if is_light:
                    leaf_light_parts.append(leaf)
                else:
                    leaf_dark_parts.append(leaf)

    bpy.context.view_layer.update()
    plant_root = bpy.data.objects.new("Shelf_Plant_Root", None)
    plant_root.location = plant_pivot
    link_obj(plant_root)

    stems_obj = join_objects_at_pivot(stem_parts, "Shelf_Plant_Stems", (0, 0, 0), mat=mats["plant_stem"], smooth=True)
    stems_obj.parent = plant_root
    leaves_d_obj = join_objects_at_pivot(leaf_dark_parts, "Shelf_Plant_Leaves_Dark", (0, 0, 0), mat=mats["plant_leaf_dark"], smooth=True)
    leaves_d_obj.parent = plant_root
    leaves_l_obj = join_objects_at_pivot(leaf_light_parts, "Shelf_Plant_Leaves_Light", (0, 0, 0), mat=mats["plant_leaf_light"], smooth=True)
    leaves_l_obj.parent = plant_root

    # -----------------------------------------------------------------------
    # 2. LEFT WALL: ARCHITECTURAL PEGBOARD + STUDIO HEADPHONES + ESPORTS GAMEPAD
    # -----------------------------------------------------------------------
    peg_x, peg_y, peg_z = -0.835, slat_front_y - 0.018, 0.915
    peg_w, peg_h, peg_d = 0.430, 0.350, 0.012

    # Main perforated charcoal pegboard panel
    create_box(
        "Wall_Pegboard",
        (peg_w, peg_d, peg_h),
        loc=(peg_x, peg_y, peg_z),
        bevel=0.003,
        bevel_segs=2,
        mat=mats["pegboard_panel"],
    )

    # Standoff mounting spacers + thin satin titanium perimeter frame + slim overhead micro-bar
    peg_frame_parts = []
    for sx in (-peg_w * 0.43, peg_w * 0.43):
        for sz in (-peg_h * 0.42, peg_h * 0.42):
            peg_frame_parts.append(
                create_cylinder(
                    f"_peg_mount_{sx:.2f}_{sz:.2f}",
                    0.007,
                    0.020,
                    segments=14,
                    loc=(peg_x + sx, slat_front_y - 0.008, peg_z + sz),
                    rot=(math.radians(90), 0.0, 0.0),
                    mat=mats["satin_titanium"],
                )
            )
    # Slim outer frame rails around pegboard
    peg_frame_parts.append(create_box("_peg_ft", (peg_w + 0.008, 0.015, 0.005), loc=(peg_x, peg_y - 0.001, peg_z + peg_h * 0.5 + 0.002), mat=mats["satin_titanium"]))
    peg_frame_parts.append(create_box("_peg_fb", (peg_w + 0.008, 0.015, 0.005), loc=(peg_x, peg_y - 0.001, peg_z - peg_h * 0.5 - 0.002), mat=mats["satin_titanium"]))
    peg_frame_parts.append(create_box("_peg_fl", (0.005, 0.015, peg_h + 0.008), loc=(peg_x - peg_w * 0.5 - 0.002, peg_y - 0.001, peg_z), mat=mats["satin_titanium"]))
    peg_frame_parts.append(create_box("_peg_fr", (0.005, 0.015, peg_h + 0.008), loc=(peg_x + peg_w * 0.5 + 0.002, peg_y - 0.001, peg_z), mat=mats["satin_titanium"]))
    # Peg hooks for headphones, controller, coiled cable, and small top-right shelf ledge
    peg_frame_parts.append(create_box("_peg_hook_hp", (0.014, 0.044, 0.006), loc=(-0.935, peg_y - 0.026, 1.005), bevel=0.001, mat=mats["satin_titanium"]))
    peg_frame_parts.append(create_box("_peg_hook_gp_l", (0.008, 0.036, 0.006), loc=(-0.768, peg_y - 0.022, 0.822), bevel=0.001, mat=mats["satin_titanium"]))
    peg_frame_parts.append(create_box("_peg_hook_gp_r", (0.008, 0.036, 0.006), loc=(-0.692, peg_y - 0.022, 0.822), bevel=0.001, mat=mats["satin_titanium"]))
    peg_frame_parts.append(create_box("_peg_tray", (0.145, 0.044, 0.007), loc=(-0.730, peg_y - 0.026, 0.968), bevel=0.0015, mat=mats["matte_metal"]))
    peg_frame_parts.append(create_box("_peg_tray_lip", (0.145, 0.005, 0.016), loc=(-0.730, peg_y - 0.047, 0.973), bevel=0.001, mat=mats["matte_metal"]))
    bpy.context.view_layer.update()
    join_objects(peg_frame_parts, "Wall_Pegboard_Hardware", mat=mats["satin_titanium"], smooth=False)

    # Subtle micro-accent warm LED bar tucked along top underside lip of pegboard
    create_box(
        "Pegboard_Top_LED",
        (peg_w - 0.04, 0.006, 0.004),
        loc=(peg_x, peg_y - 0.009, peg_z + peg_h * 0.5 - 0.004),
        mat=mats["led_warm"],
    )

    # 2A. Hanging Studio Over-Ear Headphones (pivoted at hook contact point for natural sway)
    hp_pivot = (-0.935, peg_y - 0.040, 1.002)
    hp_root = bpy.data.objects.new("Pegboard_Headphones_Root", None)
    hp_root.location = hp_pivot
    link_obj(hp_root)

    hp_body_parts = []
    hp_metal_parts = []
    hp_led_parts = []
    # Smooth arched headband (9 segments from -78 deg to +78 deg)
    arch_r = 0.068
    arch_cz = -0.066
    for ai in range(9):
        a0 = math.radians(-78 + ai * (156.0 / 9.0))
        a1 = math.radians(-78 + (ai + 1) * (156.0 / 9.0))
        am = (a0 + a1) * 0.5
        seg_w = arch_r * (a1 - a0) + 0.004
        hx = math.sin(am) * arch_r
        hz = arch_cz + math.cos(am) * arch_r
        hp_body_parts.append(
            create_box(
                f"_hp_band_{ai}",
                (seg_w, 0.024, 0.011),
                loc=(hx, 0.0, hz),
                rot=(0.0, am, 0.0),
                bevel=0.0025,
                mat=mats["leather_pad"],
            )
        )
    # Brushed titanium adjustment sliders + swiveled studio earcups (0-deg aligned along rotated cup normal!)
    for side in (-1, 1):
        cx = side * 0.064
        cz = -0.118
        hp_metal_parts.append(
            create_box(
                f"_hp_yoke_{side}",
                (0.007, 0.012, 0.044),
                loc=(side * 0.068, 0.0, -0.088),
                rot=(0.0, math.radians(-side * 8), 0.0),
                bevel=0.001,
                mat=mats["satin_titanium"],
            )
        )
        # Under Blender XYZ Euler Rz(side*42) @ Rx(90), local +Z maps exactly to (side*sin(42), -cos(42), 0)
        swivel = math.radians(42)
        nx = side * math.sin(swivel)
        ny = -math.cos(swivel)
        cup_rot = (math.radians(90), 0.0, math.radians(side * 42))
        hp_metal_parts.append(
            create_cylinder(
                f"_hp_cup_{side}",
                0.036,
                0.022,
                segments=28,
                loc=(cx, -0.004, cz),
                rot=cup_rot,
                bevel=0.004,
                mat=mats["satin_titanium"],
            )
        )
        hp_body_parts.append(
            create_cylinder(
                f"_hp_pad_{side}",
                0.039,
                0.015,
                segments=28,
                loc=(cx - nx * 0.014, -0.004 - ny * 0.014, cz),
                rot=cup_rot,
                bevel=0.004,
                mat=mats["leather_pad"],
            )
        )
        # Machined outer metallic ring + luminous status ring centered cleanly on outer earcup face
        hp_metal_parts.append(
            create_cylinder(
                f"_hp_ring_{side}",
                0.028,
                0.004,
                segments=28,
                loc=(cx + nx * 0.0115, -0.004 + ny * 0.0115, cz),
                rot=cup_rot,
                bevel=0.001,
                mat=mats["satin_titanium"],
            )
        )
        hp_led_parts.append(
            create_cylinder(
                f"_hp_led_{side}",
                0.017,
                0.0032,
                segments=24,
                loc=(cx + nx * 0.0135, -0.004 + ny * 0.0135, cz),
                rot=cup_rot,
                mat=mats["led_emerald"],
            )
        )

    bpy.context.view_layer.update()
    hp_body = join_objects_at_pivot(hp_body_parts, "Pegboard_Headphones", (0, 0, 0), mat=mats["leather_pad"], smooth=True)
    hp_body.parent = hp_root
    hp_metal = join_objects_at_pivot(hp_metal_parts, "Pegboard_Headphones_Trim", (0, 0, 0), mat=mats["satin_titanium"], smooth=True)
    hp_metal.parent = hp_root
    hp_led = join_objects_at_pivot(hp_led_parts, "Pegboard_Headphones_LED", (0, 0, 0), mat=mats["led_emerald"], smooth=True)
    hp_led.parent = hp_root

    # 2B. Hanging Compact Esports Gamepad (multi-material separated: body, brushed titanium trim, cyan & emerald accents!)
    gp_pivot = (-0.730, peg_y - 0.028, 0.858)
    gp_root = bpy.data.objects.new("Pegboard_Gamepad_Root", None)
    gp_root.location = gp_pivot
    gp_root.rotation_euler = (math.radians(-8), 0.0, 0.0)
    link_obj(gp_root)

    gp_body_parts = [
        create_box("_gp_mid", (0.102, 0.026, 0.056), loc=(0.0, 0.0, 0.004), bevel=0.008, bevel_segs=2, mat=mats["gamepad_body"]),
        create_box("_gp_gl", (0.036, 0.028, 0.072), loc=(-0.052, 0.002, -0.016), rot=(0.0, math.radians(-18), 0.0), bevel=0.010, bevel_segs=2, mat=mats["gamepad_body"]),
        create_box("_gp_gr", (0.036, 0.028, 0.072), loc=(0.052, 0.002, -0.016), rot=(0.0, math.radians(18), 0.0), bevel=0.010, bevel_segs=2, mat=mats["gamepad_body"]),
    ]
    gp_trim_parts = [
        # Twin concave thumbsticks + crisp brushed titanium D-pad & shoulder bumpers
        create_cylinder("_gp_st_l", 0.0105, 0.014, segments=18, loc=(-0.024, -0.017, -0.004), rot=(math.radians(90), 0.0, 0.0), bevel=0.002, mat=mats["satin_titanium"]),
        create_cylinder("_gp_st_r", 0.0105, 0.014, segments=18, loc=(0.024, -0.017, -0.004), rot=(math.radians(90), 0.0, 0.0), bevel=0.002, mat=mats["satin_titanium"]),
        create_box("_gp_dpad_h", (0.020, 0.007, 0.006), loc=(-0.038, -0.015, 0.015), bevel=0.001, mat=mats["satin_titanium"]),
        create_box("_gp_dpad_v", (0.006, 0.007, 0.020), loc=(-0.038, -0.015, 0.015), bevel=0.001, mat=mats["satin_titanium"]),
        create_box("_gp_sh_l", (0.026, 0.014, 0.006), loc=(-0.036, -0.002, 0.033), bevel=0.0015, mat=mats["satin_titanium"]),
        create_box("_gp_sh_r", (0.026, 0.014, 0.006), loc=(0.036, -0.002, 0.033), bevel=0.0015, mat=mats["satin_titanium"]),
    ]
    gp_cyan_parts = [
        create_cylinder("_gp_btn_d", 0.0040, 0.006, segments=12, loc=(0.038, -0.015, 0.006), rot=(math.radians(90), 0.0, 0.0), mat=mats["led_cyan"]),
        create_cylinder("_gp_btn_l", 0.0040, 0.006, segments=12, loc=(0.029, -0.015, 0.015), rot=(math.radians(90), 0.0, 0.0), mat=mats["led_cyan"]),
        create_box("_gp_ledbar", (0.034, 0.005, 0.004), loc=(0.0, -0.013, 0.026), mat=mats["led_cyan"]),
    ]
    gp_emerald_parts = [
        create_cylinder("_gp_btn_u", 0.0040, 0.006, segments=12, loc=(0.038, -0.015, 0.024), rot=(math.radians(90), 0.0, 0.0), mat=mats["led_emerald"]),
        create_cylinder("_gp_btn_r", 0.0040, 0.006, segments=12, loc=(0.047, -0.015, 0.015), rot=(math.radians(90), 0.0, 0.0), mat=mats["led_emerald"]),
    ]
    bpy.context.view_layer.update()
    gp_body = join_objects_at_pivot(gp_body_parts, "Pegboard_Gamepad", (0, 0, 0), mat=mats["gamepad_body"], smooth=True)
    gp_body.parent = gp_root
    gp_trim = join_objects_at_pivot(gp_trim_parts, "Pegboard_Gamepad_Trim", (0, 0, 0), mat=mats["satin_titanium"], smooth=True)
    gp_trim.parent = gp_root
    gp_led = join_objects_at_pivot(gp_cyan_parts, "Pegboard_Gamepad_LED", (0, 0, 0), mat=mats["led_cyan"], smooth=True)
    gp_led.parent = gp_root
    gp_led_em = join_objects_at_pivot(gp_emerald_parts, "Pegboard_Gamepad_LED_Emerald", (0, 0, 0), mat=mats["led_emerald"], smooth=True)
    gp_led_em.parent = gp_root

    # 2C. Printed Technical Spec Cards on Top-Right Pegboard Tray (textured schematic cards for macro realism)
    create_box(
        "Pegboard_SpecCard_Back",
        (0.056, 0.004, 0.072),
        loc=(-0.752, peg_y - 0.022, 1.007),
        rot=(math.radians(-6), 0.0, math.radians(-5)),
        bevel=0.001,
        mat=mats["spec_card_print"],
    )
    create_box(
        "Pegboard_SpecCard_Front",
        (0.048, 0.004, 0.058),
        loc=(-0.706, peg_y - 0.030, 1.000),
        rot=(math.radians(-8), 0.0, math.radians(6)),
        bevel=0.001,
        mat=mats["spec_card_print"],
    )

    # -----------------------------------------------------------------------
    # 3. RIGHT WALL: DUAL MUSEUM-FRAMED POSTERS + CANTILEVERED PICTURE LIGHTS
    # -----------------------------------------------------------------------
    frame_w, frame_h, frame_d = 0.268, 0.348, 0.022
    rail_w = 0.013
    poster_w, poster_h = 0.214, 0.294
    frame_y = slat_front_y - frame_d * 0.5 - 0.001
    frame_z = 0.855

    for side_label, fx in [("Left", 0.768), ("Right", 1.084)]:
        # Outer anodized matte-black gallery frame rails + recessed dark back
        fr_parts = [
            create_box(f"_fr_{side_label}_t", (frame_w, frame_d, rail_w), loc=(fx, frame_y, frame_z + frame_h * 0.5 - rail_w * 0.5), bevel=0.0018, mat=mats["monitor_bezel"]),
            create_box(f"_fr_{side_label}_b", (frame_w, frame_d, rail_w), loc=(fx, frame_y, frame_z - frame_h * 0.5 + rail_w * 0.5), bevel=0.0018, mat=mats["monitor_bezel"]),
            create_box(f"_fr_{side_label}_l", (rail_w, frame_d, frame_h - rail_w * 2), loc=(fx - frame_w * 0.5 + rail_w * 0.5, frame_y, frame_z), bevel=0.0018, mat=mats["monitor_bezel"]),
            create_box(f"_fr_{side_label}_r", (rail_w, frame_d, frame_h - rail_w * 2), loc=(fx + frame_w * 0.5 - rail_w * 0.5, frame_y, frame_z), bevel=0.0018, mat=mats["monitor_bezel"]),
            create_box(f"_fr_{side_label}_back", (frame_w - 0.006, 0.004, frame_h - 0.006), loc=(fx, slat_front_y - 0.003, frame_z), mat=mats["pc_interior"]),
        ]
        bpy.context.view_layer.update()
        join_objects(fr_parts, f"Wall_Frame_{side_label}", mat=mats["monitor_bezel"], smooth=False)

        # Warm off-white gallery passe-partout museum mat border inside frame
        create_box(
            f"Wall_Mat_{side_label}",
            (frame_w - rail_w * 2, 0.003, frame_h - rail_w * 2),
            loc=(fx, frame_y + 0.003, frame_z),
            mat=mats["frame_mat_paper"],
        )

        # Crisp upright UV-mapped poster artwork quad (Three.js binds high-DPI CanvasTexture!)
        poster_quad = create_screen_quad(
            f"Wall_Poster_{side_label}",
            width=poster_w,
            height=poster_h,
            mat=mats["poster_placeholder"],
        )
        poster_quad.location = (fx, frame_y + 0.0005, frame_z)

        # Overhead cantilevered brushed-brass gallery picture light
        pl_z = frame_z + frame_h * 0.5 + 0.040
        pl_bar_y = slat_front_y - 0.095
        pl_parts = [
            # Wall mount rosette plate
            create_box(f"_pl_{side_label}_wall", (0.044, 0.010, 0.022), loc=(fx, slat_front_y - 0.005, pl_z - 0.006), bevel=0.002, mat=mats["brushed_brass"]),
            # Cantilevered arm reaching forward over frame
            create_cylinder(f"_pl_{side_label}_arm", 0.0045, 0.090, segments=12, loc=(fx, slat_front_y - 0.050, pl_z), rot=(math.radians(90), 0.0, 0.0), mat=mats["brushed_brass"]),
            # Slim tubular lamp shade housing
            create_cylinder(f"_pl_{side_label}_tube", 0.0095, 0.176, segments=20, loc=(fx, pl_bar_y, pl_z), rot=(0.0, math.radians(90), 0.0), bevel=0.002, mat=mats["brushed_brass"]),
        ]
        bpy.context.view_layer.update()
        join_objects(pl_parts, f"Wall_PicLight_{side_label}", mat=mats["brushed_brass"], smooth=True)

        create_box(
            f"Wall_PicLight_LED_{side_label}",
            (0.158, 0.008, 0.004),
            loc=(fx, pl_bar_y + 0.002, pl_z - 0.009),
            mat=mats["led_warm"],
        )


def build_single_monitor(prefix, screen_w, screen_h, pos, yaw, mats, screen_mat):
    """Builds a thin-bezel monitor housing + recessed UV-mapped screen quad facing -Y."""
    root = bpy.data.objects.new(f"{prefix}_Root", None)
    root.location = pos
    root.rotation_euler = (0.0, 0.0, yaw)
    link_obj(root)

    bezel_side = 0.008
    bezel_top = 0.008
    bezel_bot = 0.015
    body_w = screen_w + bezel_side * 2
    body_h = screen_h + bezel_top + bezel_bot
    body_d = 0.020
    z_shift = (bezel_top - bezel_bot) * 0.5

    # Main thin matte-black chassis back housing
    frame = create_box(
        f"{prefix}_Frame",
        (body_w, body_d, body_h),
        loc=(0.0, body_d * 0.5 + 0.001, z_shift),
        bevel=0.0025,
        bevel_segs=2,
        mat=mats["monitor_bezel"],
    )
    frame.parent = root

    # Subtle rear VESA mounting hub block
    hub = create_box(
        f"{prefix}_VesaHub",
        (0.11, 0.018, 0.11),
        loc=(0.0, body_d + 0.009, 0.0),
        bevel=0.002,
        bevel_segs=1,
        mat=mats["matte_metal"],
    )
    hub.parent = root

    # Active screen quad (exact 0..1 upright UVs, positioned cleanly in front of frame face)
    screen = create_screen_quad(f"Screen_{prefix}", screen_w, screen_h, mat=screen_mat)
    screen.location = (0.0, -0.0005, 0.0)
    screen.parent = root
    return root


def build_monitors_and_vesa(mats):
    build_single_monitor("Center", MON_C_W, MON_C_H, MON_C_POS, 0.0, mats, mats["screen_center"])
    build_single_monitor("Left", MON_L_W, MON_L_H, MON_L_POS, MON_L_YAW, mats, mats["screen_left"])
    build_single_monitor("Right", MON_R_W, MON_R_H, MON_R_POS, MON_R_YAW, mats, mats["screen_right"])

    # Canonical Single Center Matte-Black VESA Column + Rear Articulating Arms (Scene 01 + Scene 02)
    pole_y = 0.345
    create_cylinder(
        "VESA_Center_Pole",
        radius=0.020,
        depth=0.45,
        segments=24,
        loc=(0.0, pole_y, 0.225),
        bevel=0.002,
        mat=mats["matte_metal"],
    )
    create_cylinder(
        "VESA_Base_Collar",
        radius=0.052,
        depth=0.012,
        segments=28,
        loc=(0.0, pole_y, 0.006),
        bevel=0.002,
        mat=mats["matte_metal"],
    )
    # Center VESA bracket connecting pole to center monitor rear hub
    create_box("VESA_Arm_Center", (0.06, 0.06, 0.055), loc=(0.0, 0.32, 0.405), bevel=0.002, mat=mats["matte_metal"])

    # Rear cantilevered articulating arm reaching Left 24" vertical monitor
    arm_l_parts = [
        create_box("_arm_l1", (0.34, 0.022, 0.026), loc=(-0.18, pole_y, 0.405), bevel=0.002, mat=mats["matte_metal"]),
        create_box(
            "_arm_l2",
            (0.24, 0.022, 0.026),
            loc=(-0.44, 0.305, 0.410),
            rot=(0.0, 0.0, math.radians(24)),
            bevel=0.002,
            mat=mats["matte_metal"],
        ),
    ]
    # Rear cantilevered articulating arm reaching Right 27" monitor
    arm_r_parts = [
        create_box("_arm_r1", (0.36, 0.022, 0.026), loc=(0.19, pole_y, 0.390), bevel=0.002, mat=mats["matte_metal"]),
        create_box(
            "_arm_r2",
            (0.36, 0.022, 0.026),
            loc=(0.51, 0.295, 0.382),
            rot=(0.0, 0.0, math.radians(-22)),
            bevel=0.002,
            mat=mats["matte_metal"],
        ),
    ]
    bpy.context.view_layer.update()
    join_objects(arm_l_parts + arm_r_parts, "VESA_Arms", mat=mats["matte_metal"])


def build_stealth_pc_tower(mats):
    """Canonical Scene 05 matte-black stealth PC tower with smoked glass on left (-X) and perforated front (-Y)."""
    root = bpy.data.objects.new("PC_Tower_Root", None)
    root.location = (PC_X, PC_Y, 0.0)
    link_obj(root)

    z0 = PC_FEET_H
    t = 0.014  # outer shell wall thickness
    hw, hd = PC_W * 0.5, PC_D * 0.5

    # 4 matte-black rubber feet
    for fx in (-hw + 0.028, hw - 0.028):
        for fy in (-hd + 0.038, hd - 0.038):
            f = create_cylinder(f"_pc_foot_{fx:.2f}_{fy:.2f}", 0.016, PC_FEET_H, segments=16, loc=(fx, fy, PC_FEET_H * 0.5), mat=mats["matte_metal"])
            f.parent = root

    # Outer chassis panels: top, bottom, right solid panel (+X), rear panel (+Y), left bezel strips around glass
    shell_parts = [
        create_box("_pc_bot", (PC_W, PC_D, t), loc=(0, 0, z0 + t * 0.5), bevel=0.002, mat=mats["pc_chassis"]),
        create_box("_pc_top", (PC_W, PC_D, t), loc=(0, 0, z0 + PC_H - t * 0.5), bevel=0.002, mat=mats["pc_chassis"]),
        create_box("_pc_right", (t, PC_D, PC_H), loc=(hw - t * 0.5, 0, z0 + PC_H * 0.5), bevel=0.002, mat=mats["pc_chassis"]),
        create_box("_pc_rear", (PC_W, t, PC_H), loc=(0, hd - t * 0.5, z0 + PC_H * 0.5), bevel=0.002, mat=mats["pc_chassis"]),
        # Left glass perimeter rails (matte black steel frame)
        create_box("_pc_l_front", (t, 0.022, PC_H), loc=(-hw + t * 0.5, -hd + 0.011, z0 + PC_H * 0.5), bevel=0.0015, mat=mats["pc_chassis"]),
        create_box("_pc_l_rear", (t, 0.022, PC_H), loc=(-hw + t * 0.5, hd - 0.011, z0 + PC_H * 0.5), bevel=0.0015, mat=mats["pc_chassis"]),
        create_box("_pc_l_top", (t, PC_D, 0.024), loc=(-hw + t * 0.5, 0, z0 + PC_H - 0.012), bevel=0.0015, mat=mats["pc_chassis"]),
        # PSU shroud (solid lower compartment visible through glass)
        create_box("_pc_psu_shroud", (PC_W - t * 2, PC_D - t * 2, 0.095), loc=(0, 0, z0 + t + 0.0475), bevel=0.002, mat=mats["pc_interior"]),
        # Motherboard tray & dark PCB
        create_box("_pc_mobo", (0.008, 0.30, 0.27), loc=(hw - 0.030, 0.02, z0 + 0.255), mat=mats["pc_interior"]),
        # Rear exhaust fan frame (wide X, thin Y against rear wall)
        create_box("_pc_rear_fan", (0.11, 0.020, 0.11), loc=(0.01, hd - 0.025, z0 + 0.295), bevel=0.002, mat=mats["pc_interior"]),
        # Top twin exhaust fan frames
        create_box("_pc_top_fan1", (0.11, 0.11, 0.014), loc=(0.01, -0.06, z0 + PC_H - 0.021), bevel=0.002, mat=mats["pc_interior"]),
        create_box("_pc_top_fan2", (0.11, 0.11, 0.014), loc=(0.01, 0.07, z0 + PC_H - 0.021), bevel=0.002, mat=mats["pc_interior"]),
    ]
    bpy.context.view_layer.update()
    chassis = join_objects(shell_parts, "PC_Chassis", mat=mats["pc_chassis"])
    chassis.parent = root

    # Perforated Obsidian Mesh Front Panel (dedicated textured front panel facing -Y)
    front_mesh = create_box(
        "PC_Mesh_Front",
        (PC_W - 0.002, 0.014, PC_H - 0.002),
        loc=(0.0, -hd + 0.007, z0 + PC_H * 0.5),
        bevel=0.0025,
        bevel_segs=2,
        mat=mats["pc_mesh"],
    )
    front_mesh.parent = root

    # Stealth Dual-Tower Matte-Black Air Cooler (Scene 05 hero silhouette!)
    cooler_parts = []
    # Two vertical fin stacks separated by center gap
    for ty in (-0.012, 0.072):
        # Core heatsink block + 16 distinct fin plates for razor-sharp macro shadow lines
        cooler_parts.append(create_box(f"_clr_core_{ty:.3f}", (0.118, 0.036, 0.128), loc=(0.005, ty, z0 + 0.285), bevel=0.001, mat=mats["pc_metal"]))
        for fi in range(13):
            fz = z0 + 0.224 + fi * 0.0102
            cooler_parts.append(create_box(f"_fin_{ty:.2f}_{fi}", (0.126, 0.044, 0.0026), loc=(0.005, ty, fz), mat=mats["pc_metal"]))
        # Top cap plate + 4 heatpipe tips protruding subtly on the left side facing glass
        cooler_parts.append(create_box(f"_cap_{ty:.2f}", (0.005, 0.044, 0.132), loc=(-0.059, ty, z0 + 0.285), bevel=0.001, mat=mats["pc_chassis"]))
        for hz in (-0.042, -0.014, 0.014, 0.042):
            cooler_parts.append(
                create_cylinder(
                    f"_hp_{ty:.2f}_{hz:.2f}",
                    0.0032,
                    0.010,
                    segments=10,
                    loc=(-0.062, ty, z0 + 0.285 + hz),
                    rot=(0.0, math.radians(90), 0.0),
                    mat=mats["pc_metal"],
                )
            )
    # Front matte-black 120mm circular fan mounted on front face of dual-tower cooler (facing -Y)
    fan_y = -0.048
    fan_z = z0 + 0.285
    # Outer square mounting frame rails + recessed circular shroud (static; blades are a separate rotor!)
    cooler_parts.append(create_box("_clr_fan_top", (0.118, 0.024, 0.012), loc=(0.005, fan_y, fan_z + 0.053), bevel=0.002, mat=mats["pc_interior"]))
    cooler_parts.append(create_box("_clr_fan_bot", (0.118, 0.024, 0.012), loc=(0.005, fan_y, fan_z - 0.053), bevel=0.002, mat=mats["pc_interior"]))
    cooler_parts.append(create_box("_clr_fan_l", (0.012, 0.024, 0.118), loc=(-0.048, fan_y, fan_z), bevel=0.002, mat=mats["pc_interior"]))
    cooler_parts.append(create_box("_clr_fan_r", (0.012, 0.024, 0.118), loc=(0.058, fan_y, fan_z), bevel=0.002, mat=mats["pc_interior"]))
    # 4 vertical matte-black RAM sticks in front of cooler
    for ri in range(4):
        cooler_parts.append(
            create_box(f"_ram_{ri}", (0.036, 0.007, 0.118), loc=(0.055, -0.088 - ri * 0.012, z0 + 0.282), bevel=0.001, mat=mats["pc_metal"])
        )
    bpy.context.view_layer.update()
    cooler = join_objects(cooler_parts, "PC_Cooler_Assembly", mat=mats["pc_metal"])
    cooler.parent = root

    # Independent rotatable fan rotors for live PC running animation (zero wobble pivots, clear of frames!)
    create_fan_rotor("PC_CPU_Fan_Rotor", 0.050, 7, "Y", (0.005, fan_y - 0.002, fan_z), mats, parent=root)
    create_fan_rotor("PC_Rear_Fan_Rotor", 0.046, 7, "Y", (0.01, hd - 0.041, z0 + 0.295), mats, parent=root)
    create_fan_rotor("PC_Top_Fan_Rotor_0", 0.046, 7, "Z", (0.01, -0.06, z0 + PC_H - 0.036), mats, parent=root)
    create_fan_rotor("PC_Top_Fan_Rotor_1", 0.046, 7, "Z", (0.01, 0.07, z0 + PC_H - 0.036), mats, parent=root)

    # Subtle top-front power status hairline LED on PC chassis bezel
    pwr_led = create_box(
        "PC_Power_LED",
        (0.018, 0.003, 0.003),
        loc=(-hw + 0.032, -hd + 0.003, z0 + PC_H - 0.007),
        mat=mats["led_emerald"],
    )
    pwr_led.parent = root

    # Horizontal Matte-Black Industrial GPU Shroud (exact Scene 05 geometry)
    gpu_z = z0 + 0.168
    gpu_len = 0.295
    gpu_h = 0.050
    gpu_w = 0.125
    gpu = create_box(
        "PC_GPU",
        (gpu_w, gpu_len, gpu_h),
        loc=(0.006, 0.005, gpu_z),
        bevel=0.003,
        bevel_segs=2,
        mat=mats["pc_gpu"],
    )
    gpu.parent = root

    # ONE Razor-Thin Horizontal Emerald #10B981 GPU LED Bar (strictly anti-RGB!)
    gpu_led = create_box(
        "PC_GPU_LED",
        (0.004, 0.175, 0.0045),
        loc=(-0.058, 0.018, gpu_z - 0.013),
        mat=mats["led_emerald"],
    )
    gpu_led.parent = root

    # Two tiny subtle cyan status dots on the GPU front-left edge (Scene 05 detail)
    for idx, dy in enumerate((-0.098, -0.114)):
        dot = create_box(
            f"PC_GPU_Dot_{idx}",
            (0.004, 0.0045, 0.0045),
            loc=(-0.058, dy, gpu_z + 0.002 - idx * 0.014),
            mat=mats["led_cyan"],
        )
        dot.parent = root

    # Smooth curved combed parallel black braided GPU power cables sweeping cleanly into PSU shroud
    cable_parts = []
    arc_pts = [
        (-0.048, gpu_z + 0.003),
        (-0.061, gpu_z - 0.002),
        (-0.067, gpu_z - 0.016),
        (-0.066, gpu_z - 0.038),
        (-0.060, z0 + 0.118),
        (-0.048, z0 + 0.104),
    ]
    for ci in range(6):
        cy_off = -0.020 + ci * 0.0062
        for si in range(len(arc_pts) - 1):
            x0, z_a = arc_pts[si]
            x1, z_b = arc_pts[si + 1]
            dx, dz = x1 - x0, z_b - z_a
            seg_len = math.hypot(dx, dz) + 0.002
            mid_x, mid_z = (x0 + x1) * 0.5, (z_a + z_b) * 0.5
            pitch_y = math.atan2(dx, dz)
            cable_parts.append(
                create_cylinder(
                    f"_cab_{ci}_{si}",
                    0.0021,
                    seg_len,
                    segments=8,
                    loc=(mid_x, cy_off, mid_z),
                    rot=(0.0, pitch_y, 0.0),
                    mat=mats["cable_black"],
                )
            )
    # Two thin horizontal cable combs keeping the 6 strands architecturally aligned
    cable_parts.append(create_box("_cab_comb1", (0.007, 0.040, 0.0045), loc=(-0.066, -0.0045, gpu_z - 0.024), mat=mats["pc_chassis"]))
    cable_parts.append(create_box("_cab_comb2", (0.007, 0.040, 0.0045), loc=(-0.063, -0.0045, z0 + 0.125), mat=mats["pc_chassis"]))
    # 24-pin motherboard combed cable loop on front-right of mobo
    for mi in range(7):
        cable_parts.append(
            create_cylinder(
                f"_m24_{mi}",
                0.0024,
                0.038,
                segments=8,
                loc=(0.052, -0.145, z0 + 0.250 + mi * 0.0065),
                rot=(0.0, math.radians(90), 0.0),
                mat=mats["cable_black"],
            )
        )
    bpy.context.view_layer.update()
    cables = join_objects(cable_parts, "PC_Cables", mat=mats["cable_black"], smooth=True)
    cables.parent = root

    # Smoked Tempered-Glass Left Side Panel (facing -X, single clean thin glass sheet)
    glass = create_box(
        "PC_Glass_Side",
        (0.0035, PC_D - 0.040, PC_H - 0.044),
        loc=(-hw + 0.004, 0.0, z0 + PC_H * 0.5),
        mat=mats["pc_glass"],
    )
    glass.parent = root


def build_desk_props(mats):
    # 1. Charcoal Wool Felt Desk Mat
    create_box(
        "Desk_Mat",
        (0.92, 0.36, 0.004),
        loc=(0.02, -0.185, 0.002),
        bevel=0.002,
        bevel_segs=2,
        mat=mats["felt_mat"],
    )

    # 2. 75% Matte-Black Mechanical Keyboard with EXACTLY TWO Emerald Keycaps (ESC + ENTER)
    kb_root = bpy.data.objects.new("Keyboard_Root", None)
    kb_root.location = (0.01, -0.185, 0.004)
    kb_root.rotation_euler = (math.radians(-5.5), 0.0, 0.0)  # Slight ergonomic typing tilt toward viewer
    link_obj(kb_root)

    kb_w, kb_d, kb_h = 0.326, 0.136, 0.019
    kb_case = create_box("Keyboard_Case", (kb_w, kb_d, kb_h), loc=(0, 0, kb_h * 0.5), bevel=0.003, bevel_segs=2, mat=mats["kb_case"])
    kb_case.parent = kb_root

    dark_keys = []
    emerald_keys = []
    # 75% compact 6-row layout (widths in key units u = 0.0192m)
    u = 0.0192
    rows = [
        # (y_offset_from_front, [(width_u, is_emerald), ...])
        (0.052, [(1.0, True)] + [(1.0, False)] * 15),  # Top row: ESC is emerald!
        (0.032, [(1.0, False)] * 13 + [(2.0, False), (1.0, False)]),  # Number row
        (0.012, [(1.5, False)] + [(1.0, False)] * 12 + [(1.5, False), (1.0, False)]),  # QWERTY
        (-0.008, [(1.75, False)] + [(1.0, False)] * 11 + [(2.25, True), (1.0, False)]),  # ASDF: ENTER is emerald!
        (-0.028, [(2.25, False)] + [(1.0, False)] * 10 + [(1.75, False), (1.0, False), (1.0, False)]),  # ZXCV
        (-0.048, [(1.25, False), (1.25, False), (1.25, False), (6.25, False), (1.0, False), (1.0, False), (1.0, False), (1.0, False), (1.0, False), (1.0, False)]),
    ]
    start_x = -0.153
    for ry, spec in rows:
        cursor = start_x
        for wu, is_em in spec:
            kw = wu * u - 0.0024
            kd = u - 0.0028
            kh = 0.0095
            kx = cursor + wu * u * 0.5
            kobj = create_box(
                f"_key_{ry:.3f}_{kx:.3f}",
                (kw, kd, kh),
                loc=(kx, ry, kb_h + kh * 0.42),
                bevel=0.0018,
                bevel_segs=1,
                mat=mats["keycap_emerald"] if is_em else mats["keycap_dark"],
            )
            if is_em:
                emerald_keys.append(kobj)
            else:
                dark_keys.append(kobj)
            cursor += wu * u

    bpy.context.view_layer.update()
    k_dark = join_objects(dark_keys, "Keyboard_Keys_Dark", mat=mats["keycap_dark"])
    k_dark.parent = kb_root
    k_em = join_objects(emerald_keys, "Keyboard_Keys_Emerald", mat=mats["keycap_emerald"])
    k_em.parent = kb_root

    # 3. Brushed Machined Aluminum Rotary Dial (left of keyboard on desk mat, centered for scroll-linked spin!)
    create_cylinder("Rotary_Dial_Base", 0.029, 0.007, segments=32, loc=(-0.275, -0.190, 0.0075), bevel=0.001, mat=mats["matte_metal"])
    dial_parts = [
        create_cylinder("_dial_drum", 0.0275, 0.022, segments=36, loc=(0.0, 0.0, 0.0), bevel=0.0025, mat=mats["brushed_aluminum"]),
        # Tactile recessed index mark on top rim so physical scroll rotation is visibly legible
        create_box("_dial_notch", (0.0032, 0.0085, 0.0024), loc=(0.0, -0.016, 0.0112), bevel=0.0006, mat=mats["matte_metal"]),
    ]
    bpy.context.view_layer.update()
    join_objects_at_pivot(dial_parts, "Rotary_Dial", (-0.275, -0.190, 0.020), mat=mats["brushed_aluminum"], smooth=True)

    # 4. Ergonomic Matte-Black Wireless Mouse (right of keyboard on desk mat)
    bm_m = bmesh.new()
    bmesh.ops.create_uvsphere(bm_m, u_segments=24, v_segments=14, radius=1.0)
    for v in bm_m.verts:
        # Flatten underside and sculpt sleek ergonomic mouse arch
        if v.co.z < 0:
            v.co.z = 0.0
        else:
            v.co.z = (v.co.z ** 0.85) * 0.036
        v.co.x *= 0.032 * (1.0 - 0.14 * max(0.0, v.co.y))
        v.co.y *= 0.060
    bm_m.normal_update()
    m_mesh = bpy.data.meshes.new("Wireless_Mouse")
    bm_m.to_mesh(m_mesh)
    bm_m.free()
    m_obj = link_obj(bpy.data.objects.new("Wireless_Mouse", m_mesh))
    m_obj.location = (0.315, -0.192, 0.004)
    m_obj.rotation_euler = (0.0, 0.0, math.radians(-8))
    m_obj.data.materials.append(mats["mouse_matte"])
    set_smooth(m_obj, True)

    # 5. Ribbed Vietnamese Iced Milk Coffee (Cà phê sữa đá — 64-seg smooth fluting + swirled espresso-milk gradient)
    cof_x, cof_y = -0.565, -0.155
    bm_g = bmesh.new()
    g_segs = 64
    g_rings = []
    for gz, gr_base in [(0.0, 0.033), (0.012, 0.0345), (0.055, 0.0375), (0.102, 0.040)]:
        ring = []
        for k in range(g_segs):
            ang = 2 * math.pi * k / g_segs
            flute = 0.0010 * math.cos(16 * ang) if gz > 0.01 else 0.0
            rad = gr_base + flute
            ring.append(bm_g.verts.new((rad * math.cos(ang), rad * math.sin(ang), gz)))
        g_rings.append(ring)
    bm_g.faces.new(list(reversed(g_rings[0])))
    for ri in range(len(g_rings) - 1):
        r0, r1 = g_rings[ri], g_rings[ri + 1]
        for k in range(g_segs):
            kn = (k + 1) % g_segs
            bm_g.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
    bm_g.normal_update()
    g_mesh = bpy.data.meshes.new("Coffee_Glass")
    bm_g.to_mesh(g_mesh)
    bm_g.free()
    g_obj = link_obj(bpy.data.objects.new("Coffee_Glass", g_mesh))
    g_obj.location = (cof_x, cof_y, 0.0)
    g_obj.data.materials.append(mats["coffee_glass"])
    set_smooth(g_obj, True)

    # Single UV-mapped liquid cylinder with espresso-to-caramel-milk swirl texture
    bm_liq = bmesh.new()
    l_segs = 32
    l_bot = [bm_liq.verts.new((0.0315 * math.cos(2 * math.pi * k / l_segs), 0.0315 * math.sin(2 * math.pi * k / l_segs), 0.012)) for k in range(l_segs)]
    l_top = [bm_liq.verts.new((0.0352 * math.cos(2 * math.pi * k / l_segs), 0.0352 * math.sin(2 * math.pi * k / l_segs), 0.084)) for k in range(l_segs)]
    bm_liq.faces.new(list(reversed(l_bot)))
    top_f = bm_liq.faces.new(l_top)
    side_faces = []
    for k in range(l_segs):
        kn = (k + 1) % l_segs
        side_faces.append((k, bm_liq.faces.new((l_bot[k], l_bot[kn], l_top[kn], l_top[k]))))
    bm_liq.normal_update()
    uv_l = bm_liq.loops.layers.uv.verify()
    for k, face in side_faces:
        u0 = k / l_segs
        u1 = (k + 1) / l_segs
        for loop in face.loops:
            is_top = loop.vert.co.z > 0.05
            is_next = loop.vert == l_bot[(k + 1) % l_segs] or loop.vert == l_top[(k + 1) % l_segs]
            loop[uv_l].uv = (u1 if is_next else u0, 0.98 if is_top else 0.02)
    for loop in top_f.loops:
        loop[uv_l].uv = (0.5, 0.96)
    l_mesh = bpy.data.meshes.new("Coffee_Liquid")
    bm_liq.to_mesh(l_mesh)
    bm_liq.free()
    l_obj = link_obj(bpy.data.objects.new("Coffee_Liquid", l_mesh))
    l_obj.location = (cof_x, cof_y, 0.0)
    l_obj.data.materials.append(mats["coffee_swirl"])
    set_smooth(l_obj, True)

    # Subtle submerged translucent ice cubes (centered around glass axis for smooth floating/bobbing pivot!)
    ice_cubes = []
    for ix, iy, iz, ir in [
        (-0.011, -0.005, 0.000, (0.2, 0.3, 0.5)),
        (0.011, 0.004, 0.002, (-0.3, 0.1, 1.1)),
        (-0.002, 0.012, -0.001, (0.4, -0.2, 0.8)),
        (0.005, -0.011, -0.002, (-0.2, 0.4, 2.0)),
    ]:
        ice_cubes.append(
            create_box(
                f"_ice_{ix:.3f}",
                (0.014, 0.014, 0.013),
                loc=(ix, iy, iz),
                rot=ir,
                bevel=0.003,
                bevel_segs=1,
                mat=mats["coffee_ice"],
            )
        )
    bpy.context.view_layer.update()
    join_objects_at_pivot(ice_cubes, "Coffee_Ice", (cof_x, cof_y, 0.077), mat=mats["coffee_ice"], smooth=True)

    # 6. Matte-Black Hardcover Notebook & Metallic Pen (far left foreground)
    nb_root = bpy.data.objects.new("Notebook_Root", None)
    nb_root.location = (-0.755, -0.235, 0.0)
    nb_root.rotation_euler = (0.0, 0.0, math.radians(10))
    link_obj(nb_root)
    nb_cover = create_box("Notebook_Cover", (0.148, 0.210, 0.019), loc=(0, 0, 0.0095), bevel=0.0025, mat=mats["notebook_black"])
    nb_cover.parent = nb_root
    nb_pages = create_box("Notebook_Pages", (0.142, 0.202, 0.014), loc=(0.002, 0, 0.0095), mat=mats["notebook_pages"])
    nb_pages.parent = nb_root
    nb_band = create_box("Notebook_Band", (0.010, 0.212, 0.0205), loc=(0.048, 0, 0.010), mat=mats["matte_metal"])
    nb_band.parent = nb_root
    pen = create_cylinder(
        "Notebook_Pen",
        0.0048,
        0.142,
        segments=16,
        loc=(0.010, 0.015, 0.024),
        rot=(math.radians(90), 0.0, math.radians(-58)),
        bevel=0.001,
        mat=mats["pen_metal"],
    )
    pen.parent = nb_root

    # 7. Minimalist Matte-Black T-Bar LED Desk Lamp (positioned cleanly left of Screen_Left in S06)
    lamp_x, lamp_y = -0.895, -0.015
    create_cylinder("Desk_Lamp_Base", 0.068, 0.012, segments=32, loc=(lamp_x, lamp_y, 0.006), bevel=0.002, mat=mats["matte_metal"])
    create_cylinder("Desk_Lamp_Stem", 0.0080, 0.345, segments=20, loc=(lamp_x, lamp_y, 0.178), mat=mats["matte_metal"])
    create_box(
        "Desk_Lamp_Head",
        (0.210, 0.022, 0.014),
        loc=(lamp_x + 0.036, lamp_y, 0.352),
        bevel=0.003,
        bevel_segs=2,
        mat=mats["matte_metal"],
    )
    create_box(
        "Desk_Lamp_LED",
        (0.184, 0.013, 0.004),
        loc=(lamp_x + 0.036, lamp_y, 0.344),
        mat=mats["led_warm"],
    )


def create_materials(textures):
    mats = {}
    mats["wall_matte"] = make_pbr_material("Mat_Wall_Matte", base_color=(0.015, 0.018, 0.024, 1.0), roughness=0.90)
    mats["acoustic_felt"] = make_pbr_material("Mat_Acoustic_Felt", base_color=(0.008, 0.009, 0.012, 1.0), roughness=0.96)
    mats["walnut_slat"] = make_pbr_material(
        "Mat_Walnut_Slat",
        base_color=(0.045, 0.041, 0.038, 1.0),
        roughness=0.66,
        color_image=textures["walnut_color"],
    )
    mats["shelf_matte"] = make_pbr_material("Mat_Shelf_Matte", base_color=(0.018, 0.020, 0.025, 1.0), roughness=0.62)
    mats["desk_obsidian"] = make_pbr_material("Mat_Desk_Obsidian", base_color=(0.015, 0.018, 0.022, 1.0), metallic=0.04, roughness=0.72)
    mats["desk_drawer"] = make_pbr_material("Mat_Desk_Drawer", base_color=(0.015, 0.018, 0.023, 1.0), roughness=0.74)
    mats["matte_metal"] = make_pbr_material("Mat_Matte_Metal", base_color=(0.030, 0.033, 0.038, 1.0), metallic=0.65, roughness=0.46)
    mats["ceramic_black"] = make_pbr_material("Mat_Ceramic_Black", base_color=(0.022, 0.024, 0.028, 1.0), roughness=0.38, coat_weight=0.25)
    mats["monitor_bezel"] = make_pbr_material("Mat_Monitor_Bezel", base_color=(0.018, 0.020, 0.024, 1.0), metallic=0.15, roughness=0.52)

    # Placeholder clean dark screen materials (Three.js binds dynamic CanvasTextures by node name!)
    mats["screen_center"] = make_pbr_material("Mat_Screen_Center", base_color=(0.02, 0.03, 0.04, 1.0), roughness=0.22, emission_color=(0.03, 0.06, 0.06), emission_strength=0.4)
    mats["screen_left"] = make_pbr_material("Mat_Screen_Left", base_color=(0.02, 0.03, 0.04, 1.0), roughness=0.22, emission_color=(0.03, 0.06, 0.06), emission_strength=0.4)
    mats["screen_right"] = make_pbr_material("Mat_Screen_Right", base_color=(0.02, 0.03, 0.04, 1.0), roughness=0.22, emission_color=(0.03, 0.06, 0.06), emission_strength=0.4)

    # PC Tower materials (canonical Scene 05 stealth matte-black anodized finish + crisp gunmetal front mesh)
    mats["pc_chassis"] = make_pbr_material("Mat_PC_Chassis", base_color=(0.020, 0.023, 0.027, 1.0), metallic=0.42, roughness=0.52)
    mats["pc_interior"] = make_pbr_material("Mat_PC_Interior", base_color=(0.012, 0.014, 0.018, 1.0), metallic=0.30, roughness=0.62)
    mats["pc_metal"] = make_pbr_material("Mat_PC_Metal", base_color=(0.018, 0.020, 0.024, 1.0), metallic=0.52, roughness=0.46)
    mats["pc_gpu"] = make_pbr_material("Mat_PC_GPU", base_color=(0.020, 0.022, 0.027, 1.0), metallic=0.48, roughness=0.42)
    mats["pc_mesh"] = make_pbr_material(
        "Mat_PC_Mesh",
        base_color=(0.09, 0.095, 0.105, 1.0),
        metallic=0.54,
        roughness=0.42,
        color_image=textures["pc_mesh_color"],
        normal_image=textures["pc_mesh_normal"],
        normal_strength=0.85,
    )
    mats["pc_glass"] = make_pbr_material(
        "Mat_PC_Glass",
        base_color=(0.025, 0.032, 0.042, 1.0),
        metallic=0.08,
        roughness=0.04,
        alpha=0.28,
        coat_weight=1.0,
        coat_roughness=0.03,
        double_sided=True,
    )
    mats["cable_black"] = make_pbr_material("Mat_Cable_Black", base_color=(0.013, 0.014, 0.017, 1.0), roughness=0.78)

    # Emissive accents (ACES-calibrated warm champagne 2800K, vibrant emerald #10B981, crisp cyan #38BDF8)
    mats["led_warm"] = make_pbr_material("Mat_LED_Warm", base_color=(1.0, 0.72, 0.38, 1.0), roughness=0.3, emission_color=(1.0, 0.65, 0.30), emission_strength=1.7)
    mats["led_emerald"] = make_pbr_material("Mat_LED_Emerald", base_color=(0.01, 0.56, 0.28, 1.0), roughness=0.2, emission_color=(0.01, 0.56, 0.28), emission_strength=1.5)
    mats["led_cyan"] = make_pbr_material("Mat_LED_Cyan", base_color=(0.04, 0.55, 0.92, 1.0), roughness=0.2, emission_color=(0.04, 0.55, 0.92), emission_strength=1.4)

    # Desk props materials
    mats["felt_mat"] = make_pbr_material("Mat_Felt_Mat", base_color=(0.032, 0.035, 0.040, 1.0), roughness=0.95)
    mats["kb_case"] = make_pbr_material("Mat_KB_Case", base_color=(0.020, 0.023, 0.028, 1.0), metallic=0.55, roughness=0.45)
    mats["keycap_dark"] = make_pbr_material("Mat_Keycap_Dark", base_color=(0.034, 0.038, 0.046, 1.0), roughness=0.48)
    mats["keycap_emerald"] = make_pbr_material("Mat_Keycap_Emerald", base_color=(0.04, 0.58, 0.38, 1.0), roughness=0.42, emission_color=(0.03, 0.45, 0.28), emission_strength=0.14)
    mats["brushed_aluminum"] = make_pbr_material("Mat_Brushed_Aluminum", base_color=(0.58, 0.61, 0.66, 1.0), metallic=0.92, roughness=0.26)
    mats["mouse_matte"] = make_pbr_material("Mat_Mouse_Matte", base_color=(0.024, 0.027, 0.033, 1.0), roughness=0.44)
    mats["coffee_glass"] = make_pbr_material("Mat_Coffee_Glass", base_color=(1.0, 1.0, 1.0, 1.0), roughness=0.04, alpha=0.14, coat_weight=1.0, double_sided=True)
    mats["coffee_swirl"] = make_pbr_material("Mat_Coffee_Swirl", base_color=(0.24, 0.14, 0.08, 1.0), roughness=0.22, color_image=textures["coffee_swirl"])
    mats["coffee_ice"] = make_pbr_material("Mat_Coffee_Ice", base_color=(0.82, 0.75, 0.65, 1.0), roughness=0.10, alpha=0.46)
    mats["notebook_black"] = make_pbr_material("Mat_Notebook_Black", base_color=(0.028, 0.031, 0.037, 1.0), roughness=0.76)
    mats["notebook_pages"] = make_pbr_material("Mat_Notebook_Pages", base_color=(0.45, 0.43, 0.39, 1.0), roughness=0.85)
    mats["pen_metal"] = make_pbr_material("Mat_Pen_Metal", base_color=(0.14, 0.16, 0.19, 1.0), metallic=0.88, roughness=0.24)

    # Night city window bokeh backdrop
    mats["city_bokeh"] = make_pbr_material(
        "Mat_City_Bokeh",
        base_color=(1.0, 1.0, 1.0, 1.0),
        roughness=1.0,
        color_image=textures["city_bokeh"],
        emission_color=(1.0, 1.0, 1.0),
        emission_strength=1.15,
    )

    # Package B: Wall & Shelf Decor Materials
    mats["pegboard_panel"] = make_pbr_material(
        "Mat_Pegboard_Panel",
        base_color=(0.08, 0.085, 0.095, 1.0),
        metallic=0.38,
        roughness=0.50,
        color_image=textures["pegboard_color"],
        normal_image=textures["pegboard_normal"],
        normal_strength=0.90,
    )
    mats["satin_titanium"] = make_pbr_material(
        "Mat_Satin_Titanium",
        base_color=(0.36, 0.39, 0.44, 1.0),
        metallic=0.88,
        roughness=0.28,
    )
    mats["poly_core"] = make_pbr_material(
        "Mat_Poly_Core",
        base_color=(0.05, 0.78, 0.52, 1.0),
        metallic=0.10,
        roughness=0.18,
        emission_color=(0.06, 0.72, 0.48),
        emission_strength=2.2,
    )
    mats["poster_placeholder"] = make_pbr_material(
        "Mat_Poster_Placeholder",
        base_color=(0.05, 0.06, 0.08, 1.0),
        roughness=0.42,
    )
    mats["brushed_brass"] = make_pbr_material(
        "Mat_Brushed_Brass",
        base_color=(0.56, 0.43, 0.23, 1.0),
        metallic=0.90,
        roughness=0.28,
    )
    mats["trophy_glass"] = make_pbr_material(
        "Mat_Trophy_Glass",
        base_color=(0.18, 0.22, 0.26, 1.0),
        metallic=0.10,
        roughness=0.06,
        alpha=0.52,
        coat_weight=1.0,
        coat_roughness=0.04,
        double_sided=True,
    )
    mats["ceramic_stone"] = make_pbr_material(
        "Mat_Ceramic_Stone",
        base_color=(0.14, 0.14, 0.15, 1.0),
        roughness=0.58,
        coat_weight=0.12,
    )
    mats["plant_soil"] = make_pbr_material(
        "Mat_Plant_Soil",
        base_color=(0.045, 0.032, 0.024, 1.0),
        roughness=0.96,
    )
    mats["plant_stem"] = make_pbr_material(
        "Mat_Plant_Stem",
        base_color=(0.055, 0.16, 0.085, 1.0),
        roughness=0.58,
    )
    mats["plant_leaf_dark"] = make_pbr_material(
        "Mat_Plant_Leaf_Dark",
        base_color=(0.045, 0.21, 0.115, 1.0),
        roughness=0.36,
        coat_weight=0.22,
        coat_roughness=0.28,
        double_sided=True,
    )
    mats["plant_leaf_light"] = make_pbr_material(
        "Mat_Plant_Leaf_Light",
        base_color=(0.095, 0.34, 0.185, 1.0),
        roughness=0.34,
        coat_weight=0.24,
        coat_roughness=0.26,
        double_sided=True,
    )
    mats["leather_pad"] = make_pbr_material(
        "Mat_Leather_Pad",
        base_color=(0.038, 0.042, 0.048, 1.0),
        metallic=0.0,
        roughness=0.78,
    )
    mats["gamepad_body"] = make_pbr_material(
        "Mat_Gamepad_Body",
        base_color=(0.058, 0.064, 0.075, 1.0),
        metallic=0.14,
        roughness=0.44,
    )
    mats["spec_card_print"] = make_pbr_material(
        "Mat_Spec_Card_Print",
        base_color=(1.0, 1.0, 1.0, 1.0),
        roughness=0.68,
        color_image=textures["spec_card_print"],
    )
    mats["frame_mat_paper"] = make_pbr_material(
        "Mat_Frame_Mat_Paper",
        base_color=(0.62, 0.60, 0.56, 1.0),
        roughness=0.88,
    )
    return mats


def build_scene():
    clear_scene()
    textures = build_procedural_textures()
    mats = create_materials(textures)
    build_room_and_desk(mats)
    build_wall_and_shelf_decor(mats)
    build_monitors_and_vesa(mats)
    build_stealth_pc_tower(mats)
    build_desk_props(mats)


def print_mesh_stats():
    total_tris = 0
    mesh_count = 0
    for obj in bpy.data.objects:
        if obj.type == "MESH":
            mesh_count += 1
            obj.data.calc_loop_triangles()
            total_tris += len(obj.data.loop_triangles)
    print(f"[Workstation] Exported meshes: {mesh_count}, total triangles: {total_tris}")


def export_glb(glb_path):
    os.makedirs(os.path.dirname(os.path.abspath(glb_path)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(glb_path),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=88,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
        export_lights=False,
        export_cameras=False,
    )


def main():
    args = parse_args()
    build_scene()
    print_mesh_stats()

    if args.blend_out:
        os.makedirs(os.path.dirname(os.path.abspath(args.blend_out)), exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args.blend_out))
        print(f"[Workstation] Saved blend: {args.blend_out}")

    export_glb(args.glb_out)
    size_kb = os.path.getsize(os.path.abspath(args.glb_out)) / 1024.0
    print(f"[Workstation] Exported Draco GLB: {args.glb_out} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
