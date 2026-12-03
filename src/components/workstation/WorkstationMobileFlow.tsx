"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Layers,
  Maximize2,
  Phone,
  Terminal,
} from "lucide-react";
import {
  PORTFOLIO_PROFILE,
  PROJECTS,
  SKILL_NODES,
  WORK_EXPERIENCE_ENTRIES,
  type ProjectFilterTab,
  type ProjectItem,
  type SkillDomain,
} from "@/data/portfolio";
import {
  PROJECT_SCREEN_META,
  getFilteredProjectMeta,
} from "@/data/workstationConfig";
import {
  ContactActionButtons,
  CredentialsArticleList,
  ExperienceTimelineList,
  PROJECT_FILTER_TABS,
  ProjectDetailArticle,
  SkillsPanelContent,
  computeProjectFilterCounts,
} from "./WorkstationChapterBodies";

interface WorkstationMobileFlowProps {
  mainRef?: React.RefObject<HTMLElement | null>;
  activeProjectIndex: number;
  projectFilter: ProjectFilterTab;
  copiedEmail: boolean;
  isInspecting?: boolean;
  isRoomOverview?: boolean;
  webglError?: boolean;
  reducedMotion?: boolean;
  onProjectFilterChange: (filter: ProjectFilterTab) => void;
  onSelectProjectIndex: (index: number) => void;
  onInspectProject: (project: ProjectItem) => void;
  onJumpChapter: (index: number) => void;
  onCopyEmail: (email: string) => void;
  onReturnToStart?: () => void;
}

/**
 * Mobile & tablet (< 1024px) native document-flow presentation over the fixed 3D workstation.
 * Zero full-screen fixed overlay traps and zero nested vertical scrollbars: every chapter
 * exposes an unobstructed upper 3D stage above a natural-flow dark glass card so one native
 * swipe glides seamlessly from Beat 01 Intro through Beat 06 Contact.
 */
export const WorkstationMobileFlow = memo(function WorkstationMobileFlow({
  mainRef,
  activeProjectIndex,
  projectFilter,
  copiedEmail,
  isInspecting = false,
  isRoomOverview = false,
  webglError = false,
  reducedMotion = false,
  onProjectFilterChange,
  onSelectProjectIndex,
  onInspectProject,
  onJumpChapter,
  onCopyEmail,
  onReturnToStart,
}: WorkstationMobileFlowProps) {
  const [skillsView, setSkillsView] = useState<"resume" | "graph">("resume");
  const [selectedSkillDomain, setSelectedSkillDomain] = useState<
    SkillDomain | "All"
  >("All");
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const projectStripRef = useRef<HTMLDivElement | null>(null);
  const projectChipRefs = useRef<Map<number, HTMLButtonElement | null>>(
    new Map()
  );

  const activeProject = PROJECTS[activeProjectIndex] ?? PROJECTS[0];
  const filterCounts = useMemo(() => computeProjectFilterCounts(), []);

  const visibleProjectMeta = useMemo(
    () => getFilteredProjectMeta(projectFilter),
    [projectFilter]
  );

  const activePool =
    visibleProjectMeta.length > 0 ? visibleProjectMeta : PROJECT_SCREEN_META;

  const posInFilter = useMemo(() => {
    const idx = activePool.findIndex((m) => m.index === activeProjectIndex);
    return idx === -1 ? 0 : idx;
  }, [activePool, activeProjectIndex]);

  const prevProjectMeta =
    activePool[(posInFilter - 1 + activePool.length) % activePool.length];
  const nextProjectMeta = activePool[(posInFilter + 1) % activePool.length];

  const handleStepProject = (delta: number) => {
    const nextPos = (posInFilter + delta + activePool.length) % activePool.length;
    onSelectProjectIndex(activePool[nextPos].index);
  };

  // Horizontally center the active project chip without disturbing vertical document scroll
  useEffect(() => {
    const strip = projectStripRef.current;
    const chip = projectChipRefs.current.get(activeProjectIndex);
    if (!strip || !chip) return;
    const targetLeft =
      chip.offsetLeft - strip.clientWidth / 2 + chip.clientWidth / 2;
    strip.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }, [activeProjectIndex, projectFilter, reducedMotion]);

  const hideCards = isInspecting || webglError;
  const hideIntroCta = hideCards || isRoomOverview;
  const cardVisibilityClass = hideCards
    ? "pointer-events-none opacity-0"
    : "pointer-events-auto opacity-100";

  return (
    <main
      ref={mainRef}
      aria-label="Scroll-3D Portfolio Runway"
      aria-hidden={webglError}
      inert={webglError}
      className="pointer-events-none relative z-20 w-full"
    >
      {/* Strong top gradient scrim keeping sticky header crisp over bright 3D props */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-10 h-20 bg-gradient-to-b from-[#06080C]/95 via-[#06080C]/65 to-transparent" />

      {/* ================================================================= */}
      {/* 01 INTRO — Unobstructed Full-Viewport 3D Hero Stage               */}
      {/* ================================================================= */}
      <section
        id="chapter-intro"
        aria-label="01 Intro"
        className="pointer-events-none relative flex min-h-[100dvh] flex-col justify-end px-3 pb-4"
      >
        <h1 className="sr-only">
          {PORTFOLIO_PROFILE.name} - {PORTFOLIO_PROFILE.role}
        </h1>

        <div
          aria-hidden={hideIntroCta}
          inert={hideIntroCta}
          className={`flex flex-col items-center gap-2 motion-safe:transition-opacity motion-safe:duration-300 ${
            hideIntroCta ? "opacity-0" : "opacity-100"
          }`}
        >
          <div className="spatial-glass-hud pointer-events-auto inline-flex max-w-full items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-[9.5px] tracking-[0.11em] uppercase [@media(max-height:460px)]:hidden sm:gap-2 sm:px-4 sm:text-[10px]">
            <span className="truncate font-mono-hud text-emerald-300">
              SGU IT &apos;27
            </span>
            <span className="text-slate-600">·</span>
            <span className="truncate font-mono-hud text-slate-200">
              WorldQuant BRAIN
            </span>
            <span className="text-slate-600">·</span>
            <span className="truncate font-mono-hud text-sky-300">
              Top 25 VHE
            </span>
          </div>

          <button
            type="button"
            onClick={() => onJumpChapter(1)}
            className="pointer-events-auto inline-flex min-h-[38px] items-center gap-2 rounded-full border border-white/15 bg-[#080C12]/90 px-4 py-2 font-mono-hud text-[10px] tracking-[0.18em] text-slate-200 uppercase backdrop-blur-md transition hover:border-emerald-400/50 hover:text-emerald-200 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <span>Explore experience &amp; projects</span>
            <ArrowDown
              aria-hidden="true"
              className="h-3.5 w-3.5 text-emerald-400 motion-safe:animate-bounce"
            />
          </button>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 02 WORK EXPERIENCE — Open Top 3D Stage + Natural-Flow Card        */}
      {/* ================================================================= */}
      <section
        id="chapter-experience"
        aria-label="02 Work Experience"
        className="pointer-events-none px-3.5 pt-[38svh] pb-6 sm:px-6"
      >
        <div
          aria-hidden={hideCards}
          inert={hideCards}
          className={`spatial-glass !backdrop-blur-none bg-none bg-[#070B11]/95 mx-auto flex w-full max-w-[600px] flex-col gap-3 rounded-2xl p-4 motion-safe:transition-opacity motion-safe:duration-300 sm:p-5 ${cardVisibilityClass}`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono-hud text-[10px] tracking-[0.18em] text-emerald-300 uppercase">
              <Briefcase className="h-3.5 w-3.5" />
              <span>02 // WORK EXPERIENCE</span>
            </span>
            <span className="font-mono-hud text-[10px] text-slate-400">
              {WORK_EXPERIENCE_ENTRIES.length} ROLES
            </span>
          </div>

          <h2 className="font-display text-lg font-bold tracking-tight text-slate-50 sm:text-xl">
            Industry &amp; Engineering Track
          </h2>

          <ExperienceTimelineList compact />

          <div className="mt-1 flex justify-end border-t border-white/10 pt-2">
            <button
              type="button"
              onClick={() => onJumpChapter(2)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 py-1.5 font-mono-hud text-[10px] tracking-[0.14em] text-sky-300 uppercase transition hover:bg-sky-500/10 hover:text-emerald-300 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <span>Next · 03 Projects</span>
              <ArrowDown className="h-3 w-3" />
            </button>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 03 SELECTED PROJECTS — Live 3D Center Screen + Natural-Flow Card  */}
      {/* ================================================================= */}
      <section
        id="chapter-projects"
        aria-label="03 Selected Projects"
        className="pointer-events-none px-3.5 pt-[38svh] pb-6 sm:px-6"
      >
        <div
          aria-hidden={hideCards}
          inert={hideCards}
          className={`spatial-glass !backdrop-blur-none bg-none bg-[#070B11]/95 mx-auto flex w-full max-w-[680px] flex-col overflow-hidden rounded-2xl motion-safe:transition-opacity motion-safe:duration-300 ${cardVisibilityClass}`}
        >
          {/* Header & Controls */}
          <div className="border-b border-white/10 bg-[#080D15]/95 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="inline-flex items-center gap-1.5 font-mono-hud text-[10px] tracking-[0.18em] text-sky-300 uppercase">
                  <Layers aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>03 // PROJECTS</span>
                </h2>
                <span className="font-mono-hud text-[10px] text-slate-400">
                  {String(posInFilter + 1).padStart(2, "0")}/
                  {String(activePool.length).padStart(2, "0")}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="inline-flex items-center gap-0.5 rounded-full border border-white/10 bg-white/[0.04] p-0.5">
                  <button
                    type="button"
                    aria-label="Previous project"
                    onClick={() => handleStepProject(-1)}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next project"
                    onClick={() => handleStepProject(1)}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <ChevronRight aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onInspectProject(activeProject)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/[0.05] px-3 py-1.5 font-mono-hud text-[10px] font-medium tracking-[0.08em] text-slate-200 uppercase transition hover:border-sky-400/50 hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  <Maximize2 aria-hidden="true" className="h-3 w-3" />
                  <span>Expand</span>
                </button>
              </div>
            </div>

            {/* Single-row Horizontally Scrollable Category Filters with Right Fade Mask */}
            <div className="relative mt-2.5">
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto overscroll-x-contain pr-8 pb-0.5">
                {PROJECT_FILTER_TABS.map((tab) => {
                  const active = projectFilter === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onProjectFilterChange(tab)}
                      className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 font-mono-hud text-[10px] tracking-[0.06em] uppercase transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                        active
                          ? tab === "Featured"
                            ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/50"
                            : "bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/50"
                          : "bg-white/[0.04] text-slate-400 hover:bg-white/10 hover:text-slate-200"
                      }`}
                    >
                      {tab}{" "}
                      <span className="opacity-70">({filterCounts[tab]})</span>
                    </button>
                  );
                })}
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#080D15] to-transparent"
              />
            </div>

            {/* Horizontal 1-Tap Project Picker Strip (Syncs Live to 3D Center Monitor Above) */}
            <div className="relative mt-2">
              <div
                ref={projectStripRef}
                role="region"
                aria-label="Select project"
                className="no-scrollbar flex items-center gap-1.5 overflow-x-auto overscroll-x-contain pr-8 pb-0.5"
              >
                {activePool.map((meta) => {
                  const selected = meta.index === activeProjectIndex;
                  const prj = PROJECTS[meta.index];
                  if (!prj) return null;
                  return (
                    <button
                      key={meta.projectId}
                      ref={(el) => {
                        projectChipRefs.current.set(meta.index, el);
                      }}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onSelectProjectIndex(meta.index)}
                      className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-left transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                        selected
                          ? "border-sky-400/55 bg-sky-500/15 text-white"
                          : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/20"
                      }`}
                    >
                      <span
                        className={`font-mono-hud text-[9.5px] font-semibold ${
                          selected ? "text-sky-300" : "text-slate-400"
                        }`}
                      >
                        {meta.code}
                      </span>
                      <span className="max-w-[136px] truncate font-display text-[11px] font-medium">
                        {meta.shortTitle}
                      </span>
                      {prj.demoUrl && (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#080D15] to-transparent"
              />
            </div>
          </div>

          {/* Natural-Flow Project Detail Body (No Nested Vertical Scrollbar!) */}
          <div className="p-4 sm:p-5">
            <ProjectDetailArticle project={activeProject} compact />

            {/* Project Stepper & Chapter Jump */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
              {activePool.length > 1 ? (
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`Previous project ${prevProjectMeta.code} ${prevProjectMeta.shortTitle}`}
                    onClick={() => handleStepProject(-1)}
                    className="inline-flex min-h-[36px] min-w-0 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-left transition hover:border-sky-400/40 focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <ChevronLeft className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate font-mono-hud text-[10px] text-slate-300 uppercase">
                      {prevProjectMeta.code}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Next project ${nextProjectMeta.code} ${nextProjectMeta.shortTitle}`}
                    onClick={() => handleStepProject(1)}
                    className="inline-flex min-h-[36px] min-w-0 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-right transition hover:border-emerald-400/40 focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <span className="truncate font-mono-hud text-[10px] text-slate-200 uppercase">
                      {nextProjectMeta.code}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  </button>
                </div>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={() => onJumpChapter(3)}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-2 py-1.5 font-mono-hud text-[10px] tracking-[0.14em] text-sky-300 uppercase transition hover:bg-sky-500/10 hover:text-emerald-300 focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                <span>Next · 04 Awards</span>
                <ArrowDown className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 04 EDUCATION & CREDENTIALS — Open Top 3D Stage + Natural Flow     */}
      {/* ================================================================= */}
      <section
        id="chapter-credentials"
        aria-label="04 Education and Credentials"
        className="pointer-events-none px-3.5 pt-[38svh] pb-6 sm:px-6"
      >
        <div
          aria-hidden={hideCards}
          inert={hideCards}
          className={`spatial-glass !backdrop-blur-none bg-none bg-[#070B11]/95 mx-auto flex w-full max-w-[600px] flex-col gap-2.5 rounded-2xl p-4 motion-safe:transition-opacity motion-safe:duration-300 sm:p-5 ${cardVisibilityClass}`}
        >
          <h2 className="inline-flex items-center gap-1.5 font-mono-hud text-[10px] tracking-[0.18em] text-sky-300 uppercase">
            <GraduationCap aria-hidden="true" className="h-3.5 w-3.5" />
            <span>04 // EDUCATION &amp; CREDENTIALS</span>
          </h2>

          <CredentialsArticleList compact />

          <div className="mt-1 flex justify-end border-t border-white/10 pt-2">
            <button
              type="button"
              onClick={() => onJumpChapter(4)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 py-1.5 font-mono-hud text-[10px] tracking-[0.14em] text-emerald-300 uppercase transition hover:bg-emerald-500/10 hover:text-sky-300 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <span>Next · 05 Technical Skills</span>
              <ArrowDown aria-hidden="true" className="h-3 w-3" />
            </button>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 05 TECHNICAL SKILLS — PC Tower 3D Stage + Natural Flow Card       */}
      {/* ================================================================= */}
      <section
        id="chapter-skills"
        aria-label="05 Technical Skills"
        className="pointer-events-none px-3.5 pt-[38svh] pb-6 sm:px-6"
      >
        <div
          aria-hidden={hideCards}
          inert={hideCards}
          className={`spatial-glass !backdrop-blur-none bg-none bg-[#070B11]/95 mx-auto flex w-full max-w-[600px] flex-col gap-3 rounded-2xl p-4 motion-safe:transition-opacity motion-safe:duration-300 sm:p-5 ${cardVisibilityClass}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono-hud text-[10px] tracking-[0.18em] text-emerald-300 uppercase">
              <Terminal aria-hidden="true" className="h-3.5 w-3.5" />
              <span>05 // SKILLS</span>
            </span>
            <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-0.5">
              <button
                type="button"
                aria-pressed={skillsView === "resume"}
                onClick={() => setSkillsView("resume")}
                className={`min-h-[36px] rounded-full px-3 py-1 font-mono-hud text-[9.5px] uppercase transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  skillsView === "resume"
                    ? "bg-emerald-500/25 text-emerald-200"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                CV Groups
              </button>
              <button
                type="button"
                aria-pressed={skillsView === "graph"}
                onClick={() => setSkillsView("graph")}
                className={`min-h-[36px] rounded-full px-3 py-1 font-mono-hud text-[9.5px] uppercase transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  skillsView === "graph"
                    ? "bg-sky-500/25 text-sky-200"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Stack Graph ({SKILL_NODES.length})
              </button>
            </div>
          </div>

          <h2 className="font-display text-lg font-bold tracking-tight text-slate-50 sm:text-xl">
            Under the Hood — Core Stack
          </h2>

          <SkillsPanelContent
            skillsView={skillsView}
            selectedSkillDomain={selectedSkillDomain}
            activeSkillId={selectedSkillId}
            compact
            onSelectDomain={setSelectedSkillDomain}
            onToggleSkill={(id) =>
              setSelectedSkillId((curr) => (curr === id ? null : id))
            }
          />

          <div className="mt-1 flex justify-end border-t border-white/10 pt-2">
            <button
              type="button"
              onClick={() => onJumpChapter(5)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 py-1.5 font-mono-hud text-[10px] tracking-[0.14em] text-emerald-300 uppercase transition hover:bg-emerald-500/10 hover:text-sky-300 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <span>Next · 06 Contact</span>
              <ArrowDown aria-hidden="true" className="h-3 w-3" />
            </button>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 06 CONTACT FINALE — Wide 3/4 Crane Desk View + Action Card        */}
      {/* ================================================================= */}
      <section
        id="chapter-contact"
        aria-label="06 Contact"
        className="pointer-events-none flex min-h-[100dvh] flex-col justify-end px-3.5 pt-[44svh] pb-8 sm:px-6"
      >
        <div
          aria-hidden={hideCards}
          inert={hideCards}
          className={`spatial-glass !backdrop-blur-none bg-none bg-[#070B11]/95 mx-auto flex w-full max-w-[600px] flex-col gap-3 rounded-2xl p-4 motion-safe:transition-opacity motion-safe:duration-300 sm:p-5 ${cardVisibilityClass}`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_10px_#10B981]"
              />
              <span className="truncate font-mono-hud text-[10px] tracking-[0.11em] text-emerald-300 uppercase sm:tracking-[0.18em]">
                06 // CONTACT · OPEN TO ROLES
              </span>
            </h2>
            <button
              type="button"
              onClick={() =>
                onReturnToStart ? onReturnToStart() : onJumpChapter(0)
              }
              aria-label="Back to Start, return to the beginning of the portfolio"
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1 font-mono-hud text-[9.5px] text-slate-300 uppercase transition hover:border-emerald-400/50 hover:text-emerald-200 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <ArrowUp aria-hidden="true" className="h-3 w-3 text-emerald-300" />
              <span>Start</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
            <span className="font-display font-semibold text-slate-50">
              {PORTFOLIO_PROFILE.name}
            </span>
            <a
              href={`mailto:${PORTFOLIO_PROFILE.email}`}
              className="font-mono-hud text-xs text-sky-300 transition hover:text-emerald-300 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              {PORTFOLIO_PROFILE.email}
            </a>
            <a
              href={`tel:${PORTFOLIO_PROFILE.phone}`}
              className="inline-flex items-center gap-1 font-mono-hud text-xs text-slate-300 transition hover:text-emerald-300 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <Phone className="h-3 w-3 text-emerald-400" />
              <span>{PORTFOLIO_PROFILE.phoneDisplay}</span>
            </a>
          </div>

          <ContactActionButtons
            copiedEmail={copiedEmail}
            onCopyEmail={onCopyEmail}
          />
        </div>
      </section>
    </main>
  );
});
