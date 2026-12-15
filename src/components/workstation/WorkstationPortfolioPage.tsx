"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import dynamic from "next/dynamic";
import Lenis from "lenis";
import { CheckCircle2 } from "lucide-react";
import {
  PROJECTS,
  type ProjectFilterTab,
  type ProjectItem,
} from "@/data/portfolio";
import {
  WORKSTATION_CHAPTERS,
  getActiveChapterIndex,
  getFilteredProjectMeta,
  resolveChapterIndexFromHash,
} from "@/data/workstationConfig";
import { WorkstationCanvas } from "@/components/workstation/WorkstationCanvas";
import { WorkstationHeader } from "@/components/workstation/WorkstationHeader";
import { WorkstationOverlays } from "@/components/workstation/WorkstationOverlays";
import { WorkstationMobileFlow } from "@/components/workstation/WorkstationMobileFlow";
import { WorkstationInteractiveHud } from "@/components/workstation/WorkstationInteractiveHud";
import type {
  WorkstationEngine,
  WorkstationRoomState,
} from "@/components/workstation/WorkstationEngine";
import { preloadStudioAssets } from "@/components/workstation/assetPreloader";
import type { InteractivePropId } from "@/data/workstationProps";

const ClassicView = dynamic(
  () =>
    import("@/components/spatial/ClassicView").then((m) => m.ClassicView),
  { ssr: false }
);
const ProjectDetailModal = dynamic(
  () =>
    import("@/components/stations/ProjectDetailModal").then(
      (m) => m.ProjectDetailModal
    ),
  { ssr: false }
);

// Only an explicit 3D link needs to start fetching models before React mounts.
if (typeof window !== "undefined") {
  const params = new URLSearchParams(window.location.search);
  if (params.get("view") === "workstation") {
    preloadStudioAssets(true);
  }
}

type HistoryMode = "push" | "replace" | "none";

interface NavLock {
  targetIndex: number;
  releaseAt: number;
}

function subscribeReducedMotion(callback: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getReducedMotionSnapshot() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

function subscribeCompactViewport(callback: () => void) {
  const mq = window.matchMedia("(max-width: 1023px)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getCompactViewportSnapshot() {
  return window.matchMedia("(max-width: 1023px)").matches;
}

function getCompactViewportServerSnapshot() {
  return false;
}

function getCompactSectionTop(
  chapterId: string,
  currentY: number,
  maxScroll: number,
  fallbackTarget: number
): number {
  const el = document.getElementById(`chapter-${chapterId}`);
  if (!el) return Math.round(fallbackTarget * maxScroll);
  const absTop = Math.round(el.getBoundingClientRect().top + currentY);
  return Math.max(0, Math.min(maxScroll, absTop));
}

function measureCompactAnchors(currentY: number, maxScroll: number): number[] {
  const anchors = WORKSTATION_CHAPTERS.map((ch, idx) =>
    idx === 0
      ? 0
      : getCompactSectionTop(ch.id, currentY, maxScroll, ch.scrollTarget)
  );

  const lastIdx = anchors.length - 1;
  anchors[lastIdx] = Math.min(
    maxScroll,
    Math.max(anchors[lastIdx], anchors[lastIdx - 1] + 1)
  );
  for (let i = 1; i < anchors.length; i++) {
    if (anchors[i] < anchors[i - 1]) anchors[i] = anchors[i - 1];
  }
  return anchors;
}

/**
 * Piecewise DOM-to-3D camera mapping for mobile & tablet (< 1024px) native flow.
 * Holds the 3D camera steady on the active monitor while reading each chapter card,
 * then maps linearly across the single active transition span [dwellEnd, nextDwellStart]
 * so `mapScrollToSplineProgress` performs one smooth ease without double-plateau whip.
 */
function computeCompactScrollState(
  currentY: number,
  maxScroll: number,
  cachedAnchors?: number[] | null
): { cameraProgress: number; activeChapter: number } {
  const anchors =
    cachedAnchors && cachedAnchors.length === WORKSTATION_CHAPTERS.length
      ? cachedAnchors
      : measureCompactAnchors(currentY, maxScroll);
  const lastIdx = anchors.length - 1;

  let activeChapter = 0;
  if (currentY <= 12) {
    activeChapter = 0;
  } else if (currentY >= maxScroll - 24) {
    activeChapter = lastIdx;
  } else {
    const probeY = currentY + window.innerHeight * 0.42;
    for (let i = 0; i < anchors.length; i++) {
      if (probeY >= anchors[i]) activeChapter = i;
    }
  }

  let cameraProgress = 0;
  if (currentY >= maxScroll - 2) {
    cameraProgress = 1;
  } else {
    for (let i = 0; i < lastIdx; i++) {
      const startY = anchors[i];
      const endY = anchors[i + 1];
      if (currentY >= startY && (currentY <= endY || i === lastIdx - 1)) {
        const span = Math.max(1, endY - startY);
        const frac = Math.max(0, Math.min(1, (currentY - startY) / span));
        const currCh = WORKSTATION_CHAPTERS[i];
        const nextCh = WORKSTATION_CHAPTERS[i + 1];
        const glideStart = currCh.dwellRange[1];
        const glideEnd = nextCh.dwellRange[0];

        if (i === 0) {
          if (currentY <= 12 || frac <= 0.06) {
            cameraProgress = 0;
          } else {
            // Smooth continuous ramp from 0 -> glideEnd (0.15) without discontinuous 0 -> 0.07 jump
            const t = Math.max(0, Math.min(1, (frac - 0.06) / 0.9));
            cameraProgress = glideEnd * t;
          }
        } else {
          const holdEnd = 0.62;
          if (frac <= holdEnd) {
            cameraProgress = currCh.scrollTarget;
          } else {
            const t = (frac - holdEnd) / (1 - holdEnd);
            cameraProgress = glideStart + (glideEnd - glideStart) * t;
          }
        }
        break;
      }
    }
  }

  return { cameraProgress, activeChapter };
}

function buildSectionUrl(
  chapterIndex: number,
  view: "workstation" | "classic",
  projectId: string | null
): string {
  const ch = WORKSTATION_CHAPTERS[chapterIndex] ?? WORKSTATION_CHAPTERS[0];
  const params = new URLSearchParams(window.location.search);

  if (view === "workstation") params.set("view", "workstation");
  else params.delete("view");

  if (chapterIndex === 2 && projectId) params.set("project", projectId);
  else params.delete("project");

  const qs = params.toString();
  return `${window.location.pathname}${qs ? `?${qs}` : ""}#${ch.id}`;
}

const INITIAL_ROOM_STATE: WorkstationRoomState = {
  mood: "warm",
  weather: "clear",
  dotMatrixMode: "clock",
  timeOfDay: "day",
  roomOverview: true,
  hasRoom: true,
  hasCharacter: true,
  characterPhase: "walking",
  pcOverclocked: false,
  ambientAudio: false,
  freeLookActive: false,
  inspectedPropId: null,
  discoveredIds: [],
};

export default function WorkstationPortfolioPage() {
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );
  const isCompactViewport = useSyncExternalStore(
    subscribeCompactViewport,
    getCompactViewportSnapshot,
    getCompactViewportServerSnapshot
  );

  const [viewMode, setViewMode] = useState<"workstation" | "classic">(
    "classic"
  );
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);
  const [projectFilter, setProjectFilter] =
    useState<ProjectFilterTab>("Featured");
  const [activeProjectIndex, setActiveProjectIndex] = useState(0);
  const [selectedProjectModal, setSelectedProjectModal] =
    useState<ProjectItem | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [srAnnouncement, setSrAnnouncement] = useState("");
  const [hoveredPropId, setHoveredPropId] =
    useState<InteractivePropId | null>(null);
  const [roomState, setRoomState] =
    useState<WorkstationRoomState>(INITIAL_ROOM_STATE);
  const [sceneReady, setSceneReady] = useState(false);
  const [webglError, setWebglError] = useState(false);
  const [canvasBooted, setCanvasBooted] = useState(false);
  const [roomFocusNonce, setRoomFocusNonce] = useState(0);

  const engineRef = useRef<WorkstationEngine | null>(null);
  const mobileMainRef = useRef<HTMLElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const tooltipSizeRef = useRef({ width: 264, height: 58 });
  const maxScrollRef = useRef(1);
  const scrollPercentRef = useRef<HTMLSpanElement | null>(null);
  const compactAnchorsRef = useRef<number[] | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const modalOpenRef = useRef(false);
  const didInitialLocationSyncRef = useRef(false);
  const prevCompactViewportRef = useRef<boolean | null>(null);
  const inspectAnchorScrollYRef = useRef<number | null>(null);
  const nativeScrollEndCleanupRef = useRef<(() => void) | null>(null);
  const persistedRoomStateRef = useRef<Partial<WorkstationRoomState>>({});
  const classicTeleportRef = useRef<
    (index: number, instant?: boolean) => void
  >(() => {});
  const viewModeRef = useRef<"workstation" | "classic">("classic");
  const roomStateRef = useRef<WorkstationRoomState>(INITIAL_ROOM_STATE);
  const sceneReadyRef = useRef(false);
  const wasAboveTopRef = useRef(false);
  const topArrivedAtRef = useRef(0);
  const wasBeforeBottomRef = useRef(false);
  const bottomArrivedAtRef = useRef(0);
  const bottomInertiaUntilRef = useRef(0);
  const lastBottomWrapAtRef = useRef(0);
  const wrapInertiaUntilRef = useRef(0);
  const enteredDeskAtRef = useRef(0);
  const lastRoomExitAtRef = useRef(0);
  const lastScrollYRef = useRef(-1);
  const lastChapterRef = useRef(0);
  const lastPercentRef = useRef(0);
  const explicitProjectIdRef = useRef<string | null>(null);
  const navLockRef = useRef<NavLock | null>(null);
  const pendingViewRestoreChapterRef = useRef<number | null>(null);
  const pendingFocusClassicMainRef = useRef(false);
  const urlReplaceTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const srTimerRef = useRef<number | null>(null);

  const commitUrl = useCallback(
    (
      chapterIndex: number,
      mode: HistoryMode,
      opts?: {
        view?: "workstation" | "classic";
        projectId?: string | null;
        immediate?: boolean;
      }
    ) => {
      if (typeof window === "undefined" || mode === "none") return;

      if (urlReplaceTimerRef.current !== null) {
        window.clearTimeout(urlReplaceTimerRef.current);
        urlReplaceTimerRef.current = null;
      }

      const view = opts?.view ?? viewModeRef.current;
      const projectId =
        opts?.projectId !== undefined
          ? opts.projectId
          : chapterIndex === 2
            ? explicitProjectIdRef.current
            : null;

      // Avoid writing "#intro" on initial fresh load at "/" until the user navigates or scrolls
      if (
        mode === "replace" &&
        chapterIndex === 0 &&
        view === "classic" &&
        !projectId &&
        !window.location.hash &&
        !window.location.search
      ) {
        return;
      }

      const nextUrl = buildSectionUrl(chapterIndex, view, projectId);
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextUrl === currentUrl) return;

      if (mode === "push" || opts?.immediate) {
        if (mode === "push") {
          window.history.pushState(
            { chapterId: WORKSTATION_CHAPTERS[chapterIndex]?.id ?? "intro" },
            "",
            nextUrl
          );
        } else {
          window.history.replaceState(
            { chapterId: WORKSTATION_CHAPTERS[chapterIndex]?.id ?? "intro" },
            "",
            nextUrl
          );
        }
        return;
      }

      // Debounce passive scroll replaceState (80ms) to avoid Safari history rate limits
      urlReplaceTimerRef.current = window.setTimeout(() => {
        urlReplaceTimerRef.current = null;
        const latestCurrent = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        if (nextUrl !== latestCurrent) {
          window.history.replaceState(
            { chapterId: WORKSTATION_CHAPTERS[chapterIndex]?.id ?? "intro" },
            "",
            nextUrl
          );
        }
      }, 80);
    },
    []
  );

  const writeScrollPercent = useCallback((pct: number) => {
    const el = scrollPercentRef.current;
    if (el) {
      el.textContent = `${String(Math.round(pct)).padStart(2, "0")}%`;
    }
  }, []);

  const syncScrollProgress = useCallback(
    (force = false) => {
      const currentY = window.scrollY;
      if (!force && currentY === lastScrollYRef.current) return;
      lastScrollYRef.current = currentY;

      if (currentY > 8) {
        wasAboveTopRef.current = true;
      } else if (currentY <= 4 && wasAboveTopRef.current) {
        wasAboveTopRef.current = false;
        topArrivedAtRef.current = performance.now();
      }

      // Dismiss inspect immediately if user scrolls past 42px natively (even inside compact hold zones)
      if (
        inspectAnchorScrollYRef.current !== null &&
        Math.abs(currentY - inspectAnchorScrollYRef.current) > 42
      ) {
        inspectAnchorScrollYRef.current = null;
        engineRef.current?.clearInspect();
      }

      if (force || maxScrollRef.current <= 1) {
        maxScrollRef.current = Math.max(
          1,
          document.documentElement.scrollHeight - window.innerHeight
        );
      }
      const maxScroll = maxScrollRef.current;
      if (maxScroll > 16) {
        if (currentY < maxScroll - 16) {
          wasBeforeBottomRef.current = true;
        } else if (
          currentY >= maxScroll - 6 &&
          (wasBeforeBottomRef.current || bottomArrivedAtRef.current === 0)
        ) {
          const arrivedAt = performance.now();
          wasBeforeBottomRef.current = false;
          bottomArrivedAtRef.current = arrivedAt;
          bottomInertiaUntilRef.current = arrivedAt + 420;
        }
      }
      const rawPct = Math.max(0, Math.min(1, currentY / maxScroll));

      let cameraProgress = rawPct;
      let nextChapter = getActiveChapterIndex(rawPct);

      if (isCompactViewport) {
        if (force || !compactAnchorsRef.current) {
          compactAnchorsRef.current = measureCompactAnchors(currentY, maxScroll);
        }
        const compactState = computeCompactScrollState(
          currentY,
          maxScroll,
          compactAnchorsRef.current
        );
        cameraProgress = compactState.cameraProgress;
        nextChapter = compactState.activeChapter;
      }

      engineRef.current?.setScrollProgress(cameraProgress);

      const roundedPct = Math.round(rawPct * 100);
      if (force || roundedPct !== lastPercentRef.current) {
        lastPercentRef.current = roundedPct;
        writeScrollPercent(roundedPct);
      }

      const lock = navLockRef.current;
      if (lock) {
        if (
          nextChapter === lock.targetIndex ||
          performance.now() >= lock.releaseAt
        ) {
          navLockRef.current = null;
        } else {
          return;
        }
      }

      if (force || nextChapter !== lastChapterRef.current) {
        const chapterChanged = nextChapter !== lastChapterRef.current;
        lastChapterRef.current = nextChapter;
        setActiveChapterIndex(nextChapter);
        if (chapterChanged) {
          if (nextChapter !== 2) {
            explicitProjectIdRef.current = null;
          }
          commitUrl(nextChapter, "replace");
        }
      }
    },
    [commitUrl, isCompactViewport, writeScrollPercent]
  );

  const getInitialScrollProgress = useCallback(() => {
    const currentY = window.scrollY;
    const maxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
    if (isCompactViewport) {
      return computeCompactScrollState(currentY, maxScroll).cameraProgress;
    }
    return Math.max(0, Math.min(1, currentY / maxScroll));
  }, [isCompactViewport]);

  const getStartInRoomOverview = useCallback(() => {
    if (typeof window === "undefined") return true;
    const params = new URLSearchParams(window.location.search);
    const hashChapter = resolveChapterIndexFromHash(window.location.hash);
    const hasProject = Boolean(params.get("project"));
    if (hasProject || (hashChapter !== null && hashChapter > 0) || window.scrollY > 24) {
      return false;
    }
    if (typeof persistedRoomStateRef.current.roomOverview === "boolean") {
      return persistedRoomStateRef.current.roomOverview;
    }
    // Deep-linking explicitly to "#intro" lands directly on Desk POV; clean "/" opens 45° Room View
    if (hashChapter === 0) return false;
    return true;
  }, []);

  const navigateToChapter = useCallback(
    (
      index: number,
      historyMode: HistoryMode = "push",
      instant = false
    ) => {
      const clamped = Math.max(
        0,
        Math.min(WORKSTATION_CHAPTERS.length - 1, index)
      );

      if (urlReplaceTimerRef.current !== null) {
        window.clearTimeout(urlReplaceTimerRef.current);
        urlReplaceTimerRef.current = null;
      }
      if (nativeScrollEndCleanupRef.current) {
        nativeScrollEndCleanupRef.current();
        nativeScrollEndCleanupRef.current = null;
      }

      inspectAnchorScrollYRef.current = null;
      engineRef.current?.clearInspect();
      if (clamped > 0) {
        engineRef.current?.enterDeskView();
      }

      if (clamped !== 2) {
        explicitProjectIdRef.current = null;
      }

      const chapter = WORKSTATION_CHAPTERS[clamped];
      maxScrollRef.current = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const maxScroll = maxScrollRef.current;
      if (clamped === WORKSTATION_CHAPTERS.length - 1) {
        const arrivedAt = performance.now();
        wasBeforeBottomRef.current = false;
        bottomArrivedAtRef.current = arrivedAt;
        bottomInertiaUntilRef.current = arrivedAt + 420;
      }
      let targetY = Math.round(chapter.scrollTarget * maxScroll);
      if (isCompactViewport) {
        if (clamped === 0) {
          targetY = 0;
        } else if (clamped === WORKSTATION_CHAPTERS.length - 1) {
          targetY = maxScroll;
        } else {
          targetY = getCompactSectionTop(
            chapter.id,
            window.scrollY,
            maxScroll,
            chapter.scrollTarget
          );
        }
      }

      const lockDuration =
        instant || reducedMotion
          ? 160
          : lenisRef.current
            ? 820
            : Math.min(2200, Math.max(850, Math.abs(targetY - window.scrollY) * 0.42));

      navLockRef.current = {
        targetIndex: clamped,
        releaseAt: performance.now() + lockDuration,
      };
      lastChapterRef.current = clamped;
      setActiveChapterIndex(clamped);

      if (historyMode !== "none") {
        commitUrl(clamped, historyMode, { immediate: true });
      }

      if (viewModeRef.current === "classic") {
        classicTeleportRef.current(clamped, instant);
        return;
      }

      if (instant || reducedMotion) {
        if (lenisRef.current) {
          lenisRef.current.scrollTo(targetY, { immediate: true, force: true });
        } else {
          window.scrollTo({ top: targetY, behavior: "auto" });
        }
        engineRef.current?.snapScrollProgress(chapter.scrollTarget);
        lastScrollYRef.current = targetY;
        const pct = Math.round(
          (maxScroll > 0 ? targetY / maxScroll : chapter.scrollTarget) * 100
        );
        lastPercentRef.current = pct;
        writeScrollPercent(pct);
      } else if (lenisRef.current) {
        lenisRef.current.scrollTo(targetY, {
          duration: 0.68,
          onComplete: () => {
            navLockRef.current = null;
            syncScrollProgress(true);
          },
        });
      } else {
        let settled = false;
        const finishNativeJump = () => {
          if (settled) return;
          settled = true;
          window.removeEventListener("scrollend", finishNativeJump);
          window.clearTimeout(fallbackTimer);
          nativeScrollEndCleanupRef.current = null;
          navLockRef.current = null;
          syncScrollProgress(true);
        };
        const fallbackTimer = window.setTimeout(
          finishNativeJump,
          lockDuration + 120
        );
        window.addEventListener("scrollend", finishNativeJump, { once: true });
        nativeScrollEndCleanupRef.current = () => {
          settled = true;
          window.removeEventListener("scrollend", finishNativeJump);
          window.clearTimeout(fallbackTimer);
        };
        window.scrollTo({ top: targetY, behavior: "smooth" });
      }
    },
    [reducedMotion, isCompactViewport, commitUrl, syncScrollProgress, writeScrollPercent]
  );

  const navigateToChapterRef = useRef(navigateToChapter);
  useEffect(() => {
    navigateToChapterRef.current = navigateToChapter;
  }, [navigateToChapter]);

  const handleJumpChapter = useCallback(
    (index: number) => {
      navigateToChapter(index, "push", false);
    },
    [navigateToChapter]
  );

  // Release programmatic nav lock immediately if user manually scrolls or touches
  useEffect(() => {
    const releaseLock = () => {
      if (navLockRef.current !== null) {
        navLockRef.current = null;
      }
      if (nativeScrollEndCleanupRef.current) {
        nativeScrollEndCleanupRef.current();
        nativeScrollEndCleanupRef.current = null;
      }
    };
    window.addEventListener("wheel", releaseLock, { passive: true });
    window.addEventListener("touchstart", releaseLock, { passive: true });
    return () => {
      window.removeEventListener("wheel", releaseLock);
      window.removeEventListener("touchstart", releaseLock);
    };
  }, []);

  // Scroll-3D runway listener + Lenis smooth scroll on desktop (>= 1024px) + ResizeObserver for compact dynamic flow
  useEffect(() => {
    if (viewMode !== "workstation") return;

    syncScrollProgress(true);

    let lenis: Lenis | null = null;
    let rafId: number | null = null;
    let mainObserver: ResizeObserver | null = null;
    let active = true;

    const startLenisRaf = () => {
      if (!lenis || rafId !== null || document.hidden) return;
      const raf = (time: number) => {
        if (document.hidden) {
          rafId = null;
          return;
        }
        lenis?.raf(time);
        rafId = window.requestAnimationFrame(raf);
      };
      rafId = window.requestAnimationFrame(raf);
    };

    const stopLenisRaf = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handleVisibility = () => {
      if (document.hidden) stopLenisRaf();
      else startLenisRaf();
    };

    if (!reducedMotion && !isCompactViewport) {
      lenis = new Lenis({
        duration: 0.62,
        smoothWheel: true,
        wheelMultiplier: 1.25,
        virtualScroll: ({ deltaY, event }) => {
          const now = performance.now();
          if (
            event instanceof WheelEvent &&
            deltaY > 0 &&
            window.scrollY <= 8 &&
            now < wrapInertiaUntilRef.current
          ) {
            wrapInertiaUntilRef.current = Math.max(
              wrapInertiaUntilRef.current,
              now + 240
            );
            return false;
          }
          return true;
        },
      });
      lenisRef.current = lenis;
      lenis.on("scroll", () => syncScrollProgress(false));
      if (modalOpenRef.current) {
        lenis.stop();
      }
      startLenisRaf();
      document.addEventListener("visibilitychange", handleVisibility);
    }

    if (isCompactViewport && mobileMainRef.current) {
      mainObserver = new ResizeObserver(() => {
        if (active) syncScrollProgress(true);
      });
      mainObserver.observe(mobileMainRef.current);
      if (document.fonts?.ready) {
        document.fonts.ready.then(() => {
          if (active) syncScrollProgress(true);
        });
      }
    }

    const handleNativeScroll = () => syncScrollProgress(false);
    const handleResize = () => syncScrollProgress(true);

    window.addEventListener("scroll", handleNativeScroll, { passive: true });
    window.addEventListener("resize", handleResize, { passive: true });

    return () => {
      active = false;
      window.removeEventListener("scroll", handleNativeScroll);
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibility);
      mainObserver?.disconnect();
      stopLenisRaf();
      if (lenis) {
        lenis.destroy();
        lenisRef.current = null;
      }
    };
  }, [viewMode, reducedMotion, isCompactViewport, syncScrollProgress]);

  // Preserve active chapter smoothly when rotating/resizing across the 1024px breakpoint in Workstation mode
  useEffect(() => {
    if (prevCompactViewportRef.current === null) {
      prevCompactViewportRef.current = isCompactViewport;
      return;
    }
    if (prevCompactViewportRef.current === isCompactViewport) return;
    prevCompactViewportRef.current = isCompactViewport;

    if (viewModeRef.current !== "workstation") return;
    const preservedChapter = lastChapterRef.current;
    const rafId = window.requestAnimationFrame(() => {
      navigateToChapterRef.current(preservedChapter, "none", true);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isCompactViewport]);

  // Initial mount deep-link restoration (strictly once) + browser Back/Forward (popstate / hashchange)
  useEffect(() => {
    const applyLocationState = (isInitial: boolean) => {
      if (urlReplaceTimerRef.current !== null) {
        window.clearTimeout(urlReplaceTimerRef.current);
        urlReplaceTimerRef.current = null;
      }
      const params = new URLSearchParams(window.location.search);
      const targetView: "workstation" | "classic" =
        params.get("view") === "workstation" ? "workstation" : "classic";
      const hashIdx = resolveChapterIndexFromHash(window.location.hash);
      const projectParam = params.get("project");

      let resolvedChapter = hashIdx ?? 0;
      if (projectParam) {
        const pIdx = PROJECTS.findIndex((p) => p.id === projectParam);
        if (pIdx >= 0) {
          explicitProjectIdRef.current = PROJECTS[pIdx].id;
          setActiveProjectIndex(pIdx);
          setProjectFilter((curr) =>
            getFilteredProjectMeta(curr).some((m) => m.index === pIdx)
              ? curr
              : "All"
          );
          if (hashIdx === null) {
            resolvedChapter = 2;
          }
        }
      } else {
        explicitProjectIdRef.current = null;
      }

      if (window.location.hash.toLowerCase() === "#edu-awards") {
        commitUrl(3, "replace", { view: targetView, immediate: true });
      }

      if (targetView !== viewModeRef.current) {
        viewModeRef.current = targetView;
        pendingViewRestoreChapterRef.current = resolvedChapter;
        navLockRef.current = {
          targetIndex: resolvedChapter,
          releaseAt: performance.now() + 450,
        };
        lastChapterRef.current = resolvedChapter;
        lastScrollYRef.current = -1;
        setHoveredPropId(null);
        setWebglError(false);
        if (targetView === "workstation") {
          setCanvasBooted(true);
          if (!engineRef.current) {
            setSceneReady(false);
          }
        } else if (isInitial && !engineRef.current) {
          setCanvasBooted(false);
        }
        setActiveChapterIndex(resolvedChapter);
        setViewMode(targetView);
        return;
      }

      if (!isInitial || hashIdx !== null || projectParam !== null) {
        navigateToChapterRef.current(resolvedChapter, "none", isInitial);
      }
    };

    if (!didInitialLocationSyncRef.current) {
      didInitialLocationSyncRef.current = true;
      applyLocationState(true);
    }

    const handleHistoryEvent = () => applyLocationState(false);
    window.addEventListener("popstate", handleHistoryEvent);
    window.addEventListener("hashchange", handleHistoryEvent);

    return () => {
      window.removeEventListener("popstate", handleHistoryEvent);
      window.removeEventListener("hashchange", handleHistoryEvent);
    };
  }, [commitUrl]);

  // Restore preserved chapter immediately after switching between 3D Desk and Classic View
  useEffect(() => {
    // The initial URL effect may have queued a different view in this same commit.
    if (viewMode !== viewModeRef.current) return;
    const targetChapter = pendingViewRestoreChapterRef.current;
    if (targetChapter === null) return;
    pendingViewRestoreChapterRef.current = null;

    const rafId = window.requestAnimationFrame(() => {
      navigateToChapterRef.current(targetChapter, "none", true);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [viewMode]);

  // Freeze Lenis & root html/body viewport scrolling while ProjectDetailModal is open
  useEffect(() => {
    modalOpenRef.current = Boolean(selectedProjectModal);
    if (selectedProjectModal) {
      lenisRef.current?.stop();
      document.documentElement.style.overflowY = "hidden";
      document.body.style.overflow = "hidden";
    } else {
      document.documentElement.style.overflowY = "";
      document.body.style.overflow = "";
      lenisRef.current?.start();
    }
    return () => {
      document.documentElement.style.overflowY = "";
      document.body.style.overflow = "";
    };
  }, [selectedProjectModal]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (srTimerRef.current) window.clearTimeout(srTimerRef.current);
      if (urlReplaceTimerRef.current) {
        window.clearTimeout(urlReplaceTimerRef.current);
      }
      if (nativeScrollEndCleanupRef.current) {
        nativeScrollEndCleanupRef.current();
        nativeScrollEndCleanupRef.current = null;
      }
    };
  }, []);

  const handleSelectProjectIndex = useCallback(
    (index: number) => {
      setActiveProjectIndex(index);
      const prj = PROJECTS[index];
      if (!prj) return;
      if (lastChapterRef.current === 2 || isCompactViewport) {
        explicitProjectIdRef.current = prj.id;
        if (isCompactViewport && lastChapterRef.current !== 2) {
          lastChapterRef.current = 2;
          setActiveChapterIndex(2);
        }
        commitUrl(2, "replace", { projectId: prj.id, immediate: true });
      }
    },
    [commitUrl, isCompactViewport]
  );

  const handleProjectFilterChange = useCallback(
    (nextFilter: ProjectFilterTab) => {
      setProjectFilter(nextFilter);
      const pool = getFilteredProjectMeta(nextFilter);
      if (pool.length > 0 && !pool.some((m) => m.index === activeProjectIndex)) {
        handleSelectProjectIndex(pool[0].index);
      }
    },
    [activeProjectIndex, handleSelectProjectIndex]
  );

  const handleToggleViewMode = useCallback(() => {
    inspectAnchorScrollYRef.current = null;
    engineRef.current?.clearInspect();
    setHoveredPropId(null);
    const nextMode =
      viewModeRef.current === "workstation" ? "classic" : "workstation";
    if (nextMode === "workstation") {
      setCanvasBooted(true);
      if (!engineRef.current) {
        setWebglError(false);
        setSceneReady(false);
      }
    }
    const preservedChapter = lastChapterRef.current;
    viewModeRef.current = nextMode;
    pendingViewRestoreChapterRef.current = preservedChapter;
    lastScrollYRef.current = -1;
    navLockRef.current = {
      targetIndex: preservedChapter,
      releaseAt: performance.now() + 450,
    };
    setViewMode(nextMode);
    commitUrl(preservedChapter, "replace", {
      view: nextMode,
      immediate: true,
    });
  }, [commitUrl]);

  const handleClassicActiveChange = useCallback(
    (idx: number) => {
      const lock = navLockRef.current;
      if (lock) {
        if (idx === lock.targetIndex || performance.now() >= lock.releaseAt) {
          navLockRef.current = null;
        } else {
          return;
        }
      }
      if (idx !== lastChapterRef.current) {
        lastChapterRef.current = idx;
        setActiveChapterIndex(idx);
        if (idx !== 2) {
          explicitProjectIdRef.current = null;
        }
        commitUrl(idx, "replace");
      }
    },
    [commitUrl]
  );

  const handleCopyEmail = useCallback(async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = email;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }

    setCopiedEmail(true);
    setToastMessage(`Copied ${email}`);

    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);

    copyTimerRef.current = window.setTimeout(() => setCopiedEmail(false), 2400);
    toastTimerRef.current = window.setTimeout(
      () => setToastMessage(null),
      2800
    );
  }, []);

  const handleRoomStateChange = useCallback((next: WorkstationRoomState) => {
    const prevOverview = roomStateRef.current.roomOverview;
    roomStateRef.current = next;
    if (prevOverview && !next.roomOverview) {
      enteredDeskAtRef.current = performance.now();
    }
    if (next.inspectedPropId && inspectAnchorScrollYRef.current === null) {
      inspectAnchorScrollYRef.current = window.scrollY;
    } else if (!next.inspectedPropId) {
      inspectAnchorScrollYRef.current = null;
    }
    persistedRoomStateRef.current = {
      mood: next.mood,
      weather: next.weather,
      dotMatrixMode: next.dotMatrixMode,
      timeOfDay: next.timeOfDay,
      roomOverview: next.roomOverview,
      pcOverclocked: next.pcOverclocked,
      discoveredIds: next.discoveredIds,
    };
    setRoomState(next);
  }, []);

  const handleWebGLUnavailable = useCallback(() => {
    // Discard the failed engine so a later retry creates a fresh context.
    setCanvasBooted(false);
    if (viewModeRef.current !== "workstation") return;
    handleToggleViewMode();
    setToastMessage("3D acceleration unavailable. Switched to Classic View.");
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(
      () => setToastMessage(null),
      3200
    );
  }, [handleToggleViewMode]);

  useEffect(() => {
    const el = tooltipRef.current;
    if (!hoveredPropId || !el) return;
    tooltipSizeRef.current = {
      width: el.offsetWidth > 80 ? el.offsetWidth : 264,
      height: el.offsetHeight > 32 ? el.offsetHeight : 58,
    };
  }, [hoveredPropId]);

  const handleHoverCoordsMove = useCallback((x: number, y: number) => {
    const el = tooltipRef.current;
    if (!el) return;
    const { width, height } = tooltipSizeRef.current;
    const flipLeft = x > window.innerWidth - width - 28;
    const left = flipLeft
      ? Math.max(12, x - width - 16)
      : Math.min(window.innerWidth - width - 12, Math.max(12, x + 16));
    const top = Math.min(
      window.innerHeight - height - 12,
      Math.max(60, y + 16)
    );
    el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  }, []);

  const handlePropFeedback = useCallback(
    (_propId: InteractivePropId, message: string) => {
      setToastMessage(message);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(
        () => setToastMessage(null),
        2400
      );
    },
    []
  );

  const handleTriggerProp = useCallback((propId: InteractivePropId) => {
    engineRef.current?.triggerProp(propId);
  }, []);

  const handleToggleAudio = useCallback(() => {
    engineRef.current?.triggerProp("headphones");
  }, []);

  const handleToggleTimeOfDay = useCallback(() => {
    engineRef.current?.toggleTimeOfDay();
  }, []);

  const resetScrollToTopForRoom = useCallback(() => {
    navLockRef.current = null;
    if (nativeScrollEndCleanupRef.current) {
      nativeScrollEndCleanupRef.current();
      nativeScrollEndCleanupRef.current = null;
    }
    inspectAnchorScrollYRef.current = null;
    if (window.scrollY > 0) {
      if (lenisRef.current) {
        lenisRef.current.scrollTo(0, { immediate: true, force: true });
      } else {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    }
    lastScrollYRef.current = 0;
    lastPercentRef.current = 0;
    writeScrollPercent(0);
    wasAboveTopRef.current = false;
    wasBeforeBottomRef.current = false;
    explicitProjectIdRef.current = null;
    if (lastChapterRef.current !== 0) {
      lastChapterRef.current = 0;
      setActiveChapterIndex(0);
    }
    commitUrl(0, "replace", { immediate: true });
    engineRef.current?.setScrollProgress(0);
  }, [commitUrl, writeScrollPercent]);

  const announceStatus = useCallback((message: string) => {
    if (srTimerRef.current) window.clearTimeout(srTimerRef.current);
    setSrAnnouncement("");
    srTimerRef.current = window.setTimeout(() => {
      setSrAnnouncement(message);
      srTimerRef.current = window.setTimeout(() => setSrAnnouncement(""), 2400);
    }, 20);
  }, []);

  const handleEnterDesk = useCallback(() => {
    enteredDeskAtRef.current = performance.now();
    engineRef.current?.enterDeskView();
    announceStatus("Entered Workstation Desk view");
  }, [announceStatus]);

  const handleOpenRoomOverview = useCallback(() => {
    lastRoomExitAtRef.current = performance.now();
    resetScrollToTopForRoom();
    engineRef.current?.openRoomOverview(false);
    announceStatus("Opened 45-degree Studio Room overview");
  }, [resetScrollToTopForRoom, announceStatus]);

  const handleReturnToStart = useCallback(
    (moveFocusToStart = false, fromWheelOrTouch = false) => {
      if (fromWheelOrTouch) {
        const now = performance.now();
        lastBottomWrapAtRef.current = now;
        wrapInertiaUntilRef.current = now + 750;
      }
      const st = roomStateRef.current;
      const useRoomOverview =
        viewModeRef.current === "workstation" &&
        st.hasRoom &&
        !webglError &&
        sceneReadyRef.current;

      if (useRoomOverview) {
        handleOpenRoomOverview();
        if (moveFocusToStart) {
          setRoomFocusNonce((n) => n + 1);
        }
        return;
      }

      navigateToChapter(0, "replace", reducedMotion);
      announceStatus("Returned to 01 Intro");
    },
    [
      webglError,
      handleOpenRoomOverview,
      announceStatus,
      navigateToChapter,
      reducedMotion,
    ]
  );

  useEffect(() => {
    sceneReadyRef.current = sceneReady;
    if (sceneReady && !roomStateRef.current.roomOverview) {
      enteredDeskAtRef.current = performance.now();
    }
  }, [sceneReady]);

  // Symmetric edge scroll transitions:
  // 1) Scrolling UP at top of Desk POV (scrollY <= 4) returns to 45° Room View
  // 2) Scrolling DOWN past bottom of 06 Contact loops smoothly back to the start
  useEffect(() => {
    let upAccum = 0;
    let lastWheelUpAt = 0;
    let downAccum = 0;
    let lastWheelDownAt = 0;
    let touchStartX: number | null = null;
    let touchStartY: number | null = null;
    let touchLastX: number | null = null;
    let touchLastY: number | null = null;
    let touchEdge: "top" | "bottom" | null = null;

    const isInsideProtectedScrollRegion = (target: EventTarget | null) =>
      target instanceof Element &&
      Boolean(
        target.closest(
          "[data-lenis-prevent], #mobile-chapter-menu, #studio-prop-explorer"
        )
      );

    const getMaxScroll = () => {
      const max = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      maxScrollRef.current = max;
      return max;
    };

    const canExitDeskToRoom = (now: number) => {
      if (
        viewModeRef.current !== "workstation" ||
        !sceneReadyRef.current ||
        modalOpenRef.current
      ) {
        return false;
      }
      const st = roomStateRef.current;
      if (st.roomOverview || !st.hasRoom || st.inspectedPropId !== null) {
        return false;
      }
      if (window.scrollY > 4) return false;
      if (now - enteredDeskAtRef.current < 360) return false;
      if (now - topArrivedAtRef.current < 240) return false;
      if (now - lastRoomExitAtRef.current < 450) return false;
      return true;
    };

    const canReturnToStartFromBottom = (now: number, maxScroll: number) => {
      if (
        viewModeRef.current !== "workstation" ||
        modalOpenRef.current ||
        navLockRef.current !== null ||
        maxScroll <= 16
      ) {
        return false;
      }
      const st = roomStateRef.current;
      if ((!webglError && st.roomOverview) || st.inspectedPropId !== null) {
        return false;
      }
      if (window.scrollY < maxScroll - 6) return false;
      if (
        now - bottomArrivedAtRef.current < 420 ||
        now < bottomInertiaUntilRef.current
      ) {
        return false;
      }
      if (now - lastBottomWrapAtRef.current < 600) return false;
      return true;
    };

    const handleWheelEdge = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      const now = performance.now();

      // Absorb residual downward wheel/trackpad inertia right after looping to top
      if (
        e.deltaY > 0 &&
        window.scrollY <= 8 &&
        now < wrapInertiaUntilRef.current
      ) {
        wrapInertiaUntilRef.current = Math.max(
          wrapInertiaUntilRef.current,
          now + 240
        );
        if (e.cancelable) e.preventDefault();
        (e as WheelEvent & { lenisStopPropagation?: boolean }).lenisStopPropagation = true;
        downAccum = 0;
        upAccum = 0;
        return;
      }

      if (isInsideProtectedScrollRegion(e.target)) {
        upAccum = 0;
        downAccum = 0;
        return;
      }

      // Normalize line/page wheel modes to pixels so 1 mouse wheel notch exits crisply
      const pxDelta =
        e.deltaMode === 1
          ? Math.abs(e.deltaY) * 32
          : e.deltaMode === 2
            ? Math.abs(e.deltaY) * 200
            : Math.abs(e.deltaY);

      if (e.deltaY < 0 && window.scrollY <= 4) {
        downAccum = 0;
        if (!canExitDeskToRoom(now)) {
          upAccum = 0;
          return;
        }
        if (now - lastWheelUpAt > 360) {
          upAccum = 0;
        }
        lastWheelUpAt = now;
        upAccum += pxDelta;
        if (upAccum >= 36) {
          upAccum = 0;
          handleOpenRoomOverview();
        }
        return;
      }

      upAccum = 0;

      const maxScroll = getMaxScroll();
      if (e.deltaY > 0 && window.scrollY >= maxScroll - 6) {
        syncScrollProgress(false);
        if (now < bottomInertiaUntilRef.current) {
          bottomInertiaUntilRef.current = Math.max(
            bottomInertiaUntilRef.current,
            now + 240
          );
          downAccum = 0;
          return;
        }
        if (!canReturnToStartFromBottom(now, maxScroll)) {
          downAccum = 0;
          return;
        }
        if (now - lastWheelDownAt > 360) {
          downAccum = 0;
        }
        lastWheelDownAt = now;
        downAccum += pxDelta;
        if (downAccum >= 36) {
          downAccum = 0;
          if (e.cancelable) e.preventDefault();
          (e as WheelEvent & { lenisStopPropagation?: boolean }).lenisStopPropagation = true;
          handleReturnToStart(false, true);
        }
        return;
      }

      downAccum = 0;
    };

    const clearTouch = () => {
      touchStartX = null;
      touchStartY = null;
      touchLastX = null;
      touchLastY = null;
      touchEdge = null;
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || isInsideProtectedScrollRegion(e.target)) {
        clearTouch();
        return;
      }
      const maxScroll = getMaxScroll();
      if (window.scrollY <= 4) {
        touchEdge = "top";
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        touchLastX = touchStartX;
        touchLastY = touchStartY;
      } else if (maxScroll > 16 && window.scrollY >= maxScroll - 6) {
        touchEdge = "bottom";
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        touchLastX = touchStartX;
        touchLastY = touchStartY;
      } else {
        clearTouch();
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (
        touchStartX === null ||
        touchStartY === null ||
        touchEdge === null ||
        e.touches.length !== 1
      ) {
        return;
      }
      const clientX = e.touches[0].clientX;
      const clientY = e.touches[0].clientY;
      const dx = Math.abs(clientX - touchStartX);
      const now = performance.now();

      if (touchEdge === "top") {
        const dy = clientY - touchStartY;
        if (dy < 0 || window.scrollY > 4) {
          clearTouch();
          return;
        }
        if (dy >= 56 && dy > dx * 1.4 && canExitDeskToRoom(now)) {
          clearTouch();
          handleOpenRoomOverview();
        }
        return;
      }

      const pullUpDy = touchStartY - clientY;
      const maxScroll = getMaxScroll();
      if (pullUpDy < -8 || window.scrollY < maxScroll - 16) {
        clearTouch();
        return;
      }
      touchLastX = clientX;
      touchLastY = clientY;
    };

    const handleTouchEnd = () => {
      if (
        touchEdge === "bottom" &&
        touchStartX !== null &&
        touchStartY !== null &&
        touchLastX !== null &&
        touchLastY !== null
      ) {
        const pullUpDy = touchStartY - touchLastY;
        const dx = Math.abs(touchLastX - touchStartX);
        const maxScroll = getMaxScroll();
        const now = performance.now();
        syncScrollProgress(false);
        if (
          window.scrollY >= maxScroll - 6 &&
          pullUpDy >= 56 &&
          pullUpDy > dx * 1.4 &&
          canReturnToStartFromBottom(now, maxScroll)
        ) {
          clearTouch();
          handleReturnToStart(false, true);
          return;
        }
      }
      clearTouch();
    };

    window.addEventListener("wheel", handleWheelEdge, {
      passive: false,
      capture: true,
    });
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });
    window.addEventListener("touchcancel", clearTouch, { passive: true });
    return () => {
      window.removeEventListener("wheel", handleWheelEdge, { capture: true });
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
      window.removeEventListener("touchcancel", clearTouch);
    };
  }, [
    handleOpenRoomOverview,
    handleReturnToStart,
    syncScrollProgress,
    webglError,
  ]);

  const handleReplayEntrance = useCallback(() => {
    resetScrollToTopForRoom();
    engineRef.current?.replayCharacterEntrance();
    announceStatus("Replaying developer entrance animation");
  }, [resetScrollToTopForRoom, announceStatus]);

  const handleCloseInspect = useCallback(() => {
    inspectAnchorScrollYRef.current = null;
    engineRef.current?.clearInspect();
  }, []);

  const handleResetFreeLook = useCallback(() => {
    engineRef.current?.resetFreeLook();
  }, []);

  const handleCloseProjectModal = useCallback(() => {
    setSelectedProjectModal(null);
  }, []);

  const handleContextRestored = useCallback(() => {
    syncScrollProgress(true);
  }, [syncScrollProgress]);

  const handleJumpInspectTarget = useCallback(
    (chapterIndex: number, projectId?: string) => {
      if (chapterIndex === 2 && projectId) {
        const pIdx = PROJECTS.findIndex((p) => p.id === projectId);
        if (pIdx >= 0) {
          explicitProjectIdRef.current = PROJECTS[pIdx].id;
          setActiveProjectIndex(pIdx);
          const visibleInCurrent = getFilteredProjectMeta(projectFilter).some(
            (m) => m.index === pIdx
          );
          if (!visibleInCurrent) {
            setProjectFilter("All");
          }
        }
      }
      navigateToChapter(chapterIndex, "push", false);
    },
    [navigateToChapter, projectFilter]
  );

  const handleRotaryStep = useCallback(
    (delta: 1 | -1) => {
      if (lastChapterRef.current === 2) {
        const pool = getFilteredProjectMeta(projectFilter);
        if (pool.length === 0) return;
        const pos = pool.findIndex((m) => m.index === activeProjectIndex);
        const nextPos =
          pos === -1 ? 0 : (pos + delta + pool.length) % pool.length;
        handleSelectProjectIndex(pool[nextPos].index);
        return;
      }
      const nextChapter =
        (lastChapterRef.current + delta + WORKSTATION_CHAPTERS.length) %
        WORKSTATION_CHAPTERS.length;
      handleJumpChapter(nextChapter);
    },
    [
      activeProjectIndex,
      projectFilter,
      handleSelectProjectIndex,
      handleJumpChapter,
    ]
  );

  // Keyboard shortcuts: Escape exits inspect; 1..6 jump chapters; ArrowLeft/Right cycle projects; Beat 01 body typing animates 3D keyboard
  useEffect(() => {
    if (viewMode !== "workstation" || selectedProjectModal !== null) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === "Escape" && roomState.inspectedPropId !== null) {
        event.preventDefault();
        inspectAnchorScrollYRef.current = null;
        engineRef.current?.clearInspect();
        return;
      }

      const onInteractiveControl = Boolean(
        target &&
          target !== document.body &&
          target !== document.documentElement &&
          target.closest("a, button, [role='button'], [role='dialog']")
      );

      if (event.key >= "1" && event.key <= "6" && !onInteractiveControl) {
        handleJumpChapter(Number(event.key) - 1);
      } else if (
        activeChapterIndex === 2 &&
        (event.key === "ArrowRight" || event.key === "ArrowLeft")
      ) {
        const pool = getFilteredProjectMeta(projectFilter);
        if (pool.length === 0) return;
        const delta = event.key === "ArrowRight" ? 1 : -1;
        const pos = pool.findIndex((m) => m.index === activeProjectIndex);
        const nextPos =
          pos === -1 ? 0 : (pos + delta + pool.length) % pool.length;
        handleSelectProjectIndex(pool[nextPos].index);
      } else if (
        activeChapterIndex === 0 &&
        !roomState.roomOverview &&
        roomState.inspectedPropId === null &&
        !onInteractiveControl &&
        !event.repeat &&
        /^[a-zA-Z]$/.test(event.key)
      ) {
        engineRef.current?.triggerKeyboardTap();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    viewMode,
    selectedProjectModal,
    activeChapterIndex,
    activeProjectIndex,
    projectFilter,
    roomState.inspectedPropId,
    roomState.roomOverview,
    handleJumpChapter,
    handleSelectProjectIndex,
  ]);

  const modalProjectPool = useMemo(() => {
    if (!selectedProjectModal) return PROJECTS;
    if (viewMode === "workstation") {
      const filtered = getFilteredProjectMeta(projectFilter)
        .map((m) => PROJECTS[m.index])
        .filter((p): p is ProjectItem => Boolean(p));
      if (filtered.some((p) => p.id === selectedProjectModal.id)) {
        return filtered;
      }
    }
    return PROJECTS;
  }, [selectedProjectModal, viewMode, projectFilter]);

  const modalProjectPos = useMemo(() => {
    if (!selectedProjectModal) return 0;
    const idx = modalProjectPool.findIndex(
      (p) => p.id === selectedProjectModal.id
    );
    return idx >= 0 ? idx : 0;
  }, [modalProjectPool, selectedProjectModal]);

  const modalPositionLabel =
    selectedProjectModal && modalProjectPool.length > 0
      ? `${String(modalProjectPos + 1).padStart(2, "0")} / ${String(
          modalProjectPool.length
        ).padStart(2, "0")}`
      : undefined;

  const handleStepModalProject = useCallback(
    (delta: number) => {
      if (!selectedProjectModal || modalProjectPool.length <= 1) return;
      const nextPos =
        (modalProjectPos + delta + modalProjectPool.length) %
        modalProjectPool.length;
      const nextProject = modalProjectPool[nextPos];
      if (!nextProject) return;
      setSelectedProjectModal(nextProject);
      const globalIdx = PROJECTS.findIndex((p) => p.id === nextProject.id);
      if (globalIdx >= 0) {
        handleSelectProjectIndex(globalIdx);
      }
    },
    [
      selectedProjectModal,
      modalProjectPool,
      modalProjectPos,
      handleSelectProjectIndex,
    ]
  );

  const handlePrevModalProject = useCallback(
    () => handleStepModalProject(-1),
    [handleStepModalProject]
  );

  const handleNextModalProject = useCallback(
    () => handleStepModalProject(1),
    [handleStepModalProject]
  );

  useEffect(() => {
    if (viewMode !== "classic" || !pendingFocusClassicMainRef.current) return;
    let attempts = 0;
    let timer: number | null = null;
    const focusClassicMain = () => {
      const target = document.getElementById("classic-skip");
      if (target) {
        pendingFocusClassicMainRef.current = false;
        target.focus({ preventScroll: false });
      } else if (attempts < 20) {
        attempts += 1;
        timer = window.setTimeout(focusClassicMain, 50);
      }
    };
    focusClassicMain();
    return () => {
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [viewMode]);

  return (
    <div className="min-h-screen bg-[#06080C] text-[#F4F7FB]">
      <a
        href="#classic-skip"
        onClick={(e) => {
          e.preventDefault();
          if (viewModeRef.current === "workstation") {
            pendingFocusClassicMainRef.current = true;
            handleToggleViewMode();
          } else {
            document.getElementById("classic-skip")?.focus();
          }
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:bg-sky-400 focus:px-4 focus:py-2 focus:font-mono-hud focus:text-xs focus:font-semibold focus:text-[#05100C] focus:outline-2 focus:outline-offset-2 focus:outline-white"
      >
        {viewMode === "workstation"
          ? "Skip to accessible 2D Classic Resume view"
          : "Skip to main content"}
      </a>

      <WorkstationHeader
        viewMode={viewMode}
        activeChapterIndex={activeChapterIndex}
        scrollPercentRef={scrollPercentRef}
        ambientAudio={roomState.ambientAudio}
        timeOfDay={roomState.timeOfDay}
        webglError={webglError}
        onToggleAudio={handleToggleAudio}
        onToggleTimeOfDay={handleToggleTimeOfDay}
        onJumpChapter={handleJumpChapter}
        onToggleViewMode={handleToggleViewMode}
      />

      {canvasBooted && (
        <WorkstationCanvas
          activeProjectIndex={activeProjectIndex}
          projectFilter={projectFilter}
          reducedMotion={reducedMotion}
          compactViewport={isCompactViewport}
          paused={viewMode !== "workstation"}
          getInitialScrollProgress={getInitialScrollProgress}
          getStartInRoomOverview={getStartInRoomOverview}
          initialRoomStateRef={persistedRoomStateRef}
          engineRef={engineRef}
          onHoverPropChange={setHoveredPropId}
          onHoverCoordsMove={handleHoverCoordsMove}
          onRoomStateChange={handleRoomStateChange}
          onPropFeedback={handlePropFeedback}
          onRotaryStep={handleRotaryStep}
          onReadyChange={setSceneReady}
          onWebGLErrorChange={setWebglError}
          onWebGLUnavailable={handleWebGLUnavailable}
          onContextRestored={handleContextRestored}
          onSwitchToClassic={handleToggleViewMode}
        />
      )}

      {viewMode === "workstation" ? (
        <>
          {!webglError && (
            <>
              {!isCompactViewport && (
                <WorkstationOverlays
                  activeChapterIndex={activeChapterIndex}
                  activeProjectIndex={activeProjectIndex}
                  projectFilter={projectFilter}
                  copiedEmail={copiedEmail}
                  isInspecting={Boolean(roomState.inspectedPropId) || !sceneReady}
                  isRoomOverview={roomState.roomOverview}
                  reducedMotion={reducedMotion}
                  onProjectFilterChange={handleProjectFilterChange}
                  onSelectProjectIndex={handleSelectProjectIndex}
                  onInspectProject={setSelectedProjectModal}
                  onJumpChapter={handleJumpChapter}
                  onCopyEmail={handleCopyEmail}
                  onReturnToStart={() => handleReturnToStart(true, false)}
                />
              )}

              <WorkstationInteractiveHud
                activeChapterIndex={activeChapterIndex}
                hoveredPropId={selectedProjectModal ? null : hoveredPropId}
                tooltipRef={tooltipRef}
                roomState={roomState}
                reducedMotion={reducedMotion}
                sceneReady={sceneReady}
                onTriggerProp={handleTriggerProp}
                onCloseInspect={handleCloseInspect}
                onResetFreeLook={handleResetFreeLook}
                onJumpInspectTarget={handleJumpInspectTarget}
                onToggleTimeOfDay={handleToggleTimeOfDay}
                onEnterDesk={handleEnterDesk}
                onOpenRoomOverview={handleOpenRoomOverview}
                onReplayEntrance={handleReplayEntrance}
                roomFocusNonce={roomFocusNonce}
              />
            </>
          )}

          {isCompactViewport ? (
            <WorkstationMobileFlow
              mainRef={mobileMainRef}
              activeProjectIndex={activeProjectIndex}
              projectFilter={projectFilter}
              copiedEmail={copiedEmail}
              isInspecting={Boolean(roomState.inspectedPropId) || !sceneReady}
              isRoomOverview={roomState.roomOverview}
              webglError={webglError}
              reducedMotion={reducedMotion}
              onProjectFilterChange={handleProjectFilterChange}
              onSelectProjectIndex={handleSelectProjectIndex}
              onInspectProject={setSelectedProjectModal}
              onJumpChapter={handleJumpChapter}
              onCopyEmail={handleCopyEmail}
              onReturnToStart={() => handleReturnToStart(true, false)}
            />
          ) : (
            /* 460vh responsive virtual scroll runway driving the continuous 3D camera spline on desktop (>= 1024px) */
            <main
              aria-label="Scroll-3D Portfolio Runway"
              className="pointer-events-none relative z-10 h-[460vh] w-full"
            >
              {WORKSTATION_CHAPTERS.map((ch) => (
                <div
                  key={ch.id}
                  id={`chapter-${ch.id}`}
                  style={{ top: `${ch.scrollTarget * 100}%` }}
                  className="sr-only absolute"
                >
                  {ch.code} {ch.title}
                </div>
              ))}
            </main>
          )}
        </>
      ) : (
        <div className="pt-14">
          <ClassicView
            initialStationIndex={activeChapterIndex}
            reducedMotion={reducedMotion}
            onActiveStationChange={handleClassicActiveChange}
            onSelectProject={setSelectedProjectModal}
            onCopyEmail={handleCopyEmail}
            copiedEmail={copiedEmail}
            teleportHandlerRef={classicTeleportRef}
          />
        </div>
      )}

      {selectedProjectModal && (
        <ProjectDetailModal
          project={selectedProjectModal}
          reducedMotion={reducedMotion}
          onClose={handleCloseProjectModal}
          onPrev={
            modalProjectPool.length > 1 ? handlePrevModalProject : undefined
          }
          onNext={
            modalProjectPool.length > 1 ? handleNextModalProject : undefined
          }
          positionLabel={modalPositionLabel}
        />
      )}

      {/* Permanently mounted live regions so screen readers reliably announce toasts and view switches */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {srAnnouncement}
      </div>

      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={`pointer-events-none fixed left-1/2 z-50 -translate-x-1/2 motion-safe:transition-opacity motion-safe:duration-200 ${
          viewMode === "workstation" && roomState.roomOverview
            ? "bottom-[106px] top-auto lg:top-[54px] lg:bottom-auto"
            : "top-[58px] sm:top-[64px]"
        } ${
          toastMessage ? "opacity-100" : "opacity-0"
        }`}
      >
        {toastMessage && (
          <div
            className={`spatial-glass-hud flex w-max max-w-[calc(100vw-24px)] items-center gap-2 rounded-full px-3 py-1.5 font-mono-hud text-[11px] sm:px-4 sm:py-2 sm:text-xs ${
              toastMessage.includes("Daylight")
                ? "border-amber-300/45 text-amber-200 shadow-[0_12px_40px_rgba(245,158,11,0.22)]"
                : toastMessage.includes("Midnight")
                  ? "border-sky-400/45 text-sky-200 shadow-[0_12px_40px_rgba(56,189,248,0.22)]"
                  : "border-emerald-400/45 text-emerald-200 shadow-[0_12px_40px_rgba(16,185,129,0.25)]"
            }`}
          >
            <CheckCircle2
              aria-hidden="true"
              className={`h-4 w-4 shrink-0 ${
                toastMessage.includes("Daylight")
                  ? "text-amber-300"
                  : toastMessage.includes("Midnight")
                    ? "text-sky-300"
                    : "text-emerald-400"
              }`}
            />
            <span className="truncate">{toastMessage}</span>
          </div>
        )}
      </div>
    </div>
  );
}
