"use client";

import { memo, useEffect, useRef, useState, type MouseEvent } from "react";
import {
  ChevronDown,
  FileDown,
  Layers,
  Monitor,
  Moon,
  Sun,
  Volume2,
} from "lucide-react";
import { PORTFOLIO_PROFILE } from "@/data/portfolio";
import { WORKSTATION_CHAPTERS } from "@/data/workstationConfig";
import type { TimeOfDay } from "./WorkstationEngine";

interface WorkstationHeaderProps {
  viewMode: "workstation" | "classic";
  activeChapterIndex: number;
  scrollPercentRef: React.RefObject<HTMLSpanElement | null>;
  ambientAudio?: boolean;
  timeOfDay?: TimeOfDay;
  webglError?: boolean;
  onToggleAudio?: () => void;
  onToggleTimeOfDay?: () => void;
  onJumpChapter: (index: number) => void;
  onToggleViewMode: () => void;
}

function handleAnchorJump(
  event: MouseEvent<HTMLAnchorElement>,
  index: number,
  onJumpChapter: (index: number) => void
) {
  if (
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    event.button !== 0
  ) {
    return;
  }
  event.preventDefault();
  onJumpChapter(index);
}

export const WorkstationHeader = memo(function WorkstationHeader({
  viewMode,
  activeChapterIndex,
  scrollPercentRef,
  ambientAudio = false,
  timeOfDay = "day",
  webglError = false,
  onToggleAudio,
  onToggleTimeOfDay,
  onJumpChapter,
  onToggleViewMode,
}: WorkstationHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileNavRef = useRef<HTMLElement | null>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement | null>(null);
  const cvLinkRef = useRef<HTMLAnchorElement | null>(null);

  const activeChapter =
    WORKSTATION_CHAPTERS[activeChapterIndex] ?? WORKSTATION_CHAPTERS[0];

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setMobileMenuOpen(false);
        mobileTriggerRef.current?.focus({ preventScroll: true });
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && !mobileNavRef.current?.contains(target)) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [mobileMenuOpen]);

  return (
    <header className="pointer-events-none fixed top-0 right-0 left-0 z-40 px-2.5 pt-2.5 sm:px-6 sm:pt-3">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-1 sm:gap-3">
        {/* Left Identity Pill */}
        <a
          href="#intro"
          onClick={(e) => {
            setMobileMenuOpen(false);
            handleAnchorJump(e, 0, onJumpChapter);
          }}
          className="spatial-glass-hud pointer-events-auto flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-2 py-1.5 text-left transition hover:border-emerald-400/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:gap-2.5 sm:px-3.5 sm:py-2"
        >
          <span
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_10px_#10B981]"
          />
          <span className="whitespace-nowrap font-display text-[10.5px] font-semibold tracking-wide text-slate-100 sm:text-sm">
            {PORTFOLIO_PROFILE.asciiName}
          </span>
          <span className="hidden whitespace-nowrap font-mono-hud text-[10px] tracking-[0.18em] text-emerald-300/85 uppercase 2xl:inline">
            AI · FULL-STACK
          </span>
        </a>

        {/* Center 6-Chapter Section Navigation (Desktop >= xl prevents 1024px wrap collapse) */}
        <nav
          aria-label="Resume sections"
          className="spatial-glass-hud pointer-events-auto hidden items-center gap-1 rounded-full p-1 xl:flex"
        >
          {WORKSTATION_CHAPTERS.map((ch) => {
            const active = ch.index === activeChapterIndex;
            return (
              <a
                key={ch.id}
                href={`#${ch.id}`}
                aria-current={active ? "location" : undefined}
                onClick={(e) => handleAnchorJump(e, ch.index, onJumpChapter)}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 font-mono-hud text-[10px] tracking-[0.14em] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                  active
                    ? ch.accent === "emerald"
                      ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/45"
                      : "bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/45"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <span className="mr-1 opacity-60">{ch.code}</span>
                {ch.navLabel}
              </a>
            );
          })}
        </nav>

        {/* Mobile / Tablet / Compact-Laptop 6-Chapter Dropdown Switcher (< xl) */}
        <nav
          ref={mobileNavRef}
          aria-label="Resume sections"
          className="pointer-events-auto relative shrink-0 xl:hidden"
        >
          <button
            ref={mobileTriggerRef}
            type="button"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-chapter-menu"
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="spatial-glass-hud inline-flex min-h-[36px] items-center gap-1 rounded-full px-2 py-1.5 whitespace-nowrap font-mono-hud text-[10px] tracking-[0.1em] text-emerald-200 uppercase transition hover:border-emerald-400/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:gap-1.5 sm:px-3 sm:tracking-[0.12em]"
          >
            <span className="opacity-65">{activeChapter.code}</span>
            <span className="sm:hidden">
              {activeChapter.mobileNavLabel ?? activeChapter.navLabel}
            </span>
            <span className="hidden sm:inline">{activeChapter.navLabel}</span>
            <ChevronDown
              aria-hidden="true"
              className={`h-3 w-3 shrink-0 text-emerald-300/80 transition-transform ${
                mobileMenuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {mobileMenuOpen && (
            <div
              id="mobile-chapter-menu"
              className="spatial-glass bg-none bg-[#070B11]/95 absolute top-11 left-1/2 z-50 w-52 -translate-x-1/2 rounded-2xl p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.85)]"
            >
              {WORKSTATION_CHAPTERS.map((ch) => {
                const active = ch.index === activeChapterIndex;
                return (
                  <a
                    key={ch.id}
                    href={`#${ch.id}`}
                    aria-current={active ? "location" : undefined}
                    onClick={(e) => {
                      setMobileMenuOpen(false);
                      handleAnchorJump(e, ch.index, onJumpChapter);
                    }}
                    className={`flex min-h-[38px] items-center justify-between gap-2 rounded-xl px-3 py-2 font-mono-hud text-[10.5px] tracking-[0.12em] uppercase transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                      active
                        ? ch.accent === "emerald"
                          ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40"
                          : "bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40"
                        : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="opacity-60">{ch.code}</span>
                      <span>{ch.navLabel}</span>
                    </span>
                    {active && (
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${
                          ch.accent === "emerald"
                            ? "bg-emerald-400"
                            : "bg-sky-400"
                        }`}
                      />
                    )}
                  </a>
                );
              })}

              {/* Mobile (< sm) Day/Night access from any chapter 01..06 */}
              {viewMode === "workstation" && !webglError && onToggleTimeOfDay && (
                <div className="mt-1 border-t border-white/10 pt-1 sm:hidden">
                  <button
                    type="button"
                    aria-pressed={timeOfDay === "night"}
                    aria-label={
                      timeOfDay === "day"
                        ? "Day Studio, switch lighting to Night mode"
                        : "Night Studio, switch lighting to Day mode"
                    }
                    onClick={() => {
                      onToggleTimeOfDay();
                      setMobileMenuOpen(false);
                      mobileTriggerRef.current?.focus({ preventScroll: true });
                    }}
                    className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 font-mono-hud text-[10px] tracking-[0.12em] text-slate-200 uppercase transition hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <span className="flex items-center gap-2">
                      {timeOfDay === "day" ? (
                        <Sun
                          aria-hidden="true"
                          className="h-3.5 w-3.5 text-amber-300"
                        />
                      ) : (
                        <Moon
                          aria-hidden="true"
                          className="h-3.5 w-3.5 text-sky-300"
                        />
                      )}
                      <span>{timeOfDay === "day" ? "Day Studio" : "Night Studio"}</span>
                    </span>
                    <span aria-hidden="true" className="text-[9px] text-slate-400">
                      Toggle
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Right Actions: Canonical Day/Night (sm+) + Active Audio Mute + Scroll % (xl+) + Resume + View Switcher */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1 sm:gap-2">
          {viewMode === "workstation" && !webglError && onToggleTimeOfDay && (
            <button
              type="button"
              onClick={onToggleTimeOfDay}
              aria-pressed={timeOfDay === "night"}
              aria-label={
                timeOfDay === "day"
                  ? "Day mode, switch studio to Night"
                  : "Night mode, switch studio to Day"
              }
              title={
                timeOfDay === "day"
                  ? "Studio Mode: Daylight (Click for Night)"
                  : "Studio Mode: Midnight (Click for Day)"
              }
              className={`spatial-glass-hud hidden min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-full px-2.5 py-2 font-mono-hud text-[10px] tracking-[0.12em] uppercase transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:inline-flex ${
                timeOfDay === "day"
                  ? "border-amber-300/45 text-amber-200 hover:border-amber-300 hover:text-white"
                  : "border-sky-400/40 text-sky-200 hover:border-sky-300 hover:text-white"
              }`}
            >
              {timeOfDay === "day" ? (
                <>
                  <Sun aria-hidden="true" className="h-3.5 w-3.5 text-amber-300" />
                  <span className="hidden xl:inline">Day</span>
                </>
              ) : (
                <>
                  <Moon aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
                  <span className="hidden xl:inline">Night</span>
                </>
              )}
            </button>
          )}

          {viewMode === "workstation" && !webglError && ambientAudio && onToggleAudio && (
            <button
              type="button"
              onClick={() => {
                onToggleAudio();
                cvLinkRef.current?.focus({ preventScroll: true });
              }}
              aria-pressed={true}
              aria-label="Lo-Fi audio on, mute studio ambient audio"
              title="Mute Midnight Lo-Fi Audio"
              className="spatial-glass-hud inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-full border-emerald-400/40 px-2 py-2 font-mono-hud text-[10px] tracking-[0.12em] text-emerald-200 uppercase transition hover:border-emerald-300 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:px-2.5"
            >
              <Volume2 aria-hidden="true" className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden 2xl:inline">Lo-Fi</span>
            </button>
          )}

          {viewMode === "workstation" && !webglError && (
            <div className="spatial-glass-hud hidden items-center gap-2 rounded-full px-3 py-1.5 font-mono-hud text-[10px] tracking-[0.16em] text-slate-300 xl:flex">
              <span className="text-slate-400">SCROLL</span>
              <span
                ref={scrollPercentRef}
                className="w-8 text-right tabular-nums text-emerald-300"
              >
                00%
              </span>
            </div>
          )}

          <a
            ref={cvLinkRef}
            href={PORTFOLIO_PROFILE.resumeUrl}
            download={PORTFOLIO_PROFILE.resumeFilename}
            aria-label="CV, download Resume PDF"
            className="spatial-glass-hud inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1 rounded-full px-2.5 py-2 font-mono-hud text-[10px] tracking-[0.12em] text-slate-200 uppercase transition hover:border-emerald-400/45 hover:text-emerald-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:gap-1.5 sm:px-3 sm:tracking-[0.14em]"
          >
            <FileDown aria-hidden="true" className="h-3.5 w-3.5 text-emerald-400" />
            <span>CV</span>
          </a>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onToggleViewMode();
            }}
            aria-label={
              viewMode === "workstation"
                ? "2D Classic, switch to Classic View"
                : "3D Desk, switch to 3D Desk View"
            }
            className="spatial-glass-hud inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1 rounded-full px-2.5 py-2 font-mono-hud text-[10px] tracking-[0.12em] text-slate-200 uppercase transition hover:border-sky-400/45 hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:gap-1.5 sm:px-3 sm:tracking-[0.14em]"
          >
            {viewMode === "workstation" ? (
              <>
                <Layers aria-hidden="true" className="h-3.5 w-3.5 text-sky-400" />
                <span className="sm:hidden">2D</span>
                <span className="hidden sm:inline">Classic</span>
              </>
            ) : (
              <>
                <Monitor aria-hidden="true" className="h-3.5 w-3.5 text-emerald-400" />
                <span className="sm:hidden">3D</span>
                <span className="hidden sm:inline">3D Desk</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
});
