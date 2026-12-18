# Portfolio | Tống Thành Đạt

Classic engineering portfolio built with Next.js App Router, TypeScript, React, and Tailwind CSS. The site is exported as static HTML and keeps the resume, project dossiers, skills graph, contact actions, and metadata in one lightweight client experience.

## Quick Start

```bash
npm install
npm run dev        # Development server at http://localhost:3000
npm run typecheck  # TypeScript check
npm run lint       # ESLint check
npm run build      # Static production export
```

## Architecture

- `src/app/page.tsx` loads the Classic portfolio entry point.
- `src/components/spatial/ClassicPortfolioPage.tsx` owns modal, clipboard, and reduced-motion state.
- `src/components/spatial/ClassicView.tsx` renders the six portfolio sections and their interactions.
- `src/components/stations/ProjectDetailModal.tsx` renders keyboard-accessible project dossiers.
- `src/data/portfolio.ts` is the single source of truth for profile, experience, projects, credentials, and skills.
- `.github/workflows/deploy.yml` typechecks, lints, builds, and deploys the static `out/` directory to the VPS.
