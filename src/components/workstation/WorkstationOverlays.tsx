"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Briefcase,
  ChevronDown,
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
  WORKSTATION_CHAPTERS,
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

interface WorkstationOverlaysProps {
  activeChapterIndex: number;
  activeProjectIndex: number;
  projectFilter: ProjectFilterTab;
  copiedEmail: boolean;
  isInspecting?: boolean;
  isRoomOverview?: boolean;
  reducedMotion?: boolean;
  onProjectFilterChange: (filter: ProjectFilterTab) => void;
  onSelectProjectIndex: (index: number) => void;
  onInspectProject: (project: ProjectItem) => void;
  onJumpChapter: (index: number) => void;
  onCopyEmail: (email: string) => void;
  onReturnToStart?: () => void;
}

export const WorkstationOverlays = memo(function WorkstationOverlays({
  activeChapterIndex,
  activeProjectIndex,
  projectFilter,
  copiedEmail,
  isInspecting = false,
  isRoomOverview = false,
  onProjectFilterChange,
  onSelectProjectIndex,
  onInspectProject,
  onJumpChapter,
  onCopyEmail,
  onReturnToStart,
}: WorkstationOverlaysProps) {
  const [skillsView, setSkillsView] = useState<"resume" | "graph">("resume");
  const [selectedSkillDomain, setSelectedSkillDomain] = useState<
    SkillDomain | "All"
  >("All");
  const [hoveredSkillId, setHoveredSkillId] = useState<string | null>(null);
  const [pinnedSkillId, setPinnedSkillId] = useState<string | null>(null);
  const [mobileProjectPickerOpen, setMobileProjectPickerOpen] = useState(false);
  const pillRefs = useRef<Map<number, HTMLButtonElement | null>>(new Map());
  const detailReaderRef = useRef<HTMLDivElement | null>(null);

  const activeProject = PROJECTS[activeProjectIndex] ?? PROJECTS[0];
  const filterCounts = useMemo(() => computeProjectFilterCounts(), []);

  const visibleProjectMeta = useMemo(
    () => getFilteredProjectMeta(projectFilter),
    [projectFilter]
  );

  const posInFilter = useMemo(() => {
    const idx = visibleProjectMeta.findIndex(
      (m) => m.index === activeProjectIndex
    );
    return idx === -1 ? 0 : idx;
  }, [visibleProjectMeta, activeProjectIndex]);

  useEffect(() => {
    if (activeChapterIndex !== 2) return;
    if (detailReaderRef.current) {
      detailReaderRef.current.scrollTop = 0;
    }
  }, [activeChapterIndex, activeProjectIndex, projectFilter]);

  const handleStepProject = (delta: number) => {
    const pool =
      visibleProjectMeta.length > 0 ? visibleProjectMeta : PROJECT_SCREEN_META;
    const nextPos = (posInFilter + delta + pool.length) % pool.length;
    onSelectProjectIndex(pool[nextPos].index);
  };

  const isDeskVisible = !isInspecting && !isRoomOverview;
  const isIntro = isDeskVisible && activeChapterIndex === 0;
  const isExperience = isDeskVisible && activeChapterIndex === 1;
  const isProjects = isDeskVisible && activeChapterIndex === 2;
  const isCredentials = isDeskVisible && activeChapterIndex === 3;
  const isSkills = isDeskVisible && activeChapterIndex === 4;
  const isContact = isDeskVisible && activeChapterIndex === 5;

  const activePool =
    visibleProjectMeta.length > 0 ? visibleProjectMeta : PROJECT_SCREEN_META;
  const prevProjectMeta =
    activePool[(posInFilter - 1 + activePool.length) % activePool.length];
  const nextProjectMeta =
    activePool[(posInFilter + 1) % activePool.length];

  const activeSkillId = hoveredSkillId ?? pinnedSkillId;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      <h1 className="sr-only">
        {PORTFOLIO_PROFILE.name} - {PORTFOLIO_PROFILE.role}
      </h1>

      {/* Subtle top-edge gradient scrim keeping the sticky header crisp over bright right-wall poster mats */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#06080C]/88 via-[#06080C]/45 to-transparent" />

      {/* Right-edge subtle scrim during Scene 02 (Experience) & Scene 03 (Split-Stage Projects) */}
      <div
        className={`pointer-events-none absolute inset-y-0 right-0 bg-gradient-to-l from-[#06080C]/94 via-[#06080C]/64 to-transparent motion-safe:transition-opacity motion-safe:duration-300 ${
          isProjects
            ? "w-[58%] opacity-100"
            : isExperience
              ? "w-1/2 opacity-100"
              : "w-1/2 opacity-0"
        }`}
      />

      {/* Left-edge subtle scrim ONLY during Scene 04 (Edu & Awards) & Scene 05 (Skills) */}
      <div
        className={`pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-[#06080C]/92 via-[#06080C]/62 to-transparent motion-safe:transition-opacity motion-safe:duration-300 ${
          isCredentials || isSkills ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Right Scroll Progress Rail (semantic section links synced to URL hash) */}
      <nav
        aria-label="Section progress"
        aria-hidden={isInspecting}
        inert={isInspecting}
        className={`spatial-glass-hud fixed top-1/2 right-2 z-30 hidden -translate-y-1/2 flex-col items-center gap-1 rounded-full px-1 py-2 motion-safe:transition-opacity motion-safe:duration-300 xl:flex ${
          isInspecting
            ? "pointer-events-none opacity-0"
            : "pointer-events-auto opacity-100"
        }`}
      >
        {WORKSTATION_CHAPTERS.map((ch) => {
          const active = ch.index === activeChapterIndex;
          return (
            <a
              key={ch.id}
              href={`#${ch.id}`}
              aria-label={`Jump to ${ch.code} ${ch.navLabel}`}
              aria-current={active ? "location" : undefined}
              onClick={(e) => {
                if (
                  e.metaKey ||
                  e.ctrlKey ||
                  e.shiftKey ||
                  e.altKey ||
                  e.button !== 0
                ) {
                  return;
                }
                e.preventDefault();
                onJumpChapter(ch.index);
              }}
              title={`${ch.code} ${ch.navLabel}`}
              className="group flex min-h-[24px] min-w-[24px] items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
            >
              <span
                className={`block rounded-full motion-safe:transition-all motion-safe:duration-300 ${
                  active
                    ? ch.accent === "emerald"
                      ? "h-6 w-1.5 bg-emerald-400 shadow-[0_0_10px_#10B981]"
                      : "h-6 w-1.5 bg-sky-400 shadow-[0_0_10px_#38BDF8]"
                    : "h-2 w-1.5 bg-slate-500/80 group-hover:bg-slate-300"
                }`}
              />
            </a>
          );
        })}
      </nav>

      {/* ================================================================= */}
      {/* SCENE 01 (0%) — INTRO: Unobstructed Name + Role Hero & Scroll Cue */}
      {/* ================================================================= */}
      <section
        aria-hidden={!isIntro}
        inert={!isIntro}
        className={`absolute inset-x-0 bottom-16 flex flex-col items-center gap-2 px-4 motion-safe:transition-all motion-safe:duration-200 xl:bottom-4 ${
          isIntro
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-3 opacity-0"
        }`}
      >
        <div className="spatial-glass-hud pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-full px-4 py-1.5 text-[10px] tracking-[0.14em] uppercase">
          <span className="font-mono-hud text-emerald-300">
            Saigon University IT (Expected 2027)
          </span>
          <span className="text-slate-600">·</span>
          <span className="font-mono-hud text-slate-300">
            WorldQuant BRAIN
          </span>
          <span className="text-slate-600">·</span>
          <span className="font-mono-hud text-sky-300">
            TOEIC 695 · Top 25 VHE 2026
          </span>
        </div>

        <button
          type="button"
          onClick={() => onJumpChapter(1)}
          className="pointer-events-auto inline-flex min-h-[36px] items-center gap-2 rounded-full border border-white/15 bg-[#080C12]/85 px-4 py-1.5 font-mono-hud text-[10px] tracking-[0.22em] text-slate-300 uppercase backdrop-blur-md transition hover:border-emerald-400/50 hover:text-emerald-200 focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          <span>Explore experience &amp; projects</span>
          <ArrowDown
            aria-hidden="true"
            className="h-3.5 w-3.5 text-emerald-400 motion-safe:animate-bounce"
          />
        </button>
      </section>

      {/* ================================================================= */}
      {/* SCENE 02 (20%) — WORK EXPERIENCE: Right Dark Negative Space Panel */}
      {/* ================================================================= */}
      <section
        aria-hidden={!isExperience}
        inert={!isExperience}
        className={`absolute inset-y-0 right-0 flex w-full items-center justify-end px-4 pt-16 pb-6 motion-safe:transition-[opacity,transform] motion-safe:duration-250 sm:px-6 lg:w-[46%] xl:pr-12 ${
          isExperience
            ? "translate-x-0 opacity-100"
            : "pointer-events-none translate-x-4 opacity-0"
        }`}
      >
        <div
          data-lenis-prevent
          className={`spatial-glass !backdrop-blur-none flex max-h-[84vh] w-full max-w-[495px] flex-col gap-3 overflow-y-auto rounded-2xl bg-[#070B11]/95 p-5 custom-scrollbar ${
            isExperience ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono-hud text-[10px] tracking-[0.22em] text-emerald-300 uppercase">
              <Briefcase className="h-3.5 w-3.5" />
              <span>02 // WORK EXPERIENCE</span>
            </span>
            <span className="font-mono-hud text-[10px] text-slate-400">
              {WORK_EXPERIENCE_ENTRIES.length} ENGINEERING ROLES
            </span>
          </div>

          <h2 className="font-display text-xl font-bold tracking-tight text-slate-50 sm:text-2xl">
            Industry &amp; Engineering Track
          </h2>

          <ExperienceTimelineList />
        </div>
      </section>

      {/* ================================================================= */}
      {/* SCENE 03 (45%) — PROJECTS: Split-Stage 2-Pane HTML Master-Detail  */}
      {/* ================================================================= */}
      <section
        aria-hidden={!isProjects}
        inert={!isProjects}
        className={`absolute inset-y-0 right-0 flex w-full items-center justify-end px-3 pt-16 pb-5 motion-safe:transition-[opacity,transform] motion-safe:duration-250 sm:px-5 lg:w-[54%] xl:w-[53%] xl:pr-11 xl:pl-3 ${
          isProjects
            ? "translate-x-0 opacity-100"
            : "pointer-events-none translate-x-4 opacity-0"
        }`}
      >
        <div
          className={`spatial-glass !backdrop-blur-none flex h-[83vh] max-h-[680px] w-full max-w-[716px] flex-col overflow-hidden rounded-2xl bg-[#070B11]/95 ${
            isProjects ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          {/* Fixed Top Control Bar: Eyebrow + Counter + Expand + Category Filters */}
          <div className="shrink-0 border-b border-white/10 bg-[#080D15]/90 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <h2 className="inline-flex items-center gap-1.5 font-mono-hud text-[10px] tracking-[0.22em] text-sky-300 uppercase">
                  <Layers aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>03 // SELECTED PROJECTS</span>
                </h2>
                <span className="hidden font-mono-hud text-[10px] text-slate-500 sm:inline">
                  ·
                </span>
                <span className="hidden font-mono-hud text-[10px] text-slate-400 sm:inline">
                  {String(posInFilter + 1).padStart(2, "0")} /{" "}
                  {String(visibleProjectMeta.length).padStart(2, "0")}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="inline-flex items-center gap-0.5 rounded-full border border-white/10 bg-white/[0.04] p-0.5">
                  <button
                    type="button"
                    aria-label="Previous project"
                    onClick={() => handleStepProject(-1)}
                    className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-full p-1 text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <ChevronLeft aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next project"
                    onClick={() => handleStepProject(1)}
                    className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-full p-1 text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onInspectProject(activeProject)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-1 font-mono-hud text-[10px] font-medium tracking-[0.1em] text-slate-200 uppercase transition hover:border-sky-400/50 hover:bg-sky-500/15 hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  <Maximize2 className="h-3 w-3" />
                  <span>Expand</span>
                </button>
              </div>
            </div>

            {/* Category Filter Chips */}
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {PROJECT_FILTER_TABS.map((tab) => {
                const active = projectFilter === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onProjectFilterChange(tab)}
                    className={`whitespace-nowrap rounded-full px-2.5 py-1 font-mono-hud text-[10px] tracking-[0.07em] uppercase transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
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

            {/* Compact Project Picker Toggle on lg..xl viewports */}
            <button
              type="button"
              aria-expanded={mobileProjectPickerOpen}
              aria-controls="compact-project-rail"
              onClick={() => setMobileProjectPickerOpen((open) => !open)}
              className="mt-2.5 flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-left transition hover:border-sky-400/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 xl:hidden"
            >
              <span className="font-mono-hud text-[10px] tracking-[0.12em] text-slate-200 uppercase">
                {mobileProjectPickerOpen
                  ? "Hide project list"
                  : `Browse projects (${visibleProjectMeta.length})`}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 font-mono-hud text-[10px] text-slate-400 uppercase">
                <span>
                  {String(posInFilter + 1).padStart(2, "0")}/
                  {String(visibleProjectMeta.length).padStart(2, "0")}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    mobileProjectPickerOpen ? "rotate-180" : ""
                  }`}
                />
              </span>
            </button>
          </div>

          {/* 2-Pane Master-Detail Body */}
          <div className="grid min-h-0 flex-1 grid-cols-1 xl:grid-cols-[224px_1fr]">
            {/* Left Pane: Vertical Scrollable Project Rail */}
            <div
              id="compact-project-rail"
              data-lenis-prevent
              className={`${
                mobileProjectPickerOpen
                  ? "flex max-h-56 border-b border-white/10"
                  : "hidden"
              } custom-scrollbar min-h-0 flex-col gap-1.5 overflow-y-auto overscroll-contain bg-[#05080E]/65 p-2 xl:flex xl:max-h-none xl:border-r xl:border-b-0 xl:border-white/10`}
            >
              {visibleProjectMeta.map((meta) => {
                const selected = meta.index === activeProjectIndex;
                const prj = PROJECTS[meta.index];
                if (!prj) return null;

                const selectedStyle =
                  prj.accent === "cyan"
                    ? "border-sky-400/55 bg-sky-500/[0.13] shadow-[inset_3px_0_0_#38BDF8]"
                    : prj.accent === "amber"
                      ? "border-amber-300/55 bg-amber-400/[0.12] shadow-[inset_3px_0_0_#F59E0B]"
                      : "border-emerald-400/55 bg-emerald-500/[0.13] shadow-[inset_3px_0_0_#10B981]";

                const codeColor =
                  prj.accent === "cyan"
                    ? "text-sky-300"
                    : prj.accent === "amber"
                      ? "text-amber-300"
                      : "text-emerald-300";

                const hasLive = Boolean(prj.demoUrl);
                const hasRepo = Boolean(prj.repoUrl);
                const hasEvidence = Boolean(prj.evidenceUrl);

                return (
                  <button
                    key={meta.projectId}
                    ref={(el) => {
                      pillRefs.current.set(meta.index, el);
                    }}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      onSelectProjectIndex(meta.index);
                      setMobileProjectPickerOpen(false);
                    }}
                    className={`group flex w-full flex-col gap-1 rounded-xl border px-2.5 py-2 text-left transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                      selected
                        ? selectedStyle
                        : "border-transparent bg-white/[0.02] hover:border-white/12 hover:bg-white/[0.06]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`font-mono-hud text-[10px] font-semibold tracking-[0.12em] ${
                          selected
                            ? codeColor
                            : "text-slate-400 group-hover:text-slate-200"
                        }`}
                      >
                        {meta.code}
                      </span>
                      <span className="font-mono-hud text-[9.5px] text-slate-400">
                        {prj.year}
                      </span>
                    </div>

                    <span
                      className={`line-clamp-2 font-display text-[12px] leading-snug font-semibold ${
                        selected
                          ? "text-white"
                          : "text-slate-200/90 group-hover:text-white"
                      }`}
                    >
                      {prj.title}
                    </span>

                    <div className="mt-0.5 flex flex-wrap items-center gap-1">
                      {hasLive && (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/12 px-1.5 py-0.5 font-mono-hud text-[8.5px] tracking-[0.06em] text-emerald-300 uppercase">
                          <span className="h-1 w-1 rounded-full bg-emerald-400" />
                          Live
                        </span>
                      )}
                      {hasRepo && (
                        <span className="inline-flex items-center gap-1 rounded bg-sky-500/12 px-1.5 py-0.5 font-mono-hud text-[8.5px] tracking-[0.06em] text-sky-300 uppercase">
                          Repo
                        </span>
                      )}
                      {hasEvidence && (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-400/12 px-1.5 py-0.5 font-mono-hud text-[8.5px] tracking-[0.06em] text-amber-200 uppercase">
                          Proof
                        </span>
                      )}
                      {!hasLive && !hasRepo && !hasEvidence && (
                        <span className="font-mono-hud text-[8.5px] tracking-[0.06em] text-slate-400 uppercase">
                          {prj.status}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right Pane: Crisp HTML Detail Reader */}
            <div
              ref={detailReaderRef}
              data-lenis-prevent
              className="custom-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5"
            >
              <ProjectDetailArticle project={activeProject} />

              {/* Bottom Reader Stepper */}
              {activePool.length > 1 && (
                <div className="mt-5 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                  <button
                    type="button"
                    onClick={() => handleStepProject(-1)}
                    className="inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-left transition hover:border-sky-400/40 hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <ChevronLeft className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate font-mono-hud text-[10px] text-slate-300 uppercase">
                      Prev · {prevProjectMeta.shortTitle}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepProject(1)}
                    className="inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-right transition hover:border-emerald-400/40 hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <span className="truncate font-mono-hud text-[10px] text-slate-200 uppercase">
                      Next · {nextProjectMeta.shortTitle}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* SCENE 04 (65%) — EDUCATION & CREDENTIALS: Left Dark Space Panel   */}
      {/* ================================================================= */}
      <section
        aria-hidden={!isCredentials}
        inert={!isCredentials}
        className={`absolute inset-y-0 left-0 flex w-full items-center justify-start px-4 pt-16 pb-6 motion-safe:transition-[opacity,transform] motion-safe:duration-250 sm:px-6 lg:w-[44%] xl:pl-10 ${
          isCredentials
            ? "translate-x-0 opacity-100"
            : "pointer-events-none -translate-x-4 opacity-0"
        }`}
      >
        <div
          data-lenis-prevent
          className={`spatial-glass !backdrop-blur-none flex max-h-[86vh] w-full max-w-[485px] flex-col gap-2 overflow-y-auto rounded-2xl bg-[#070B11]/95 p-4 custom-scrollbar ${
            isCredentials ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          <h2 className="inline-flex items-center gap-1.5 font-mono-hud text-[10px] tracking-[0.22em] text-sky-300 uppercase">
            <GraduationCap aria-hidden="true" className="h-3.5 w-3.5" />
            <span>04 // EDUCATION &amp; CREDENTIALS</span>
          </h2>

          <CredentialsArticleList />
        </div>
      </section>

      {/* ================================================================= */}
      {/* SCENE 05 (82%) — TECHNICAL SKILLS: PC Tower Macro ("Under Hood")  */}
      {/* ================================================================= */}
      <section
        aria-hidden={!isSkills}
        inert={!isSkills}
        className={`absolute inset-y-0 left-0 flex w-full items-center justify-start px-4 pt-16 pb-6 motion-safe:transition-[opacity,transform] motion-safe:duration-250 sm:px-6 lg:w-[46%] xl:pl-10 ${
          isSkills
            ? "translate-x-0 opacity-100"
            : "pointer-events-none -translate-x-4 opacity-0"
        }`}
      >
        <div
          className={`spatial-glass !backdrop-blur-none flex max-h-[82vh] w-full max-w-[505px] flex-col gap-3 rounded-2xl bg-[#070B11]/95 p-5 ${
            isSkills ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono-hud text-[10px] tracking-[0.22em] text-emerald-300 uppercase">
              <Terminal aria-hidden="true" className="h-3.5 w-3.5" />
              <span>05 // TECHNICAL SKILLS</span>
            </span>
            <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-0.5">
              <button
                type="button"
                aria-pressed={skillsView === "resume"}
                onClick={() => setSkillsView("resume")}
                className={`rounded-full px-2.5 py-0.5 font-mono-hud text-[9.5px] uppercase transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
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
                className={`rounded-full px-2.5 py-0.5 font-mono-hud text-[9.5px] uppercase transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  skillsView === "graph"
                    ? "bg-sky-500/25 text-sky-200"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Stack Graph ({SKILL_NODES.length})
              </button>
            </div>
          </div>

          <h2 className="font-display text-xl font-bold tracking-tight text-slate-50 sm:text-2xl">
            Under the Hood — Core Stack
          </h2>

          <SkillsPanelContent
            skillsView={skillsView}
            selectedSkillDomain={selectedSkillDomain}
            activeSkillId={activeSkillId}
            onSelectDomain={setSelectedSkillDomain}
            onHoverSkill={setHoveredSkillId}
            onToggleSkill={(id) =>
              setPinnedSkillId((curr) => (curr === id ? null : id))
            }
          />
        </div>
      </section>

      {/* ================================================================= */}
      {/* SCENE 06 (100%) — CONTACT FINALE: Direct Channels + Verified PDF  */}
      {/* ================================================================= */}
      <section
        aria-hidden={!isContact}
        inert={!isContact}
        className={`absolute inset-x-0 bottom-3 flex justify-center px-4 motion-safe:transition-[opacity,transform] motion-safe:duration-250 ${
          isContact
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-4 opacity-0"
        }`}
      >
        <div
          className={`spatial-glass !backdrop-blur-none flex w-full max-w-6xl flex-col gap-2.5 rounded-2xl bg-[#070B11]/95 px-5 py-3 lg:flex-row lg:items-center lg:justify-between ${
            isContact ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_#10B981]" />
                <span className="font-mono-hud text-[10px] tracking-[0.2em] text-emerald-300 uppercase">
                  06 // CONTACT · OPEN TO ROLES
                </span>
              </h2>
              <button
                type="button"
                onClick={() =>
                  onReturnToStart ? onReturnToStart() : onJumpChapter(0)
                }
                aria-label="Back to Start, return to the beginning of the portfolio"
                title="Continue scrolling down or click to return to the start"
                className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-2.5 py-1 font-mono-hud text-[9.5px] tracking-[0.1em] text-slate-300 uppercase transition hover:border-emerald-400/50 hover:text-emerald-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
              >
                <ArrowUp
                  aria-hidden="true"
                  className="h-3 w-3 text-emerald-300"
                />
                <span>Back to Start</span>
                <span className="hidden text-slate-400 xl:inline">
                  · Scroll ↓
                </span>
              </button>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-sm">
              <span className="font-display font-semibold text-slate-50">
                {PORTFOLIO_PROFILE.name}
              </span>
              <span className="text-slate-600">·</span>
              <a
                href={`mailto:${PORTFOLIO_PROFILE.email}`}
                className="font-mono-hud text-xs text-sky-300 transition hover:text-emerald-300 focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                {PORTFOLIO_PROFILE.email}
              </a>
              <span className="hidden text-slate-600 sm:inline">·</span>
              <a
                href={`tel:${PORTFOLIO_PROFILE.phone}`}
                className="inline-flex items-center gap-1 font-mono-hud text-xs text-slate-300 transition hover:text-emerald-300 focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                <Phone className="h-3 w-3 text-emerald-400" />
                <span>{PORTFOLIO_PROFILE.phoneDisplay}</span>
              </a>
            </div>
          </div>

          <ContactActionButtons
            copiedEmail={copiedEmail}
            onCopyEmail={onCopyEmail}
          />
        </div>
      </section>
    </div>
  );
});
