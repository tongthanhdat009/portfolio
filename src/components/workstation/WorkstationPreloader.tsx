"use client";

import { memo } from "react";
import { Check, FileDown, Layers } from "lucide-react";
import { PORTFOLIO_PROFILE } from "@/data/portfolio";
import type { StudioLoadProgress } from "./WorkstationEngine";

interface WorkstationPreloaderProps {
  progress: StudioLoadProgress;
  exiting: boolean;
  onSwitchToClassic?: () => void;
}

const STAGES: {
  id: StudioLoadProgress["stage"];
  code: string;
  label: string;
}[] = [
  { id: "fetching", code: "01", label: "3D Assets" },
  { id: "decoding", code: "02", label: "Geometry" },
  { id: "shaders", code: "03", label: "Shaders" },
];

const STAGE_ANNOUNCEMENTS: Record<StudioLoadProgress["stage"], string> = {
  fetching: "Loading 3D studio assets",
  decoding: "Decoding 3D studio geometry",
  shaders: "Compiling 3D studio lighting and shaders",
  ready: "3D studio ready",
};

function getStageRank(stage: StudioLoadProgress["stage"]): number {
  if (stage === "fetching") return 0;
  if (stage === "decoding") return 1;
  if (stage === "shaders") return 2;
  return 3;
}

function formatKb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  return `${Math.round(bytes / 1024)} KB`;
}

export const WorkstationPreloader = memo(function WorkstationPreloader({
  progress,
  exiting,
  onSwitchToClassic,
}: WorkstationPreloaderProps) {
  const rank = getStageRank(progress.stage);
  const clampedPct = Math.max(4, Math.min(100, Math.round(progress.percent)));
  const hasByteTelemetry =
    progress.stage === "fetching" && progress.totalBytes > 0;

  return (
    <div
      data-studio-preloader="true"
      className={`fixed inset-0 z-[35] flex items-center justify-center overflow-hidden bg-[#06080C] px-4 pt-14 pb-6 motion-safe:transition-all motion-safe:duration-300 ${
        exiting
          ? "pointer-events-none scale-[1.015] opacity-0"
          : "pointer-events-auto scale-100 opacity-100"
      }`}
    >
      {/* Discrete stage-only screen-reader live region (never floods per-chunk bytes) */}
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {STAGE_ANNOUNCEMENTS[progress.stage]}
      </span>

      {/* Subtle architectural blueprint grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(148,163,184,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.045) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage:
            "radial-gradient(ellipse 75% 65% at 50% 50%, black 30%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 75% 65% at 50% 50%, black 30%, transparent 100%)",
        }}
      />

      {/* Ambient Saigon studio light glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-amber-400/[0.07] blur-[110px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -bottom-24 h-96 w-96 rounded-full bg-sky-400/[0.08] blur-[110px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400/[0.06] blur-[95px]"
      />

      <div className="relative z-10 flex w-full max-w-[420px] flex-col items-center text-center">
        {/* Isometric 45° Architectural Cutaway Studio Emblem */}
        <div
          aria-hidden="true"
          className="relative mb-5 flex h-20 w-20 items-center justify-center [@media(max-height:540px)]:hidden sm:mb-6 sm:h-24 sm:w-24"
        >
          <div className="absolute inset-0 rounded-2xl border border-emerald-400/20 bg-gradient-to-br from-emerald-500/10 via-[#0B111A]/80 to-sky-500/10 shadow-[0_18px_50px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.1)]" />
          <svg
            viewBox="0 0 100 100"
            className="relative h-14 w-14 sm:h-16 sm:w-16"
            fill="none"
          >
            <defs>
              <linearGradient
                id="studioCubeGrad"
                x1="12"
                y1="14"
                x2="88"
                y2="86"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#FBBF24" />
                <stop offset="48%" stopColor="#10B981" />
                <stop offset="100%" stopColor="#38BDF8" />
              </linearGradient>
            </defs>
            <path
              d="M50 12 L84 31 L84 69 L50 88 L16 69 L16 31 Z"
              stroke="rgba(148,163,184,0.22)"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M50 12 L84 31 L84 69 L50 88 L16 69 L16 31 Z"
              stroke="url(#studioCubeGrad)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="animate-studio-dash"
            />
            <path
              d="M50 12 L50 50 M50 50 L84 69 M50 50 L16 69"
              stroke="rgba(148,163,184,0.24)"
              strokeWidth="1.25"
              strokeDasharray="3 3"
            />
            <path
              d="M36 46 L50 38 L64 46 L64 56 L50 64 L36 56 Z"
              fill="rgba(16,185,129,0.14)"
              stroke="#10B981"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <circle cx="50" cy="51" r="3" fill="#38BDF8" />
          </svg>
        </div>

        {/* Immediate Candidate Identity */}
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/[0.08] px-3 py-1 font-mono-hud text-[9.5px] tracking-[0.18em] text-emerald-300 uppercase">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#10B981] motion-safe:animate-pulse"
          />
          <span>Saigon Interactive 3D Studio</span>
        </span>

        <p className="mt-3 font-display text-2xl font-bold tracking-tight text-white sm:text-[28px]">
          {PORTFOLIO_PROFILE.name}
        </p>
        <p className="mt-1 font-display text-xs font-medium text-slate-300 sm:text-sm">
          {PORTFOLIO_PROFILE.role}
        </p>

        {/* Glass Telemetry Progress Module */}
        <div className="mt-6 w-full rounded-2xl border border-white/10 bg-[#0B1018]/92 p-4 text-left shadow-[0_20px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.06)] [@media(max-height:540px)]:mt-3 [@media(max-height:540px)]:p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono-hud text-[10px] tracking-[0.2em] text-slate-300 uppercase">
              LOADING 3D STUDIO
            </p>
            <span className="font-mono-hud text-sm font-semibold tabular-nums text-emerald-300">
              {clampedPct}%
            </span>
          </div>

          {/* Live Progress Bar with ARIA progressbar semantics */}
          <div
            role="progressbar"
            aria-label="Loading 3D studio"
            aria-valuenow={clampedPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="relative mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/[0.07]"
          >
            <div
              className="relative h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-300 to-sky-400 shadow-[0_0_14px_rgba(16,185,129,0.55)] motion-safe:transition-[width] motion-safe:duration-200 motion-safe:ease-out"
              style={{ width: `${clampedPct}%` }}
            >
              <div
                aria-hidden="true"
                className="animate-studio-shimmer absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/45 to-transparent"
              />
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 font-mono-hud text-[10px] text-slate-400">
            <span className="truncate text-slate-200">{progress.label}</span>
            {hasByteTelemetry && (
              <span className="shrink-0 tabular-nums text-slate-400">
                {formatKb(progress.loadedBytes)} / {formatKb(progress.totalBytes)}
              </span>
            )}
          </div>

          {/* 3-Step Pipeline Status Chips */}
          <div className="mt-3.5 grid grid-cols-3 gap-1.5 border-t border-white/[0.07] pt-3">
            {STAGES.map((st, idx) => {
              const done = rank > idx;
              const active = rank === idx;
              return (
                <div
                  key={st.id}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 font-mono-hud text-[9.5px] tracking-[0.06em] uppercase transition-colors ${
                    done
                      ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                      : active
                        ? "border-sky-400/40 bg-sky-500/12 text-sky-200"
                        : "border-white/[0.08] bg-white/[0.03] text-slate-400"
                  }`}
                >
                  {done ? (
                    <Check
                      aria-hidden="true"
                      className="h-3 w-3 shrink-0 text-emerald-400"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        active
                          ? "bg-sky-400 motion-safe:animate-pulse"
                          : "bg-slate-500"
                      }`}
                    />
                  )}
                  <span className="truncate">{st.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* High-Contrast Recruiter Quick Actions while 3D initializes */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {onSwitchToClassic && (
            <button
              type="button"
              onClick={onSwitchToClassic}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/10 px-3.5 py-1.5 font-mono-hud text-[10px] tracking-[0.12em] text-slate-100 uppercase transition hover:border-sky-300 hover:bg-sky-500/20 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
            >
              <Layers aria-hidden="true" className="h-3.5 w-3.5 text-sky-400" />
              <span>Instant 2D Classic View</span>
            </button>
          )}
          <a
            href={PORTFOLIO_PROFILE.resumeUrl}
            download={PORTFOLIO_PROFILE.resumeFilename}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-1.5 font-mono-hud text-[10px] tracking-[0.12em] text-emerald-200 uppercase transition hover:border-emerald-300 hover:bg-emerald-500/20 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <FileDown aria-hidden="true" className="h-3.5 w-3.5 text-emerald-400" />
            <span>Resume PDF</span>
          </a>
        </div>
      </div>
    </div>
  );
});
