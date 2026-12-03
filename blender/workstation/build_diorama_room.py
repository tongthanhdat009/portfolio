"""
Production 45° Isometric Cutaway Room Diorama Builder & Draco GLB Exporter — Blender 4.5 LTS.

Builds `public/models/diorama_room.glb` aligned 1:1 in Blender Z-up world coordinates
with `public/models/workstation.glb` placed at (0, 0, 0):
  - Floor top surface: Z = -0.724 (matches Desk_Pedestal_Left/Right bottom)
  - Floor slab: X in [-2.82, +1.85] (4.67m), Y in [-3.20, +0.655] (3.855m), Z in [-0.884, -0.724]
  - Back-right wall (+Y): inner face Y = +0.535, thickness 0.12m (Y = +0.535..+0.655),
    X in [-2.70, +1.85], Z in [-0.724, +1.926] (2.65m), with open Beat 01 back window
    aperture X in [-2.08, -1.10], Z in [-0.62, +1.76] + Room_BackWindow_Frame + Room_BackWindow_Sky
  - Back-left wall (-X): inner face X = -2.70, thickness 0.12m (X = -2.82..-2.70),
    Y in [-3.20, +0.655], Z in [-0.724, +1.926], with:
      * Entry doorway Y in [-3.02, -2.14], Z in [-0.724, +1.36] + doormat + wall sconce (Y=-2.02)
      * Sunlit sliding balcony glass door Y in [-1.92, -0.26], Z in [-0.68, +1.52] + Room_Balcony_Sky
      * Minimalist AC unit above balcony door (Y = -1.09, Z = +1.70)
  - Left Bed Zone: modern walnut platform bed, sculpted charcoal duvet, emerald throw, 2 pillows,
    under-bed warm LED, walnut nightstand + Room_Nightstand_Orb
  - 5 Integrated Hero Props (zero collision with workstation.glb):
      1. Room_ErgoChair      — pivot at (0.0, -0.88, -0.724), facing +Y with zero rotation
      2. Room_CoffeeBar      — Saigon coffee cart at (-1.52, -2.62, -0.724), angled toward center
      3. Room_BookshelfTower — steel/walnut bookshelf + Top 25 VHE trophy at (-2.48, +0.16, -0.724)
      4. Room_MiniHomelab    — 3-blade mini server rack + OLED + braided cables at (+1.56, -0.04, -0.724)
      5. Room_DeskRug        — woven charcoal rug w/ emerald hairline at (0.04, -0.82, -0.722)
         Room_ArcFloorLamp   — basalt base at (+1.54, -1.55, -0.724), Room_ArcLamp_Bulb at (+1.18, -1.12, +1.08)

After exporting ONLY the room + 5 hero props to `public/models/diorama_room.glb`,
temporarily imports `public/models/workstation.glb` at (0, 0, 0), hides its superseded
walls/windows, applies Day-mode wall/floor tints, and renders a Cycles CPU 45° Day-Studio
composite verification shot.

Run headless:
  "D:\\Blender 4.5\\blender.exe" --background --python blender/workstation/build_diorama_room.py
"""

import argparse
import json
import math
import os
import struct
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector


# ---------------------------------------------------------------------------
# Default Paths
# ---------------------------------------------------------------------------
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
DEFAULT_GLB_OUT = os.path.join(REPO_ROOT, "public", "models", "diorama_room.glb")
DEFAULT_WORKSTATION_GLB = os.path.join(REPO_ROOT, "public", "models", "workstation.glb")
DEFAULT_VERIFY_PNG = (
    r"C:\Users\gamin\.t3\userdata\providers\antigravity"
    r"\ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32"
    r"\antigravity-acp\brain\6ae723dc-1dd6-49e8-81c0-31312529ad5e"
    r"\scratch\diorama-prototypes\verify_diorama_merged.png"
)


# ---------------------------------------------------------------------------
# Exact World Coordinates (Blender Z-up, matching workstation.glb at (0,0,0))
# ---------------------------------------------------------------------------
Z_FLOOR = -0.724
SLAB_T = 0.160
Z_SLAB_BOT = Z_FLOOR - SLAB_T  # -0.884

WALL_H = 2.650
Z_WALL_TOP = Z_FLOOR + WALL_H  # +1.926
WALL_T = 0.120

X_WALL_INNER = -2.700
X_WALL_OUTER = X_WALL_INNER - WALL_T  # -2.820
X_MAX = 1.850

Y_WALL_INNER = 0.535
Y_WALL_OUTER = Y_WALL_INNER + WALL_T  # +0.655
Y_MIN = -3.200

# +Y Back Window Aperture (matches Beat 01 left window in workstation.glb)
BACKWIN_X0 = -2.080
BACKWIN_X1 = -1.100
BACKWIN_Z0 = -0.620
BACKWIN_Z1 = 1.760
BACKWIN_SKY_Y = 0.680

# -X Entry Doorway & Sliding Balcony Glass Door
DOOR_Y0 = -3.020
DOOR_Y1 = -2.140
DOOR_Z0 = Z_FLOOR
DOOR_Z1 = 1.360

BALC_Y0 = -1.920
BALC_Y1 = -0.260
BALC_Z0 = -0.680
BALC_Z1 = 1.520
BALC_SKY_X = -2.860


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--glb-out", default=DEFAULT_GLB_OUT)
    parser.add_argument("--workstation-glb", default=DEFAULT_WORKSTATION_GLB)
    parser.add_argument("--verify-out", default=DEFAULT_VERIFY_PNG)
    parser.add_argument("--skip-render", action="store_true")
    parser.add_argument("--samples", type=int, default=32)
    return parser.parse_args(argv)


# ---------------------------------------------------------------------------
# Color & Procedural Image Texture Helpers
# ---------------------------------------------------------------------------
def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(hex_str: str, alpha: float = 1.0):
    h = hex_str.lstrip("#")
    r = srgb_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, alpha)


def make_image_from_rgba(name: str, rgba_uint8: np.ndarray, colorspace: str = "sRGB"):
    h, w, _ = rgba_uint8.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True, float_buffer=False)
    img.colorspace_settings.name = colorspace
    flipped = np.flipud(rgba_uint8).astype(np.float32) / 255.0
    img.pixels.foreach_set(flipped.ravel())
    img.pack()
    return img


def hash2d(ix: int, iy: int) -> float:
    n = (ix * 374761393 + iy * 668265263) ^ 0x5BF03635
    n = (n ^ (n >> 13)) * 1274126177
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def value_noise(x: float, y: float) -> float:
    ix = math.floor(x)
    iy = math.floor(y)
    fx = x - ix
    fy = y - iy
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)
    a = hash2d(ix, iy)
    b = hash2d(ix + 1, iy)
    c = hash2d(ix, iy + 1)
    d = hash2d(ix + 1, iy + 1)
    return (a * (1.0 - ux) + b * ux) * (1.0 - uy) + (c * (1.0 - ux) + d * ux) * uy


def fbm(x: float, y: float, octaves: int = 3) -> float:
    val = 0.0
    amp = 0.5
    freq = 1.0
    for _ in range(octaves):
        val += amp * value_noise(x * freq, y * freq)
        freq *= 2.03
        amp *= 0.5
    return val


FONT_5X7 = {
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "C": ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
    "D": ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    "G": ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
    "I": ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
    "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    "M": ["10001", "11011", "10101", "10001", "10001", "10001", "10001"],
    "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    "P": ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
    "Q": ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
    "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    "V": ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
    "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    "9": ["01110", "10001", "10001", "01111", "00001", "10001", "01110"],
    "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
    ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
    "%": ["11001", "11010", "00100", "00100", "01011", "10011", "00000"],
    " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
}


def build_procedural_textures():
    tex = {}
    rng = np.random.default_rng(2026)

    # 1. Neutral Near-White Satin Porcelain Tile Grid (512x512, 4x4 tile repeat)
    # Kept near-white (0.86..0.98) so baseColorFactor (#6E6C6A) and live Three.js
    # Day (#C4BEB5) / Night (#161B24) tinting multiply accurately without darkening!
    s = 512
    tiles = 4
    step = s // tiles
    yy, xx = np.mgrid[0:s, 0:s]
    gx = xx % step
    gy = yy % step
    grout = ((gx < 3) | (gy < 3)).astype(np.float32)

    tx = xx // step
    ty = yy // step
    tile_tone = rng.uniform(-0.045, 0.045, (tiles, tiles))[ty, tx]

    low_n = (
        0.50 * np.sin(xx * 0.032 + np.cos(yy * 0.025) * 1.4)
        + 0.35 * np.cos(yy * 0.042 - np.sin(xx * 0.035) * 1.2)
        + 0.15 * rng.normal(0.0, 0.25, (s, s))
    )
    tile_v = np.clip(0.93 + tile_tone + 0.020 * low_n, 0.84, 0.99)
    col_v = np.clip(tile_v * (1.0 - grout) + 0.64 * grout, 0.0, 1.0) * 255.0
    col_u8 = col_v.astype(np.uint8)
    tex["floor_tile"] = make_image_from_rgba(
        "Tex_Room_Floor_Tile",
        np.dstack([col_u8, col_u8, col_u8, np.full((s, s), 255, dtype=np.uint8)]),
        "sRGB",
    )

    rough_v = np.clip((0.46 + 0.06 * low_n - tile_tone * 0.35) * (1.0 - grout) + 0.90 * grout, 0.34, 0.94) * 255.0
    ru8 = rough_v.astype(np.uint8)
    tex["floor_rough"] = make_image_from_rgba(
        "Tex_Room_Floor_Rough",
        np.dstack([ru8, ru8, ru8, np.full((s, s), 255, dtype=np.uint8)]),
        "Non-Color",
    )

    dx = np.zeros((s, s), dtype=np.float32)
    dy = np.zeros((s, s), dtype=np.float32)
    dx[:, 1:-1] = (grout[:, 2:] - grout[:, :-2]) * 1.1
    dy[1:-1, :] = (grout[2:, :] - grout[:-2, :]) * 1.1
    nx = np.clip((-dx * 0.5 + 0.5) * 255, 0, 255).astype(np.uint8)
    ny = np.clip((dy * 0.5 + 0.5) * 255, 0, 255).astype(np.uint8)
    nz = np.full((s, s), 248, dtype=np.uint8)
    tex["floor_normal"] = make_image_from_rgba(
        "Tex_Room_Floor_Normal",
        np.dstack([nx, ny, nz, np.full((s, s), 255, dtype=np.uint8)]),
        "Non-Color",
    )

    # 2. Rich Warm Smoked Walnut Grain (256x256)
    w, h = 256, 256
    x = np.linspace(0, 1, w)[None, :]
    y = np.linspace(0, 1, h)[:, None]
    streak = (
        0.52 * np.sin(x * 48.0 + 1.8 * np.sin(y * 4.5))
        + 0.30 * np.sin(x * 116.0 + 0.9 * np.sin(y * 12.0))
        + 0.18 * rng.normal(0, 0.30, (h, w))
    )
    g = np.clip(0.5 + 0.28 * streak, 0.0, 1.0)
    wr = np.clip(64 + 52 * g, 0, 255).astype(np.uint8)
    wg = np.clip(42 + 34 * g, 0, 255).astype(np.uint8)
    wb = np.clip(26 + 22 * g, 0, 255).astype(np.uint8)
    tex["walnut"] = make_image_from_rgba(
        "Tex_Room_Walnut",
        np.dstack([wr, wg, wb, np.full((h, w), 255, dtype=np.uint8)]),
        "sRGB",
    )

    # 3. Deep Woven Charcoal Fabric for Bed Duvet & Entry Mat (256x256)
    fs = 256
    fy, fx = np.mgrid[0:fs, 0:fs]
    weave = 0.5 + 0.24 * np.sin(fx * 1.65) * np.cos(fy * 1.65) + 0.14 * np.sin((fx + fy) * 0.55)
    weave += rng.normal(0, 0.04, (fs, fs))
    weave = np.clip(weave, 0.0, 1.0)
    fr = np.clip(32 + 20 * weave, 0, 255).astype(np.uint8)
    fg = np.clip(36 + 22 * weave, 0, 255).astype(np.uint8)
    fb = np.clip(44 + 26 * weave, 0, 255).astype(np.uint8)
    tex["fabric_charcoal"] = make_image_from_rgba(
        "Tex_Room_Fabric",
        np.dstack([fr, fg, fb, np.full((fs, fs), 255, dtype=np.uint8)]),
        "sRGB",
    )

    # 4. Herringbone Dark Charcoal Rug Micro-Weave (128x128)
    rw = 128
    ry, rx = np.mgrid[0:rw, 0:rw]
    diag = ((rx // 2) + (ry // 2) * np.where((rx // 6) % 2 == 0, 1, -1)) % 4
    w_arr = np.where((diag == 0) | (diag == 1), 0.020, -0.014) + rng.normal(0, 0.008, (rw, rw))
    val = np.clip(0.115 + w_arr, 0.07, 0.17)
    rr = np.clip(val * 0.94 * 255, 0, 255).astype(np.uint8)
    rg = np.clip(val * 0.99 * 255, 0, 255).astype(np.uint8)
    rb = np.clip(val * 1.12 * 255, 0, 255).astype(np.uint8)
    tex["rug_weave"] = make_image_from_rgba(
        "Tex_Room_RugWeave",
        np.dstack([rr, rg, rb, np.full((rw, rw), 255, dtype=np.uint8)]),
        "sRGB",
    )

    # 5. Snake Plant Chevron Leaf Texture (96x192)
    pw, ph = 96, 192
    pixels = np.zeros((ph, pw, 4), dtype=np.uint8)
    for y_i in range(ph):
        v = y_i / float(ph)
        for x_i in range(pw):
            u = x_i / float(pw)
            edge_dist = min(u, 1.0 - u)
            chevron = math.sin((v * 24.0 + abs(u - 0.5) * 3.5 + fbm(u * 6.0, v * 10.0, 2) * 1.4) * math.pi)
            mottle = fbm(u * 14.0, v * 28.0, 2)
            band = 0.5 + 0.5 * chevron * (0.65 + 0.35 * mottle)
            r_c = 0.06 + 0.12 * band
            g_c = 0.20 + 0.21 * band
            b_c = 0.10 + 0.08 * band
            if edge_dist < 0.11:
                ef = (1.0 - edge_dist / 0.11) ** 2
                r_c = r_c * (1.0 - ef) + 0.44 * ef
                g_c = g_c * (1.0 - ef) + 0.54 * ef
                b_c = b_c * (1.0 - ef) + 0.19 * ef
            base_shade = 0.72 + 0.28 * min(1.0, v * 4.0)
            pixels[ph - 1 - y_i, x_i, 0] = int(min(255, r_c * base_shade * 255))
            pixels[ph - 1 - y_i, x_i, 1] = int(min(255, g_c * base_shade * 255))
            pixels[ph - 1 - y_i, x_i, 2] = int(min(255, b_c * base_shade * 255))
            pixels[ph - 1 - y_i, x_i, 3] = 255
    tex["snake_plant"] = make_image_from_rgba("Tex_Room_SnakePlant", pixels, "sRGB")

    # 6. Homelab OLED Telemetry Texture ("VPS-02 QUANT LIVE", 256x128)
    ow, oh = 256, 128
    buf = np.zeros((oh, ow, 3), dtype=np.float32)
    buf[:, :] = (0.03, 0.045, 0.068)

    def fill_rect(x0, y0, x1, y1, col):
        buf[max(0, y0) : min(oh, y1), max(0, x0) : min(ow, x1)] = col

    def draw_text(text, x0, y_top, col, scale=2):
        cx = x0
        for ch in text:
            glyph = FONT_5X7.get(ch.upper(), FONT_5X7[" "])
            for gy_i, row in enumerate(glyph):
                for gx_i, bit in enumerate(row):
                    if bit == "1":
                        py0 = y_top + gy_i * scale
                        px0 = cx + gx_i * scale
                        fill_rect(px0, py0, px0 + scale, py0 + scale, col)
            cx += 6 * scale

    emerald = (0.08, 0.88, 0.56)
    cyan = (0.24, 0.78, 0.98)
    amber = (0.98, 0.68, 0.14)
    slate = (0.16, 0.22, 0.30)
    bright = (0.86, 0.94, 0.99)

    fill_rect(4, 4, ow - 4, 6, slate)
    fill_rect(4, oh - 6, ow - 4, oh - 4, slate)
    fill_rect(4, 4, 6, oh - 4, slate)
    fill_rect(ow - 6, 4, ow - 4, oh - 4, slate)
    draw_text("VPS-02 QUANT", 12, 12, bright, scale=2)
    fill_rect(172, 10, 242, 26, (0.05, 0.24, 0.17))
    draw_text("LIVE", 183, 12, emerald, scale=2)
    fill_rect(10, 30, ow - 10, 32, slate)

    # Chart panel (top-down row coords: y_top=42..108)
    cx0, cy_bot, cw, ch = 12, 108, 128, 66
    fill_rect(cx0, cy_bot - ch, cx0 + cw, cy_bot, (0.04, 0.06, 0.09))
    for gx_i in range(cx0, cx0 + cw, 16):
        fill_rect(gx_i, cy_bot - ch, gx_i + 1, cy_bot, (0.08, 0.11, 0.16))
    for gy_i in range(cy_bot - ch, cy_bot, 16):
        fill_rect(cx0, gy_i, cx0 + cw, gy_i + 1, (0.08, 0.11, 0.16))

    prev_y = None
    for i in range(cw):
        t = i / float(cw)
        v = max(0.12, min(0.90, 0.42 + 0.26 * math.sin(t * 11.5) + 0.14 * math.cos(t * 23.0) + 0.10 * t))
        yy_c = int(cy_bot - v * ch)
        for fy_i in range(yy_c, cy_bot):
            alpha = 0.12 + 0.22 * ((cy_bot - fy_i) / max(1, cy_bot - yy_c))
            buf[fy_i, cx0 + i] = buf[fy_i, cx0 + i] * (1.0 - alpha) + np.array(emerald) * alpha
        if prev_y is not None:
            ylo, yhi = min(prev_y, yy_c), max(prev_y, yy_c)
            buf[max(0, ylo - 1) : min(oh, yhi + 1), cx0 + i] = emerald
        buf[max(0, yy_c - 1) : min(oh, yy_c + 1), cx0 + i] = emerald
        prev_y = yy_c

    draw_text("CPU 42%", 152, 42, cyan, scale=1)
    fill_rect(152, 54, 242, 62, (0.08, 0.12, 0.18))
    fill_rect(152, 54, 198, 62, cyan)
    draw_text("MEM 84%", 152, 70, emerald, scale=1)
    fill_rect(152, 82, 242, 90, (0.08, 0.12, 0.18))
    fill_rect(152, 82, 228, 90, emerald)
    draw_text("NET 99.9%", 152, 98, amber, scale=1)
    fill_rect(152, 110, 242, 116, (0.08, 0.12, 0.18))
    fill_rect(152, 110, 236, 116, amber)

    oled_u8 = np.clip(buf * 255.0, 0, 255).astype(np.uint8)
    tex["homelab_oled"] = make_image_from_rgba(
        "Tex_Room_HomelabOLED",
        np.dstack([oled_u8, np.full((oh, ow), 255, dtype=np.uint8)]),
        "sRGB",
    )

    # 7. Sunlit Saigon Architectural Sky & Soft Skyline Haze (512x512)
    # Bright airy palette so Day mode glows naturally and Three.js can cleanly tint to Night!
    sw, sh = 512, 512
    sy_g, sx_g = np.mgrid[0:sh, 0:sw].astype(np.float32)
    ny_f = sy_g / float(sh)  # 0 top .. 1 bottom
    nx_f = sx_g / float(sw)

    sky = np.zeros((sh, sw, 3), dtype=np.float32)
    # Crisp cerulean-sky zenith -> soft warm golden-ivory Saigon horizon
    sky[:, :, 0] = 0.56 + 0.42 * (ny_f ** 0.85)
    sky[:, :, 1] = 0.76 + 0.21 * (ny_f ** 0.90)
    sky[:, :, 2] = 0.95 - 0.08 * (ny_f ** 1.35)

    # Soft sunlit golden haze & sun bloom upper-right
    sun_d = np.sqrt(((nx_f - 0.68) * 1.1) ** 2 + ((ny_f - 0.30) * 1.1) ** 2)
    sun_glow = np.exp(-(sun_d / 0.32) ** 2)
    sky[:, :, 0] = np.clip(sky[:, :, 0] + sun_glow * 0.24, 0.0, 1.0)
    sky[:, :, 1] = np.clip(sky[:, :, 1] + sun_glow * 0.18, 0.0, 1.0)
    sky[:, :, 2] = np.clip(sky[:, :, 2] + sun_glow * 0.06, 0.0, 1.0)

    # Soft atmospheric clouds
    cloud_band = np.exp(-((ny_f - 0.38) / 0.18) ** 2)
    cloud_wave = 0.5 + 0.5 * np.sin(nx_f * 9.0 + np.cos(ny_f * 14.0) * 1.4) * np.cos(nx_f * 5.2 - ny_f * 6.0)
    sky += (cloud_band * cloud_wave * 0.10)[:, :, None]

    # Delicate hazy Saigon skyline silhouettes (Landmark 81 + high-rises) in atmospheric perspective
    towers = [
        (0.02, 0.13, 0.66),
        (0.11, 0.22, 0.60),
        (0.20, 0.31, 0.64),
        (0.30, 0.39, 0.56),
        (0.39, 0.48, 0.62),
        # Landmark 81 stepped profile
        (0.49, 0.61, 0.55),
        (0.51, 0.59, 0.46),
        (0.53, 0.57, 0.38),
        (0.546, 0.554, 0.31),
        (0.62, 0.72, 0.61),
        (0.71, 0.82, 0.56),
        (0.81, 0.91, 0.63),
        (0.89, 0.99, 0.58),
    ]
    for x0, x1, top_y in towers:
        mask = (nx_f >= x0) & (nx_f <= x1) & (ny_f >= top_y)
        # Soft atmospheric blue-slate tint (bright enough to stay airy in Day & moody when tinted Night)
        t_col = np.array([0.62, 0.69, 0.79], dtype=np.float32)
        haze_blend = np.clip((ny_f - top_y) / max(0.05, 1.0 - top_y), 0.0, 1.0) * 0.35
        for ch_i in range(3):
            sky[:, :, ch_i] = np.where(mask, t_col[ch_i] * (1.0 - haze_blend) + 0.84 * haze_blend, sky[:, :, ch_i])

    # Soft lower horizon mist fade
    mist = np.clip((ny_f - 0.76) / 0.24, 0.0, 1.0) ** 1.4
    sky[:, :, 0] = sky[:, :, 0] * (1.0 - mist * 0.35) + 0.96 * (mist * 0.35)
    sky[:, :, 1] = sky[:, :, 1] * (1.0 - mist * 0.35) + 0.93 * (mist * 0.35)
    sky[:, :, 2] = sky[:, :, 2] * (1.0 - mist * 0.35) + 0.88 * (mist * 0.35)

    sky_u8 = np.clip(sky * 255.0, 0, 255).astype(np.uint8)
    tex["saigon_sky"] = make_image_from_rgba(
        "Tex_Room_SaigonSky",
        np.dstack([sky_u8, np.full((sh, sw), 255, dtype=np.uint8)]),
        "sRGB",
    )

    return tex


# ---------------------------------------------------------------------------
# Material Library (Exact Named Materials for Live Three.js Day/Night Lerp)
# ---------------------------------------------------------------------------
def make_pbr_material(
    name: str,
    base_hex: str = "#808080",
    metallic: float = 0.0,
    roughness: float = 0.5,
    coat_weight: float = 0.0,
    coat_roughness: float = 0.14,
    sheen_weight: float = 0.0,
    transmission: float = 0.0,
    ior: float = 1.45,
    alpha: float = 1.0,
    emission_hex: str = None,
    emission_strength: float = 0.0,
    double_sided: bool = False,
    color_image=None,
    multiply_base_color: bool = False,
    emissive_image=None,
    roughness_image=None,
    normal_image=None,
    normal_strength: float = 0.35,
    uv_scale=None,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (520, 0)

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (180, 0)
    base_rgba = hex_rgba(base_hex, 1.0)
    bsdf.inputs["Base Color"].default_value = base_rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["IOR"].default_value = ior
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if coat_weight > 0.0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if sheen_weight > 0.0 and "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen_weight
    if transmission > 0.0 and "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if emission_hex and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = hex_rgba(emission_hex, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if alpha < 0.999 and hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"

    vec_out = None
    if uv_scale is not None and (color_image or emissive_image or roughness_image or normal_image):
        tc = nt.nodes.new("ShaderNodeTexCoord")
        tc.location = (-820, 0)
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.location = (-620, 0)
        mp.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
        nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
        vec_out = mp.outputs["Vector"]

    if color_image is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.location = (-360, 240)
        tex.image = color_image
        if vec_out is not None:
            nt.links.new(vec_out, tex.inputs["Vector"])
        if multiply_base_color:
            # Official Blender glTF pattern: Mix Multiply with constant exports BOTH
            # baseColorTexture AND baseColorFactor so Three.js .color tints cleanly!
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.location = (-60, 240)
            mix.inputs["Factor"].default_value = 1.0
            mix.inputs[7].default_value = base_rgba
            nt.links.new(tex.outputs["Color"], mix.inputs[6])
            nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
        else:
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if emission_hex is not None and emission_strength > 0.0 and emissive_image is None:
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])

    if emissive_image is not None:
        etex = nt.nodes.new("ShaderNodeTexImage")
        etex.location = (-360, 120)
        etex.image = emissive_image
        if vec_out is not None:
            nt.links.new(vec_out, etex.inputs["Vector"])
        nt.links.new(etex.outputs["Color"], bsdf.inputs["Base Color"])
        nt.links.new(etex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if roughness_image is not None:
        rtex = nt.nodes.new("ShaderNodeTexImage")
        rtex.location = (-360, -40)
        rtex.image = roughness_image
        if vec_out is not None:
            nt.links.new(vec_out, rtex.inputs["Vector"])
        nt.links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])

    if normal_image is not None:
        ntex = nt.nodes.new("ShaderNodeTexImage")
        ntex.location = (-460, -280)
        ntex.image = normal_image
        if vec_out is not None:
            nt.links.new(vec_out, ntex.inputs["Vector"])
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.location = (-180, -280)
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def build_materials(tex):
    m = {}

    # --- CRITICAL NAMED MATERIALS FOR THREE.JS DAY/NIGHT SWITCHING ---
    # 1. Neutral warm plaster base (#8A837B) — untextured color so Three.js cleanly
    #    tints to warm cream (#C9B9A3) in Day and dark obsidian (#141923) in Night.
    m["room_wall"] = make_pbr_material(
        "Mat_Room_Wall",
        base_hex="#8A837B",
        roughness=0.84,
    )

    # 2. Matte satin porcelain tile (#6E6C6A) multiplied by near-white tile grid texture
    #    so Three.js tints cleanly to warm light stone (#C4BEB5) in Day & dark slate (#161B24) in Night!
    m["room_floor"] = make_pbr_material(
        "Mat_Room_Floor",
        base_hex="#6E6C6A",
        roughness=0.48,
        coat_weight=0.06,
        coat_roughness=0.26,
        color_image=tex["floor_tile"],
        multiply_base_color=True,
        roughness_image=tex["floor_rough"],
        normal_image=tex["floor_normal"],
        normal_strength=0.35,
        uv_scale=(0.55, 0.55),
    )

    # 3. Dark architectural floor slab border
    m["floor_slab"] = make_pbr_material(
        "Mat_Room_Floor_Slab",
        base_hex="#1E232C",
        metallic=0.08,
        roughness=0.50,
    )

    # 4. Deep matte architectural cutaway cap
    m["cutaway_cap"] = make_pbr_material(
        "Mat_Cutaway_Cap",
        base_hex="#151921",
        metallic=0.12,
        roughness=0.38,
    )

    # 5. Unlit/emissive sky plane behind balcony glass
    m["balcony_sky"] = make_pbr_material(
        "Mat_Balcony_Sky",
        base_hex="#FFFFFF",
        roughness=0.90,
        emission_hex="#FFFFFF",
        emission_strength=1.55,
        emissive_image=tex["saigon_sky"],
        double_sided=True,
    )

    # 6. Unlit/emissive sky plane behind +Y back window
    m["backwindow_sky"] = make_pbr_material(
        "Mat_BackWindow_Sky",
        base_hex="#FFFFFF",
        roughness=0.90,
        emission_hex="#FFFFFF",
        emission_strength=1.45,
        emissive_image=tex["saigon_sky"],
        double_sided=True,
    )

    # 7. Warm 2800K emissive (nightstand orb, wall sconce, arc lamp bulb, bed underglow, shelf warm LEDs)
    m["warm_emit"] = make_pbr_material(
        "Mat_Room_Warm_Emit",
        base_hex="#FFD59A",
        roughness=0.25,
        emission_hex="#FFB14A",
        emission_strength=4.8,
    )

    # 8. Signature emerald emissive (homelab LEDs, chair crest, rug trim, bookshelf accent)
    m["emerald_emit"] = make_pbr_material(
        "Mat_Room_Emerald_Emit",
        base_hex="#10B981",
        roughness=0.24,
        emission_hex="#10B981",
        emission_strength=3.6,
    )

    # --- SUPPORTING ARCHITECTURAL & PROP PBR MATERIALS ---
    m["baseboard"] = make_pbr_material("Mat_Room_Baseboard", "#232832", roughness=0.46)
    m["slab_trim_metal"] = make_pbr_material("Mat_Room_SlabTrim", "#4C5668", metallic=0.82, roughness=0.30)
    m["aluminum_dark"] = make_pbr_material("Mat_Room_AluminumDark", "#252A33", metallic=0.84, roughness=0.28)
    m["obsidian_steel"] = make_pbr_material("Mat_Room_ObsidianSteel", "#171C26", metallic=0.68, roughness=0.34)
    m["obsidian_matte"] = make_pbr_material("Mat_Room_ObsidianMatte", "#1A202B", metallic=0.12, roughness=0.45)
    m["obsidian_dark"] = make_pbr_material("Mat_Room_ObsidianDark", "#12161F", metallic=0.22, roughness=0.40)
    m["aluminum"] = make_pbr_material("Mat_Room_AnodizedAluminum", "#B8C2CC", metallic=0.88, roughness=0.27)
    m["titanium"] = make_pbr_material("Mat_Room_BrushedTitanium", "#5D6877", metallic=0.84, roughness=0.30)
    m["chrome"] = make_pbr_material("Mat_Room_Chrome", "#DCE3EA", metallic=0.96, roughness=0.12)
    m["brushed_bronze"] = make_pbr_material("Mat_Room_BrushedBronze", "#9E784B", metallic=0.88, roughness=0.28)
    m["walnut"] = make_pbr_material(
        "Mat_Room_Walnut",
        "#5A3A24",
        roughness=0.38,
        coat_weight=0.16,
        coat_roughness=0.24,
        color_image=tex["walnut"],
        uv_scale=(0.9, 0.9),
    )

    # Glass & curtains
    m["window_glass"] = make_pbr_material(
        "Mat_Room_WindowGlass",
        "#B8D4E8",
        metallic=0.02,
        roughness=0.06,
        alpha=0.14,
        coat_weight=0.45,
        coat_roughness=0.08,
        double_sided=True,
    )
    m["curtain_sheer"] = make_pbr_material(
        "Mat_Room_CurtainSheer",
        "#3A424E",
        roughness=0.88,
        alpha=1.0,
        double_sided=True,
    )
    m["glass_clear"] = make_pbr_material(
        "Mat_Room_GlassClear",
        "#EFF7FA",
        roughness=0.04,
        alpha=0.26,
        coat_weight=0.70,
        double_sided=True,
    )
    m["glass_smoked"] = make_pbr_material(
        "Mat_Room_GlassSmoked",
        "#B0C2D6",
        roughness=0.05,
        alpha=0.14,
        coat_weight=0.55,
        double_sided=True,
    )

    # Soft furnishings & textiles
    m["entry_mat"] = make_pbr_material(
        "Mat_Room_EntryMat",
        "#252B36",
        roughness=0.95,
        color_image=tex["fabric_charcoal"],
        uv_scale=(3.2, 3.2),
    )
    m["headboard_pad"] = make_pbr_material("Mat_Room_HeadboardPad", "#2B313D", roughness=0.88, sheen_weight=0.25)
    m["mattress_sheet"] = make_pbr_material("Mat_Room_MattressSheet", "#D8D3C9", roughness=0.86)
    m["duvet_charcoal"] = make_pbr_material(
        "Mat_Room_DuvetCharcoal",
        "#2D3442",
        roughness=0.90,
        sheen_weight=0.22,
        color_image=tex["fabric_charcoal"],
        uv_scale=(1.8, 1.8),
    )
    m["throw_emerald"] = make_pbr_material("Mat_Room_ThrowEmerald", "#115C47", roughness=0.90, sheen_weight=0.28)
    m["pillow_linen"] = make_pbr_material("Mat_Room_PillowLinen", "#DDD8CE", roughness=0.86, sheen_weight=0.20)
    m["chair_fabric"] = make_pbr_material("Mat_Room_ChairFabric", "#1D232E", roughness=0.86, sheen_weight=0.30)
    m["chair_mesh"] = make_pbr_material("Mat_Room_ChairMesh", "#1B212D", metallic=0.10, roughness=0.56, alpha=0.68)
    m["rug_charcoal"] = make_pbr_material(
        "Mat_Room_RugCharcoal",
        "#1E2430",
        roughness=0.92,
        sheen_weight=0.22,
        color_image=tex["rug_weave"],
        uv_scale=(3.4, 3.4),
    )
    m["linen_dark"] = make_pbr_material("Mat_Room_LinenDark", "#343C4A", roughness=0.90, sheen_weight=0.20)

    # Prop accents & telemetry
    m["cyan_glow"] = make_pbr_material("Mat_Room_CyanGlow", "#38BDF8", roughness=0.20, emission_hex="#38BDF8", emission_strength=4.5)
    m["oled_screen"] = make_pbr_material(
        "Mat_Room_HomelabOLED",
        "#0B111A",
        roughness=0.14,
        coat_weight=0.35,
        emission_strength=3.2,
        emissive_image=tex["homelab_oled"],
    )
    m["condensed_milk"] = make_pbr_material("Mat_Room_CondensedMilk", "#F7E9CB", roughness=0.20, coat_weight=0.25)
    m["coffee_dark"] = make_pbr_material("Mat_Room_CoffeeDark", "#2A1105", roughness=0.06, coat_weight=0.50)
    m["ceramic_ivory"] = make_pbr_material("Mat_Room_CeramicIvory", "#DCD6CC", roughness=0.44, coat_weight=0.14)
    m["ceramic_slate"] = make_pbr_material("Mat_Room_CeramicSlate", "#2D3542", metallic=0.05, roughness=0.48)
    m["soil"] = make_pbr_material("Mat_Room_Soil", "#241B14", roughness=0.95)
    m["snake_plant"] = make_pbr_material("Mat_Room_SnakePlant", "#2E603B", roughness=0.42, coat_weight=0.16, color_image=tex["snake_plant"])
    m["trophy_gold"] = make_pbr_material("Mat_Room_TrophyGold", "#F0BE59", metallic=0.94, roughness=0.18)
    m["emerald_metal"] = make_pbr_material("Mat_Room_EmeraldMetal", "#10B981", metallic=0.72, roughness=0.24)
    m["stone_base"] = make_pbr_material("Mat_Room_StoneBase", "#242A34", metallic=0.06, roughness=0.62)
    m["cable_obsidian"] = make_pbr_material("Mat_Room_CableObsidian", "#202734", metallic=0.12, roughness=0.52)
    m["cable_emerald"] = make_pbr_material("Mat_Room_CableEmerald", "#10B981", metallic=0.15, roughness=0.45)
    m["cable_cyan"] = make_pbr_material("Mat_Room_CableCyan", "#38BDF8", metallic=0.15, roughness=0.45)
    m["pages"] = make_pbr_material("Mat_Room_BookPages", "#E4DDD0", roughness=0.82)
    m["book_obsidian"] = make_pbr_material("Mat_Room_BookObsidian", "#1F2736", roughness=0.60)
    m["book_navy"] = make_pbr_material("Mat_Room_BookNavy", "#1D3B60", roughness=0.56)
    m["book_slate"] = make_pbr_material("Mat_Room_BookSlate", "#4A596D", roughness=0.58)
    m["book_rust"] = make_pbr_material("Mat_Room_BookRust", "#8E3E2B", roughness=0.56)
    m["book_forest"] = make_pbr_material("Mat_Room_BookForest", "#155742", roughness=0.56)
    m["book_sand"] = make_pbr_material("Mat_Room_BookSand", "#C5B9A4", roughness=0.64)
    m["book_amber"] = make_pbr_material("Mat_Room_BookAmber", "#B87A24", roughness=0.54)

    return m


# ---------------------------------------------------------------------------
# Clean BMesh Multi-Material Geometry Builder (Lean WebGL Draw Calls)
# ---------------------------------------------------------------------------
class MeshBuilder:
    def __init__(self):
        self.bm = bmesh.new()
        self.uv_layer = self.bm.loops.layers.uv.new("UVMap")
        self.materials = []
        self.mat_idx = {}

    def _get_mat_index(self, mat) -> int:
        key = mat.name
        if key not in self.mat_idx:
            self.mat_idx[key] = len(self.materials)
            self.materials.append(mat)
        return self.mat_idx[key]

    def _box_uv(self, faces, scale: float = 1.5):
        for f in faces:
            n = f.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for loop in f.loops:
                co = loop.vert.co
                if az >= ax and az >= ay:
                    u, v = co.x * scale, co.y * scale
                elif ay >= ax and ay >= az:
                    u, v = co.x * scale, co.z * scale
                else:
                    u, v = co.y * scale, co.z * scale
                loop[self.uv_layer].uv = (u, v)

    def _merge_sub(self, sub_bm: bmesh.types.BMesh, mat, uv_scale: float = 1.5, custom_uv: bool = False):
        m_idx = self._get_mat_index(mat)
        bmesh.ops.recalc_face_normals(sub_bm, faces=sub_bm.faces)
        sub_uv = sub_bm.loops.layers.uv.active if custom_uv else None

        v_map = {}
        for v in sub_bm.verts:
            v_map[v] = self.bm.verts.new(v.co)
        created_faces = []
        for f in sub_bm.faces:
            try:
                nf = self.bm.faces.new([v_map[v] for v in f.verts])
            except ValueError:
                continue
            nf.material_index = m_idx
            nf.smooth = True
            if custom_uv and sub_uv is not None:
                for nl, ol in zip(nf.loops, f.loops):
                    nl[self.uv_layer].uv = ol[sub_uv].uv
            created_faces.append(nf)
        if not custom_uv:
            for f in created_faces:
                f.normal_update()
            self._box_uv(created_faces, scale=uv_scale)
        sub_bm.free()

    def transform(self, mat4: Matrix):
        bmesh.ops.transform(self.bm, matrix=mat4, verts=self.bm.verts)

    def add_box(
        self,
        center,
        size,
        mat,
        bevel: float = 0.0,
        segments: int = 1,
        rot=(0.0, 0.0, 0.0),
        uv_scale: float = 1.5,
    ):
        sx, sy, sz = size
        sub = bmesh.new()
        bmesh.ops.create_cube(sub, size=1.0)
        bmesh.ops.scale(sub, vec=(sx, sy, sz), verts=sub.verts)
        if bevel > 0.0:
            max_bev = min(sx, sy, sz) * 0.40
            b = min(bevel, max_bev)
            if b > 1e-5:
                bmesh.ops.bevel(
                    sub,
                    geom=list(sub.edges),
                    offset=b,
                    offset_type="OFFSET",
                    segments=segments,
                    profile=0.5,
                    affect="EDGES",
                    clamp_overlap=True,
                )
        if rot != (0.0, 0.0, 0.0):
            rmat = Euler(rot, "XYZ").to_matrix().to_4x4()
            bmesh.ops.transform(sub, matrix=rmat, verts=sub.verts)
        bmesh.ops.translate(sub, vec=Vector(center), verts=sub.verts)
        self._merge_sub(sub, mat, uv_scale=uv_scale)

    def add_cylinder(
        self,
        center,
        radius: float,
        height: float,
        mat,
        segs: int = 16,
        r_top: float = None,
        bevel: float = 0.0,
        bevel_segs: int = 1,
        rot=(0.0, 0.0, 0.0),
        cap_ends: bool = True,
        uv_scale: float = 1.5,
    ):
        r1 = radius
        r2 = radius if r_top is None else r_top
        sub = bmesh.new()
        bmesh.ops.create_cone(
            sub,
            cap_ends=cap_ends,
            cap_tris=False,
            segments=segs,
            radius1=r1,
            radius2=r2,
            depth=height,
        )
        if bevel > 0.0 and cap_ends:
            rim_edges = [
                e for e in sub.edges
                if len(e.link_faces) == 2 and abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4
            ]
            b = min(bevel, min(r1, r2, height) * 0.35)
            if rim_edges and b > 1e-5:
                bmesh.ops.bevel(
                    sub,
                    geom=rim_edges,
                    offset=b,
                    offset_type="OFFSET",
                    segments=bevel_segs,
                    profile=0.5,
                    affect="EDGES",
                    clamp_overlap=True,
                )
        if rot != (0.0, 0.0, 0.0):
            rmat = Euler(rot, "XYZ").to_matrix().to_4x4()
            bmesh.ops.transform(sub, matrix=rmat, verts=sub.verts)
        bmesh.ops.translate(sub, vec=Vector(center), verts=sub.verts)
        self._merge_sub(sub, mat, uv_scale=uv_scale)

    def add_uvsphere(self, center, radius: float, mat, u_segs: int = 24, v_segs: int = 16):
        sub = bmesh.new()
        bmesh.ops.create_uvsphere(sub, u_segments=u_segs, v_segments=v_segs, radius=radius)
        bmesh.ops.translate(sub, vec=Vector(center), verts=sub.verts)
        self._merge_sub(sub, mat, uv_scale=1.0)

    def add_lathe(
        self,
        profile_rz,
        mat,
        segs: int = 20,
        center=(0.0, 0.0, 0.0),
        rot=(0.0, 0.0, 0.0),
        cap_bottom: bool = True,
        cap_top: bool = True,
        uv_scale: float = 1.5,
    ):
        sub = bmesh.new()
        rings = []
        for r, z in profile_rz:
            if r <= 1e-6:
                rings.append([sub.verts.new((0.0, 0.0, z))])
            else:
                ring = []
                for i in range(segs):
                    ang = 2.0 * math.pi * i / segs
                    ring.append(sub.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
                rings.append(ring)

        for idx in range(len(rings) - 1):
            rA, rB = rings[idx], rings[idx + 1]
            if len(rA) == 1 and len(rB) > 1:
                for i in range(segs):
                    sub.faces.new((rA[0], rB[(i + 1) % segs], rB[i]))
            elif len(rA) > 1 and len(rB) == 1:
                for i in range(segs):
                    sub.faces.new((rA[i], rA[(i + 1) % segs], rB[0]))
            elif len(rA) > 1 and len(rB) > 1:
                for i in range(segs):
                    ni = (i + 1) % segs
                    sub.faces.new((rA[i], rA[ni], rB[ni], rB[i]))

        if cap_bottom and len(rings[0]) > 2:
            sub.faces.new(list(reversed(rings[0])))
        if cap_top and len(rings[-1]) > 2:
            sub.faces.new(rings[-1])

        if rot != (0.0, 0.0, 0.0):
            rmat = Euler(rot, "XYZ").to_matrix().to_4x4()
            bmesh.ops.transform(sub, matrix=rmat, verts=sub.verts)
        bmesh.ops.translate(sub, vec=Vector(center), verts=sub.verts)
        self._merge_sub(sub, mat, uv_scale=uv_scale)

    def add_tube(
        self,
        points,
        radii,
        mat,
        radial_segs: int = 8,
        cap_ends: bool = True,
        closed: bool = False,
        uv_scale: float = 2.0,
    ):
        pts = [Vector(p) for p in points]
        n_pts = len(pts)
        if n_pts < 2:
            return

        if isinstance(radii, (int, float)):
            r_list = [(float(radii), float(radii))] * n_pts
        elif isinstance(radii, tuple) and len(radii) == 2 and isinstance(radii[0], (int, float)):
            r_list = [(float(radii[0]), float(radii[1]))] * n_pts
        else:
            r_list = [
                (float(r), float(r)) if isinstance(r, (int, float)) else (float(r[0]), float(r[1]))
                for r in radii
            ]

        tangents = []
        for i in range(n_pts):
            if closed:
                t = pts[(i + 1) % n_pts] - pts[(i - 1) % n_pts]
            elif i == 0:
                t = pts[1] - pts[0]
            elif i == n_pts - 1:
                t = pts[-1] - pts[-2]
            else:
                d1 = (pts[i] - pts[i - 1]).normalized()
                d2 = (pts[i + 1] - pts[i]).normalized()
                t = d1 + d2
            t = Vector((0.0, 0.0, 1.0)) if t.length < 1e-6 else t.normalized()
            tangents.append(t)

        ref = Vector((0.0, 0.0, 1.0)) if abs(tangents[0].z) < 0.9 else Vector((1.0, 0.0, 0.0))
        norm = tangents[0].cross(ref).normalized()
        frames = []
        for i in range(n_pts):
            if i > 0:
                q = tangents[i - 1].rotation_difference(tangents[i])
                norm = q @ norm
                norm = norm - tangents[i] * norm.dot(tangents[i])
                if norm.length < 1e-6:
                    alt = Vector((0.0, 0.0, 1.0)) if abs(tangents[i].z) < 0.9 else Vector((1.0, 0.0, 0.0))
                    norm = tangents[i].cross(alt)
                norm.normalize()
            binorm = tangents[i].cross(norm).normalized()
            frames.append((norm.copy(), binorm))

        sub = bmesh.new()
        rings = []
        for i in range(n_pts):
            p = pts[i]
            n_vec, b_vec = frames[i]
            rx, ry = r_list[i]
            ring = []
            for j in range(radial_segs):
                ang = 2.0 * math.pi * j / radial_segs
                co = p + n_vec * (rx * math.cos(ang)) + b_vec * (ry * math.sin(ang))
                ring.append(sub.verts.new(co))
            rings.append(ring)

        count = n_pts if closed else n_pts - 1
        for i in range(count):
            rA = rings[i]
            rB = rings[(i + 1) % n_pts]
            for j in range(radial_segs):
                nj = (j + 1) % radial_segs
                sub.faces.new((rA[j], rA[nj], rB[nj], rB[j]))

        if cap_ends and not closed:
            sub.faces.new(list(reversed(rings[0])))
            sub.faces.new(rings[-1])

        self._merge_sub(sub, mat, uv_scale=uv_scale)

    def add_rounded_slab(
        self,
        center,
        width: float,
        depth: float,
        thickness: float,
        corner_r: float,
        mat,
        corner_segs: int = 4,
        bevel: float = 0.002,
        bevel_segs: int = 1,
        rot=(0.0, 0.0, 0.0),
        uv_scale: float = 1.5,
    ):
        hw, hd = width * 0.5, depth * 0.5
        cr = min(corner_r, hw * 0.9, hd * 0.9)
        pts_2d = []
        corners = [
            (hw - cr, hd - cr, 0.0),
            (-hw + cr, hd - cr, math.pi * 0.5),
            (-hw + cr, -hd + cr, math.pi),
            (hw - cr, -hd + cr, math.pi * 1.5),
        ]
        for cx, cy, start_a in corners:
            for i in range(corner_segs + 1):
                ang = start_a + (math.pi * 0.5) * (i / corner_segs)
                pts_2d.append((cx + cr * math.cos(ang), cy + cr * math.sin(ang)))

        sub = bmesh.new()
        bot_v = [sub.verts.new((x, y, -thickness * 0.5)) for x, y in pts_2d]
        top_v = [sub.verts.new((x, y, thickness * 0.5)) for x, y in pts_2d]
        n = len(pts_2d)
        for i in range(n):
            ni = (i + 1) % n
            sub.faces.new((bot_v[i], bot_v[ni], top_v[ni], top_v[i]))
        sub.faces.new(list(reversed(bot_v)))
        sub.faces.new(top_v)

        if bevel > 0.0:
            rim_edges = [e for e in sub.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-5]
            b = min(bevel, thickness * 0.35)
            if rim_edges and b > 1e-5:
                bmesh.ops.bevel(
                    sub,
                    geom=rim_edges,
                    offset=b,
                    offset_type="OFFSET",
                    segments=bevel_segs,
                    profile=0.5,
                    affect="EDGES",
                    clamp_overlap=True,
                )

        if rot != (0.0, 0.0, 0.0):
            rmat = Euler(rot, "XYZ").to_matrix().to_4x4()
            bmesh.ops.transform(sub, matrix=rmat, verts=sub.verts)
        bmesh.ops.translate(sub, vec=Vector(center), verts=sub.verts)
        self._merge_sub(sub, mat, uv_scale=uv_scale)

    def add_rounded_frame(
        self,
        center,
        outer_w: float,
        outer_d: float,
        border_w: float,
        thickness: float,
        corner_r: float,
        mat,
        corner_segs: int = 4,
        uv_scale: float = 2.0,
    ):
        def ring_pts(w, d, cr):
            hw, hd = w * 0.5, d * 0.5
            r = max(0.002, min(cr, hw * 0.9, hd * 0.9))
            out = []
            corners = [
                (hw - r, hd - r, 0.0),
                (-hw + r, hd - r, math.pi * 0.5),
                (-hw + r, -hd + r, math.pi),
                (hw - r, -hd + r, math.pi * 1.5),
            ]
            for cx, cy, sa in corners:
                for i in range(corner_segs + 1):
                    ang = sa + (math.pi * 0.5) * (i / corner_segs)
                    out.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
            return out

        op = ring_pts(outer_w, outer_d, corner_r)
        ip = ring_pts(outer_w - 2 * border_w, outer_d - 2 * border_w, max(0.005, corner_r - border_w))
        n = len(op)
        sub = bmesh.new()
        ob = [sub.verts.new((x, y, -thickness * 0.5)) for x, y in op]
        ot = [sub.verts.new((x, y, thickness * 0.5)) for x, y in op]
        ib = [sub.verts.new((x, y, -thickness * 0.5)) for x, y in ip]
        it = [sub.verts.new((x, y, thickness * 0.5)) for x, y in ip]

        for i in range(n):
            ni = (i + 1) % n
            sub.faces.new((ob[i], ob[ni], ot[ni], ot[i]))
            sub.faces.new((it[i], it[ni], ib[ni], ib[i]))
            sub.faces.new((ot[i], ot[ni], it[ni], it[i]))
            sub.faces.new((ib[i], ib[ni], ob[ni], ob[i]))

        bmesh.ops.translate(sub, vec=Vector(center), verts=sub.verts)
        self._merge_sub(sub, mat, uv_scale=uv_scale)

    def add_solid_surface_grid(self, grid_top, grid_bot, mat, uv_grid=None):
        rows = len(grid_top)
        cols = len(grid_top[0])
        sub = bmesh.new()
        uv_l = sub.loops.layers.uv.new("UVMap") if uv_grid is not None else None

        vt = [[sub.verts.new(Vector(grid_top[r][c])) for c in range(cols)] for r in range(rows)]
        vb = [[sub.verts.new(Vector(grid_bot[r][c])) for c in range(cols)] for r in range(rows)]

        def assign_uv(face, coords):
            if uv_l is not None:
                for loop, uv in zip(face.loops, coords):
                    loop[uv_l].uv = uv

        for r in range(rows - 1):
            for c in range(cols - 1):
                ft = sub.faces.new((vt[r][c], vt[r][c + 1], vt[r + 1][c + 1], vt[r + 1][c]))
                fb = sub.faces.new((vb[r][c], vb[r + 1][c], vb[r + 1][c + 1], vb[r][c + 1]))
                if uv_grid is not None:
                    assign_uv(ft, [uv_grid[r][c], uv_grid[r][c + 1], uv_grid[r + 1][c + 1], uv_grid[r + 1][c]])
                    assign_uv(fb, [uv_grid[r][c], uv_grid[r + 1][c], uv_grid[r + 1][c + 1], uv_grid[r][c + 1]])

        for c in range(cols - 1):
            f1 = sub.faces.new((vb[0][c], vb[0][c + 1], vt[0][c + 1], vt[0][c]))
            f2 = sub.faces.new((vt[rows - 1][c], vt[rows - 1][c + 1], vb[rows - 1][c + 1], vb[rows - 1][c]))
            if uv_grid is not None:
                assign_uv(f1, [uv_grid[0][c], uv_grid[0][c + 1], uv_grid[0][c + 1], uv_grid[0][c]])
                assign_uv(f2, [uv_grid[rows - 1][c], uv_grid[rows - 1][c + 1], uv_grid[rows - 1][c + 1], uv_grid[rows - 1][c]])
        for r in range(rows - 1):
            f3 = sub.faces.new((vt[r][0], vt[r + 1][0], vb[r + 1][0], vb[r][0]))
            f4 = sub.faces.new((vb[r][cols - 1], vb[r + 1][cols - 1], vt[r + 1][cols - 1], vt[r][cols - 1]))
            if uv_grid is not None:
                assign_uv(f3, [uv_grid[r][0], uv_grid[r + 1][0], uv_grid[r + 1][0], uv_grid[r][0]])
                assign_uv(f4, [uv_grid[r][cols - 1], uv_grid[r + 1][cols - 1], uv_grid[r + 1][cols - 1], uv_grid[r][cols - 1]])

        self._merge_sub(sub, mat, custom_uv=(uv_grid is not None))

    def add_quad_uv(self, v0, v1, v2, v3, mat):
        sub = bmesh.new()
        uv_l = sub.loops.layers.uv.new("UVMap")
        vs = [sub.verts.new(Vector(v)) for v in (v0, v1, v2, v3)]
        f = sub.faces.new(vs)
        uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
        for loop, uv in zip(f.loops, uvs):
            loop[uv_l].uv = uv
        self._merge_sub(sub, mat, custom_uv=True)

    def finalize(self, name: str, collection, parent=None, location=(0.0, 0.0, 0.0), rotation=(0.0, 0.0, 0.0), sharp_angle_deg: float = 42.0):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        angle_rad = math.radians(sharp_angle_deg)
        for f in self.bm.faces:
            f.smooth = True
        for e in self.bm.edges:
            if len(e.link_faces) == 2:
                e.smooth = e.calc_face_angle(0.0) < angle_rad
            else:
                e.smooth = False

        mesh = bpy.data.meshes.new(name + "_Mesh")
        self.bm.to_mesh(mesh)
        self.bm.free()
        mesh.update()

        for m in self.materials:
            mesh.materials.append(m)

        obj = bpy.data.objects.new(name, mesh)
        obj.location = Vector(location)
        obj.rotation_euler = Euler(rotation, "XYZ")
        collection.objects.link(obj)
        if parent is not None:
            obj.parent = parent

        tri_count = sum(max(0, len(p.vertices) - 2) for p in mesh.polygons)
        return obj, tri_count


def catmull_rom_chain(ctrl_pts, steps_per_seg: int = 4):
    pts = [Vector(p) for p in ctrl_pts]
    if len(pts) < 2:
        return pts
    ext = [pts[0] + (pts[0] - pts[1])] + pts + [pts[-1] + (pts[-1] - pts[-2])]
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for s in range(steps_per_seg):
            t = s / steps_per_seg
            t2 = t * t
            t3 = t2 * t
            p = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append(p)
    out.append(pts[-1])
    return out


def bezier_cubic(p0, p1, p2, p3, steps: int = 12):
    v0, v1, v2, v3 = Vector(p0), Vector(p1), Vector(p2), Vector(p3)
    out = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1.0 - t
        p = (mt ** 3) * v0 + 3 * (mt ** 2) * t * v1 + 3 * mt * (t ** 2) * v2 + (t ** 3) * v3
        out.append(p)
    return out


def make_sky_quad_obj(name, v0, v1, v2, v3, mat, collection, expected_normal):
    """Creates a dedicated 2-triangle upright UV-mapped sky plane with verified normal."""
    bm = bmesh.new()
    vs = [bm.verts.new(Vector(v)) for v in (v0, v1, v2, v3)]
    f = bm.faces.new(vs)
    bm.normal_update()
    if f.normal.dot(Vector(expected_normal)) < 0:
        f.normal_flip()
    uv_l = bm.loops.layers.uv.verify()
    uv_map = {vs[0]: (0.0, 0.0), vs[1]: (1.0, 0.0), vs[2]: (1.0, 1.0), vs[3]: (0.0, 1.0)}
    for loop in f.loops:
        loop[uv_l].uv = uv_map[loop.vert]
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj, 2


# ---------------------------------------------------------------------------
# 1. Architectural Shell: Floating Slab, Tiled Floor, Cutaway Walls, Caps
# ---------------------------------------------------------------------------
def build_architectural_shell(m, col):
    tris = 0

    slab_w = X_MAX - X_WALL_OUTER  # 4.67m
    slab_d = Y_WALL_OUTER - Y_MIN  # 3.855m
    slab_cx = (X_WALL_OUTER + X_MAX) * 0.5  # -0.485
    slab_cy = (Y_MIN + Y_WALL_OUTER) * 0.5  # -1.2725

    # --- A. Architectural Floor Slab Base + Shadow Plinth + Brushed Reveal Band ---
    mb_slab = MeshBuilder()
    tile_h = 0.014
    # Main structural slab Z = -0.884 .. -0.738
    mb_slab.add_box(
        (slab_cx, slab_cy, Z_SLAB_BOT + (SLAB_T - tile_h) * 0.5),
        (slab_w, slab_d, SLAB_T - tile_h),
        m["floor_slab"],
        bevel=0.008,
        segments=2,
    )
    # Recessed lower shadow plinth under slab for clean floating diorama look
    mb_slab.add_box(
        (slab_cx, slab_cy, Z_SLAB_BOT - 0.012),
        (slab_w - 0.14, slab_d - 0.14, 0.024),
        m["cutaway_cap"],
        bevel=0.004,
    )
    # Brushed titanium reveal band around cutaway slab perimeter
    mb_slab.add_box(
        (slab_cx, slab_cy, Z_FLOOR - 0.036),
        (slab_w + 0.006, slab_d + 0.006, 0.011),
        m["slab_trim_metal"],
        bevel=0.002,
    )
    # Clean bevel dark edge trim right along the open cutaway floor perimeter (+X and -Y)
    edge_t = 0.016
    mb_slab.add_box(
        (X_MAX - edge_t * 0.5, slab_cy, Z_FLOOR - tile_h * 0.5),
        (edge_t, slab_d, tile_h),
        m["cutaway_cap"],
        bevel=0.002,
    )
    mb_slab.add_box(
        (slab_cx, Y_MIN + edge_t * 0.5, Z_FLOOR - tile_h * 0.5),
        (slab_w, edge_t, tile_h),
        m["cutaway_cap"],
        bevel=0.002,
    )
    _, t = mb_slab.finalize("Room_Floor_Slab", col, sharp_angle_deg=42.0)
    tris += t

    # --- B. Interior Porcelain Tiled Floor Grid (Room_Floor_Tiles, top strictly at Z = -0.724!) ---
    mb_floor = MeshBuilder()
    fx0, fx1 = X_WALL_INNER, X_MAX - edge_t
    fy0, fy1 = Y_MIN + edge_t, Y_WALL_INNER
    mb_floor.add_box(
        ((fx0 + fx1) * 0.5, (fy0 + fy1) * 0.5, Z_FLOOR - tile_h * 0.5),
        (fx1 - fx0, fy1 - fy0, tile_h),
        m["room_floor"],
        bevel=0.0015,
        segments=1,
        uv_scale=1.0,
    )
    _, t = mb_floor.finalize("Room_Floor_Tiles", col, sharp_angle_deg=42.0)
    tris += t

    # --- C. Cutaway Plaster Walls (+Y Desk Wall & -X Balcony/Entry Wall) ---
    mb_walls = MeshBuilder()
    wy_c = (Y_WALL_INNER + Y_WALL_OUTER) * 0.5  # +0.595
    wx_c = (X_WALL_OUTER + X_WALL_INNER) * 0.5  # -2.760

    def add_y_wall_seg(x0, x1, z0, z1):
        mb_walls.add_box(
            ((x0 + x1) * 0.5, wy_c, (z0 + z1) * 0.5),
            (x1 - x0, WALL_T, z1 - z0),
            m["room_wall"],
            bevel=0.0,
            uv_scale=0.5,
        )

    def add_x_wall_seg(y0, y1, z0, z1):
        mb_walls.add_box(
            (wx_c, (y0 + y1) * 0.5, (z0 + z1) * 0.5),
            (WALL_T, y1 - y0, z1 - z0),
            m["room_wall"],
            bevel=0.0,
            uv_scale=0.5,
        )

    # +Y Wall segments leaving open Beat 01 window X in [-2.08, -1.10], Z in [-0.62, +1.76]
    add_y_wall_seg(X_WALL_INNER, BACKWIN_X0, Z_FLOOR, Z_WALL_TOP)     # Left corner pier
    add_y_wall_seg(BACKWIN_X0, BACKWIN_X1, Z_FLOOR, BACKWIN_Z0)       # Window sill
    add_y_wall_seg(BACKWIN_X0, BACKWIN_X1, BACKWIN_Z1, Z_WALL_TOP)    # Window header
    add_y_wall_seg(BACKWIN_X1, X_MAX, Z_FLOOR, Z_WALL_TOP)            # Main desk wall

    # -X Wall segments leaving open Entry Doorway (Y: -3.02..-2.14, Z: -0.724..+1.36)
    # and Sliding Balcony Door (Y: -1.92..-0.26, Z: -0.68..+1.52)
    add_x_wall_seg(Y_MIN, DOOR_Y0, Z_FLOOR, Z_WALL_TOP)               # Front narrow pier
    add_x_wall_seg(DOOR_Y0, DOOR_Y1, DOOR_Z1, Z_WALL_TOP)             # Doorway header
    add_x_wall_seg(DOOR_Y1, BALC_Y0, Z_FLOOR, Z_WALL_TOP)             # Sconce pier
    add_x_wall_seg(BALC_Y0, BALC_Y1, Z_FLOOR, BALC_Z0)                # Balcony low sill
    add_x_wall_seg(BALC_Y0, BALC_Y1, BALC_Z1, Z_WALL_TOP)             # Balcony header (AC zone)
    add_x_wall_seg(BALC_Y1, Y_WALL_OUTER, Z_FLOOR, Z_WALL_TOP)        # Back-left corner pier (incl. L-corner!)

    _, t = mb_walls.finalize("Room_Walls", col, sharp_angle_deg=40.0)
    tris += t

    # --- D. Crisp Matte Dark Architectural Cutaway Caps & Baseboards ---
    mb_caps = MeshBuilder()
    cap_t = 0.018
    cap_w = WALL_T + 0.010

    # Top cap along +Y wall (X: -2.825 .. +1.855)
    mb_caps.add_box(
        ((X_WALL_OUTER + X_MAX) * 0.5, wy_c, Z_WALL_TOP + cap_t * 0.5),
        (slab_w + 0.010, cap_w, cap_t),
        m["cutaway_cap"],
        bevel=0.003,
    )
    # Top cap along -X wall (Y: -3.205 .. +0.535)
    xwall_inner_len = Y_WALL_INNER - Y_MIN
    mb_caps.add_box(
        (wx_c, (Y_MIN + Y_WALL_INNER) * 0.5, Z_WALL_TOP + cap_t * 0.5),
        (cap_w, xwall_inner_len + 0.010, cap_t),
        m["cutaway_cap"],
        bevel=0.003,
    )
    # Vertical exposed cut end cap at front of -X wall (Y = -3.20)
    mb_caps.add_box(
        (wx_c, Y_MIN - cap_t * 0.5 + 0.003, (Z_FLOOR + Z_WALL_TOP + cap_t) * 0.5),
        (cap_w, cap_t, WALL_H + cap_t),
        m["cutaway_cap"],
        bevel=0.003,
    )
    # Vertical exposed cut end cap at right of +Y wall (X = +1.85)
    mb_caps.add_box(
        (X_MAX + cap_t * 0.5 - 0.003, wy_c, (Z_FLOOR + Z_WALL_TOP + cap_t) * 0.5),
        (cap_t, cap_w, WALL_H + cap_t),
        m["cutaway_cap"],
        bevel=0.003,
    )

    # Clean dark baseboards along solid interior wall runs
    bb_h = 0.062
    bb_d = 0.014
    bb_z = Z_FLOOR + bb_h * 0.5
    # +Y wall baseboards (left of back window, right of back window)
    mb_caps.add_box(((X_WALL_INNER + BACKWIN_X0) * 0.5, Y_WALL_INNER - bb_d * 0.5, bb_z), (BACKWIN_X0 - X_WALL_INNER, bb_d, bb_h), m["baseboard"], bevel=0.0015)
    mb_caps.add_box(((BACKWIN_X1 + X_MAX - edge_t) * 0.5, Y_WALL_INNER - bb_d * 0.5, bb_z), ((X_MAX - edge_t) - BACKWIN_X1, bb_d, bb_h), m["baseboard"], bevel=0.0015)
    # -X wall baseboards (front pier, sconce pier, back corner pier)
    mb_caps.add_box((X_WALL_INNER + bb_d * 0.5, (Y_MIN + edge_t + DOOR_Y0) * 0.5, bb_z), (bb_d, DOOR_Y0 - (Y_MIN + edge_t), bb_h), m["baseboard"], bevel=0.0015)
    mb_caps.add_box((X_WALL_INNER + bb_d * 0.5, (DOOR_Y1 + BALC_Y0) * 0.5, bb_z), (bb_d, BALC_Y0 - DOOR_Y1, bb_h), m["baseboard"], bevel=0.0015)
    mb_caps.add_box((X_WALL_INNER + bb_d * 0.5, (BALC_Y1 + Y_WALL_INNER) * 0.5, bb_z), (bb_d, Y_WALL_INNER - BALC_Y1, bb_h), m["baseboard"], bevel=0.0015)

    _, t = mb_caps.finalize("Room_Cutaway_Caps", col, sharp_angle_deg=40.0)
    tris += t
    return tris


# ---------------------------------------------------------------------------
# 2. Wall Features: +Y Back Window, -X Entry Doorway, Sconce, Balcony Door, AC
# ---------------------------------------------------------------------------
def build_wall_features(m, col):
    tris = 0
    wx_c = (X_WALL_OUTER + X_WALL_INNER) * 0.5  # -2.760
    wy_c = (Y_WALL_INNER + Y_WALL_OUTER) * 0.5  # +0.595

    # --- A. +Y Back Window (Room_BackWindow_Frame + Glass + Room_BackWindow_Sky) ---
    bw_cx = (BACKWIN_X0 + BACKWIN_X1) * 0.5  # -1.59
    bw_w = BACKWIN_X1 - BACKWIN_X0            # 0.98
    bw_cz = (BACKWIN_Z0 + BACKWIN_Z1) * 0.5   # +0.57
    bw_h = BACKWIN_Z1 - BACKWIN_Z0            # 2.38

    mb_bw = MeshBuilder()
    ft = 0.036
    fd = 0.088
    # Outer dark aluminum window frame
    mb_bw.add_box((bw_cx, wy_c, BACKWIN_Z0 + ft * 0.5), (bw_w, fd, ft), m["aluminum_dark"], bevel=0.0025)
    mb_bw.add_box((bw_cx, wy_c, BACKWIN_Z1 - ft * 0.5), (bw_w, fd, ft), m["aluminum_dark"], bevel=0.0025)
    mb_bw.add_box((BACKWIN_X0 + ft * 0.5, wy_c, bw_cz), (ft, fd, bw_h), m["aluminum_dark"], bevel=0.0025)
    mb_bw.add_box((BACKWIN_X1 - ft * 0.5, wy_c, bw_cz), (ft, fd, bw_h), m["aluminum_dark"], bevel=0.0025)
    # Architectural mullions matching workstation.glb Beat 01 framing (center V + 2 H transoms)
    mb_bw.add_box((bw_cx, wy_c, bw_cz), (0.028, 0.070, bw_h - ft * 2), m["aluminum_dark"], bevel=0.002)
    mb_bw.add_box((bw_cx, wy_c, 0.96), (bw_w - ft * 2, 0.068, 0.026), m["aluminum_dark"], bevel=0.002)
    mb_bw.add_box((bw_cx, wy_c, -0.02), (bw_w - ft * 2, 0.068, 0.026), m["aluminum_dark"], bevel=0.002)
    # Clean shallow dark exterior bay surround enclosing the recessed sky backdrop at Y = +0.68
    bay_d = 0.062
    bay_cy = Y_WALL_OUTER + bay_d * 0.5 - 0.004
    mb_bw.add_box((bw_cx, bay_cy, BACKWIN_Z1 + 0.018), (bw_w + 0.04, bay_d, 0.036), m["cutaway_cap"], bevel=0.003)
    mb_bw.add_box((bw_cx, bay_cy, BACKWIN_Z0 - 0.018), (bw_w + 0.04, bay_d, 0.036), m["cutaway_cap"], bevel=0.003)
    mb_bw.add_box((BACKWIN_X0 - 0.018, bay_cy, bw_cz), (0.036, bay_d, bw_h + 0.072), m["cutaway_cap"], bevel=0.003)
    mb_bw.add_box((BACKWIN_X1 + 0.018, bay_cy, bw_cz), (0.036, bay_d, bw_h + 0.072), m["cutaway_cap"], bevel=0.003)
    # Translucent glass pane inside frame
    mb_bw.add_box((bw_cx, wy_c + 0.004, bw_cz), (bw_w - ft * 1.8, 0.005, bw_h - ft * 1.8), m["window_glass"])

    _, t = mb_bw.finalize("Room_BackWindow_Frame", col, sharp_angle_deg=40.0)
    tris += t

    # Separate exterior opaque backplates for both windows (solid from behind, shadow-disabled in Day verify sun)
    mb_bp = MeshBuilder()
    mb_bp.add_box((bw_cx, BACKWIN_SKY_Y + 0.016, bw_cz), (bw_w + 0.04, 0.014, bw_h + 0.04), m["cutaway_cap"], bevel=0.002)

    # Recessed sky/bokeh backdrop quad at Y = +0.68 facing -Y
    sky_hw, sky_hh = bw_w * 0.5 + 0.01, bw_h * 0.5 + 0.01
    _, t = make_sky_quad_obj(
        "Room_BackWindow_Sky",
        (bw_cx - sky_hw, BACKWIN_SKY_Y, bw_cz - sky_hh),
        (bw_cx + sky_hw, BACKWIN_SKY_Y, bw_cz - sky_hh),
        (bw_cx + sky_hw, BACKWIN_SKY_Y, bw_cz + sky_hh),
        (bw_cx - sky_hw, BACKWIN_SKY_Y, bw_cz + sky_hh),
        m["backwindow_sky"],
        col,
        expected_normal=(0.0, -1.0, 0.0),
    )
    tris += t

    # --- B. -X Entry Doorway, Threshold, Overhead Lintel LED, Doormat & Wall Sconce ---
    d_cy = (DOOR_Y0 + DOOR_Y1) * 0.5  # -2.58
    d_w = DOOR_Y1 - DOOR_Y0           # 0.88
    d_h = DOOR_Z1 - DOOR_Z0           # 2.084
    d_cz = (DOOR_Z0 + DOOR_Z1) * 0.5

    mb_entry = MeshBuilder()
    jamb_d = WALL_T + 0.022
    jamb_t = 0.040
    # Warm walnut architectural portal jambs
    mb_entry.add_box((wx_c, DOOR_Y0 + jamb_t * 0.5, d_cz), (jamb_d, jamb_t, d_h), m["walnut"], bevel=0.0035, uv_scale=1.1)
    mb_entry.add_box((wx_c, DOOR_Y1 - jamb_t * 0.5, d_cz), (jamb_d, jamb_t, d_h), m["walnut"], bevel=0.0035, uv_scale=1.1)
    mb_entry.add_box((wx_c, d_cy, DOOR_Z1 - jamb_t * 0.5), (jamb_d, d_w, jamb_t), m["walnut"], bevel=0.0035, uv_scale=1.1)

    # Slim matte-obsidian interior trim molding (fits cleanly without touching sconce at Y=-2.02!)
    trim_w = 0.036
    mb_entry.add_box((X_WALL_INNER + 0.006, DOOR_Y0 - trim_w * 0.45, d_cz + trim_w * 0.45), (0.014, trim_w, d_h + trim_w), m["obsidian_matte"], bevel=0.0025)
    mb_entry.add_box((X_WALL_INNER + 0.006, DOOR_Y1 + trim_w * 0.45, d_cz + trim_w * 0.45), (0.014, trim_w, d_h + trim_w), m["obsidian_matte"], bevel=0.0025)
    mb_entry.add_box((X_WALL_INNER + 0.006, d_cy, DOOR_Z1 + trim_w * 0.45), (0.014, d_w + trim_w * 1.8, trim_w), m["obsidian_matte"], bevel=0.0025)

    # Brushed titanium threshold strip
    mb_entry.add_box((wx_c, d_cy, Z_FLOOR + 0.004), (WALL_T + 0.02, d_w - 0.06, 0.008), m["slab_trim_metal"], bevel=0.002)

    # Overhead lintel warm LED strip inside doorway reveal
    mb_entry.add_box((X_WALL_INNER - 0.032, d_cy, DOOR_Z1 - jamb_t - 0.005), (0.014, d_w - 0.14, 0.009), m["warm_emit"])

    # Dark woven entry doormat centered at X = -2.42, Y = -2.58
    mb_entry.add_box((-2.42, -2.58, Z_FLOOR + 0.006), (0.50, 0.76, 0.011), m["entry_mat"], bevel=0.004, uv_scale=2.2)
    mb_entry.add_box((-2.42, -2.58, Z_FLOOR + 0.012), (0.44, 0.70, 0.0025), m["baseboard"], bevel=0.001)

    # Smart entry intercom / lighting touch panel on sconce pier (Y = -2.02, Z = Z_FLOOR + 1.15 = +0.426)
    mb_entry.add_box((X_WALL_INNER + 0.007, -2.02, Z_FLOOR + 1.15), (0.014, 0.078, 0.115), m["obsidian_matte"], bevel=0.003)
    mb_entry.add_box((X_WALL_INNER + 0.014, -2.02, Z_FLOOR + 1.182), (0.005, 0.042, 0.006), m["emerald_emit"])

    # Warm Architectural Wall Sconce at Y = -2.02, Z = Z_FLOOR + 1.54 = +0.816
    sz_s = Z_FLOOR + 1.54
    mb_entry.add_box((X_WALL_INNER + 0.009, -2.02, sz_s), (0.016, 0.056, 0.28), m["obsidian_matte"], bevel=0.0035)
    mb_entry.add_cylinder((X_WALL_INNER + 0.040, -2.02, sz_s), 0.022, 0.22, m["brushed_bronze"], segs=20, bevel=0.003)
    mb_entry.add_cylinder((X_WALL_INNER + 0.040, -2.02, sz_s + 0.114), 0.018, 0.012, m["warm_emit"], segs=18)
    mb_entry.add_cylinder((X_WALL_INNER + 0.040, -2.02, sz_s - 0.114), 0.018, 0.012, m["warm_emit"], segs=18)

    _, t = mb_entry.finalize("Room_Entry_Doorway", col, sharp_angle_deg=42.0)
    tris += t

    # --- C. Full-Height Sunlit Sliding Balcony Glass Door (-X Wall: Y in [-1.92, -0.26], Z in [-0.68, +1.52]) ---
    b_cy = (BALC_Y0 + BALC_Y1) * 0.5  # -1.09
    b_w = BALC_Y1 - BALC_Y0           # 1.66
    b_cz = (BALC_Z0 + BALC_Z1) * 0.5  # +0.42
    b_h = BALC_Z1 - BALC_Z0           # 2.20

    mb_balc = MeshBuilder()
    fx = X_WALL_INNER - 0.054  # -2.754
    bft = 0.036
    bfd = 0.092

    # Outer anodized aluminum frame
    mb_balc.add_box((fx, b_cy, BALC_Z0 + bft * 0.5), (bfd, b_w, bft), m["aluminum_dark"], bevel=0.0025)
    mb_balc.add_box((fx, b_cy, BALC_Z1 - bft * 0.5), (bfd, b_w, bft), m["aluminum_dark"], bevel=0.0025)
    mb_balc.add_box((fx, BALC_Y0 + bft * 0.5, b_cz), (bfd, bft, b_h), m["aluminum_dark"], bevel=0.0025)
    mb_balc.add_box((fx, BALC_Y1 - bft * 0.5, b_cz), (bfd, bft, b_h), m["aluminum_dark"], bevel=0.0025)

    # Two staggered sliding glass panels + center vertical meeting mullions + horizontal transom
    panel_w = b_w * 0.514
    panel_h = b_h - bft * 2.0
    st = 0.026
    for idx, (py_c, px_off) in enumerate([(b_cy - b_w * 0.244, -0.015), (b_cy + b_w * 0.244, 0.015)]):
        px = fx + px_off
        mb_balc.add_box((px, py_c, BALC_Z1 - bft - st * 0.5), (0.024, panel_w, st), m["aluminum_dark"], bevel=0.002)
        mb_balc.add_box((px, py_c, BALC_Z0 + bft + st * 0.5), (0.024, panel_w, st), m["aluminum_dark"], bevel=0.002)
        mb_balc.add_box((px, py_c - panel_w * 0.5 + st * 0.5, b_cz), (0.024, st, panel_h), m["aluminum_dark"], bevel=0.002)
        mb_balc.add_box((px, py_c + panel_w * 0.5 - st * 0.5, b_cz), (0.024, st, panel_h), m["aluminum_dark"], bevel=0.002)
        # Upper horizontal transom bar
        mb_balc.add_box((px, py_c, BALC_Z1 - 0.44), (0.020, panel_w - st * 2, 0.020), m["aluminum_dark"], bevel=0.0015)
        # Translucent glass pane
        mb_balc.add_box((px, py_c, b_cz), (0.005, panel_w - st * 1.8, panel_h - st * 1.8), m["window_glass"])

    # Slim brushed-aluminum sliding door pull handle
    mb_balc.add_box((fx + 0.032, b_cy + 0.036, Z_FLOOR + 1.04), (0.016, 0.015, 0.22), m["aluminum"], bevel=0.0025)

    # Compact matte cutaway exterior reveal casing enclosing Room_Balcony_Sky at X = -2.86
    bbay_d = 0.064
    bbay_cx = X_WALL_OUTER - bbay_d * 0.5 + 0.004
    mb_balc.add_box((bbay_cx, b_cy, BALC_Z1 + 0.018), (bbay_d, b_w + 0.04, 0.036), m["cutaway_cap"], bevel=0.003)
    mb_balc.add_box((bbay_cx, b_cy, BALC_Z0 - 0.022), (bbay_d + 0.01, b_w + 0.04, 0.044), m["floor_slab"], bevel=0.003)
    mb_balc.add_box((bbay_cx, BALC_Y0 - 0.018, b_cz), (bbay_d, 0.036, b_h + 0.08), m["cutaway_cap"], bevel=0.003)
    mb_balc.add_box((bbay_cx, BALC_Y1 + 0.018, b_cz), (bbay_d, 0.036, b_h + 0.08), m["cutaway_cap"], bevel=0.003)
    # Matte dark exterior backplate behind balcony sky plane (added to Room_Window_Backplates)
    mb_bp.add_box((BALC_SKY_X - 0.016, b_cy, b_cz), (0.014, b_w + 0.04, b_h + 0.04), m["cutaway_cap"], bevel=0.002)
    _, t = mb_bp.finalize("Room_Window_Backplates", col, sharp_angle_deg=40.0)
    tris += t

    # Curtain track rail + sleek pleated sheer side curtains tucked neatly at edges (clears bed X=-2.58!)
    mb_balc.add_box((X_WALL_INNER + 0.042, b_cy, BALC_Z1 + 0.025), (0.022, b_w + 0.08, 0.018), m["obsidian_matte"], bevel=0.002)
    for y_start, direction in [(BALC_Y0 + 0.01, 1.0), (BALC_Y1 - 0.01, -1.0)]:
        n_folds = 4
        segs_z = 8
        c_width = 0.16
        c_h = b_h + 0.01
        sub_c = bmesh.new()
        grid = []
        for iz in range(segs_z + 1):
            fz = iz / float(segs_z)
            z = BALC_Z0 + fz * c_h
            row = []
            for ix in range(n_folds * 3 + 1):
                fu = ix / float(n_folds * 3)
                yp = y_start + direction * (fu * c_width)
                pleat = 0.018 * math.sin(fu * n_folds * 2.0 * math.pi) * (1.0 - 0.22 * fz)
                xp = X_WALL_INNER + 0.044 + pleat
                row.append(sub_c.verts.new((xp, yp, z)))
            grid.append(row)
        for iz in range(segs_z):
            for ix in range(len(grid[0]) - 1):
                sub_c.faces.new((grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix]))
        mb_balc._merge_sub(sub_c, m["curtain_sheer"], uv_scale=1.2)

    _, t = mb_balc.finalize("Room_Balcony_Door", col, sharp_angle_deg=44.0)
    tris += t

    # Recessed exterior balcony sky plane at X = -2.86 facing +X
    bsky_hw, bsky_hh = b_w * 0.5 + 0.01, b_h * 0.5 + 0.01
    _, t = make_sky_quad_obj(
        "Room_Balcony_Sky",
        (BALC_SKY_X, b_cy - bsky_hw, b_cz - bsky_hh),
        (BALC_SKY_X, b_cy + bsky_hw, b_cz - bsky_hh),
        (BALC_SKY_X, b_cy + bsky_hw, b_cz + bsky_hh),
        (BALC_SKY_X, b_cy - bsky_hw, b_cz + bsky_hh),
        m["balcony_sky"],
        col,
        expected_normal=(1.0, 0.0, 0.0),
    )
    tris += t

    # --- D. Sleek Minimalist AC Unit Mounted Above Balcony Door (Y = -1.09, Z = +1.70) ---
    mb_ac = MeshBuilder()
    ac_cy, ac_cz = -1.09, 1.70
    mb_ac.add_box((X_WALL_INNER + 0.100, ac_cy, ac_cz), (0.20, 0.90, 0.22), m["obsidian_matte"], bevel=0.024, segments=3)
    mb_ac.add_box((X_WALL_INNER + 0.185, ac_cy, ac_cz - 0.066), (0.052, 0.78, 0.040), m["cutaway_cap"], bevel=0.003)
    mb_ac.add_box((X_WALL_INNER + 0.202, ac_cy, ac_cz - 0.072), (0.028, 0.76, 0.007), m["aluminum_dark"], bevel=0.0015, rot=(0.0, math.radians(24.0), 0.0))
    mb_ac.add_box((X_WALL_INNER + 0.201, ac_cy + 0.34, ac_cz - 0.012), (0.006, 0.020, 0.005), m["cyan_glow"])
    _, t = mb_ac.finalize("Room_AC_Unit", col, sharp_angle_deg=46.0)
    tris += t

    return tris


# ---------------------------------------------------------------------------
# 3. Left Bed Zone: Modern Walnut Platform Bed + Bedding + Nightstand + Orb
# ---------------------------------------------------------------------------
def add_sculpted_duvet(mb: MeshBuilder, x0, x1, y0, y1, z_top, drape_h, mat, nx=20, ny=16, thickness=0.020, pad_x=0.036, pad_y=0.042):
    sub = bmesh.new()
    verts = []
    cx = (x0 + x1) * 0.5
    cy = (y0 + y1) * 0.5
    hx = (x1 - x0) * 0.5
    hy = (y1 - y0) * 0.5

    for iy in range(ny + 1):
        v = iy / float(ny)
        row = []
        for ix in range(nx + 1):
            u = ix / float(nx)
            lx = u * 2.0 - 1.0
            ly = v * 2.0 - 1.0
            edge_x = max(0.0, abs(lx) - 0.84) / 0.16
            edge_y = max(0.0, abs(ly) - 0.83) / 0.17
            if lx < 0.0:
                edge_x *= 0.18
            drop = min(drape_h * 1.05, drape_h * (edge_x ** 1.85 + edge_y ** 1.85 - 0.32 * (edge_x * edge_y) ** 1.5))
            loft = 0.018 * math.sin(u * math.pi) * math.sin(v * math.pi)
            ripple = (0.005 * math.sin(u * 12.0 + v * 5.0) + 0.004 * math.cos(v * 10.0 - u * 6.0)) * (1.0 - 0.55 * max(edge_x, edge_y))
            px = cx + lx * (hx + pad_x * edge_x * (1.0 if lx > 0 else 0.0))
            py = cy + ly * (hy + pad_y * edge_y)
            pz = z_top + loft + ripple - drop
            row.append(sub.verts.new((px, py, pz)))
        verts.append(row)

    for iy in range(ny):
        for ix in range(nx):
            f = sub.faces.new((verts[iy][ix], verts[iy][ix + 1], verts[iy + 1][ix + 1], verts[iy + 1][ix]))
            f.normal_update()
            if f.normal.z < 0.0:
                f.normal_flip()

    # Solidify strictly downward (-normal) so top surface never inflates into overlying throw layer!
    bmesh.ops.solidify(sub, geom=list(sub.faces), thickness=thickness)
    mb._merge_sub(sub, mat, uv_scale=0.95)


def add_sculpted_pillow(mb: MeshBuilder, size, location, rotation, mat):
    sx, sy, sz = size
    sub = bmesh.new()
    bmesh.ops.create_icosphere(sub, subdivisions=2, radius=0.5)
    for v in sub.verts:
        x, y, z = v.co.x * 2.0, v.co.y * 2.0, v.co.z * 2.0
        r_xy = math.sqrt(x * x + y * y)
        pinch = 1.0 - 0.34 * (r_xy ** 2.6)
        v.co.x = math.copysign(abs(x) ** 0.78, x) * sx * 0.5
        v.co.y = math.copysign(abs(y) ** 0.78, y) * sy * 0.5
        v.co.z = z * sz * 0.5 * max(0.30, pinch) + 0.005 * math.cos(x * 4.0) * math.cos(y * 3.0)
    rmat = Euler(rotation, "XYZ").to_matrix().to_4x4()
    bmesh.ops.transform(sub, matrix=rmat, verts=sub.verts)
    bmesh.ops.translate(sub, vec=Vector(location), verts=sub.verts)
    mb._merge_sub(sub, mat, uv_scale=1.5)


def build_bed_and_nightstand(m, col):
    tris = 0

    # --- A. Low-Profile Modern Walnut Platform Bed: X in [-2.58, -1.26], Y in [-1.72, -0.58] ---
    bx0, bx1 = -2.58, -1.26
    by0, by1 = -1.72, -0.58
    b_cx = (bx0 + bx1) * 0.5  # -1.92
    b_cy = (by0 + by1) * 0.5  # -1.15
    b_len = bx1 - bx0         # 1.32
    b_wid = by1 - by0         # 1.14
    zf = Z_FLOOR

    mb_bed = MeshBuilder()
    # Recessed floating plinth + warm architectural under-bed LED strips
    mb_bed.add_box((b_cx, b_cy, zf + 0.042), (b_len - 0.20, b_wid - 0.20, 0.084), m["obsidian_dark"], bevel=0.004)
    mb_bed.add_box((b_cx, by0 + 0.098, zf + 0.070), (b_len - 0.24, 0.012, 0.010), m["warm_emit"])
    mb_bed.add_box((bx1 - 0.098, b_cy, zf + 0.070), (0.012, b_wid - 0.24, 0.010), m["warm_emit"])

    # Floating beveled walnut platform deck (Z_rel: 0.084 .. 0.206)
    mb_bed.add_box((b_cx, b_cy, zf + 0.145), (b_len, b_wid, 0.122), m["walnut"], bevel=0.012, segments=2, uv_scale=1.1)

    # Low-profile walnut headboard against -X balcony side + upholstered charcoal pad
    mb_bed.add_box((bx0 + 0.032, b_cy, zf + 0.455), (0.062, b_wid + 0.04, 0.51), m["walnut"], bevel=0.008, uv_scale=1.1)
    mb_bed.add_box((bx0 + 0.078, b_cy, zf + 0.490), (0.048, b_wid - 0.10, 0.36), m["headboard_pad"], bevel=0.016, segments=2)

    # Rounded modern mattress inset cleanly inside duvet drape (X: -2.495..-1.335, Y: -1.65..-0.65, Z_rel: 0.206..0.386)
    mb_bed.add_box((b_cx + 0.005, b_cy, zf + 0.296), (b_len - 0.16, b_wid - 0.14, 0.180), m["mattress_sheet"], bevel=0.026, segments=2)

    # Soft sculpted charcoal duvet covering lower 72% of bed (cleanly encloses mattress foot & sides!)
    add_sculpted_duvet(
        mb_bed,
        bx0 + 0.41,
        bx1 - 0.055,
        by0 + 0.055,
        by1 - 0.055,
        zf + 0.408,
        0.145,
        m["duvet_charcoal"],
        nx=20,
        ny=16,
        thickness=0.020,
        pad_x=0.042,
        pad_y=0.045,
    )

    # Turned-back crisp sheet cuff at top edge of duvet
    mb_bed.add_box(
        (bx0 + 0.47, b_cy, zf + 0.412),
        (0.16, b_wid - 0.09, 0.044),
        m["mattress_sheet"],
        bevel=0.015,
        segments=2,
        rot=(0.0, math.radians(-6.0), 0.0),
    )

    # Folded deep-emerald throw blanket cleanly draped OVER the duvet foot (zero poke-through!)
    add_sculpted_duvet(
        mb_bed,
        bx1 - 0.38,
        bx1 - 0.032,
        by0 + 0.036,
        by1 - 0.036,
        zf + 0.440,
        0.172,
        m["throw_emerald"],
        nx=14,
        ny=16,
        thickness=0.018,
        pad_x=0.046,
        pad_y=0.048,
    )

    # Two plump sculpted pillows propped against headboard
    add_sculpted_pillow(
        mb_bed,
        (0.29, 0.45, 0.125),
        (bx0 + 0.24, b_cy - 0.245, zf + 0.465),
        (0.0, math.radians(26.0), math.radians(4.0)),
        m["pillow_linen"],
    )
    add_sculpted_pillow(
        mb_bed,
        (0.29, 0.45, 0.125),
        (bx0 + 0.24, b_cy + 0.245, zf + 0.465),
        (0.0, math.radians(26.0), math.radians(-5.0)),
        m["pillow_linen"],
    )

    _, t = mb_bed.finalize("Room_Bed_Set", col, sharp_angle_deg=48.0)
    tris += t

    # --- B. Bedside Walnut Nightstand at (X = -2.42, Y = -1.96) + Room_Nightstand_Orb ---
    nx, ny = -2.42, -1.96
    mb_ns = MeshBuilder()
    for lx in (-0.155, 0.155):
        for ly in (-0.135, 0.135):
            mb_ns.add_cylinder((nx + lx, ny + ly, zf + 0.072), 0.011, 0.144, m["obsidian_dark"], segs=12)
    # Walnut body (0.39m x 0.35m x 0.296m -> top at zf + 0.440 = -0.284)
    mb_ns.add_box((nx, ny, zf + 0.292), (0.39, 0.35, 0.296), m["walnut"], bevel=0.007, uv_scale=1.3)
    # Front drawer facing +X + brushed bronze pull + lower cubby niche
    mb_ns.add_box((nx + 0.197, ny, zf + 0.352), (0.016, 0.30, 0.122), m["walnut"], bevel=0.003)
    mb_ns.add_box((nx + 0.210, ny, zf + 0.352), (0.012, 0.105, 0.010), m["brushed_bronze"], bevel=0.002)
    mb_ns.add_box((nx + 0.191, ny, zf + 0.216), (0.014, 0.29, 0.102), m["cutaway_cap"], bevel=0.002)
    # Small dark hardcover bedside book
    mb_ns.add_box((nx + 0.068, ny - 0.078, zf + 0.450), (0.125, 0.165, 0.020), m["book_obsidian"], bevel=0.0025, rot=(0.0, 0.0, math.radians(-12.0)))
    # Orb lamp base plinth & brushed-bronze collar
    lx_o, ly_o = nx - 0.032, ny + 0.024
    mb_ns.add_cylinder((lx_o, ly_o, zf + 0.452), 0.062, 0.024, m["obsidian_dark"], segs=20, bevel=0.003)
    mb_ns.add_cylinder((lx_o, ly_o, zf + 0.470), 0.034, 0.016, m["brushed_bronze"], segs=18)

    _, t = mb_ns.finalize("Room_Nightstand", col, sharp_angle_deg=42.0)
    tris += t

    # Dedicated warm glowing frosted orb lamp mesh (Room_Nightstand_Orb, Mat_Room_Warm_Emit)
    mb_orb = MeshBuilder()
    mb_orb.add_uvsphere((0.0, 0.0, 0.0), 0.088, m["warm_emit"], u_segs=22, v_segs=14)
    _, t = mb_orb.finalize("Room_Nightstand_Orb", col, location=(lx_o, ly_o, zf + 0.556), sharp_angle_deg=60.0)
    tris += t

    return tris


# ---------------------------------------------------------------------------
# 4. HERO PROP #1: Room_ErgoChair
#    Origin/pivot strictly on floor at (0.0, -0.88, -0.724), facing +Y with
#    zero node rotation (seat height 0.46m -> Z_world = -0.264).
# ---------------------------------------------------------------------------
def build_room_ergo_chair(location, mats, col):
    root = bpy.data.objects.new("Room_ErgoChair", None)
    root.empty_display_type = "PLAIN_AXES"
    root.empty_display_size = 0.25
    root.location = Vector(location)
    root.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")
    col.objects.link(root)

    rot_face_pos_y = Matrix.Rotation(math.pi, 4, "Z")

    # --- Submesh A: 5-Star Brushed Aluminum Caster Base & Gas Lift ---
    mb_base = MeshBuilder()
    mb_base.add_lathe(
        [(0.036, 0.092), (0.044, 0.105), (0.046, 0.135), (0.038, 0.158), (0.028, 0.162)],
        mats["aluminum"],
        segs=16,
    )
    base_r = 0.305
    for i in range(5):
        ang = math.radians(18.0 + i * 72.0)
        dx, dy = math.cos(ang), math.sin(ang)
        leg_pts = [
            Vector((dx * 0.032, dy * 0.032, 0.134)),
            Vector((dx * 0.120, dy * 0.120, 0.116)),
            Vector((dx * 0.220, dy * 0.220, 0.090)),
            Vector((dx * base_r, dy * base_r, 0.078)),
        ]
        leg_radii = [(0.018, 0.022), (0.016, 0.018), (0.014, 0.015), (0.013, 0.014)]
        mb_base.add_tube(leg_pts, leg_radii, mats["aluminum"], radial_segs=6)

        cx, cy = dx * base_r, dy * base_r
        mb_base.add_cylinder((cx, cy, 0.075), 0.017, 0.028, mats["aluminum"], segs=10, r_top=0.016)
        mb_base.add_cylinder((cx, cy, 0.056), 0.006, 0.020, mats["titanium"], segs=6)

        wx, wy = cx + dx * 0.008, cy + dy * 0.008
        perp_x, perp_y = -dy, dx
        wheel_rot = (math.pi * 0.5, 0.0, ang)
        for side in (-1.0, 1.0):
            ox, oy = wx + perp_x * (side * 0.015), wy + perp_y * (side * 0.015)
            mb_base.add_cylinder((ox, oy, 0.025), 0.025, 0.012, mats["obsidian_dark"], segs=12, rot=wheel_rot)
            mb_base.add_cylinder((ox, oy, 0.025), 0.011, 0.014, mats["aluminum"], segs=8, rot=wheel_rot)
        mb_base.add_box((wx, wy, 0.044), (0.040, 0.036, 0.020), mats["obsidian_matte"], bevel=0.004, rot=(0.0, 0.0, ang))

    mb_base.add_cylinder((0.0, 0.0, 0.195), 0.026, 0.175, mats["obsidian_dark"], segs=14)
    mb_base.add_cylinder((0.0, 0.0, 0.286), 0.028, 0.012, mats["titanium"], segs=14)
    mb_base.add_cylinder((0.0, 0.0, 0.336), 0.016, 0.095, mats["chrome"], segs=12)

    mb_base.transform(rot_face_pos_y)
    _, tris_base = mb_base.finalize("ErgoChair_Base", col, parent=root, sharp_angle_deg=42.0)

    # --- Submesh B: Sculpted Seat (z=0.46m), Contoured Mesh Backrest, Lumbar, Emerald Crest, T-Armrests ---
    mb_up = MeshBuilder()
    mb_up.add_box((0.0, 0.01, 0.390), (0.185, 0.215, 0.052), mats["obsidian_steel"], bevel=0.006)
    mb_up.add_cylinder((0.0, -0.075, 0.352), 0.024, 0.038, mats["obsidian_matte"], segs=12, r_top=0.020)
    # Height lever placed at -X pre-rotation so after 180-deg flip it sits on sitter's right (+X)!
    mb_up.add_tube([(-0.085, -0.015, 0.390), (-0.195, -0.025, 0.394), (-0.235, -0.030, 0.398)], 0.0045, mats["titanium"], radial_segs=6)
    mb_up.add_box((-0.242, -0.030, 0.398), (0.042, 0.020, 0.009), mats["obsidian_matte"], bevel=0.002)
    mb_up.add_box((-0.258, -0.030, 0.400), (0.012, 0.016, 0.005), mats["emerald_emit"])

    # Sculpted ergonomic seat cushion (center z = 0.460 -> world Z = -0.264)
    rows_s, cols_s = 8, 10
    seat_w, seat_d = 0.485, 0.455
    top_grid, bot_grid, shell_top, shell_bot = [], [], [], []
    for r in range(rows_s):
        v = r / (rows_s - 1)
        y = -seat_d * 0.5 + v * seat_d - 0.015
        w_row = seat_w * (0.95 + 0.06 * math.sin(v * math.pi) - 0.05 * v)
        row_t, row_b, srow_t, srow_b = [], [], [], []
        for c in range(cols_s):
            u = c / (cols_s - 1)
            xn = (u - 0.5) * 2.0
            x = xn * (w_row * 0.5)
            corner = max(0.0, abs(xn) - 0.65) * max(0.0, abs(v - 0.5) * 2.0 - 0.65)
            x *= 1.0 - corner * 0.45
            y_c = y + (0.022 * (xn * xn)) * (1.0 - v) - (0.018 * (xn * xn)) * v

            bolster = 0.014 * (xn ** 4)
            rear_lift = 0.010 * (v ** 2)
            waterfall = -0.034 * ((max(0.0, 0.22 - v) / 0.22) ** 2.2)
            edge_pill = -0.014 * (abs(xn) ** 6) - 0.010 * (max(0.0, v - 0.85) / 0.15) ** 2
            z_top = 0.460 + bolster + rear_lift + waterfall + edge_pill
            thick = 0.044 * (1.0 - 0.42 * (xn ** 6)) * (1.0 - 0.35 * ((abs(v - 0.5) * 2.0) ** 6))
            z_bot = z_top - max(0.014, thick)

            row_t.append((x, y_c, z_top))
            row_b.append((x, y_c, z_bot))
            srow_t.append((x * 0.99, y_c, z_bot + 0.005))
            srow_b.append((x * 0.95, y_c, z_bot - 0.011))
        top_grid.append(row_t)
        bot_grid.append(row_b)
        shell_top.append(srow_t)
        shell_bot.append(srow_b)
    mb_up.add_solid_surface_grid(top_grid, bot_grid, mats["chair_fabric"])
    mb_up.add_solid_surface_grid(shell_top, shell_bot, mats["obsidian_matte"])

    def back_y(z: float, x: float) -> float:
        t = max(0.0, min(1.0, (z - 0.515) / 0.53))
        s_curve = 0.225 - 0.034 * math.sin(t * math.pi * 1.15) + 0.068 * (t ** 1.6)
        wrap = -0.18 * (x * x)
        return s_curve + wrap

    # Brushed-aluminum rear J-spine + Y-wishbone
    spine_pts = catmull_rom_chain(
        [(0.0, 0.06, 0.388), (0.0, 0.22, 0.405), (0.0, 0.278, 0.490), (0.0, 0.258, 0.630), (0.0, 0.278, 0.770)],
        steps_per_seg=3,
    )
    spine_r = [
        (0.022 - 0.006 * (i / max(1, len(spine_pts) - 1)), 0.013 - 0.003 * (i / max(1, len(spine_pts) - 1)))
        for i in range(len(spine_pts))
    ]
    mb_up.add_tube(spine_pts, spine_r, mats["aluminum"], radial_segs=8)

    for side in (-1.0, 1.0):
        ex, ez = side * 0.168, 0.945
        ey = back_y(ez, ex) + 0.008
        branch = catmull_rom_chain(
            [
                (0.0, 0.276, 0.755),
                (side * 0.072, back_y(0.835, side * 0.072) + 0.022, 0.835),
                (side * 0.132, back_y(0.905, side * 0.132) + 0.015, 0.905),
                (ex, ey, ez),
            ],
            steps_per_seg=3,
        )
        mb_up.add_tube(branch, (0.011, 0.008), mats["aluminum"], radial_segs=6)

    # Outer backrest hoop frame
    hoop_pts = []
    n_hoop = 28
    for i in range(n_hoop):
        ang = 2.0 * math.pi * i / n_hoop
        ca, sa = math.cos(ang), math.sin(ang)
        sx = math.copysign(abs(ca) ** 0.72, ca)
        sz = math.copysign(abs(sa) ** 0.72, sa)
        z = 0.78 + sz * 0.265
        t_h = max(0.0, min(1.0, (z - 0.515) / 0.53))
        half_w = 0.205 + 0.032 * math.sin(t_h * math.pi * 0.85) - 0.015 * math.exp(-((t_h - 0.25) * 4.0) ** 2)
        x = sx * half_w
        hoop_pts.append(Vector((x, back_y(z, x), z)))
    mb_up.add_tube(hoop_pts, (0.016, 0.014), mats["obsidian_matte"], radial_segs=8, closed=True)

    # Emerald accent crest rail along top backrest (Mat_Room_Emerald_Emit)
    emerald_rail_pts = []
    for i in range(15):
        ang = math.radians(26.0 + i * (128.0 / 14.0))
        ca, sa = math.cos(ang), math.sin(ang)
        sx = math.copysign(abs(ca) ** 0.72, ca)
        sz = math.copysign(abs(sa) ** 0.72, sa)
        z = 0.78 + sz * 0.265 + 0.009
        t_h = max(0.0, min(1.0, (z - 0.515) / 0.53))
        half_w = 0.205 + 0.032 * math.sin(t_h * math.pi * 0.85)
        x = sx * (half_w + 0.006)
        emerald_rail_pts.append(Vector((x, back_y(z, x) + 0.004, z)))
    mb_up.add_tube(emerald_rail_pts, (0.0065, 0.0065), mats["emerald_emit"], radial_segs=6)

    # Breathable mesh panel + woven tension ribs
    m_rows, m_cols = 8, 7
    mg_f, mg_b = [], []
    for r in range(m_rows):
        v = r / (m_rows - 1)
        z = 0.535 + v * 0.490
        t_h = max(0.0, min(1.0, (z - 0.515) / 0.53))
        edge_round = math.sqrt(max(0.08, 1.0 - ((v - 0.5) * 1.96) ** 4))
        half_w = (0.195 + 0.030 * math.sin(t_h * math.pi * 0.85)) * edge_round
        rf, rb = [], []
        for c in range(m_cols):
            u = (c / (m_cols - 1)) * 2.0 - 1.0
            x = u * half_w
            y = back_y(z, x)
            rf.append((x, y - 0.0025, z))
            rb.append((x, y + 0.0025, z))
        mg_f.append(rf)
        mg_b.append(rb)
    mb_up.add_solid_surface_grid(mg_f, mg_b, mats["chair_mesh"])

    for rz in (0.60, 0.72, 0.84, 0.95):
        t_h = max(0.0, min(1.0, (rz - 0.515) / 0.53))
        hw = 0.190 + 0.026 * math.sin(t_h * math.pi * 0.85)
        rib_pts = [Vector(((-1 + 2 * k / 6) * hw, back_y(rz, (-1 + 2 * k / 6) * hw) + 0.003, rz)) for k in range(7)]
        mb_up.add_tube(rib_pts, 0.0022, mats["obsidian_dark"], radial_segs=5)

    # Lumbar support bar + brushed aluminum center band + emerald sliders
    lumbar_top, lumbar_bot = [], []
    for r in range(3):
        vz = 0.625 + (r / 2.0) * 0.070
        rt, rb = [], []
        for c in range(7):
            ux = ((c / 6.0) * 2.0 - 1.0) * 0.182
            yc = back_y(vz, ux) + 0.010
            rt.append((ux, yc - 0.009, vz))
            rb.append((ux, yc + 0.011, vz))
        lumbar_top.append(rt)
        lumbar_bot.append(rb)
    mb_up.add_solid_surface_grid(lumbar_top, lumbar_bot, mats["obsidian_steel"])
    mb_up.add_box((0.0, back_y(0.66, 0.0) + 0.020, 0.660), (0.088, 0.018, 0.048), mats["aluminum"], bevel=0.003)
    for side in (-1.0, 1.0):
        lx = side * 0.174
        mb_up.add_box((lx, back_y(0.66, lx) + 0.006, 0.660), (0.020, 0.022, 0.032), mats["emerald_emit"], bevel=0.002)

    # T-Armrests (z = 0.652 -> world Z = -0.072, cleanly clears desk underside -0.044)
    for side in (-1.0, 1.0):
        arm_bracket = catmull_rom_chain(
            [(side * 0.085, 0.02, 0.398), (side * 0.215, 0.02, 0.398), (side * 0.292, 0.02, 0.435), (side * 0.298, 0.02, 0.515)],
            steps_per_seg=3,
        )
        mb_up.add_tube(arm_bracket, (0.015, 0.011), mats["aluminum"], radial_segs=6)
        mb_up.add_box((side * 0.298, 0.02, 0.575), (0.026, 0.036, 0.135), mats["obsidian_steel"], bevel=0.004)
        mb_up.add_box((side * 0.312, 0.02, 0.618), (0.008, 0.018, 0.024), mats["titanium"], bevel=0.0015)
        mb_up.add_rounded_slab(
            (side * 0.296, -0.018, 0.652),
            width=0.084,
            depth=0.238,
            thickness=0.026,
            corner_r=0.024,
            mat=mats["obsidian_matte"],
            corner_segs=3,
            bevel=0.005,
            bevel_segs=2,
        )

    mb_up.transform(rot_face_pos_y)
    _, tris_up = mb_up.finalize("ErgoChair_Upper", col, parent=root, sharp_angle_deg=44.0)
    return root, tris_base + tris_up


# ---------------------------------------------------------------------------
# 5. HERO PROP #2: Room_CoffeeBar
#    Saigon Coffee Cart at (-1.52, -2.62, -0.724), facing +Y angled slightly inward.
# ---------------------------------------------------------------------------
def build_room_coffee_bar(location, rot_z_deg, mats, col):
    root = bpy.data.objects.new("Room_CoffeeBar", None)
    root.empty_display_type = "PLAIN_AXES"
    root.empty_display_size = 0.25
    root.location = Vector(location)
    root.rotation_euler = Euler((0.0, 0.0, math.radians(rot_z_deg)), "XYZ")
    col.objects.link(root)

    # --- Submesh A: Steel Cart Frame + Two Walnut Shelves + Lower Shelf Accents ---
    mb_cart = MeshBuilder()
    W, D = 0.62, 0.38
    hw, hd = W * 0.5, D * 0.5
    leg_t = 0.020
    lx, ly = hw - leg_t * 0.5, hd - leg_t * 0.5

    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            mb_cart.add_cylinder((sx * lx, sy * ly, 0.011), 0.013, 0.022, mats["titanium"], segs=10)
            mb_cart.add_box((sx * lx, sy * ly, 0.382), (leg_t, leg_t, 0.725), mats["obsidian_steel"], bevel=0.002)

    for rz in (0.175, 0.668):
        for sy in (-1.0, 1.0):
            mb_cart.add_box((0.0, sy * ly, rz), (W - leg_t * 2, 0.016, 0.018), mats["obsidian_steel"], bevel=0.0015)
        for sx in (-1.0, 1.0):
            mb_cart.add_box((sx * lx, 0.0, rz), (0.016, D - leg_t * 2, 0.018), mats["obsidian_steel"], bevel=0.0015)

    mb_cart.add_box((0.0, ly, 0.745), (W - leg_t * 2, 0.014, 0.014), mats["obsidian_steel"], bevel=0.0015)
    for sx in (-1.0, 1.0):
        mb_cart.add_box((sx * lx, 0.0, 0.745), (0.014, D - leg_t * 2, 0.014), mats["obsidian_steel"], bevel=0.0015)

    handle_pts = [
        Vector((lx, -ly + 0.03, 0.745)),
        Vector((lx + 0.055, -ly + 0.05, 0.758)),
        Vector((lx + 0.055, ly - 0.05, 0.758)),
        Vector((lx, ly - 0.03, 0.745)),
    ]
    mb_cart.add_tube(handle_pts, 0.0075, mats["obsidian_steel"], radial_segs=7)
    mb_cart.add_cylinder((lx + 0.055, 0.0, 0.758), 0.011, 0.16, mats["walnut"], segs=10, rot=(math.pi * 0.5, 0.0, 0.0))

    # Two warm walnut shelves
    mb_cart.add_box((0.0, 0.0, 0.193), (W - 0.032, D - 0.032, 0.024), mats["walnut"], bevel=0.003, uv_scale=1.6)
    mb_cart.add_box((0.0, 0.0, 0.687), (W - 0.032, D - 0.032, 0.026), mats["walnut"], bevel=0.003, uv_scale=1.6)

    # Lower shelf props (canister, stacked ceramic cups, folded linen towels)
    mb_cart.add_cylinder((-0.17, 0.02, 0.280), 0.054, 0.150, mats["obsidian_matte"], segs=16, bevel=0.003)
    mb_cart.add_cylinder((-0.17, 0.02, 0.362), 0.053, 0.018, mats["walnut"], segs=16, bevel=0.002)
    mb_cart.add_box((-0.17, -0.034, 0.290), (0.048, 0.003, 0.030), mats["emerald_metal"])

    mb_cart.add_lathe(
        [(0.045, 0.205), (0.062, 0.214), (0.060, 0.217), (0.042, 0.210), (0.0, 0.209)],
        mats["ceramic_ivory"],
        segs=16,
        center=(0.02, -0.02, 0.0),
    )
    for k, cz in enumerate((0.210, 0.275)):
        mb_cart.add_lathe(
            [(0.026, cz), (0.036, cz + 0.066), (0.033, cz + 0.066), (0.023, cz + 0.006), (0.0, cz + 0.006)],
            mats["ceramic_slate"] if k == 0 else mats["ceramic_ivory"],
            segs=14,
            center=(0.02, -0.02, 0.0),
        )
    mb_cart.add_rounded_slab((0.17, 0.01, 0.217), 0.145, 0.185, 0.022, 0.014, mats["linen_dark"], corner_segs=3, bevel=0.004)
    mb_cart.add_rounded_slab((0.172, 0.012, 0.236), 0.138, 0.176, 0.018, 0.014, mats["linen_dark"], corner_segs=3, bevel=0.004)

    _, tris_cart = mb_cart.finalize("CoffeeBar_Cart", col, parent=root, sharp_angle_deg=42.0)

    # --- Submesh B: Vietnamese Aluminum Cà Phê Phin over Condensed-Milk Glass ---
    mb_phin = MeshBuilder()
    px, py, z0 = -0.155, -0.015, 0.700
    mb_phin.add_cylinder((px, py, z0 + 0.0035), 0.052, 0.007, mats["obsidian_dark"], segs=16, bevel=0.001)
    gz = z0 + 0.007
    mb_phin.add_lathe(
        [(0.0, gz), (0.030, gz), (0.032, gz + 0.006), (0.041, gz + 0.108), (0.040, gz + 0.111), (0.0375, gz + 0.111), (0.0295, gz + 0.014), (0.0, gz + 0.013)],
        mats["glass_clear"],
        segs=18,
        center=(px, py, 0.0),
        cap_bottom=False,
        cap_top=False,
    )
    mb_phin.add_lathe(
        [(0.0, gz + 0.014), (0.0292, gz + 0.014), (0.0319, gz + 0.042), (0.0, gz + 0.042)],
        mats["condensed_milk"],
        segs=16,
        center=(px, py, 0.0),
        cap_bottom=False,
        cap_top=False,
    )
    mb_phin.add_lathe(
        [(0.0, gz + 0.0425), (0.0320, gz + 0.0425), (0.0362, gz + 0.090), (0.0, gz + 0.090)],
        mats["coffee_dark"],
        segs=16,
        center=(px, py, 0.0),
        cap_bottom=False,
        cap_top=False,
    )
    fz = gz + 0.111
    mb_phin.add_lathe(
        [(0.028, fz - 0.002), (0.048, fz), (0.050, fz + 0.003), (0.047, fz + 0.005), (0.036, fz + 0.004), (0.035, fz + 0.002), (0.0, fz + 0.002)],
        mats["aluminum"],
        segs=18,
        center=(px, py, 0.0),
        cap_bottom=False,
        cap_top=False,
    )
    mb_phin.add_lathe(
        [(0.0345, fz + 0.003), (0.0365, fz + 0.064), (0.0385, fz + 0.066), (0.0340, fz + 0.066), (0.0325, fz + 0.006)],
        mats["aluminum"],
        segs=18,
        center=(px, py, 0.0),
        cap_bottom=False,
        cap_top=False,
    )
    phin_handle = bezier_cubic(
        (px - 0.035, py, fz + 0.056), (px - 0.062, py, fz + 0.058), (px - 0.060, py, fz + 0.016), (px - 0.035, py, fz + 0.018), steps=8
    )
    mb_phin.add_tube(phin_handle, (0.0030, 0.0018), mats["aluminum"], radial_segs=6)
    mb_phin.add_lathe(
        [(0.036, fz + 0.065), (0.043, fz + 0.067), (0.042, fz + 0.071), (0.022, fz + 0.074), (0.006, fz + 0.076), (0.005, fz + 0.082), (0.010, fz + 0.086), (0.008, fz + 0.090), (0.0, fz + 0.091)],
        mats["aluminum"],
        segs=16,
        center=(px, py, 0.0),
        cap_bottom=False,
        cap_top=False,
    )
    spoon_pts = [Vector((px + 0.072, py - 0.052, z0 + 0.003)), Vector((px + 0.075, py + 0.005, z0 + 0.003)), Vector((px + 0.078, py + 0.050, z0 + 0.004))]
    mb_phin.add_tube(spoon_pts, (0.0024, 0.0012), mats["chrome"], radial_segs=5)
    mb_phin.add_cylinder((px + 0.078, py + 0.062, z0 + 0.004), 0.010, 0.003, mats["chrome"], segs=10)

    _, tris_phin = mb_phin.finalize("CoffeeBar_PhinSet", col, parent=root, sharp_angle_deg=42.0)

    # --- Submesh C: Matte-Black Gooseneck Pour-Over Kettle ---
    mb_ket = MeshBuilder()
    kx, ky, kz = 0.038, 0.020, 0.700
    mb_ket.add_rounded_slab((kx, ky, kz + 0.009), 0.145, 0.145, 0.018, 0.014, mats["obsidian_dark"], corner_segs=3, bevel=0.002)
    mb_ket.add_cylinder((kx + 0.038, ky - 0.048, kz + 0.022), 0.011, 0.010, mats["titanium"], segs=12)
    mb_ket.add_box((kx - 0.028, ky - 0.073, kz + 0.010), (0.022, 0.002, 0.005), mats["warm_emit"])

    kb = kz + 0.018
    mb_ket.add_lathe(
        [(0.0, kb), (0.056, kb), (0.060, kb + 0.008), (0.058, kb + 0.055), (0.047, kb + 0.132), (0.045, kb + 0.136), (0.038, kb + 0.136), (0.0, kb + 0.135)],
        mats["obsidian_matte"],
        segs=20,
        center=(kx, ky, 0.0),
        cap_bottom=False,
        cap_top=False,
    )
    mb_ket.add_cylinder((kx, ky, kb + 0.140), 0.041, 0.008, mats["obsidian_steel"], segs=16)
    mb_ket.add_cylinder((kx, ky, kb + 0.145), 0.016, 0.004, mats["titanium"], segs=12)
    mb_ket.add_cylinder((kx, ky, kb + 0.156), 0.015, 0.020, mats["walnut"], segs=12, r_top=0.017)

    spout_pts = bezier_cubic(
        (kx - 0.054, ky, kb + 0.022), (kx - 0.118, ky, kb + 0.028), (kx - 0.088, ky, kb + 0.136), (kx - 0.135, ky, kb + 0.142), steps=12
    )
    spout_r = [0.0092 - 0.0040 * (i / (len(spout_pts) - 1)) for i in range(len(spout_pts))]
    mb_ket.add_tube(spout_pts, spout_r, mats["obsidian_matte"], radial_segs=7)

    ket_handle = catmull_rom_chain(
        [(kx + 0.046, ky, kb + 0.118), (kx + 0.095, ky, kb + 0.122), (kx + 0.112, ky, kb + 0.072), (kx + 0.118, ky, kb + 0.032)],
        steps_per_seg=3,
    )
    mb_ket.add_tube(ket_handle, (0.0075, 0.0105), mats["obsidian_steel"], radial_segs=6)
    mb_ket.add_box((kx + 0.106, ky, kb + 0.078), (0.012, 0.016, 0.068), mats["walnut"], bevel=0.0025, rot=(0.0, -0.18, 0.0))

    _, tris_ket = mb_ket.finalize("CoffeeBar_Kettle", col, parent=root, sharp_angle_deg=44.0)

    # --- Submesh D: Ceramic Planter & Sculpted Upright Snake Plant ---
    mb_pl = MeshBuilder()
    sx, sy, sz = 0.215, -0.012, 0.700
    mb_pl.add_cylinder((sx, sy, sz + 0.005), 0.046, 0.010, mats["obsidian_matte"], segs=18)
    mb_pl.add_lathe(
        [(0.0, sz + 0.010), (0.045, sz + 0.010), (0.047, sz + 0.016), (0.058, sz + 0.108), (0.060, sz + 0.116), (0.056, sz + 0.120), (0.051, sz + 0.118), (0.048, sz + 0.096), (0.0, sz + 0.095)],
        mats["ceramic_ivory"],
        segs=18,
        center=(sx, sy, 0.0),
        cap_bottom=False,
        cap_top=False,
    )
    mb_pl.add_cylinder((sx, sy, sz + 0.098), 0.049, 0.010, mats["soil"], segs=14)

    leaf_specs = [
        (15, 0.010, 0.215, 0.034, 0.022, 18),
        (72, 0.016, 0.185, 0.030, 0.032, -22),
        (128, 0.014, 0.205, 0.032, 0.028, 15),
        (188, 0.018, 0.172, 0.029, 0.036, -16),
        (242, 0.012, 0.195, 0.031, 0.026, 20),
        (305, 0.019, 0.162, 0.028, 0.035, -18),
        (42, 0.026, 0.142, 0.025, 0.042, 14),
        (215, 0.025, 0.138, 0.024, 0.040, -14),
    ]
    for ang_d, roff, lh, lw, lean, twist_d in leaf_specs:
        ang = math.radians(ang_d)
        ca, sa = math.cos(ang), math.sin(ang)
        bx, by, bz = sx + ca * roff, sy + sa * roff, sz + 0.094
        l_rows, l_cols = 6, 4
        gf, gb, guv = [], [], []
        for r in range(l_rows):
            v = r / (l_rows - 1)
            w_t = max(0.0015, lw * math.sin(math.pow(max(0.0, v), 0.65) * math.pi * 0.92 + 0.22) * (1.0 - 0.88 * (v ** 3.2)))
            out_r = lean * (v ** 1.7) + 0.006 * math.sin(v * math.pi * 2.0)
            z_cur = bz + lh * v
            tw = math.radians(twist_d * v)
            dir_x, dir_y = math.cos(ang + tw), math.sin(ang + tw)
            tan_x, tan_y = -dir_y, dir_x
            cx_l, cy_l = bx + ca * out_r, by + sa * out_r
            rf, rb, ruv = [], [], []
            for c in range(l_cols):
                u = c / (l_cols - 1)
                un = (u - 0.5) * 2.0
                cup = 0.0055 * (1.0 - un * un) * (1.0 - 0.6 * v)
                thick = 0.0026 * (1.0 - 0.65 * v) * (1.0 - 0.35 * abs(un))
                px_l = cx_l + tan_x * (un * w_t * 0.5) + dir_x * cup
                py_l = cy_l + tan_y * (un * w_t * 0.5) + dir_y * cup
                rf.append((px_l + dir_x * thick, py_l + dir_y * thick, z_cur))
                rb.append((px_l - dir_x * thick, py_l - dir_y * thick, z_cur))
                ruv.append((u, v))
            gf.append(rf)
            gb.append(rb)
            guv.append(ruv)
        mb_pl.add_solid_surface_grid(gf, gb, mats["snake_plant"], uv_grid=guv)

    _, tris_pl = mb_pl.finalize("CoffeeBar_SnakePlant", col, parent=root, sharp_angle_deg=48.0)
    return root, tris_cart + tris_phin + tris_ket + tris_pl


# ---------------------------------------------------------------------------
# 6. HERO PROP #3: Room_BookshelfTower
#    Width 0.68m (along Y), Depth 0.34m (along X), Height 1.85m,
#    placed at (-2.48, +0.16, -0.724), facing +X (Rz = +90 deg).
# ---------------------------------------------------------------------------
def build_room_bookshelf_tower(location, rot_z_deg, mats, col):
    root = bpy.data.objects.new("Room_BookshelfTower", None)
    root.empty_display_type = "PLAIN_AXES"
    root.empty_display_size = 0.25
    root.location = Vector(location)
    root.rotation_euler = Euler((0.0, 0.0, math.radians(rot_z_deg)), "XYZ")
    col.objects.link(root)

    W, D, H = 0.68, 0.34, 1.85
    hw, hd = W * 0.5, D * 0.5
    post = 0.022
    px = hw - post * 0.5
    py = hd - post * 0.5

    # --- Submesh A: Steel Uprights, Rear X-Braces, 5 Walnut Shelves, Backlit Strips ---
    mb_st = MeshBuilder()
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            mb_st.add_cylinder((sx * px, sy * py, 0.006), 0.013, 0.012, mats["titanium"], segs=8)
            mb_st.add_box((sx * px, sy * py, 0.012 + (H - 0.012) * 0.5), (post, post, H - 0.012), mats["obsidian_steel"], bevel=0.002)

    for sy in (-1.0, 1.0):
        mb_st.add_box((0.0, sy * py, H - post * 0.5), (W - post * 2, post, post), mats["obsidian_steel"], bevel=0.002)
    for sx in (-1.0, 1.0):
        mb_st.add_box((sx * px, 0.0, H - post * 0.5), (post, D - post * 2, post), mats["obsidian_steel"], bevel=0.002)

    for z_lo, z_hi in ((0.12, 0.94), (0.94, 1.83)):
        mb_st.add_tube([Vector((-px + 0.01, py, z_lo)), Vector((px - 0.01, py, z_hi))], 0.0038, mats["obsidian_steel"], radial_segs=5)
        mb_st.add_tube([Vector((px - 0.01, py, z_lo)), Vector((-px + 0.01, py, z_hi))], 0.0038, mats["obsidian_steel"], radial_segs=5)

    shelf_tops = [0.12, 0.52, 0.94, 1.38, 1.83]
    shelf_thick = 0.026
    for idx, z_top in enumerate(shelf_tops):
        zc = z_top - shelf_thick * 0.5
        mb_st.add_box((0.0, 0.0, zc), (W - post * 2 + 0.004, D - 0.024, shelf_thick), mats["walnut"], bevel=0.0025, uv_scale=1.5)
        for sx in (-1.0, 1.0):
            mb_st.add_box((sx * px, 0.0, z_top - shelf_thick - 0.007), (0.016, D - post * 2, 0.014), mats["obsidian_steel"])
        if idx >= 1:
            strip_z = z_top - shelf_thick - 0.004
            mb_st.add_box((0.0, py - 0.032, strip_z), (W - 0.075, 0.016, 0.008), mats["titanium"])
            led_mat = mats["emerald_emit"] if idx == 3 else mats["warm_emit"]
            mb_st.add_box((0.0, py - 0.036, strip_z - 0.0045), (W - 0.085, 0.010, 0.0045), led_mat)

    _, tris_st = mb_st.finalize("Bookshelf_Structure", col, parent=root, sharp_angle_deg=42.0)

    # --- Submesh B: Storage Boxes, Quant/AI Hardcovers & Accents (Proportional to W = 0.68m!) ---
    mb_items = MeshBuilder()

    def add_book(center_x, shelf_z, y_front, thick, depth, height, cover_mat, tilt_y: float = 0.0):
        lift = 0.5 * (thick * abs(math.sin(tilt_y)) + height * (math.cos(tilt_y) - 1.0)) if tilt_y != 0.0 else 0.0
        yc = y_front + depth * 0.5
        zc = shelf_z + height * 0.5 + lift
        mb_items.add_box((center_x, yc, zc), (thick, depth, height), cover_mat, bevel=0.0018, rot=(0.0, tilt_y, 0.0))
        mb_items.add_box(
            (center_x, yc + 0.003, zc + 0.001),
            (max(0.006, thick - 0.006), depth - 0.008, height - 0.006),
            mats["pages"],
            rot=(0.0, tilt_y, 0.0),
        )
        mb_items.add_box(
            (center_x, y_front - 0.0005, zc + height * 0.24),
            (thick * 0.80, 0.002, 0.012),
            mats["titanium"],
            rot=(0.0, tilt_y, 0.0),
        )

    # Shelf 1 (z = 0.12): Two architectural storage boxes
    for bx in (-0.154, 0.154):
        box_h = 0.235
        mb_items.add_box((bx, 0.0, 0.12 + box_h * 0.5), (0.275, 0.265, box_h), mats["obsidian_matte"], bevel=0.003)
        mb_items.add_box((bx, 0.0, 0.12 + box_h - 0.012), (0.286, 0.276, 0.030), mats["obsidian_steel"], bevel=0.003)
        mb_items.add_box((bx, -0.136, 0.12 + box_h * 0.55), (0.068, 0.008, 0.024), mats["aluminum"], bevel=0.0015)
        mb_items.add_box((bx, -0.141, 0.12 + box_h * 0.55), (0.044, 0.006, 0.008), mats["obsidian_dark"])

    book_mats = [
        mats["book_obsidian"],
        mats["book_navy"],
        mats["book_slate"],
        mats["book_forest"],
        mats["book_rust"],
        mats["book_sand"],
        mats["book_obsidian"],
        mats["book_navy"],
        mats["book_amber"],
    ]

    # Shelf 2 (z = 0.52): 6 vertical books + 1 leaning volume + right horizontal stack & cube
    cur_x = -0.300
    for th, dp, ht, mi in [
        (0.036, 0.22, 0.285, 0),
        (0.028, 0.21, 0.265, 1),
        (0.040, 0.23, 0.295, 3),
        (0.026, 0.20, 0.250, 5),
        (0.034, 0.22, 0.278, 2),
        (0.030, 0.21, 0.268, 4),
    ]:
        add_book(cur_x + th * 0.5, 0.52, -0.122, th, dp, ht, book_mats[mi])
        cur_x += th + 0.0025
    add_book(cur_x + 0.042, 0.52, -0.116, 0.028, 0.21, 0.255, mats["book_amber"], tilt_y=-0.20)

    hz = 0.52
    for bw, bd, bh, bm_m in (
        (0.205, 0.185, 0.034, mats["book_obsidian"]),
        (0.185, 0.175, 0.030, mats["book_navy"]),
        (0.168, 0.165, 0.026, mats["book_sand"]),
    ):
        mb_items.add_box((0.185, 0.0, hz + bh * 0.5), (bw, bd, bh), bm_m, bevel=0.002)
        hz += bh + 0.001
    mb_items.add_box((0.185, -0.01, hz + 0.028), (0.056, 0.056, 0.056), mats["titanium"], bevel=0.005, rot=(0.0, 0.0, 0.45))
    mb_items.add_box((0.185, -0.01, hz + 0.028), (0.060, 0.009, 0.009), mats["emerald_emit"], rot=(0.0, 0.0, 0.45))

    # Shelf 3 (z = 0.94): Horizontal books + hardware box on left, bookend + 6 books on right
    hz3 = 0.94
    for bw, bd, bh, bm_m in ((0.22, 0.20, 0.032, mats["book_slate"]), (0.20, 0.185, 0.026, mats["book_forest"])):
        mb_items.add_box((-0.185, 0.0, hz3 + bh * 0.5), (bw, bd, bh), bm_m, bevel=0.002)
        hz3 += bh + 0.001
    mb_items.add_box((-0.185, 0.0, hz3 + 0.040), (0.16, 0.135, 0.080), mats["obsidian_steel"], bevel=0.003)
    mb_items.add_box((-0.185, -0.068, hz3 + 0.050), (0.072, 0.004, 0.009), mats["emerald_emit"])

    mb_items.add_box((0.025, 0.0, 0.94 + 0.085), (0.006, 0.14, 0.17), mats["aluminum"])
    mb_items.add_box((0.060, 0.0, 0.94 + 0.003), (0.070, 0.14, 0.006), mats["aluminum"])
    cur_x = 0.032
    for th, dp, ht, mi in [
        (0.036, 0.22, 0.295, 6),
        (0.032, 0.21, 0.275, 2),
        (0.042, 0.23, 0.305, 1),
        (0.030, 0.20, 0.260, 4),
        (0.036, 0.22, 0.285, 3),
        (0.036, 0.22, 0.290, 0),
        (0.030, 0.21, 0.272, 8),
    ]:
        add_book(cur_x + th * 0.5, 0.94, -0.120, th, dp, ht, book_mats[mi])
        cur_x += th + 0.0025

    # Shelf 4 (z = 1.38): Flanking books + sculptural ring around centered trophy case
    cur_x = -0.295
    for th, dp, ht, mi in ((0.032, 0.20, 0.252, 0), (0.028, 0.19, 0.240, 3), (0.032, 0.20, 0.260, 5)):
        add_book(cur_x + th * 0.5, 1.38, -0.112, th, dp, ht, book_mats[mi])
        cur_x += th + 0.0025
    mb_items.add_box((0.235, 0.0, 1.38 + 0.013), (0.084, 0.084, 0.026), mats["obsidian_dark"], bevel=0.002)
    ring_pts = [
        Vector((0.235 + 0.052 * math.cos(2 * math.pi * k / 18), 0.0, 1.38 + 0.082 + 0.052 * math.sin(2 * math.pi * k / 18)))
        for k in range(18)
    ]
    mb_items.add_tube(ring_pts, 0.008, mats["aluminum"], radial_segs=6, closed=True)

    # Shelf 5 (Top Cap, z = 1.83): Ceramic succulent + stacked art books
    mb_items.add_cylinder((-0.19, 0.0, 1.83 + 0.048), 0.042, 0.096, mats["ceramic_slate"], segs=14, r_top=0.050)
    mb_items.add_cylinder((-0.19, 0.0, 1.83 + 0.092), 0.044, 0.010, mats["soil"], segs=12)
    for k in range(6):
        a = k * (math.pi / 3.0)
        mb_items.add_box(
            (-0.19 + math.cos(a) * 0.020, math.sin(a) * 0.020, 1.83 + 0.118),
            (0.026, 0.013, 0.054),
            mats["snake_plant"],
            bevel=0.003,
            rot=(math.sin(a) * 0.35, -math.cos(a) * 0.35, a),
        )
    mb_items.add_box((0.14, 0.0, 1.83 + 0.017), (0.22, 0.18, 0.034), mats["book_obsidian"], bevel=0.002)
    mb_items.add_box((0.13, 0.0, 1.83 + 0.048), (0.19, 0.16, 0.026), mats["book_sand"], bevel=0.002)

    _, tris_items = mb_items.finalize("Bookshelf_BooksAndBoxes", col, parent=root, sharp_angle_deg=42.0)

    # --- Submesh C: Smoked Glass Display Case + Top 25 VHE Trophy (Shelf 4, z = 1.38) ---
    mb_tr = MeshBuilder()
    tx, ty, tz = -0.010, 0.0, 1.380
    mb_tr.add_box((tx, ty, tz + 0.016), (0.230, 0.215, 0.032), mats["obsidian_dark"], bevel=0.0025)
    mb_tr.add_box((tx, ty - 0.109, tz + 0.016), (0.096, 0.004, 0.015), mats["trophy_gold"])
    mb_tr.add_cylinder((tx, ty, tz + 0.0325), 0.052, 0.003, mats["warm_emit"], segs=16)

    # Top 25 VHE sculpted gold wings + emerald spire core
    mb_tr.add_box((tx, ty, tz + 0.052), (0.092, 0.082, 0.038), mats["obsidian_steel"], bevel=0.0025)
    mb_tr.add_box((tx, ty, tz + 0.076), (0.074, 0.064, 0.013), mats["trophy_gold"], bevel=0.0015)
    for side in (-1.0, 1.0):
        wing = catmull_rom_chain(
            [(tx + side * 0.028, ty, tz + 0.082), (tx + side * 0.050, ty - 0.005, tz + 0.154), (tx + side * 0.030, ty + 0.004, tz + 0.228), (tx + side * 0.005, ty, tz + 0.274)],
            steps_per_seg=3,
        )
        wr = [(0.014 - 0.0055 * (i / max(1, len(wing) - 1)), 0.0085) for i in range(len(wing))]
        mb_tr.add_tube(wing, wr, mats["trophy_gold"], radial_segs=6)
    mb_tr.add_lathe(
        [(0.0, tz + 0.084), (0.026, tz + 0.110), (0.019, tz + 0.208), (0.0, tz + 0.252)],
        mats["emerald_metal"],
        segs=6,
        center=(tx, ty, 0.0),
        cap_bottom=False,
        cap_top=False,
    )
    mb_tr.add_cylinder((tx, ty, tz + 0.268), 0.014, 0.020, mats["trophy_gold"], segs=10, r_top=0.005)

    # Smoked glass display cube
    cw, cd, ch = 0.218, 0.204, 0.296
    c_mid_z = tz + 0.032 + ch * 0.5
    gt = 0.003
    mb_tr.add_box((tx, ty - cd * 0.5, c_mid_z), (cw, gt, ch), mats["glass_smoked"])
    mb_tr.add_box((tx, ty + cd * 0.5, c_mid_z), (cw, gt, ch), mats["glass_smoked"])
    mb_tr.add_box((tx - cw * 0.5, ty, c_mid_z), (gt, cd, ch), mats["glass_smoked"])
    mb_tr.add_box((tx + cw * 0.5, ty, c_mid_z), (gt, cd, ch), mats["glass_smoked"])
    mb_tr.add_box((tx, ty, tz + 0.032 + ch), (cw, cd, gt), mats["glass_smoked"])
    ft = 0.005
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            mb_tr.add_box((tx + sx * cw * 0.5, ty + sy * cd * 0.5, c_mid_z), (ft, ft, ch + ft), mats["obsidian_steel"])
    for sy in (-1.0, 1.0):
        mb_tr.add_box((tx, ty + sy * cd * 0.5, tz + 0.032 + ch), (cw + ft, ft, ft), mats["obsidian_steel"])
    for sx in (-1.0, 1.0):
        mb_tr.add_box((tx + sx * cw * 0.5, ty, tz + 0.032 + ch), (ft, cd + ft, ft), mats["obsidian_steel"])

    _, tris_tr = mb_tr.finalize("Bookshelf_TrophyDisplay", col, parent=root, sharp_angle_deg=38.0)
    return root, tris_st + tris_items + tris_tr


# ---------------------------------------------------------------------------
# 7. HERO PROP #4: Room_MiniHomelab
#    Compact brushed-aluminum 3-blade mini server rack + VPS-02 QUANT OLED + braided cables
#    at (+1.56, -0.04, -0.724), facing -Y angled 15 deg inward (Rz = -15 deg).
# ---------------------------------------------------------------------------
def build_room_mini_homelab(location, rot_z_deg, mats, col):
    root = bpy.data.objects.new("Room_MiniHomelab", None)
    root.empty_display_type = "PLAIN_AXES"
    root.empty_display_size = 0.25
    root.location = Vector(location)
    root.rotation_euler = Euler((0.0, 0.0, math.radians(rot_z_deg)), "XYZ")
    col.objects.link(root)

    # Sized 0.40 x 0.35 x 0.56 so rotated -15 deg at X=+1.56 keeps >=2.2cm air gap
    # from Desk_Pedestal_Right (X=+1.30) and >=5cm inside floor slab right edge (X=+1.85)!
    W, D, H = 0.40, 0.35, 0.56
    hw, hd = W * 0.5, D * 0.5

    mb_rk = MeshBuilder()
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            fx, fy = sx * (hw - 0.040), sy * (hd - 0.040)
            mb_rk.add_cylinder((fx, fy, 0.009), 0.021, 0.018, mats["obsidian_dark"], segs=12, r_top=0.019)
            mb_rk.add_cylinder((fx, fy, 0.019), 0.020, 0.004, mats["aluminum"], segs=12)

    mb_rk.add_box((0.0, 0.0, 0.030), (W, D, 0.020), mats["aluminum"], bevel=0.003)
    mb_rk.add_box((0.0, 0.0, H - 0.010), (W, D, 0.020), mats["aluminum"], bevel=0.003)
    mb_rk.add_box((0.0, 0.0, H - 0.001), (0.22, 0.19, 0.004), mats["obsidian_steel"])

    for sx in (-1.0, 1.0):
        rx = sx * (hw - 0.030)
        rail_pts = [Vector((rx, -0.110, H)), Vector((rx, -0.100, H + 0.026)), Vector((rx, 0.100, H + 0.026)), Vector((rx, 0.110, H))]
        mb_rk.add_tube(rail_pts, 0.0065, mats["titanium"], radial_segs=7)

    post = 0.022
    px, py = hw - post * 0.5, hd - post * 0.5
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            mb_rk.add_box((sx * px, sy * py, 0.290), (post, post, 0.500), mats["aluminum"], bevel=0.002)
    for sx in (-1.0, 1.0):
        mb_rk.add_box((sx * px, 0.0, 0.290), (0.012, D - post * 2, 0.018), mats["titanium"])
        mb_rk.add_box((sx * (hw - 0.028), -hd + 0.022, 0.290), (0.015, 0.006, 0.495), mats["titanium"])

    def add_blade_chassis(z_bot: float, height: float, face_mat, screw_z_offsets=(0.22, 0.78)):
        zc = z_bot + height * 0.5
        mb_rk.add_box((0.0, 0.010, zc), (W - 0.064, D - 0.054, height - 0.008), mats["obsidian_steel"], bevel=0.002)
        mb_rk.add_box((0.0, -hd + 0.016, zc), (W - 0.030, 0.014, height - 0.004), face_mat, bevel=0.002)
        for sx in (-1.0, 1.0):
            for fz in screw_z_offsets:
                mb_rk.add_cylinder(
                    (sx * (hw - 0.026), -hd + 0.007, z_bot + height * fz),
                    0.0040,
                    0.006,
                    mats["chrome"],
                    segs=6,
                    rot=(math.pi * 0.5, 0.0, 0.0),
                )
        for sx in (-1.0, 1.0):
            for k in range(4):
                mb_rk.add_box((sx * (hw - 0.031), -0.055 + k * 0.048, zc), (0.005, 0.015, height * 0.62), mats["titanium"])

    def add_perf_mesh_panel(x_center: float, z_center: float, width: float, height: float, rows: int = 4):
        mb_rk.add_box((x_center, -hd + 0.011, z_center), (width, 0.008, height), mats["obsidian_dark"])
        for r in range(rows):
            rz = z_center - height * 0.36 + (r / max(1, rows - 1)) * (height * 0.72)
            mb_rk.add_box((x_center, -hd + 0.008, rz), (width - 0.008, 0.004, 0.0045), mats["titanium"])
        for c in range(4):
            rx = x_center - width * 0.36 + (c / 3.0) * (width * 0.72)
            mb_rk.add_box((rx, -hd + 0.009, z_center), (0.0035, 0.003, height - 0.008), mats["obsidian_steel"])

    # BLADE 1 (Storage / GPU Compute Node)
    add_blade_chassis(0.055, 0.125, mats["titanium"])
    add_perf_mesh_panel(-0.068, 0.117, 0.155, 0.088, rows=4)
    mb_rk.add_cylinder((-0.090, -hd + 0.015, 0.117), 0.025, 0.003, mats["emerald_emit"], segs=12, rot=(math.pi * 0.5, 0.0, 0.0))
    for idx, dz in enumerate((0.088, 0.145)):
        mb_rk.add_box((0.080, -hd + 0.008, dz), (0.116, 0.008, 0.044), mats["obsidian_matte"], bevel=0.0015)
        mb_rk.add_box((0.064, -hd + 0.004, dz), (0.068, 0.006, 0.014), mats["aluminum"])
        mb_rk.add_box((0.118, -hd + 0.004, dz + 0.008), (0.008, 0.003, 0.004), mats["emerald_emit"])
        mb_rk.add_box((0.118, -hd + 0.004, dz - 0.008), (0.008, 0.003, 0.004), mats["cyan_glow"] if idx == 1 else mats["warm_emit"])

    # BLADE 2 (Primary Quant / AI Agent VPS Node + VPS-02 QUANT OLED Screen)
    add_blade_chassis(0.198, 0.130, mats["aluminum"])
    add_perf_mesh_panel(-0.094, 0.263, 0.110, 0.092, rows=4)
    ox, oz, ow, oh = 0.028, 0.265, 0.110, 0.056
    mb_rk.add_box((ox, -hd + 0.008, oz), (ow + 0.012, 0.008, oh + 0.012), mats["obsidian_dark"], bevel=0.0015)
    sy_oled = -hd + 0.0035
    mb_rk.add_quad_uv(
        (ox - ow * 0.5, sy_oled, oz - oh * 0.5),
        (ox + ow * 0.5, sy_oled, oz - oh * 0.5),
        (ox + ow * 0.5, sy_oled, oz + oh * 0.5),
        (ox - ow * 0.5, sy_oled, oz + oh * 0.5),
        mats["oled_screen"],
    )
    mb_rk.add_cylinder((0.120, -hd + 0.007, 0.288), 0.010, 0.006, mats["cyan_glow"], segs=12, rot=(math.pi * 0.5, 0.0, 0.0))
    mb_rk.add_cylinder((0.120, -hd + 0.005, 0.288), 0.0075, 0.006, mats["obsidian_steel"], segs=12, rot=(math.pi * 0.5, 0.0, 0.0))
    for i, led_m in enumerate((mats["emerald_emit"], mats["emerald_emit"], mats["cyan_glow"], mats["warm_emit"])):
        mb_rk.add_box((0.100 + i * 0.012, -hd + 0.006, 0.258), (0.0055, 0.004, 0.004), led_m)
    for px_p in (0.106, 0.129):
        mb_rk.add_box((px_p, -hd + 0.008, 0.228), (0.015, 0.008, 0.014), mats["obsidian_dark"])
        mb_rk.add_box((px_p, -hd + 0.005, 0.237), (0.006, 0.003, 0.003), mats["emerald_emit"])

    # BLADE 3 (Edge Compute / Switch Node)
    add_blade_chassis(0.346, 0.104, mats["titanium"])
    add_perf_mesh_panel(-0.084, 0.398, 0.130, 0.070, rows=4)
    b3_port_xs = [0.006 + i * 0.024 for i in range(6)]
    for i, rjx in enumerate(b3_port_xs):
        mb_rk.add_box((rjx, -hd + 0.008, 0.394), (0.015, 0.008, 0.014), mats["obsidian_dark"])
        led_m = mats["emerald_emit"] if i % 2 == 0 else mats["cyan_glow"]
        mb_rk.add_box((rjx - 0.004, -hd + 0.006, 0.406), (0.005, 0.003, 0.003), led_m)
        if i in (0, 2, 4):
            mb_rk.add_box((rjx + 0.004, -hd + 0.006, 0.406), (0.005, 0.003, 0.003), mats["warm_emit"])

    # Top 1U Patch Panel
    add_blade_chassis(0.468, 0.058, mats["obsidian_steel"], screw_z_offsets=(0.5,))
    mb_rk.add_box((-0.090, -hd + 0.008, 0.497), (0.108, 0.008, 0.024), mats["obsidian_dark"])
    patch_xs = [-0.010 + i * 0.021 for i in range(8)]
    for i, kx in enumerate(patch_xs):
        mb_rk.add_box((kx, -hd + 0.008, 0.497), (0.014, 0.008, 0.014), mats["obsidian_dark"])
        if i in (1, 3, 5, 7):
            mb_rk.add_box((kx, -hd + 0.006, 0.510), (0.005, 0.003, 0.003), mats["cyan_glow"] if i == 3 else mats["emerald_emit"])

    _, tris_rk = mb_rk.finalize("Homelab_Chassis", col, parent=root, sharp_angle_deg=40.0)

    # Braided patch cables (emerald, cyan, obsidian)
    mb_cab = MeshBuilder()
    y_port = -hd + 0.004

    def add_patch_cable(p_start, p_end, bulge_y, bulge_x, mat_cable):
        p0, p3 = Vector(p_start), Vector(p_end)
        for pe in (p0, p3):
            mb_cab.add_box((pe.x, pe.y - 0.006, pe.z), (0.011, 0.018, 0.010), mats["obsidian_matte"])
        c1 = Vector((p0.x + bulge_x * 0.35, p0.y - bulge_y, p0.z - 0.015))
        c2 = Vector((p3.x + bulge_x, p3.y - bulge_y * 1.08, p3.z + 0.015))
        pts = bezier_cubic((p0.x, p0.y - 0.013, p0.z), c1, c2, (p3.x, p3.y - 0.013, p3.z), steps=10)
        mb_cab.add_tube(pts, 0.0038, mat_cable, radial_segs=6)

    add_patch_cable((patch_xs[1], y_port, 0.497), (b3_port_xs[0], y_port, 0.394), 0.048, -0.022, mats["cable_emerald"])
    add_patch_cable((patch_xs[3], y_port, 0.497), (b3_port_xs[2], y_port, 0.394), 0.056, 0.012, mats["cable_cyan"])
    add_patch_cable((patch_xs[5], y_port, 0.497), (b3_port_xs[4], y_port, 0.394), 0.052, 0.020, mats["cable_obsidian"])
    add_patch_cable((patch_xs[7], y_port, 0.497), (0.129, y_port, 0.228), 0.068, 0.034, mats["cable_emerald"])
    add_patch_cable((b3_port_xs[5], y_port, 0.394), (0.106, y_port, 0.228), 0.058, 0.020, mats["cable_cyan"])

    _, tris_cab = mb_cab.finalize("Homelab_Cables", col, parent=root, sharp_angle_deg=50.0)
    return root, tris_rk + tris_cab


# ---------------------------------------------------------------------------
# 8. HERO PROP #5: Room_DeskRug & Room_ArcFloorLamp (+ Room_ArcLamp_Bulb)
# ---------------------------------------------------------------------------
def build_room_desk_rug(location, mats, col):
    """Woven charcoal rug (2.15m x 1.55m) with subtle inset emerald hairline border."""
    mb_rug = MeshBuilder()
    rug_w, rug_d, rug_h = 2.15, 1.55, 0.009

    mb_rug.add_rounded_slab(
        (0.0, 0.0, rug_h * 0.5),
        width=rug_w,
        depth=rug_d,
        thickness=rug_h,
        corner_r=0.055,
        mat=mats["rug_charcoal"],
        corner_segs=4,
        bevel=0.0025,
        uv_scale=2.2,
    )
    mb_rug.add_rounded_frame(
        (0.0, 0.0, rug_h - 0.0004),
        outer_w=rug_w - 0.016,
        outer_d=rug_d - 0.016,
        border_w=0.016,
        thickness=0.0026,
        corner_r=0.048,
        mat=mats["obsidian_dark"],
        corner_segs=4,
    )
    # Crisp subtle architectural emerald inset border (Mat_Room_Emerald_Emit)
    mb_rug.add_rounded_frame(
        (0.0, 0.0, rug_h + 0.0005),
        outer_w=rug_w - 0.135,
        outer_d=rug_d - 0.135,
        border_w=0.011,
        thickness=0.0020,
        corner_r=0.036,
        mat=mats["emerald_emit"],
        corner_segs=4,
    )
    mb_rug.add_rounded_frame(
        (0.0, 0.0, rug_h + 0.0002),
        outer_w=rug_w - 0.185,
        outer_d=rug_d - 0.185,
        border_w=0.007,
        thickness=0.0018,
        corner_r=0.030,
        mat=mats["obsidian_matte"],
        corner_segs=4,
    )
    obj, tris = mb_rug.finalize("Room_DeskRug", col, location=location, sharp_angle_deg=44.0)
    return obj, tris


def build_room_arc_floor_lamp(base_location, bulb_world_location, mats, col):
    """Curved matte-black Arc Floor Lamp: basalt base at (+1.54, -1.55, -0.724),
    graceful arc curving inward/back to Room_ArcLamp_Bulb around (+1.18, -1.12, +1.08)."""
    root = bpy.data.objects.new("Room_ArcFloorLamp", None)
    root.empty_display_type = "PLAIN_AXES"
    root.empty_display_size = 0.25
    root.location = Vector(base_location)
    col.objects.link(root)

    # Local target vector from base to bulb center
    rel_bulb = Vector(bulb_world_location) - Vector(base_location)  # (-0.36, +0.43, +1.804)
    sx_end, sy_end = rel_bulb.x, rel_bulb.y
    shade_top_z = rel_bulb.z + 0.115  # Dome hangs down ~0.145m, bulb diffuser centered cleanly at rel_bulb.z!

    mb_lamp = MeshBuilder()
    # Weighted dark basalt cylinder base sitting on floor (z_local = 0.0)
    stone_profile = [
        (0.0, 0.0),
        (0.150, 0.0),
        (0.155, 0.008),
        (0.155, 0.192),
        (0.146, 0.202),
        (0.034, 0.204),
        (0.0, 0.204),
    ]
    mb_lamp.add_lathe(stone_profile, mats["stone_base"], segs=22, cap_bottom=False, cap_top=False)
    mb_lamp.add_cylinder((0.0, 0.0, 0.214), 0.029, 0.024, mats["titanium"], segs=16, r_top=0.023)
    mb_lamp.add_cylinder((0.0, 0.0, 0.227), 0.022, 0.005, mats["emerald_emit"], segs=16)

    # Graceful matte-black bent steel arc curving smoothly from base (0,0) toward (-0.36, +0.43)
    arc_ctrl = [
        (0.0, 0.0, 0.225),
        (0.0, 0.0, 1.02),
        (sx_end * 0.06, sy_end * 0.06, 1.66),
        (sx_end * 0.28, sy_end * 0.28, 2.04),
        (sx_end * 0.66, sy_end * 0.66, 2.15),
        (sx_end * 0.92, sy_end * 0.92, shade_top_z + 0.14),
        (sx_end, sy_end, shade_top_z + 0.032),
    ]
    arc_pts = catmull_rom_chain(arc_ctrl, steps_per_seg=4)
    arc_r = [0.0135 - 0.0035 * (i / max(1, len(arc_pts) - 1)) for i in range(len(arc_pts))]
    mb_lamp.add_tube(arc_pts, arc_r, mats["obsidian_steel"], radial_segs=10)

    mb_lamp.add_cylinder((0.0, 0.0, 1.04), 0.017, 0.042, mats["titanium"], segs=14)
    mb_lamp.add_cylinder((sx_end, sy_end, shade_top_z + 0.022), 0.018, 0.042, mats["titanium"], segs=14)

    # Architectural Matte-Black Dome Shade (sleek open silhouette revealing glowing diffuser lip)
    shade_profile = [
        (0.022, shade_top_z + 0.006),
        (0.068, shade_top_z - 0.002),
        (0.124, shade_top_z - 0.024),
        (0.172, shade_top_z - 0.060),
        (0.198, shade_top_z - 0.104),
        (0.204, shade_top_z - 0.126),
        (0.197, shade_top_z - 0.130),
        (0.190, shade_top_z - 0.122),
        (0.164, shade_top_z - 0.064),
        (0.114, shade_top_z - 0.026),
        (0.056, shade_top_z - 0.008),
    ]
    mb_lamp.add_lathe(shade_profile, mats["obsidian_steel"], segs=24, center=(sx_end, sy_end, 0.0), cap_bottom=False, cap_top=False)
    _, tris_lamp = mb_lamp.finalize("ArcLamp_Structure", col, parent=root, sharp_angle_deg=44.0)

    # Dedicated warm amber glowing diffuser shade/bulb mesh: Room_ArcLamp_Bulb (Mat_Room_Warm_Emit)
    mb_bulb = MeshBuilder()
    # Built around local (0,0,0) and positioned cleanly at rel_bulb -> world (1.18, -1.12, +1.08)!
    dz_top = shade_top_z - rel_bulb.z  # +0.115
    diff_profile = [
        (0.0, dz_top - 0.158),
        (0.122, dz_top - 0.155),
        (0.174, dz_top - 0.146),
        (0.190, dz_top - 0.128),
        (0.182, dz_top - 0.102),
        (0.150, dz_top - 0.062),
        (0.090, dz_top - 0.024),
        (0.0, dz_top - 0.016),
    ]
    mb_bulb.add_lathe(diff_profile, mats["warm_emit"], segs=22, cap_bottom=False, cap_top=False)
    _, tris_bulb = mb_bulb.finalize("Room_ArcLamp_Bulb", col, parent=root, location=rel_bulb, sharp_angle_deg=50.0)

    return root, tris_lamp + tris_bulb


# ---------------------------------------------------------------------------
# Export & GLB Binary Manifest Inspector
# ---------------------------------------------------------------------------
def export_room_glb(room_col, filepath):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in room_col.all_objects:
        obj.select_set(True)

    os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(filepath),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=84,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
        export_lights=False,
        export_cameras=False,
    )
    size_kb = os.path.getsize(os.path.abspath(filepath)) / 1024.0
    return size_kb


def inspect_glb_manifest(filepath):
    with open(filepath, "rb") as f:
        header = f.read(12)
        magic, version, length = struct.unpack("<III", header)
        chunk_len, chunk_type = struct.unpack("<II", f.read(8))
        gltf = json.loads(f.read(chunk_len).decode("utf-8"))

    nodes = [n.get("name", "") for n in gltf.get("nodes", [])]
    mats_info = []
    for mat in gltf.get("materials", []):
        pbr = mat.get("pbrMetallicRoughness", {})
        mats_info.append({
            "name": mat.get("name", ""),
            "baseColorFactor": pbr.get("baseColorFactor"),
            "hasBaseColorTex": "baseColorTexture" in pbr,
            "emissiveFactor": mat.get("emissiveFactor"),
        })
    return nodes, mats_info


# ---------------------------------------------------------------------------
# Composite Verification Render (Imports workstation.glb AFTER room export!)
# ---------------------------------------------------------------------------
def point_at(obj, target_vec):
    direction = Vector(target_vec) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def add_area_light(name, location, target, color, energy, size_x, size_y=None, spread_deg=110.0, visible_glossy=True):
    ld = bpy.data.lights.new(name=name, type="AREA")
    ld.color = color
    ld.energy = energy
    if size_y is None:
        ld.shape = "SQUARE"
        ld.size = size_x
    else:
        ld.shape = "RECTANGLE"
        ld.size = size_x
        ld.size_y = size_y
    if hasattr(ld, "spread"):
        ld.spread = math.radians(spread_deg)
    obj = bpy.data.objects.new(name, ld)
    obj.location = Vector(location)
    obj.visible_camera = False
    obj.visible_glossy = visible_glossy
    bpy.context.scene.collection.objects.link(obj)
    point_at(obj, target)
    return obj


def add_point_light(name, location, color, energy, radius=0.09):
    ld = bpy.data.lights.new(name=name, type="POINT")
    ld.color = color
    ld.energy = energy
    ld.shadow_soft_size = radius
    obj = bpy.data.objects.new(name, ld)
    obj.location = Vector(location)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def tint_material_for_day_preview(mat_name: str, hex_col: str):
    mat = bpy.data.materials.get(mat_name)
    if not mat or not mat.use_nodes:
        return
    rgba = hex_rgba(hex_col, 1.0)
    for node in mat.node_tree.nodes:
        if node.type == "MIX" and node.data_type == "RGBA" and node.blend_type == "MULTIPLY":
            node.inputs[7].default_value = rgba
            return
        if node.type == "BSDF_PRINCIPLED":
            node.inputs["Base Color"].default_value = rgba


def world_bbox(obj):
    pts = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    zs = [p.z for p in pts]
    return (min(xs), max(xs)), (min(ys), max(ys)), (min(zs), max(zs))


def render_composite_verification(workstation_glb, verify_png, samples=32):
    scene = bpy.context.scene

    # 1. Temporarily import workstation.glb at (0,0,0)
    pre_objs = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(workstation_glb))
    imported = [o for o in bpy.data.objects if o not in pre_objs]
    bpy.context.view_layer.update()

    # Hide superseded walls/windows exactly as Three.js WorkstationEngine will
    hide_exact = {"Wall_Back", "Wall_Left_Pillar", "Wall_Far_Left", "City_Night_Backdrop"}
    hidden_names = []
    for o in imported:
        if o.name in hide_exact or o.name.startswith("Window_Frame_"):
            o.hide_render = True
            o.hide_viewport = True
            hidden_names.append(o.name)
    print(f"[Verify] Imported {len(imported)} objects from workstation.glb; hid {len(hidden_names)}: {sorted(hidden_names)}")

    # Print exact alignment audit of imported Desk_Pedestal_Left & Acoustic_Slats
    for check_name in ("Desk_Top", "Desk_Pedestal_Left", "Desk_Pedestal_Right", "Acoustic_Slats"):
        obj = bpy.data.objects.get(check_name)
        if obj and obj.type == "MESH":
            xb, yb, zb = world_bbox(obj)
            print(f"[Align] {check_name:22s}: X=[{xb[0]:+.3f}, {xb[1]:+.3f}] Y=[{yb[0]:+.3f}, {yb[1]:+.3f}] Z=[{zb[0]:+.3f}, {zb[1]:+.3f}]")

    # 2. Apply Three.js Day-mode material tints ONLY for this verification preview!
    tint_material_for_day_preview("Mat_Room_Wall", "#C9B9A3")
    tint_material_for_day_preview("Mat_Room_Floor", "#C4BEB5")

    # Let sunlight stream cleanly through the balcony sky & exterior backplates without blocking Day sun
    for sky_name in ("Room_Balcony_Sky", "Room_BackWindow_Sky", "Room_Window_Backplates"):
        so = bpy.data.objects.get(sky_name)
        if so:
            so.visible_shadow = False

    # 3. Sunlit Day-Studio World Backdrop + Warm Isometric Architectural Lighting
    world = bpy.data.worlds.new("World_DayStudio_Verify")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    mix = nt.nodes.new("ShaderNodeMixShader")
    lp = nt.nodes.new("ShaderNodeLightPath")
    bg_gi = nt.nodes.new("ShaderNodeBackground")
    bg_gi.inputs["Color"].default_value = hex_rgba("#DCE8F5", 1.0)
    bg_gi.inputs["Strength"].default_value = 0.72
    bg_cam = nt.nodes.new("ShaderNodeBackground")
    bg_cam.inputs["Color"].default_value = hex_rgba("#D8D3CA", 1.0)
    bg_cam.inputs["Strength"].default_value = 0.92
    nt.links.new(lp.outputs["Is Camera Ray"], mix.inputs["Fac"])
    nt.links.new(bg_gi.outputs["Background"], mix.inputs[1])
    nt.links.new(bg_cam.outputs["Background"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])

    # Warm crisp afternoon Saigon sun streaming diagonally through the left sliding balcony glass door!
    sun_d = bpy.data.lights.new("Light_DaySun", type="SUN")
    sun_d.energy = 3.8
    sun_d.color = (1.0, 0.90, 0.72)
    sun_d.angle = math.radians(1.8)
    sun_obj = bpy.data.objects.new("Light_DaySun", sun_d)
    sun_obj.location = (-6.5, -2.6, 3.8)
    scene.collection.objects.link(sun_obj)
    point_at(sun_obj, (-0.3, -0.9, -0.55))

    # Bright overhead-front architectural studio key + cool sky fill
    add_area_light("Light_DayKey", (4.6, -5.6, 6.2), (-0.4, -1.0, 0.1), (1.0, 0.96, 0.90), 500.0, 4.8, spread_deg=95.0, visible_glossy=False)
    add_area_light("Light_DaySkyFill", (-4.8, -4.4, 3.8), (-0.2, -0.8, 0.1), (0.78, 0.89, 1.0), 190.0, 3.6, spread_deg=110.0, visible_glossy=False)
    # Balcony daylight portal fill pushing warm-sky daylight across bed and floor
    add_area_light("Light_BalconyPortal", (-2.55, -1.09, 0.55), (0.3, -1.05, -0.55), (1.0, 0.95, 0.86), 120.0, 1.45, 1.80, spread_deg=95.0, visible_glossy=False)

    # Cozy warm practical accents (orb lamp, sconce, arc lamp, shelf underglow)
    add_point_light("Light_Verify_Orb", (-2.45, -1.94, -0.16), (1.0, 0.72, 0.34), 22.0, radius=0.10)
    add_point_light("Light_Verify_Sconce", (-2.58, -2.02, 0.82), (1.0, 0.70, 0.30), 18.0, radius=0.08)
    add_point_light("Light_Verify_ArcLamp", (1.18, -1.12, 0.98), (1.0, 0.72, 0.34), 55.0, radius=0.12)
    add_area_light("Light_Verify_ShelfLED", (0.0, 0.42, 0.83), (0.0, 0.48, 0.10), (1.0, 0.68, 0.28), 32.0, 0.96, 0.08, spread_deg=105.0, visible_glossy=False)

    # 4. 45° Top-Down Isometric Orthographic Camera framing entire floating cutaway diorama with clean margin!
    cd = bpy.data.cameras.new("Cam_Verify_Iso45")
    cd.type = "ORTHO"
    cd.ortho_scale = 9.9
    cd.sensor_width = 36.0
    cd.clip_start = 0.1
    cd.clip_end = 100.0
    cam = bpy.data.objects.new("Cam_Verify_Iso45", cd)
    cam.location = Vector((-0.485 + 9.2, -1.24 - 9.2, 0.20 + 8.6))
    scene.collection.objects.link(cam)
    point_at(cam, (-0.485, -1.24, 0.20))
    scene.camera = cam

    # 5. Cycles CPU Render Setup (1280x720, 32 samples + OpenImageDenoise)
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.025
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 8

    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"

    try:
        scene.view_settings.view_transform = "AgX"
        try:
            scene.view_settings.look = "AgX - Medium High Contrast"
        except Exception:
            scene.view_settings.look = "None"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
        scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.05
    scene.view_settings.gamma = 1.0

    os.makedirs(os.path.dirname(os.path.abspath(verify_png)), exist_ok=True)
    scene.render.filepath = os.path.abspath(verify_png)
    print(f"[Verify] Rendering Cycles CPU 45° composite shot to {verify_png} ({samples} samples) ...")
    bpy.ops.render.render(write_still=True)
    print(f"[Verify] Saved: {verify_png}")


# ---------------------------------------------------------------------------
# Main Pipeline
# ---------------------------------------------------------------------------
def main():
    args = parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    room_col = bpy.data.collections.new("DioramaRoom")
    scene.collection.children.link(room_col)

    textures = build_procedural_textures()
    mats = build_materials(textures)

    tri_stats = {}
    tri_stats["ArchitecturalShell"] = build_architectural_shell(mats, room_col)
    tri_stats["WallFeatures"] = build_wall_features(mats, room_col)
    tri_stats["BedAndNightstand"] = build_bed_and_nightstand(mats, room_col)
    _, tri_stats["Room_ErgoChair"] = build_room_ergo_chair((0.0, -0.88, Z_FLOOR), mats, room_col)
    _, tri_stats["Room_CoffeeBar"] = build_room_coffee_bar((-1.52, -2.62, Z_FLOOR), 172.0, mats, room_col)
    _, tri_stats["Room_BookshelfTower"] = build_room_bookshelf_tower((-2.48, 0.16, Z_FLOOR), 90.0, mats, room_col)
    _, tri_stats["Room_MiniHomelab"] = build_room_mini_homelab((1.56, -0.04, Z_FLOOR), -15.0, mats, room_col)
    _, tri_stats["Room_DeskRug"] = build_room_desk_rug((0.04, -0.82, -0.722), mats, room_col)
    _, tri_stats["Room_ArcFloorLamp"] = build_room_arc_floor_lamp(
        (1.54, -1.55, Z_FLOOR),
        (1.18, -1.12, 1.08),
        mats,
        room_col,
    )

    bpy.context.view_layer.update()

    # Verify Chair Pivot & World Bounds BEFORE Export
    chair_obj = bpy.data.objects.get("Room_ErgoChair")
    bulb_obj = bpy.data.objects.get("Room_ArcLamp_Bulb")
    print("\n================ DIORAMA ROOM METRICS ================")
    total_tris = sum(tri_stats.values())
    for k, v in tri_stats.items():
        print(f"  {k:22s}: {v:6d} tris")
    print(f"  {'TOTAL ROOM + PROPS':22s}: {total_tris:6d} tris")
    if chair_obj:
        print(f"  Room_ErgoChair pivot  : {tuple(round(c, 4) for c in chair_obj.location)} rot={tuple(round(math.degrees(a), 1) for a in chair_obj.rotation_euler)}")
    if bulb_obj:
        b_world = bulb_obj.matrix_world.translation
        print(f"  Room_ArcLamp_Bulb pos : {tuple(round(c, 4) for c in b_world)}")

    # 1. Export STRICTLY room_col (Room + 5 Hero Props, NO workstation!) to diorama_room.glb
    glb_kb = export_room_glb(room_col, args.glb_out)
    print(f"  Exported Draco GLB    : {args.glb_out} ({glb_kb:.2f} KB)")

    # 2. Verify exported binary GLB nodes & materials directly
    nodes, mats_info = inspect_glb_manifest(args.glb_out)
    print(f"  Exported GLB Nodes ({len(nodes)}): {nodes}")
    print("  Key Exported Materials:")
    key_mat_names = {
        "Mat_Room_Wall",
        "Mat_Room_Floor",
        "Mat_Room_Floor_Slab",
        "Mat_Cutaway_Cap",
        "Mat_Balcony_Sky",
        "Mat_BackWindow_Sky",
        "Mat_Room_Warm_Emit",
        "Mat_Room_Emerald_Emit",
    }
    found_key_mats = set()
    for mi in mats_info:
        if mi["name"] in key_mat_names:
            found_key_mats.add(mi["name"])
            print(f"    - {mi['name']:22s} | baseColorFactor={mi['baseColorFactor']} | tex={mi['hasBaseColorTex']} | emissive={mi['emissiveFactor']}")
    missing = key_mat_names - found_key_mats
    if missing:
        print(f"  WARNING: Missing expected materials: {sorted(missing)}")
    print("======================================================\n")

    # 3. Composite Verification Render (AFTER exporting diorama_room.glb!)
    if not args.skip_render:
        render_composite_verification(args.workstation_glb, args.verify_out, samples=args.samples)


if __name__ == "__main__":
    main()
