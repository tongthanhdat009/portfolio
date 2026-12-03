import type { Metadata } from "next";
import Link from "next/link";
import { PORTFOLIO_PROFILE } from "@/data/portfolio";

export const metadata: Metadata = {
  title: "404 — Page Not Found | Tống Thành Đạt",
  description:
    "The requested page was not found. Return to Tống Thành Đạt's interactive 3D portfolio or Classic Resume view.",
  robots: {
    index: false,
    follow: false,
  },
  alternates: {
    canonical: null,
  },
};

export default function NotFound() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#07080B] px-6 py-16 text-center text-[#F4F7FB]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(148,163,184,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.05) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      <div className="relative z-10 w-full max-w-md rounded-3xl border border-white/10 bg-[#0B1018]/92 p-8 shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 font-mono-hud text-[11px] tracking-[0.18em] text-emerald-300 uppercase">
          404 // ROUTE NOT FOUND
        </span>

        <h1 className="font-display mt-5 text-3xl font-bold tracking-tight text-white">
          Off the Workstation Map
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
          This route does not exist on {PORTFOLIO_PROFILE.name}&apos;s portfolio.
          Jump back to the 3D Saigon Studio, switch to the 2D Classic Resume, or
          download the PDF directly.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:justify-center">
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-gradient-to-r from-emerald-400 to-sky-400 px-5 py-2 font-mono-hud text-xs font-semibold tracking-[0.12em] text-[#05100C] uppercase transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            Return to 3D Studio
          </Link>
          <Link
            href="/?view=classic"
            className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-sky-400/35 bg-sky-500/10 px-5 py-2 font-mono-hud text-xs font-medium tracking-[0.12em] text-sky-200 uppercase transition hover:border-sky-300 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            Classic Resume
          </Link>
          <a
            href={PORTFOLIO_PROFILE.resumeUrl}
            download={PORTFOLIO_PROFILE.resumeFilename}
            className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-white/15 bg-white/[0.04] px-5 py-2 font-mono-hud text-xs font-medium tracking-[0.12em] text-slate-200 uppercase transition hover:border-emerald-400/45 hover:text-emerald-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            Download Resume PDF
          </a>
        </div>
      </div>
    </main>
  );
}
