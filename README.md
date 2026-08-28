# Matiq

A **framework-agnostic** component library: five components used in almost every product — a date/range picker, a video player, an image viewer, a bar chart and a pie chart — each implemented **once** as a Web Component (a Custom Element with Shadow DOM) and exposed to React and Vue 3 through a **thin** wrapper layer. Behavior, keyboard support, ARIA and animation are never duplicated or reimplemented anywhere else.

> **Why this name?** Inspired by the name Mattina — short, easy to type, and not tied to any particular framework or color.

```
strict TypeScript · Web Components · 0 runtime deps in core · React ≥18 · Vue ≥3
```

## Contents

- [Install & run](#install--run)
- [Architecture: why a shared core](#architecture-why-a-shared-core)
- [Usage in three modes](#usage-in-three-modes)
- [TypeScript](#typescript)
- [Internationalization](#internationalization)
- [Theming & design tokens](#theming--design-tokens)
- [Accessibility](#accessibility)
- [Shared animation system](#shared-animation-system)
- [Component API reference](#component-api-reference)
- [Testing](#testing)
- [Build](#build)
- [Versioning & publishing](#versioning--publishing)
- [Known limitations](#known-limitations)
- [Roadmap](#roadmap)

## Install & run

This is an [npm workspaces](https://docs.npmjs.com/cli/v10/using-npm/workspaces) monorepo — one `npm install` at the root links all three packages together.

```bash
npm install
npm run build      # builds: core → dist/ , react → dist/ , vue → dist/
npm test           # unit tests (Vitest)
npm run smoke       # real-Chromium smoke test (Playwright) — requires a prior build
```

To see the live demo (all five components, both themes, all three usage modes):

```bash
npx serve .
# then open: http://localhost:3000/apps/demo/
```

Don't open the demo HTML directly via `file://` — browsers block loading ES modules from a local file; any lightweight static server (like `serve`) works.

## Architecture: why a shared core

```
matiq-ui/
├── packages/
│   ├── core/                        →  @matiq/core   (the single source of truth for behavior)
│   │   └── src/
│   │       ├── components/          the 5 components, as Custom Elements
│   │       ├── logic + state        state logic (outside DOM rendering, independently testable)
│   │       ├── a11y.ts              focus trap, focus restore, aria-live announcements
│   │       ├── animation.ts         the shared animation system (fade/scale/slide + reduced-motion)
│   │       ├── i18n.ts              global text/locale configuration (English defaults)
│   │       ├── utils/jalali.ts      Gregorian ↔ Jalali (Persian) calendar conversion
│   │       └── tokens.css           design tokens as CSS custom properties
│   ├── react/                       →  @matiq/react  thin wrapper — only prop/event translation
│   └── vue/                         →  @matiq/vue    thin wrapper — only prop/event translation
└── apps/
    └── demo/                        a live showcase of all five components, no framework involved
```

**The architectural principle:** keyboard support, ARIA patterns, state machines (e.g. the video player's 7 explicit playback states), date math, and animation are all implemented **exactly once**, in `@matiq/core`, as Custom Elements with Shadow DOM. `@matiq/react` and `@matiq/vue` contain no interactive logic of their own — they only translate framework props/attributes into the same Custom Element's attributes/properties, and forward DOM `CustomEvent`s as a callback prop (React) or an `emit` (Vue). The result: React, Vue and plain Web Components all run the exact same element with the exact same behavior — there is no second implementation for the two to ever drift apart from.

Tier 2 (Modal, Dropdown, Data Table, Tabs, Tooltip, Toast, Carousel, Pagination, Combobox, Accordion) is deliberately not built yet — but this same architecture (`core/{logic,state,accessibility,animations,web-components}` → thin `react`/`vue` wrappers → `demo`) is ready to take them on without a redesign.

## Usage in three modes

The example below (`VideoPlayer`) shows the exact same component — with identical behavior — in all three modes:

### Plain Web Component

```html
<script type="module" src="./node_modules/@matiq/core/dist/index.js"></script>

<matiq-video-player src="/video.mp4" poster="/poster.jpg"></matiq-video-player>
<script type="module">
  const el = document.querySelector('matiq-video-player');
  el.getPreviewThumbnail = (t) => `/thumbs/${Math.floor(t)}.jpg`;
  el.addEventListener('change', (e) => console.log(e.detail));
</script>
```

### React

```jsx
import { VideoPlayer } from '@matiq/react';

<VideoPlayer src="/video.mp4" poster="/poster.jpg" title="My Video" />
```

### Vue 3

```vue
<script setup>
import { VideoPlayer } from '@matiq/vue';
</script>

<template>
  <VideoPlayer src="/video.mp4" poster="/poster.jpg" title="My Video" />
</template>
```

If you use Vue's template compiler (single-file components) and also want to use the raw `<matiq-*>` tags directly (not just the wrappers), tell the compiler these tags are Custom Elements:

```js
// vite.config.js
export default {
  vue: { template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('matiq-') } } },
};
```

React 19+ and Vue always recognize Custom Elements natively; this setting is only needed for Vue's template-compilation path.

## TypeScript

All three packages are written and compiled with `strict: true` and ship complete `.d.ts` declarations. Domain types (`ChartDatum`, `ImageItem`, `DateRangeValue`, `DisabledDateConfig`, `PlaybackState`, `ThumbnailPreviewFn`, ...) are exported from `@matiq/core`, and the React/Vue wrappers re-export the same ones — one type definition, shared by all three packages.

`@matiq/core` also augments `HTMLElementTagNameMap`, so `document.createElement('matiq-date-picker')` and `document.querySelector('matiq-bar-chart')` are correctly typed with no casting needed.

## Internationalization

Every user-facing string in `@matiq/core` — button labels, `aria-label`s, chart captions, calendar month/weekday names — is defined once, in English, in `packages/core/src/i18n.ts`. Nothing is hardcoded to a specific language anywhere else in the codebase. To localize the whole library at once, call `configureMatiq()` — a single, global configuration point — with only the keys you want to change:

```ts
import { configureMatiq } from '@matiq/core';

configureMatiq({
  locale: 'fr-FR', // drives Intl.NumberFormat for both charts too
  datePicker: {
    today: "Aujourd'hui",
    previousMonth: 'Mois précédent',
    nextMonth: 'Mois suivant',
    jalaliMonths: ['Farvardin', 'Ordibehesht', /* … */], // display names only; the calendar math is unaffected
  },
});
```

It's a deep partial merge — you only ever specify what you're overriding, and every component (already on the page, or created afterward) picks up the change immediately. The full `Messages` shape, and its English defaults, are in `packages/core/src/i18n.ts`.

The Jalali (Persian solar) calendar itself is unaffected by locale — its date math in `utils/jalali.ts` is pure and language-independent — only the *display* of its month/weekday names goes through `i18n.ts`, defaulting to the standard English transliteration (Farvardin, Ordibehesht, ...). Gregorian month/weekday names are derived from the configured `locale` via the native `Intl` API, so switching `locale` alone already localizes Gregorian-mode labels without any extra configuration.

## Theming & design tokens

Every color, typography value, corner radius, shadow, focus ring, animation duration and z-index is defined via CSS custom properties prefixed `--matiq-*` (`packages/core/src/tokens.css`). Because these variables cross Shadow DOM boundaries, overriding them on any ancestor (even `:root`) re-themes every Matiq component at once — no component hardcodes a color, and loading this file is optional (skip it and every component still renders with its built-in defaults).

```html
<link rel="stylesheet" href="node_modules/@matiq/core/tokens.css" />
<style>
  :root { --matiq-accent: #B87F1E; --matiq-radius-lg: 16px; }
</style>
```

**Light/dark — three states, not two:**

| State | How it works |
|---|---|
| System (default) | No attribute is set; `@media (prefers-color-scheme: dark)` decides. |
| Explicit dark override | `<html data-matiq-theme="dark">` |
| Explicit light override | `<html data-matiq-theme="light">` |

The live demo (`apps/demo`) shows exactly this three-state pattern with a "🌓 Theme" button.

Chart color palettes are defined separately from semantic colors (`--matiq-chart-1` through `--matiq-chart-8`) so color is never the only way meaning is conveyed in a chart (direct labels + this palette, together).

## Accessibility

- **Date picker:** the [W3C ARIA APG — Date Picker Dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) pattern, with `aria-haspopup`, `aria-expanded`, `aria-current="date"`, `aria-selected`; full keyboard navigation including arrow keys, `Home`/`End`, `PageUp`/`PageDown` (month), `Shift+PageUp`/`Shift+PageDown` (year), and month changes announced via `aria-live`. Arrow-key direction is derived from the actual resolved text direction (`getComputedStyle(this).direction`), not assumed — it works correctly under both `dir="ltr"` and `dir="rtl"`.
- **Image viewer:** a complete focus trap inside the lightbox (cyclical `Tab`/`Shift+Tab`), and — importantly — **focus returns** to the element that opened the lightbox the moment it closes. Full keyboard support including `Tab`/`Enter`/`Space` on thumbnails and the main image. Alt text and captions are never purely visual.
- **Video:** every control is keyboard-reachable (`Space`, arrow keys, `M`, `F`, `C`); touch gestures are purely additional shortcuts, never the only way to interact.
- **Charts:** the axis always starts at zero (bar chart), direct labels are used instead of relying on color alone, and a "Show data table" button exposes the same data as a semantic `<table>` for screen readers — the canvas chart is never the only representation of the data.
- **Shared:** a visible focus ring on every interactive element, shared focus-trap/focus-restore helpers (`core/src/a11y.ts`), and a single shared `aria-live="polite"` region for announcements.

## Shared animation system

Every animation in the library passes through one place: `packages/core/src/animation.ts`. Since React and Vue have no interactive code of their own, motion behavior between the two frameworks is **always** identical — there's nowhere for it to diverge.

- Durations are short and fixed: `fast` = 120ms, `base` = 180ms, `slow` = 250ms.
- Only `transform`/`opacity` are animated (no expensive repaints).
- Built on the native Web Animations API (`Element.animate`) — no animation library.
- `prefers-reduced-motion: reduce` is respected **behaviorally**, not just cosmetically: animation duration drops to 1ms, meaning the state change happens immediately (no half-finished animation or visual jump), rather than merely disabling a CSS transition while JS logic still waits on a long-running one.
- Charts, since they must redraw the canvas every frame, use a `requestAnimationFrame` loop with the same easing curves instead of the WAAPI directly — but duration and curve still come from the same shared `DURATION`/`EASING` constants.

## Component API reference

> A "Property" means `el.prop = value` works in plain JavaScript too (not just a string attribute) — important for complex data like arrays, which is exactly what an early sync bug in this project's history broke (charts/gallery rendering blank), now covered by a regression test.

### `<matiq-date-picker>`

| Attribute | Property | Type | Description |
|---|---|---|---|
| `value` | `value` | `string \| null` | The selected date, ISO (`YYYY-MM-DD`) |
| — | `rangeValue` | `{ start, end } \| null` | Range mode only |
| `calendar` | — | `"gregorian" \| "jalali"` | Calendar system shown (defaults to `jalali`) |
| `range` | — | boolean attr | Enables range mode (two months side by side) |
| `min` / `max` | — | `string` | Allowed range |
| `placeholder` | — | `string` | Text input placeholder |
| — | `disabledDates` | `DisabledDateConfig` | `{ dates?, weekdays?, min?, max?, predicate? }` |
| — | `presets` | `DatePreset[]` | Range mode only; `{ label, getRange() }` |

Event: `change` → `detail: { value, calendar }` (or `{ value: {start,end}, calendar }` in range mode).

### `<matiq-video-player>`

| Attribute | Property | Description |
|---|---|---|
| `src` | — | Video file URL |
| `poster` | — | Poster image |
| `captions` | — | WebVTT file URL |
| `captions-lang` | — | Caption language |
| — | `getPreviewThumbnail` | `(t: number) => string \| Promise<string>` — the scrub-preview extension point on the progress bar; no real video frame is extracted, you supply this (e.g. from a pre-generated sprite sheet) |
| — | `playbackState` (read-only) | One of 7 explicit states: `idle \| loading \| buffering \| playing \| paused \| seeking \| ended \| error` |

`data-state` on the element itself always mirrors `playbackState` — a simple hook for state-based styling (`matiq-video-player[data-state="buffering"] .spinner`) or listening via `MutationObserver`. HLS/DASH are deliberately not in the core; the native browser playback path (`<video>` + `canPlayType`) is left open as an extension point for an external adapter later, without adding a heavy dependency to the small core.

### `<matiq-image-viewer>`

| Attribute | Property | Description |
|---|---|---|
| `images` | `images` | `ImageItem[]` — `{ src, alt?, caption?, thumbnail? }` |
| — | `currentIndex` (read-only) | Index of the current image |

Event: `change` → `detail: { index }`. Three-level model: thumbnail → main image → fullscreen lightbox. Zoom via mouse wheel or double-click/double-tap, then drag to pan; page scroll is blocked while zoomed.

### `<matiq-bar-chart>`

| Attribute | Property | Description |
|---|---|---|
| `data` | `data` | `ChartDatum[]` — `{ label, value, color? }` |
| `title` | — | Chart title (used for the canvas `aria-label` and table caption) |
| `orientation` | — | `"vertical" \| "horizontal"` |
| `sort` | — | `"none" \| "asc" \| "desc"` |
| `highlight` | — | Label of the bar to highlight |

The axis always starts at zero; color is semantic only (never 3D/decorative); a "Show data table" button exposes the same data as a semantic HTML table.

### `<matiq-pie-chart>`

| Attribute | Property | Description |
|---|---|---|
| `data` | `data` | `ChartDatum[]` |
| `title` | — | Chart title |
| `donut` | — | boolean attr — donut mode with a center KPI (the total) |
| `max-slices` | — | Slice cap before merging into "Other" (default 6) |

If the number of categories exceeds `max-slices`, the extras are automatically merged into "Other"; if it's far higher (3+ over), a text warning is also shown suggesting a bar chart instead — a pie chart is only for "part of a whole", not for near-equal comparisons or time series. Slices are sorted descending, starting at 12 o'clock.

## Testing

Three independent layers, each guaranteeing something different:

```bash
npm test          # Vitest + jsdom — component logic, React/Vue wrappers, regressions
npm run typecheck # tsc --noEmit across all three packages
npm run smoke      # Playwright on real Chromium — real DOM/keyboard/focus behavior
```

Current coverage: **28 unit tests** (6 files) + **18 smoke checks** in a real browser — all green.

Regression tests explicitly re-create bugs that actually occurred in this project's history, so they never come back:

| Original bug | Test file |
|---|---|
| Incorrect Gregorian ↔ Jalali conversion (v0.1) | `packages/core/src/utils/jalali.test.ts` |
| Property → attribute didn't sync (blank charts/gallery, `el.data = [...]` had no effect) | `packages/core/src/components/property-attribute-sync.test.ts` |
| Focusing the input reopened the panel right after selection | `packages/core/src/components/date-picker.test.ts` |
| Focus was lost after closing the lightbox (instead of returning to `.main`) | `packages/core/src/components/image-viewer.test.ts` |

## Build

Each package is built with [`tsup`](https://tsup.egoist.dev/) (esbuild-based): ESM output + source maps (`.js.map`) + full type declarations (`.d.ts`) from `tsc`. Only ESM is built (no CommonJS) — every modern bundler and current Node.js natively support ESM, and a second CJS output would only add complexity/size with no clear benefit here.

`@matiq/core` explicitly declares `sideEffects` (since importing it registers the Custom Elements via `customElements.define`), so bundlers like webpack/Rollup won't tree-shake it away — but unused exports from each package are still eligible for removal.

## Versioning & publishing

All three packages are versioned together (currently `0.2.0`) and follow [Semantic Versioning](https://semver.org/): a breaking API/attribute change is a major bump, a new API/component that doesn't break existing ones is a minor bump, a behavior-preserving bug fix is a patch. `@matiq/react` and `@matiq/vue` depend on an exact (not a wide-range) version of `@matiq/core`, so a wrapper is never published ahead of or behind the core.

> **This version has not been published to npm.** The packages are fully publish-ready (exports map, types, `sideEffects`, `files`, peer dependencies, LICENSE — all set up), but an actual publish must be a deliberate, explicit action.

## Known limitations

- **HLS/DASH:** not implemented; only the extension point over native browser playback is left open.
- **The demo's sample video:** its URL is hosted by MDN and may fail to load in network-restricted environments (shows the `error` state) — this is an environment limitation, not a component bug.
- **Imperative video methods:** `play()`/`pause()`/`seek()` aren't currently exposed as public methods on the Custom Element itself (only reachable via the UI or keyboard).
- **CJS output:** only ESM is built (explained above).
- **Tier 2:** Modal, Dropdown, Data Table, Tabs, Tooltip, Toast, Carousel, Pagination, Combobox, Accordion — deliberately not added yet.

## Roadmap

Following the same architecture already in place (`core/{logic,state,accessibility,animations,web-components}` → thin wrappers → demo), the natural next step is adding the Tier 2 components — without redesigning anything that already works.

---

MIT © Mattina — [LICENSE](./LICENSE)
