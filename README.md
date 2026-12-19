# Portfolio | Tống Thành Đạt

Illustrated portfolio built with React, Next.js App Router, TypeScript, and Tailwind CSS. The production build exports static HTML, local fonts, and artwork to `out/`.

## Quick Start

```bash
npm install
npm run dev        # Development server at http://localhost:3000
npm run typecheck  # TypeScript check
npm run lint       # ESLint check
npm run build      # Static production export
```

## Architecture

- `src/app/page.tsx` renders the portfolio. Hash links open Work, About, Archive, and individual projects in the static export.
- `src/components/portfolio/` contains the clock, project selector, archive, profile, and case studies.
- `src/data/` holds the profile, projects, experience, skills, and milestones.
- `public/covers/` contains illustrations. `public/cases/` holds project screenshots, product photography, and research figures.
- `.github/workflows/deploy.yml` typechecks, lints, builds, and deploys the static `out/` directory to the VPS.
