"use client";

import { useEffect, useRef } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Layers,
  ShieldCheck,
  X,
} from "lucide-react";
import { GitHubIcon } from "@/components/ui/BrandIcons";
import type { ProjectItem } from "@/data/portfolio";

interface ProjectDetailModalProps {
  project: ProjectItem | null;
  reducedMotion: boolean;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  positionLabel?: string;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ProjectDetailModal({
  project,
  reducedMotion,
  onClose,
  onPrev,
  onNext,
  positionLabel,
}: ProjectDetailModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const isOpen = project !== null;
  const projectId = project?.id ?? null;

  useEffect(() => {
    if (!isOpen) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        const opener = prevFocusRef.current;
        prevFocusRef.current = null;
        if (opener && opener.isConnected) {
          opener.focus({ preventScroll: true });
        }
      }
      return;
    }

    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      prevFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      closeButtonRef.current?.focus({ preventScroll: true });
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "ArrowLeft" && onPrev) {
        event.preventDefault();
        onPrev();
      } else if (event.key === "ArrowRight" && onNext) {
        event.preventDefault();
        onNext();
      } else if (event.key === "Tab" && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (event.shiftKey) {
          if (active === first || !panelRef.current.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !panelRef.current.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose, onPrev, onNext]);

  useEffect(() => {
    return () => {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        const opener = prevFocusRef.current;
        prevFocusRef.current = null;
        if (opener && opener.isConnected) {
          opener.focus({ preventScroll: true });
        }
      }
    };
  }, []);

  useEffect(() => {
    if (projectId && panelRef.current) {
      panelRef.current.scrollTop = 0;
    }
  }, [projectId]);

  if (!project) return null;

  const isEmerald = project.accent === "emerald";
  const isAmber = project.accent === "amber";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/75 p-4 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        data-lenis-prevent
        onClick={(e) => e.stopPropagation()}
        className={`spatial-glass bg-none bg-[#070B11]/95 custom-scrollbar relative max-h-[88dvh] w-full max-w-3xl overflow-y-auto overscroll-contain rounded-3xl border-sky-400/30 p-5 shadow-[0_30px_100px_rgba(0,0,0,0.85)] sm:p-8 ${
          reducedMotion ? "" : "animate-modal-enter"
        }`}
      >
        {/* Top Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`font-mono-hud rounded-md px-2.5 py-0.5 text-[11px] font-semibold tracking-wider ${
                  isEmerald
                    ? "bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/35"
                    : isAmber
                      ? "bg-amber-400/15 text-amber-200 ring-1 ring-amber-300/35"
                      : "bg-sky-400/15 text-sky-300 ring-1 ring-sky-400/35"
                }`}
              >
                {project.code}
              </span>
              <span className="font-mono-hud text-xs text-slate-400">
                {project.domain} · {project.period}
              </span>
              <span className="rounded-md border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 font-mono-hud text-[10px] text-emerald-300">
                {project.status}
              </span>
            </div>

            <h2
              id="project-modal-title"
              className="font-display mt-3 text-xl font-bold text-white sm:text-2xl md:text-3xl"
            >
              {project.title}
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">{project.tagline}</p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {(onPrev || onNext) && (
              <div className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/[0.04] p-1">
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Previous project"
                  className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                {positionLabel && (
                  <span className="px-1.5 font-mono-hud text-[11px] text-slate-300">
                    {positionLabel}
                  </span>
                )}
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Next project"
                  className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close architecture breakdown"
              className="shrink-0 rounded-xl border border-white/15 bg-white/[0.04] p-2 text-slate-300 transition hover:border-sky-400/50 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Key Metrics Row */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {project.metrics.map((metric) => (
            <div
              key={metric.label}
              className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
            >
              <div className="font-mono-hud text-[10px] tracking-wider text-slate-400 uppercase">
                {metric.label}
              </div>
              <div className="font-display mt-1 text-base font-semibold text-sky-300">
                {metric.value}
              </div>
            </div>
          ))}
        </div>

        {/* Problem Statement */}
        <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
          <h3 className="font-mono-hud flex items-center gap-2 text-xs font-semibold tracking-wider text-slate-200 uppercase">
            <ShieldCheck className="h-4 w-4 text-sky-400" />
            <span>Problem Context</span>
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {project.problem}
          </p>
        </div>

        {/* System Architecture */}
        <div className="mt-4 rounded-2xl border border-sky-400/20 bg-sky-400/[0.04] p-4 sm:p-5">
          <h3 className="font-mono-hud flex items-center gap-2 text-xs font-semibold tracking-wider text-sky-300 uppercase">
            <Layers className="h-4 w-4" />
            <span>System Architecture</span>
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-200">
            {project.architecture}
          </p>
          <ul className="mt-3 space-y-2 text-sm text-slate-300">
            {project.architecturePoints.map((point) => (
              <li key={point} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Impact & Outcome */}
        <div className="mt-4 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.04] p-4 sm:p-5">
          <h3 className="font-mono-hud text-xs font-semibold tracking-wider text-emerald-300 uppercase">
            Verified Impact &amp; Outcome
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
            {project.impactSummary}
          </p>
        </div>

        {/* Tech Stack */}
        <div className="mt-5">
          <div className="font-mono-hud mb-2 text-[11px] tracking-wider text-slate-400 uppercase">
            Technology Stack
          </div>
          <div className="flex flex-wrap gap-2">
            {project.stack.map((tech) => (
              <span
                key={tech}
                className="rounded-lg border border-white/10 bg-white/[0.05] px-3 py-1 font-mono-hud text-xs text-slate-200"
              >
                {tech}
              </span>
            ))}
          </div>
        </div>

        {/* External Links */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <div className="flex flex-wrap items-center gap-3">
            {project.repoUrl && (
              <a
                href={project.repoUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-medium text-white transition hover:border-sky-400/50 hover:bg-sky-400/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
              >
                <GitHubIcon className="h-4 w-4 text-sky-400" />
                <span>{project.repoLabel ?? "Source Repository"}</span>
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
              </a>
            )}
            {project.secondaryRepoUrl && (
              <a
                href={project.secondaryRepoUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-medium text-white transition hover:border-sky-400/50 hover:bg-sky-400/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
              >
                <GitHubIcon className="h-4 w-4 text-sky-400" />
                <span>{project.secondaryRepoLabel ?? "Secondary Repository"}</span>
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
              </a>
            )}
            {project.demoUrl && (
              <a
                href={project.demoUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-emerald-400 px-4 py-2.5 text-xs font-semibold text-[#07080B] transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
              >
                <span>{project.demoLabel ?? "Open Live Deployment"}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            {project.evidenceUrl && (
              <a
                href={project.evidenceUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-400/10 px-4 py-2.5 text-xs font-medium text-emerald-200 transition hover:bg-emerald-400/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
              >
                <span>{project.evidenceLabel ?? "Conference Evidence"}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            {project.secondaryEvidenceUrl && (
              <a
                href={project.secondaryEvidenceUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-2 rounded-xl border border-sky-400/35 bg-sky-400/10 px-4 py-2.5 text-xs font-medium text-sky-200 transition hover:bg-sky-400/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
              >
                <span>{project.secondaryEvidenceLabel ?? "Additional Evidence"}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          <span className="font-mono-hud text-[10px] text-slate-400">
            {onPrev || onNext
              ? "←/→ STEP PROJECTS · ESC TO CLOSE"
              : "ESC OR CLICK BACKDROP TO CLOSE"}
          </span>
        </div>
      </div>
    </div>
  );
}
