"use client";

import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  Box,
  Check,
  ChevronUp,
  CloudRain,
  Compass,
  Cpu,
  Headphones,
  LampDesk,
  Monitor,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Volume2,
  X,
} from "lucide-react";
import { PORTFOLIO_PROFILE } from "@/data/portfolio";
import {
  INTERACTIVE_PROPS,
  INTERACTIVE_PROP_COUNT,
  ROOM_MOOD_LABELS,
  WINDOW_WEATHER_LABELS,
  type InteractivePropId,
} from "@/data/workstationProps";
import type { WorkstationRoomState } from "./WorkstationEngine";

interface WorkstationInteractiveHudProps {
  activeChapterIndex: number;
  hoveredPropId: InteractivePropId | null;
  tooltipRef: React.RefObject<HTMLDivElement | null>;
  roomState: WorkstationRoomState;
  reducedMotion?: boolean;
  sceneReady?: boolean;
  onTriggerProp: (propId: InteractivePropId) => void;
  onCloseInspect: () => void;
  onResetFreeLook: () => void;
  onJumpInspectTarget: (chapterIndex: number, projectId?: string) => void;
  onToggleTimeOfDay?: () => void;
  onEnterDesk?: () => void;
  onOpenRoomOverview?: () => void;
  onReplayEntrance?: () => void;
  roomFocusNonce?: number;
}

const ALL_PROP_LIST = Object.values(INTERACTIVE_PROPS);
const INSPECTABLE_PROPS = ALL_PROP_LIST.filter((p) => p.inspectable);
const STUDIO_TOY_PROPS = ALL_PROP_LIST.filter((p) => !p.inspectable);

const SHORT_TOY_LABELS: Partial<Record<InteractivePropId, string>> = {
  "desk-lamp": "Desk Lamp",
  coffee: "Cà Phê Sữa Đá",
  keyboard: "Mech Keyboard",
  "rotary-dial": "Rotary Dial",
  "pc-tower": "Compute Rig",
  window: "Saigon Window",
  headphones: "Headphones",
  "dot-matrix": "LED Matrix",
  polyhedron: "Core Sculpture",
  plant: "Pothos Plant",
};

export const WorkstationInteractiveHud = memo(function WorkstationInteractiveHud({
  activeChapterIndex,
  hoveredPropId,
  tooltipRef,
  roomState,
  reducedMotion = false,
  sceneReady = true,
  onTriggerProp,
  onCloseInspect,
  onResetFreeLook,
  onJumpInspectTarget,
  onToggleTimeOfDay,
  onEnterDesk,
  onOpenRoomOverview,
  onReplayEntrance,
  roomFocusNonce = 0,
}: WorkstationInteractiveHudProps) {
  const [propDrawerOpen, setPropDrawerOpen] = useState(false);
  const inspectDialogTitleId = useId();
  const inspectCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const propExplorerBtnRef = useRef<HTMLButtonElement | null>(null);
  const enterDeskBtnRef = useRef<HTMLButtonElement | null>(null);
  const pendingFocusRef = useRef<"studio" | "room" | null>(null);
  const lastRoomFocusNonceRef = useRef(roomFocusNonce);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const wasInspectingRef = useRef(false);

  const hoveredMeta = hoveredPropId ? INTERACTIVE_PROPS[hoveredPropId] : null;
  const inspectedMeta = roomState.inspectedPropId
    ? INTERACTIVE_PROPS[roomState.inspectedPropId]
    : null;

  const isIntroChapter = activeChapterIndex === 0;
  const showRoomEntranceBar =
    sceneReady && isIntroChapter && !inspectedMeta && roomState.roomOverview;
  const showStudioBar =
    sceneReady && isIntroChapter && !inspectedMeta && !roomState.roomOverview;
  const isPropDrawerVisible = showStudioBar && propDrawerOpen;

  const entrancePhaseLabel =
    roomState.hasCharacter &&
    (roomState.characterPhase === "walking" ||
      roomState.characterPhase === "turning")
      ? "Walking to desk"
      : roomState.hasCharacter && roomState.characterPhase === "sitting"
        ? "Powering monitors"
        : "45° Studio · Scroll to enter";

  const discoveredSet = useMemo(
    () => new Set(roomState.discoveredIds),
    [roomState.discoveredIds]
  );
  const discoveredCount = roomState.discoveredIds.length;
  const allDiscovered = discoveredCount >= INTERACTIVE_PROP_COUNT;

  // Close Prop Explorer on Escape, and clear stale state when leaving Beat 01
  useEffect(() => {
    if (!propDrawerOpen) return;
    if (!showStudioBar) {
      const raf = window.requestAnimationFrame(() => setPropDrawerOpen(false));
      return () => window.cancelAnimationFrame(raf);
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setPropDrawerOpen(false);
        propExplorerBtnRef.current?.focus({ preventScroll: true });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [propDrawerOpen, showStudioBar]);

  // Capture focus strictly on null -> inspect transition (never overwrite on inspect-to-inspect switch!)
  useEffect(() => {
    const isNowInspecting = Boolean(inspectedMeta);
    if (isNowInspecting && !wasInspectingRef.current) {
      if (!prevFocusRef.current) {
        const active = document.activeElement as HTMLElement | null;
        prevFocusRef.current =
          active && active !== document.body && document.contains(active)
            ? active
            : propExplorerBtnRef.current;
      }
      const raf = window.requestAnimationFrame(() => {
        inspectCloseBtnRef.current?.focus({ preventScroll: true });
      });
      wasInspectingRef.current = true;
      return () => window.cancelAnimationFrame(raf);
    }

    if (!isNowInspecting && wasInspectingRef.current) {
      wasInspectingRef.current = false;
      const prev = prevFocusRef.current;
      prevFocusRef.current = null;
      if (
        prev &&
        typeof prev.focus === "function" &&
        document.contains(prev) &&
        (prev !== propExplorerBtnRef.current || showStudioBar)
      ) {
        prev.focus({ preventScroll: true });
      }
    }
  }, [inspectedMeta, showStudioBar]);

  // Deterministic post-commit keyboard focus transfer after bar swap (post-inert removal)
  useEffect(() => {
    if (roomFocusNonce > lastRoomFocusNonceRef.current && showRoomEntranceBar) {
      lastRoomFocusNonceRef.current = roomFocusNonce;
      pendingFocusRef.current = null;
      enterDeskBtnRef.current?.focus({ preventScroll: true });
      return;
    }
    const target = pendingFocusRef.current;
    if (!target) return;
    if (target === "studio" && showStudioBar) {
      pendingFocusRef.current = null;
      propExplorerBtnRef.current?.focus({ preventScroll: true });
    } else if (target === "room" && showRoomEntranceBar) {
      pendingFocusRef.current = null;
      enterDeskBtnRef.current?.focus({ preventScroll: true });
    }
  }, [showStudioBar, showRoomEntranceBar, roomFocusNonce]);

  const handleEnterDeskClick = () => {
    pendingFocusRef.current = "studio";
    onEnterDesk?.();
  };

  const handleOpenRoomOverviewClick = () => {
    setPropDrawerOpen(false);
    pendingFocusRef.current = "room";
    onOpenRoomOverview?.();
  };

  const handleResetAngleClick = () => {
    onResetFreeLook();
    enterDeskBtnRef.current?.focus({ preventScroll: true });
  };

  const handleResetViewClick = () => {
    onResetFreeLook();
    propExplorerBtnRef.current?.focus({ preventScroll: true });
  };

  const accentDotClass =
    hoveredMeta?.accent === "cyan"
      ? "bg-sky-400 shadow-[0_0_8px_#38BDF8]"
      : hoveredMeta?.accent === "amber"
        ? "bg-amber-400 shadow-[0_0_8px_#F59E0B]"
        : "bg-emerald-400 shadow-[0_0_8px_#10B981]";

  const showTooltip = Boolean(sceneReady && hoveredMeta && !inspectedMeta);

  return (
    <div
      inert={!sceneReady}
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
    >
      {/* 1. Zero-Rerender Cursor-Following Glass Tooltip (positioned imperatively via transform: translate3d) */}
      <div
        ref={tooltipRef}
        aria-hidden="true"
        style={{ transform: "translate3d(-9999px, -9999px, 0)" }}
        className={`spatial-glass-hud pointer-events-none fixed top-0 left-0 max-w-[276px] rounded-xl border-white/15 px-3 py-2 shadow-[0_12px_36px_rgba(0,0,0,0.68)] motion-safe:transition-opacity motion-safe:duration-150 will-change-transform ${
          showTooltip ? "opacity-100" : "opacity-0"
        }`}
      >
        {hoveredMeta && (
          <>
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${accentDotClass}`}
              />
              <span className="truncate font-display text-xs font-semibold text-slate-100">
                {hoveredMeta.label}
              </span>
            </div>
            <p className="mt-0.5 whitespace-nowrap font-mono-hud text-[9.5px] tracking-[0.07em] text-slate-300/90">
              {hoveredMeta.actionHint}
            </p>
          </>
        )}
      </div>

      {/* 2. Wall & Desk Prop Inspect Focus Dialog (solid high-contrast dark glass, centered bottom on mobile/tablet) */}
      {inspectedMeta && inspectedMeta.inspectable && (
        <aside
          role="dialog"
          aria-modal="false"
          aria-labelledby={inspectDialogTitleId}
          className={`pointer-events-none fixed inset-0 flex w-full items-end justify-center px-3.5 pt-16 pb-4 sm:px-6 lg:inset-y-0 lg:w-[44%] lg:items-center lg:pb-6 ${
            inspectedMeta.cardSide === "right"
              ? "lg:right-0 lg:left-auto lg:justify-end xl:pr-12"
              : "lg:right-auto lg:left-0 lg:justify-start xl:pl-12"
          }`}
        >
          <div
            data-lenis-prevent
            className="spatial-glass bg-none bg-[#070B11]/95 pointer-events-auto flex max-h-[46dvh] w-full max-w-[440px] flex-col gap-3 overflow-y-auto overscroll-contain rounded-2xl p-4 custom-scrollbar sm:p-5 lg:max-h-[82vh]"
          >
            <div className="flex items-center justify-between gap-3">
              <span
                className={`inline-flex items-center gap-1.5 font-mono-hud text-[10px] tracking-[0.18em] uppercase ${
                  inspectedMeta.accent === "amber"
                    ? "text-amber-300"
                    : inspectedMeta.accent === "cyan"
                      ? "text-sky-300"
                      : "text-emerald-300"
                }`}
              >
                <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{inspectedMeta.inspectEyebrow}</span>
              </span>

              <button
                ref={inspectCloseBtnRef}
                type="button"
                onClick={onCloseInspect}
                aria-label="Close inspect card and return to workstation"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 font-mono-hud text-[10px] tracking-[0.12em] text-slate-200 uppercase transition hover:border-emerald-400/50 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
              >
                <X aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Close</span>
                <kbd aria-hidden="true" className="hidden opacity-60 lg:inline">
                  ESC
                </kbd>
              </button>
            </div>

            <div>
              <h2
                id={inspectDialogTitleId}
                className="font-display text-xl font-bold tracking-tight text-white"
              >
                {inspectedMeta.inspectTitle}
              </h2>
              {inspectedMeta.inspectSubtitle && (
                <p className="mt-1 font-mono-hud text-[11px] text-slate-400">
                  {inspectedMeta.inspectSubtitle}
                </p>
              )}
            </div>

            {inspectedMeta.inspectBullets && (
              <ul className="space-y-2 border-l border-white/15 pl-3.5 text-[13px] leading-relaxed text-slate-200/95">
                {inspectedMeta.inspectBullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            )}

            <div className="mt-1 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
              {inspectedMeta.inspectLinkUrl && (
                <a
                  href={inspectedMeta.inspectLinkUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-400 to-sky-400 px-3 py-1.5 font-mono-hud text-[10.5px] font-semibold tracking-[0.08em] text-[#05100C] uppercase transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                >
                  <span>{inspectedMeta.inspectLinkLabel ?? "Open Link"}</span>
                  <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
                </a>
              )}

              {inspectedMeta.inspectSecondaryUrl && (
                <a
                  href={inspectedMeta.inspectSecondaryUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/10 px-3 py-1.5 font-mono-hud text-[10.5px] tracking-[0.08em] text-sky-200 uppercase transition hover:border-sky-400/60 hover:bg-sky-500/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                >
                  <span>
                    {inspectedMeta.inspectSecondaryLabel ?? "Evidence"}
                  </span>
                  <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
                </a>
              )}

              {typeof inspectedMeta.jumpChapterIndex === "number" && (
                <button
                  type="button"
                  onClick={() => {
                    const idx = inspectedMeta.jumpChapterIndex!;
                    const prjId = inspectedMeta.jumpProjectId;
                    prevFocusRef.current = null;
                    onCloseInspect();
                    onJumpInspectTarget(idx, prjId);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 font-mono-hud text-[10.5px] tracking-[0.08em] text-slate-200 uppercase transition hover:border-emerald-400/50 hover:text-emerald-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                >
                  <span>
                    {inspectedMeta.jumpChapterLabel ?? "Open Section"}
                  </span>
                </button>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Transparent click-catcher behind open Prop Explorer so outside taps dismiss cleanly without triggering 3D props */}
      {isPropDrawerVisible && (
        <div
          aria-hidden="true"
          onPointerDown={(e) => {
            e.stopPropagation();
            setPropDrawerOpen(false);
          }}
          className="pointer-events-auto fixed inset-0 z-0"
        />
      )}

      {/* 3A-Top. First-Impression Recruiter Identity Block in open negative space during 45° Room View */}
      <div
        aria-hidden={!showRoomEntranceBar}
        inert={!showRoomEntranceBar}
        className={`pointer-events-none fixed inset-x-4 top-[58px] z-10 flex flex-col items-center text-center motion-safe:transition-all motion-safe:duration-200 [@media(max-height:500px)]:hidden sm:top-[68px] lg:inset-x-auto lg:top-[68px] lg:left-4 lg:max-w-[228px] lg:items-start lg:rounded-2xl lg:border lg:border-white/10 lg:bg-[#070B11]/72 lg:px-3.5 lg:py-2.5 lg:text-left lg:backdrop-blur-md xl:top-[76px] xl:left-6 xl:max-w-[272px] xl:rounded-none xl:border-0 xl:bg-transparent xl:p-0 xl:backdrop-blur-none ${
          showRoomEntranceBar
            ? "translate-y-0 opacity-100"
            : "-translate-y-2 opacity-0"
        }`}
      >
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-[#070B11]/75 px-2.5 py-0.5 font-mono-hud text-[9.5px] tracking-[0.16em] text-emerald-300 uppercase backdrop-blur-md">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#10B981]"
          />
          <span>Open to AI &amp; Full-Stack Roles</span>
        </span>
        <p className="mt-2 font-display text-2xl font-bold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.7)] sm:text-3xl lg:text-2xl">
          {PORTFOLIO_PROFILE.name}
        </p>
        <p className="mt-0.5 font-display text-xs font-medium text-emerald-200/95 sm:text-sm">
          {PORTFOLIO_PROFILE.role}
        </p>
        <p className="mt-1 font-mono-hud text-[9.5px] tracking-[0.07em] text-slate-300/85 uppercase sm:text-[10px] sm:tracking-[0.1em]">
          <span className="whitespace-nowrap">SGU IT &apos;27</span> ·{" "}
          <span className="whitespace-nowrap">WorldQuant BRAIN</span> ·{" "}
          <span className="whitespace-nowrap">TOEIC 695</span> ·{" "}
          <span className="whitespace-nowrap">Top 25 VHE</span>
        </p>
        {!reducedMotion && (
          <p className="mt-1.5 hidden font-mono-hud text-[9.5px] tracking-[0.12em] text-slate-400 uppercase lg:block">
            Drag to orbit · Scroll or Enter Desk
          </p>
        )}
      </div>

      {/* 3A-Bottom. Beat 01 45° Isometric Room Entrance Bar (Desktop + Mobile, Zero-Occlusion) */}
      <div
        aria-hidden={!showRoomEntranceBar}
        inert={!showRoomEntranceBar}
        className={`fixed right-3 bottom-4 left-3 z-10 flex flex-col items-center gap-1.5 motion-safe:transition-all motion-safe:duration-200 ${
          showRoomEntranceBar
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-3 opacity-0"
        }`}
      >
        {/* Mobile status / scroll affordance above the bottom bar */}
        <div className="inline-flex items-center gap-1.5 font-mono-hud text-[9.5px] tracking-[0.14em] text-slate-300/90 uppercase sm:hidden">
          {roomState.characterPhase === "working" ? (
            <ArrowDown
              aria-hidden="true"
              className="h-3 w-3 text-emerald-400 motion-safe:animate-bounce"
            />
          ) : (
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-amber-300 motion-safe:animate-pulse"
            />
          )}
          <span>{entrancePhaseLabel}</span>
        </div>

        <div
          className={`spatial-glass-hud flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-full px-2 py-1.5 shadow-[0_16px_48px_rgba(0,0,0,0.68)] sm:gap-2 sm:px-2.5 ${
            showRoomEntranceBar ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          <span className="hidden items-center gap-1.5 pl-2 font-mono-hud text-[10px] tracking-[0.14em] text-slate-300 uppercase sm:inline-flex">
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                roomState.characterPhase === "working"
                  ? "bg-emerald-400 shadow-[0_0_8px_#10B981]"
                  : "bg-amber-300 motion-safe:animate-pulse"
              }`}
            />
            <span>{entrancePhaseLabel}</span>
          </span>

          {onEnterDesk && (
            <button
              ref={enterDeskBtnRef}
              data-room-enter-desk="true"
              type="button"
              onClick={handleEnterDeskClick}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-400 to-sky-400 px-3.5 py-1.5 font-mono-hud text-[10.5px] font-semibold tracking-[0.12em] text-[#05100C] uppercase transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
            >
              <Monitor aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Enter Desk</span>
            </button>
          )}

          {/* Canonical mobile-only Day/Night toggle (< sm); sm+ uses the persistent top header button */}
          {onToggleTimeOfDay && (
            <button
              type="button"
              onClick={onToggleTimeOfDay}
              aria-pressed={roomState.timeOfDay === "night"}
              aria-label={
                roomState.timeOfDay === "day"
                  ? "Day mode, switch studio to Night"
                  : "Night mode, switch studio to Day"
              }
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono-hud text-[10px] tracking-[0.12em] uppercase transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:hidden ${
                roomState.timeOfDay === "day"
                  ? "border-amber-300/45 bg-amber-400/15 text-amber-200 hover:border-amber-300 hover:text-white"
                  : "border-sky-400/40 bg-sky-500/15 text-sky-200 hover:border-sky-300 hover:text-white"
              }`}
            >
              {roomState.timeOfDay === "day" ? (
                <>
                  <Sun aria-hidden="true" className="h-3.5 w-3.5 text-amber-300" />
                  <span>Day</span>
                </>
              ) : (
                <>
                  <Moon aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
                  <span>Night</span>
                </>
              )}
            </button>
          )}

          {onReplayEntrance && roomState.hasCharacter && !reducedMotion && (
            <button
              type="button"
              onClick={onReplayEntrance}
              title="Replay walk-in entrance"
              aria-label="Replay character walk-in entrance"
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-2.5 py-1.5 font-mono-hud text-[10px] tracking-[0.1em] text-slate-200 uppercase transition hover:border-emerald-400/45 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
            >
              <RotateCcw aria-hidden="true" className="h-3.5 w-3.5 text-emerald-300" />
              <span className="hidden md:inline">Replay</span>
            </button>
          )}

          {roomState.freeLookActive && (
            <button
              type="button"
              onClick={handleResetAngleClick}
              aria-label="Reset Angle, restore 45-degree room camera"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 font-mono-hud text-[10px] tracking-[0.1em] text-sky-200 uppercase transition hover:border-sky-300 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
            >
              <span>Reset Angle</span>
            </button>
          )}
        </div>
      </div>

      {/* 3B. Beat 01 Desk Studio Interactive Discovery Popover & Quick Controls (Desktop + Compact Mobile) */}
      <div
        aria-hidden={!showStudioBar}
        inert={!showStudioBar}
        className={`fixed right-2 bottom-[104px] left-2 z-10 flex items-end justify-between gap-1 motion-safe:transition-all motion-safe:duration-200 [@media(max-height:460px)]:bottom-[54px] sm:right-3 sm:bottom-24 sm:left-3 sm:gap-2 lg:right-5 lg:bottom-4 lg:left-5 lg:gap-4 ${
          showStudioBar
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-3 opacity-0"
        }`}
      >
        {/* Left: Keyboard-Accessible Prop Explorer Popover + Room 45° Return + Free-Look Reset */}
        <div className="relative flex shrink-0 items-center gap-1 sm:gap-2">
          <button
            ref={propExplorerBtnRef}
            type="button"
            aria-expanded={isPropDrawerVisible}
            aria-controls="studio-prop-explorer"
            onClick={() => setPropDrawerOpen((open) => !open)}
            className={`spatial-glass-hud inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded-full px-2 py-1.5 font-mono-hud text-[9.5px] tracking-[0.06em] uppercase transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:min-h-[38px] sm:gap-2 sm:px-3 sm:text-[10px] sm:tracking-[0.12em] ${
              showStudioBar ? "pointer-events-auto" : "pointer-events-none"
            } ${
              allDiscovered
                ? "border-emerald-400/50 text-emerald-200"
                : "text-slate-200 hover:border-emerald-400/45 hover:text-white"
            }`}
          >
            <Compass aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>
              Props{" "}
              <span className="text-emerald-300">
                {discoveredCount}/{INTERACTIVE_PROP_COUNT}
              </span>
            </span>
            <ChevronUp
              aria-hidden="true"
              className={`hidden h-3 w-3 shrink-0 text-slate-400 transition-transform sm:block ${
                isPropDrawerVisible ? "rotate-180" : ""
              }`}
            />
            {!reducedMotion && (
              <>
                <span className="hidden text-slate-600 2xl:inline">·</span>
                <span className="hidden text-slate-400 2xl:inline">
                  Click props · Drag to look
                </span>
              </>
            )}
          </button>

          {onOpenRoomOverview && roomState.hasRoom && (
            <button
              type="button"
              onClick={handleOpenRoomOverviewClick}
              title="Zoom out to 45° isometric room view"
              aria-label="Room 45 degrees, zoom out to isometric room view"
              className={`spatial-glass-hud inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-1.5 font-mono-hud text-[9.5px] tracking-[0.06em] text-slate-200 uppercase transition hover:border-amber-300/50 hover:text-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:min-h-[38px] sm:gap-1.5 sm:px-3 sm:text-[10px] sm:tracking-[0.11em] ${
                showStudioBar ? "pointer-events-auto" : "pointer-events-none"
              }`}
            >
              <Box aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span className="sm:hidden">45°</span>
              <span className="hidden sm:inline">Room 45°</span>
            </button>
          )}

          {isPropDrawerVisible && (
            <div
              id="studio-prop-explorer"
              data-lenis-prevent
              className="spatial-glass bg-none bg-[#070B11]/95 pointer-events-auto absolute bottom-11 left-0 w-[calc(100vw-16px)] max-w-[360px] rounded-2xl p-3.5 shadow-[0_20px_60px_rgba(0,0,0,0.82)] sm:w-[336px]"
            >
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                <span className="font-mono-hud text-[10px] tracking-[0.16em] text-emerald-300 uppercase">
                  Interactive Studio ({discoveredCount}/{INTERACTIVE_PROP_COUNT})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPropDrawerOpen(false);
                    propExplorerBtnRef.current?.focus({ preventScroll: true });
                  }}
                  aria-label="Close studio props menu"
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-2.5 max-h-[max(96px,min(44dvh,calc(100dvh-14.5rem)))] space-y-2.5 overflow-y-auto overscroll-contain pr-1 custom-scrollbar [@media(max-height:460px)]:max-h-[min(144px,calc(100dvh-15rem))] lg:max-h-[58vh]">
                <div>
                  <p className="mb-1.5 font-mono-hud text-[9px] tracking-[0.16em] text-slate-400 uppercase">
                    Inspectable Stories ({INSPECTABLE_PROPS.length})
                  </p>
                  <div className="space-y-1">
                    {INSPECTABLE_PROPS.map((prop) => {
                      const seen = discoveredSet.has(prop.id);
                      return (
                        <button
                          key={prop.id}
                          type="button"
                          onClick={() => {
                            prevFocusRef.current = propExplorerBtnRef.current;
                            setPropDrawerOpen(false);
                            onTriggerProp(prop.id);
                          }}
                          className="flex min-h-[36px] w-full items-center justify-between gap-2 rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-1.5 text-left transition hover:border-sky-400/45 hover:bg-sky-500/10 focus-visible:outline-2 focus-visible:outline-sky-400"
                        >
                          <span className="truncate font-display text-xs font-medium text-slate-100">
                            {prop.label}
                          </span>
                          {seen ? (
                            <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          ) : (
                            <span className="shrink-0 font-mono-hud text-[9px] text-sky-300 uppercase">
                              Zoom
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 font-mono-hud text-[9px] tracking-[0.16em] text-slate-400 uppercase">
                    Desk &amp; Wall Interactions ({STUDIO_TOY_PROPS.length})
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {STUDIO_TOY_PROPS.map((prop) => {
                      const seen = discoveredSet.has(prop.id);
                      const shortLabel = SHORT_TOY_LABELS[prop.id] ?? prop.label;
                      return (
                        <button
                          key={prop.id}
                          type="button"
                          title={prop.label}
                          onClick={() => onTriggerProp(prop.id)}
                          className={`flex min-h-[36px] items-center justify-between gap-1 rounded-lg border px-2.5 py-1.5 text-left transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                            seen
                              ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-100"
                              : "border-white/8 bg-white/[0.03] text-slate-200 hover:border-emerald-400/40 hover:bg-white/[0.07]"
                          }`}
                        >
                          <span className="truncate font-mono-hud text-[9.5px] uppercase">
                            {shortLabel}
                          </span>
                          {seen && (
                            <Check aria-hidden="true" className="h-3 w-3 shrink-0 text-emerald-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {roomState.freeLookActive && (
            <button
              type="button"
              onClick={handleResetViewClick}
              aria-label="Reset View, restore default desk camera angle"
              className={`spatial-glass-hud absolute -top-11 left-0 inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-full border-sky-400/40 px-2.5 py-1.5 font-mono-hud text-[10px] tracking-[0.1em] text-sky-200 uppercase transition hover:border-sky-300 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:static sm:min-h-[38px] sm:px-3 ${
                showStudioBar ? "pointer-events-auto" : "pointer-events-none"
              }`}
            >
              <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Reset View</span>
            </button>
          )}
        </div>

        {/* Right: Direct Studio Controls (Synced 1:1 with 3D Props, >= 36px touch targets, single canonical Day/Night) */}
        <div
          className={`spatial-glass-hud flex shrink-0 items-center gap-0 rounded-full p-0.5 font-mono-hud text-[10px] tracking-[0.1em] sm:gap-1 sm:p-1 ${
            showStudioBar ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          {/* Mobile-only Day/Night toggle (< sm); sm+ uses the persistent header Day/Night control */}
          {onToggleTimeOfDay && (
            <button
              type="button"
              onClick={onToggleTimeOfDay}
              aria-pressed={roomState.timeOfDay === "night"}
              title={
                roomState.timeOfDay === "day"
                  ? "Daylight Mode (Switch to Night)"
                  : "Night Mode (Switch to Day)"
              }
              aria-label={
                roomState.timeOfDay === "day"
                  ? "Day mode, switch studio to Night"
                  : "Night mode, switch studio to Day"
              }
              className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full uppercase transition focus-visible:outline-2 focus-visible:outline-sky-400 sm:hidden ${
                roomState.timeOfDay === "day"
                  ? "bg-amber-400/20 text-amber-200 ring-1 ring-amber-300/40"
                  : "bg-sky-500/15 text-sky-200 ring-1 ring-sky-400/35"
              }`}
            >
              {roomState.timeOfDay === "day" ? (
                <Sun aria-hidden="true" className="h-3.5 w-3.5 text-amber-300" />
              ) : (
                <Moon aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onTriggerProp("desk-lamp")}
            title={`Lighting Mood: ${ROOM_MOOD_LABELS[roomState.mood]}`}
            aria-label={`${roomState.mood} lighting mood, cycle studio lamp mood`}
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-full px-1.5 py-1.5 text-slate-300 uppercase transition hover:bg-white/10 hover:text-amber-200 focus-visible:outline-2 focus-visible:outline-sky-400 sm:px-2.5"
          >
            <LampDesk aria-hidden="true" className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden xl:inline">{roomState.mood}</span>
          </button>

          <button
            type="button"
            onClick={() => onTriggerProp("window")}
            title={`Saigon Window: ${WINDOW_WEATHER_LABELS[roomState.weather]}`}
            aria-label={`${roomState.weather} weather, switch Saigon window weather`}
            className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-full px-1.5 py-1.5 uppercase transition focus-visible:outline-2 focus-visible:outline-sky-400 sm:px-2.5 ${
              roomState.weather !== "clear"
                ? "bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40"
                : "text-slate-300 hover:bg-white/10 hover:text-sky-200"
            }`}
          >
            <CloudRain aria-hidden="true" className="h-3.5 w-3.5 text-sky-400" />
            <span className="hidden xl:inline">{roomState.weather}</span>
          </button>

          <button
            type="button"
            onClick={() => onTriggerProp("pc-tower")}
            aria-pressed={roomState.pcOverclocked}
            title="Toggle Stealth PC AI Overclock"
            aria-label={
              roomState.pcOverclocked
                ? "OC overclock enabled, disable Stealth PC overclock"
                : "Rig silent mode, enable Stealth PC overclock"
            }
            className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-full px-1.5 py-1.5 uppercase transition focus-visible:outline-2 focus-visible:outline-sky-400 sm:px-2.5 ${
              roomState.pcOverclocked
                ? "bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/45"
                : "text-slate-300 hover:bg-white/10 hover:text-emerald-200"
            }`}
          >
            <Cpu aria-hidden="true" className="h-3.5 w-3.5 text-emerald-400" />
            <span className="hidden xl:inline">
              {roomState.pcOverclocked ? "OC" : "Rig"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onTriggerProp("headphones")}
            aria-pressed={roomState.ambientAudio}
            title="Toggle Midnight Studio Ambient Audio"
            aria-label={
              roomState.ambientAudio
                ? "Audio on, mute studio ambient audio"
                : "Lo-Fi off, enable studio ambient audio"
            }
            className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-full px-1.5 py-1.5 uppercase transition focus-visible:outline-2 focus-visible:outline-sky-400 sm:px-2.5 ${
              roomState.ambientAudio
                ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/45"
                : "text-slate-300 hover:bg-white/10 hover:text-emerald-200"
            }`}
          >
            {roomState.ambientAudio ? (
              <Volume2 aria-hidden="true" className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Headphones aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
            )}
            <span className="hidden xl:inline">
              {roomState.ambientAudio ? "Audio" : "Lo-Fi"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
});
