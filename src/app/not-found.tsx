import type { Metadata } from "next";
import Link from "next/link";
import { PORTFOLIO_PROFILE } from "@/data/portfolio";

export const metadata: Metadata = {
  title: "404 — Page Not Found | Tống Thành Đạt",
  description:
    "The requested page was not found. Return to Tống Thành Đạt's engineering portfolio or download the resume.",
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
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <span className="micro">{PORTFOLIO_PROFILE.name}</span>
      <h1 className="text-5xl font-medium tracking-tighter">404 · Page not found</h1>
      <div className="micro flex flex-wrap justify-center gap-6 underline underline-offset-4">
        <Link className="py-3" href="/">Portfolio</Link>
        <a className="py-3" href={PORTFOLIO_PROFILE.resumeUrl} download={PORTFOLIO_PROFILE.resumeFilename}>
          Download résumé
        </a>
      </div>
    </main>
  );
}
