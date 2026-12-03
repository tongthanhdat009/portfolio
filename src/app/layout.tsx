import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { PORTFOLIO_PROFILE } from "@/data/portfolio";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin", "vietnamese"],
  variable: "--font-space",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin", "vietnamese"],
  variable: "--font-mono",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#07080B",
  colorScheme: "dark",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://portfolio.jadt.io.vn"),
  title: "Tống Thành Đạt | AI Agent & Full-Stack Engineer",
  description:
    "Interactive Scroll-3D workstation portfolio showcasing Tống Thành Đạt's resume: Saigon University IT, AI agent systems, WorldQuant BRAIN alpha automation, and full-stack production projects.",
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
    title: "Tống Thành Đạt | AI Agent & Full-Stack Engineer",
    description:
      "Interactive 3D Saigon Studio & Workstation portfolio featuring AI agent workflows, WorldQuant BRAIN quant research, and production full-stack systems.",
    locale: "en_US",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Tống Thành Đạt — Interactive 3D Workstation Portfolio",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Tống Thành Đạt | AI Agent & Full-Stack Engineer",
    description:
      "Interactive 3D Saigon Studio & Workstation portfolio — AI Agent & Full-Stack Engineer.",
    images: ["/og-image.png"],
  },
};

const GITHUB_URL =
  PORTFOLIO_PROFILE.socials.find((s) => /github/i.test(s.label))?.url ??
  "https://github.com/tongthanhdat009";
const LINKEDIN_URL =
  PORTFOLIO_PROFILE.socials.find((s) => /linkedin/i.test(s.label))?.url ??
  "https://www.linkedin.com/in/dat-jadt";

const PERSON_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: PORTFOLIO_PROFILE.name,
  jobTitle: PORTFOLIO_PROFILE.role,
  url: "https://portfolio.jadt.io.vn",
  email: `mailto:${PORTFOLIO_PROFILE.email}`,
  sameAs: [GITHUB_URL, LINKEDIN_URL],
  alumniOf: {
    "@type": "CollegeOrUniversity",
    name: "Saigon University",
  },
  address: {
    "@type": "PostalAddress",
    addressLocality: "Ho Chi Minh City",
    addressCountry: "VN",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="bg-[#07080B] text-[#F4F7FB] antialiased selection:bg-sky-400/30 selection:text-white">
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
              href={GITHUB_URL}
              className="text-sky-300 underline"
            >
              GitHub
            </a>
            , or{" "}
            <a
              href={LINKEDIN_URL}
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
