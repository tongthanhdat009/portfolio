"use client";

import { memo, useEffect, useRef, useState } from "react";
import { FileDown } from "lucide-react";
import { PORTFOLIO_PROFILE, type ProjectFilterTab } from "@/data/portfolio";
import type { InteractivePropId } from "@/data/workstationProps";
import type {
  StudioLoadProgress,
  WorkstationEngine,
  WorkstationRoomState,
} from "./WorkstationEngine";
import { WorkstationPreloader } from "./WorkstationPreloader";

interface WorkstationCanvasProps {
  activeProjectIndex: number;
  projectFilter: ProjectFilterTab;
  reducedMotion: boolean;
  compactViewport: boolean;
  paused?: boolean;
  getInitialScrollProgress?: () => number;
  getStartInRoomOverview?: () => boolean;
  initialRoomStateRef?: React.RefObject<Partial<WorkstationRoomState>>;
  engineRef: React.MutableRefObject<WorkstationEngine | null>;
  onHoverPropChange?: (propId: InteractivePropId | null) => void;
  onHoverCoordsMove?: (x: number, y: number) => void;
  onRoomStateChange?: (state: WorkstationRoomState) => void;
  onPropFeedback?: (propId: InteractivePropId, message: string) => void;
  onRotaryStep?: (delta: 1 | -1) => void;
  onReadyChange?: (ready: boolean) => void;
  onWebGLErrorChange?: (hasError: boolean) => void;
  onWebGLUnavailable?: () => void;
  onContextRestored?: () => void;
  onSwitchToClassic?: () => void;
}

const INITIAL_LOAD_PROGRESS: StudioLoadProgress = {
  percent: 8,
  stage: "fetching",
  label: "Loading 3D studio assets",
  loadedBytes: 0,
  totalBytes: 0,
};

export const WorkstationCanvas = memo(function WorkstationCanvas({
  activeProjectIndex,
  projectFilter,
  reducedMotion,
  compactViewport,
  paused = false,
  getInitialScrollProgress,
  getStartInRoomOverview,
  initialRoomStateRef,
  engineRef,
  onHoverPropChange,
  onHoverCoordsMove,
  onRoomStateChange,
  onPropFeedback,
  onRotaryStep,
  onReadyChange,
  onWebGLErrorChange,
  onWebGLUnavailable,
  onContextRestored,
  onSwitchToClassic,
}: WorkstationCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fallbackCtaRef = useRef<HTMLButtonElement | null>(null);
  const loadedRef = useRef(false);
  const pausedRef = useRef(paused);
  const activeProjectIndexRef = useRef(activeProjectIndex);
  const projectFilterRef = useRef(projectFilter);
  const reducedMotionRef = useRef(reducedMotion);
  const compactViewportRef = useRef(compactViewport);
  const preloaderExitTimerRef = useRef<number | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [preloaderMounted, setPreloaderMounted] = useState(true);
  const [loadProgress, setLoadProgress] = useState<StudioLoadProgress>(
    INITIAL_LOAD_PROGRESS
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const callbacksRef = useRef({
    onHoverPropChange,
    onHoverCoordsMove,
    onRoomStateChange,
    onPropFeedback,
    onRotaryStep,
    onReadyChange,
    onWebGLErrorChange,
    onWebGLUnavailable,
    onContextRestored,
    getInitialScrollProgress,
    getStartInRoomOverview,
  });

  useEffect(() => {
    callbacksRef.current = {
      onHoverPropChange,
      onHoverCoordsMove,
      onRoomStateChange,
      onPropFeedback,
      onRotaryStep,
      onReadyChange,
      onWebGLErrorChange,
      onWebGLUnavailable,
      onContextRestored,
      getInitialScrollProgress,
      getStartInRoomOverview,
    };
  }, [
    onHoverPropChange,
    onHoverCoordsMove,
    onRoomStateChange,
    onPropFeedback,
    onRotaryStep,
    onReadyChange,
    onWebGLErrorChange,
    onWebGLUnavailable,
    onContextRestored,
    getInitialScrollProgress,
    getStartInRoomOverview,
  ]);

  useEffect(() => {
    pausedRef.current = paused;
    engineRef.current?.setPaused(paused);
  }, [paused, engineRef]);

  useEffect(() => {
    activeProjectIndexRef.current = activeProjectIndex;
    engineRef.current?.setActiveProjectIndex(activeProjectIndex);
  }, [activeProjectIndex, engineRef]);

  useEffect(() => {
    projectFilterRef.current = projectFilter;
    engineRef.current?.setProjectFilter(projectFilter);
  }, [projectFilter, engineRef]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
    engineRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion, engineRef]);

  useEffect(() => {
    compactViewportRef.current = compactViewport;
    engineRef.current?.setCompactViewport(compactViewport);
  }, [compactViewport, engineRef]);

  useEffect(() => {
    if (errorMessage && !paused) {
      fallbackCtaRef.current?.focus({ preventScroll: true });
    }
  }, [errorMessage, paused]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let mountedEngine: WorkstationEngine | null = null;
    loadedRef.current = false;

    void import("./WorkstationEngine")
      .then(({ WorkstationEngine: EngineCtor }) => {
        if (cancelled) return;
        const startInRoomOverview = callbacksRef.current.getStartInRoomOverview
          ? callbacksRef.current.getStartInRoomOverview()
          : true;

        const engine = new EngineCtor({
          container,
          reducedMotion: reducedMotionRef.current,
          compactViewport: compactViewportRef.current,
          startInRoomOverview,
          initialRoomState: initialRoomStateRef?.current,
          onLoadProgress: (progress) => {
            if (!cancelled) setLoadProgress(progress);
          },
          onReady: () => {
            if (cancelled) return;
            loadedRef.current = true;
            setErrorMessage(null);
            setIsReady(true);
            if (preloaderExitTimerRef.current !== null) {
              window.clearTimeout(preloaderExitTimerRef.current);
            }
            if (reducedMotionRef.current) {
              setPreloaderMounted(false);
            } else {
              preloaderExitTimerRef.current = window.setTimeout(() => {
                preloaderExitTimerRef.current = null;
                setPreloaderMounted(false);
              }, 320);
            }
            callbacksRef.current.onReadyChange?.(true);
            callbacksRef.current.onWebGLErrorChange?.(false);
          },
          onError: (reason) => {
            if (cancelled) return;
            setPreloaderMounted(false);
            callbacksRef.current.onReadyChange?.(false);
            callbacksRef.current.onWebGLErrorChange?.(true);
            if (reason.startsWith("WEBGL_UNAVAILABLE:")) {
              callbacksRef.current.onWebGLUnavailable?.();
              setErrorMessage(reason.replace("WEBGL_UNAVAILABLE:", "").trim());
            } else {
              setErrorMessage(reason);
            }
          },
          onContextRestored: () => {
            if (cancelled) return;
            setErrorMessage(null);
            callbacksRef.current.onWebGLErrorChange?.(false);
            if (loadedRef.current) {
              setIsReady(true);
              callbacksRef.current.onReadyChange?.(true);
            }
            callbacksRef.current.onContextRestored?.();
          },
          onHoverPropChange: (propId) => {
            callbacksRef.current.onHoverPropChange?.(propId);
          },
          onHoverCoordsMove: (x, y) => {
            callbacksRef.current.onHoverCoordsMove?.(x, y);
          },
          onRoomStateChange: (state) => {
            callbacksRef.current.onRoomStateChange?.(state);
          },
          onPropFeedback: (propId, message) => {
            callbacksRef.current.onPropFeedback?.(propId, message);
          },
          onRotaryStep: (delta) => {
            callbacksRef.current.onRotaryStep?.(delta);
          },
        });

        mountedEngine = engine;
        const initialP = callbacksRef.current.getInitialScrollProgress
          ? callbacksRef.current.getInitialScrollProgress()
          : Math.max(
              0,
              Math.min(
                1,
                window.scrollY /
                  Math.max(
                    1,
                    document.documentElement.scrollHeight - window.innerHeight
                  )
              )
            );
        engine.snapScrollProgress(initialP);
        engine.setProjectFilter(projectFilterRef.current);
        engine.setActiveProjectIndex(activeProjectIndexRef.current);
        if (pausedRef.current) {
          engine.setPaused(true);
        }
        engineRef.current = engine;
      })
      .catch((err) => {
        if (cancelled) return;
        setPreloaderMounted(false);
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Failed to initialize 3D studio engine."
        );
        callbacksRef.current.onReadyChange?.(false);
        callbacksRef.current.onWebGLErrorChange?.(true);
      });

    return () => {
      cancelled = true;
      if (preloaderExitTimerRef.current !== null) {
        window.clearTimeout(preloaderExitTimerRef.current);
        preloaderExitTimerRef.current = null;
      }
      engineRef.current = null;
      mountedEngine?.dispose();
    };
    // Mount WebGL context once; dynamic props sync via dedicated effects above
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div
        aria-hidden={paused}
        className={`fixed inset-0 z-0 overflow-hidden bg-[#06080C] ${
          paused ? "hidden" : ""
        }`}
      >
        <div
          ref={containerRef}
          role="region"
          aria-label="Interactive 3D Quant Command Desk Workstation"
          className={`h-full w-full ${isReady ? "opacity-100" : "opacity-0"}`}
        />
      </div>

      {/* Rendered at z-[35]: architectural Studio Preloader strictly below WorkstationHeader (z-40) */}
      {!paused && preloaderMounted && !errorMessage && (
        <WorkstationPreloader
          progress={loadProgress}
          exiting={isReady}
          onSwitchToClassic={onSwitchToClassic}
        />
      )}

      {!paused && errorMessage && (
        <div
          role="alert"
          className="fixed inset-0 z-[35] flex items-center justify-center bg-[#06080C]/95 p-6 backdrop-blur-md"
        >
          <div className="spatial-glass bg-none bg-[#070B11]/95 max-w-md rounded-2xl p-6 text-center">
            <p className="font-mono-hud text-xs tracking-widest text-amber-400 uppercase">
              WEBGL FALLBACK
            </p>
            <p className="mt-2 text-sm text-slate-300">{errorMessage}</p>
            <p className="mt-3 text-xs text-slate-400">
              Switch to Classic View to browse all projects, experience, and
              credentials without WebGL.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {onSwitchToClassic && (
                <button
                  ref={fallbackCtaRef}
                  type="button"
                  onClick={onSwitchToClassic}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-full bg-gradient-to-r from-emerald-400 to-sky-400 px-4 py-2 font-mono-hud text-[11px] font-semibold tracking-[0.12em] text-[#05100C] uppercase transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                >
                  Switch to Classic View
                </button>
              )}
              <a
                href={PORTFOLIO_PROFILE.resumeUrl}
                download={PORTFOLIO_PROFILE.resumeFilename}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 font-mono-hud text-[11px] font-medium tracking-[0.12em] text-slate-200 uppercase transition hover:border-emerald-400/50 hover:text-emerald-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
              >
                <FileDown aria-hidden="true" className="h-3.5 w-3.5 text-emerald-400" />
                <span>Resume PDF</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
});
