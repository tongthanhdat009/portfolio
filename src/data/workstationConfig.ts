import {
  PROJECTS,
  type ProjectCategory,
  type ProjectFilterTab,
} from "@/data/portfolio";

export type WorkstationChapterId =
  | "intro"
  | "experience"
  | "projects"
  | "credentials"
  | "skills"
  | "contact";

export interface WorkstationChapter {
  index: number;
  code: string;
  id: WorkstationChapterId;
  navLabel: string;
  mobileNavLabel?: string;
  eyebrow: string;
  title: string;
  scrollTarget: number; // 0..1 canonical scroll stop
  dwellRange: [number, number]; // [start, end] normalized scroll plateau
  accent: "emerald" | "cyan";
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  mobileCameraPos: [number, number, number];
  mobileCameraTarget: [number, number, number];
  fov: number;
  screenEmissive: {
    left: number;
    center: number;
    right: number;
  };
}

/**
 * 6 Scroll-3D camera beats uniting recruiter impact with 3D physical workstation choreography:
 *   01 INTRO (0%)          -> Wide front establishing POV (Center 32" shows big Name + Role)
 *   02 EXPERIENCE (20%)    -> Left 24" vertical monitor (Reverse-chronological Work Experience timeline)
 *   03 PROJECTS (45%)      -> Center 32" main showcase monitor (Featured 5 default + All 12 CV archive)
 *   04 EDU & AWARDS (65%)  -> Right 27" landscape monitor (Saigon University, TOEIC 695, VHE Top 25, AIIA, Activities)
 *   05 SKILLS (82%)        -> Low-angle PC tower glass macro ("Under the Hood" CV Groups + 20-Node Stack Graph)
 *   06 CONTACT (100%)      -> Elevated 3/4 diagonal crane pull-back finale (Contact & verified Resume PDF)
 */
export const WORKSTATION_CHAPTERS: WorkstationChapter[] = [
  {
    index: 0,
    code: "01",
    id: "intro",
    navLabel: "INTRO",
    eyebrow: "01 // PROFILE & OBJECTIVE",
    title: "Tống Thành Đạt",
    scrollTarget: 0.0,
    dwellRange: [0.0, 0.07],
    accent: "emerald",
    cameraPos: [0.0, 0.44, 2.22],
    cameraTarget: [0.0, 0.42, -0.25],
    mobileCameraPos: [0.0, 0.44, 2.65],
    mobileCameraTarget: [0.0, 0.4, -0.25],
    fov: 35,
    screenEmissive: { left: 0.9, center: 0.98, right: 0.88 },
  },
  {
    index: 1,
    code: "02",
    id: "experience",
    navLabel: "EXPERIENCE",
    mobileNavLabel: "EXP",
    eyebrow: "02 // WORK EXPERIENCE",
    title: "Engineering & Industry Track",
    scrollTarget: 0.2,
    dwellRange: [0.15, 0.25],
    accent: "emerald",
    cameraPos: [-0.46, 0.34, 1.38],
    cameraTarget: [-0.26, 0.31, -0.2],
    mobileCameraPos: [-0.36, 0.42, 1.52],
    mobileCameraTarget: [-0.534, 0.415, -0.228],
    fov: 35,
    screenEmissive: { left: 0.96, center: 0.0, right: 0.0 },
  },
  {
    index: 2,
    code: "03",
    id: "projects",
    navLabel: "PROJECTS",
    eyebrow: "03 // SELECTED PROJECTS",
    title: "Flagship Systems & Resume Archive",
    scrollTarget: 0.45,
    dwellRange: [0.39, 0.51],
    accent: "cyan",
    cameraPos: [0.4, 0.36, 1.38],
    cameraTarget: [0.45, 0.34, -0.275],
    mobileCameraPos: [0.0, 0.41, 1.88],
    mobileCameraTarget: [0.0, 0.405, -0.275],
    fov: 35,
    screenEmissive: { left: 0.0, center: 0.96, right: 0.0 },
  },
  {
    index: 3,
    code: "04",
    id: "credentials",
    navLabel: "EDU & AWARDS",
    mobileNavLabel: "AWARDS",
    eyebrow: "04 // EDUCATION & CREDENTIALS",
    title: "Education, Certification & Recognition",
    scrollTarget: 0.65,
    dwellRange: [0.6, 0.7],
    accent: "cyan",
    cameraPos: [0.42, 0.33, 1.16],
    cameraTarget: [0.48, 0.31, -0.18],
    mobileCameraPos: [0.48, 0.38, 1.64],
    mobileCameraTarget: [0.678, 0.376, -0.194],
    fov: 35,
    screenEmissive: { left: 0.0, center: 0.0, right: 0.96 },
  },
  {
    index: 4,
    code: "05",
    id: "skills",
    navLabel: "SKILLS",
    eyebrow: "05 // TECHNICAL SKILLS",
    title: "Under the Hood — Languages & Stack",
    scrollTarget: 0.82,
    dwellRange: [0.77, 0.87],
    accent: "emerald",
    cameraPos: [0.42, 0.21, 0.62],
    cameraTarget: [0.87, 0.22, -0.1],
    mobileCameraPos: [0.48, 0.24, 0.88],
    mobileCameraTarget: [1.05, 0.22, -0.08],
    fov: 36,
    screenEmissive: { left: 0.0, center: 0.0, right: 0.0 },
  },
  {
    index: 5,
    code: "06",
    id: "contact",
    navLabel: "CONTACT",
    eyebrow: "06 // CONTACT & RESUME",
    title: "Open to Roles & Collaboration",
    scrollTarget: 1.0,
    dwellRange: [0.93, 1.0],
    accent: "emerald",
    cameraPos: [-0.96, 0.92, 2.3],
    cameraTarget: [-0.04, 0.34, -0.14],
    mobileCameraPos: [-0.88, 0.92, 2.66],
    mobileCameraTarget: [-0.02, 0.32, -0.16],
    fov: 35,
    screenEmissive: { left: 0.72, center: 0.96, right: 0.72 },
  },
];

export interface ProjectScreenMeta {
  index: number;
  code: string;
  featured: boolean;
  projectId: string;
  category: ProjectCategory;
  period: string;
  status: string;
  shortTitle: string;
  subtitle: string;
  tagline: string;
  highlights: string[];
  metrics: { label: string; value: string }[];
  stackPreview: string[];
  accentHex: string;
  pills: [string, string, string];
}

const ACCENT_HEX_MAP = {
  emerald: "#10B981",
  cyan: "#38BDF8",
  amber: "#F59E0B",
} as const;

export const PROJECT_SCREEN_META: ProjectScreenMeta[] = PROJECTS.map(
  (project, index) => {
    const p0 = project.metrics[0]?.value.toUpperCase() ?? project.status;
    const p1 =
      project.metrics[1]?.value.toUpperCase() ??
      project.stack[0]?.toUpperCase() ??
      "";
    const p2 =
      project.metrics[2]?.value.toUpperCase() ??
      project.stack[1]?.toUpperCase() ??
      "";
    return {
      index,
      code: project.code,
      featured: project.featured,
      projectId: project.id,
      category: project.category,
      period: project.period.toUpperCase(),
      status: project.status,
      shortTitle: project.shortTitle,
      subtitle: `${project.status} · ${project.period.toUpperCase()}`,
      tagline: project.tagline,
      highlights: project.architecturePoints.slice(0, 3),
      metrics: project.metrics.slice(0, 3),
      stackPreview: project.stack.slice(0, 5),
      accentHex: ACCENT_HEX_MAP[project.accent],
      pills: [p0, p1, p2],
    };
  }
);

export function getFilteredProjectMeta(
  filter: ProjectFilterTab
): ProjectScreenMeta[] {
  if (filter === "Featured") {
    return PROJECT_SCREEN_META.filter((m) => m.featured);
  }
  if (filter === "All") {
    return PROJECT_SCREEN_META;
  }
  return PROJECT_SCREEN_META.filter((m) => m.category === filter);
}

/**
 * Maps raw normalized page scroll (0..1) into piecewise-eased spline progress (0..1)
 * with smooth dwell plateaus around each of the 6 beats so users can read overlays cleanly.
 */
export function mapScrollToSplineProgress(rawScroll: number): number {
  const s = Math.max(0, Math.min(1, rawScroll));
  const chapters = WORKSTATION_CHAPTERS;
  const n = chapters.length;

  for (let i = 0; i < n; i++) {
    const [dStart, dEnd] = chapters[i].dwellRange;
    const splineStop = i / (n - 1);

    if (s >= dStart && s <= dEnd) {
      const local = dEnd > dStart ? (s - dStart) / (dEnd - dStart) : 0;
      const microOffset = (local - 0.5) * 0.006;
      return Math.max(0, Math.min(1, splineStop + microOffset));
    }

    if (i < n - 1) {
      const nextStart = chapters[i + 1].dwellRange[0];
      if (s > dEnd && s < nextStart) {
        const t = (s - dEnd) / (nextStart - dEnd);
        const eased = t * t * (3 - 2 * t);
        const nextSplineStop = (i + 1) / (n - 1);
        return splineStop + (nextSplineStop - splineStop) * eased;
      }
    }
  }

  return s;
}

/** Resolves a chapter index (0..5) from a URL hash like "#projects" or alias "#edu-awards". */
export function resolveChapterIndexFromHash(hash: string): number | null {
  const normalized = hash.replace(/^#/, "").trim().toLowerCase();
  if (!normalized) return null;
  if (normalized === "edu-awards") {
    return WORKSTATION_CHAPTERS.findIndex((c) => c.id === "credentials");
  }
  const idx = WORKSTATION_CHAPTERS.findIndex((c) => c.id === normalized);
  return idx >= 0 ? idx : null;
}

/** Returns the active chapter index (0..5) for a given normalized scroll position. */
export function getActiveChapterIndex(rawScroll: number): number {
  const s = Math.max(0, Math.min(1, rawScroll));
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < WORKSTATION_CHAPTERS.length; i++) {
    const ch = WORKSTATION_CHAPTERS[i];
    if (s >= ch.dwellRange[0] && s <= ch.dwellRange[1]) {
      return i;
    }
    const dist = Math.abs(s - ch.scrollTarget);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}
