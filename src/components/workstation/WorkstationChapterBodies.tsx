"use client";

import { memo, useMemo } from "react";
import {
  ArrowUpRight,
  Award,
  Check,
  CheckCircle2,
  Copy,
  FileDown,
  Layers,
  Mail,
  ShieldCheck,
  Sparkles,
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
import { GitHubIcon, LinkedInIcon } from "@/components/ui/BrandIcons";

export const DOMAIN_SHORT_LABELS: Record<SkillDomain, string> = {
  "Quantitative & Data": "Quant",
  "AI & LLM Agents": "AI Agents",
  "Backend & Systems": "Backend",
};

export const PROJECT_FILTER_TABS: ProjectFilterTab[] = [
  "Featured",
  "All",
  "AI & Quant",
  "Full-Stack",
  "QA · Mobile · UX",
];

export function computeProjectFilterCounts(): Record<ProjectFilterTab, number> {
  const counts: Record<ProjectFilterTab, number> = {
    Featured: PROJECTS.filter((p) => p.featured).length,
    All: PROJECTS.length,
    "AI & Quant": 0,
    "Full-Stack": 0,
    "QA · Mobile · UX": 0,
  };
  for (const prj of PROJECTS) {
    counts[prj.category] += 1;
  }
  return counts;
}

export function computeSkillDomainCounts(): Record<SkillDomain | "All", number> {
  const counts: Record<SkillDomain | "All", number> = {
    All: SKILL_NODES.length,
    "Quantitative & Data": 0,
    "AI & LLM Agents": 0,
    "Backend & Systems": 0,
  };
  for (const node of SKILL_NODES) {
    counts[node.domain] += 1;
  }
  return counts;
}

export function getProjectAccentBadgeClass(accent: ProjectItem["accent"]): string {
  if (accent === "cyan") {
    return "bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/40";
  }
  if (accent === "amber") {
    return "bg-amber-400/15 text-amber-200 ring-1 ring-amber-300/40";
  }
  return "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/40";
}

export const ExperienceTimelineList = memo(function ExperienceTimelineList({
  compact = false,
}: {
  compact?: boolean;
}) {
  return (
    <ol className="space-y-3.5 border-l border-emerald-400/35 pl-4">
      {WORK_EXPERIENCE_ENTRIES.map((entry) => (
        <li
          key={`${entry.period}-${entry.organization}`}
          className="relative"
        >
          <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border border-emerald-300 bg-[#080C12]" />
          <p className="font-mono-hud text-[10px] tracking-[0.12em] text-emerald-300">
            {entry.period}
          </p>
          <h3 className="font-display text-sm font-semibold text-slate-100">
            {entry.role}
          </h3>
          <p className="font-mono-hud text-[10.5px] text-sky-300/90">
            {entry.organization} · {entry.location}
          </p>
          <ul
            className={`mt-1.5 space-y-1 leading-relaxed text-slate-300/90 ${
              compact ? "text-[12px]" : "text-[11.5px]"
            }`}
          >
            {entry.highlights.map((item) => (
              <li key={item} className="flex items-start gap-1.5">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-400/80" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
});

export const ProjectDetailArticle = memo(function ProjectDetailArticle({
  project,
  compact = false,
}: {
  project: ProjectItem;
  compact?: boolean;
}) {
  const accentBadgeClass = getProjectAccentBadgeClass(project.accent);
  const hasLinks = Boolean(
    project.demoUrl ||
      project.repoUrl ||
      project.secondaryRepoUrl ||
      project.evidenceUrl ||
      project.secondaryEvidenceUrl
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`rounded-md px-2 py-0.5 font-mono-hud text-[10px] font-semibold tracking-[0.1em] ${accentBadgeClass}`}
        >
          {project.code}
        </span>
        <span className="rounded-md border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 font-mono-hud text-[9.5px] tracking-[0.08em] text-emerald-300 uppercase">
          {project.status}
        </span>
        <span className="font-mono-hud text-[10px] text-slate-400 sm:text-[10.5px]">
          {project.domain} · {project.period}
        </span>
      </div>

      <h3 className="mt-2 font-display text-lg leading-snug font-bold tracking-tight text-white sm:text-[21px]">
        {project.title}
      </h3>

      <p className="mt-1.5 text-[13px] leading-relaxed text-slate-300">
        {project.tagline}
      </p>

      {hasLinks && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {project.demoUrl && (
            <a
              href={project.demoUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-400 to-sky-400 px-3 py-1.5 font-mono-hud text-[10.5px] font-semibold tracking-[0.06em] text-[#05100C] uppercase transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <span>{project.demoLabel ?? "Live Demo"}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          )}
          {project.repoUrl && (
            <a
              href={project.repoUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1.5 font-mono-hud text-[10.5px] tracking-[0.06em] text-slate-100 uppercase transition hover:border-sky-400/50 hover:bg-sky-500/10 hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <GitHubIcon className="h-3.5 w-3.5 text-sky-400" />
              <span>{project.repoLabel ?? "Source Repo"}</span>
              <ArrowUpRight className="h-3 w-3 text-slate-400" />
            </a>
          )}
          {project.secondaryRepoUrl && (
            <a
              href={project.secondaryRepoUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1.5 font-mono-hud text-[10.5px] tracking-[0.06em] text-slate-100 uppercase transition hover:border-sky-400/50 hover:bg-sky-500/10 hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <GitHubIcon className="h-3.5 w-3.5 text-sky-400" />
              <span>{project.secondaryRepoLabel ?? "Frontend"}</span>
              <ArrowUpRight className="h-3 w-3 text-slate-400" />
            </a>
          )}
          {project.evidenceUrl && (
            <a
              href={project.evidenceUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-sky-400/30 bg-sky-500/10 px-2.5 py-1.5 font-mono-hud text-[10.5px] tracking-[0.06em] text-sky-200 uppercase transition hover:border-sky-400/60 hover:bg-sky-500/20 focus-visible:outline-2 focus-visible:outline-sky-400"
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
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1.5 font-mono-hud text-[10.5px] tracking-[0.06em] text-emerald-200 uppercase transition hover:border-emerald-400/60 hover:bg-emerald-500/20 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <span>{project.secondaryEvidenceLabel ?? "Slides"}</span>
              <ArrowUpRight className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      {/* 3 Key Metrics */}
      <div
        className={`mt-3.5 grid gap-2 ${
          compact ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-3"
        }`}
      >
        {project.metrics.map((metric, idx) => (
          <div
            key={metric.label}
            className={`rounded-xl border border-white/10 bg-[#0B111B]/90 px-3 py-2 ${
              compact && idx === 2 ? "col-span-2 sm:col-span-1" : ""
            }`}
          >
            <div className="font-mono-hud text-[9.5px] tracking-[0.12em] text-slate-400 uppercase">
              {metric.label}
            </div>
            <div className="mt-0.5 font-display text-[13px] font-semibold text-sky-200">
              {metric.value}
            </div>
          </div>
        ))}
      </div>

      {/* System Architecture */}
      <div className="mt-3.5 rounded-xl border border-sky-400/20 bg-sky-500/[0.045] p-3.5">
        <h4 className="inline-flex items-center gap-1.5 font-mono-hud text-[10.5px] font-semibold tracking-[0.14em] text-sky-300 uppercase">
          <Layers className="h-3.5 w-3.5" />
          <span>System Architecture</span>
        </h4>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-200 sm:text-[13px]">
          {project.architecture}
        </p>
        <ul className="mt-2.5 space-y-1.5 text-[12px] leading-relaxed text-slate-300 sm:text-[12.5px]">
          {project.architecturePoints.map((point) => (
            <li key={point} className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Problem & Impact */}
      <div
        className={`mt-3 grid gap-2.5 ${
          compact ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
        }`}
      >
        <div className="rounded-xl border border-white/10 bg-white/[0.025] p-3.5">
          <h4 className="inline-flex items-center gap-1.5 font-mono-hud text-[10.5px] font-semibold tracking-[0.14em] text-slate-200 uppercase">
            <ShieldCheck className="h-3.5 w-3.5 text-sky-400" />
            <span>Problem Context</span>
          </h4>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-300 sm:text-[13px]">
            {project.problem}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-400/20 bg-emerald-500/[0.045] p-3.5">
          <h4 className="font-mono-hud text-[10.5px] font-semibold tracking-[0.14em] text-emerald-300 uppercase">
            Verified Impact &amp; Outcome
          </h4>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-200 sm:text-[13px]">
            {project.impactSummary}
          </p>
        </div>
      </div>

      {/* Complete Tech Stack */}
      <div className="mt-3.5">
        <div className="font-mono-hud text-[10px] tracking-[0.14em] text-slate-400 uppercase">
          Technology Stack ({project.stack.length})
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {project.stack.map((tech) => (
            <span
              key={tech}
              className="rounded-md border border-white/10 bg-white/[0.05] px-2.5 py-1 font-mono-hud text-[10.5px] text-slate-200 sm:text-[11px]"
            >
              {tech}
            </span>
          ))}
        </div>
      </div>
    </>
  );
});

export const CredentialsArticleList = memo(function CredentialsArticleList({
  compact = false,
}: {
  compact?: boolean;
}) {
  const detailTextClass = compact ? "text-[12px]" : "text-[11.5px]";

  return (
    <>
      <article className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.06] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-mono-hud text-[10px] tracking-[0.14em] text-emerald-300 uppercase">
            Education
          </h3>
          <span className="font-mono-hud text-[10px] text-slate-300">
            {EDUCATION_ENTRY.period}
          </span>
        </div>
        <p className="mt-0.5 font-display text-base font-bold text-slate-50">
          {EDUCATION_ENTRY.school}
        </p>
        <p className="font-mono-hud text-[10.5px] text-sky-300">
          {EDUCATION_ENTRY.degree} · {EDUCATION_ENTRY.location}
        </p>
        <p className={`mt-1 leading-snug text-slate-300/90 ${detailTextClass}`}>
          {EDUCATION_ENTRY.focus}
        </p>
      </article>

      <div className="flex flex-col gap-1.5">
        <h3 className="inline-flex items-center gap-1.5 font-mono-hud text-[10px] tracking-[0.16em] text-slate-400 uppercase">
          <Award className="h-3.5 w-3.5 text-emerald-400" />
          <span>Certification</span>
        </h3>
        {CERTIFICATIONS.map((cert) => (
          <article
            key={cert.id}
            className="rounded-xl border border-white/10 bg-[#0B1018]/90 px-3 py-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-hud text-[10px] text-emerald-300 uppercase">
                {cert.issuer}
              </span>
              <span className="font-mono-hud text-[10px] text-slate-400">
                {cert.date}
              </span>
            </div>
            <h4 className="mt-0.5 font-display text-sm font-semibold text-slate-100">
              {cert.title}
            </h4>
            <p className={`mt-0.5 text-slate-300/90 ${detailTextClass}`}>
              {cert.detail}
            </p>
          </article>
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        <h3 className="inline-flex items-center gap-1.5 font-mono-hud text-[10px] tracking-[0.16em] text-slate-400 uppercase">
          <Sparkles className="h-3.5 w-3.5 text-sky-400" />
          <span>Recognition &amp; Publications</span>
        </h3>
        {RECOGNITIONS.map((rec) => (
          <article
            key={rec.id}
            className="rounded-xl border border-white/10 bg-[#0B1018]/90 px-3 py-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`font-mono-hud text-[10px] uppercase ${
                  rec.accent === "cyan" ? "text-sky-300" : "text-amber-300"
                }`}
              >
                {rec.issuer}
              </span>
              <span className="font-mono-hud text-[10px] text-slate-400">
                {rec.date}
              </span>
            </div>
            <h4 className="mt-0.5 font-display text-sm font-semibold text-slate-100">
              {rec.title}
            </h4>
            <p
              className={`mt-0.5 leading-snug text-slate-300/90 ${detailTextClass}`}
            >
              {rec.detail}
            </p>
            {(rec.url || rec.secondaryUrl) && (
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {rec.url && (
                  <a
                    href={rec.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-1.5 py-1 font-mono-hud text-[10px] text-sky-300 uppercase transition hover:bg-sky-500/10 hover:text-emerald-300 focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <span>{rec.linkLabel ?? "Verify"}</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                )}
                {rec.secondaryUrl && (
                  <a
                    href={rec.secondaryUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-1.5 py-1 font-mono-hud text-[10px] text-emerald-300 uppercase transition hover:bg-emerald-500/10 hover:text-sky-300 focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <span>{rec.secondaryLinkLabel ?? "Evidence"}</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                )}
              </div>
            )}
          </article>
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        <h3 className="inline-flex items-center gap-1.5 font-mono-hud text-[10px] tracking-[0.16em] text-slate-400 uppercase">
          <Users className="h-3.5 w-3.5 text-emerald-400" />
          <span>Activities</span>
        </h3>
        {ACTIVITIES.map((act) => (
          <article
            key={act.id}
            className="rounded-xl border border-white/10 bg-[#0B1018]/90 px-3 py-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display text-sm font-semibold text-slate-100">
                {act.organization}
              </h4>
              <span className="font-mono-hud text-[10px] text-emerald-300">
                {act.period}
              </span>
            </div>
            <p
              className={`mt-0.5 leading-snug text-slate-300/90 ${detailTextClass}`}
            >
              {act.summary}
            </p>
          </article>
        ))}
      </div>
    </>
  );
});

export const SkillsPanelContent = memo(function SkillsPanelContent({
  skillsView,
  selectedSkillDomain,
  activeSkillId,
  compact = false,
  onSelectDomain,
  onHoverSkill,
  onToggleSkill,
}: {
  skillsView: "resume" | "graph";
  selectedSkillDomain: SkillDomain | "All";
  activeSkillId: string | null;
  compact?: boolean;
  onSelectDomain: (domain: SkillDomain | "All") => void;
  onHoverSkill?: (id: string | null) => void;
  onToggleSkill: (id: string) => void;
}) {
  const domainCounts = useMemo(() => computeSkillDomainCounts(), []);

  const filteredSkills = useMemo(() => {
    if (selectedSkillDomain === "All") return SKILL_NODES;
    return SKILL_NODES.filter((node) => node.domain === selectedSkillDomain);
  }, [selectedSkillDomain]);

  const highlightedSkillIds = useMemo(() => {
    if (!activeSkillId) return null;
    const node = SKILL_NODES.find((s) => s.id === activeSkillId);
    if (!node) return null;
    return new Set([node.id, ...node.connectedIds]);
  }, [activeSkillId]);

  if (skillsView === "resume") {
    return (
      <div
        data-lenis-prevent={compact ? undefined : true}
        className={
          compact
            ? "flex flex-col gap-2.5"
            : "flex max-h-[58vh] flex-col gap-2.5 overflow-y-auto pr-1 custom-scrollbar"
        }
      >
        {RESUME_SKILL_GROUPS.map((group) => (
          <div
            key={group.id}
            className="rounded-xl border border-white/10 bg-[#0B1018]/90 p-3.5"
          >
            <h3 className="font-mono-hud text-[10px] font-semibold tracking-[0.14em] text-emerald-300/90 uppercase">
              {group.category}
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {group.items.map((item) => (
                <span
                  key={item}
                  className="rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono-hud text-[11px] text-slate-200"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      <div
        className={
          compact
            ? "no-scrollbar flex items-center gap-1.5 overflow-x-auto overscroll-x-contain pb-0.5"
            : "flex flex-wrap items-center gap-1.5"
        }
      >
        {(["All", ...SKILL_DOMAINS] as const).map((domain) => {
          const active = selectedSkillDomain === domain;
          const label = domain === "All" ? "All" : DOMAIN_SHORT_LABELS[domain];
          return (
            <button
              key={domain}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectDomain(domain)}
              className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 font-mono-hud text-[10px] tracking-[0.08em] transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                active
                  ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/50"
                  : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200"
              }`}
            >
              {label}{" "}
              <span className="opacity-70">({domainCounts[domain]})</span>
            </button>
          );
        })}
      </div>

      <p className="font-mono-hud text-[10px] tracking-[0.08em] text-slate-400">
        {compact
          ? "Tap any node to highlight coupled technologies"
          : "Hover, focus, or click any node to highlight coupled technologies"}
      </p>

      <div
        data-lenis-prevent={compact ? undefined : true}
        className={
          compact
            ? "grid grid-cols-2 gap-2"
            : "grid max-h-[48vh] grid-cols-2 gap-2 overflow-y-auto pr-1 custom-scrollbar"
        }
      >
        {filteredSkills.map((skill) => {
          const isDimmed =
            highlightedSkillIds !== null &&
            !highlightedSkillIds.has(skill.id);
          const isFocus = activeSkillId === skill.id;
          return (
            <button
              key={skill.id}
              type="button"
              aria-pressed={isFocus}
              onClick={() => onToggleSkill(skill.id)}
              onMouseEnter={
                onHoverSkill ? () => onHoverSkill(skill.id) : undefined
              }
              onMouseLeave={onHoverSkill ? () => onHoverSkill(null) : undefined}
              onFocus={onHoverSkill ? () => onHoverSkill(skill.id) : undefined}
              onBlur={onHoverSkill ? () => onHoverSkill(null) : undefined}
              className={`rounded-xl border p-2.5 text-left transition duration-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-400 ${
                isFocus
                  ? "border-emerald-400/60 bg-emerald-500/14"
                  : "border-white/10 bg-[#0B1018]/88 hover:border-sky-400/40"
              } ${isDimmed ? "opacity-35" : "opacity-100"}`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-display text-xs font-semibold text-slate-100">
                  {skill.name}
                </span>
                <span className="shrink-0 font-mono-hud text-[9px] text-emerald-300/80 uppercase">
                  {skill.level}
                </span>
              </div>
              <p className="mt-0.5 text-[10.5px] leading-snug text-slate-400">
                {skill.summary}
              </p>
            </button>
          );
        })}
      </div>
    </>
  );
});

export const ContactActionButtons = memo(function ContactActionButtons({
  copiedEmail,
  onCopyEmail,
}: {
  copiedEmail: boolean;
  onCopyEmail: (email: string) => void;
}) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      <a
        href={PORTFOLIO_PROFILE.resumeUrl}
        download={PORTFOLIO_PROFILE.resumeFilename}
        className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-500 px-4 py-2 font-mono-hud text-[11px] font-bold tracking-[0.12em] text-[#05140E] uppercase transition hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        <FileDown className="h-3.5 w-3.5" />
        <span>Resume PDF</span>
      </a>

      <button
        type="button"
        onClick={() => onCopyEmail(PORTFOLIO_PROFILE.email)}
        className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border border-white/20 bg-white/5 px-3 py-2 font-mono-hud text-[10.5px] tracking-[0.12em] text-slate-100 uppercase transition hover:border-emerald-400/50 hover:text-emerald-200 focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        {copiedEmail ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-400" />
            <span>Copied</span>
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5 text-slate-300" />
            <span>Copy</span>
          </>
        )}
      </button>

      <a
        href={`mailto:${PORTFOLIO_PROFILE.email}`}
        aria-label="Send email"
        className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-3 py-2 font-mono-hud text-[10.5px] tracking-[0.11em] text-slate-200 uppercase transition hover:border-sky-400/45 hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        <Mail className="h-3.5 w-3.5" />
        <span>Email</span>
      </a>

      <a
        href={PORTFOLIO_PROFILE.socials[0].url}
        target="_blank"
        rel="noreferrer noopener"
        aria-label="GitHub"
        className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-3 py-2 text-xs text-slate-200 transition hover:border-sky-400/45 hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        <GitHubIcon className="h-3.5 w-3.5" />
        <span className="font-mono-hud text-[10px] uppercase">GitHub</span>
      </a>

      <a
        href={PORTFOLIO_PROFILE.socials[1].url}
        target="_blank"
        rel="noreferrer noopener"
        aria-label="LinkedIn"
        className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-3 py-2 text-xs text-slate-200 transition hover:border-sky-400/45 hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        <LinkedInIcon className="h-3.5 w-3.5" />
        <span className="font-mono-hud text-[10px] uppercase">LinkedIn</span>
      </a>
    </div>
  );
});
