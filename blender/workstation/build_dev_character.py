"""
Production Rigged & Animated Stylized 3D Developer Character (WebGL / Three.js Ready)
-------------------------------------------------------------------------------------
Builds the production stylized developer avatar (~1.70m standing height, feet flat at
Z = 0.0, facing Blender -Y -> Three.js +Z), rigs it to `Char_Armature` (18 bones) with
smooth continuous limb weights, authors 4 baked glTF NLA animation clips:
  - Idle      (72f @ 24fps, 3.00s seamless loop)
  - Walk      (24f @ 24fps, 1.00s seamless loop)
  - SitDown   (20f @ 24fps, 0.83s transition: Idle[0] -> SitTyping[0] zero-pop)
  - SitTyping (48f @ 24fps, 2.00s seamless loop)

Calibrated to exact room workstation heights:
  - Floor origin:             Z = 0.000m
  - Room_ErgoChair seat top:  Z = 0.460m
  - Workstation desk top:     Z = 0.724m (underside Z = 0.680m)
  - Mechanical keyboard top:  Z = 0.755m at Y = -0.42m in front of chair center

Exports Draco-compressed GLB to:
  F:/repo/portfolio/public/models/dev_character.glb

Renders 2 Cycles CPU verification shots (1280x720, 32 samples, denoised) in warm
studio lighting against an exact 0.46m chair + 0.724m desk height gauge (excluded
from GLB export).

Run:
  "D:/Blender 4.5/blender.exe" --background --python build_dev_character.py
"""

import json
import math
import os
import struct
import bpy
import bmesh
from mathutils import Matrix, Vector, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
GLB_PATH = os.path.join(REPO_ROOT, "public", "models", "dev_character.glb")

VERIFY_DIR = (
    r"C:\Users\gamin\.t3\userdata\providers\antigravity"
    r"\ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32"
    r"\antigravity-acp\brain\6ae723dc-1dd6-49e8-81c0-31312529ad5e"
    r"\scratch\diorama-prototypes"
)
RENDER_SITDOWN = os.path.join(VERIFY_DIR, "verify_char_sitdown.png")
RENDER_TYPING = os.path.join(VERIFY_DIR, "verify_char_typing.png")

# Exact workstation reference heights (Blender Z-up meters, facing -Y)
CHAIR_SEAT_TOP_Z = 0.460
DESK_TOP_Z = 0.724
DESK_THICK = 0.044
KEYBOARD_TOP_Z = 0.755
KEYBOARD_CENTER_Y = -0.420
DESK_FRONT_Y = -0.200  # ~0.22m ahead of keyboard center (matches build_workstation.py)


# ---------------------------------------------------------------------------
# Utilities: Color & Math
# ---------------------------------------------------------------------------

def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(hex_str: str, alpha: float = 1.0):
    h = hex_str.lstrip("#")
    r = srgb_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, alpha)


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    if edge1 == edge0:
        return 0.0 if x < edge0 else 1.0
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 24
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0


def create_material(
    name: str,
    base_hex: str,
    roughness: float = 0.5,
    metallic: float = 0.0,
    specular: float = 0.35,
    coat: float = 0.0,
    sheen: float = 0.0,
    sheen_tint_hex: str = "#475569",
    subsurface: float = 0.0,
    emission_hex: str = None,
    emission_strength: float = 0.0,
    alpha: float = 1.0,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_rgba(base_hex, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    if coat > 0.0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.16
    if sheen > 0.0 and "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen
        bsdf.inputs["Sheen Roughness"].default_value = 0.72
        if "Sheen Tint" in bsdf.inputs:
            bsdf.inputs["Sheen Tint"].default_value = hex_rgba(sheen_tint_hex, 1.0)
    if subsurface > 0.0 and "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = subsurface
        bsdf.inputs["Subsurface Scale"].default_value = 0.008
    if emission_hex and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = hex_rgba(emission_hex, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = 'BLEND'
    return mat


def build_materials():
    """
    14 balanced PBR materials tuned for BOTH Warm Daylight and Dark Midnight studio lighting:
    - Warmer, natural stylized skin tone (resists pale green cast in midnight and glare in daylight)
    - Rich charcoal tech-fleece hoodie + deeper rib trim + signature #10B981 emerald accents
    """
    return {
        "skin": create_material(
            "Mat_Skin", "#E0A680", roughness=0.58, specular=0.22, subsurface=0.10
        ),
        "hair": create_material(
            "Mat_Hair", "#1A1D27", roughness=0.52, specular=0.28, coat=0.04
        ),
        "eye_dark": create_material(
            "Mat_EyeDark", "#0B0D12", roughness=0.06, specular=0.72, coat=0.35
        ),
        "eye_glint": create_material(
            "Mat_EyeHighlight", "#FFFFFF", roughness=0.05,
            emission_hex="#FFFFFF", emission_strength=0.75
        ),
        "mouth": create_material(
            "Mat_Mouth", "#7C483F", roughness=0.62, specular=0.16
        ),
        "glasses_frame": create_material(
            "Mat_GlassesFrame", "#151922", roughness=0.24, metallic=0.46, specular=0.50
        ),
        "glasses_lens": create_material(
            "Mat_GlassesLens", "#D8EEFF", roughness=0.05, metallic=0.0,
            specular=0.72, coat=0.40, alpha=0.10
        ),
        "hoodie": create_material(
            "Mat_Hoodie", "#1F2533", roughness=0.84, specular=0.18,
            sheen=0.10, sheen_tint_hex="#475569"
        ),
        "hoodie_rib": create_material(
            "Mat_HoodieRib", "#131722", roughness=0.88, specular=0.15,
            sheen=0.05, sheen_tint_hex="#2B364B"
        ),
        "emerald": create_material(
            "Mat_AccentEmerald", "#10B981", roughness=0.28, metallic=0.15,
            emission_hex="#10B981", emission_strength=0.36
        ),
        "emerald_glow": create_material(
            "Mat_AccentGlow", "#10B981", roughness=0.16,
            emission_hex="#10B981", emission_strength=2.2
        ),
        "joggers": create_material(
            "Mat_Joggers", "#262F42", roughness=0.84, specular=0.18,
            sheen=0.06, sheen_tint_hex="#475569"
        ),
        "sneaker_upper": create_material(
            "Mat_SneakerUpper", "#141720", roughness=0.72, specular=0.24
        ),
        "sneaker_sole": create_material(
            "Mat_SneakerSole", "#F1F5F9", roughness=0.46, specular=0.30
        ),
    }


# ---------------------------------------------------------------------------
# Procedural BMesh Sculpting Helpers
# ---------------------------------------------------------------------------

def smooth_all(bm: bmesh.types.BMesh):
    for f in bm.faces:
        f.smooth = True


def finalize_bmesh_to_obj(name: str, bm: bmesh.types.BMesh, mat, weights_fn, collection):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    smooth_all(bm)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    obj.data.materials.append(mat)

    vg_cache = {}
    for v in mesh.vertices:
        wdict = weights_fn(v.co)
        total = sum(wdict.values())
        if total <= 1e-8:
            continue
        for bname, w in wdict.items():
            nw = w / total
            if nw < 1e-5:
                continue
            if bname not in vg_cache:
                vg_cache[bname] = obj.vertex_groups.new(name=bname)
            vg_cache[bname].add([v.index], nw, 'REPLACE')

    return obj


def constant_weight(bone_name: str):
    return lambda co: {bone_name: 1.0}


def eval_catmull_rom(pts, num_samples: int, closed: bool = False):
    pts = [Vector(p) for p in pts]
    n = len(pts)
    if n < 2:
        return pts
    out = []
    segs = n if closed else (n - 1)
    for i in range(num_samples + (0 if closed else 1)):
        u = (i / num_samples) * segs
        seg = int(math.floor(u))
        t = u - seg
        if not closed and seg >= segs:
            seg = segs - 1
            t = 1.0

        def get_p(idx):
            if closed:
                return pts[idx % n]
            return pts[max(0, min(n - 1, idx))]

        p0, p1, p2, p3 = get_p(seg - 1), get_p(seg), get_p(seg + 1), get_p(seg + 2)
        t2 = t * t
        t3 = t2 * t
        pos = 0.5 * (
            (2.0 * p1)
            + (-p0 + p2) * t
            + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
            + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
        )
        out.append(pos)
    return out


def add_loft_to_bm(bm: bmesh.types.BMesh, rings, cap_start=True, cap_end=True, closed_loop=False):
    bm_rings = [[bm.verts.new(p) for p in ring] for ring in rings]
    n_rings = len(bm_rings)
    n_seg = len(bm_rings[0])
    ring_pairs = n_rings if closed_loop else (n_rings - 1)

    for r in range(ring_pairs):
        r0 = bm_rings[r]
        r1 = bm_rings[(r + 1) % n_rings]
        for s in range(n_seg):
            sn = (s + 1) % n_seg
            try:
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            except ValueError:
                pass

    if not closed_loop:
        if cap_start:
            c = sum((v.co for v in bm_rings[0]), Vector()) / n_seg
            cv = bm.verts.new(c)
            for s in range(n_seg):
                try:
                    bm.faces.new((bm_rings[0][(s + 1) % n_seg], bm_rings[0][s], cv))
                except ValueError:
                    pass
        if cap_end:
            c = sum((v.co for v in bm_rings[-1]), Vector()) / n_seg
            cv = bm.verts.new(c)
            for s in range(n_seg):
                try:
                    bm.faces.new((bm_rings[-1][s], bm_rings[-1][(s + 1) % n_seg], cv))
                except ValueError:
                    pass
    return bm_rings


def add_tube_along_points(
    bm: bmesh.types.BMesh,
    pts,
    radii,
    sections: int = 6,
    closed: bool = False,
    cap_start: bool = True,
    cap_end: bool = True,
    scale_x: float = 1.0,
    scale_y: float = 1.0,
    diamond: float = 0.0,
    up_hint=Vector((0.0, 0.0, 1.0)),
):
    pts = [Vector(p) for p in pts]
    n = len(pts)
    if isinstance(radii, (int, float)):
        radii = [float(radii)] * n

    tangents = []
    for i in range(n):
        if closed:
            t = (pts[(i + 1) % n] - pts[(i - 1) % n]).normalized()
        elif i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        if t.length < 1e-6:
            t = Vector((0.0, 0.0, 1.0))
        tangents.append(t)

    t0 = tangents[0]
    hint = up_hint.normalized()
    if abs(t0.dot(hint)) > 0.95:
        hint = Vector((1.0, 0.0, 0.0))
    normal = (hint - t0 * hint.dot(t0)).normalized()
    binormal = t0.cross(normal).normalized()

    rings = []
    for i in range(n):
        ti = tangents[i]
        if i > 0:
            rot_axis = tangents[i - 1].cross(ti)
            if rot_axis.length > 1e-6:
                angle = math.acos(max(-1.0, min(1.0, tangents[i - 1].dot(ti))))
                q = Matrix.Rotation(angle, 3, rot_axis.normalized())
                normal = (q @ normal).normalized()
            normal = (normal - ti * normal.dot(ti)).normalized()
            binormal = ti.cross(normal).normalized()

        r = radii[i]
        ring = []
        for s in range(sections):
            ang = 2.0 * math.pi * s / sections
            ca, sa = math.cos(ang), math.sin(ang)
            ridge = (1.0 + diamond * (abs(ca) ** 1.5 - 0.5)) if diamond > 0.0 else 1.0
            ring.append(pts[i] + binormal * (ca * r * scale_x * ridge) + normal * (sa * r * scale_y))
        rings.append(ring)

    if not closed and cap_start and radii[0] > 1e-5:
        tip = pts[0] - tangents[0] * (radii[0] * 0.45)
        rings.insert(0, [pts[0] + (p - pts[0]) * 0.45 - tangents[0] * (radii[0] * 0.28) for p in rings[0]])
        rings.insert(0, [tip] * sections)
        cap_start = False
    if not closed and cap_end and radii[-1] > 1e-5:
        tip = pts[-1] + tangents[-1] * (radii[-1] * 0.45)
        rings.append([pts[-1] + (p - pts[-1]) * 0.45 + tangents[-1] * (radii[-1] * 0.28) for p in rings[-1]])
        rings.append([tip] * sections)
        cap_end = False

    add_loft_to_bm(bm, rings, cap_start=cap_start, cap_end=cap_end, closed_loop=closed)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)


def make_superellipse_ring(
    cx, cy, z, rx, ry, n_seg=18, power=2.0,
    front_scale=1.0, back_scale=1.0, z_tilt=0.0,
):
    """z_tilt > 0 dips the front (-Y) downward and lifts the back (+Y) gently upward."""
    pts = []
    for i in range(n_seg):
        ang = 2.0 * math.pi * i / n_seg
        ca, sa = math.cos(ang), math.sin(ang)
        sx = math.copysign(abs(ca) ** (2.0 / power), ca)
        sy = math.copysign(abs(sa) ** (2.0 / power), sa)
        y_mult = front_scale if sy < 0 else back_scale
        dz = z_tilt * sy
        pts.append(Vector((cx + sx * rx, cy + sy * ry * y_mult, z + dz)))
    return pts


def add_continuous_limb_chain(
    bm: bmesh.types.BMesh,
    center_pts,
    ring_specs,
    n_seg: int = 14,
    cap_start_r: float = 0.0,
    cap_end_r: float = 0.0,
    up_hint=Vector((0.0, 1.0, 0.0)),
):
    """
    Lofts a single continuous organic limb along an ordered list of 3D center_pts.
    ring_specs[i] = (rx, ry, off_x, off_y)
    """
    pts = [Vector(p) for p in center_pts]
    n = len(pts)
    rings = []

    def frame_at(idx):
        if idx == 0:
            t = (pts[1] - pts[0]).normalized()
        elif idx == n - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[idx + 1] - pts[idx - 1]).normalized()
        y_dir = (up_hint - t * up_hint.dot(t)).normalized()
        x_dir = y_dir.cross(t).normalized()
        if x_dir.x < 0:
            x_dir = -x_dir
            y_dir = t.cross(x_dir).normalized()
        return x_dir, y_dir, t

    if cap_start_r > 0.0:
        x0, y0, t0 = frame_at(0)
        rx0, ry0, ox0, oy0 = ring_specs[0]
        for k in (2, 1):
            phi = (math.pi * 0.5) * (k / 2.2)
            cphi, sphi = math.cos(phi), math.sin(phi)
            ring = [
                pts[0] - t0 * (sphi * cap_start_r)
                + x0 * (ox0 + math.cos(2 * math.pi * s / n_seg) * rx0 * cphi)
                + y0 * (oy0 + math.sin(2 * math.pi * s / n_seg) * ry0 * cphi)
                for s in range(n_seg)
            ]
            rings.append(ring)

    for i in range(n):
        xd, yd, _ = frame_at(i)
        rx, ry, ox, oy = ring_specs[i]
        ring = [
            pts[i]
            + xd * (ox + math.cos(2 * math.pi * s / n_seg) * rx)
            + yd * (oy + math.sin(2 * math.pi * s / n_seg) * ry)
            for s in range(n_seg)
        ]
        rings.append(ring)

    if cap_end_r > 0.0:
        x1, y1, t1 = frame_at(n - 1)
        rx1, ry1, ox1, oy1 = ring_specs[-1]
        for k in (1, 2):
            phi = (math.pi * 0.5) * (k / 2.2)
            cphi, sphi = math.cos(phi), math.sin(phi)
            ring = [
                pts[-1] + t1 * (sphi * cap_end_r)
                + x1 * (ox1 + math.cos(2 * math.pi * s / n_seg) * rx1 * cphi)
                + y1 * (oy1 + math.sin(2 * math.pi * s / n_seg) * ry1 * cphi)
                for s in range(n_seg)
            ]
            rings.append(ring)

    add_loft_to_bm(bm, rings, cap_start=True, cap_end=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)


# ---------------------------------------------------------------------------
# Skeleton Landmarks (~1.70m Tall, Calibrated to 0.46m Seat & 0.724m Desk!)
# ---------------------------------------------------------------------------
# Anatomical calibration:
#   - Floor at Z = 0.000m, ankle pivot at Z = 0.095m
#   - Shin length = 0.410m (knee Z = 0.505m) -> when seated with thighs flush on
#     0.460m cushion (hip_z = 0.528m, thigh underside = 0.460m), knees sit at
#     ~0.505m and vertical shins plant sneaker soles EXACTLY flat at Z = 0.000m!
#   - UpperArm (0.232m) + LowerArm (0.226m) + Hand (0.120m) reach cleanly over the
#     0.724m desk edge and hover fingertips naturally at Z = 0.755..0.765m over
#     the mechanical keyboard at Y = -0.42m!

HEAD_DZ = 0.000  # aligns ~1.70m crown cleanly with Chest/Neck at 1.338m

RIG_JOINTS = {
    "Root":       (Vector((0.0, 0.0, 0.000)),        Vector((0.0, 0.0, 0.140))),
    "Pelvis":     (Vector((0.0, 0.0, 0.879)),        Vector((0.0, 0.0, 0.978))),
    "Spine":      (Vector((0.0, 0.0, 0.978)),        Vector((0.0, 0.0, 1.140))),
    "Chest":      (Vector((0.0, 0.0, 1.140)),        Vector((0.0, 0.0, 1.338))),
    "Neck":       (Vector((0.0, 0.0, 1.338)),        Vector((0.0, 0.0, 1.392))),
    "Head":       (Vector((0.0, 0.0, 1.392)),        Vector((0.0, 0.0, 1.666))),

    # Left side (+X): natural sloped athletic shoulders & balanced arm reach
    "UpperArm_L": (Vector((0.160, 0.004, 1.282)),    Vector((0.194, 0.014, 1.052))),
    "LowerArm_L": (Vector((0.194, 0.014, 1.052)),    Vector((0.208, -0.012, 0.826))),
    "Hand_L":     (Vector((0.208, -0.012, 0.826)),   Vector((0.212, -0.022, 0.706))),

    "Thigh_L":    (Vector((0.088, 0.000, 0.879)),    Vector((0.095, -0.008, 0.525))),
    "Shin_L":     (Vector((0.095, -0.008, 0.525)),   Vector((0.098, 0.006, 0.095))),
    "Foot_L":     (Vector((0.098, 0.006, 0.095)),    Vector((0.098, -0.145, 0.042))),
}

for base in ("UpperArm", "LowerArm", "Hand", "Thigh", "Shin", "Foot"):
    h, t = RIG_JOINTS[f"{base}_L"]
    RIG_JOINTS[f"{base}_R"] = (Vector((-h.x, h.y, h.z)), Vector((-t.x, t.y, t.z)))

RIG_PARENTS = {
    "Root": None,
    "Pelvis": "Root",
    "Spine": "Pelvis",
    "Chest": "Spine",
    "Neck": "Chest",
    "Head": "Neck",
    "UpperArm_L": "Chest",
    "LowerArm_L": "UpperArm_L",
    "Hand_L": "LowerArm_L",
    "UpperArm_R": "Chest",
    "LowerArm_R": "UpperArm_R",
    "Hand_R": "LowerArm_R",
    "Thigh_L": "Pelvis",
    "Shin_L": "Thigh_L",
    "Foot_L": "Shin_L",
    "Thigh_R": "Pelvis",
    "Shin_R": "Thigh_R",
    "Foot_R": "Shin_R",
}


# ---------------------------------------------------------------------------
# Weight Functions (Smooth Deformation & Clean Lap Clearance)
# ---------------------------------------------------------------------------

def torso_weight_fn(co: Vector):
    """
    Smooth Pelvis -> Spine -> Chest vertical blend for the hoodie torso.
    Front lower hem gently follows Thighs so when seated at 90°, the hoodie hem
    drapes cleanly OVER the lap with zero thigh clipping!
    """
    z = co.z
    w_pelvis = 1.0 - smoothstep(0.900, 1.015, z)
    w_chest = smoothstep(1.095, 1.210, z)
    w_spine = max(0.0, 1.0 - w_pelvis - w_chest)
    weights = {"Pelvis": w_pelvis, "Spine": w_spine, "Chest": w_chest}

    # Subtle front-lap hem lift when sitting (front vertices Y < -0.02 below Z = 0.935)
    if z < 0.935 and co.y < -0.020:
        t_z = 1.0 - smoothstep(0.858, 0.935, z)
        t_y = smoothstep(-0.020, -0.085, co.y)
        lap_w = 0.48 * t_z * t_y
        if lap_w > 0.01:
            right_bias = smoothstep(0.04, -0.04, co.x)
            left_bias = 1.0 - right_bias
            scale_base = 1.0 - lap_w
            for k in list(weights.keys()):
                weights[k] *= scale_base
            weights["Thigh_L"] = lap_w * left_bias
            weights["Thigh_R"] = lap_w * right_bias
    return weights


def neck_weight_fn(co: Vector):
    z = co.z
    w_head = smoothstep(1.364, 1.408, z)
    w_chest = 1.0 - smoothstep(1.318, 1.356, z)
    w_neck = max(0.0, 1.0 - w_head - w_chest)
    return {"Chest": w_chest, "Neck": w_neck, "Head": w_head}


# ---------------------------------------------------------------------------
# Torso Surface Profile (Organic Trapezius & Seamless Collar Transition!)
# ---------------------------------------------------------------------------
# (z, cy, rx, ry, power, front_scale, back_scale, z_tilt)
# z_tilt gently scoops the front neckline down and lifts the back collar up,
# completely eliminating any boxy horizontal shoulder step!

TORSO_SPECS = [
    (0.888,  0.004, 0.146, 0.097, 2.3, 1.00, 1.02, 0.000),
    (0.934,  0.004, 0.149, 0.101, 2.3, 1.02, 1.02, 0.000),
    (0.995,  0.003, 0.150, 0.103, 2.3, 1.03, 1.02, 0.000),
    (1.064,  0.003, 0.156, 0.107, 2.3, 1.04, 1.02, 0.000),
    (1.138,  0.004, 0.165, 0.111, 2.4, 1.05, 1.03, 0.000),
    (1.210,  0.005, 0.172, 0.112, 2.4, 1.04, 1.05, 0.002),
    (1.258,  0.006, 0.170, 0.106, 2.4, 1.01, 1.05, 0.004),  # smooth upper deltoid blend
    (1.288,  0.006, 0.148, 0.095, 2.3, 0.98, 1.04, 0.006),  # soft sloped trapezius
    (1.312,  0.006, 0.116, 0.082, 2.15, 0.96, 1.03, 0.008), # sculpted shoulder-to-collar rise
    (1.332,  0.006, 0.084, 0.071, 2.05, 0.96, 1.02, 0.010), # collar base
    (1.348,  0.005, 0.064, 0.063, 2.0,  0.98, 1.00, 0.010), # inner collar lip hugging neck
]


def torso_front_y(x: float, z: float) -> float:
    for i in range(len(TORSO_SPECS) - 1):
        z0, cy0, rx0, ry0, pw0, fs0, _, zt0 = TORSO_SPECS[i]
        z1, cy1, rx1, ry1, pw1, fs1, _, zt1 = TORSO_SPECS[i + 1]
        ze0 = z0 - zt0
        ze1 = z1 - zt1
        if ze0 <= z <= ze1:
            t = (z - ze0) / max(1e-5, (ze1 - ze0))
            cy = cy0 * (1 - t) + cy1 * t
            rx = rx0 * (1 - t) + rx1 * t
            ry = (ry0 * fs0) * (1 - t) + (ry1 * fs1) * t
            pw = pw0 * (1 - t) + pw1 * t
            nx = min(0.95, abs(x) / max(1e-4, rx))
            ny = (max(0.0, 1.0 - (nx ** pw))) ** (1.0 / pw)
            return cy - ny * ry
    return -0.105


# ---------------------------------------------------------------------------
# Part Builders
# ---------------------------------------------------------------------------

def build_head_and_face(mats, col):
    objs = []

    # 1. Appealing Stylized Head (~5.6 heads total silhouette)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=5, use_grid_fill=True, smooth=1.0)

    head_center = Vector((0.0, 0.004, 1.522 + HEAD_DZ))
    for v in bm.verts:
        p = v.co.normalized()
        x, y, z = p.x, p.y, p.z

        rx = 0.105
        ry = 0.112
        rz = 0.135

        if z < 0.0:
            t = -z
            rx *= (1.0 - 0.27 * (t ** 1.45))
            ry *= (1.0 - 0.19 * (t ** 1.55))
            if y < 0.0:
                chin_bump = math.exp(-((x / 0.36) ** 2) - (((z + 0.86) / 0.25) ** 2))
                ry += 0.007 * chin_bump
        else:
            if y > 0.0:
                cranium = math.exp(-(((z - 0.35) / 0.55) ** 2))
                ry += 0.011 * cranium
                rx += 0.005 * cranium

        if y < 0.0:
            cheek = (
                math.exp(-(((abs(x) - 0.55) / 0.28) ** 2))
                * math.exp(-(((z + 0.22) / 0.28) ** 2))
            )
            rx += 0.006 * cheek
            ry += 0.005 * cheek

            eye_flat = (
                math.exp(-(((abs(x) - 0.35) / 0.22) ** 2))
                * math.exp(-(((z + 0.04) / 0.19) ** 2))
            )
            ry -= 0.0045 * eye_flat

            brow = (
                math.exp(-(((abs(x) - 0.30) / 0.34) ** 2))
                * math.exp(-(((z - 0.20) / 0.13) ** 2))
            )
            ry += 0.003 * brow

        z_pos = z * rz
        if z < -0.68 and y > 0.12:
            z_pos += 0.011 * (y - 0.12) * ((-z - 0.68) / 0.32)

        v.co = Vector((
            head_center.x + x * rx,
            head_center.y + y * ry,
            head_center.z + z_pos,
        ))

    objs.append(finalize_bmesh_to_obj("Head_Mesh", bm, mats["skin"], constant_weight("Head"), col))

    # 2. Soft Stylized Button/Bridge Nose
    bm = bmesh.new()
    nose_specs = [
        (1.518 + HEAD_DZ, -0.109, 0.0075, -0.098),
        (1.503 + HEAD_DZ, -0.118, 0.0090, -0.100),
        (1.491 + HEAD_DZ, -0.123, 0.0105, -0.101),
        (1.483 + HEAD_DZ, -0.118, 0.0085, -0.100),
        (1.479 + HEAD_DZ, -0.108, 0.0055, -0.098),
    ]
    nose_rings = [
        make_superellipse_ring(0.0, 0.5 * (yf + yb), z, rx, 0.5 * (yb - yf), n_seg=10, power=2.2)
        for z, yf, rx, yb in nose_specs
    ]
    add_loft_to_bm(bm, nose_rings, cap_start=True, cap_end=True)
    objs.append(finalize_bmesh_to_obj("Nose_Mesh", bm, mats["skin"], constant_weight("Head"), col))

    # 3. Stylized Ears
    bm = bmesh.new()
    for side in (-1.0, 1.0):
        ebm = bmesh.new()
        bmesh.ops.create_uvsphere(ebm, u_segments=10, v_segments=7, radius=1.0)
        rot = Euler((math.radians(-8), math.radians(side * 12), math.radians(-side * 18)), 'XYZ').to_matrix()
        for v in ebm.verts:
            px, py, pz = v.co.x, v.co.y, v.co.z
            sx, sy, sz = px * 0.012, py * 0.018, pz * 0.026
            if side * px > 0.0 and py < 0.35:
                cup = math.exp(-((pz / 0.55) ** 2) - (((py + 0.15) / 0.50) ** 2))
                sx -= side * 0.0045 * cup
            v.co = (rot @ Vector((sx, sy, sz))) + Vector((side * 0.105, 0.010, 1.502 + HEAD_DZ))
        vmap = {v.index: bm.verts.new(v.co) for v in ebm.verts}
        for f in ebm.faces:
            try:
                bm.faces.new([vmap[v.index] for v in f.verts])
            except ValueError:
                pass
        ebm.free()
    objs.append(finalize_bmesh_to_obj("Ears_Mesh", bm, mats["skin"], constant_weight("Head"), col))

    # 4. Expressive Glossy Oval Eyes + Crisp White Catchlights
    bm_eyes = bmesh.new()
    bm_glint = bmesh.new()
    for side in (-1.0, 1.0):
        ebm = bmesh.new()
        bmesh.ops.create_uvsphere(ebm, u_segments=12, v_segments=8, radius=1.0)
        eye_pos = Vector((side * 0.037, -0.1035, 1.508 + HEAD_DZ))
        eye_rot = Euler((math.radians(4), 0.0, math.radians(side * 15)), 'XYZ').to_matrix()
        for v in ebm.verts:
            p = Vector((v.co.x * 0.0125, v.co.y * 0.0078, v.co.z * 0.0160))
            v.co = (eye_rot @ p) + eye_pos
        vmap = {v.index: bm_eyes.verts.new(v.co) for v in ebm.verts}
        for f in ebm.faces:
            try:
                bm_eyes.faces.new([vmap[v.index] for v in f.verts])
            except ValueError:
                pass
        ebm.free()

        gbm = bmesh.new()
        bmesh.ops.create_uvsphere(gbm, u_segments=8, v_segments=6, radius=0.0040)
        glint_world = (eye_rot @ Vector((0.0040, -0.0070, 0.0056))) + eye_pos
        for v in gbm.verts:
            v.co = v.co + glint_world
        vmap = {v.index: bm_glint.verts.new(v.co) for v in gbm.verts}
        for f in gbm.faces:
            try:
                bm_glint.faces.new([vmap[v.index] for v in f.verts])
            except ValueError:
                pass
        gbm.free()

    objs.append(finalize_bmesh_to_obj("Eyes_Mesh", bm_eyes, mats["eye_dark"], constant_weight("Head"), col))
    objs.append(finalize_bmesh_to_obj("EyeGlints_Mesh", bm_glint, mats["eye_glint"], constant_weight("Head"), col))

    # 5. Friendly Arched Eyebrows
    bm_brows = bmesh.new()
    for side in (-1.0, 1.0):
        pts = eval_catmull_rom([
            (side * 0.018, -0.1055, 1.536 + HEAD_DZ),
            (side * 0.035, -0.1048, 1.542 + HEAD_DZ),
            (side * 0.053, -0.0980, 1.538 + HEAD_DZ),
        ], num_samples=6)
        radii = [0.0028, 0.0036, 0.0040, 0.0039, 0.0035, 0.0028, 0.0020]
        add_tube_along_points(bm_brows, pts, radii, sections=5, scale_x=1.2, scale_y=0.7)
    objs.append(finalize_bmesh_to_obj("Eyebrows_Mesh", bm_brows, mats["hair"], constant_weight("Head"), col))

    # 6. Warm Confident Stylized Smile (embedded flush onto exact jaw surface so zero profile gap!)
    bm_mouth = bmesh.new()
    smile_pts = eval_catmull_rom([
        (-0.021, -0.0865, 1.4485 + HEAD_DZ),
        (-0.011, -0.0928, 1.4440 + HEAD_DZ),
        ( 0.000, -0.0950, 1.4430 + HEAD_DZ),
        ( 0.011, -0.0928, 1.4443 + HEAD_DZ),
        ( 0.022, -0.0860, 1.4495 + HEAD_DZ),
    ], num_samples=8)
    smile_radii = [0.0014, 0.0021, 0.0025, 0.0027, 0.0028, 0.0027, 0.0025, 0.0020, 0.0014]
    add_tube_along_points(bm_mouth, smile_pts, smile_radii, sections=5, scale_x=1.0, scale_y=0.75)
    objs.append(finalize_bmesh_to_obj("Mouth_Mesh", bm_mouth, mats["mouth"], constant_weight("Head"), col))

    # 7. Snug Sculpted Neck (nestled seamlessly inside hoodie collar!)
    bm_neck = bmesh.new()
    neck_specs = [
        (1.312, 0.005, 0.054, 0.054),
        (1.342, 0.004, 0.048, 0.048),
        (1.372, 0.003, 0.045, 0.046),
        (1.402, 0.003, 0.047, 0.049),
        (1.428, 0.003, 0.052, 0.054),
    ]
    neck_rings = [make_superellipse_ring(0.0, cy, z, rx, ry, n_seg=14, power=2.0) for z, cy, rx, ry in neck_specs]
    add_loft_to_bm(bm_neck, neck_rings, cap_start=True, cap_end=True)
    objs.append(finalize_bmesh_to_obj("Neck_Mesh", bm_neck, mats["skin"], neck_weight_fn, col))

    return objs


def build_glasses(mats, col):
    """Sleek thin modern rounded-rectangular dark glasses with subtle translucent lenses."""
    objs = []
    bm_frame = bmesh.new()
    bm_lens = bmesh.new()

    lens_y = -0.123
    lens_z = 1.508 + HEAD_DZ
    frame_r = 0.0027

    for side in (-1.0, 1.0):
        cx = side * 0.0425
        rx = 0.0305
        ry = 0.0235
        n_loop = 18
        loop_pts = []
        for i in range(n_loop):
            ang = 2.0 * math.pi * i / n_loop
            ca, sa = math.cos(ang), math.sin(ang)
            sx = math.copysign(abs(ca) ** (2.0 / 3.4), ca) * rx
            sz = math.copysign(abs(sa) ** (2.0 / 3.4), sa) * ry
            wx = cx + sx
            wy = lens_y + 0.009 * ((abs(wx) / 0.075) ** 2)
            wz = lens_z + sz + (0.0015 if sz > 0 else 0.0)
            loop_pts.append(Vector((wx, wy, wz)))

        add_tube_along_points(
            bm_frame, loop_pts, frame_r, sections=5, closed=True,
            scale_x=1.0, scale_y=1.15, up_hint=Vector((0.0, -1.0, 0.0))
        )

        lens_verts = [
            bm_lens.verts.new(Vector((
                cx + (p.x - cx) * 0.94,
                p.y + 0.0008,
                lens_z + (p.z - lens_z) * 0.94,
            )))
            for p in loop_pts
        ]
        c_lens = bm_lens.verts.new(Vector((cx, lens_y + 0.0022, lens_z)))
        for i in range(n_loop):
            try:
                bm_lens.faces.new((lens_verts[i], lens_verts[(i + 1) % n_loop], c_lens))
            except ValueError:
                pass

        temple_pts = eval_catmull_rom([
            Vector((side * 0.072, lens_y + 0.0085, lens_z + 0.010)),
            Vector((side * 0.095, -0.088, lens_z + 0.012)),
            Vector((side * 0.110, -0.030, lens_z + 0.013)),
            Vector((side * 0.112,  0.014, lens_z + 0.012)),
            Vector((side * 0.108,  0.038, lens_z - 0.004)),
            Vector((side * 0.102,  0.046, lens_z - 0.022)),
        ], num_samples=8)
        add_tube_along_points(
            bm_frame, temple_pts, 0.0024, sections=5,
            scale_x=0.75, scale_y=1.35, up_hint=Vector((0.0, 0.0, 1.0))
        )

    bridge_pts = eval_catmull_rom([
        Vector((-0.0125, lens_y + 0.0005, lens_z + 0.007)),
        Vector((-0.005,  lens_y - 0.0022, lens_z + 0.010)),
        Vector(( 0.000,  lens_y - 0.0030, lens_z + 0.011)),
        Vector(( 0.005,  lens_y - 0.0022, lens_z + 0.010)),
        Vector(( 0.0125, lens_y + 0.0005, lens_z + 0.007)),
    ], num_samples=6)
    add_tube_along_points(bm_frame, bridge_pts, 0.0024, sections=5)

    objs.append(finalize_bmesh_to_obj("Glasses_Frame", bm_frame, mats["glasses_frame"], constant_weight("Head"), col))
    objs.append(finalize_bmesh_to_obj("Glasses_Lenses", bm_lens, mats["glasses_lens"], constant_weight("Head"), col))
    return objs


def build_stylized_hair(mats, col):
    """Layered modern tousled stylized developer hair (~1.70m crown height)."""
    bm = bmesh.new()

    cap = bmesh.new()
    bmesh.ops.create_uvsphere(cap, u_segments=16, v_segments=10, radius=1.0)
    head_c = Vector((0.0, 0.006, 1.530 + HEAD_DZ))

    to_del = []
    for v in cap.verts:
        p = v.co
        if p.y < 0.0:
            if abs(p.x) > 0.62 and p.y > -0.58:
                hairline_z = -0.22
            else:
                hairline_z = 0.16 + 0.24 * ((-p.y) ** 1.35) - 0.18 * (abs(p.x) ** 1.2)
            if p.z < hairline_z:
                to_del.append(v)
        else:
            nape_z = -0.60 + 0.20 * (abs(p.x) ** 1.4)
            if p.z < nape_z:
                to_del.append(v)
    bmesh.ops.delete(cap, geom=to_del, context='VERTS')

    for v in cap.verts:
        p = v.co.normalized()
        rx, ry, rz = 0.112, 0.121, 0.143
        if p.z > 0.25:
            cb = (p.z - 0.25) / 0.75
            rz += 0.012 * cb
            rx += 0.007 * cb
            ry += 0.009 * cb
        if p.y > 0.2 and p.z < -0.25:
            t = (-0.25 - p.z) / 0.45
            rx *= (1.0 - 0.12 * t)
            ry *= (1.0 - 0.08 * t)
        v.co = Vector((head_c.x + p.x * rx, head_c.y + p.y * ry, head_c.z + p.z * rz))

    vmap = {v.index: bm.verts.new(v.co) for v in cap.verts}
    for f in cap.faces:
        try:
            bm.faces.new([vmap[v.index] for v in f.verts])
        except ValueError:
            pass
    cap.free()

    locks = [
        (
            [(-0.048, -0.036, 1.662), (-0.010, -0.102, 1.656), (0.042, -0.114, 1.616), (0.080, -0.092, 1.568)],
            [0.020, 0.030, 0.025, 0.006], 1.28, 0.60
        ),
        (
            [(-0.028, -0.018, 1.678), (0.016, -0.094, 1.668), (0.068, -0.098, 1.624), (0.102, -0.068, 1.570)],
            [0.021, 0.031, 0.025, 0.006], 1.32, 0.58
        ),
        (
            [(-0.052, -0.062, 1.642), (-0.024, -0.112, 1.620), (0.008, -0.118, 1.584), (0.028, -0.114, 1.558)],
            [0.015, 0.022, 0.018, 0.005], 1.15, 0.55
        ),
        (
            [(-0.010, -0.056, 1.658), (0.024, -0.110, 1.630), (0.054, -0.108, 1.588), (0.068, -0.096, 1.556)],
            [0.016, 0.024, 0.019, 0.005], 1.18, 0.55
        ),
        (
            [(-0.048, -0.032, 1.656), (-0.084, -0.072, 1.626), (-0.105, -0.056, 1.576), (-0.104, -0.034, 1.532)],
            [0.018, 0.025, 0.020, 0.007], 1.20, 0.58
        ),
        (
            [(-0.056, -0.060, 1.628), (-0.078, -0.094, 1.598), (-0.090, -0.082, 1.558)],
            [0.015, 0.020, 0.006], 1.15, 0.55
        ),
        (
            [(-0.035,  0.022, 1.670), (0.008, -0.018, 1.690), (0.062, -0.038, 1.668), (0.104, -0.014, 1.610)],
            [0.022, 0.030, 0.026, 0.008], 1.35, 0.58
        ),
        (
            [(-0.058,  0.032, 1.654), (-0.016,  0.020, 1.688), (0.042,  0.014, 1.674), (0.098,  0.024, 1.616)],
            [0.022, 0.029, 0.025, 0.008], 1.30, 0.58
        ),
        (
            [(0.048, -0.010, 1.648), (0.102, -0.016, 1.612), (0.112, -0.008, 1.560), (0.104, -0.004, 1.518)],
            [0.019, 0.025, 0.019, 0.007], 1.20, 0.58
        ),
        (
            [(-0.042,  0.055, 1.648), (-0.090,  0.012, 1.638), (-0.110, -0.010, 1.584), (-0.104, -0.006, 1.524)],
            [0.019, 0.025, 0.020, 0.007], 1.20, 0.58
        ),
        # Back crown layered locks (tucked sleekly against the nape so clean 3/4 side silhouette!)
        (
            [(0.000,  0.048, 1.670), (0.002,  0.108, 1.628), (0.004,  0.120, 1.558), (0.000,  0.096, 1.482)],
            [0.024, 0.030, 0.025, 0.009], 1.40, 0.58
        ),
        (
            [(0.042,  0.050, 1.654), (0.070,  0.098, 1.612), (0.076,  0.106, 1.544), (0.060,  0.088, 1.480)],
            [0.022, 0.026, 0.021, 0.008], 1.30, 0.58
        ),
        (
            [(-0.042,  0.050, 1.654), (-0.070,  0.098, 1.612), (-0.076,  0.106, 1.544), (-0.060,  0.088, 1.480)],
            [0.022, 0.026, 0.021, 0.008], 1.30, 0.58
        ),
    ]

    for ctrl_pts, ctrl_radii, sx, sy in locks:
        shifted_ctrl = [(x, y, z + HEAD_DZ) for (x, y, z) in ctrl_pts]
        pts = eval_catmull_rom(shifted_ctrl, num_samples=6)
        radii = []
        m = len(ctrl_radii) - 1
        for i in range(len(pts)):
            u = (i / (len(pts) - 1)) * m
            idx = min(m - 1, int(math.floor(u)))
            f = u - idx
            radii.append(ctrl_radii[idx] * (1.0 - f) + ctrl_radii[idx + 1] * f)
        add_tube_along_points(bm, pts, radii, sections=6, scale_x=sx, scale_y=sy, diamond=0.28)

    return [finalize_bmesh_to_obj("Hair_Mesh", bm, mats["hair"], constant_weight("Head"), col)]


def build_hoodie_torso_and_details(mats, col):
    """
    Tailored charcoal tech hoodie with organic zero-step collar/hood transition,
    ribbed waist hem, kangaroo pocket, quarter-zip + #10B981 emerald accents.
    """
    objs = []

    # 1. Main Hoodie Torso (Z = 0.888 to 1.348 with sloped trapezius & scooped neckline)
    bm = bmesh.new()
    rings = [
        make_superellipse_ring(
            0.0, cy, z, rx, ry, n_seg=22, power=pw,
            front_scale=fs, back_scale=bs, z_tilt=zt
        )
        for z, cy, rx, ry, pw, fs, bs, zt in TORSO_SPECS
    ]
    add_loft_to_bm(bm, rings, cap_start=True, cap_end=True)
    objs.append(finalize_bmesh_to_obj("Hoodie_Torso", bm, mats["hoodie"], torso_weight_fn, col))

    # 2. Ribbed Waistband Hem (Z = 0.858 to 0.894 — drapes cleanly over hip level!)
    bm_rib = bmesh.new()
    rib_specs = [
        (0.858, 0.005, 0.141, 0.094),
        (0.876, 0.004, 0.144, 0.096),
        (0.894, 0.004, 0.146, 0.097),
    ]
    rib_rings = [make_superellipse_ring(0.0, cy, z, rx, ry, n_seg=22, power=2.3) for z, cy, rx, ry in rib_specs]
    add_loft_to_bm(bm_rib, rib_rings, cap_start=True, cap_end=True)
    objs.append(finalize_bmesh_to_obj("Hoodie_WaistRib", bm_rib, mats["hoodie_rib"], torso_weight_fn, col))

    # 3. Front Kangaroo Pocket (clean beveled pouch + subtle side entry trim)
    bm_pkt = bmesh.new()
    pkt_rows = [
        (0.902, 0.106, 0.005),
        (0.924, 0.112, 0.011),
        (0.980, 0.104, 0.012),
        (1.032, 0.085, 0.010),
        (1.052, 0.072, 0.004),
    ]
    n_u = 8
    grid_front, grid_back = [], []
    for z, half_w, thickness in pkt_rows:
        rf, rb = [], []
        for j in range(n_u + 1):
            u = -1.0 + 2.0 * (j / n_u)
            x = u * half_w
            edge_taper = math.sqrt(max(0.15, 1.0 - 0.72 * (u ** 4)))
            y_surf = torso_front_y(x, z)
            rf.append(bm_pkt.verts.new(Vector((x, y_surf - thickness * edge_taper, z))))
            rb.append(bm_pkt.verts.new(Vector((x, y_surf + 0.004, z))))
        grid_front.append(rf)
        grid_back.append(rb)

    nr = len(pkt_rows)
    for r in range(nr - 1):
        for c in range(n_u):
            bm_pkt.faces.new((grid_front[r][c], grid_front[r][c + 1], grid_front[r + 1][c + 1], grid_front[r + 1][c]))
            bm_pkt.faces.new((grid_back[r][c + 1], grid_back[r][c], grid_back[r + 1][c], grid_back[r + 1][c + 1]))
    for c in range(n_u):
        bm_pkt.faces.new((grid_back[0][c], grid_back[0][c + 1], grid_front[0][c + 1], grid_front[0][c]))
        bm_pkt.faces.new((grid_front[-1][c], grid_front[-1][c + 1], grid_back[-1][c + 1], grid_back[-1][c]))
    for r in range(nr - 1):
        bm_pkt.faces.new((grid_back[r][0], grid_front[r][0], grid_front[r + 1][0], grid_back[r + 1][0]))
        bm_pkt.faces.new((grid_front[r][-1], grid_back[r][-1], grid_back[r + 1][-1], grid_front[r + 1][-1]))
    objs.append(finalize_bmesh_to_obj("Hoodie_Pocket", bm_pkt, mats["hoodie"], torso_weight_fn, col))

    # Pocket hand-entry trim seams
    bm_ptrim = bmesh.new()
    for side in (-1.0, 1.0):
        pts = eval_catmull_rom([
            Vector((side * 0.108, torso_front_y(side * 0.108, 0.926) - 0.008, 0.926)),
            Vector((side * 0.101, torso_front_y(side * 0.101, 0.980) - 0.010, 0.980)),
            Vector((side * 0.083, torso_front_y(side * 0.083, 1.032) - 0.009, 1.032)),
        ], 5)
        add_tube_along_points(bm_ptrim, pts, 0.0030, sections=5)
    objs.append(finalize_bmesh_to_obj("Hoodie_PocketTrim", bm_ptrim, mats["hoodie_rib"], torso_weight_fn, col))

    # 4. Quarter-Zip Track + Crisp Emerald Zipper Pull
    bm_zip = bmesh.new()
    zip_pts = [
        Vector((0.0, torso_front_y(0.0, z) - 0.0025, z))
        for z in [1.084 + (1.334 - 1.084) * (k / 7.0) for k in range(8)]
    ]
    add_tube_along_points(bm_zip, zip_pts, 0.0040, sections=5, scale_x=1.4, scale_y=0.55)
    objs.append(finalize_bmesh_to_obj("Hoodie_ZipTrack", bm_zip, mats["hoodie_rib"], torso_weight_fn, col))

    bm_pull = bmesh.new()
    pull_z = 1.294
    pull_y = torso_front_y(0.0, pull_z) - 0.009
    bmesh.ops.create_cube(bm_pull, size=1.0)
    for v in bm_pull.verts:
        px = v.co.x * (0.0090 if v.co.z < 0 else 0.0068)
        py = v.co.y * 0.0048
        pz = v.co.z * 0.023
        v.co = (Euler((math.radians(-16), 0.0, 0.0), 'XYZ').to_matrix() @ Vector((px, py, pz))) + Vector((0.0, pull_y, pull_z))
    bmesh.ops.bevel(bm_pull, geom=list(bm_pull.edges), offset=0.0014, segments=1, affect='EDGES')
    objs.append(finalize_bmesh_to_obj("Hoodie_EmeraldPull", bm_pull, mats["emerald"], constant_weight("Chest"), col))

    # 5. Hoodie Drawstrings + Emerald Aglets
    bm_str = bmesh.new()
    bm_aglet = bmesh.new()
    for side in (-1.0, 1.0):
        s_pts = eval_catmull_rom([
            Vector((side * 0.033, torso_front_y(side * 0.033, 1.320) - 0.005, 1.320)),
            Vector((side * 0.036, torso_front_y(side * 0.036, 1.262) - 0.009, 1.262)),
            Vector((side * 0.034, torso_front_y(side * 0.034, 1.202) - 0.008, 1.202)),
            Vector((side * 0.036, torso_front_y(side * 0.036, 1.156) - 0.008, 1.156)),
        ], num_samples=7)
        add_tube_along_points(bm_str, s_pts[:-2], 0.0028, sections=5)
        add_tube_along_points(bm_aglet, s_pts[-3:], 0.0036, sections=5)
    objs.append(finalize_bmesh_to_obj("Hoodie_Drawstrings", bm_str, mats["hoodie_rib"], torso_weight_fn, col))
    objs.append(finalize_bmesh_to_obj("Hoodie_Aglets", bm_aglet, mats["emerald"], torso_weight_fn, col))

    # 6. Soft Sculpted Cowl Collar + Resting Hood Drape (ZERO boxy step!)
    # A. Tailored soft cowl collar rising smoothly out of the trapezius & hugging the neck
    bm_collar = bmesh.new()
    collar_specs = [
        (1.318, 0.006, 0.096, 0.080, 2.1, 0.96, 1.04, 0.010),
        (1.336, 0.006, 0.078, 0.072, 2.0, 0.96, 1.03, 0.012),
        (1.352, 0.007, 0.068, 0.066, 2.0, 0.95, 1.04, 0.013),
        (1.362, 0.007, 0.059, 0.060, 2.0, 0.95, 1.02, 0.012),
        (1.348, 0.005, 0.051, 0.053, 2.0, 0.98, 1.00, 0.008),  # rolled inner lip tucked against neck
    ]
    collar_rings = [
        make_superellipse_ring(
            0.0, cy, z, rx, ry, n_seg=20, power=pw,
            front_scale=fs, back_scale=bs, z_tilt=zt
        )
        for z, cy, rx, ry, pw, fs, bs, zt in collar_specs
    ]
    add_loft_to_bm(bm_collar, collar_rings, cap_start=True, cap_end=False)
    objs.append(finalize_bmesh_to_obj("Hoodie_Collar", bm_collar, mats["hoodie"], constant_weight("Chest"), col))

    # B. Smooth Resting Hood Drape blending organically from front collar edges over upper back
    bm_hood = bmesh.new()
    hood_pts = eval_catmull_rom([
        Vector((-0.036, -0.056, 1.326)),
        Vector((-0.072, -0.022, 1.338)),
        Vector((-0.094,  0.044, 1.330)),
        Vector((-0.066,  0.118, 1.298)),
        Vector(( 0.000,  0.142, 1.278)),
        Vector(( 0.066,  0.118, 1.298)),
        Vector(( 0.094,  0.044, 1.330)),
        Vector(( 0.072, -0.022, 1.338)),
        Vector(( 0.036, -0.056, 1.326)),
    ], num_samples=18)
    hood_radii = []
    for i in range(19):
        u = (i / 18.0) * 2.0 - 1.0  # -1 at left front lapel, 0 at rear center, +1 at right front lapel
        center_w = max(0.0, 1.0 - (u ** 2))
        hood_radii.append(0.011 + 0.042 * (center_w ** 0.85))
    add_tube_along_points(bm_hood, hood_pts, hood_radii, sections=10, scale_x=0.84, scale_y=1.18)

    # Secondary soft upper hood fold resting behind neck collar
    fold_pts = eval_catmull_rom([
        Vector((-0.056,  0.004, 1.356)),
        Vector((-0.060,  0.084, 1.352)),
        Vector(( 0.000,  0.112, 1.342)),
        Vector(( 0.060,  0.084, 1.352)),
        Vector(( 0.056,  0.004, 1.356)),
    ], num_samples=12)
    fold_r = [0.013 + 0.021 * (1.0 - ((i / 12.0) * 2.0 - 1.0) ** 2) for i in range(13)]
    add_tube_along_points(bm_hood, fold_pts, fold_r, sections=8, scale_x=0.78, scale_y=1.08)
    objs.append(finalize_bmesh_to_obj("Hoodie_Hood", bm_hood, mats["hoodie"], constant_weight("Chest"), col))

    # Darker recessed hood lining fold
    bm_hin = bmesh.new()
    in_pts = eval_catmull_rom([
        Vector((-0.050, 0.022, 1.354)),
        Vector((-0.044, 0.078, 1.350)),
        Vector(( 0.000, 0.096, 1.344)),
        Vector(( 0.044, 0.078, 1.350)),
        Vector(( 0.050, 0.022, 1.354)),
    ], num_samples=8)
    add_tube_along_points(bm_hin, in_pts, 0.013, sections=6)
    objs.append(finalize_bmesh_to_obj("Hoodie_HoodLining", bm_hin, mats["hoodie_rib"], constant_weight("Chest"), col))

    return objs


def build_neck_headphones(mats, col):
    """Sleek studio headphones draped cleanly over the sculpted collar & upper chest."""
    objs = []
    bm_body = bmesh.new()
    bm_pad = bmesh.new()
    bm_glow = bmesh.new()

    cup_z = 1.264
    cup_x = 0.086
    chest_y = torso_front_y(cup_x, cup_z)
    cup_y = chest_y - 0.026

    band_pts = eval_catmull_rom([
        Vector((-cup_x, cup_y + 0.008, cup_z + 0.022)),
        Vector((-0.094, -0.026, 1.342)),
        Vector((-0.068,  0.048, 1.364)),
        Vector(( 0.000,  0.072, 1.368)),
        Vector(( 0.068,  0.048, 1.364)),
        Vector(( 0.094, -0.026, 1.342)),
        Vector(( cup_x, cup_y + 0.008, cup_z + 0.022)),
    ], num_samples=16)
    add_tube_along_points(
        bm_body, band_pts, 0.0082, sections=6,
        scale_x=0.60, scale_y=1.40, up_hint=Vector((0.0, 0.0, 1.0))
    )

    for side in (-1.0, 1.0):
        cup_pos = Vector((side * cup_x, cup_y, cup_z))
        out_n = Vector((side * 0.34, -0.90, 0.26)).normalized()
        u_dir = Vector((0.0, 0.0, 1.0))
        u_dir = (u_dir - out_n * u_dir.dot(out_n)).normalized()
        r_dir = u_dir.cross(out_n).normalized()

        rings = []
        for dn, rw, rh in ((0.000, 0.028, 0.036), (0.010, 0.030, 0.038), (0.019, 0.025, 0.032), (0.022, 0.018, 0.023)):
            ring = [
                cup_pos + out_n * dn
                + r_dir * (math.cos(2 * math.pi * s / 12) * rw)
                + u_dir * (math.sin(2 * math.pi * s / 12) * rh)
                for s in range(12)
            ]
            rings.append(ring)
        add_loft_to_bm(bm_body, rings, cap_start=True, cap_end=True)

        pad_loop = [
            cup_pos - out_n * 0.006
            + r_dir * (math.cos(2 * math.pi * s / 12) * 0.023)
            + u_dir * (math.sin(2 * math.pi * s / 12) * 0.030)
            for s in range(12)
        ]
        add_tube_along_points(bm_pad, pad_loop, 0.0085, sections=6, closed=True)

        glow_loop = [
            cup_pos + out_n * 0.0225
            + r_dir * (math.cos(2 * math.pi * s / 12) * 0.017)
            + u_dir * (math.sin(2 * math.pi * s / 12) * 0.022)
            for s in range(12)
        ]
        add_tube_along_points(bm_glow, glow_loop, 0.0020, sections=5, closed=True)

    objs.append(finalize_bmesh_to_obj("Headphones_Body", bm_body, mats["glasses_frame"], constant_weight("Chest"), col))
    objs.append(finalize_bmesh_to_obj("Headphones_Pads", bm_pad, mats["hoodie_rib"], constant_weight("Chest"), col))
    objs.append(finalize_bmesh_to_obj("Headphones_LED", bm_glow, mats["emerald_glow"], constant_weight("Chest"), col))
    return objs


def build_arms_hands_and_watch(mats, col):
    """
    Continuous smooth-weighted hoodie sleeves, ribbed wrist cuffs + emerald piping,
    stylized hands & left smartwatch.
    """
    objs = []

    for side_str, sx in (("L", 1.0), ("R", -1.0)):
        p_sh, p_el = RIG_JOINTS[f"UpperArm_{side_str}"]
        _, p_wr = RIG_JOINTS[f"LowerArm_{side_str}"]
        p_cuff_top = p_el.lerp(p_wr, 0.83)
        p_cuff_end = p_el.lerp(p_wr, 0.99)

        # Single continuous sleeve (Shoulder -> 5-ring Elbow gusset -> Forearm cuff)
        p_sh_inner = p_sh + Vector((-sx * 0.026, 0.0, 0.012))
        c_pts = [
            p_sh_inner,
            p_sh,
            p_sh.lerp(p_el, 0.25),
            p_sh.lerp(p_el, 0.55),
            p_sh.lerp(p_el, 0.78),
            p_sh.lerp(p_el, 0.90),
            p_el,
            p_el.lerp(p_cuff_top, 0.11),
            p_el.lerp(p_cuff_top, 0.25),
            p_el.lerp(p_cuff_top, 0.58),
            p_cuff_top,
        ]
        r_specs = [
            (0.043, 0.047, 0.0, 0.000),
            (0.046, 0.049, 0.0, 0.000),
            (0.047, 0.048, 0.0, 0.000),
            (0.045, 0.046, 0.0, 0.001),
            (0.043, 0.045, 0.0, 0.002),
            (0.043, 0.046, 0.0, 0.005),
            (0.043, 0.047, 0.0, 0.006),  # rear elbow fullness keeps clean contour at 90° bend
            (0.042, 0.045, 0.0, 0.004),
            (0.041, 0.042, 0.0, 0.001),
            (0.039, 0.040, 0.0, 0.000),
            (0.036, 0.037, 0.0, 0.000),
        ]

        bm_slv = bmesh.new()
        add_continuous_limb_chain(bm_slv, c_pts, r_specs, n_seg=14, cap_start_r=0.022, cap_end_r=0.0)

        u_dir = (p_el - p_sh).normalized()
        l_dir = (p_wr - p_el).normalized()
        elbow_axis = (u_dir + l_dir).normalized()

        def make_sleeve_weight(s_str, p_shoulder, p_elbow, e_axis, sign_x):
            def wfn(co: Vector):
                s_el = (co - p_elbow).dot(e_axis)
                w_low = smoothstep(-0.046, 0.046, s_el)
                w_up = 1.0 - w_low
                inward = (p_shoulder.x - co.x) * sign_x
                if inward > -0.012 and co.z > p_shoulder.z - 0.040:
                    w_ch = (
                        0.55
                        * smoothstep(-0.012, 0.030, inward)
                        * smoothstep(p_shoulder.z - 0.040, p_shoulder.z + 0.025, co.z)
                    )
                    w_up *= (1.0 - w_ch)
                    return {"Chest": w_ch, f"UpperArm_{s_str}": w_up, f"LowerArm_{s_str}": w_low}
                return {f"UpperArm_{s_str}": w_up, f"LowerArm_{s_str}": w_low}
            return wfn

        objs.append(finalize_bmesh_to_obj(
            f"Sleeve_{side_str}_Mesh", bm_slv, mats["hoodie"],
            make_sleeve_weight(side_str, p_sh, p_el, elbow_axis, sx), col
        ))

        # Ribbed Wrist Cuff + Emerald Cuff Piping Ring
        bm_cuff = bmesh.new()
        add_continuous_limb_chain(
            bm_cuff,
            [p_cuff_top, p_cuff_top.lerp(p_cuff_end, 0.5), p_cuff_end],
            [(0.035, 0.035, 0.0, 0.0), (0.033, 0.033, 0.0, 0.0), (0.031, 0.031, 0.0, 0.0)],
            n_seg=14
        )
        objs.append(finalize_bmesh_to_obj(
            f"WristCuff_{side_str}_Mesh", bm_cuff, mats["hoodie_rib"], constant_weight(f"LowerArm_{side_str}"), col
        ))

        arm_dir = (p_wr - p_el).normalized()
        y_d = (Vector((0.0, 1.0, 0.0)) - arm_dir * arm_dir.y).normalized()
        x_d = y_d.cross(arm_dir).normalized()
        piping_pts = [
            p_cuff_end + (x_d * math.cos(2 * math.pi * s / 14) + y_d * math.sin(2 * math.pi * s / 14)) * 0.032
            for s in range(14)
        ]
        bm_pipe = bmesh.new()
        add_tube_along_points(bm_pipe, piping_pts, 0.0029, sections=5, closed=True)
        objs.append(finalize_bmesh_to_obj(
            f"CuffPiping_{side_str}_Mesh", bm_pipe, mats["emerald"], constant_weight(f"LowerArm_{side_str}"), col
        ))

        # Stylized Sculpted Hand
        bm_hand = bmesh.new()
        p_hand_end = RIG_JOINTS[f"Hand_{side_str}"][1]
        h_dir = (p_hand_end - p_wr).normalized()
        fwd = Vector((0.0, -1.0, 0.0))
        fwd = (fwd - h_dir * fwd.dot(h_dir)).normalized()
        out = fwd.cross(h_dir).normalized()
        if out.x * sx < 0:
            out = -out

        palm_specs = [
            (-0.022, 0.021, 0.023, 0.000,  0.000),
            ( 0.000, 0.019, 0.022, 0.000,  0.000),
            ( 0.022, 0.016, 0.029, 0.000, -0.002),
            ( 0.050, 0.014, 0.032, 0.000, -0.003),
            ( 0.068, 0.012, 0.030, 0.000, -0.002),
        ]
        palm_rings = []
        for d, rt, rw, oo, of in palm_specs:
            c = p_wr + h_dir * d + out * oo + fwd * of
            ring = []
            for s in range(12):
                a = 2.0 * math.pi * s / 12
                ca, sa = math.cos(a), math.sin(a)
                st = math.copysign(abs(ca) ** 0.85, ca) * rt
                sw = math.copysign(abs(sa) ** 0.85, sa) * rw
                ring.append(c + out * st + fwd * sw)
            palm_rings.append(ring)
        add_loft_to_bm(bm_hand, palm_rings, cap_start=True, cap_end=True)

        finger_specs = [
            ( 0.020, 0.055, 0.0076, 0.0056, 0.015),
            ( 0.007, 0.060, 0.0078, 0.0058, 0.018),
            (-0.007, 0.056, 0.0074, 0.0055, 0.020),
            (-0.019, 0.046, 0.0066, 0.0050, 0.021),
        ]
        for f_off, f_len, r0, r1, curl in finger_specs:
            base_pt = p_wr + h_dir * 0.064 + fwd * f_off
            f_pts = eval_catmull_rom([
                base_pt,
                base_pt + h_dir * (f_len * 0.50) - out * (curl * 0.28),
                base_pt + h_dir * (f_len * 0.84) - out * (curl * 0.78),
                base_pt + h_dir * (f_len * 1.00) - out * (curl * 1.12),
            ], num_samples=4)
            f_radii = [r0 * (1.0 - i / 4.0) + r1 * (i / 4.0) for i in range(5)]
            add_tube_along_points(bm_hand, f_pts, f_radii, sections=6)

        th_base = p_wr + h_dir * 0.024 + fwd * 0.022 - out * 0.006
        th_pts = eval_catmull_rom([
            th_base,
            th_base + h_dir * 0.024 + fwd * 0.021 - out * 0.008,
            th_base + h_dir * 0.046 + fwd * 0.030 - out * 0.014,
            th_base + h_dir * 0.060 + fwd * 0.032 - out * 0.019,
        ], num_samples=4)
        add_tube_along_points(bm_hand, th_pts, [0.0098, 0.0092, 0.0084, 0.0074, 0.0062], sections=6)

        objs.append(finalize_bmesh_to_obj(
            f"Hand_{side_str}_Mesh", bm_hand, mats["skin"], constant_weight(f"Hand_{side_str}"), col
        ))

        # Sleek Smartwatch on Left Wrist
        if side_str == "L":
            bm_strap = bmesh.new()
            bm_case = bmesh.new()
            bm_screen = bmesh.new()

            w_center = p_wr + h_dir * 0.006
            strap_pts = [
                w_center + (out * math.cos(2 * math.pi * s / 12) * 0.0225 + fwd * math.sin(2 * math.pi * s / 12) * 0.0255)
                for s in range(12)
            ]
            add_tube_along_points(bm_strap, strap_pts, 0.0036, sections=5, closed=True, scale_x=0.55, scale_y=1.6)

            case_center = w_center + out * 0.0235
            basis = Matrix(((fwd.x, h_dir.x, out.x), (fwd.y, h_dir.y, out.y), (fwd.z, h_dir.z, out.z)))
            bmesh.ops.create_cube(bm_case, size=1.0)
            for v in bm_case.verts:
                v.co = (basis @ Vector((v.co.x * 0.022, v.co.y * 0.027, v.co.z * 0.0070))) + case_center
            bmesh.ops.bevel(bm_case, geom=list(bm_case.edges), offset=0.0020, segments=1, affect='EDGES')

            bmesh.ops.create_cube(bm_screen, size=1.0)
            for v in bm_screen.verts:
                v.co = (basis @ Vector((v.co.x * 0.014, v.co.y * 0.0058, v.co.z * 0.0016))) + case_center + out * 0.0036 + h_dir * 0.002
            objs.append(finalize_bmesh_to_obj("Watch_Strap", bm_strap, mats["hoodie_rib"], constant_weight("Hand_L"), col))
            objs.append(finalize_bmesh_to_obj("Watch_Case", bm_case, mats["glasses_frame"], constant_weight("Hand_L"), col))
            objs.append(finalize_bmesh_to_obj("Watch_Glow", bm_screen, mats["emerald_glow"], constant_weight("Hand_L"), col))

    return objs


def build_joggers_and_sneakers(mats, col):
    """Continuous smooth-weighted tapered dark joggers + crisp matte-black sneakers with white soles."""
    objs = []

    # 1. Soft Jogger Pelvis/Seat Core (bottom Z = 0.814 -> 0.065m below hip Z = 0.879m!)
    bm_pelvis = bmesh.new()
    pelvis_specs = [
        (0.814, 0.008, 0.044, 0.060, 2.0),
        (0.842, 0.008, 0.112, 0.080, 2.1),
        (0.879, 0.007, 0.136, 0.090, 2.2),
        (0.910, 0.006, 0.134, 0.088, 2.2),
    ]
    p_rings = [
        make_superellipse_ring(0.0, cy, z, rx, ry, n_seg=14, power=pw, front_scale=0.92, back_scale=1.08)
        for z, cy, rx, ry, pw in pelvis_specs
    ]
    add_loft_to_bm(bm_pelvis, p_rings, cap_start=True, cap_end=True)
    objs.append(finalize_bmesh_to_obj("Joggers_Pelvis", bm_pelvis, mats["joggers"], constant_weight("Pelvis"), col))

    # 2. Continuous Tapered Jogger Legs + Sneakers
    for side_str, sx in (("L", 1.0), ("R", -1.0)):
        p_hip, p_knee = RIG_JOINTS[f"Thigh_{side_str}"]
        _, p_ank = RIG_JOINTS[f"Shin_{side_str}"]
        p_jcuff_top = p_knee.lerp(p_ank, 0.82)
        p_jcuff_end = p_knee.lerp(p_ank, 0.935)

        leg_pts = [
            p_hip + Vector((-sx * 0.012, 0.004, 0.026)),
            p_hip + Vector((-sx * 0.006, 0.002, 0.000)),
            p_hip.lerp(p_knee, 0.25),
            p_hip.lerp(p_knee, 0.55),
            p_hip.lerp(p_knee, 0.82),
            p_hip.lerp(p_knee, 0.93),
            p_knee,
            p_knee.lerp(p_jcuff_top, 0.09),
            p_knee.lerp(p_jcuff_top, 0.22),
            p_knee.lerp(p_jcuff_top, 0.55),
            p_jcuff_top,
        ]
        # Clean athletic jogger taper (thigh underside radius 0.070 -> 0.056m for flush 0.46m seat contact!)
        leg_specs = [
            (0.068, 0.068, 0.0,  0.000),
            (0.072, 0.070, 0.0,  0.000),
            (0.070, 0.069, 0.0,  0.001),
            (0.064, 0.064, 0.0,  0.000),
            (0.058, 0.058, 0.0, -0.002),
            (0.056, 0.057, 0.0, -0.004),
            (0.055, 0.057, 0.0, -0.005),
            (0.054, 0.056, 0.0, -0.002),
            (0.053, 0.055, 0.0,  0.003),
            (0.049, 0.051, 0.0,  0.004),
            (0.041, 0.042, 0.0,  0.000),
        ]

        bm_leg = bmesh.new()
        add_continuous_limb_chain(bm_leg, leg_pts, leg_specs, n_seg=14, cap_start_r=0.040, cap_end_r=0.0)

        t_dir = (p_knee - p_hip).normalized()
        s_dir = (p_ank - p_knee).normalized()
        knee_axis = (t_dir + s_dir).normalized()

        def make_leg_weight(s_str, p_k, k_axis):
            def wfn(co: Vector):
                s_k = (co - p_k).dot(k_axis)
                w_shin = smoothstep(-0.052, 0.052, s_k)
                w_thigh = 1.0 - w_shin
                return {f"Thigh_{s_str}": w_thigh, f"Shin_{s_str}": w_shin}
            return wfn

        objs.append(finalize_bmesh_to_obj(
            f"Leg_{side_str}_Mesh", bm_leg, mats["joggers"], make_leg_weight(side_str, p_knee, knee_axis), col
        ))

        # Ribbed Jogger Ankle Cuff + Dark Ankle Sock
        bm_jc = bmesh.new()
        add_continuous_limb_chain(
            bm_jc,
            [p_jcuff_top, p_jcuff_top.lerp(p_jcuff_end, 0.5), p_jcuff_end],
            [(0.039, 0.039, 0.0, 0.0), (0.036, 0.036, 0.0, 0.0), (0.034, 0.034, 0.0, 0.0)],
            n_seg=12
        )
        objs.append(finalize_bmesh_to_obj(
            f"JoggerCuff_{side_str}_Mesh", bm_jc, mats["hoodie_rib"], constant_weight(f"Shin_{side_str}"), col
        ))

        bm_sock = bmesh.new()
        add_continuous_limb_chain(
            bm_sock,
            [p_knee.lerp(p_ank, 0.89), p_ank, p_ank + Vector((0.0, 0.0, -0.024))],
            [(0.031, 0.032, 0.0, 0.0), (0.030, 0.032, 0.0, 0.0), (0.028, 0.030, 0.0, 0.0)],
            n_seg=12
        )
        objs.append(finalize_bmesh_to_obj(
            f"AnkleSock_{side_str}_Mesh", bm_sock, mats["hoodie_rib"], constant_weight(f"Shin_{side_str}"), col
        ))

        # 3. Minimalist Matte-Black Sneakers with Crisp White Sole (flat at Z = 0.000m!)
        fx = p_ank.x

        def shoe_outline(ang, scale_w=1.0, scale_l=1.0, heel_flare=0.0):
            ca, sa = math.cos(ang), math.sin(ang)
            if sa < 0.0:
                t = -sa
                y = -0.172 * (t ** 0.92) * scale_l
                w_profile = 0.052 * (1.0 - 0.16 * (t ** 2.2) + 0.08 * math.sin(t * math.pi))
                x = fx - sx * 0.005 * (t ** 1.4) + ca * w_profile * scale_w
            else:
                t = sa
                y = (0.082 + heel_flare * t) * (t ** 0.95) * scale_l
                w_profile = 0.044 * (1.0 - 0.12 * (t ** 1.8))
                x = fx + ca * w_profile * scale_w
            return x, y

        n_shoe = 16
        angs = [2.0 * math.pi * i / n_shoe for i in range(n_shoe)]

        # Thin Dark Outsole Wafer (Z = 0.000 to 0.007)
        bm_out = bmesh.new()
        out_rings = []
        for z, sw, sl in ((0.000, 0.96, 0.98), (0.007, 1.00, 1.00)):
            ring = []
            for a in angs:
                x, y = shoe_outline(a, sw, sl, heel_flare=0.004)
                toe_lift = 0.004 * max(0.0, (-y - 0.115) / 0.057) ** 1.6
                ring.append(Vector((x, y, z + toe_lift)))
            out_rings.append(ring)
        add_loft_to_bm(bm_out, out_rings, cap_start=True, cap_end=True)
        objs.append(finalize_bmesh_to_obj(
            f"Sneaker_Outsole_{side_str}", bm_out, mats["sneaker_upper"], constant_weight(f"Foot_{side_str}"), col
        ))

        # Crisp White Sculpted Athletic Midsole (Z = 0.006 to 0.036)
        bm_sole = bmesh.new()
        sole_rings = []
        for z, sw, sl, hf in ((0.006, 1.00, 1.00, 0.005), (0.018, 1.03, 1.01, 0.006), (0.031, 1.00, 0.99, 0.002), (0.036, 0.96, 0.96, 0.000)):
            ring = []
            for a in angs:
                x, y = shoe_outline(a, sw, sl, heel_flare=hf)
                toe_lift = 0.005 * max(0.0, (-y - 0.110) / 0.062) ** 1.6
                heel_rise = 0.006 * max(0.0, (y + 0.01) / 0.095) if z > 0.020 else 0.0
                ring.append(Vector((x, y, z + toe_lift + heel_rise)))
            sole_rings.append(ring)
        add_loft_to_bm(bm_sole, sole_rings, cap_start=True, cap_end=True)
        objs.append(finalize_bmesh_to_obj(
            f"Sneaker_Midsole_{side_str}", bm_sole, mats["sneaker_sole"], constant_weight(f"Foot_{side_str}"), col
        ))

        # Matte-Black Knit Upper + Minimalist Lace Bars
        bm_up = bmesh.new()
        up_rings = []
        for th, sw, sl, zb, tdrop in (
            (0.00, 0.96, 0.96, 0.033, 0.000),
            (0.28, 0.94, 0.92, 0.054, 0.007),
            (0.55, 0.87, 0.78, 0.072, 0.021),
            (0.80, 0.78, 0.56, 0.088, 0.022),
            (1.00, 0.70, 0.44, 0.100, 0.010),
        ):
            ring = []
            for a in angs:
                x, y = shoe_outline(a, sw, sl)
                if y < 0.006:
                    y = y * (1.0 - 0.58 * (th ** 1.35)) + 0.006 * (0.58 * (th ** 1.35))
                    z_here = zb - tdrop * max(0.0, (-y) / 0.145)
                else:
                    z_here = zb + 0.006 * th
                if th > 0.65:
                    blend = (th - 0.65) / 0.35
                    x = x * (1.0 - blend) + (fx + math.cos(a) * 0.037) * blend
                    y = y * (1.0 - blend) + (0.006 + math.sin(a) * 0.045) * blend
                    z_here = zb + (0.011 if math.sin(a) < -0.5 else (0.006 if math.sin(a) > 0.5 else -0.004))
                ring.append(Vector((x, y, z_here)))
            up_rings.append(ring)
        add_loft_to_bm(bm_up, up_rings, cap_start=True, cap_end=True)

        for k in range(3):
            ly = -0.048 - k * 0.020
            lz = 0.088 - k * 0.0095
            l_pts = eval_catmull_rom([
                Vector((fx - 0.022, ly, lz - 0.004)),
                Vector((fx,         ly, lz + 0.002)),
                Vector((fx + 0.022, ly, lz - 0.004)),
            ], 4)
            add_tube_along_points(bm_up, l_pts, 0.0032, sections=5)

        objs.append(finalize_bmesh_to_obj(
            f"Sneaker_Upper_{side_str}", bm_up, mats["sneaker_upper"], constant_weight(f"Foot_{side_str}"), col
        ))

        # Crisp Emerald Heel Pull Tab + Subtle Glowing Heel Accent Notch
        bm_tab = bmesh.new()
        tab_pts = eval_catmull_rom([
            Vector((fx, 0.056, 0.088)),
            Vector((fx, 0.068, 0.106)),
            Vector((fx, 0.075, 0.116)),
            Vector((fx, 0.063, 0.116)),
            Vector((fx, 0.051, 0.100)),
        ], num_samples=6)
        add_tube_along_points(bm_tab, tab_pts, 0.0040, sections=5, scale_x=1.8, scale_y=0.65)
        objs.append(finalize_bmesh_to_obj(
            f"Sneaker_EmeraldTab_{side_str}", bm_tab, mats["emerald"], constant_weight(f"Foot_{side_str}"), col
        ))

        bm_acc = bmesh.new()
        bmesh.ops.create_cube(bm_acc, size=1.0)
        for v in bm_acc.verts:
            v.co = Vector((
                fx + sx * (0.044 + v.co.x * 0.0045),
                0.042 + v.co.y * 0.026,
                0.021 + v.co.z * 0.0062,
            ))
        bmesh.ops.bevel(bm_acc, geom=list(bm_acc.edges), offset=0.0014, segments=1, affect='EDGES')
        objs.append(finalize_bmesh_to_obj(
            f"Sneaker_HeelAccent_{side_str}", bm_acc, mats["emerald_glow"], constant_weight(f"Foot_{side_str}"), col
        ))

    return objs


# ---------------------------------------------------------------------------
# Armature Construction & Binding
# ---------------------------------------------------------------------------

def build_armature(col):
    arm_data = bpy.data.armatures.new("Char_Armature_Data")
    arm_obj = bpy.data.objects.new("Char_Armature", arm_data)
    col.objects.link(arm_obj)

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')

    edit_bones = {}
    for bname, (head, tail) in RIG_JOINTS.items():
        eb = arm_data.edit_bones.new(bname)
        eb.head = head.copy()
        eb.tail = tail.copy()
        edit_bones[bname] = eb

    for bname, pname in RIG_PARENTS.items():
        if pname:
            edit_bones[bname].parent = edit_bones[pname]
            is_chain = (
                (edit_bones[bname].head - edit_bones[pname].tail).length < 1e-4
                and bname != "Pelvis"
            )
            edit_bones[bname].use_connect = is_chain

    for bname, eb in edit_bones.items():
        if bname in ("Root", "Pelvis", "Spine", "Chest", "Neck", "Head"):
            eb.align_roll(Vector((0.0, -1.0, 0.0)))
        elif bname.startswith("Foot_"):
            eb.align_roll(Vector((0.0, 0.0, -1.0)))
        else:
            eb.align_roll(Vector((0.0, 1.0, 0.0)))

    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in arm_obj.pose.bones:
        # Hands use YXZ so Y-pronation runs first, then clean X pitch toward keys & Z alignment
        pb.rotation_mode = 'YXZ' if pb.name.startswith("Hand_") else 'XYZ'
    return arm_obj


def join_and_bind_character(part_objs, arm_obj):
    bpy.ops.object.select_all(action='DESELECT')
    for o in part_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = part_objs[0]
    bpy.ops.object.join()

    char_mesh_obj = bpy.context.view_layer.objects.active
    char_mesh_obj.name = "Dev_Character"
    char_mesh_obj.data.name = "Dev_Character_Mesh"

    char_mesh_obj.parent = arm_obj
    mod = char_mesh_obj.modifiers.new(name="Armature", type='ARMATURE')
    mod.object = arm_obj
    mod.use_vertex_groups = True
    return char_mesh_obj


# ---------------------------------------------------------------------------
# Pose Calibration & 4 Clean Baked NLA Animation Clips
# ---------------------------------------------------------------------------

def reset_pose(arm_obj):
    for pb in arm_obj.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def set_bone(arm_obj, bname, rot_deg=(0.0, 0.0, 0.0), loc=None):
    pb = arm_obj.pose.bones[bname]
    pb.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    if loc is not None:
        pb.location = loc


def world_offset_to_bone_local(arm_obj, bname, world_delta: Vector) -> Vector:
    rot_inv = arm_obj.data.bones[bname].matrix_local.to_3x3().inverted()
    return rot_inv @ world_delta


def key_all_bones(arm_obj, frame: int):
    for pb in arm_obj.pose.bones:
        pb.keyframe_insert(data_path="rotation_euler", frame=frame)
        if pb.name == "Pelvis":
            pb.keyframe_insert(data_path="location", frame=frame)


def push_action_to_nla(arm_obj, action, track_name: str, frame_start: int, frame_end: int):
    action.use_frame_range = True
    action.frame_start = frame_start
    action.frame_end = frame_end
    for fc in action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = 'BEZIER'
            kp.handle_left_type = 'AUTO_CLAMPED'
            kp.handle_right_type = 'AUTO_CLAMPED'

    track = arm_obj.animation_data.nla_tracks.new()
    track.name = track_name
    track.mute = True  # keep muted while authoring remaining clips so view_layer.update() never cross-bleeds!
    strip = track.strips.new(track_name, frame_start, action)
    strip.frame_start = frame_start
    strip.frame_end = frame_end
    strip.action_frame_start = frame_start
    strip.action_frame_end = frame_end
    return track, strip


def eval_current_pose_min_z(arm_obj, char_mesh_obj) -> float:
    """Measure exact minimum world Z of the deformed character mesh in current pose."""
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    eval_obj = char_mesh_obj.evaluated_get(deps)
    eval_mesh = eval_obj.to_mesh()
    mw = eval_obj.matrix_world
    min_z = min((mw @ v.co).z for v in eval_mesh.vertices)
    eval_obj.to_mesh_clear()
    return min_z


def ground_pelvis_to_floor(arm_obj, char_mesh_obj, base_pelvis_world_delta: Vector, target_z: float = 0.0):
    """Adjust Pelvis Z delta so the lowest sneaker sole vertex rests EXACTLY on target_z."""
    set_bone(
        arm_obj, "Pelvis",
        rot_deg=tuple(math.degrees(a) for a in arm_obj.pose.bones["Pelvis"].rotation_euler),
        loc=world_offset_to_bone_local(arm_obj, "Pelvis", base_pelvis_world_delta),
    )
    min_z = eval_current_pose_min_z(arm_obj, char_mesh_obj)
    corrected = Vector((base_pelvis_world_delta.x, base_pelvis_world_delta.y, base_pelvis_world_delta.z - (min_z - target_z)))
    set_bone(
        arm_obj, "Pelvis",
        rot_deg=tuple(math.degrees(a) for a in arm_obj.pose.bones["Pelvis"].rotation_euler),
        loc=world_offset_to_bone_local(arm_obj, "Pelvis", corrected),
    )
    return corrected


def create_animations(arm_obj, char_mesh_obj):
    arm_obj.animation_data_create()
    arm_obj.animation_data.use_nla = False  # isolate authoring from prior NLA tracks!

    # -----------------------------------------------------------------------
    # Shared Pose Builders (guarantees 100% EXACT pose match at SitDown seams!)
    # -----------------------------------------------------------------------

    def pose_idle(breath: float, sway: float, head_yaw: float, head_pitch: float, head_roll: float):
        reset_pose(arm_obj)
        pelvis_delta = Vector((0.006 * sway, 0.0, -0.001 + 0.002 * breath))
        set_bone(
            arm_obj, "Pelvis",
            rot_deg=(0.5, 2.0 * sway, -1.2 * sway),
            loc=world_offset_to_bone_local(arm_obj, "Pelvis", pelvis_delta),
        )
        set_bone(arm_obj, "Thigh_L", rot_deg=(-2.0, 0.0, -2.5))
        set_bone(arm_obj, "Shin_L",  rot_deg=(3.5, 0.0, 0.0))
        set_bone(arm_obj, "Foot_L",  rot_deg=(-1.5, -3.5, 0.0))

        set_bone(arm_obj, "Thigh_R", rot_deg=(-1.5, 0.0, 2.5))
        set_bone(arm_obj, "Shin_R",  rot_deg=(2.8, 0.0, 0.0))
        set_bone(arm_obj, "Foot_R",  rot_deg=(-1.3, 3.5, 0.0))

        set_bone(arm_obj, "Spine", rot_deg=(1.0 - 1.2 * breath, -1.5 * sway, 0.8 * sway))
        set_bone(arm_obj, "Chest", rot_deg=(-0.6 - 1.8 * breath, -1.0 * sway, 0.5 * sway))
        set_bone(arm_obj, "Neck",  rot_deg=(0.8 + 0.8 * breath, head_yaw * 0.30, head_roll * 0.30))
        set_bone(arm_obj, "Head",  rot_deg=(head_pitch + 0.8 * breath, head_yaw * 0.70, head_roll * 0.70))

        set_bone(arm_obj, "UpperArm_L", rot_deg=(-2.5 - 1.4 * breath, 0.0, -3.2 - 1.0 * breath))
        set_bone(arm_obj, "LowerArm_L", rot_deg=(-12.5 - 2.0 * breath, 0.0, 3.2))
        set_bone(arm_obj, "Hand_L",     rot_deg=(0.0, 8.0, 4.0))

        set_bone(arm_obj, "UpperArm_R", rot_deg=(-1.8 - 1.4 * breath, 0.0, 3.2 + 1.0 * breath))
        set_bone(arm_obj, "LowerArm_R", rot_deg=(-11.5 - 2.0 * breath, 0.0, -3.2))
        set_bone(arm_obj, "Hand_R",     rot_deg=(0.0, -8.0, -4.0))

    # Exact seated calibration:
    # - Hip standing = 0.879m; seated pelvis Z = 0.531m puts thigh/pelvis underside
    #   cleanly ON Z = 0.460m chair cushion!
    # - Thigh (-86.5°) + Pelvis (-2.0°) puts knees at ~0.525m; vertical Shin (+88.5°,
    #   0.430m long) plants sneaker soles EXACTLY flat on Z = 0.000m!
    # - Forearms clear cleanly ABOVE Z = 0.724m desk edge, hands hover & tap right
    #   at Z = 0.755..0.766m over the mechanical keyboard at Y = -0.42m!
    SIT_PELVIS_Y = 0.014
    SIT_PELVIS_DZ = -0.348

    def pose_sit(tap_l: float, tap_r: float, head_yaw: float, head_pitch: float, breath: float):
        reset_pose(arm_obj)
        set_bone(
            arm_obj, "Pelvis",
            rot_deg=(-2.0, 0.0, 0.0),
            loc=world_offset_to_bone_local(arm_obj, "Pelvis", Vector((0.0, SIT_PELVIS_Y, SIT_PELVIS_DZ))),
        )
        set_bone(arm_obj, "Thigh_L", rot_deg=(-86.5, -2.5, -3.4))
        set_bone(arm_obj, "Shin_L",  rot_deg=(88.5, 0.0, 0.8))
        set_bone(arm_obj, "Foot_L",  rot_deg=(0.0, -3.0, 0.0))

        set_bone(arm_obj, "Thigh_R", rot_deg=(-86.5, 2.5, 3.4))
        set_bone(arm_obj, "Shin_R",  rot_deg=(88.5, 0.0, -0.8))
        set_bone(arm_obj, "Foot_R",  rot_deg=(0.0, 3.0, 0.0))

        set_bone(arm_obj, "Spine", rot_deg=(4.8 - 0.8 * breath, head_yaw * 0.05, 0.0))
        set_bone(arm_obj, "Chest", rot_deg=(3.2 - 1.2 * breath, head_yaw * 0.08, 0.0))
        set_bone(arm_obj, "Neck",  rot_deg=(-2.0 + head_pitch * 0.35, head_yaw * 0.34, -head_yaw * 0.05))
        set_bone(arm_obj, "Head",  rot_deg=(-0.5 + head_pitch * 0.65, head_yaw * 0.58, -head_yaw * 0.08))

        # Forearms clear cleanly above 0.724m desktop; YXZ hands pronate flat & tap gently onto 0.755m keys
        set_bone(arm_obj, "UpperArm_L", rot_deg=(-38.0 - 0.8 * tap_l, -4.0, -2.0))
        set_bone(arm_obj, "LowerArm_L", rot_deg=(-61.0 - 2.4 * tap_l,  0.0, 24.5))
        set_bone(arm_obj, "Hand_L",     rot_deg=(  5.5 + 6.5 * tap_l, 84.0, -7.0))

        set_bone(arm_obj, "UpperArm_R", rot_deg=(-38.0 - 0.8 * tap_r,  4.0,  2.0))
        set_bone(arm_obj, "LowerArm_R", rot_deg=(-61.0 - 2.4 * tap_r,  0.0, -24.5))
        set_bone(arm_obj, "Hand_R",     rot_deg=(  5.5 + 6.5 * tap_r, -84.0,  7.0))

    # Calibrate SIT_PELVIS_DZ once on the actual evaluated mesh so soles sit on Z = 0.000m!
    pose_sit(0.0, 0.6, 0.0, 3.5, 0.0)
    sit_min_z = eval_current_pose_min_z(arm_obj, char_mesh_obj)
    SIT_PELVIS_DZ -= sit_min_z
    print(f"[CALIB] Auto-grounded SitTyping Pelvis DZ={SIT_PELVIS_DZ:.4f}m (raw sole min_z was {sit_min_z:+.4f}m)")

    # Canonical seam parameters so SitDown[0]==Idle[0] and SitDown[20]==SitTyping[0]!
    IDLE_F0 = (0.0, 0.0, 0.0, 0.0, 0.0)
    SIT_F0 = (0.0, 0.6, 0.0, 3.5, 0.0)

    # -----------------------------------------------------------------------
    # 1. IDLE (Frames 0..72 @ 24fps = 3.00s seamless loop)
    # -----------------------------------------------------------------------
    act_idle = bpy.data.actions.new("Idle")
    arm_obj.animation_data.action = act_idle

    for f, br, sw, hy, hp, hr in [
        ( 0, *IDLE_F0),
        (12,  1.0,  0.7,   5.5, -1.5,  1.8),
        (24,  0.2,  1.0,  11.5, -1.0,  3.0),
        (36, -0.8,  0.2,   5.0,  0.5,  1.5),
        (48,  0.8, -0.8,  -7.5, -1.0, -2.0),
        (60,  0.2, -0.5,  -4.0,  0.5, -1.0),
        (72, *IDLE_F0),
    ]:
        pose_idle(br, sw, hy, hp, hr)
        key_all_bones(arm_obj, f)
    push_action_to_nla(arm_obj, act_idle, "Idle", 0, 72)

    # -----------------------------------------------------------------------
    # 2. WALK (Frames 0..24 @ 24fps = 1.00s seamless loop)
    # -----------------------------------------------------------------------
    act_walk = bpy.data.actions.new("Walk")
    arm_obj.animation_data.action = act_walk

    walk_poses = [
        (0, {
            "pelvis_z": -0.014, "pelvis_rot": (3.0, -7.0, 2.5),
            "spine": (3.0, 3.0, -1.5), "chest": (2.0, 7.0, -1.5),
            "head": (-3.0, -2.0, 0.5),
            "thigh_R": -28.0, "shin_R":  6.0, "foot_R": -10.0,
            "thigh_L":  22.0, "shin_L": 14.0, "foot_L":  20.0,
            "uarm_L":  -24.0, "larm_L": -26.0,
            "uarm_R":   20.0, "larm_R": -14.0,
        }),
        (3, {
            "pelvis_z": -0.032, "pelvis_rot": (4.5, -4.5, 3.5),
            "spine": (3.5, 2.0, -2.0), "chest": (2.5, 5.0, -2.0),
            "head": (-2.0, -1.0, 0.0),
            "thigh_R": -18.0, "shin_R": 18.0, "foot_R":   0.0,
            "thigh_L":  16.0, "shin_L": 36.0, "foot_L":  24.0,
            "uarm_L":  -16.0, "larm_L": -30.0,
            "uarm_R":   16.0, "larm_R": -18.0,
        }),
        (6, {
            "pelvis_z": -0.003, "pelvis_rot": (2.5,  0.0, 2.0),
            "spine": (2.5, 0.0, -1.0), "chest": (1.5, 0.0, -1.0),
            "head": (-2.5, 0.0, 0.0),
            "thigh_R":  -2.0, "shin_R":  5.0, "foot_R":  -3.0,
            "thigh_L": -10.0, "shin_L": 48.0, "foot_L":  10.0,
            "uarm_L":   -2.0, "larm_L": -18.0,
            "uarm_R":    2.0, "larm_R": -18.0,
        }),
        (9, {
            "pelvis_z":  0.012, "pelvis_rot": (2.0,  5.0, -1.5),
            "spine": (2.0, -2.0, 1.0), "chest": (1.0, -5.0, 1.0),
            "head": (-3.0, 1.0, -0.5),
            "thigh_R":  12.0, "shin_R":  8.0, "foot_R":  14.0,
            "thigh_L": -26.0, "shin_L": 24.0, "foot_L":  -6.0,
            "uarm_L":   14.0, "larm_L": -14.0,
            "uarm_R":  -18.0, "larm_R": -24.0,
        }),
        (12, {
            "pelvis_z": -0.014, "pelvis_rot": (3.0,  7.0, -2.5),
            "spine": (3.0, -3.0, 1.5), "chest": (2.0, -7.0, 1.5),
            "head": (-3.0,  2.0, -0.5),
            "thigh_L": -28.0, "shin_L":  6.0, "foot_L": -10.0,
            "thigh_R":  22.0, "shin_R": 14.0, "foot_R":  20.0,
            "uarm_R":  -24.0, "larm_R": -26.0,
            "uarm_L":   20.0, "larm_L": -14.0,
        }),
        (15, {
            "pelvis_z": -0.032, "pelvis_rot": (4.5,  4.5, -3.5),
            "spine": (3.5, -2.0, 2.0), "chest": (2.5, -5.0, 2.0),
            "head": (-2.0,  1.0, 0.0),
            "thigh_L": -18.0, "shin_L": 18.0, "foot_L":   0.0,
            "thigh_R":  16.0, "shin_R": 36.0, "foot_R":  24.0,
            "uarm_R":  -16.0, "larm_R": -30.0,
            "uarm_L":   16.0, "larm_L": -18.0,
        }),
        (18, {
            "pelvis_z": -0.003, "pelvis_rot": (2.5,  0.0, -2.0),
            "spine": (2.5, 0.0, 1.0), "chest": (1.5, 0.0, 1.0),
            "head": (-2.5, 0.0, 0.0),
            "thigh_L":  -2.0, "shin_L":  5.0, "foot_L":  -3.0,
            "thigh_R": -10.0, "shin_R": 48.0, "foot_R":  10.0,
            "uarm_R":   -2.0, "larm_R": -18.0,
            "uarm_L":    2.0, "larm_L": -18.0,
        }),
        (21, {
            "pelvis_z":  0.012, "pelvis_rot": (2.0, -5.0, 1.5),
            "spine": (2.0,  2.0, -1.0), "chest": (1.0,  5.0, -1.0),
            "head": (-3.0, -1.0, 0.5),
            "thigh_L":  12.0, "shin_L":  8.0, "foot_L":  14.0,
            "thigh_R": -26.0, "shin_R": 24.0, "foot_R":  -6.0,
            "uarm_R":   14.0, "larm_R": -14.0,
            "uarm_L":  -18.0, "larm_L": -24.0,
        }),
    ]
    walk_poses.append((24, walk_poses[0][1]))

    for f, p in walk_poses:
        reset_pose(arm_obj)
        set_bone(
            arm_obj, "Pelvis",
            rot_deg=p["pelvis_rot"],
            loc=world_offset_to_bone_local(arm_obj, "Pelvis", Vector((0.0, 0.0, p["pelvis_z"]))),
        )
        set_bone(arm_obj, "Spine", rot_deg=p["spine"])
        set_bone(arm_obj, "Chest", rot_deg=p["chest"])
        set_bone(arm_obj, "Neck",  rot_deg=(1.0, 0.0, 0.0))
        set_bone(arm_obj, "Head",  rot_deg=p["head"])

        set_bone(arm_obj, "Thigh_L", rot_deg=(p["thigh_L"], 0.0, -1.2))
        set_bone(arm_obj, "Shin_L",  rot_deg=(p["shin_L"], 0.0, 0.0))
        set_bone(arm_obj, "Foot_L",  rot_deg=(p["foot_L"], 0.0, 0.0))

        set_bone(arm_obj, "Thigh_R", rot_deg=(p["thigh_R"], 0.0, 1.2))
        set_bone(arm_obj, "Shin_R",  rot_deg=(p["shin_R"], 0.0, 0.0))
        set_bone(arm_obj, "Foot_R",  rot_deg=(p["foot_R"], 0.0, 0.0))

        set_bone(arm_obj, "UpperArm_L", rot_deg=(p["uarm_L"], 0.0, -3.5))
        set_bone(arm_obj, "LowerArm_L", rot_deg=(p["larm_L"], 0.0, 3.0))
        set_bone(arm_obj, "Hand_L",     rot_deg=(0.0, 6.0, 4.0))

        set_bone(arm_obj, "UpperArm_R", rot_deg=(p["uarm_R"], 0.0, 3.5))
        set_bone(arm_obj, "LowerArm_R", rot_deg=(p["larm_R"], 0.0, -3.0))
        set_bone(arm_obj, "Hand_R",     rot_deg=(0.0, -6.0, -4.0))
        # Auto-ground stance sneaker cleanly to Z = 0.000m (zero floor clipping or hover!)
        ground_pelvis_to_floor(arm_obj, char_mesh_obj, Vector((0.0, 0.0, p["pelvis_z"])), target_z=0.0)
        key_all_bones(arm_obj, f)

    push_action_to_nla(arm_obj, act_walk, "Walk", 0, 24)

    # -----------------------------------------------------------------------
    # 3. SIT DOWN (Frames 0..20 @ 24fps = 0.83s non-looping transition)
    #    Frame 0  == EXACT Idle[0]
    #    Frame 20 == EXACT SitTyping[0] (zero-pop Three.js crossfade!)
    # -----------------------------------------------------------------------
    act_sitdown = bpy.data.actions.new("SitDown")
    arm_obj.animation_data.action = act_sitdown

    # Frame 0: exact Idle[0] standing pose
    pose_idle(*IDLE_F0)
    key_all_bones(arm_obj, 0)

    # Intermediate weight-shifted sit-down poses:
    # - Auto-grounded so sneakers stay flat on Z = 0.000m across all frames
    # - Forearms lift high & arc cleanly OVER the 0.724m desktop (ZERO desk clipping!)
    sitdown_mid_keys = [
        # (frame, pelvis_y, pelvis_rot_x, thigh_x, shin_x, spine_x, chest_x, head_x, uarm_x, larm_x, larm_z, hand_x, hand_y)
        ( 4, 0.014,  2.0, -24.0, 29.0, 10.0,  7.0, -5.5, -16.0, -68.0, 10.5,  2.0, 34.0),
        ( 8, 0.030,  1.5, -52.0, 58.0, 13.5,  8.5, -6.5, -29.0, -78.0, 15.5,  3.5, 58.0),
        (11, 0.030,  0.0, -68.0, 73.0, 12.0,  7.5, -4.5, -36.5, -75.0, 19.0,  4.5, 72.0),
        (15, 0.018, -1.5, -83.5, 86.0,  6.8,  4.5, -1.0, -39.0, -65.5, 22.5,  5.5, 81.0),
        (18, 0.015, -2.0, -86.0, 88.0,  5.1,  3.4,  0.8, -38.4, -62.0, 24.0,  7.0, 83.5),
    ]

    for (f, py, prx, tx, sx_deg, spx, chx, hdx, uax, lax, laz, hnx, hny) in sitdown_mid_keys:
        reset_pose(arm_obj)
        foot_x = -(prx + tx + sx_deg)
        set_bone(arm_obj, "Pelvis", rot_deg=(prx, 0.0, 0.0))
        set_bone(arm_obj, "Thigh_L", rot_deg=(tx, -2.0, -3.0))
        set_bone(arm_obj, "Shin_L",  rot_deg=(sx_deg, 0.0, 0.8))
        set_bone(arm_obj, "Foot_L",  rot_deg=(foot_x, -3.0, 0.0))

        set_bone(arm_obj, "Thigh_R", rot_deg=(tx, 2.0, 3.0))
        set_bone(arm_obj, "Shin_R",  rot_deg=(sx_deg, 0.0, -0.8))
        set_bone(arm_obj, "Foot_R",  rot_deg=(foot_x, 3.0, 0.0))

        set_bone(arm_obj, "Spine", rot_deg=(spx, 0.0, 0.0))
        set_bone(arm_obj, "Chest", rot_deg=(chx, 0.0, 0.0))
        set_bone(arm_obj, "Neck",  rot_deg=(-1.5, 0.0, 0.0))
        set_bone(arm_obj, "Head",  rot_deg=(hdx, 0.0, 0.0))

        set_bone(arm_obj, "UpperArm_L", rot_deg=(uax, -3.5, -3.0))
        set_bone(arm_obj, "LowerArm_L", rot_deg=(lax,  0.0,  laz))
        set_bone(arm_obj, "Hand_L",     rot_deg=(hnx,  hny, -5.0))

        set_bone(arm_obj, "UpperArm_R", rot_deg=(uax,  3.5,  3.0))
        set_bone(arm_obj, "LowerArm_R", rot_deg=(lax,  0.0, -laz))
        set_bone(arm_obj, "Hand_R",     rot_deg=(hnx, -hny,  5.0))

        target_floor = -0.002 if f == 18 else 0.000
        ground_pelvis_to_floor(arm_obj, char_mesh_obj, Vector((0.0, py, -0.10)), target_z=target_floor)
        key_all_bones(arm_obj, f)

    # Frame 20: EXACT SitTyping[0] pose!
    pose_sit(*SIT_F0)
    key_all_bones(arm_obj, 20)

    push_action_to_nla(arm_obj, act_sitdown, "SitDown", 0, 20)

    # -----------------------------------------------------------------------
    # 4. SIT TYPING (Frames 0..48 @ 24fps = 2.00s seamless loop)
    #    Frame 0 == SitDown[20] == Frame 48
    # -----------------------------------------------------------------------
    act_sit = bpy.data.actions.new("SitTyping")
    arm_obj.animation_data.action = act_sit

    for f, tl, tr, hy, hp, br in [
        ( 0, *SIT_F0),
        ( 4,  1.0, -0.3,   2.5,  4.0,  0.4),
        ( 8, -0.2,  1.0,   7.5,  3.5,  0.8),
        (12,  0.9,  0.0,  16.0,  2.2,  1.0),  # glancing right monitor while actively typing!
        (16,  0.1,  1.0,  18.5,  1.8,  0.6),
        (20,  1.0, -0.2,  11.0,  3.2,  0.0),
        (24, -0.2,  0.9,   0.0,  4.5, -0.6),  # center monitor focus
        (28,  0.9,  0.1,  -6.5,  4.0, -0.8),
        (32,  0.0,  1.0, -15.5,  2.2, -0.3),  # glancing left monitor
        (36,  1.0, -0.1, -17.0,  1.8,  0.4),
        (40, -0.1,  0.9,  -8.5,  3.2,  0.8),
        (44,  0.8,  0.1,  -2.0,  3.8,  0.4),
        (48, *SIT_F0),
    ]:
        pose_sit(tl, tr, hy, hp, br)
        key_all_bones(arm_obj, f)

    push_action_to_nla(arm_obj, act_sit, "SitTyping", 0, 48)

    arm_obj.animation_data.action = None
    arm_obj.animation_data.use_nla = True
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = False


# ---------------------------------------------------------------------------
# Export Draco GLB & Programmatic Verification
# ---------------------------------------------------------------------------

def export_character_glb(arm_obj, char_mesh_obj, path: str):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    arm_obj.select_set(True)
    char_mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    arm_obj.animation_data.action = None
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = False
        tr.is_solo = False

    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_skins=True,
        export_animations=True,
        export_animation_mode='NLA_TRACKS',
        export_nla_strips=True,
        export_anim_single_armature=True,
        export_anim_slide_to_zero=True,
        export_optimize_animation_size=True,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
        export_draco_generic_quantization=12,
    )


def inspect_glb(path: str):
    size_bytes = os.path.getsize(path)
    with open(path, "rb") as f:
        magic, version, length = struct.unpack("<III", f.read(12))
        chunk_len, chunk_type = struct.unpack("<II", f.read(8))
        gltf_json = json.loads(f.read(chunk_len).decode("utf-8"))

    anim_info = []
    for a in gltf_json.get("animations", []):
        mins = [gltf_json["accessors"][s["input"]].get("min", [0])[0] for s in a["samplers"]]
        maxs = [gltf_json["accessors"][s["input"]].get("max", [0])[0] for s in a["samplers"]]
        anim_info.append({
            "name": a.get("name", "<unnamed>"),
            "start_s": round(min(mins), 4) if mins else 0.0,
            "duration_s": round(max(maxs) - min(mins), 4) if maxs else 0.0,
            "channels": len(a.get("channels", [])),
        })

    skins = gltf_json.get("skins", [])
    joint_count = len(skins[0].get("joints", [])) if skins else 0
    meshes = gltf_json.get("meshes", [])
    tri_count = 0
    if meshes:
        for p in meshes[0].get("primitives", []):
            idx_acc = p.get("indices")
            if idx_acc is not None:
                tri_count += gltf_json["accessors"][idx_acc]["count"] // 3

    return {
        "size_bytes": size_bytes,
        "size_kb": round(size_bytes / 1024.0, 2),
        "tri_count": tri_count,
        "joint_count": joint_count,
        "material_count": len(gltf_json.get("materials", [])),
        "animation_names": [a["name"] for a in anim_info],
        "animations": anim_info,
        "extensions": gltf_json.get("extensionsUsed", []),
    }


def count_mesh_tris(mesh_obj) -> int:
    deps = bpy.context.evaluated_depsgraph_get()
    eval_obj = mesh_obj.evaluated_get(deps)
    eval_mesh = eval_obj.to_mesh()
    eval_mesh.calc_loop_triangles()
    tri_count = len(eval_mesh.loop_triangles)
    eval_obj.to_mesh_clear()
    return tri_count


# ---------------------------------------------------------------------------
# Warm Studio Lighting + Exact 0.46m Chair / 0.724m Desk Gauge (Render Only!)
# ---------------------------------------------------------------------------

def build_warm_studio_and_gauge():
    col = bpy.data.collections.new("Verification_Props")
    bpy.context.scene.collection.children.link(col)

    # 1. Warm Daylight Studio Cyclorama Backdrop
    bm = bmesh.new()
    profile_yz = [(-4.2, 0.0), (-2.2, 0.0), (-0.6, 0.0), (0.6, 0.0), (1.45, 0.0)]
    for k in range(1, 13):
        ang = -math.pi * 0.5 + (math.pi * 0.5) * (k / 12.0)
        profile_yz.append((1.45 + math.cos(ang) * 1.25, 1.25 + math.sin(ang) * 1.25))
    profile_yz.append((2.70, 4.2))

    x_vals = [-5.0, -2.5, 0.0, 2.5, 5.0]
    grid = [[bm.verts.new(Vector((x, y, z))) for x in x_vals] for y, z in profile_yz]
    for r in range(len(grid) - 1):
        for c in range(len(x_vals) - 1):
            bm.faces.new((grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    smooth_all(bm)
    mesh = bpy.data.meshes.new("WarmCyc_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    cyc = bpy.data.objects.new("Studio_WarmCyc", mesh)
    col.objects.link(cyc)
    cyc.data.materials.append(create_material("Mat_WarmCyc", "#DDD6CA", roughness=0.84, specular=0.16))

    # Warm Daylight Studio World + 3-Point Softbox Rig
    world = bpy.data.worlds.new("WarmStudio_World")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = hex_rgba("#EFE7DA", 1.0)
    bg.inputs["Strength"].default_value = 0.52

    def add_area_light(name, loc, target, energy, color_hex, size_x, size_y=None):
        ld = bpy.data.lights.new(name=name, type='AREA')
        ld.energy = energy
        ld.color = hex_rgba(color_hex)[:3]
        ld.shape = 'RECTANGLE' if size_y else 'DISK'
        ld.size = size_x
        if size_y:
            ld.size_y = size_y
        lo = bpy.data.objects.new(name, ld)
        col.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        return lo

    # Warm sunlit studio key (front-right)
    add_area_light("Warm_Key", (-1.90, -2.60, 2.40), (0.0, -0.15, 0.90), 230.0, "#FFF3E0", 1.8, 1.6)
    # Soft neutral-cool sky fill (front-left)
    add_area_light("Sky_Fill", (2.50, -1.80, 1.75), (0.0, -0.15, 0.85), 95.0, "#E2EEFF", 2.2, 1.8)
    # Warm champagne back rim light for crisp silhouette separation
    add_area_light("Warm_Rim", (1.45, 1.60, 2.20), (0.0, 0.0, 1.00), 185.0, "#FFE9CC", 1.1, 1.8)
    # Soft overhead bounce
    add_area_light("Top_Soft", (0.0, -0.40, 3.10), (0.0, -0.15, 1.20), 75.0, "#FFFDF8", 1.5)

    # 2. Calibrated 0.46m Chair + 0.724m Desk + 0.755m Keyboard Height Gauge
    mat_desk = create_material("Mat_GaugeDesk", "#3D352E", roughness=0.48, metallic=0.06)
    mat_chair = create_material("Mat_GaugeChair", "#272C37", roughness=0.62, metallic=0.12)
    mat_metal = create_material("Mat_GaugeMetal", "#525B6B", roughness=0.32, metallic=0.68)
    mat_kb = create_material("Mat_GaugeKB", "#181C24", roughness=0.38, metallic=0.22)
    mat_key = create_material("Mat_GaugeKey", "#2E3545", roughness=0.45)
    mat_emerald = create_material("Mat_GaugeEmerald", "#10B981", roughness=0.28, emission_hex="#10B981", emission_strength=0.9)
    mat_gauge = create_material("Mat_GaugePost", "#94A3B8", roughness=0.42, metallic=0.35)

    def make_box(name, size, loc, mat, bevel=0.006, rot_deg=(0, 0, 0)):
        bm_b = bmesh.new()
        bmesh.ops.create_cube(bm_b, size=1.0)
        for v in bm_b.verts:
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        if bevel > 0:
            bmesh.ops.bevel(bm_b, geom=list(bm_b.edges), offset=bevel, segments=2, affect='EDGES')
        bmesh.ops.recalc_face_normals(bm_b, faces=bm_b.faces)
        smooth_all(bm_b)
        m = bpy.data.meshes.new(name)
        bm_b.to_mesh(m)
        bm_b.free()
        o = bpy.data.objects.new(name, m)
        col.objects.link(o)
        o.location = loc
        o.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        o.data.materials.append(mat)
        return o

    # Chair seat cushion: EXACT top at Z = 0.460m (thick 0.056m -> center Z = 0.432m)
    seat_h = 0.056
    make_box("Gauge_ChairSeat", (0.46, 0.44, seat_h), (0.0, 0.00, CHAIR_SEAT_TOP_Z - seat_h * 0.5), mat_chair, bevel=0.016)
    # Thin emerald reference rim strip flush at Z = 0.460m along outer chair seat side!
    make_box("Gauge_SeatLine", (0.006, 0.42, 0.004), (0.232, 0.00, CHAIR_SEAT_TOP_Z - 0.002), mat_emerald, bevel=0.001)
    make_box("Gauge_ChairBack", (0.42, 0.040, 0.46), (0.0, 0.225, 0.725), mat_chair, bevel=0.014, rot_deg=(-8, 0, 0))
    make_box("Gauge_ChairSpine", (0.052, 0.036, 0.28), (0.0, 0.205, 0.515), mat_metal, bevel=0.006, rot_deg=(-12, 0, 0))

    bm_p = bmesh.new()
    bmesh.ops.create_cone(bm_p, cap_ends=True, segments=14, radius1=0.026, radius2=0.024, depth=0.36)
    for v in bm_p.verts:
        v.co += Vector((0.0, 0.01, 0.225))
    m_p = bpy.data.meshes.new("Gauge_ChairStem")
    bm_p.to_mesh(m_p)
    bm_p.free()
    o_p = bpy.data.objects.new("Gauge_ChairStem", m_p)
    col.objects.link(o_p)
    o_p.data.materials.append(mat_metal)

    for k in range(5):
        ang = math.radians(k * 72 + 18)
        make_box(
            f"Gauge_ChairLeg_{k}", (0.27, 0.028, 0.022),
            (math.cos(ang) * 0.135, 0.01 + math.sin(ang) * 0.135, 0.040),
            mat_metal, bevel=0.005, rot_deg=(0, 0, math.degrees(ang))
        )

    # Open-frame calibrated workstation desk: EXACT top at Z = 0.724m, front edge at Y = -0.200m
    desk_d = 0.62
    desk_cy = DESK_FRONT_Y - desk_d * 0.5  # -0.510
    make_box("Gauge_DeskTop", (1.56, desk_d, DESK_THICK), (0.0, desk_cy, DESK_TOP_Z - DESK_THICK * 0.5), mat_desk, bevel=0.005)
    # Thin emerald reference strip flush at Z = 0.724m on desk side edge
    make_box("Gauge_DeskLine", (0.006, desk_d - 0.02, 0.004), (0.782, desk_cy, DESK_TOP_Z - 0.002), mat_emerald, bevel=0.001)
    # Wide back-set slim legs (100% unobstructed view of knees, shins, and feet!)
    post_h = DESK_TOP_Z - DESK_THICK
    make_box("Gauge_DeskPost_L", (0.036, 0.042, post_h), ( 0.72, -0.74, post_h * 0.5), mat_metal, bevel=0.004)
    make_box("Gauge_DeskPost_R", (0.036, 0.042, post_h), (-0.72, -0.74, post_h * 0.5), mat_metal, bevel=0.004)
    make_box("Gauge_DeskFoot_L", (0.042, 0.44, 0.020), ( 0.72, -0.62, 0.010), mat_metal, bevel=0.004)
    make_box("Gauge_DeskFoot_R", (0.042, 0.44, 0.020), (-0.72, -0.62, 0.010), mat_metal, bevel=0.004)

    # 75% Mechanical Keyboard centered at Y = -0.420m, keycap top at EXACT Z = 0.755m!
    kb_case_h = 0.019
    make_box("Gauge_KB_Body", (0.326, 0.136, kb_case_h), (0.0, KEYBOARD_CENTER_Y, DESK_TOP_Z + kb_case_h * 0.5 + 0.003), mat_kb, bevel=0.003, rot_deg=(4.5, 0, 0))
    for row_idx, ry_off in enumerate((-0.040, -0.014, 0.012, 0.038)):
        make_box(
            f"Gauge_KB_Row_{row_idx}", (0.296, 0.018, 0.010),
            (0.0, KEYBOARD_CENTER_Y + ry_off, KEYBOARD_TOP_Z - 0.005 - ry_off * 0.078),
            mat_key, bevel=0.002, rot_deg=(4.5, 0, 0)
        )
    # Signature emerald ESC & ENTER keys on gauge keyboard
    make_box("Gauge_KB_Esc", (0.018, 0.018, 0.011), ( 0.140, KEYBOARD_CENTER_Y - 0.040, KEYBOARD_TOP_Z - 0.002), mat_emerald, bevel=0.002)
    make_box("Gauge_KB_Ent", (0.034, 0.018, 0.011), (-0.128, KEYBOARD_CENTER_Y + 0.012, KEYBOARD_TOP_Z - 0.006), mat_emerald, bevel=0.002)

    # Minimal Vertical Height Gauge Post (far left X = -0.82m) with ticks at 0.00, 0.46, 0.724, 0.755, 1.70m
    make_box("Gauge_RulerPost", (0.014, 0.014, 1.72), (-0.82, -0.10, 0.86), mat_gauge, bevel=0.002)
    for tag, hz, is_key in (
        ("000", 0.004, False),
        ("046", CHAIR_SEAT_TOP_Z, True),
        ("0724", DESK_TOP_Z, True),
        ("0755", KEYBOARD_TOP_Z, True),
        ("170", 1.700, False),
    ):
        make_box(
            f"Gauge_Tick_{tag}", (0.080 if is_key else 0.055, 0.016, 0.006),
            (-0.785, -0.10, hz),
            mat_emerald if is_key else mat_gauge,
            bevel=0.001,
        )

    return col


# ---------------------------------------------------------------------------
# Cycles CPU Render & Pose Diagnostics
# ---------------------------------------------------------------------------

def configure_cycles():
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    if hasattr(scene.cycles, "denoiser"):
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 4

    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'

    try:
        scene.view_settings.view_transform = 'AgX'
        scene.view_settings.look = 'AgX - Punchy'
    except Exception:
        scene.view_settings.view_transform = 'Filmic'
    scene.view_settings.exposure = -0.12


def set_camera(cam_obj, loc, target, lens=45.0):
    cam_obj.location = Vector(loc)
    cam_obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    cam_obj.data.lens = lens


def activate_nla_clip_for_render(arm_obj, clip_name: str, frame: int):
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = (tr.name != clip_name)
    bpy.context.scene.frame_set(frame)
    bpy.context.view_layer.update()


def print_pose_calibration_report(arm_obj, char_mesh_obj, label: str):
    """Print exact evaluated mesh & bone metrics to verify seat/floor/desk/keyboard alignment."""
    deps = bpy.context.evaluated_depsgraph_get()
    eval_arm = arm_obj.evaluated_get(deps)
    eval_obj = char_mesh_obj.evaluated_get(deps)
    eval_mesh = eval_obj.to_mesh()
    mw = eval_obj.matrix_world

    verts_world = [mw @ v.co for v in eval_mesh.vertices]
    min_z = min(v.z for v in verts_world)
    max_z = max(v.z for v in verts_world)

    # Check seated thigh/glute underside over the chair seat cushion zone (Y in [-0.20, +0.10], Z in [0.35, 0.56])
    seat_zone_zs = [v.z for v in verts_world if -0.20 <= v.y <= 0.10 and 0.35 <= v.z <= 0.56 and abs(v.x) <= 0.18]
    seat_contact_z = min(seat_zone_zs) if seat_zone_zs else None

    # Check forearm underside right over desk front edge (Y in [-0.24, -0.16], Z in [0.65, 0.85], |X| > 0.12)
    forearm_edge_zs = [v.z for v in verts_world if -0.24 <= v.y <= -0.16 and 0.65 <= v.z <= 0.85 and abs(v.x) >= 0.12]
    forearm_edge_min_z = min(forearm_edge_zs) if forearm_edge_zs else None

    # Check hand / fingertip vertices (Y < -0.34, Z in [0.70, 0.85])
    hand_verts = [v for v in verts_world if v.y <= -0.34 and 0.70 <= v.z <= 0.85]
    hand_min_z = min(v.z for v in hand_verts) if hand_verts else None
    hand_min_y = min(v.y for v in hand_verts) if hand_verts else None

    eval_obj.to_mesh_clear()

    amw = eval_arm.matrix_world
    bones = {}
    for k in ("Pelvis", "Hand_L", "Hand_R", "Shin_L", "Foot_L"):
        pb = eval_arm.pose.bones[k]
        bones[k] = {
            "head": tuple(round(v, 3) for v in (amw @ pb.head)),
            "tail": tuple(round(v, 3) for v in (amw @ pb.tail)),
        }

    print(
        f"[DIAG {label}] floor_min_z={min_z:.4f}m | max_z={max_z:.3f}m | "
        f"seat_underside_z={f'{seat_contact_z:.4f}m' if seat_contact_z is not None else 'n/a'} (target {CHAIR_SEAT_TOP_Z:.3f}m) | "
        f"forearm_at_desk_edge_z={f'{forearm_edge_min_z:.4f}m' if forearm_edge_min_z is not None else 'n/a'} (desk {DESK_TOP_Z:.3f}m) | "
        f"hand_tip_min_z={f'{hand_min_z:.4f}m' if hand_min_z is not None else 'n/a'} (kb {KEYBOARD_TOP_Z:.3f}m), "
        f"hand_far_y={f'{hand_min_y:.3f}m' if hand_min_y is not None else 'n/a'}"
    )
    print(f"[BONES {label}] {bones}")


def verify_seam_continuity(arm_obj):
    """Verify SitDown[0] == Idle[0] and SitDown[20] == SitTyping[0] with zero pop."""
    def sample_clip(clip_name, frame):
        activate_nla_clip_for_render(arm_obj, clip_name, frame)
        deps = bpy.context.evaluated_depsgraph_get()
        ea = arm_obj.evaluated_get(deps)
        return {
            pb.name: (pb.location.copy(), pb.rotation_euler.copy())
            for pb in ea.pose.bones
        }

    def max_diff(pose_a, pose_b):
        md_loc, md_rot = 0.0, 0.0
        for k in pose_a:
            md_loc = max(md_loc, (pose_a[k][0] - pose_b[k][0]).length)
            md_rot = max(md_rot, max(abs(a - b) for a, b in zip(pose_a[k][1], pose_b[k][1])))
        return md_loc, md_rot

    d0_loc, d0_rot = max_diff(sample_clip("Idle", 0), sample_clip("SitDown", 0))
    d1_loc, d1_rot = max_diff(sample_clip("SitDown", 20), sample_clip("SitTyping", 0))
    d2_loc, d2_rot = max_diff(sample_clip("SitTyping", 0), sample_clip("SitTyping", 48))
    dw_loc, dw_rot = max_diff(sample_clip("Walk", 0), sample_clip("Walk", 24))
    di_loc, di_rot = max_diff(sample_clip("Idle", 0), sample_clip("Idle", 72))

    # Verify Walk[0] has real stride (not accidentally overwritten by Idle!)
    activate_nla_clip_for_render(arm_obj, "Walk", 0)
    deps = bpy.context.evaluated_depsgraph_get()
    ea = arm_obj.evaluated_get(deps)
    walk_stride_y = abs((ea.matrix_world @ ea.pose.bones["Foot_L"].head).y - (ea.matrix_world @ ea.pose.bones["Foot_R"].head).y)

    print(
        f"[SEAM CHECK] Idle[0]==SitDown[0]: loc={d0_loc:.6f}, rot={d0_rot:.6f} | "
        f"SitDown[20]==SitTyping[0]: loc={d1_loc:.6f}, rot={d1_rot:.6f} | "
        f"SitTyping loop: loc={d2_loc:.6f}, rot={d2_rot:.6f} | "
        f"Walk loop: loc={dw_loc:.6f}, rot={dw_rot:.6f} (stride_y={walk_stride_y:.3f}m) | "
        f"Idle loop: loc={di_loc:.6f}, rot={di_rot:.6f}"
    )
    assert d0_loc < 1e-4 and d0_rot < 1e-4, "Idle[0] -> SitDown[0] seam mismatch!"
    assert d1_loc < 1e-4 and d1_rot < 1e-4, "SitDown[20] -> SitTyping[0] seam mismatch!"
    assert d2_loc < 1e-4 and d2_rot < 1e-4, "SitTyping loop seam mismatch!"
    assert dw_loc < 1e-4 and dw_rot < 1e-4, "Walk loop seam mismatch!"
    assert di_loc < 1e-4 and di_rot < 1e-4, "Idle loop seam mismatch!"
    assert walk_stride_y > 0.25, f"Walk[0] stride too small ({walk_stride_y:.3f}m)!"


def main():
    clear_scene()
    char_col = bpy.data.collections.new("Character")
    bpy.context.scene.collection.children.link(char_col)

    mats = build_materials()

    # 1. Build stylized character mesh parts
    part_objs = []
    part_objs += build_head_and_face(mats, char_col)
    part_objs += build_glasses(mats, char_col)
    part_objs += build_stylized_hair(mats, char_col)
    part_objs += build_hoodie_torso_and_details(mats, char_col)
    part_objs += build_neck_headphones(mats, char_col)
    part_objs += build_arms_hands_and_watch(mats, char_col)
    part_objs += build_joggers_and_sneakers(mats, char_col)

    # 2. Build Armature & Bind Skinned Mesh
    arm_obj = build_armature(char_col)
    char_mesh_obj = join_and_bind_character(part_objs, arm_obj)

    # 3. Measure rest height, tris, bones
    bbox = [char_mesh_obj.matrix_world @ Vector(c) for c in char_mesh_obj.bound_box]
    min_z, max_z = min(v.z for v in bbox), max(v.z for v in bbox)
    tri_count = count_mesh_tris(char_mesh_obj)
    bone_count = len(arm_obj.data.bones)
    print(f"[INFO] Character standing height: {max_z - min_z:.3f}m (Z: {min_z:.4f} .. {max_z:.4f})")
    print(f"[INFO] Triangles: {tri_count} | Bones: {bone_count} | Materials: {len(char_mesh_obj.data.materials)}")

    # 4. Author 4 Baked NLA Animation Clips (Idle, Walk, SitDown, SitTyping)
    create_animations(arm_obj, char_mesh_obj)
    verify_seam_continuity(arm_obj)

    # 5. Export Draco-compressed animated GLB (character + armature ONLY!)
    export_character_glb(arm_obj, char_mesh_obj, GLB_PATH)
    glb_stats = inspect_glb(GLB_PATH)
    print(f"[GLB] Exported: {GLB_PATH}")
    print(f"[GLB] Stats: {json.dumps(glb_stats, indent=2)}")

    expected_clips = ["Idle", "Walk", "SitDown", "SitTyping"]
    missing = [c for c in expected_clips if c not in glb_stats["animation_names"]]
    assert not missing, f"Missing required animation clips in GLB: {missing}"

    # 6. Render 2 Warm Studio Cycles CPU Verification Shots (1280x720, 32 samples, denoised)
    os.makedirs(VERIFY_DIR, exist_ok=True)
    configure_cycles()
    build_warm_studio_and_gauge()

    cam_data = bpy.data.cameras.new("Verify_Camera")
    cam_obj = bpy.data.objects.new("Verify_Camera", cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj

    # Verify SitDown desk clearance across ALL 21 frames (0..20)
    worst_desk_pen = 0.0
    worst_frame = -1
    for sf in range(21):
        activate_nla_clip_for_render(arm_obj, "SitDown", sf)
        deps = bpy.context.evaluated_depsgraph_get()
        eobj = char_mesh_obj.evaluated_get(deps)
        em = eobj.to_mesh()
        mw = eobj.matrix_world
        # Check upper-body / arm / hand vertices (Z > 0.65m) that cross over desk (Y < DESK_FRONT_Y)
        arm_over_desk = [mw @ v.co for v in em.vertices if (mw @ v.co).y < DESK_FRONT_Y and 0.64 < (mw @ v.co).z < 0.85]
        eobj.to_mesh_clear()
        if arm_over_desk:
            mz = min(v.z for v in arm_over_desk)
            if mz < DESK_TOP_Z and (DESK_TOP_Z - mz) > worst_desk_pen:
                worst_desk_pen = DESK_TOP_Z - mz
                worst_frame = sf
    print(f"[DESK CLEARANCE SitDown 0..20] max_penetration={worst_desk_pen:.4f}m (worst_frame={worst_frame})")

    # Verify Idle[0] & Walk[0,3,6] diagnostics too
    activate_nla_clip_for_render(arm_obj, "Idle", 0)
    print_pose_calibration_report(arm_obj, char_mesh_obj, "Idle@0")
    for wf in (0, 3, 6):
        activate_nla_clip_for_render(arm_obj, "Walk", wf)
        print_pose_calibration_report(arm_obj, char_mesh_obj, f"Walk@{wf}")

    # Render 1: Mid-SitDown (Frame 11) full body from floor to crown against 0.46m chair + 0.724m desk
    activate_nla_clip_for_render(arm_obj, "SitDown", 11)
    print_pose_calibration_report(arm_obj, char_mesh_obj, "SitDown@11")
    set_camera(cam_obj, loc=(2.65, -1.65, 1.05), target=(0.0, -0.16, 0.74), lens=40.0)
    bpy.context.scene.render.filepath = RENDER_SITDOWN
    bpy.ops.render.render(write_still=True)

    # Render 2: Seated Typing (Frame 12) full body showing exact floor, 0.46m seat, 0.724m desk & 0.755m keyboard
    activate_nla_clip_for_render(arm_obj, "SitTyping", 12)
    print_pose_calibration_report(arm_obj, char_mesh_obj, "SitTyping@12")
    set_camera(cam_obj, loc=(2.42, -1.58, 1.04), target=(0.0, -0.20, 0.68), lens=40.0)
    bpy.context.scene.render.filepath = RENDER_TYPING
    bpy.ops.render.render(write_still=True)

    print("[DONE] Production GLB export & verification renders succeeded.")


if __name__ == "__main__":
    main()
