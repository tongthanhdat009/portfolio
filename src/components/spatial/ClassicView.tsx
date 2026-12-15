"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Award,
  Briefcase,
  Check,
  Copy,
  FileDown,
  GraduationCap,
  Layers3,
  Mail,
  Phone,
  Sparkles,
  Terminal,
  Users,
} from "lucide-react";
import {
  ACTIVITIES,
  CERTIFICATIONS,
  EDUCATION_ENTRY,
  PORTFOLIO_PROFILE,
  PROJECTS,
  RECOGNITIONS,
  RESUME_SKILL_GROUPS,
  SKILL_DOMAINS,
  SKILL_NODES,
  WORK_EXPERIENCE_ENTRIES,
  type ProjectFilterTab,
  type ProjectItem,
  type SkillDomain,
} from "@/data/portfolio";
import {
  WORKSTATION_CHAPTERS,
  getFilteredProjectMeta,
} from "@/data/workstationConfig";
import { GitHubIcon, LinkedInIcon } from "@/components/ui/BrandIcons";

interface ClassicViewProps {
  initialStationIndex: number;
  reducedMotion: boolean;
  onActiveStationChange: (index: number) => void;
  onSelectProject: (project: ProjectItem) => void;
  onCopyEmail: (email: string) => void;
  copiedEmail: boolean;
  teleportHandlerRef: React.MutableRefObject<
    (index: number, instant?: boolean) => void
  >;
}

const FILTER_TABS: ProjectFilterTab[] = [
  "Featured",
  "All",
  "AI & Quant",
  "Full-Stack",
  "QA · Mobile · UX",
];

/**
 * Accessible flat document view maintaining 1:1 section parity with the 6-beat 3D Workstation:
 * 01 Intro -> 02 Experience -> 03 Projects -> 04 Education & Credentials -> 05 Skills -> 06 Contact.
 */
export function ClassicView({
  initialStationIndex,
  reducedMotion,
  onActiveStationChange,
  onSelectProject,
  onCopyEmail,
  copiedEmail,
  teleportHandlerRef,
}: ClassicViewProps) {
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const initialStation = useRef(initialStationIndex);
  const [projectFilter, setProjectFilter] =
    useState<ProjectFilterTab>("Featured");
  const [skillsView, setSkillsView] = useState<"resume" | "graph">("resume");
  const [selectedDomain, setSelectedDomain] = useState<SkillDomain | "All">(
    "All"
  );
  const [hoveredSkillId, setHoveredSkillId] = useState<string | null>(null);
  const [pinnedSkillId, setPinnedSkillId] = useState<string | null>(null);
  const activeSkillId = hoveredSkillId ?? pinnedSkillId;

  const visibleProjects = useMemo(() => {
    const metas = getFilteredProjectMeta(projectFilter);
    return metas.map((m) => PROJECTS[m.index]).filter(Boolean);
  }, [projectFilter]);

  const filterCounts = useMemo(() => {
    const counts: Record<ProjectFilterTab, number> = {
      Featured: PROJECTS.filter((p) => p.featured).length,
      All: PROJECTS.length,
      "AI & Quant": 0,
      "Full-Stack": 0,
      "QA · Mobile · UX": 0,
    };
    for (const p of PROJECTS) counts[p.category] += 1;
    return counts;
  }, []);

  const filteredSkills = useMemo(() => {
    if (selectedDomain === "All") return SKILL_NODES;
    return SKILL_NODES.filter((s) => s.domain === selectedDomain);
  }, [selectedDomain]);

  const highlightedSkillIds = useMemo(() => {
    if (!activeSkillId) return null;
    const node = SKILL_NODES.find((s) => s.id === activeSkillId);
    return node ? new Set([node.id, ...node.connectedIds]) : null;
  }, [activeSkillId]);

  useEffect(() => {
    teleportHandlerRef.current = (index: number, instant = false) => {
      const clamped = Math.max(
        0,
        Math.min(WORKSTATION_CHAPTERS.length - 1, index)
      );
      const target = sectionRefs.current[clamped];
      if (!target) return;
      target.scrollIntoView({
        behavior: instant || reducedMotion ? "auto" : "smooth",
        block: "start",
      });
    };

    const intersectingSet = new Set<number>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const idx = Number(entry.target.getAttribute("data-section-index"));
          if (Number.isNaN(idx)) continue;
          if (entry.isIntersecting) intersectingSet.add(idx);
          else intersectingSet.delete(idx);
        }
        if (intersectingSet.size > 0) {
          const topMost = Math.min(...intersectingSet);
          onActiveStationChange(topMost);
        }
      },
      { rootMargin: "-25% 0px -45% 0px", threshold: 0.05 }
    );

    const handleScrollBounds = () => {
      const y = window.scrollY;
      const maxY = document.documentElement.scrollHeight - window.innerHeight;
      if (y <= 16) {
        onActiveStationChange(0);
      } else if (maxY > 0 && y >= maxY - 24) {
        onActiveStationChange(WORKSTATION_CHAPTERS.length - 1);
      }
    };

    sectionRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });
    window.addEventListener("scroll", handleScrollBounds, { passive: true });

    return () => {
      teleportHandlerRef.current = () => {};
      observer.disconnect();
      window.removeEventListener("scroll", handleScrollBounds);
    };
  }, [onActiveStationChange, reducedMotion, teleportHandlerRef]);

  // The dynamic import can finish after the parent tried to restore the chapter.
  useEffect(() => {
    if (initialStation.current > 0) {
      teleportHandlerRef.current(initialStation.current, true);
    }
  }, [teleportHandlerRef]);

  return (
    <main
      id="classic-skip"
      tabIndex={-1}
      className="relative z-10 mx-auto flex w-full max-w-5xl flex-col gap-16 px-4 pt-12 pb-24 outline-none sm:px-6 lg:px-8"
    >
      {/* 01 INTRO */}
      <section
        ref={(el) => {
          sectionRefs.current[0] = el;
        }}
        data-section-index={0}
        id="intro"
        className="spatial-glass scroll-mt-24 rounded-3xl p-6 text-center sm:p-10"
      >
        <p className="font-mono-hud text-xs tracking-[0.2em] text-emerald-300 uppercase">
          {PORTFOLIO_PROFILE.stageBadge}
        </p>
        <h1 className="font-display mt-3 text-3xl font-bold tracking-tight text-white sm:text-5xl">
          {PORTFOLIO_PROFILE.name}
        </h1>
        <p className="font-display mt-2 bg-gradient-to-r from-emerald-300 via-white to-sky-300 bg-clip-text text-xl font-semibold text-transparent sm:text-2xl">
          {PORTFOLIO_PROFILE.role}
        </p>
        <p className="mx-auto mt-4 max-w-3xl text-sm leading-relaxed text-slate-300 sm:text-base">
          {PORTFOLIO_PROFILE.objective}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {PORTFOLIO_PROFILE.credentials.map((item) => (
            <span
              key={item}
              className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono-hud text-[11px] text-slate-200"
            >
              {item}
            </span>
          ))}
        </div>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => teleportHandlerRef.current(1)}
            className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2.5 font-mono-hud text-xs font-bold tracking-[0.12em] text-[#05140E] uppercase transition hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <span>Explore Experience</span>
            <ArrowDown className="h-4 w-4" />
          </button>
          <a
            href={PORTFOLIO_PROFILE.resumeUrl}
            download={PORTFOLIO_PROFILE.resumeFilename}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-5 py-2.5 font-mono-hud text-xs font-semibold tracking-[0.12em] text-slate-100 uppercase transition hover:border-emerald-400/50 hover:text-emerald-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <FileDown className="h-4 w-4 text-emerald-400" />
            <span>Resume PDF</span>
          </a>
        </div>
      </section>

      {/* 02 WORK EXPERIENCE */}
      <section
        ref={(el) => {
          sectionRefs.current[1] = el;
        }}
        data-section-index={1}
        id="experience"
        className="scroll-mt-24 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 font-mono-hud text-xs tracking-[0.18em] text-emerald-300 uppercase">
              <Briefcase className="h-3.5 w-3.5" />
              <span>02 // Work Experience</span>
            </span>
            <h2 className="font-display mt-1 text-2xl font-bold text-white sm:text-3xl">
              Industry &amp; Engineering Track
            </h2>
          </div>
        </div>

        <div className="space-y-4">
          {WORK_EXPERIENCE_ENTRIES.map((entry) => (
            <article
              key={`${entry.period}-${entry.organization}`}
              className="spatial-glass rounded-2xl p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-semibold text-white">
                    {entry.role}
                  </h3>
                  <p className="font-mono-hud text-xs text-sky-300">
                    {entry.organization} · {entry.location}
                  </p>
                </div>
                <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 font-mono-hud text-[11px] text-emerald-200">
                  {entry.period}
                </span>
              </div>
              <ul className="mt-3 space-y-1.5 text-sm leading-relaxed text-slate-300">
                {entry.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {entry.stackTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono-hud text-[10px] text-slate-300"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 03 PROJECTS */}
      <section
        ref={(el) => {
          sectionRefs.current[2] = el;
        }}
        data-section-index={2}
        id="projects"
        className="scroll-mt-24 space-y-4"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 font-mono-hud text-xs tracking-[0.18em] text-sky-300 uppercase">
              <Layers3 className="h-3.5 w-3.5" />
              <span>03 // Selected Projects</span>
            </span>
            <h2 className="font-display mt-1 text-2xl font-bold text-white sm:text-3xl">
              Flagship Systems &amp; Resume Archive
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_TABS.map((tab) => {
              const active = projectFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setProjectFilter(tab)}
                  className={`rounded-full px-3 py-1 font-mono-hud text-[10.5px] uppercase transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                    active
                      ? tab === "Featured"
                        ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/50"
                        : "bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/50"
                      : "border border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {tab} ({filterCounts[tab]})
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleProjects.map((project) => {
            const badgeClass =
              project.accent === "emerald"
                ? "bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30"
                : project.accent === "amber"
                  ? "bg-amber-400/15 text-amber-200 ring-1 ring-amber-300/30"
                  : "bg-sky-400/15 text-sky-300 ring-1 ring-sky-400/30";
            return (
              <article
                key={project.id}
                className="spatial-glass flex flex-col justify-between rounded-2xl p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md px-2 py-0.5 font-mono-hud text-[10px] font-semibold ${badgeClass}`}
                      >
                        {project.code}
                      </span>
                      <span className="font-mono-hud text-[10px] text-slate-400">
                        {project.period}
                      </span>
                    </div>
                    <span className="font-mono-hud text-[10px] text-emerald-300">
                      {project.status}
                    </span>
                  </div>

                  <h3 className="font-display mt-2.5 text-lg font-semibold text-white">
                    {project.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {project.tagline}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {project.stack.slice(0, 5).map((tech) => (
                      <span
                        key={tech}
                        className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono-hud text-[10px] text-slate-300"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                  <button
                    type="button"
                    onClick={() => onSelectProject(project)}
                    className="inline-flex items-center gap-1.5 rounded-md font-mono-hud text-[11px] font-medium text-sky-300 transition hover:text-emerald-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                  >
                    <Layers3 className="h-3.5 w-3.5" />
                    <span>Inspect Dossier</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    {project.repoUrl && (
                      <a
                        href={project.repoUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono-hud text-[10px] text-slate-200 uppercase hover:border-sky-400/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                      >
                        <span>{project.repoLabel ?? "Repo"}</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    )}
                    {project.secondaryRepoUrl && (
                      <a
                        href={project.secondaryRepoUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono-hud text-[10px] text-slate-200 uppercase hover:border-sky-400/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                      >
                        <span>{project.secondaryRepoLabel ?? "Frontend"}</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    )}
                    {project.demoUrl && (
                      <a
                        href={project.demoUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono-hud text-[10px] text-emerald-200 uppercase hover:border-emerald-400/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                      >
                        <span>{project.demoLabel ?? "Live"}</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    )}
                    {project.evidenceUrl && (
                      <a
                        href={project.evidenceUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono-hud text-[10px] text-sky-200 uppercase hover:border-sky-400/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                      >
                        <span>{project.evidenceLabel ?? "Evidence"}</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    )}
                    {project.secondaryEvidenceUrl && (
                      <a
                        href={project.secondaryEvidenceUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono-hud text-[10px] text-emerald-200 uppercase hover:border-emerald-400/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                      >
                        <span>{project.secondaryEvidenceLabel ?? "Slides"}</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 04 EDUCATION & CREDENTIALS */}
      <section
        ref={(el) => {
          sectionRefs.current[3] = el;
        }}
        data-section-index={3}
        id="credentials"
        className="scroll-mt-24 space-y-4"
      >
        <div>
          <span className="inline-flex items-center gap-1.5 font-mono-hud text-xs tracking-[0.18em] text-sky-300 uppercase">
            <GraduationCap className="h-3.5 w-3.5" />
            <span>04 // Education &amp; Credentials</span>
          </span>
          <h2 className="font-display mt-1 text-2xl font-bold text-white sm:text-3xl">
            Education, Certification &amp; Recognition
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-4">
            <article className="spatial-glass rounded-2xl border-emerald-400/25 p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-hud text-[10px] text-emerald-300 uppercase">
                  Education
                </span>
                <span className="font-mono-hud text-[11px] text-slate-300">
                  {EDUCATION_ENTRY.period}
                </span>
              </div>
              <h3 className="font-display mt-1 text-xl font-bold text-white">
                {EDUCATION_ENTRY.school}
              </h3>
              <p className="font-mono-hud text-xs text-sky-300">
                {EDUCATION_ENTRY.degree} · {EDUCATION_ENTRY.location}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                {EDUCATION_ENTRY.focus}
              </p>
            </article>

            {ACTIVITIES.map((act) => (
              <article key={act.id} className="spatial-glass rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono-hud text-[10px] text-sky-300 uppercase">
                    <Users className="h-3.5 w-3.5" />
                    <span>Activities</span>
                  </span>
                  <span className="font-mono-hud text-[11px] text-emerald-300">
                    {act.period}
                  </span>
                </div>
                <h3 className="font-display mt-1 text-base font-semibold text-white">
                  {act.organization}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  {act.summary}
                </p>
              </article>
            ))}
          </div>

          <div className="space-y-4">
            {CERTIFICATIONS.map((cert) => (
              <article key={cert.id} className="spatial-glass rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono-hud text-[10px] text-emerald-300 uppercase">
                    <Award className="h-3.5 w-3.5" />
                    <span>Certification · {cert.issuer}</span>
                  </span>
                  <span className="font-mono-hud text-[11px] text-slate-400">
                    {cert.date}
                  </span>
                </div>
                <h3 className="font-display mt-1 text-base font-semibold text-white">
                  {cert.title}
                </h3>
                <p className="mt-1 text-xs text-slate-300">{cert.detail}</p>
              </article>
            ))}

            {RECOGNITIONS.map((rec) => (
              <article key={rec.id} className="spatial-glass rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono-hud text-[10px] text-sky-300 uppercase">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Recognition · {rec.issuer}</span>
                  </span>
                  <span className="font-mono-hud text-[11px] text-slate-400">
                    {rec.date}
                  </span>
                </div>
                <h3 className="font-display mt-1 text-base font-semibold text-white">
                  {rec.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  {rec.detail}
                </p>
                <div className="mt-2 flex flex-wrap gap-3">
                  {rec.url && (
                    <a
                      href={rec.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 rounded font-mono-hud text-[10px] text-sky-300 uppercase hover:text-emerald-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                    >
                      <span>{rec.linkLabel}</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  )}
                  {rec.secondaryUrl && (
                    <a
                      href={rec.secondaryUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 rounded font-mono-hud text-[10px] text-emerald-300 uppercase hover:text-sky-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                    >
                      <span>{rec.secondaryLinkLabel}</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 05 TECHNICAL SKILLS */}
      <section
        ref={(el) => {
          sectionRefs.current[4] = el;
        }}
        data-section-index={4}
        id="skills"
        className="scroll-mt-24 space-y-4"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 font-mono-hud text-xs tracking-[0.18em] text-emerald-300 uppercase">
              <Terminal className="h-3.5 w-3.5" />
              <span>05 // Technical Skills</span>
            </span>
            <h2 className="font-display mt-1 text-2xl font-bold text-white sm:text-3xl">
              Languages, Tools &amp; Stack Graph
            </h2>
          </div>

          <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1">
            <button
              type="button"
              aria-pressed={skillsView === "resume"}
              onClick={() => setSkillsView("resume")}
              className={`rounded-full px-3 py-1 font-mono-hud text-[10px] uppercase transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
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
              className={`rounded-full px-3 py-1 font-mono-hud text-[10px] uppercase transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                skillsView === "graph"
                  ? "bg-sky-500/25 text-sky-200"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Stack Graph ({SKILL_NODES.length})
            </button>
          </div>
        </div>

        {skillsView === "resume" ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {RESUME_SKILL_GROUPS.map((group) => (
              <div key={group.id} className="spatial-glass rounded-2xl p-5">
                <h3 className="font-mono-hud text-xs font-semibold tracking-[0.14em] text-emerald-300 uppercase">
                  {group.category}
                </h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {group.items.map((item) => (
                    <span
                      key={item}
                      className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1 font-mono-hud text-xs text-slate-200"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {(["All", ...SKILL_DOMAINS] as const).map((domain) => (
                <button
                  key={domain}
                  type="button"
                  aria-pressed={selectedDomain === domain}
                  onClick={() => {
                    setSelectedDomain(domain);
                    setPinnedSkillId(null);
                  }}
                  className={`rounded-full px-3 py-1 font-mono-hud text-[11px] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                    selectedDomain === domain
                      ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/50"
                      : "border border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {domain}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredSkills.map((skill) => {
                const isSelected = pinnedSkillId === skill.id;
                const isActive = activeSkillId === skill.id;
                const isDimmed =
                  highlightedSkillIds !== null &&
                  !highlightedSkillIds.has(skill.id);
                return (
                  <button
                    key={skill.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      setPinnedSkillId((curr) =>
                        curr === skill.id ? null : skill.id
                      )
                    }
                    onMouseEnter={() => setHoveredSkillId(skill.id)}
                    onMouseLeave={() => setHoveredSkillId(null)}
                    onFocus={() => setHoveredSkillId(skill.id)}
                    onBlur={() => setHoveredSkillId(null)}
                    className={`spatial-glass rounded-xl p-3.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                      isActive
                        ? "border-emerald-400/60"
                        : "hover:border-sky-400/40"
                    } ${isDimmed ? "opacity-35" : "opacity-100"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-white">
                        {skill.name}
                      </span>
                      <span className="font-mono-hud text-[10px] text-emerald-300 uppercase">
                        {skill.level}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {skill.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 06 CONTACT */}
      <section
        ref={(el) => {
          sectionRefs.current[5] = el;
        }}
        data-section-index={5}
        id="contact"
        className="spatial-glass scroll-mt-24 rounded-3xl p-6 text-center sm:p-10"
      >
        <span className="font-mono-hud text-xs tracking-[0.2em] text-emerald-300 uppercase">
          06 // Contact · Open to Roles
        </span>
        <h2 className="font-display mt-2 text-3xl font-bold text-white sm:text-4xl">
          Let&apos;s Connect
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-300">
          {PORTFOLIO_PROFILE.location} ·{" "}
          <a
            href={`tel:${PORTFOLIO_PROFILE.phone}`}
            className="rounded text-emerald-300 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            {PORTFOLIO_PROFILE.phoneDisplay}
          </a>
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <a
            href={PORTFOLIO_PROFILE.resumeUrl}
            download={PORTFOLIO_PROFILE.resumeFilename}
            className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2.5 font-mono-hud text-xs font-bold tracking-[0.12em] text-[#05140E] uppercase transition hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <FileDown className="h-4 w-4" />
            <span>Download Resume PDF</span>
          </a>

          <button
            type="button"
            onClick={() => onCopyEmail(PORTFOLIO_PROFILE.email)}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2.5 font-mono-hud text-xs text-white transition hover:border-emerald-400/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            {copiedEmail ? (
              <>
                <Check className="h-4 w-4 text-emerald-400" />
                <span>Email Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                <span>{PORTFOLIO_PROFILE.email}</span>
              </>
            )}
          </button>

          <a
            href={`mailto:${PORTFOLIO_PROFILE.email}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2.5 font-mono-hud text-xs text-slate-200 uppercase hover:border-sky-400/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <Mail className="h-4 w-4 text-sky-400" />
            <span>Email</span>
          </a>

          <a
            href={`tel:${PORTFOLIO_PROFILE.phone}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2.5 font-mono-hud text-xs text-slate-200 uppercase hover:border-emerald-400/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <Phone className="h-4 w-4 text-emerald-400" />
            <span>Call</span>
          </a>

          <a
            href={PORTFOLIO_PROFILE.socials[0].url}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2.5 font-mono-hud text-xs text-slate-200 uppercase hover:border-sky-400/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <GitHubIcon className="h-4 w-4" />
            <span>GitHub</span>
          </a>

          <a
            href={PORTFOLIO_PROFILE.socials[1].url}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2.5 font-mono-hud text-xs text-slate-200 uppercase hover:border-sky-400/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <LinkedInIcon className="h-4 w-4" />
            <span>LinkedIn</span>
          </a>

          <button
            type="button"
            onClick={() =>
              sectionRefs.current[0]?.scrollIntoView({
                behavior: reducedMotion ? "auto" : "smooth",
                block: "start",
              })
            }
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2.5 font-mono-hud text-xs text-slate-200 uppercase transition hover:border-emerald-400/50 hover:text-emerald-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <ArrowUp aria-hidden="true" className="h-4 w-4 text-emerald-300" />
            <span>Back to Top</span>
          </button>
        </div>
      </section>
    </main>
  );
}
