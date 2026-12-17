# OquPulse Design System Rules (Figma MCP Guide)

This document defines the design system structure, tokens, typography rules, component patterns, and asset conventions for **OquPulse — Data-Driven Curriculum Copilot**, aligned with Kazakhstan's EdTech Case 02 visual language.

---

## 1. Token Definitions

Design tokens are defined in two synchronized layers:

- **CSS Custom Properties** in [frontend/src/index.css](file:///c:/Users/Islam/Desktop/oqupulse-curriculum/frontend/src/index.css):
  ```css
  :root {
    --bg-canvas: #f7f8f7;
    --bg-surface: #ffffff;
    --bg-subtle: #f1f5f9;
    --text-primary: #111827;
    --text-secondary: #475569;
    --text-muted: #64748b;
    --accent-primary: #0f766e;
    --accent-hover: #115e59;
    --accent-soft: #f0fdfa;
    --status-critical: #be123c;
    --status-warning: #b45309;
    --status-strong: #047857;
    --border-subtle: #e2e8f0;
    --radius-card: 1rem;
    --radius-control: 0.625rem;
  }
  ```
- **Tailwind Theme Extension** in [frontend/tailwind.config.js](file:///c:/Users/Islam/Desktop/oqupulse-curriculum/frontend/tailwind.config.js):
  ```js
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter"', "ui-sans-serif", "system-ui", "-apple-system", "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      colors: {
        brand: {
          50: "#F0FDFA",
          100: "#CCFBF1",
          200: "#99F6E4",
          600: "#0D9488",
          700: "#0F766E",
          800: "#115E59",
          900: "#134E4A",
        },
        canvas: "#F7F8F7",
        ink: "#111827",
      },
    },
  }
  ```

### Typography & Cyrillic/Kazakh Anti-Drift Rules
- **Primary Typeface (`Inter`)**: Loaded with `cyrillic` and `cyrillic-ext` subsets in [frontend/index.html](file:///c:/Users/Islam/Desktop/oqupulse-curriculum/frontend/index.html) so Latin, Russian, and Kazakh characters (`Ә, Ғ, Қ, Ң, Ө, Ұ, Ү, Һ, І`) share identical x-height, stroke weight, and baseline—eliminating floating/jumping fallback letters. `Segoe UI` is strictly banned.
- **Human-Readable UX Hierarchy**: Primary screens use plain pedagogical language (short topic titles like *«Сравнение дробей»* with `.code-chip` `5.1.2.16` as a subtle tag, 4-step tabbed navigation, visual progress bars, and `TeachingGroupsCard` 3-group breakdown). Heavy statistical diagnostics (`95% ДИ`, `p-value`, `LOCO`, `α=0.50..1.00`) are cleanly tucked behind the **«Для экспертов и жюри»** toggle.
- **Numerals (`.num-tabular`)**: Inline metrics (`43.5%`, `+18.1`, `n=92`) MUST use `.num-tabular` (`Inter` with `tabular-nums`) rather than switching to `JetBrains Mono` mid-sentence.
- **Code Chips (`.code-chip`)**: `JetBrains Mono` is reserved strictly for standalone curriculum code identifiers (`5.1.2.16`).
- **Readability Floor**: Minimum font size is `text-xs` (`12px`) for secondary pills/labels; all body copy, table cells, tasks, and memo paragraphs use `text-sm` (`14px`) or larger. Sub-12px classes (`text-[10px]`, `text-[11px]`) are prohibited.

---

## 2. Component Library

UI components live in `frontend/src/components/` as modular, strictly typed React functional components:

| Component | Responsibility |
| :--- | :--- |
| [HeaderBar.tsx](file:///c:/Users/Islam/Desktop/oqupulse-curriculum/frontend/src/components/HeaderBar.tsx) | Compact 2-row sticky studio header, threshold slider, task/CSV drawers, RU/KZ toggle, 3-step navigation |
| [GoalRadarGrid.tsx](file:///c:/Users/Islam/Desktop/oqupulse-curriculum/frontend/src/components/GoalRadarGrid.tsx) | Step 1 KPI cards, 2-branch Domino prerequisite graph, inline linked tasks strip, 5-goal diagnostic table |
| [FairMatchArena.tsx](file:///c:/Users/Islam/Desktop/oqupulse-curriculum/frontend/src/components/FairMatchArena.tsx) | Step 2 Naive vs FairMatch comparison, Recharts error-bar chart, isolated classes, Leave-One-Class-Out |
| [KtpRebalancer.tsx](file:///c:/Users/Islam/Desktop/oqupulse-curriculum/frontend/src/components/KtpRebalancer.tsx) | Step 3 KTP hour transfer simulator (`10h == 10h`), Before/After chart, 4-class projection breakdown |
| [MethodologistMemo.tsx](file:///c:/Users/Islam/Desktop/oqupulse-curriculum/frontend/src/components/MethodologistMemo.tsx) | Official RU/KZ pedagogical council memo + 45-minute lesson timeline with `@media print` support |
| [TaskMapperDrawer.tsx](file:///c:/Users/Islam/Desktop/oqupulse-curriculum/frontend/src/components/TaskMapperDrawer.tsx) | Slide-over drawer for classifying diagnostic tasks to TUP codes & MODO levels A/B/C |
| [CsvInspectorModal.tsx](file:///c:/Users/Islam/Desktop/oqupulse-curriculum/frontend/src/components/CsvInspectorModal.tsx) | Live CSV inspection, filtering, download, custom upload, and reset to demo data |

No separate Storybook instance is used; components are documented via TypeScript interfaces (`frontend/src/types/api.ts`) and rendered directly in [App.tsx](file:///c:/Users/Islam/Desktop/oqupulse-curriculum/frontend/src/App.tsx).

---

## 3. Frameworks & Libraries

- **UI Framework:** React `^18.3.1` with TypeScript `^5.6.3` (`strict: true`).
- **Build System & Bundler:** Vite `^6.0.11` (`@vitejs/plugin-react ^4.3.4`), compatible with Node `v20.18.1`.
- **Styling:** Tailwind CSS `^3.4.15` + PostCSS `^8.4.49` + Autoprefixer `^10.4.20`.
- **Charts:** Recharts `^2.13.3` (`BarChart`, `ErrorBar`, `ResponsiveContainer`, `Tooltip`).
- **Icons:** `lucide-react` `^0.460.0`.

---

## 4. Asset Management

- **Fonts:** Loaded via Google Fonts CDN (`Inter` & `JetBrains Mono`) with `<link rel="preconnect">`.
- **Icons:** Tree-shaken inline SVG components from `lucide-react` (zero external icon sprites or raster UI images).
- **Domain Datasets:** Stored in `data/` (`tup_goals_5grade.json`, `sample_tasks_10.json`, `synthetic_modo_5grade.csv`) and served via FastAPI `/api/v1/*` proxied through Vite (`/api` → `http://127.0.0.1:8000`).

---

## 5. Icon System

- All UI icons are imported by PascalCase name directly from `lucide-react`:
  ```tsx
  import { BookOpenCheck, Scale, Sparkles, Printer } from "lucide-react";
  ```
- **Sizing Convention:**
  - `h-4 w-4` (`16px`) for inline buttons, badges, and section labels.
  - `h-5 w-5` (`20px`) for header brand emblem, alert banners, and modal/drawer headers.
  - `h-8 w-8` (`32px`) for empty-state illustrations.
- Every inline icon uses `shrink-0` to prevent flex squishing on narrow viewports.

---

## 6. Styling Approach

- **Methodology:** Tailwind CSS utility-first classes combined with semantic CSS custom properties (`:root`) and targeted utility helpers (`.num-tabular`, `.code-chip`) in [frontend/src/index.css](file:///c:/Users/Islam/Desktop/oqupulse-curriculum/frontend/src/index.css).
- **Print Styles:** `@media print` hides `.no-print` chrome and formats `.print-only-card` cleanly for PDF export of the Methodologist Memo.
- **Responsive Design:** Mobile-first breakpoints (`sm:`, `md:`, `lg:`, `xl:`) inside a centered `max-w-6xl` reading container with `space-y-8` section cadence and `scroll-mt-28` anchor offsets beneath the sticky header.
- **Color Palette Hierarchy:**
  - Primary Brand Action & Focus: Deep Teal `#0F766E` (`brand-700`, hover `brand-800`).
  - Surface & Canvas: `#F7F8F7` warm neutral background, `#FFFFFF` cards with `1px` `border-slate-200`.
  - Semantic Statuses: Rose (`#BE123C` / `rose-700`) for critical gaps `<55%`, Amber (`#B45309` / `amber-700`) for attention `55–75%` and small samples (`n < 15`), Emerald (`#047857` / `emerald-700`) for mastery `>75%` and reliable matches.

---

## 7. Project Structure

```text
oqupulse-curriculum/
├── backend/                # FastAPI + deterministic pandas/scipy stats engine + Gemini AI copilot
│   └── app/
│       ├── main.py         # REST API endpoints (/api/v1/*)
│       ├── schemas.py      # Pydantic v2 request/response contracts
│       └── services/       # stats_engine.py, rebalancer.py, data_guard.py, ai_copilot.py
├── data/                   # Official TUP RK JSON, sample 10 tasks, synthetic MODO CSV
├── docs/                   # ARCHITECTURE.md & DESIGN_SYSTEM.md
├── frontend/               # React + TypeScript + Vite 6 + Tailwind CSS UI
│   └── src/
│       ├── api/            # Typed fetch client (client.ts)
│       ├── components/     # Feature-scoped studio panels & modals
│       ├── types/          # Shared TypeScript API contracts (api.ts)
│       └── utils/          # Human-readable RU/KZ formatters (format.ts)
└── scripts/                # Deterministic dataset generator & publish utilities
```
