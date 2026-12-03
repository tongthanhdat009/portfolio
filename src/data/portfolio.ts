export type StationId =
  | "intro"
  | "experience"
  | "projects"
  | "credentials"
  | "skills"
  | "contact";

export interface StationMeta {
  index: string;
  id: StationId;
  hudLabel: string;
  title: string;
  subtitle: string;
  z: number;
  accent: "cyan" | "emerald";
}

export interface TimelineEntry {
  period: string;
  role: string;
  organization: string;
  location: string;
  summary: string;
  highlights: string[];
  stackTags: string[];
}

export interface EducationEntry {
  school: string;
  degree: string;
  period: string;
  location: string;
  focus: string;
}

export interface ResumeSkillGroup {
  id: string;
  category: string;
  items: string[];
}

export interface CertificationEntry {
  id: string;
  kind: "certification" | "recognition";
  title: string;
  issuer: string;
  date: string;
  detail: string;
  accent: "emerald" | "cyan";
  url?: string;
  linkLabel?: string;
  secondaryUrl?: string;
  secondaryLinkLabel?: string;
}

export interface ActivityEntry {
  id: string;
  organization: string;
  period: string;
  summary: string;
}

export type ProjectCategory = "AI & Quant" | "Full-Stack" | "QA · Mobile · UX";
export type ProjectFilterTab = "Featured" | "All" | ProjectCategory;

export interface ProjectItem {
  id: string;
  code: string;
  featured: boolean;
  title: string;
  shortTitle: string;
  category: ProjectCategory;
  domain: string;
  period: string;
  year: string;
  status: string;
  accent: "cyan" | "emerald" | "amber";
  tagline: string;
  problem: string;
  architecture: string;
  architecturePoints: string[];
  metrics: { label: string; value: string }[];
  impactSummary: string;
  stack: string[];
  repoUrl?: string;
  repoLabel?: string;
  secondaryRepoUrl?: string;
  secondaryRepoLabel?: string;
  demoUrl?: string;
  demoLabel?: string;
  evidenceUrl?: string;
  evidenceLabel?: string;
  secondaryEvidenceUrl?: string;
  secondaryEvidenceLabel?: string;
  depthOffset: {
    xClass: string;
    yClass: string;
    zPx: number;
    rotateYDeg: number;
  };
}

export type SkillDomain =
  | "Quantitative & Data"
  | "AI & LLM Agents"
  | "Backend & Systems";

export interface SkillNode {
  id: string;
  name: string;
  domain: SkillDomain;
  level: string;
  summary: string;
  connectedIds: string[];
}

export const STATIONS: StationMeta[] = [
  {
    index: "01",
    id: "intro",
    hudLabel: "INTRO",
    title: "Profile & Objective",
    subtitle: "Overview",
    z: 0,
    accent: "emerald",
  },
  {
    index: "02",
    id: "experience",
    hudLabel: "EXPERIENCE",
    title: "Work Experience",
    subtitle: "Industry & Engineering Roles",
    z: -1500,
    accent: "emerald",
  },
  {
    index: "03",
    id: "projects",
    hudLabel: "PROJECTS",
    title: "Selected Projects",
    subtitle: "AI Agents, Quant & Full-Stack",
    z: -3200,
    accent: "cyan",
  },
  {
    index: "04",
    id: "credentials",
    hudLabel: "EDU & AWARDS",
    title: "Education & Credentials",
    subtitle: "Saigon University, TOEIC & Recognition",
    z: -4800,
    accent: "cyan",
  },
  {
    index: "05",
    id: "skills",
    hudLabel: "SKILLS",
    title: "Technical Skills",
    subtitle: "Languages, Tools & Stack Graph",
    z: -6400,
    accent: "emerald",
  },
  {
    index: "06",
    id: "contact",
    hudLabel: "CONTACT",
    title: "Contact & Resume",
    subtitle: "Direct Channels & PDF",
    z: -8000,
    accent: "emerald",
  },
];

export const PORTFOLIO_PROFILE = {
  name: "Tống Thành Đạt",
  asciiName: "TONG THANH DAT",
  handle: "tongthanhdat009",
  role: "AI Agent & Full-Stack Engineer",
  headline: "AI Agent & Full-Stack Engineer",
  stageBadge: "Class of 2027 · Open to AI Agent & Full-Stack Roles",
  objective:
    "Software Engineer with full-stack experience across React, ASP.NET Core, EF Core, and PostgreSQL, including a production Zalo Mini App booking system with audit logging, feedback loops, email, and S3 storage. Hands-on with applied AI through Vertex AI agent workflows, Vietnamese sentiment analysis with PhoBERT, and WorldQuant BRAIN alpha automation.",
  location: "Ho Chi Minh City, Vietnam",
  phone: "0375718213",
  phoneDisplay: "0375 718 213",
  education: "Saigon University — Information Technology (Oct 2022 – Expected 2027)",
  credentials: [
    "Saigon University IT (Expected 2027)",
    "WorldQuant BRAIN Consultant",
    "Top 25 VHE 2026",
    "TOEIC 695 / 990",
  ],
  email: "tongthanhdat.work@gmail.com",
  resumeUrl: "/resume.pdf",
  resumeFilename: "TongThanhDat-Resume-AI-Agent-Engineer.pdf",
  socials: [
    {
      label: "GitHub",
      handle: "@tongthanhdat009",
      url: "https://github.com/tongthanhdat009",
    },
    {
      label: "LinkedIn",
      handle: "in/dat-jadt",
      url: "https://www.linkedin.com/in/dat-jadt",
    },
  ],
};

export const EDUCATION_ENTRY: EducationEntry = {
  school: "Saigon University",
  degree: "Information Technology",
  period: "Oct 2022 – Expected 2027",
  location: "Ho Chi Minh City, Vietnam",
  focus:
    "Vietnamese NLP & PhoBERT sentiment research (presented at AIIA Conference) alongside full-stack web, database, and AI agent engineering.",
};

/** Strictly aligned with F:\repo\cv\sections\skills.tex */
export const RESUME_SKILL_GROUPS: ResumeSkillGroup[] = [
  {
    id: "languages",
    category: "Programming Languages",
    items: ["Python", "JavaScript", "TypeScript", "Java", "C#", "PHP"],
  },
  {
    id: "tools-db",
    category: "Tools & Databases",
    items: [
      "Git",
      "PostgreSQL",
      "MySQL",
      "MongoDB",
      "Linux (VPS/Nginx)",
      "Postman",
      "Claude Code",
      "Codex",
    ],
  },
  {
    id: "development",
    category: "Development",
    items: [
      "ReactJS",
      ".NET",
      "Spring Boot",
      "REST/JSON",
      "AI chatbots & agent workflows",
      "SQL",
    ],
  },
  {
    id: "communication",
    category: "Communication",
    items: ["Vietnamese (Native)", "English (TOEIC 695)"],
  },
];

export const CERTIFICATIONS: CertificationEntry[] = [
  {
    id: "toeic",
    kind: "certification",
    title: "TOEIC Listening & Reading — 695 / 990",
    issuer: "IIG Vietnam",
    date: "2025",
    detail: "Certified English listening and reading score for technical work.",
    accent: "emerald",
  },
];

export const RECOGNITIONS: CertificationEntry[] = [
  {
    id: "vhe-2026",
    kind: "recognition",
    title: "Top 25 Team — Project Development Stage",
    issuer: "VHE Startup Challenge 2026",
    date: "2026",
    detail:
      "Recognized with the Áo Dài Nhã Uyên team for building grounded Vertex AI consultation and business-analysis workflows.",
    accent: "emerald",
    url: "https://aodainhauyen.io.vn",
    linkLabel: "Live Product",
  },
  {
    id: "aiia-conf",
    kind: "recognition",
    title: "Conference Presenter — PhoBERT Sentiment Analysis",
    issuer: "AIIA Conference",
    date: "2026",
    detail:
      "Co-authored Vietnamese NLP report benchmarking fine-tuned PhoBERT against TF-IDF and SentiWordNet baselines.",
    accent: "cyan",
    url: "https://aiia.ntt.edu.vn/",
    linkLabel: "AIIA Conference",
    secondaryUrl:
      "https://drive.google.com/drive/folders/1C_Yt4tux01mSHYoEwAikdKFQt_yADqRz",
    secondaryLinkLabel: "Presentation Evidence",
  },
];

export const ACTIVITIES: ActivityEntry[] = [
  {
    id: "sgu-esports",
    organization: "Saigon University Esports Club",
    period: "2022 – 2025",
    summary:
      "Managed tournament logistics and collaborated within a 5-member team to execute successful esports events.",
  },
];

export const WORK_EXPERIENCE_ENTRIES: TimelineEntry[] = [
  {
    period: "Jun 2026 – Present",
    role: "BRAIN Consultant (Remote)",
    organization: "WorldQuant BRAIN",
    location: "Ho Chi Minh City, Vietnam",
    summary:
      "Python/PostgreSQL alpha mining automation, typed-grammar generation, novelty deduplication, and Go (Gin) + React lifecycle dashboard.",
    highlights: [
      "Developed alpha automation with Python and PostgreSQL covering typed-grammar generation, simulation and submission workers, novelty deduplication, and LLM-assisted staged generation.",
      "Developed an operations dashboard with Go (Gin) and React providing cookie-based JWT authentication with RBAC for lifecycle management, metrics, and quota tracking.",
    ],
    stackTags: ["Python", "PostgreSQL", "Go (Gin)", "React", "JWT RBAC"],
  },
  {
    period: "Jun 2026 – Oct 2026 (Expected)",
    role: "Software Engineer (Freelance)",
    organization: "Cho Lon Ward Public Service Supply Center",
    location: "Ho Chi Minh City, Vietnam",
    summary:
      "Delivered citizen appointment booking across ReactJS, .NET, PostgreSQL, and Zalo Mini App with feedback triage and S3 storage.",
    highlights: [
      "Built an appointment-booking system (ReactJS, .NET, PostgreSQL, Zalo Mini App) with audit logging.",
      "Built an in-app feedback and rating loop; triaged citizen ratings into engineering fixes and AI prompt/service improvements.",
      "Integrated REST/JSON APIs, transactional email, and S3-compatible storage across the web app, Mini App, and backend.",
    ],
    stackTags: ["ReactJS", ".NET", "PostgreSQL", "Zalo Mini App", "S3"],
  },
  {
    period: "Mar 2026 – Jun 2026",
    role: "Software Engineer Intern (Hybrid)",
    organization: "TechVanguard",
    location: "Ho Chi Minh City, Vietnam",
    summary:
      "Built CMS web apps with Next.js, Express.js, and MongoDB alongside University Management features in PHP and Laravel.",
    highlights: [
      "Built CMS web apps with Next.js, Express.js, and MongoDB in an Agile team across new builds and maintenance.",
      "Built University Management System features with PHP and Laravel; wrote SQL queries and Postman API tests.",
    ],
    stackTags: ["Next.js", "Express.js", "MongoDB", "PHP / Laravel", "Postman"],
  },
];

export const PROJECTS: ProjectItem[] = [
  {
    id: "worldquant-alpha-ops",
    code: "PRJ-01",
    featured: true,
    title: "WorldQuant BRAIN Alpha Automation & Ops Console",
    shortTitle: "WORLDQUANT ALPHA",
    category: "AI & Quant",
    domain: "Quantitative Automation",
    period: "Jun 2026 – Present",
    year: "2026",
    status: "ACTIVE SYSTEM",
    accent: "emerald",
    tagline:
      "Python + PostgreSQL typed-grammar alpha synthesis, novelty deduplication, and Go (Gin) + React RBAC ops console.",
    problem:
      "Manual quantitative alpha research faces combinatorial expression bloat, duplicate candidates, and operational overhead tracking simulation queues and quotas.",
    architecture:
      "Split-plane monorepo uniting a Python + PostgreSQL research pipeline with a Go (Gin) + React operations dashboard over dual PostgreSQL pools (catalog + app auth/audit tables).",
    architecturePoints: [
      "Typed-grammar alpha expression generation with simulation and submission workers in Python + PostgreSQL",
      "Novelty deduplication and LLM-assisted staged generation for systematic candidate exploration",
      "Go (Gin) + React operations dashboard with cookie-based JWT authentication and RBAC",
      "Unified lifecycle tracking, pool metrics, and quota monitoring across catalog and app databases",
    ],
    metrics: [
      { label: "PIPELINE", value: "Python · PG · AST" },
      { label: "OPS CONSOLE", value: "Go (Gin) + React" },
      { label: "GOVERNANCE", value: "Cookie JWT · RBAC" },
    ],
    impactSummary:
      "Automated signal synthesis, deduplication, simulation orchestration, and role-protected lifecycle visibility.",
    stack: [
      "Python",
      "PostgreSQL",
      "Go (Gin)",
      "React",
      "Typed-Grammar Gen",
      "LLM Staged Gen",
      "JWT RBAC",
    ],
    depthOffset: {
      xClass: "md:-translate-x-2",
      yClass: "md:-translate-y-1",
      zPx: 36,
      rotateYDeg: 3,
    },
  },
  {
    id: "aodai-nhauyen-ai",
    code: "PRJ-02",
    featured: true,
    title: "Áo Dài Nhã Uyên — Vertex AI Stylist & Commerce",
    shortTitle: "AO DAI VERTEX AI",
    category: "AI & Quant",
    domain: "Applied AI & Full-Stack",
    period: "Apr 2026 – Jun 2026",
    year: "2026",
    status: "TOP 25 VHE 2026",
    accent: "amber",
    tagline:
      "Production heritage fashion platform with Vertex AI consultation, business analysis, and source-grounded prompt loops.",
    problem:
      "Traditional garment customers need tailored consultation online while generic chatbots hallucinate inventory, sizing, or catalog details.",
    architecture:
      "React + TypeScript + Vite SPA backed by an ASP.NET Core + EF Core + PostgreSQL API integrating Vertex AI agent-based workflows and prompt review loops.",
    architecturePoints: [
      "Built chat-based consultation and business-analysis features powered by Google Vertex AI",
      "Reviewed model outputs directly against catalog source data and iteratively refined prompts",
      "Structured feedback loops across the 5-member startup team to reach Top 25 VHE Startup Challenge 2026",
    ],
    metrics: [
      { label: "RECOGNITION", value: "Top 25 / VHE 2026" },
      { label: "AI ENGINE", value: "Vertex AI Agents" },
      { label: "DEPLOYMENT", value: "Live Production" },
    ],
    impactSummary:
      "Placed Top 25 in the VHE Startup Challenge 2026 (Project Development stage) and launched live at aodainhauyen.io.vn.",
    stack: [
      "React",
      "TypeScript",
      "Vite",
      "ASP.NET Core",
      "EF Core",
      "PostgreSQL",
      "Vertex AI",
      "Agent Workflows",
    ],
    demoUrl: "https://aodainhauyen.io.vn",
    demoLabel: "Live Site",
    depthOffset: {
      xClass: "md:translate-x-2",
      yClass: "md:translate-y-1",
      zPx: 12,
      rotateYDeg: -2.5,
    },
  },
  {
    id: "appointment-booking-miniapp",
    code: "PRJ-03",
    featured: true,
    title: "Appointment Booking Zalo Mini App",
    shortTitle: "ZALO BOOKING APP",
    category: "Full-Stack",
    domain: "Public Service Mini App",
    period: "Jun 2026 – Oct 2026 (Expected)",
    year: "2026",
    status: "LIVE ON ZALO",
    accent: "emerald",
    tagline:
      "Full-stack booking architecture spanning Zalo Mini App, ReactJS, .NET REST API, PostgreSQL, audit logs, email, and S3.",
    problem:
      "Public-service queues needed mobile-first digital scheduling inside Zalo with verifiable audit logs, document storage, and direct citizen feedback.",
    architecture:
      "ReactJS + Zalo Mini App frontend communicating over RESTful JSON APIs with a .NET + PostgreSQL backend, audit logging, transactional email, and S3-compatible storage.",
    architecturePoints: [
      "Designed multi-step appointment scheduling flows with immutable request audit logging",
      "Implemented user feedback and rating capture backed by PostgreSQL relational tables",
      "Integrated transactional email notifications and S3-compatible file storage over REST/JSON APIs",
    ],
    metrics: [
      { label: "PLATFORM", value: "Zalo Mini App" },
      { label: "BACKEND", value: ".NET · PostgreSQL" },
      { label: "STORAGE", value: "Audit · Email · S3" },
    ],
    impactSummary:
      "Deployed live on Zalo Mini App serving public-service appointment bookings and feedback workflows.",
    stack: [
      "ReactJS",
      ".NET",
      "PostgreSQL",
      "Zalo Mini App",
      "REST/JSON",
      "S3 Storage",
    ],
    demoUrl: "https://zalo.me/s/1647974494080468225/?utm_source=zalo-qr",
    demoLabel: "Zalo Mini App",
    depthOffset: {
      xClass: "md:-translate-x-1",
      yClass: "md:translate-y-2",
      zPx: 18,
      rotateYDeg: 2,
    },
  },
  {
    id: "onlinemarket-ai",
    code: "PRJ-04",
    featured: true,
    title: "OnlineMarket — Dual-SPA Commerce & AI Agents",
    shortTitle: "ONLINEMARKET AI",
    category: "AI & Quant",
    domain: "AI Agents & .NET Backend",
    period: "Jul 2026 – Oct 2026",
    year: "2026",
    status: "STAGING LIVE",
    accent: "cyan",
    tagline:
      "Dual-SPA commerce on one .NET 10 API with SSE AI assistants, 7 function tools, VNPay HMAC, QuestPDF, and Playwright E2E.",
    problem:
      "Commerce storefronts and admin ops require synchronized inventory, payment signing, and AI assistants that execute bounded actions without leaking secrets.",
    architecture:
      "Single ASP.NET Core (.NET 10) + EF Core/Pomelo + MySQL 8.0 API powering customer and admin React 19 SPAs, SSE streaming assistants, secret-redacting audit middleware, and PM2/Nginx VPS deploy.",
    architecturePoints: [
      "Shipped SSE-streaming AI assistants with 7 function tools, history compaction, agent runs, and auto-analysis worker",
      "Built customer AI chat with add-to-cart actions alongside full catalog, orders, promos, inventory, and RBAC",
      "Implemented JWT (sub) + BCrypt, VNPay HMAC signing, QuestPDF invoices, S3 fallback, and secret-redacting audit logs",
      "Verified customer and admin staging workflows end-to-end using Playwright E2E on Linux VPS (PM2/Nginx)",
    ],
    metrics: [
      { label: "AGENT TOOLS", value: "7 SSE Tools" },
      { label: "ARCHITECTURE", value: "Dual-SPA · .NET 10" },
      { label: "TESTING", value: "Playwright E2E" },
    ],
    impactSummary:
      "Delivered unified customer and admin staging portals with tool-calling AI assistants and automated E2E verification.",
    stack: [
      "ASP.NET Core 10",
      "EF Core",
      "MySQL 8.0",
      "React 19",
      "TypeScript",
      "SSE Streaming",
      "VNPay HMAC",
      "QuestPDF",
      "Playwright",
      "PM2 / Nginx",
    ],
    repoUrl: "https://github.com/tongthanhdat009/OnlineMarket",
    demoUrl: "https://staging-online-market.jadt.io.vn/",
    demoLabel: "Customer Live",
    evidenceUrl: "https://staging-admin-online-market.jadt.io.vn/orders",
    evidenceLabel: "Admin Portal",
    depthOffset: {
      xClass: "md:translate-x-2",
      yClass: "md:-translate-y-1",
      zPx: 24,
      rotateYDeg: -3,
    },
  },
  {
    id: "phobert-sentiment",
    code: "PRJ-05",
    featured: true,
    title: "Student Feedback Sentiment Analysis (PhoBERT)",
    shortTitle: "PHOBERT NLP",
    category: "AI & Quant",
    domain: "Academic NLP Research",
    period: "Jan 2026 – Apr 2026",
    year: "2026",
    status: "AIIA CONFERENCE",
    accent: "cyan",
    tagline:
      "Fine-tuned PhoBERT transformer pipeline & Flask API benchmarked against TF-IDF and SentiWordNet at AIIA Conference.",
    problem:
      "Lexicon lookups and TF-IDF baselines miss Vietnamese compound expressions, negation scopes, and informal student feedback phrasing.",
    architecture:
      "Annotated Vietnamese feedback corpus segmented for supervised training, PyTorch PhoBERT fine-tuning harness, TF-IDF/SentiWordNet evaluation suite, and Flask inference API.",
    architecturePoints: [
      "Annotated Vietnamese student feedback into labeled segments for fine-tuning and structured error analysis",
      "Built PyTorch PhoBERT fine-tuning pipeline and served sentiment classification via a Flask REST API",
      "Co-authored Vietnamese report benchmarking PhoBERT vs. TF-IDF/SentiWordNet and presented at AIIA Conference",
    ],
    metrics: [
      { label: "CONFERENCE", value: "AIIA Presenter" },
      { label: "MODEL", value: "PhoBERT · PyTorch" },
      { label: "SERVING", value: "Flask REST API" },
    ],
    impactSummary:
      "Benchmarked PhoBERT over classical TF-IDF and SentiWordNet baselines and presented findings at AIIA Conference.",
    stack: [
      "Python",
      "PyTorch",
      "PhoBERT",
      "NLP",
      "TF-IDF",
      "SentiWordNet",
      "Flask API",
    ],
    repoUrl:
      "https://github.com/tongthanhdat009/Student-Feedback-Sentiment-Analysis",
    evidenceUrl: "https://aiia.ntt.edu.vn/",
    evidenceLabel: "AIIA Conf",
    secondaryEvidenceUrl:
      "https://drive.google.com/drive/folders/1C_Yt4tux01mSHYoEwAikdKFQt_yADqRz",
    secondaryEvidenceLabel: "Slides",
    depthOffset: {
      xClass: "md:-translate-x-1",
      yClass: "md:translate-y-1",
      zPx: 14,
      rotateYDeg: 2,
    },
  },
  {
    id: "airline-ticket-booking",
    code: "PRJ-06",
    featured: false,
    title: "Airline Ticket Booking Website & Admin Panel",
    shortTitle: "AIRLINE BOOKING",
    category: "Full-Stack",
    domain: "Java Spring Boot & Docker",
    period: "Jan 2026 – Feb 2026",
    year: "2026",
    status: "LIVE ON VPS",
    accent: "cyan",
    tagline:
      "Full-stack flight booking & admin dashboard with Spring Boot JWT REST APIs, MySQL, ReactJS, Docker, and Nginx.",
    problem:
      "Flight search, seat booking, and admin route management require normalized SQL constraints, JWT route security, and repeatable container deployment.",
    architecture:
      "Java Spring Boot REST API with JWT authentication and relational MySQL schema paired with a ReactJS frontend, containerized via Docker behind Nginx on a Linux VPS.",
    architecturePoints: [
      "Designed REST APIs with JWT authentication and normalized MySQL schema from scratch",
      "Built end-to-end flight booking storefront and administrative management dashboard",
      "Deployed via Docker containers behind Nginx reverse proxy on a Linux VPS",
    ],
    metrics: [
      { label: "BACKEND", value: "Spring Boot · JWT" },
      { label: "DEPLOY", value: "Docker · Nginx VPS" },
      { label: "STATUS", value: "Live Production" },
    ],
    impactSummary:
      "Shipped and deployed a complete full-stack booking platform live at jadt-airline.io.vn.",
    stack: [
      "Java",
      "Spring Boot",
      "REST API",
      "JWT",
      "MySQL",
      "ReactJS",
      "Docker",
      "Nginx",
    ],
    repoUrl:
      "https://github.com/tongthanhdat009/Airline-Ticket-Booking-Website",
    demoUrl: "https://jadt-airline.io.vn",
    depthOffset: {
      xClass: "md:translate-x-1",
      yClass: "md:-translate-y-1",
      zPx: 10,
      rotateYDeg: -2,
    },
  },
  {
    id: "flashcard-learning-hub",
    code: "PRJ-07",
    featured: false,
    title: "Flashcard Learning Hub (Spaced Repetition)",
    shortTitle: "FLASHCARD HUB",
    category: "Full-Stack",
    domain: "Laravel Web App",
    period: "Feb 2026 – Mar 2026",
    year: "2026",
    status: "LIVE ON VPS",
    accent: "emerald",
    tagline:
      "Spaced-repetition study deck application built with Laravel, PHP, Blade, and MySQL deployed on Linux VPS with Nginx.",
    problem:
      "Learners need structured review intervals rather than passive rereading to retain long-term vocabulary and technical concepts.",
    architecture:
      "Laravel MVC web application with Blade templates, MySQL persistence for spaced-repetition deck schedules, and Nginx hosting on Linux VPS.",
    architecturePoints: [
      "Implemented spaced-repetition flashcard study flows and deck management",
      "Built MVC controllers, Blade views, and MySQL schemas in Laravel/PHP",
      "Deployed and served on Linux VPS using Nginx",
    ],
    metrics: [
      { label: "METHOD", value: "Spaced Repetition" },
      { label: "STACK", value: "Laravel · MySQL" },
      { label: "HOSTING", value: "Linux VPS · Nginx" },
    ],
    impactSummary:
      "Deployed live spaced-repetition learning hub at flashcard.jadt-airline.io.vn.",
    stack: ["Laravel", "PHP", "Blade", "MySQL", "Nginx"],
    repoUrl: "https://github.com/tongthanhdat009/Flashcard-Learning-Hub",
    demoUrl: "https://flashcard.jadt-airline.io.vn/",
    depthOffset: {
      xClass: "md:-translate-x-1",
      yClass: "md:translate-y-1",
      zPx: 8,
      rotateYDeg: 2,
    },
  },
  {
    id: "school-bus-scheduling",
    code: "PRJ-08",
    featured: false,
    title: "School Bus Scheduling & Route Tracking Web",
    shortTitle: "SCHOOL BUS WEB",
    category: "Full-Stack",
    domain: "Logistics MVP (Team of 4)",
    period: "Sep 2025 – Dec 2025",
    year: "2025",
    status: "TEAM MVP",
    accent: "cyan",
    tagline:
      "Real-time route tracking and bus scheduling MVP built with ReactJS, Node.js, ExpressJS, and MySQL.",
    problem:
      "School transit teams need centralized shift scheduling and live route tracking across daily pickup and drop-off runs.",
    architecture:
      "Split ReactJS frontend and Node.js/ExpressJS backend backed by MySQL, designed from Figma wireframes in a 4-member team.",
    architecturePoints: [
      "Built core ExpressJS and MySQL backend logic for bus shifts, stops, and assignments",
      "Integrated real-time route tracking features for the school bus management MVP",
      "Collaborated across separate frontend/backend repos and Figma wireframes",
    ],
    metrics: [
      { label: "TEAM", value: "Team of 4" },
      { label: "BACKEND", value: "Node · Express · SQL" },
      { label: "FEATURE", value: "Route Tracking" },
    ],
    impactSummary:
      "Delivered team MVP with decoupled frontend/backend repositories and Figma wireframe spec.",
    stack: ["ReactJS", "Node.js", "ExpressJS", "MySQL", "Figma", "Git"],
    repoUrl: "https://github.com/tongthanhdat009/cnpm-backend",
    repoLabel: "Backend",
    secondaryRepoUrl: "https://github.com/tongthanhdat009/cnpm-frontend",
    secondaryRepoLabel: "Frontend",
    evidenceUrl:
      "https://www.figma.com/design/JZ83l1l8xcJxHwtDr1CDJR/C%C3%B4ng-ngh%E1%BB%87-ph%E1%BA%A7n-m%E1%BB%81m?node-id=0-1&t=nHVeAn396cQpg9xN-1",
    evidenceLabel: "Figma",
    depthOffset: {
      xClass: "md:translate-x-1",
      yClass: "md:translate-y-1",
      zPx: 6,
      rotateYDeg: -2,
    },
  },
  {
    id: "facebook-clone-chatbot",
    code: "PRJ-09",
    featured: false,
    title: "Social Messaging & AI Chatbot Web App",
    shortTitle: "SOCIAL CHATBOT",
    category: "Full-Stack",
    domain: "Full-Stack & Chatbot",
    period: "Mar 2025 – May 2025",
    year: "2025",
    status: "COMPLETED",
    accent: "emerald",
    tagline:
      "Social web app with direct messaging, integrated AI chatbot, and test conversations probing response quality.",
    problem:
      "Embedding conversational AI inside social messaging requires responsive UI threads and systematic dialogue evaluation.",
    architecture:
      "ReactJS client communicating with a Spring Boot + MySQL backend supporting messaging threads and AI chatbot integration.",
    architecturePoints: [
      "Built direct messaging with integrated AI chatbot responses",
      "Drafted structured test conversations to probe chatbot response quality",
      "Implemented full-stack social features using ReactJS, Spring Boot, and MySQL",
    ],
    metrics: [
      { label: "FEATURE", value: "Messaging + AI Bot" },
      { label: "STACK", value: "React · Spring Boot" },
      { label: "EVAL", value: "Dialogue Testing" },
    ],
    impactSummary:
      "Delivered working social messaging app with repeatable chatbot quality-probing conversations.",
    stack: ["ReactJS", "Spring Boot", "MySQL", "AI Chatbot", "Git"],
    repoUrl: "https://github.com/tongthanhdat009/facebook-clone",
    depthOffset: {
      xClass: "md:-translate-x-1",
      yClass: "md:-translate-y-1",
      zPx: 6,
      rotateYDeg: 2,
    },
  },
  {
    id: "ecommerce-qa-automation",
    code: "PRJ-10",
    featured: false,
    title: "E-Commerce QA & API/UI Test Automation",
    shortTitle: "E-COMMERCE QA",
    category: "QA · Mobile · UX",
    domain: "Quality Assurance (Team of 4)",
    period: "Sep 2024 – Dec 2024",
    year: "2024",
    status: "QA REPORT",
    accent: "amber",
    tagline:
      "Manual and automated Postman API + Selenium UI verification with evidence-backed defect reports.",
    problem:
      "E-commerce flows regress silently without reproducible API/UI test suites and clear reproduction steps.",
    architecture:
      "Postman API test suites paired with Java Selenium UI automation verifying a PHP/MySQL e-commerce web application.",
    architecturePoints: [
      "Verified functional claims against evidence via manual and automated API/UI tests",
      "Authored structured QA reports with detailed defect reproduction steps",
      "Built automated browser checks in Selenium (Java) and API suites in Postman",
    ],
    metrics: [
      { label: "AUTOMATION", value: "Selenium · Postman" },
      { label: "TEAM", value: "Team of 4" },
      { label: "DELIVERABLE", value: "QA Test Report" },
    ],
    impactSummary:
      "Published structured QA report covering API and UI verification with exact reproduction steps.",
    stack: ["Postman", "Selenium", "Java", "PHP", "MySQL"],
    evidenceUrl:
      "https://1drv.ms/b/c/ba7edbd1970465a4/IQDU5ZIigW4oRasgrLeNBFKtAX81J-vFrcwbI8LeJ9ITk7I?e=9Quelz",
    evidenceLabel: "QA Report",
    depthOffset: {
      xClass: "md:translate-x-1",
      yClass: "md:translate-y-1",
      zPx: 4,
      rotateYDeg: -1.5,
    },
  },
  {
    id: "android-instagram-clone",
    code: "PRJ-11",
    featured: false,
    title: "Android Social Feed Mobile App",
    shortTitle: "ANDROID SOCIAL",
    category: "QA · Mobile · UX",
    domain: "Native Android Mobile",
    period: "Sep 2024 – Dec 2024",
    year: "2024",
    status: "MOBILE APP",
    accent: "cyan",
    tagline:
      "Full-stack native Java Android app featuring real-time feed updates and Firebase backend integration.",
    problem:
      "Mobile social streams require real-time synchronization for posts and interactions without blocking UI rendering.",
    architecture:
      "Native Android application built in Java with Android Studio and Firebase real-time backend services.",
    architecturePoints: [
      "Built full-stack Android social feed with real-time updates via Firebase",
      "Implemented native UI screens and backend data sync in Java / Android Studio",
    ],
    metrics: [
      { label: "PLATFORM", value: "Native Android" },
      { label: "BACKEND", value: "Firebase" },
      { label: "LANGUAGE", value: "Java" },
    ],
    impactSummary:
      "Built native Android social feed prototype with real-time Firebase synchronization.",
    stack: ["Java", "Android Studio", "Firebase", "Git"],
    repoUrl: "https://github.com/tongthanhdat009/Instargram-Clone",
    depthOffset: {
      xClass: "md:-translate-x-1",
      yClass: "md:translate-y-1",
      zPx: 4,
      rotateYDeg: 1.5,
    },
  },
  {
    id: "sporting-goods-ux-ui",
    code: "PRJ-12",
    featured: false,
    title: "Sporting Goods E-Commerce UX/UI Prototype",
    shortTitle: "SPORT STORE UX",
    category: "QA · Mobile · UX",
    domain: "Product Design (Figma)",
    period: "Jan 2025 – May 2025",
    year: "2025",
    status: "FIGMA UX",
    accent: "amber",
    tagline:
      "High-fidelity wireframes and interactive Figma prototype streamlining e-commerce product discovery and checkout.",
    problem:
      "Cluttered storefront navigation and multi-step checkouts add friction during product discovery and purchasing.",
    architecture:
      "Figma wireframes, interactive high-fidelity prototype, and documented UX design process report.",
    architecturePoints: [
      "Designed high-fidelity wireframes and interactive prototypes in Figma",
      "Streamlined product discovery and checkout flows to improve e-commerce UX",
      "Documented research and design decisions in a formal Design Process Report",
    ],
    metrics: [
      { label: "TOOLING", value: "Figma Prototype" },
      { label: "FOCUS", value: "Discovery · Checkout" },
      { label: "ARTIFACT", value: "Design Report" },
    ],
    impactSummary:
      "Delivered clickable Figma prototype alongside full UX design process documentation.",
    stack: ["Figma", "Wireframing", "Prototyping", "UX Design"],
    demoUrl:
      "https://www.figma.com/design/kXz6N2Fvg3xfINzQ11AGOl/Thi%E1%BA%BFt-k%E1%BA%BF-giao-di%E1%BB%87n?node-id=1476-55697&t=mli0RO9ohD9bH6h6-1",
    demoLabel: "Figma",
    evidenceUrl:
      "https://drive.google.com/file/d/1_bdj5499HQ_nyP2DQeYV6z6jTmVT2fwJ/view?usp=sharing",
    evidenceLabel: "Report",
    depthOffset: {
      xClass: "md:translate-x-1",
      yClass: "md:-translate-y-1",
      zPx: 4,
      rotateYDeg: -1.5,
    },
  },
];

export const SKILL_DOMAINS: SkillDomain[] = [
  "Quantitative & Data",
  "AI & LLM Agents",
  "Backend & Systems",
];

export const SKILL_NODES: SkillNode[] = [
  // Quantitative & Data
  {
    id: "python",
    name: "Python",
    domain: "Quantitative & Data",
    level: "Primary",
    summary: "Alpha research workers, NLP fine-tuning, and Flask APIs.",
    connectedIds: ["postgresql", "typed-ast", "pytorch-phobert", "llm-staged", "go-gin"],
  },
  {
    id: "postgresql",
    name: "PostgreSQL",
    domain: "Quantitative & Data",
    level: "Primary",
    summary: "Alpha catalogs, booking systems, and transactional audit logs.",
    connectedIds: ["python", "go-gin", "dotnet-core", "novelty-dedup"],
  },
  {
    id: "typed-ast",
    name: "Typed-Grammar Gen",
    domain: "Quantitative & Data",
    level: "Specialized",
    summary: "Structured expression generation for automated alpha pipelines.",
    connectedIds: ["python", "novelty-dedup", "llm-staged"],
  },
  {
    id: "novelty-dedup",
    name: "Novelty Deduplication",
    domain: "Quantitative & Data",
    level: "Specialized",
    summary: "Filtering duplicate alpha candidates before simulation queues.",
    connectedIds: ["python", "postgresql", "typed-ast"],
  },
  {
    id: "pytorch-phobert",
    name: "PyTorch / PhoBERT",
    domain: "Quantitative & Data",
    level: "Research",
    summary: "Transformer fine-tuning for Vietnamese sentiment analysis.",
    connectedIds: ["python", "nlp-eval", "prompt-eval"],
  },
  {
    id: "sql-mysql-mongo",
    name: "MySQL & MongoDB",
    domain: "Quantitative & Data",
    level: "Production",
    summary: "Relational EF Core / Spring schemas and CMS document stores.",
    connectedIds: ["dotnet-core", "nextjs-react", "spring-boot"],
  },

  // AI & LLM Agents
  {
    id: "llm-staged",
    name: "LLM Staged Gen",
    domain: "AI & LLM Agents",
    level: "Primary",
    summary: "Staged LLM-assisted expression synthesis and iteration loops.",
    connectedIds: ["python", "typed-ast", "sse-tools", "prompt-eval"],
  },
  {
    id: "sse-tools",
    name: "SSE Function Agents",
    domain: "AI & LLM Agents",
    level: "Production",
    summary: "Streaming tool-calling assistants with 7 tools and history compaction.",
    connectedIds: ["dotnet-core", "nextjs-react", "llm-staged", "audit-redaction"],
  },
  {
    id: "vertex-ai",
    name: "Vertex AI",
    domain: "AI & LLM Agents",
    level: "Production",
    summary: "Chat consultation and business-analysis agent workflows.",
    connectedIds: ["dotnet-core", "nextjs-react", "prompt-eval"],
  },
  {
    id: "prompt-eval",
    name: "Prompt & Eval Loops",
    domain: "AI & LLM Agents",
    level: "Research",
    summary: "Source-data verification, response review, and feedback refinement.",
    connectedIds: ["llm-staged", "vertex-ai", "pytorch-phobert", "playwright"],
  },
  {
    id: "nlp-eval",
    name: "NLP Benchmarking",
    domain: "AI & LLM Agents",
    level: "Research",
    summary: "PhoBERT vs. TF-IDF and SentiWordNet error analysis (AIIA).",
    connectedIds: ["pytorch-phobert", "python"],
  },
  {
    id: "claude-codex",
    name: "Claude Code & Codex",
    domain: "AI & LLM Agents",
    level: "Daily Driver",
    summary: "AI-assisted engineering workflows, refactoring, and test loops.",
    connectedIds: ["sse-tools", "nextjs-react", "playwright"],
  },

  // Backend & Systems
  {
    id: "go-gin",
    name: "Go (Gin)",
    domain: "Backend & Systems",
    level: "Production",
    summary: "Operations dashboard API with dual PostgreSQL pools and RBAC.",
    connectedIds: ["postgresql", "python", "nextjs-react", "jwt-rbac"],
  },
  {
    id: "dotnet-core",
    name: "ASP.NET Core (.NET 10)",
    domain: "Backend & Systems",
    level: "Primary",
    summary: "EF Core REST APIs, SSE agents, VNPay HMAC, QuestPDF, and S3.",
    connectedIds: ["sql-mysql-mongo", "postgresql", "sse-tools", "vertex-ai", "jwt-rbac"],
  },
  {
    id: "nextjs-react",
    name: "Next.js / React / TS",
    domain: "Backend & Systems",
    level: "Primary",
    summary: "Dual-SPA commerce UIs, CMS apps, and Zalo Mini App clients.",
    connectedIds: ["go-gin", "dotnet-core", "sse-tools", "playwright"],
  },
  {
    id: "spring-boot",
    name: "Java / Spring Boot",
    domain: "Backend & Systems",
    level: "Production",
    summary: "JWT REST APIs, relational booking backends, and Docker deploys.",
    connectedIds: ["sql-mysql-mongo", "docker-nginx", "jwt-rbac"],
  },
  {
    id: "docker-nginx",
    name: "Docker / Linux VPS / PM2",
    domain: "Backend & Systems",
    level: "Production",
    summary: "Nginx reverse proxies, Docker containers, and PM2 process deploys.",
    connectedIds: ["spring-boot", "dotnet-core", "go-gin", "playwright"],
  },
  {
    id: "jwt-rbac",
    name: "JWT & RBAC Auth",
    domain: "Backend & Systems",
    level: "Production",
    summary: "Cookie JWT RBAC, BCrypt auth, and role-protected endpoints.",
    connectedIds: ["go-gin", "dotnet-core", "spring-boot", "audit-redaction"],
  },
  {
    id: "audit-redaction",
    name: "Audit & Logging",
    domain: "Backend & Systems",
    level: "Specialized",
    summary: "Audit-log middleware with secret redaction and booking trails.",
    connectedIds: ["jwt-rbac", "sse-tools", "postgresql"],
  },
  {
    id: "playwright",
    name: "Playwright & Postman",
    domain: "Backend & Systems",
    level: "Production",
    summary: "Staging admin/customer E2E suites and REST API verification.",
    connectedIds: ["nextjs-react", "prompt-eval", "docker-nginx"],
  },
];
