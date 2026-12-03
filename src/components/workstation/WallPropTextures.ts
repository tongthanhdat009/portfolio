import * as THREE from "three";
import type { DotMatrixMode } from "@/data/workstationProps";

// Compact 5x7 pixel bitmap font for razor-sharp authentic LED dot-matrix rendering
const PIXEL_FONT_5X7: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  ":": ["00000", "00100", "00100", "00000", "00100", "00100", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10011", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

// Ho Chi Minh City (Asia/Ho_Chi_Minh) is fixed UTC+7 year-round (no DST) — avoids Intl.DateTimeFormat allocations 8x/sec
const SAIGON_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;

function getSaigonTimeParts(): { hh: string; mm: string; ss: number } {
  const sgn = new Date(Date.now() + SAIGON_UTC_OFFSET_MS);
  return {
    hh: String(sgn.getUTCHours()).padStart(2, "0"),
    mm: String(sgn.getUTCMinutes()).padStart(2, "0"),
    ss: sgn.getUTCSeconds(),
  };
}

/**
 * Dynamic high-DPI CanvasTexture renderer for Package B wall & shelf storytelling items:
 *  - Left framed poster: AI Agent & PhoBERT System Blueprint
 *  - Right framed poster: Top 25 VHE 2026 & WorldQuant BRAIN Swiss Gallery Print
 *  - Center shelf LED Dot-Matrix: Live 64x26 pixel diode matrix (HCMC Clock / Alpha / EQ / Pixel Coder)
 */
export class WallPropTextures {
  readonly posterLeftTexture: THREE.CanvasTexture;
  readonly posterRightTexture: THREE.CanvasTexture;
  readonly dotMatrixTexture: THREE.CanvasTexture;
  readonly trophyTexture: THREE.CanvasTexture;

  private readonly posterLeftCanvas: HTMLCanvasElement;
  private readonly posterRightCanvas: HTMLCanvasElement;
  private readonly dotMatrixCanvas: HTMLCanvasElement;
  private readonly unlitMatrixCanvas: HTMLCanvasElement;
  private readonly trophyCanvas: HTMLCanvasElement;
  private readonly matrixGrid: (string | null)[] = new Array(64 * 26).fill(null);
  private readonly colorBuckets = new Map<string, number[]>();

  private displayFont = "'Segoe UI', sans-serif";
  private monoFont = "Consolas, ui-monospace, monospace";
  private lastDotMatrixKey = "";
  private disposed = false;

  constructor(
    maxAnisotropy: number,
    onFontsReady?: () => void,
    compactViewport = false
  ) {
    const aniso = compactViewport
      ? Math.min(4, Math.max(2, maxAnisotropy))
      : Math.min(16, Math.max(4, maxAnisotropy));
    this.resolveCssFonts();

    this.posterLeftCanvas = document.createElement("canvas");
    this.posterLeftCanvas.width = 768;
    this.posterLeftCanvas.height = 1056;
    this.posterLeftTexture = new THREE.CanvasTexture(this.posterLeftCanvas);
    this.configureTexture(this.posterLeftTexture, aniso, true);

    this.posterRightCanvas = document.createElement("canvas");
    this.posterRightCanvas.width = 768;
    this.posterRightCanvas.height = 1056;
    this.posterRightTexture = new THREE.CanvasTexture(this.posterRightCanvas);
    this.configureTexture(this.posterRightTexture, aniso, true);

    this.dotMatrixCanvas = document.createElement("canvas");
    this.dotMatrixCanvas.width = 512;
    this.dotMatrixCanvas.height = 208;
    this.unlitMatrixCanvas = document.createElement("canvas");
    this.unlitMatrixCanvas.width = 512;
    this.unlitMatrixCanvas.height = 208;
    this.bakeUnlitMatrixGrid();
    this.dotMatrixTexture = new THREE.CanvasTexture(this.dotMatrixCanvas);
    // Avoid GPU mipmap regeneration on live dynamic pixel-matrix uploads
    this.configureTexture(this.dotMatrixTexture, aniso, false);

    this.trophyCanvas = document.createElement("canvas");
    this.trophyCanvas.width = 512;
    this.trophyCanvas.height = 712;
    this.trophyTexture = new THREE.CanvasTexture(this.trophyCanvas);
    this.configureTexture(this.trophyTexture, aniso, true);

    this.renderPosterLeft();
    this.renderPosterRight();
    this.renderTrophyFace();
    this.renderDotMatrix("clock", 0, 0.35, false, true);

    const fontsAlreadyLoaded =
      typeof document !== "undefined" && document.fonts?.status === "loaded";

    if (
      !fontsAlreadyLoaded &&
      typeof document !== "undefined" &&
      document.fonts?.ready
    ) {
      document.fonts.ready.then(() => {
        if (this.disposed) return;
        this.resolveCssFonts();
        this.renderPosterLeft();
        this.renderPosterRight();
        this.renderTrophyFace();
        onFontsReady?.();
      });
    }
  }

  private resolveCssFonts() {
    if (typeof window === "undefined") return;
    const style = getComputedStyle(document.documentElement);
    const space = style.getPropertyValue("--font-space").trim();
    const mono = style.getPropertyValue("--font-mono").trim();
    if (space) this.displayFont = `${space}, 'Segoe UI', sans-serif`;
    if (mono) this.monoFont = `${mono}, Consolas, ui-monospace, monospace`;
  }

  private configureTexture(
    tex: THREE.CanvasTexture,
    anisotropy: number,
    mipmaps: boolean
  ) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    tex.anisotropy = anisotropy;
    tex.generateMipmaps = mipmaps;
    tex.minFilter = mipmaps
      ? THREE.LinearMipmapLinearFilter
      : THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
  }

  private bakeUnlitMatrixGrid() {
    const ctx = this.unlitMatrixCanvas.getContext("2d");
    if (!ctx) return;
    const W = this.unlitMatrixCanvas.width;
    const H = this.unlitMatrixCanvas.height;
    const cols = 64;
    const rows = 26;
    const cellW = W / cols;
    const cellH = H / rows;
    const rad = Math.min(cellW, cellH) * 0.28;

    ctx.fillStyle = "#05070A";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255, 255, 255, 0.036)";
    ctx.beginPath();
    for (let r = 0; r < rows; r++) {
      const cy = (r + 0.5) * cellH;
      for (let c = 0; c < cols; c++) {
        const cx = (c + 0.5) * cellW;
        ctx.moveTo(cx + rad, cy);
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }

  /** Left Wall Frame: Architectural AI Agent & PhoBERT System Blueprint */
  renderPosterLeft() {
    const ctx = this.posterLeftCanvas.getContext("2d");
    if (!ctx) return;
    const W = this.posterLeftCanvas.width;
    const H = this.posterLeftCanvas.height;

    // Deep slate-blueprint matte paper background
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#0C1826");
    bg.addColorStop(0.55, "#08111C");
    bg.addColorStop(1, "#0B1624");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle engineering grid lines
    ctx.strokeStyle = "rgba(56, 189, 248, 0.085)";
    ctx.lineWidth = 1;
    for (let x = 48; x < W; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 36);
      ctx.lineTo(x, H - 36);
      ctx.stroke();
    }
    for (let y = 48; y < H; y += 48) {
      ctx.beginPath();
      ctx.moveTo(36, y);
      ctx.lineTo(W - 36, y);
      ctx.stroke();
    }

    // Technical double border + corner crosshairs
    ctx.strokeStyle = "rgba(56, 189, 248, 0.42)";
    ctx.lineWidth = 2;
    ctx.strokeRect(34, 34, W - 68, H - 68);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 1;
    ctx.strokeRect(46, 46, W - 92, H - 92);

    // Header technical block
    ctx.fillStyle = "#38BDF8";
    ctx.font = `600 18px ${this.monoFont}`;
    ctx.fillText("SHEET 01 // APPLIED AI ARCHITECTURE", 72, 92);

    ctx.fillStyle = "#F4F7FB";
    ctx.font = `700 44px ${this.displayFont}`;
    ctx.fillText("AGENT & NLP", 72, 148);
    ctx.fillStyle = "#10B981";
    ctx.fillText("BLUEPRINT", 72, 196);

    ctx.strokeStyle = "rgba(16, 185, 129, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(72, 224);
    ctx.lineTo(W - 72, 224);
    ctx.stroke();

    // Central schematic orbital & node diagram
    const cx = W * 0.5;
    const cy = 500;

    // Concentric dashed blueprint rings
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 220, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(16, 185, 129, 0.30)";
    ctx.beginPath();
    ctx.arc(cx, cy, 138, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Connection spokes
    const nodes: { x: number; y: number; code: string; title: string; color: string }[] = [
      { x: cx, y: 295, code: "IN", title: "PROMPT + CONTEXT", color: "#38BDF8" },
      { x: 185, y: 498, code: "T1", title: "7 SSE TOOLS", color: "#10B981" },
      { x: 583, y: 498, code: "T2", title: "PHOBERT NLP", color: "#38BDF8" },
      { x: cx, y: 705, code: "OUT", title: "AUDIT + GUARD", color: "#F59E0B" },
    ];

    ctx.strokeStyle = "rgba(148, 163, 184, 0.42)";
    ctx.lineWidth = 2.5;
    for (const n of nodes) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(n.x, n.y);
      ctx.stroke();
    }

    // Core reasoning octagon/box
    drawRoundedRect(ctx, cx - 96, cy - 58, 192, 116, 18);
    ctx.fillStyle = "rgba(16, 185, 129, 0.14)";
    ctx.fill();
    ctx.strokeStyle = "#10B981";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = "#E2FCEF";
    ctx.font = `700 24px ${this.displayFont}`;
    ctx.textAlign = "center";
    ctx.fillText("VERTEX AI", cx, cy - 8);
    ctx.fillStyle = "#6EE7B7";
    ctx.font = `600 16px ${this.monoFont}`;
    ctx.fillText("AGENT CORE", cx, cy + 22);

    // Outer schematic nodes
    for (const n of nodes) {
      drawRoundedRect(ctx, n.x - 86, n.y - 34, 172, 68, 12);
      ctx.fillStyle = "#08121E";
      ctx.fill();
      ctx.strokeStyle = n.color;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = n.color;
      ctx.font = `700 15px ${this.monoFont}`;
      ctx.fillText(n.code, n.x, n.y - 6);
      ctx.fillStyle = "#E2E8F0";
      ctx.font = `600 14px ${this.monoFont}`;
      ctx.fillText(n.title, n.x, n.y + 18);
    }

    // Bottom technical specification table
    ctx.textAlign = "left";
    ctx.strokeStyle = "rgba(56, 189, 248, 0.30)";
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, 72, 804, W - 144, 168, 12);
    ctx.fillStyle = "rgba(6, 12, 20, 0.72)";
    ctx.fill();
    ctx.stroke();

    const rows = [
      ["BENCHMARK", "PHOBERT vs TF-IDF / SENTIWORDNET"],
      ["CONFERENCE", "AIIA 2026 · VIETNAM NLP TRACK"],
      ["RUNTIME", ".NET 10 · PYTHON · POSTGRESQL"],
      ["AUTHOR", "TONG THANH DAT · SGU IT 2027"],
    ];
    rows.forEach(([k, v], i) => {
      const ry = 842 + i * 34;
      ctx.fillStyle = "#38BDF8";
      ctx.font = `600 14px ${this.monoFont}`;
      ctx.fillText(k, 94, ry);
      ctx.fillStyle = "#E2E8F0";
      ctx.font = `600 15px ${this.monoFont}`;
      ctx.fillText(v, 242, ry);
    });

    this.posterLeftTexture.needsUpdate = true;
  }

  /** Right Wall Frame: Swiss Exhibition Print (Top 25 VHE 2026 & WorldQuant Alpha) */
  renderPosterRight() {
    const ctx = this.posterRightCanvas.getContext("2d");
    if (!ctx) return;
    const W = this.posterRightCanvas.width;
    const H = this.posterRightCanvas.height;

    // Warm obsidian-charcoal archival art stock
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#15171D");
    bg.addColorStop(0.6, "#0E1117");
    bg.addColorStop(1, "#12151C");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle warm radial gallery glow top-center
    const glow = ctx.createRadialGradient(W * 0.5, 220, 20, W * 0.5, 320, 440);
    glow.addColorStop(0, "rgba(245, 158, 11, 0.16)");
    glow.addColorStop(0.6, "rgba(16, 185, 129, 0.06)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Minimalist Swiss hairline framing
    ctx.strokeStyle = "rgba(234, 179, 8, 0.42)";
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, W - 72, H - 72);

    ctx.fillStyle = "#F59E0B";
    ctx.font = `600 18px ${this.monoFont}`;
    ctx.fillText("EDITION 2026 // HO CHI MINH CITY", 74, 92);

    // Bold Swiss exhibition typography
    ctx.fillStyle = "#F8FAFC";
    ctx.font = `800 84px ${this.displayFont}`;
    ctx.fillText("TOP 25", 70, 198);

    ctx.fillStyle = "#F59E0B";
    ctx.font = `700 32px ${this.displayFont}`;
    ctx.fillText("VHE STARTUP CHALLENGE", 74, 248);

    ctx.fillStyle = "#94A3B8";
    ctx.font = `500 20px ${this.monoFont}`;
    ctx.fillText("AO DAI NHA UYEN · VERTEX AI", 74, 286);

    // Mid-poster geometric Quant Alpha curve card
    drawRoundedRect(ctx, 74, 344, W - 148, 340, 18);
    ctx.fillStyle = "#080C12";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Subtle horizontal grid inside chart
    ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1;
    for (let gy = 404; gy <= 630; gy += 56) {
      ctx.beginPath();
      ctx.moveTo(100, gy);
      ctx.lineTo(W - 100, gy);
      ctx.stroke();
    }

    ctx.fillStyle = "#10B981";
    ctx.font = `600 16px ${this.monoFont}`;
    ctx.fillText("WORLDQUANT BRAIN // ALPHA SIGNAL", 104, 386);

    // Stylized rising alpha equity curve
    const pts: [number, number][] = [
      [108, 620],
      [164, 602],
      [212, 614],
      [268, 566],
      [322, 576],
      [378, 520],
      [434, 534],
      [492, 476],
      [548, 488],
      [604, 434],
      [656, 412],
    ];

    // Gradient fill under curve
    const areaGrad = ctx.createLinearGradient(0, 410, 0, 650);
    areaGrad.addColorStop(0, "rgba(16, 185, 129, 0.34)");
    areaGrad.addColorStop(1, "rgba(16, 185, 129, 0.0)");
    ctx.beginPath();
    ctx.moveTo(pts[0][0], 650);
    for (const [px, py] of pts) ctx.lineTo(px, py);
    ctx.lineTo(pts[pts.length - 1][0], 650);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    // Crisp signal stroke
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = "#10B981";
    ctx.lineWidth = 5;
    ctx.stroke();

    // Gold milestone nodes
    for (const idx of [3, 7, 10]) {
      const [px, py] = pts[idx];
      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.fillStyle = idx === 10 ? "#F59E0B" : "#10B981";
      ctx.fill();
      ctx.strokeStyle = "#080C12";
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Bottom Swiss typographic footer badges
    ctx.fillStyle = "#F8FAFC";
    ctx.font = `700 30px ${this.displayFont}`;
    ctx.fillText("TOEIC 695 / 990", 74, 756);

    ctx.fillStyle = "#38BDF8";
    ctx.font = `600 19px ${this.monoFont}`;
    ctx.fillText("TYPED-GRAMMAR AST · GO (GIN) · REACT", 74, 796);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(74, 846);
    ctx.lineTo(W - 74, 846);
    ctx.stroke();

    ctx.fillStyle = "#94A3B8";
    ctx.font = `600 17px ${this.monoFont}`;
    ctx.fillText("10.7769° N   106.7009° E", 74, 896);
    ctx.fillStyle = "#E2E8F0";
    ctx.font = `700 22px ${this.displayFont}`;
    ctx.fillText("TONG THANH DAT · STUDIO ARCHIVE", 74, 944);

    this.posterRightTexture.needsUpdate = true;
  }

  /** Shelf Award Prism: 2x High-DPI Laser-Etched Gold-Foil Top 25 VHE 2026 Engraving */
  renderTrophyFace() {
    const ctx = this.trophyCanvas.getContext("2d");
    if (!ctx) return;
    const W = 256;
    const H = 356;

    ctx.save();
    ctx.setTransform(2, 0, 0, 2, 0, 0);

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#121720");
    bg.addColorStop(0.5, "#0B0F16");
    bg.addColorStop(1, "#161922");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle glass specular diagonal sheen
    const sheen = ctx.createLinearGradient(0, 0, W, H * 0.7);
    sheen.addColorStop(0, "rgba(255, 255, 255, 0.10)");
    sheen.addColorStop(0.45, "rgba(255, 255, 255, 0.0)");
    sheen.addColorStop(1, "rgba(245, 158, 11, 0.08)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, W, H);

    // Etched gold border
    ctx.strokeStyle = "rgba(234, 179, 8, 0.55)";
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, W - 28, H - 28);

    // Geometric emblem diamond
    const cx = W * 0.5;
    ctx.strokeStyle = "#F59E0B";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, 44);
    ctx.lineTo(cx + 28, 76);
    ctx.lineTo(cx, 108);
    ctx.lineTo(cx - 28, 76);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = "rgba(245, 158, 11, 0.22)";
    ctx.fill();

    ctx.textAlign = "center";
    ctx.fillStyle = "#FBBF24";
    ctx.font = `700 16px ${this.monoFont}`;
    ctx.fillText("VHE 2026", cx, 146);

    ctx.fillStyle = "#F8FAFC";
    ctx.font = `800 50px ${this.displayFont}`;
    ctx.fillText("TOP 25", cx, 206);

    ctx.strokeStyle = "rgba(251, 191, 36, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(46, 232);
    ctx.lineTo(W - 46, 232);
    ctx.stroke();

    ctx.fillStyle = "#10B981";
    ctx.font = `700 16px ${this.monoFont}`;
    ctx.fillText("VERTEX AI", cx, 266);

    ctx.fillStyle = "#CBD5E1";
    ctx.font = `600 13px ${this.monoFont}`;
    ctx.fillText("STARTUP AWARD", cx, 294);

    ctx.restore();
    this.trophyTexture.needsUpdate = true;
  }

  /**
   * Renders one crisp 64x26 LED diode matrix frame onto the center shelf display.
   * Uses a pre-baked unlit grid canvas + color-batched fills (~5 draw calls vs 1,664)
   * and skips redundant clock uploads when the visible diode state has not changed.
   */
  renderDotMatrix(
    mode: DotMatrixMode,
    timeSec: number,
    audioEnergy: number,
    overclocked: boolean,
    force = false
  ): boolean {
    const ctx = this.dotMatrixCanvas.getContext("2d");
    if (!ctx) return false;

    const cols = 64;
    const rows = 26;
    const W = this.dotMatrixCanvas.width;
    const H = this.dotMatrixCanvas.height;
    const cellW = W / cols;
    const cellH = H / rows;

    let clockParts: { hh: string; mm: string; ss: number } | null = null;
    if (mode === "clock") {
      clockParts = getSaigonTimeParts();
      const colonVisible = Math.floor(timeSec * 2) % 2 === 0;
      const key = `clock:${clockParts.hh}:${clockParts.mm}:${clockParts.ss}:${colonVisible ? 1 : 0}:${overclocked ? 1 : 0}`;
      if (!force && key === this.lastDotMatrixKey) {
        return false;
      }
      this.lastDotMatrixKey = key;
    } else {
      this.lastDotMatrixKey = "";
    }

    const grid = this.matrixGrid;
    grid.fill(null);

    const setPx = (x: number, y: number, color: string) => {
      const ix = Math.round(x);
      const iy = Math.round(y);
      if (ix < 0 || ix >= cols || iy < 0 || iy >= rows) return;
      grid[iy * cols + ix] = color;
    };

    const drawText = (
      text: string,
      startX: number,
      startY: number,
      color: string,
      scale = 1
    ) => {
      let cx = startX;
      const upper = text.toUpperCase();
      for (const ch of upper) {
        if (ch === " ") {
          cx += 3 * scale;
          continue;
        }
        if (ch === ".") {
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              setPx(cx + sx, startY + 6 * scale + sy, color);
            }
          }
          cx += 2 * scale;
          continue;
        }
        if (ch === ":") {
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              setPx(cx + sx, startY + 2 * scale + sy, color);
              setPx(cx + sx, startY + 5 * scale + sy, color);
            }
          }
          cx += 3 * scale;
          continue;
        }
        const glyph = PIXEL_FONT_5X7[ch] ?? PIXEL_FONT_5X7[" "];
        for (let r = 0; r < glyph.length; r++) {
          for (let c = 0; c < glyph[r].length; c++) {
            if (glyph[r][c] === "1") {
              for (let sy = 0; sy < scale; sy++) {
                for (let sx = 0; sx < scale; sx++) {
                  setPx(cx + c * scale + sx, startY + r * scale + sy, color);
                }
              }
            }
          }
        }
        cx += 6 * scale;
      }
    };

    if (mode === "clock" && clockParts) {
      const { hh, mm, ss } = clockParts;
      const colonVisible = Math.floor(timeSec * 2) % 2 === 0;
      const primaryCol = overclocked ? "#38BDF8" : "#FBBF24";
      const accentCol = overclocked ? "#F59E0B" : "#10B981";

      drawText(hh, 6, 3, primaryCol, 2);
      if (colonVisible) {
        drawText(":", 31, 3, accentCol, 2);
      }
      drawText(mm, 37, 3, primaryCol, 2);

      drawText("SGN", 5, 18, accentCol, 1);
      const filledDots = Math.max(1, Math.round((ss / 59) * 34));
      for (let i = 0; i < 34; i++) {
        const col = i < filledDots ? accentCol : "#17212B";
        setPx(26 + i, 21, col);
        setPx(26 + i, 22, col);
      }
    } else if (mode === "alpha") {
      const val = (2.4 + Math.sin(timeSec * 0.7) * 0.42).toFixed(2);
      drawText(`ALPHA +${val}`, 3, 2, "#10B981", 1);

      // Animated candlestick / equity sparkline with subtle emerald area fill for balanced shelf glow
      for (let x = 2; x < cols - 2; x++) {
        const phase = x * 0.24 - timeSec * 1.4;
        const trend = (x / cols) * 5.2;
        const wave = Math.sin(phase) * 2.5 + Math.cos(phase * 0.45) * 1.7;
        const py = Math.max(11, Math.min(22, Math.round(21 - trend - wave)));
        setPx(x, py, x > cols - 10 ? "#FBBF24" : "#38BDF8");
        if (py + 1 <= 24) {
          setPx(x, py + 1, "#10B981");
        }
        for (let fy = py + 2; fy <= 24; fy++) {
          setPx(x, fy, "#0B3D2E");
        }
      }
    } else if (mode === "equalizer") {
      drawText(
        audioEnergy > 0.2 ? "LO-FI LIVE" : "STUDIO EQ",
        4,
        2,
        "#38BDF8",
        1
      );
      const bars = 15;
      for (let b = 0; b < bars; b++) {
        const baseEnergy = Math.max(0.28, audioEnergy);
        const hNorm =
          0.22 +
          0.78 *
            baseEnergy *
            (0.5 +
              0.5 *
                Math.sin(timeSec * (4.2 + (b % 4) * 1.1) + b * 0.78) *
                Math.cos(timeSec * 2.1 + b * 0.4));
        const barH = Math.max(2, Math.min(13, Math.round(hNorm * 13)));
        const bx = 3 + b * 4;
        for (let y = 0; y < barH; y++) {
          const py = 24 - y;
          const col = y >= 10 ? "#F59E0B" : y >= 6 ? "#38BDF8" : "#10B981";
          setPx(bx, py, col);
          setPx(bx + 1, py, col);
          setPx(bx + 2, py, col);
        }
      }
    } else {
      const blink = Math.floor(timeSec * 1.5) % 6 === 0;
      const steamShift = Math.floor(timeSec * 3) % 2;

      for (let x = 5; x <= 18; x++) {
        setPx(x, 6, "#38BDF8");
        setPx(x, 18, "#38BDF8");
      }
      for (let y = 6; y <= 18; y++) {
        setPx(5, y, "#38BDF8");
        setPx(18, y, "#38BDF8");
      }
      setPx(11, 4, "#FBBF24");
      setPx(12, 4, "#FBBF24");
      setPx(11, 5, "#38BDF8");
      if (!blink) {
        setPx(8, 11, "#10B981");
        setPx(9, 11, "#10B981");
        setPx(8, 12, "#10B981");
        setPx(9, 12, "#10B981");
        setPx(14, 11, "#10B981");
        setPx(15, 11, "#10B981");
        setPx(14, 12, "#10B981");
        setPx(15, 12, "#10B981");
      } else {
        setPx(8, 12, "#10B981");
        setPx(9, 12, "#10B981");
        setPx(14, 12, "#10B981");
        setPx(15, 12, "#10B981");
      }
      setPx(10, 15, "#FBBF24");
      setPx(11, 16, "#FBBF24");
      setPx(12, 16, "#FBBF24");
      setPx(13, 15, "#FBBF24");

      for (let x = 53; x <= 58; x++) {
        for (let y = 14; y <= 19; y++) {
          setPx(x, y, "#F59E0B");
        }
      }
      setPx(59, 15, "#F59E0B");
      setPx(59, 16, "#F59E0B");
      setPx(59, 17, "#F59E0B");
      setPx(55 + steamShift, 11, "#94A3B8");
      setPx(56 - steamShift, 9, "#94A3B8");

      drawText("AI", 24, 5, "#10B981", 1);
      drawText("DEV", 24, 14, "#F8FAFC", 1);
    }

    // 1 drawImage for entire unlit diode grid + preallocated color-batched fills for lit diodes
    ctx.drawImage(this.unlitMatrixCanvas, 0, 0);
    for (const coords of this.colorBuckets.values()) {
      coords.length = 0;
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lit = grid[r * cols + c];
        if (!lit) continue;
        let coords = this.colorBuckets.get(lit);
        if (!coords) {
          coords = [];
          this.colorBuckets.set(lit, coords);
        }
        coords.push((c + 0.5) * cellW, (r + 0.5) * cellH);
      }
    }

    const rad = Math.min(cellW, cellH) * 0.41;
    for (const [color, coords] of this.colorBuckets) {
      if (coords.length === 0) continue;
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < coords.length; i += 2) {
        const cx = coords[i];
        const cy = coords[i + 1];
        ctx.moveTo(cx + rad, cy);
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    this.dotMatrixTexture.needsUpdate = true;
    return true;
  }

  dispose() {
    this.disposed = true;
    this.posterLeftTexture.dispose();
    this.posterRightTexture.dispose();
    this.dotMatrixTexture.dispose();
    this.trophyTexture.dispose();
  }
}
