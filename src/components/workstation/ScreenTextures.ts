import * as THREE from "three";
import {
  WORK_EXPERIENCE_ENTRIES,
  type ProjectFilterTab,
} from "@/data/portfolio";
import {
  PROJECT_SCREEN_META,
  getFilteredProjectMeta,
} from "@/data/workstationConfig";

export type CenterScreenMode = "intro" | "projects" | "contact";
export type LeftScreenMode = "overview" | "experience";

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

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  opts: {
    fill: string;
    stroke?: string;
    textColor: string;
    font: string;
  }
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, h * 0.5);
  ctx.fillStyle = opts.fill;
  ctx.fill();
  if (opts.stroke) {
    ctx.strokeStyle = opts.stroke;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.fillStyle = opts.textColor;
  ctx.font = opts.font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w * 0.5, y + h * 0.52, w - 24);
  ctx.restore();
}

function drawWrappedLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): number {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  let overflowed = false;

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (lines.length < maxLines - 1) {
      if (current) lines.push(current);
      current = word;
    } else {
      overflowed = true;
      break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (overflowed && lines.length > 0) {
    let last = lines[lines.length - 1];
    while (last.length > 4 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1).trimEnd();
    }
    lines[lines.length - 1] = `${last}…`;
  }

  lines.forEach((line, idx) => {
    ctx.fillText(line, x, y + idx * lineHeight);
  });

  return lines.length;
}

/**
 * High-DPI CanvasTexture renderer suite driving all 3 physical workstation monitors.
 * Resolves live Next.js CSS font variables (`--font-space`, `--font-mono`), re-renders
 * cleanly after `document.fonts.ready`, and sets `flipY = false` for glTF UV alignment.
 */
export class WorkstationScreenTextures {
  readonly leftTexture: THREE.CanvasTexture;
  readonly centerIntroTexture: THREE.CanvasTexture;
  readonly centerProjectsTexture: THREE.CanvasTexture;
  readonly centerContactTexture: THREE.CanvasTexture;
  readonly rightTexture: THREE.CanvasTexture;

  private readonly leftCanvas: HTMLCanvasElement;
  private readonly centerIntroCanvas: HTMLCanvasElement;
  private readonly centerProjectsCanvas: HTMLCanvasElement;
  private readonly centerContactCanvas: HTMLCanvasElement;
  private readonly rightCanvas: HTMLCanvasElement;

  private displayFont = "'Segoe UI', sans-serif";
  private monoFont = "Consolas, ui-monospace, monospace";
  private lastProjectIndex = 0;
  private lastProjectFilter: ProjectFilterTab = "Featured";
  private leftRendered = false;
  private centerIntroRendered = false;
  private centerContactRendered = false;
  private lastProjectKey = "";
  private rightRendered = false;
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

    this.leftCanvas = document.createElement("canvas");
    this.leftCanvas.width = 768;
    this.leftCanvas.height = 1360;
    this.leftTexture = new THREE.CanvasTexture(this.leftCanvas);
    this.configureTexture(this.leftTexture, aniso);

    this.centerIntroCanvas = document.createElement("canvas");
    this.centerIntroCanvas.width = 1600;
    this.centerIntroCanvas.height = 900;
    this.centerIntroTexture = new THREE.CanvasTexture(this.centerIntroCanvas);
    this.configureTexture(this.centerIntroTexture, aniso);

    this.centerProjectsCanvas = document.createElement("canvas");
    this.centerProjectsCanvas.width = 1600;
    this.centerProjectsCanvas.height = 900;
    this.centerProjectsTexture = new THREE.CanvasTexture(
      this.centerProjectsCanvas
    );
    this.configureTexture(this.centerProjectsTexture, aniso);

    this.centerContactCanvas = document.createElement("canvas");
    this.centerContactCanvas.width = 1600;
    this.centerContactCanvas.height = 900;
    this.centerContactTexture = new THREE.CanvasTexture(
      this.centerContactCanvas
    );
    this.configureTexture(this.centerContactTexture, aniso);

    this.rightCanvas = document.createElement("canvas");
    this.rightCanvas.width = 1440;
    this.rightCanvas.height = 810;
    this.rightTexture = new THREE.CanvasTexture(this.rightCanvas);
    this.configureTexture(this.rightTexture, aniso);

    // Paint only visible Beat 01 screens synchronously; Projects & Contact bake lazily/on idle
    this.renderLeft();
    this.renderCenterIntro();
    this.renderRight();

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
        this.leftRendered = false;
        this.centerIntroRendered = false;
        this.rightRendered = false;
        this.renderLeft();
        this.renderCenterIntro();
        this.renderRight();
        if (this.lastProjectKey) {
          this.lastProjectKey = "";
          this.renderCenterProjects(
            this.lastProjectIndex,
            this.lastProjectFilter
          );
        }
        if (this.centerContactRendered) {
          this.centerContactRendered = false;
          this.renderCenterContact();
        }
        onFontsReady?.();
      });
    }
  }

  /** Pre-bake off-beat center screens during idle so chapter transitions remain zero-draw. */
  bakeDeferredScreens(): THREE.CanvasTexture[] {
    if (this.disposed) return [];
    this.renderCenterProjects(this.lastProjectIndex, this.lastProjectFilter);
    this.renderCenterContact();
    return [this.centerProjectsTexture, this.centerContactTexture];
  }

  getImmediateTextures(): THREE.CanvasTexture[] {
    return [this.leftTexture, this.centerIntroTexture, this.rightTexture];
  }

  /** Backward-compatible alias for the initial Center monitor texture. */
  get centerTexture(): THREE.CanvasTexture {
    return this.centerIntroTexture;
  }

  getAllTextures(): THREE.CanvasTexture[] {
    return [
      this.leftTexture,
      this.centerIntroTexture,
      this.centerProjectsTexture,
      this.centerContactTexture,
      this.rightTexture,
    ];
  }

  markAllNeedsUpdate() {
    this.leftTexture.needsUpdate = true;
    this.centerIntroTexture.needsUpdate = true;
    this.centerProjectsTexture.needsUpdate = true;
    this.centerContactTexture.needsUpdate = true;
    this.rightTexture.needsUpdate = true;
  }

  private resolveCssFonts() {
    if (typeof window === "undefined") return;
    const style = getComputedStyle(document.documentElement);
    const space = style.getPropertyValue("--font-space").trim();
    const mono = style.getPropertyValue("--font-mono").trim();
    if (space) this.displayFont = `${space}, 'Segoe UI', sans-serif`;
    if (mono) this.monoFont = `${mono}, Consolas, ui-monospace, monospace`;
  }

  private configureTexture(tex: THREE.CanvasTexture, anisotropy: number) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    tex.anisotropy = anisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
  }

  /** Left 24" Portrait Monitor: Vertical Work Experience Timeline (pre-rendered once for zero mid-scroll stalls) */
  renderLeft() {
    if (this.leftRendered) return;
    this.leftRendered = true;

    const ctx = this.leftCanvas.getContext("2d");
    if (!ctx) return;
    const W = this.leftCanvas.width;
    const H = this.leftCanvas.height;

    ctx.fillStyle = "#080C11";
    ctx.fillRect(0, 0, W, H);

    const aura = ctx.createRadialGradient(
      W * 0.35,
      H * 0.14,
      10,
      W * 0.35,
      H * 0.14,
      W * 0.85
    );
    aura.addColorStop(0, "rgba(16, 185, 129, 0.10)");
    aura.addColorStop(1, "rgba(8, 12, 17, 0)");
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, W - 36, H - 36);

    ctx.fillStyle = "#5EEAD4";
    ctx.font = `700 32px ${this.monoFont}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("WORK EXPERIENCE", 48, 52);

    ctx.fillStyle = "#94A3B8";
    ctx.font = `600 22px ${this.monoFont}`;
    ctx.fillText("INDUSTRY TIMELINE  ·  2026", 48, 96);

    // Vertical glowing timeline rail
    ctx.strokeStyle = "rgba(16, 185, 129, 0.38)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(74, 188);
    ctx.lineTo(74, 1230);
    ctx.stroke();

    const accents = ["#10B981", "#38BDF8", "#34D399"];
    const shortOrgs = [
      "WORLDQUANT BRAIN",
      "CHO LON PUBLIC SERVICE",
      "TECHVANGUARD",
    ];
    const shortPeriods = [
      "JUN 2026 – PRESENT",
      "JUN – OCT 2026",
      "MAR – JUN 2026",
    ];

    WORK_EXPERIENCE_ENTRIES.forEach((entry, idx) => {
      const cardY = 166 + idx * 378;
      const cardX = 112;
      const cardW = W - cardX - 44;
      const cardH = 342;
      const accent = accents[idx % accents.length];

      // Node dot on vertical timeline
      ctx.save();
      ctx.beginPath();
      ctx.arc(74, cardY + 52, 12, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 18;
      ctx.fill();
      ctx.restore();

      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 22);
      ctx.fillStyle = "rgba(14, 21, 32, 0.88)";
      ctx.fill();
      ctx.strokeStyle = `${accent}55`;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Period badge
      ctx.fillStyle = accent;
      ctx.font = `700 23px ${this.monoFont}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(shortPeriods[idx] ?? entry.period.toUpperCase(), cardX + 28, cardY + 26);

      // Organization
      ctx.fillStyle = "#F8FAFC";
      ctx.font = `800 35px ${this.displayFont}`;
      ctx.fillText(
        shortOrgs[idx] ?? entry.organization.toUpperCase(),
        cardX + 28,
        cardY + 66,
        cardW - 56
      );

      // Role
      ctx.fillStyle = "#BAE6FD";
      ctx.font = `600 25px ${this.displayFont}`;
      ctx.fillText(entry.role, cardX + 28, cardY + 116, cardW - 56);

      // Concise scope lines
      ctx.fillStyle = "#CBD5E1";
      ctx.font = `500 22px ${this.displayFont}`;
      drawWrappedLines(
        ctx,
        entry.summary,
        cardX + 28,
        cardY + 162,
        cardW - 56,
        30,
        3
      );

      // Authentic tech tags (no fake % bars)
      const tags = entry.stackTags.slice(0, 3);
      const tagGap = 12;
      const tagW = (cardW - 56 - tagGap * (tags.length - 1)) / tags.length;
      tags.forEach((tag, ti) => {
        drawPill(
          ctx,
          cardX + 28 + ti * (tagW + tagGap),
          cardY + cardH - 64,
          tagW,
          42,
          tag.toUpperCase(),
          {
            fill: "rgba(15, 23, 34, 0.95)",
            stroke: "rgba(148, 163, 184, 0.28)",
            textColor: "#E2E8F0",
            font: `600 18px ${this.monoFont}`,
          }
        );
      });
    });

    this.leftTexture.needsUpdate = true;
  }

  private paintCenterBackdrop(ctx: CanvasRenderingContext2D, W: number, H: number) {
    ctx.fillStyle = "#080C11";
    ctx.fillRect(0, 0, W, H);

    const bgGrad = ctx.createRadialGradient(
      W * 0.5,
      H * 0.42,
      40,
      W * 0.5,
      H * 0.45,
      W * 0.68
    );
    bgGrad.addColorStop(0, "rgba(16, 185, 129, 0.11)");
    bgGrad.addColorStop(0.5, "rgba(56, 189, 248, 0.045)");
    bgGrad.addColorStop(1, "rgba(8, 12, 17, 0)");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);
  }

  /** Returns the pre-baked Center monitor CanvasTexture for zero-upload scroll transitions. */
  getCenterTexture(
    mode: CenterScreenMode,
    activeProjectIndex: number,
    projectFilter: ProjectFilterTab = "Featured"
  ): THREE.CanvasTexture {
    if (mode === "intro") {
      this.renderCenterIntro();
      return this.centerIntroTexture;
    }
    if (mode === "projects") {
      this.renderCenterProjects(activeProjectIndex, projectFilter);
      return this.centerProjectsTexture;
    }
    this.renderCenterContact();
    return this.centerContactTexture;
  }

  /** Center 32" Main Monitor — Intro Hero Screen (baked once) */
  renderCenterIntro() {
    if (this.centerIntroRendered) return;
    this.centerIntroRendered = true;

    const ctx = this.centerIntroCanvas.getContext("2d");
    if (!ctx) return;
    const W = this.centerIntroCanvas.width;
    const H = this.centerIntroCanvas.height;
    this.paintCenterBackdrop(ctx, W, H);

    {
      // Clean, commanding Name + Role hero screen (zero charts, zero repeated copy)
      drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 26);
      ctx.fillStyle = "rgba(10, 15, 23, 0.78)";
      ctx.fill();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.18)";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.arc(86, 86, 8, 0, Math.PI * 2);
      ctx.fillStyle = "#10B981";
      ctx.shadowColor = "#10B981";
      ctx.shadowBlur = 16;
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = "#94A3B8";
      ctx.font = `600 24px ${this.monoFont}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("SAIGON UNIVERSITY · CLASS OF 2027", 112, 86);

      ctx.textAlign = "right";
      ctx.fillStyle = "#6EE7B7";
      ctx.fillText("HO CHI MINH CITY, VIETNAM", W - 78, 86);

      ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(36, 134);
      ctx.lineTo(W - 36, 134);
      ctx.stroke();

      // Career-stage eyebrow
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#34D399";
      ctx.font = `700 29px ${this.monoFont}`;
      ctx.fillText("OPEN TO AI AGENT & FULL-STACK ROLES", W * 0.5, 266);

      // Massive, unmistakable Full Name
      ctx.fillStyle = "#F8FAFC";
      ctx.font = `800 138px ${this.displayFont}`;
      ctx.fillText("TONG THANH DAT", W * 0.5, 412, W - 150);

      // Gradient accent rule
      const ruleW = 320;
      const ruleGrad = ctx.createLinearGradient(
        W * 0.5 - ruleW * 0.5,
        0,
        W * 0.5 + ruleW * 0.5,
        0
      );
      ruleGrad.addColorStop(0, "#10B981");
      ruleGrad.addColorStop(1, "#38BDF8");
      drawRoundedRect(ctx, W * 0.5 - ruleW * 0.5, 506, ruleW, 6, 3);
      ctx.fillStyle = ruleGrad;
      ctx.fill();

      // Prominent Role Title
      ctx.fillStyle = "#E2E8F0";
      ctx.font = `700 60px ${this.displayFont}`;
      ctx.fillText("AI AGENT & FULL-STACK ENGINEER", W * 0.5, 594, W - 180);

      // 3 crisp focus badges
      const pillY = 706;
      const pillH = 68;
      drawPill(ctx, W * 0.5 - 520, pillY, 310, pillH, "AI AGENT SYSTEMS", {
        fill: "#10B981",
        textColor: "#04140D",
        font: `800 26px ${this.monoFont}`,
      });
      drawPill(
        ctx,
        W * 0.5 - 182,
        pillY,
        364,
        pillH,
        "FULL-STACK .NET / REACT",
        {
          fill: "rgba(15, 23, 34, 0.92)",
          stroke: "rgba(56, 189, 248, 0.55)",
          textColor: "#E0F2FE",
          font: `700 25px ${this.monoFont}`,
        }
      );
      drawPill(ctx, W * 0.5 + 210, pillY, 310, pillH, "WORLDQUANT BRAIN", {
        fill: "rgba(15, 23, 34, 0.92)",
        stroke: "rgba(226, 232, 240, 0.35)",
        textColor: "#F1F5F9",
        font: `700 25px ${this.monoFont}`,
      });
    }
    this.centerIntroTexture.needsUpdate = true;
  }

  /** Center 32" Main Monitor — Active Filtered Project Blueprint (only redrawn on project/filter change) */
  renderCenterProjects(
    activeProjectIndex: number,
    projectFilter: ProjectFilterTab = "Featured"
  ) {
    this.lastProjectIndex = activeProjectIndex;
    this.lastProjectFilter = projectFilter;
    const key = `${activeProjectIndex}:${projectFilter}`;
    if (key === this.lastProjectKey) return;
    this.lastProjectKey = key;

    const ctx = this.centerProjectsCanvas.getContext("2d");
    if (!ctx) return;
    const W = this.centerProjectsCanvas.width;
    const H = this.centerProjectsCanvas.height;
    this.paintCenterBackdrop(ctx, W, H);

    {
      // Large-format diegetic Project Poster designed for crisp legibility at ~40% split-stage width
      const pool = getFilteredProjectMeta(projectFilter);
      const effectivePool = pool.length > 0 ? pool : PROJECT_SCREEN_META;
      const posInPool = Math.max(
        0,
        effectivePool.findIndex((m) => m.index === activeProjectIndex)
      );
      const active =
        effectivePool[posInPool] ??
        PROJECT_SCREEN_META[activeProjectIndex] ??
        PROJECT_SCREEN_META[0];
      const accent = active.accentHex;

      // Dynamic radial accent aura keyed to the active project
      const posterAura = ctx.createRadialGradient(
        W * 0.72,
        H * 0.28,
        30,
        W * 0.62,
        H * 0.36,
        W * 0.65
      );
      posterAura.addColorStop(0, `${accent}2E`);
      posterAura.addColorStop(0.55, `${accent}0D`);
      posterAura.addColorStop(1, "rgba(8, 12, 17, 0)");
      ctx.fillStyle = posterAura;
      ctx.fillRect(0, 0, W, H);

      // Outer framed poster shell
      drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 28);
      ctx.fillStyle = "rgba(10, 15, 23, 0.84)";
      ctx.fill();
      ctx.strokeStyle = `${accent}55`;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Subtle architectural category schematic watermark (right-upper quadrant)
      ctx.save();
      drawRoundedRect(ctx, 38, 38, W - 76, H - 76, 26);
      ctx.clip();
      ctx.strokeStyle = `${accent}26`;
      ctx.fillStyle = `${accent}36`;
      ctx.lineWidth = 2.5;

      if (active.category === "AI & Quant") {
        // Geometric node / AST pipeline schematic
        const nodes: [number, number, number][] = [
          [1080, 240, 12],
          [1245, 195, 16],
          [1260, 325, 14],
          [1425, 255, 20],
          [1165, 430, 12],
          [1365, 435, 15],
          [1475, 385, 11],
        ];
        const edges: [number, number][] = [
          [0, 1],
          [0, 2],
          [1, 3],
          [2, 3],
          [0, 4],
          [2, 4],
          [2, 5],
          [3, 5],
          [3, 6],
          [5, 6],
        ];
        edges.forEach(([a, b]) => {
          ctx.beginPath();
          ctx.moveTo(nodes[a][0], nodes[a][1]);
          ctx.lineTo(nodes[b][0], nodes[b][1]);
          ctx.stroke();
        });
        nodes.forEach(([nx, ny, nr]) => {
          ctx.beginPath();
          ctx.arc(nx, ny, nr + 10, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(nx, ny, nr * 0.5, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (active.category === "Full-Stack") {
        // Layered 3-tier Client / API / Data schematic plates
        const baseX = 1140;
        for (let layer = 0; layer < 3; layer++) {
          const ly = 215 + layer * 96;
          drawRoundedRect(ctx, baseX + layer * 18, ly, 310, 56, 14);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(baseX + layer * 18 + 30, ly + 28, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(baseX + layer * 18 + 56, ly + 28);
          ctx.lineTo(baseX + layer * 18 + 266, ly + 28);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(baseX + 165, 271);
        ctx.lineTo(baseX + 165, 311);
        ctx.moveTo(baseX + 183, 367);
        ctx.lineTo(baseX + 183, 407);
        ctx.stroke();
      } else {
        // QA / Mobile / UX verification wireframe grid
        for (let gx = 1090; gx <= 1480; gx += 65) {
          ctx.beginPath();
          ctx.moveTo(gx, 175);
          ctx.lineTo(gx, 485);
          ctx.stroke();
        }
        for (let gy = 175; gy <= 485; gy += 62) {
          ctx.beginPath();
          ctx.moveTo(1090, gy);
          ctx.lineTo(1480, gy);
          ctx.stroke();
        }
        drawRoundedRect(ctx, 1185, 215, 200, 230, 24);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = `${accent}44`;
        ctx.stroke();
      }
      ctx.restore();

      // Glowing vertical accent rail on left interior edge
      ctx.save();
      drawRoundedRect(ctx, 64, 216, 10, 326, 5);
      ctx.fillStyle = accent;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 22;
      ctx.fill();
      ctx.restore();

      // Top bar: PRJ-XX pill, category metadata, and filtered progress indicator
      drawPill(ctx, 76, 76, 198, 60, active.code, {
        fill: accent,
        textColor: "#04120D",
        font: `800 32px ${this.monoFont}`,
      });

      ctx.fillStyle = "#CBD5E1";
      ctx.font = `700 28px ${this.monoFont}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(
        `${active.category.toUpperCase()}  ·  ${projectFilter.toUpperCase()}`,
        298,
        106,
        780
      );

      // Filtered position readout (01 / 05) + progress pills
      const numStr = String(posInPool + 1).padStart(2, "0");
      const totalStr = String(effectivePool.length).padStart(2, "0");
      ctx.textAlign = "right";
      ctx.font = `800 38px ${this.monoFont}`;
      ctx.fillStyle = accent;
      ctx.fillText(numStr, W - 186, 106);
      ctx.fillStyle = "#64748B";
      ctx.fillText(`/ ${totalStr}`, W - 76, 106);

      // Subtle header divider
      ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(36, 166);
      ctx.lineTo(W - 36, 166);
      ctx.stroke();

      // Status stamp pill above display title
      const statusText = active.status.toUpperCase();
      ctx.font = `800 28px ${this.monoFont}`;
      const statusW = Math.min(540, Math.max(260, ctx.measureText(statusText).width + 64));
      drawPill(ctx, 106, 214, statusW, 56, statusText, {
        fill: `${accent}24`,
        stroke: `${accent}88`,
        textColor: "#F8FAFC",
        font: `800 26px ${this.monoFont}`,
      });

      // Massive, billboard-legible project display title
      ctx.save();
      ctx.fillStyle = "#F8FAFC";
      ctx.font = `800 102px ${this.displayFont}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
      ctx.shadowBlur = 18;
      ctx.fillText(active.shortTitle, 106, 298, W - 212);
      ctx.restore();

      // Accent gradient rule under title
      const ruleGrad = ctx.createLinearGradient(106, 0, 446, 0);
      ruleGrad.addColorStop(0, accent);
      ruleGrad.addColorStop(1, "rgba(56, 189, 248, 0.15)");
      drawRoundedRect(ctx, 106, 428, 340, 7, 3.5);
      ctx.fillStyle = ruleGrad;
      ctx.fill();

      // Core stack signature line (3 primary technologies in bold high-contrast mono)
      const stackSig = active.stackPreview
        .slice(0, 3)
        .map((s) => s.toUpperCase())
        .join("   ·   ");
      ctx.fillStyle = "#CBD5E1";
      ctx.font = `700 30px ${this.monoFont}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(stackSig, 106, 464, W - 212);

      // Compact progress dots aligned right under stack line
      const dotCount = effectivePool.length;
      const activeDotW = 44;
      const idleDotW = 14;
      const dotGap = 12;
      const totalDotsW =
        (dotCount - 1) * idleDotW + activeDotW + Math.max(0, dotCount - 1) * dotGap;
      let dx = W - 76 - totalDotsW;
      const dy = 532;
      for (let i = 0; i < dotCount; i++) {
        const isCurrent = i === posInPool;
        const dw = isCurrent ? activeDotW : idleDotW;
        ctx.save();
        drawRoundedRect(ctx, dx, dy, dw, 10, 5);
        ctx.fillStyle = isCurrent ? accent : "rgba(148, 163, 184, 0.30)";
        if (isCurrent) {
          ctx.shadowColor = accent;
          ctx.shadowBlur = 14;
        }
        ctx.fill();
        ctx.restore();
        dx += dw + dotGap;
      }

      // Period readout on left opposite progress dots
      ctx.fillStyle = "#94A3B8";
      ctx.font = `600 26px ${this.monoFont}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(active.period, 106, dy + 5, 760);

      // Bottom 3 Oversized KPI Stat Cards (crisp even at 40% screen width)
      const cardY = 594;
      const cardH = 228;
      const cardGap = 24;
      const cardsX = 76;
      const cardsTotalW = W - 152;
      const cardW = (cardsTotalW - cardGap * 2) / 3;

      const posterMetrics =
        active.metrics.length >= 3
          ? active.metrics.slice(0, 3)
          : [
              { label: "HIGHLIGHT", value: active.pills[0] },
              { label: "STACK", value: active.pills[1] },
              { label: "DELIVERY", value: active.pills[2] },
            ];

      posterMetrics.forEach((metric, mi) => {
        const cx = cardsX + mi * (cardW + cardGap);
        drawRoundedRect(ctx, cx, cardY, cardW, cardH, 22);
        const tileGrad = ctx.createLinearGradient(cx, cardY, cx, cardY + cardH);
        tileGrad.addColorStop(0, "rgba(15, 24, 36, 0.94)");
        tileGrad.addColorStop(1, "rgba(9, 14, 22, 0.96)");
        ctx.fillStyle = tileGrad;
        ctx.fill();
        ctx.strokeStyle = mi === 0 ? `${accent}77` : "rgba(148, 163, 184, 0.24)";
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Top hairline accent inside KPI card
        drawRoundedRect(ctx, cx + 28, cardY + 24, 68, 5, 2.5);
        ctx.fillStyle = mi === 0 ? accent : "rgba(148, 163, 184, 0.45)";
        ctx.fill();

        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillStyle = accent;
        ctx.font = `700 24px ${this.monoFont}`;
        ctx.fillText(
          metric.label.toUpperCase(),
          cx + 28,
          cardY + 50,
          cardW - 56
        );

        ctx.fillStyle = "#F8FAFC";
        ctx.font = `800 38px ${this.displayFont}`;
        drawWrappedLines(
          ctx,
          metric.value,
          cx + 28,
          cardY + 98,
          cardW - 56,
          46,
          2
        );
      });
    }
    this.centerProjectsTexture.needsUpdate = true;
  }

  /** Center 32" Main Monitor — Contact Status Board (baked once) */
  renderCenterContact() {
    if (this.centerContactRendered) return;
    this.centerContactRendered = true;

    const ctx = this.centerContactCanvas.getContext("2d");
    if (!ctx) return;
    const W = this.centerContactCanvas.width;
    const H = this.centerContactCanvas.height;
    this.paintCenterBackdrop(ctx, W, H);

    {
      // Scene 06 — Clean Non-Button Contact & Availability Status Display
      drawRoundedRect(ctx, 42, 38, W - 84, H - 76, 22);
      ctx.fillStyle = "rgba(10, 15, 22, 0.94)";
      ctx.fill();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.font = `700 26px ${this.monoFont}`;
      ctx.fillStyle = "#E2E8F0";
      ctx.fillText("TONG THANH DAT // ", 76, 86);
      const prefixW = ctx.measureText("TONG THANH DAT // ").width;
      ctx.fillStyle = "#34D399";
      ctx.fillText("OPEN TO ROLES", 76 + prefixW, 86);

      [0, 1, 2].forEach((di) => {
        ctx.beginPath();
        ctx.arc(W - 134 + di * 24, 86, 6, 0, Math.PI * 2);
        ctx.fillStyle = di === 2 ? "#10B981" : "rgba(148, 163, 184, 0.45)";
        ctx.fill();
      });

      ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(42, 126);
      ctx.lineTo(W - 42, 126);
      ctx.stroke();

      ctx.fillStyle = "#F8FAFC";
      ctx.font = `800 132px ${this.displayFont}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("CONTACT", W * 0.5, 324);

      drawPill(
        ctx,
        W * 0.5 - 350,
        426,
        700,
        66,
        "AI AGENT & FULL-STACK ENGINEER · HCMC",
        {
          fill: "rgba(16, 185, 129, 0.18)",
          stroke: "rgba(16, 185, 129, 0.65)",
          textColor: "#A7F3D0",
          font: `700 26px ${this.monoFont}`,
        }
      );

      // Large, diagonal-legible contact readout card (clearly informational, not fake buttons)
      drawRoundedRect(ctx, 210, 540, W - 420, 232, 20);
      ctx.fillStyle = "rgba(15, 23, 34, 0.84)";
      ctx.fill();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.18)";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = "#F8FAFC";
      ctx.font = `700 38px ${this.monoFont}`;
      ctx.fillText("tongthanhdat.work@gmail.com", W * 0.5, 610);

      ctx.fillStyle = "#7DD3FC";
      ctx.font = `600 30px ${this.monoFont}`;
      ctx.fillText("0375 718 213  ·  github.com/tongthanhdat009", W * 0.5, 678);

      ctx.fillStyle = "#94A3B8";
      ctx.font = `600 26px ${this.monoFont}`;
      ctx.fillText("linkedin.com/in/dat-jadt  ·  RESUME PDF BELOW", W * 0.5, 734);
    }

    this.centerContactTexture.needsUpdate = true;
  }

  /** Right 27" Landscape Monitor: Authentic Education, Certification & Recognition Board */
  renderRight() {
    if (this.rightRendered) return;
    this.rightRendered = true;

    const ctx = this.rightCanvas.getContext("2d");
    if (!ctx) return;
    const W = this.rightCanvas.width;
    const H = this.rightCanvas.height;

    ctx.fillStyle = "#080C11";
    ctx.fillRect(0, 0, W, H);

    const aura = ctx.createRadialGradient(
      W * 0.5,
      H * 0.42,
      30,
      W * 0.5,
      H * 0.42,
      W * 0.6
    );
    aura.addColorStop(0, "rgba(56, 189, 248, 0.09)");
    aura.addColorStop(1, "rgba(8, 12, 17, 0)");
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = `700 30px ${this.monoFont}`;
    ctx.fillStyle = "#7DD3FC";
    ctx.fillText("EDUCATION // ", 64, 68);
    const hw = ctx.measureText("EDUCATION // ").width;
    ctx.fillStyle = "#34D399";
    ctx.fillText("CREDENTIALS & AWARDS", 64 + hw, 68);

    // Left Column: Education + Activities
    const leftX = 64;
    const colGap = 32;
    const leftW = 620;
    const rightX = leftX + leftW + colGap;
    const rightW = W - rightX - 64;

    // Education Hero Card
    drawRoundedRect(ctx, leftX, 122, leftW, 386, 22);
    ctx.fillStyle = "rgba(13, 21, 32, 0.88)";
    ctx.fill();
    ctx.strokeStyle = "rgba(16, 185, 129, 0.45)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    drawPill(ctx, leftX + 34, 156, 300, 46, "OCT 2022 – EXPECTED 2027", {
      fill: "rgba(16, 185, 129, 0.16)",
      stroke: "rgba(16, 185, 129, 0.5)",
      textColor: "#6EE7B7",
      font: `700 20px ${this.monoFont}`,
    });

    ctx.fillStyle = "#F8FAFC";
    ctx.font = `800 54px ${this.displayFont}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("SAIGON", leftX + 34, 224);
    ctx.fillText("UNIVERSITY", leftX + 34, 286);

    ctx.fillStyle = "#BAE6FD";
    ctx.font = `700 30px ${this.displayFont}`;
    ctx.fillText("Information Technology", leftX + 34, 366);

    ctx.fillStyle = "#94A3B8";
    ctx.font = `600 23px ${this.monoFont}`;
    ctx.fillText("HO CHI MINH CITY, VIETNAM", leftX + 34, 418);

    // Activities Card
    drawRoundedRect(ctx, leftX, 536, leftW, 216, 22);
    ctx.fillStyle = "rgba(13, 20, 30, 0.82)";
    ctx.fill();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#7DD3FC";
    ctx.font = `700 21px ${this.monoFont}`;
    ctx.fillText("ACTIVITIES  ·  2022 – 2025", leftX + 34, 568);

    ctx.fillStyle = "#F8FAFC";
    ctx.font = `700 32px ${this.displayFont}`;
    ctx.fillText("Saigon University Esports Club", leftX + 34, 608, leftW - 68);

    ctx.fillStyle = "#CBD5E1";
    ctx.font = `500 23px ${this.displayFont}`;
    drawWrappedLines(
      ctx,
      "Managed tournament logistics with a 5-member team for campus events.",
      leftX + 34,
      658,
      leftW - 68,
      30,
      2
    );

    // Right Column: 3 Verified Credentials / Recognitions
    const badges: {
      eyebrow: string;
      title: string;
      sub: string;
      accent: string;
    }[] = [
      {
        eyebrow: "CERTIFICATION · IIG VIETNAM · 2025",
        title: "TOEIC 695 / 990",
        sub: "Listening & Reading Proficiency",
        accent: "#10B981",
      },
      {
        eyebrow: "VHE STARTUP CHALLENGE · 2026",
        title: "TOP 25 TEAM",
        sub: "Project Development · Áo Dài Nhã Uyên",
        accent: "#F59E0B",
      },
      {
        eyebrow: "ACADEMIC NLP RESEARCH · 2026",
        title: "AIIA CONFERENCE",
        sub: "PhoBERT vs TF-IDF / SentiWordNet",
        accent: "#38BDF8",
      },
    ];

    const bGap = 24;
    const bH = (630 - bGap * 2) / 3;
    badges.forEach((b, i) => {
      const by = 122 + i * (bH + bGap);
      drawRoundedRect(ctx, rightX, by, rightW, bH, 22);
      ctx.fillStyle = "rgba(14, 21, 32, 0.88)";
      ctx.fill();
      ctx.strokeStyle = `${b.accent}66`;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.save();
      drawRoundedRect(ctx, rightX + 24, by + 28, 10, bH - 56, 5);
      ctx.fillStyle = b.accent;
      ctx.shadowColor = b.accent;
      ctx.shadowBlur = 14;
      ctx.fill();
      ctx.restore();

      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = b.accent;
      ctx.font = `700 20px ${this.monoFont}`;
      ctx.fillText(b.eyebrow, rightX + 54, by + 28, rightW - 76);

      ctx.fillStyle = "#F8FAFC";
      ctx.font = `800 42px ${this.displayFont}`;
      ctx.fillText(b.title, rightX + 54, by + 66, rightW - 76);

      ctx.fillStyle = "#CBD5E1";
      ctx.font = `500 23px ${this.displayFont}`;
      ctx.fillText(b.sub, rightX + 54, by + 126, rightW - 76);
    });

    this.rightTexture.needsUpdate = true;
  }

  dispose() {
    this.disposed = true;
    this.leftTexture.dispose();
    this.centerIntroTexture.dispose();
    this.centerProjectsTexture.dispose();
    this.centerContactTexture.dispose();
    this.rightTexture.dispose();
  }
}
