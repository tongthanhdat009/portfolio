import type { Metadata, Viewport } from "next";
import { PORTFOLIO_PROFILE } from "@/data/portfolio";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#e6e1df",
  colorScheme: "light dark",
};

const pageTitle = `${PORTFOLIO_PROFILE.name} | ${PORTFOLIO_PROFILE.role}`;

export const metadata: Metadata = {
  metadataBase: new URL("https://portfolio.jadt.io.vn"),
  title: pageTitle,
  description:
    "Engineering portfolio of Tống Thành Đạt covering AI agent systems, WorldQuant BRAIN alpha automation, and full-stack production projects.",
  keywords: [
    "AI Agent Engineer",
    "Full-Stack Engineer",
    "WorldQuant BRAIN",
    "ASP.NET Core",
    "React",
    "Next.js",
    "PhoBERT",
    "Tống Thành Đạt",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "https://portfolio.jadt.io.vn",
    siteName: "Tống Thành Đạt Portfolio",
    title: pageTitle,
    description:
      "Engineering portfolio featuring AI agent workflows, WorldQuant BRAIN quant research, and production full-stack systems.",
    locale: "en_US",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Tống Thành Đạt — AI Agent & Full-Stack Engineer Portfolio",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: pageTitle,
    description:
      "AI Agent & Full-Stack Engineer portfolio.",
    images: ["/og-image.png"],
  },
};

const [github, linkedIn] = PORTFOLIO_PROFILE.socials;

const PERSON_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: PORTFOLIO_PROFILE.name,
  jobTitle: PORTFOLIO_PROFILE.role,
  url: "https://portfolio.jadt.io.vn",
  email: `mailto:${PORTFOLIO_PROFILE.email}`,
  sameAs: [github.url, linkedIn.url],
  alumniOf: {
    "@type": "CollegeOrUniversity",
    name: "Saigon University",
  },
  address: {
    "@type": "PostalAddress",
    addressLocality: PORTFOLIO_PROFILE.city,
    addressCountry: "VN",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(PERSON_JSON_LD) }}
        />
        <noscript>
          <div className="fixed inset-x-0 bottom-0 z-[70] border-t border-emerald-400/30 bg-[#0B1018] px-4 py-3 text-center text-xs text-slate-200 shadow-[0_-10px_30px_rgba(0,0,0,0.75)]">
            JavaScript is disabled. View{" "}
            <a
              href={PORTFOLIO_PROFILE.resumeUrl}
              className="font-semibold text-emerald-300 underline"
            >
              Resume PDF
            </a>
            ,{" "}
            <a
              href={`mailto:${PORTFOLIO_PROFILE.email}`}
              className="text-sky-300 underline"
            >
              {PORTFOLIO_PROFILE.email}
            </a>
            ,{" "}
            <a
              href={github.url}
              className="text-sky-300 underline"
            >
              GitHub
            </a>
            , or{" "}
            <a
              href={linkedIn.url}
              className="text-sky-300 underline"
            >
              LinkedIn
            </a>
            .
          </div>
        </noscript>
        {children}
      </body>
    </html>
  );
}
