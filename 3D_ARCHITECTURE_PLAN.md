# AISEO — 3D Web Architecture & Quiet Intelligence Upgrade Plan

This document saves the 6-phase 3D engineering brief and defines the concrete, production-ready implementation plan tailored to the existing **AISEO** Next.js 15 + FastAPI application (`/` marketing site and `/workspace` interactive dashboard).

---

## Master Engineering Specification

- **Role:** Senior creative frontend engineer specialising in Three.js, React Three Fiber, WebGL, GLSL shaders, and premium SaaS design.
- **Visual Direction:** **Quiet Intelligence** — minimal, premium, sophisticated (`#F7F7F4` light canvas, `#111310` dark workspace, `#687B69` / `#91A68D` sage accent, `Geist Sans` + `Geist Mono`). 3D must complement typography, product previews, navigation, and calls to action—never turn the entire website into a 3D experiment or generic WebGL portfolio.
- **Core Rule:** Integrate into the existing Next.js 15 App Router project without replacing working functionality, routes, API integrations, or 2D fallbacks.

---

## Phase 1: Reference Research & Compatibility Audit

### 1.1 Reference Repositories Studied

| Repository | Key Patterns & Techniques Extracted | License / Compatibility Notes |
| --- | --- | --- |
| `skinnye/3d-web-pack` | Multi-stage creative engineering workflow (`threejs-architect`, `r3f-engineer`, `shader-artist`), disciplined camera choreography, and strict separation of shader uniforms from React state. | Workflow/skill patterns only; no runtime dependency needed. |
| `sirdath/frontendmaxxing` | Restrained motion choreography, crisp micro-interactions, and high-contrast editorial typography paired with GPU-accelerated canvas layers. | Pattern reference only. |
| `pmndrs/react-three-fiber` | Declarative React reconciler for Three.js, `frameloop="demand"` + `invalidate()` for zero-idle-GPU SaaS pages, and React 19 support in `v9+`. | **MIT** — Already installed: `@react-three/fiber@^9.1.0` (compatible with React `19.1.0`). |
| `pmndrs/drei` | `<PerformanceMonitor>`, `<AdaptiveDpr>`, `<Html>`, `<Environment>`, and `<OrbitControls>` helpers. | **MIT** — Already installed: `@react-three/drei@^10.0.0`. |
| `pmndrs/react-postprocessing` | Selective post-processing pipeline (`<EffectComposer>`, `<ToneMapping>`, subtle `<Vignette>`) for desktop GPU tiers only. | **MIT** — Not yet installed (`@react-three/postprocessing`); verify peer deps with R3F `9.x` & React `19.x` during installation. |
| `ewjdev/r3f-starter` | Next.js App Router integration pattern: isolating `<Canvas>` behind `next/dynamic(..., { ssr: false })` so Server Components stay lean and Three.js never executes in Node SSR. | Pattern reference only. |
| `psygo/three-lab` | Custom GLSL `shaderMaterial` techniques (Fresnel rim lighting, procedural UV gradients, subtle film grain) and clean uniform damping (`THREE.MathUtils.damp`). | Pattern reference only. |

### 1.2 Additional Stack Dependency

- `gsap` (with `ScrollTrigger`): Used strictly for scroll-linked uniform scrubbing and camera/layer interpolation on `/`, driving `invalidate()` inside `frameloop="demand"` rather than running a continuous 60fps loop.
  - *License note:* GSAP is covered by the standard GSAP/Webflow license (free for standard SaaS marketing sites; verify commercial/OEM terms if redistributing in third-party templates).

### 1.3 Component Selection Matrix (Quiet Intelligence Filter)

| Candidate Component | Decision | Rationale for AISEO |
| --- | --- | --- |
| `InteractiveSphere` / `AbstractGeometry` | **Adopt** (`HeroArtifact.tsx`) | A restrained, mouse-reactive sage polyhedral/orbital lens in the right column of the `/` Hero. Communicates "AI citation consensus" without generic floating blobs. |
| `ShaderBackground` | **Adopt** (`ShaderBackground.tsx`) | Ultra-subtle procedural UV + micro-grain GLSL backdrop for selected dark/accent sections (zero neon, zero purple-blue gradients). |
| `ScrollScene` + `Product3DPreview` | **Adopt** (`ScrollWorkflowScene.tsx`) | Scroll-scrubbed 3-stage visual explaining AISEO's core pipeline (`Raw HTML -> Grounded AI Search -> Cited Consensus`) and interactive 5-layer Site X-Ray preview. |
| `AnimatedGrid` | **Adopt** (`InstrumentStage.tsx`) | Extract and standardize the precision polar/cartesian instrument grid already present in `CitationConstellation.tsx`. |
| `ParticleField` | **Skip** | Generic AI particle dust clashes with Quiet Intelligence's editorial clarity. |
| `FluidBackground` | **Skip** | Heavy fragment shader cost with low informational value for an AI visibility tool. |
| `FloatingObjects` | **Skip** | Random floating geometry feels decorative rather than purposeful. |

---

## Phase 2: 3D Architecture in `frontend/src/`

1. **Strict SSR & Bundle Isolation:**
   - Keep `frontend/src/app/page.tsx` as a fast React Server Component.
   - Wrap every 3D scene entry point in `next/dynamic(() => import(...), { ssr: false })` inside dedicated `*Client.tsx` boundary wrappers so the initial `/` First Load JS stays lean (~113 kB baseline) and Three.js loads asynchronously after hydration.
2. **Unified Scene Shell (`components/three/SceneShell.tsx`):**
   - Reusable `<Canvas>` wrapper that enforces:
     - `dpr={[1, 1.75]}` + `<AdaptiveDpr pixelated />`
     - `<PerformanceMonitor>` to step down DPR / disable post-processing on low-FPS devices
     - `IntersectionObserver` toggling `frameloop="demand"` (visible) vs `frameloop="never"` (off-screen / hidden tab)
     - Automatic `prefers-reduced-motion` detection (renders static single frame or 2D fallback)
     - Shared `WebGLGuard` (WebGL2/WebGL check + React `ErrorBoundary` falling back to crisp SVG/2D UI).
3. **Theme Token Synchronization:**
   - Read Quiet Intelligence CSS variables (`--bg`, `--surface`, `--accent`, `--border`, `--text`) or theme state (`light` / `dark`) via a shared `useScenePalette()` hook so 3D materials, fog, and grid lines always match the active DOM surface.

---

## Phase 3: Reusable 3D Components to Implement

All new and upgraded components live under `frontend/src/components/three/`:

1. **`SceneShell.tsx`** — Shared `<Canvas>` boundary with `IntersectionObserver`, `frameloop="demand"`/`"never"`, `<PerformanceMonitor>`, `prefers-reduced-motion`, and `WebGLGuard` fallback.
2. **`InstrumentStage.tsx`** — Shared precision polar rings, subtle tick marks, and muted ambient/directional lighting rig (`AnimatedGrid` equivalent) used across scenes.
3. **`ShaderBackground.tsx`** — Configurable GLSL `shaderMaterial` plane (`uColorA`, `uColorB`, `uGrain`, `uTime` / `uProgress`) rendering a matte, architectural surface texture.
4. **`HeroArtifact.tsx`** — Mouse-reactive wireframe + Fresnel-rim sage icosahedral/orbital assembly for the `/` Hero right column (desktop `>= 768px` only; clean static visual/metric summary on mobile).
5. **`ScrollWorkflowScene.tsx`** — GSAP `ScrollTrigger`-driven R3F scene for the `/` Workflow / Product Preview section, scrubbing camera elevation and layer separation across 3 stages (`Crawl & DOM Diff` -> `Multi-Engine Probe` -> `Citation Graph`) with `invalidate()` on scroll progress.
6. **Upgrade Existing `/workspace` Scenes:**
   - Wrap `CitationConstellation.tsx` and `SiteXRayStack.tsx` in `next/dynamic(..., { ssr: false })` + `SceneShell` so switching tabs (`Trends`, `Outreach`, `Fixes`) pauses WebGL rendering (`frameloop="never"`) and frees GPU cycles.
   - Add optional desktop-only `<EffectComposer>` (`ToneMapping` + ultra-subtle `Vignette`) gated behind `<PerformanceMonitor>` high-tier flag.

---

## Phase 4: Quiet Intelligence Visual Integration

- **Homepage (`/`):**
  - **Hero:** Left-aligned editorial typography + primary scan CTA; right column houses `HeroArtifact` on desktop, framed with a `1px solid var(--border)` instrument bezel and subtle telemetry caption (`Geist Mono`).
  - **Workflow Section:** Pair existing 3-step copy with `ScrollWorkflowScene` so scrolling smoothly transitions the 3D diagram without hijacking native scroll or obscuring text.
  - **Demo / Preview Section:** Interactive `SiteXRayStack` preview card with `frameloop="demand"` and instant layer inspection.
- **Workspace (`/workspace`):**
  - Preserve all existing functional panels (`TopBar`, `LeftRail`, `OutreachBoard`, `TrendsView`, `FixesStudio`, `ScanModal`, `CommandBar`, `PromptSimulatorBar`, `Citation2DFallback`).
  - Keep `CitationConstellation` and `SiteXRayStack` responsive to node selection, theme toggle (Light/Dark), and 2D fallback toggle.

---

## Phase 5: Performance & Fallback Strategy

- **Adaptive DPR:** Clamp `dpr={[1, 1.75]}` and attach `<AdaptiveDpr pixelated />` + `<PerformanceMonitor onDecline={...} />`.
- **Zero-Idle GPU:** Use `frameloop="demand"` for interactive scenes and `frameloop="never"` whenever `IntersectionObserver` reports off-screen or `document.hidden === true`.
- **Geometry & Material Reuse:** Memoize `BufferGeometry` and `ShaderMaterial` / `MeshStandardMaterial` instances; keep `InstancedMesh` for repeated nodes/ticks; dispose geometries/materials cleanly on unmount.
- **Mobile & Low-Power Devices:** Disable `<EffectComposer>` and heavy hero 3D on `< 768px` viewports; render crisp CSS/SVG fallback instead.
- **Accessibility:** Respect `window.matchMedia('(prefers-reduced-motion: reduce)')` by disabling GSAP scroll scrubbing, damping, and auto-rotation, rendering a single clean static frame (or 2D fallback).
- **WebGL Fallback:** `WebGLGuard` catches missing WebGL contexts or runtime shader errors and renders `Citation2DFallback` / static architectural preview without breaking layout.

---

## Phase 6: Validation & Verification Checklist

1. **Type Safety & Production Build:** `cd frontend && npx tsc --noEmit && npm run build` (0 TypeScript errors, verify `/` First Load JS remains lean via dynamic chunking).
2. **Backend Regression:** `uv run pytest -v` (confirm all 14 backend tests remain green and API contracts untouched).
3. **Desktop & Mobile Rendering:** Verify `/` and `/workspace` at `1440x900` (desktop) and `390x844` (mobile), in both Light (`#F7F7F4`) and Dark (`#111310`) themes.
4. **WebGL & Motion Edge Cases:**
   - Test `prefers-reduced-motion: reduce`.
   - Test WebGL context disabled / `WebGLGuard` fallback.
   - Verify `0` console errors, `0` uncaught hydration warnings, and smooth GPU/memory behavior when scrolling `/` and switching `/workspace` tabs.
