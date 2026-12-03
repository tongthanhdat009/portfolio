# Field Deck Portfolio | Tống Thành Đạt

An interactive 3D hardware-console portfolio built with **Blender 4.5 LTS** (Draco-compressed glTF 2.0), **Three.js**, **GSAP**, and **Next.js (App Router, TypeScript, Tailwind CSS v4)**.

The portfolio centers on **The Field Deck**, a precision dark-studio hardware console with four swappable 3D project cartridges (`01` WorldQuant BRAIN Alpha Engine, `02` OnlineMarket AI Agents, `03` Áo Dài Nhã Uyên Vertex AI, `04` PhoBERT NLP) paired with a zero-friction, naturally scrollable HTML technical dossier and instant `[ Classic View ]` fallback.

## Quick Start

```bash
npm install
npm run dev        # Development server at http://localhost:3000
npm run typecheck  # TypeScript check
npm run lint       # ESLint check
npm run build      # Production build check
```

## Rebuild 3D Model from Blender 4.5

```powershell
.\blender\field_deck\export_field_deck.ps1
```

This runs [build_field_deck.py](blender/field_deck/build_field_deck.py) headlessly in Blender 4.5 LTS to generate:
- `public/models/field-deck.glb` (Draco-compressed glTF 2.0 binary, ~12k triangles, < 300 KB)
- `public/models/field-deck-poster.webp` (1600x900 dark-studio LCP & mobile fallback poster)
- `blender/field_deck/field_deck.blend` (editable source scene)

## Architecture

- `blender/field_deck/build_field_deck.py`: Parametric hard-surface Blender 4.5 generator, procedural brushed-titanium roughness/PCB/OLED textures, crisp TrueType silkscreen label renderer, and Draco glTF exporter.
- `src/components/deck/FieldDeckEngine.ts`: Vanilla Three.js + GSAP controller with demand-driven rendering, local Draco WASM decoding (`/draco/`), raycast interactions on cartridges/keycaps/knob, and clamped subtle pointer parallax.
- `src/components/deck/StudioEnvironment.ts`: Zero-download PMREM dark-studio softbox lighting environment for brushed metallic reflections.
- `src/components/deck/OledRenderer.ts`: Offscreen 512x288 `CanvasTexture` renderer displaying live project telemetry on `Screen_OLED`.
- `src/components/deck/FieldDeckCanvas.tsx`: Lazy-loaded WebGL viewport backed by `field-deck-poster.webp` for instant first paint, plus mobile/reduced-motion static fallback and labeled 4-cartridge dock.
- `src/components/deck/DossierPanel.tsx` & `src/components/deck/DeckHeader.tsx`: Zero-click recruiter header and naturally scrollable HTML dossier (`EXP-01` open by default).
- `src/components/spatial/ClassicView.tsx`: Full vertical fallback layout toggled anytime via `[ Classic View ]`.
- `src/data/portfolio.ts` & `src/data/deckConfig.ts`: Profile, timeline, projects, skill graph, and 3D cartridge mappings.
