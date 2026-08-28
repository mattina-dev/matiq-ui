<h1 align="center">Matiq</h1>

<p align="center">
  <strong>Framework-agnostic UI components for Web, React &amp; Vue.</strong><br />
  Build once. Use everywhere.
</p>

<p align="center">
  <a href="./LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg" /></a>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6.svg" />
  <img alt="Web Components" src="https://img.shields.io/badge/Web%20Components-Custom%20Elements-29ABE2.svg" />
  <img alt="React" src="https://img.shields.io/badge/React-%E2%89%A518-61DAFB.svg" />
  <img alt="Vue" src="https://img.shields.io/badge/Vue-%E2%89%A53-42B883.svg" />
  <img alt="Core runtime dependencies: 0" src="https://img.shields.io/badge/core%20deps-0-success.svg" />
</p>

---

Matiq is a UI component library built on **Web Components**, with first-class
**React** and **Vue 3** integrations. Each component is implemented exactly once
as a Custom Element with Shadow DOM. The React and Vue packages are thin
integration layers over that same element — they translate props and events, and
contain no interaction logic of their own.

The practical consequence: a date picker behaves identically in a React app, a
Vue app, and a plain HTML page, because in all three cases it *is* the same
element. There is no second implementation for the two to drift apart from.

```
Strict TypeScript  ·  Zero runtime dependencies in core  ·  ESM  ·  React ≥18  ·  Vue ≥3
```

## Contents

- [Why Matiq](#why-matiq)
- [Components](#components)
- [Installation](#installation)
- [Quick start](#quick-start)
- [Architecture](#architecture)
- [Accessibility](#accessibility)
- [Animation and motion](#animation-and-motion)
- [TypeScript](#typescript)
- [Responsive behavior](#responsive-behavior)
- [Jalaali and Gregorian calendars](#jalaali-and-gregorian-calendars)
- [Theming](#theming)
- [Internationalization](#internationalization)
- [API reference](#api-reference)
- [Development](#development)
- [Project status and limitations](#project-status-and-limitations)
- [Contributing](#contributing)
- [License](#license)

## Why Matiq

Most component libraries are written for one framework. Adopting a second
framework — or migrating away from the first — means rewriting or replacing the
entire UI layer, and re-solving keyboard navigation, ARIA semantics, focus
management and animation from scratch. Teams that maintain both a React app and
a Vue app usually end up maintaining two subtly different date pickers.

Matiq takes the position that this logic belongs to the platform, not to a
framework:

- **Write the hard parts once.** Keyboard interaction, ARIA patterns, focus
  trapping, state machines, calendar math and animation live in one place.
- **Use them anywhere.** Custom Elements are a browser standard, so the same
  component works in React, Vue, Svelte, Angular, Astro, a server-rendered
  template, or a plain HTML file.
- **Keep the integration layer honest.** The React and Vue packages are small
  enough to read in one sitting. If a wrapper starts to contain behavior, that
  is a bug.
- **Outlive the framework.** Custom Elements are not going to be deprecated in
  the next major version of anything.

The trade-off is real and worth stating: Shadow DOM styling is deliberately
encapsulated, so you theme Matiq through CSS custom properties rather than by
reaching into its internals with arbitrary selectors. That is what makes the
components stable to upgrade.

## Components

Five components, chosen because nearly every product needs them and each one is
genuinely hard to get right:

| Component | Element | Highlights |
|---|---|---|
| **Date picker / range picker** | `<matiq-date-picker>` | Jalaali + Gregorian, range mode, presets, disabled-date rules, full APG keyboard model |
| **Video player** | `<matiq-video-player>` | Eight explicit playback states, scrub-preview thumbnails, captions, PiP, touch gestures |
| **Image viewer / gallery** | `<matiq-image-viewer>` | Thumbnail → main → lightbox, wheel/double-click zoom, drag-to-pan, focus trap with restore |
| **Bar chart** | `<matiq-bar-chart>` | Zero-based axis, vertical/horizontal, sorting, highlighting, screen-reader data table |
| **Pie chart** | `<matiq-pie-chart>` | Donut mode with center total, slice cap merged into "Other", data table |

Full per-component documentation lives in [`docs/components/`](./docs/components/).

## Installation

Matiq ships as three packages. Install the core plus the integration for your
framework:

**Web Components (no framework):**

```bash
npm install @matiq/core
```

**React:**

```bash
npm install @matiq/react
```

**Vue 3:**

```bash
npm install @matiq/vue
```

`@matiq/react` and `@matiq/vue` depend on `@matiq/core` directly, so installing
a wrapper pulls the core in for you. `react` and `vue` are peer dependencies —
they are never bundled.

> **Not yet on npm.** These packages are fully publish-ready (exports map, type
> declarations, `sideEffects`, `files`, peer dependencies and license are all in
> place), but the first publish has not happened yet. Until then, use the
> repository directly — see [Development](#development). The commands above are
> the names the packages will be published under.

All packages are **ESM only**. Every current bundler and Node.js ≥18 supports
ESM natively; a second CommonJS build would add size and complexity with no
practical benefit here.

## Quick start

The same component, with identical behavior, in all three modes.

### Web Components

Importing `@matiq/core` registers every element. After that they are just HTML.

```html
<script type="module">
  import '@matiq/core';
</script>

<matiq-date-picker id="picker" calendar="gregorian"></matiq-date-picker>

<script type="module">
  const picker = document.querySelector('#picker');

  // Complex values are set as JavaScript properties.
  picker.disabledDates = { weekdays: [0, 6] }; // no weekends

  picker.addEventListener('change', (event) => {
    console.log(event.detail.value); // "2026-08-28"
  });
</script>
```

### React

```tsx
import { useState } from 'react';
import { DatePicker } from '@matiq/react';
import type { DateRangeValue } from '@matiq/core';

export function BookingForm() {
  const [range, setRange] = useState<DateRangeValue>({ start: null, end: null });

  return (
    <DatePicker
      range
      calendar="gregorian"
      rangeValue={range}
      disabledDates={{ weekdays: [0, 6] }}
      onChange={(detail) => setRange(detail.value as DateRangeValue)}
    />
  );
}
```

### Vue 3

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { DatePicker } from '@matiq/vue';
import type { DateRangeValue } from '@matiq/core';

const range = ref<DateRangeValue>({ start: null, end: null });

function onChange(detail: { value: DateRangeValue }) {
  range.value = detail.value;
}
</script>

<template>
  <DatePicker
    range
    calendar="gregorian"
    :range-value="range"
    :disabled-dates="{ weekdays: [0, 6] }"
    @change="onChange"
  />
</template>
```

If you use Vue single-file components and want to write the raw `<matiq-*>` tags
directly rather than using the wrapper components, tell Vue's template compiler
they are custom elements:

```js
// vite.config.js
export default {
  plugins: [
    vue({
      template: {
        compilerOptions: { isCustomElement: (tag) => tag.startsWith('matiq-') },
      },
    }),
  ],
};
```

This is only needed for Vue's template-compilation path. React 19+ and Vue both
recognize custom elements natively when you use the wrappers.

## Architecture

```
                    ┌─────────────────────────────────┐
                    │        @matiq/core              │
                    │  Web Components (Custom          │
                    │  Elements + Shadow DOM)          │
                    │                                  │
                    │  • interaction & keyboard logic  │
                    │  • ARIA semantics & focus mgmt   │
                    │  • component state machines      │
                    │  • animation system              │
                    │  • i18n strings & date math      │
                    │  • design tokens                 │
                    └───────────────┬──────────────────┘
                                    │
              ┌─────────────────────┼─────────────────────┐
              ▼                     ▼                     ▼
     ┌────────────────┐    ┌────────────────┐    ┌──────────────────┐
     │ @matiq/react   │    │  @matiq/vue    │    │  HTML / other    │
     │                │    │                │    │  frameworks      │
     │ props → attrs  │    │ props → attrs  │    │                  │
     │ events → onX   │    │ events → emit  │    │  used directly   │
     └────────────────┘    └────────────────┘    └──────────────────┘
        integration            integration          no layer needed
```

**Everything that constitutes behavior lives in the core.** That includes:

- **Interaction logic** — every keyboard handler, pointer gesture, and the rules
  for what happens when.
- **Accessibility** — ARIA attributes and roles, the focus trap and focus
  restoration helpers in `a11y.ts`, and one shared `aria-live` region used by
  every component for announcements.
- **State** — for example the video player's eight explicit playback states,
  the date picker's selection and range-hover state, the gallery's zoom and pan
  state. State lives on the element, so it survives regardless of what framework
  rendered it.
- **Animation** — every transition passes through `animation.ts`, which owns the
  durations, the easing curves, and reduced-motion handling.

**React and Vue are integration layers, not implementations.** Each wrapper does
exactly two things: it maps framework props onto the element's attributes (for
primitives) or JavaScript properties (for arrays, objects and functions), and it
re-exposes the element's native `CustomEvent`s as an `onChange` callback prop in
React or an `emit` in Vue. Read them — `packages/react/src/index.ts` and
`packages/vue/src/index.ts` are around 200 and 160 lines respectively, most of
which is type declarations.

**Why duplication is the thing to avoid.** Two implementations of a date picker
diverge immediately and permanently. A keyboard fix lands in the React version;
six months later the Vue version still has the bug. An ARIA correction is
applied to one and forgotten in the other. Motion timing drifts, so the two
products feel different. Every one of those failure modes is a consequence of
having two places where behavior can live. Matiq has one, which means a fix to
the focus trap is simultaneously a fix for React users, Vue users, and everyone
using the element directly.

```
packages/
├── core/                          @matiq/core — the single source of truth
│   └── src/
│       ├── components/            the five Custom Elements
│       ├── utils/
│       │   ├── jalali.ts          Gregorian ↔ Jalaali conversion (pure, language-independent)
│       │   ├── date-math.ts       calendar arithmetic
│       │   ├── disabled-dates.ts  disabled-date rules and range presets
│       │   └── canvas-utils.ts    DPR-aware canvas sizing, palette resolution
│       ├── a11y.ts                focus trap, focus restore, aria-live announcer
│       ├── animation.ts           durations, easings, reduced-motion
│       ├── i18n.ts                every user-facing string, in one place
│       ├── tokens.css             design tokens as CSS custom properties
│       └── types.ts               shared domain types
├── react/                         @matiq/react — prop/event translation only
└── vue/                           @matiq/vue   — prop/event translation only
apps/demo/                         framework-free showcase of all five components
docs/                              architecture, accessibility, component reference
```

A deeper walkthrough is in [`docs/architecture.md`](./docs/architecture.md).

## Accessibility

Matiq is developed with **WCAG 2.1 AA and WAI-ARIA Authoring Practices guidance
in mind**. To be precise about what that claim means: the components follow
published APG patterns and are tested for keyboard operability and focus
behavior in a real browser. They have **not** been through a formal WCAG audit
or certification, and no conformance claim is made. Accessibility is also a
property of the whole page, not of a component in isolation — a conformant
component can still be used inconformantly.

What is implemented today:

- **ARIA semantics.** The date picker follows the APG
  [date picker dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
  pattern with `aria-haspopup`, `aria-expanded`, `aria-current="date"` and
  `aria-selected`. Charts expose an accessible name derived from their title.
- **Keyboard navigation.** Every component is fully operable without a mouse.
  The date picker supports arrow keys, `Home`/`End`, `PageUp`/`PageDown` for
  months and `Shift+PageUp`/`Shift+PageDown` for years. Arrow direction is
  derived from the resolved text direction, so it is correct under both `ltr`
  and `rtl` rather than assuming left-to-right.
- **Focus management.** Overlays trap `Tab`/`Shift+Tab` cyclically, and focus is
  **restored to the element that opened them** on close. Both behaviors come
  from the shared helpers in `a11y.ts`, and both are covered by tests in a real
  browser rather than only in jsdom.
- **Screen reader support.** A single shared `aria-live="polite"` region
  announces meaningful state changes, such as month navigation in the calendar.
  Every user-facing string, including every `aria-label`, is defined once in
  `i18n.ts` and can be localized.
- **Reduced motion.** `prefers-reduced-motion: reduce` is respected
  *behaviorally*: animation duration collapses to 1ms so the state change still
  completes immediately. This matters — merely disabling a CSS transition while
  JavaScript still waits on its `finish` event produces a component that appears
  frozen.
- **Accessible chart data.** Both charts render to canvas, which is opaque to
  assistive technology, so neither treats the canvas as the only representation
  of its data. A **"Show data table"** control exposes the same values as a
  semantic `<table>`. The bar chart's axis always starts at zero, and both charts
  use direct labels so color is never the sole carrier of meaning.
- **Image alt text.** `ImageItem` carries `alt` and `caption` fields; alt text is
  applied to the thumbnail, the main image and the lightbox image alike.
- **Video captions.** The player accepts a WebVTT track via the `captions`
  attribute with a `captions-lang`, and captions are toggleable by keyboard
  (`C`) as well as by control.
- **Visible focus indicators** on every interactive element, driven by a themable
  focus-ring token rather than removed.

Details and per-component keyboard tables are in
[`docs/accessibility.md`](./docs/accessibility.md).

## Animation and motion

Every animation in the library goes through `packages/core/src/animation.ts`.
Because the wrappers contain no behavior, motion is identical across React, Vue
and plain HTML by construction.

- **Short, fixed durations:** `fast` 120ms, `base` 180ms, `slow` 250ms.
- **Only `transform` and `opacity`** are animated, so nothing triggers layout or
  paint on every frame.
- **Native Web Animations API** (`Element.animate`) — no animation dependency.
- **Shared easing curves** for entrances, toggles and exits.
- **Reduced motion is behavioral**, as described above.
- **Charts** redraw a canvas every frame, so they use a `requestAnimationFrame`
  loop rather than WAAPI — but they read the same `DURATION` and `EASING`
  constants, so timing stays consistent with the rest of the library.

## TypeScript

All three packages are written with `strict: true` (plus
`noUncheckedIndexedAccess` and `noImplicitOverride`) and ship complete `.d.ts`
declarations.

Domain types — `ChartDatum`, `ImageItem`, `DateRangeValue`, `DisabledDateConfig`,
`DatePreset`, `PlaybackState`, `CalendarSystem`, `ISODate`,
`ThumbnailPreviewFn` — are exported from `@matiq/core` and used unchanged by both
wrappers. One definition, three packages.

`@matiq/core` also augments `HTMLElementTagNameMap`, so the DOM APIs are typed
without casting:

```ts
import '@matiq/core';

// Typed as MatiqDatePicker, not HTMLElement
const picker = document.querySelector('matiq-date-picker');
picker?.addEventListener('change', (e) => { /* ... */ });

const chart = document.createElement('matiq-bar-chart');
chart.data = [{ label: 'Q1', value: 120 }]; // type-checked
```

## Responsive behavior

Components adapt to their container, not to fixed breakpoints in your
application:

- **Charts** observe their own size with a `ResizeObserver` and redraw on change.
  Canvas rendering is device-pixel-ratio aware, so charts stay sharp on
  high-density displays.
- **The date picker** switches its two-month range layout from side-by-side to
  stacked below 640px, and constrains the panel width to the viewport so it
  never overflows on a phone.
- **The image viewer** scales the main image and lightbox to the available space,
  and supports touch gestures — pinch and double-tap to zoom, drag to pan — in
  addition to mouse and keyboard.
- **The video player** supports touch gestures as *additional* shortcuts
  (double-tap the left or right half to seek, vertical swipe for volume), never
  as the only way to perform an action.

## Jalaali and Gregorian calendars

The date picker supports both the **Jalaali (Persian solar)** and **Gregorian**
calendars through a single `calendar` attribute:

```html
<matiq-date-picker calendar="jalali"></matiq-date-picker>
<matiq-date-picker calendar="gregorian"></matiq-date-picker>
```

Two design decisions make this predictable:

1. **Values are always Gregorian ISO 8601 internally.** `el.value` is a
   `YYYY-MM-DD` string regardless of which calendar is displayed, so your
   application, your API and your database never have to know which calendar the
   user saw. The `change` event includes the active `calendar` alongside the
   value if you need it.
2. **Calendar math is separate from display.** The conversion in
   `utils/jalali.ts` is pure and language-independent. Only the *display* of
   month and weekday names goes through `i18n.ts`, defaulting to the standard
   English transliteration (Farvardin, Ordibehesht, …). Gregorian names come from
   the native `Intl` API using your configured locale, so setting a locale
   localizes Gregorian labels with no further configuration.

Right-to-left layouts are supported: the picker reads the resolved text direction
and reverses arrow-key navigation accordingly.

## Theming

Every color, font, radius, shadow, focus ring, duration and z-index is a CSS
custom property prefixed `--matiq-*`, defined in
`packages/core/src/tokens.css`. Custom properties cross Shadow DOM boundaries,
so overriding one on any ancestor re-themes every Matiq component at once.

```html
<link rel="stylesheet" href="node_modules/@matiq/core/tokens.css" />
<style>
  :root {
    --matiq-accent: #B87F1E;
    --matiq-radius-lg: 16px;
  }
</style>
```

Loading `tokens.css` is optional — each component carries sensible defaults.

Light and dark are modeled as **three states, not two**:

| State | How it works |
|---|---|
| System (default) | No attribute set; `@media (prefers-color-scheme: dark)` decides |
| Explicit dark | `<html data-matiq-theme="dark">` |
| Explicit light | `<html data-matiq-theme="light">` |

This is what lets an application offer a Light / Dark / System toggle rather than
forcing a choice. Chart palettes are separate tokens (`--matiq-chart-1` through
`--matiq-chart-8`) so they can be themed independently of semantic UI color.

See [`docs/theming.md`](./docs/theming.md).

## Internationalization

Every user-facing string is defined once, in English, in
`packages/core/src/i18n.ts`. Nothing is hardcoded anywhere else. Localize the
entire library through one global call, passing only what you want to override:

```ts
import { configureMatiq } from '@matiq/core';

configureMatiq({
  locale: 'de-DE', // also drives Intl.NumberFormat in both charts
  datePicker: {
    today: 'Heute',
    previousMonth: 'Vorheriger Monat',
    nextMonth: 'Nächster Monat',
  },
});
```

It is a deep partial merge, and it applies to components already on the page as
well as ones created afterwards. See [`docs/i18n.md`](./docs/i18n.md).

## API reference

Quick reference below; the full documentation for each component — properties,
events, methods, keyboard interactions, accessibility notes, responsive and
animation behavior, and examples in all three modes — is in
[`docs/components/`](./docs/components/).

> **Attribute or property?** Primitives (strings, booleans, numbers) work as HTML
> attributes. Complex values (arrays, objects, functions) must be assigned as
> JavaScript properties: `el.data = [...]`, not `setAttribute`. The wrappers
> handle this distinction for you.

### `<matiq-date-picker>` — [full docs](./docs/components/date-picker.md)

| Attribute | Property | Type | Description |
|---|---|---|---|
| `value` | `value` | `string \| null` | Selected date, ISO `YYYY-MM-DD` |
| — | `rangeValue` | `DateRangeValue \| null` | `{ start, end }`; range mode only |
| `calendar` | — | `"gregorian" \| "jalali"` | Calendar displayed (default `jalali`) |
| `range` | — | boolean attribute | Enables range mode |
| `min` / `max` | — | `string` | Selectable bounds, ISO |
| `placeholder` | — | `string` | Input placeholder |
| — | `disabledDates` | `DisabledDateConfig` | `{ dates?, weekdays?, min?, max?, predicate? }` |
| — | `presets` | `DatePreset[]` | `{ label, getRange() }`; range mode only |

**Event:** `change` → `detail: { value, calendar }` — `value` is an ISO string, or
`{ start, end }` in range mode.

### `<matiq-video-player>` — [full docs](./docs/components/video-player.md)

| Attribute | Property | Type | Description |
|---|---|---|---|
| `src` | — | `string` | Video URL |
| `poster` | — | `string` | Poster image |
| `captions` | — | `string` | WebVTT track URL |
| `captions-lang` | — | `string` | Caption language code |
| — | `getPreviewThumbnail` | `ThumbnailPreviewFn \| null` | `(seconds) => url` for scrub previews |
| — | `playbackState` | `PlaybackState` (read-only) | `idle \| loading \| buffering \| playing \| paused \| seeking \| ended \| error` |

**Method:** `toggle()` — play/pause. **`data-state`** on the element mirrors
`playbackState`, so you can style from it
(`matiq-video-player[data-state="buffering"]`) or observe it with a
`MutationObserver`.

### `<matiq-image-viewer>` — [full docs](./docs/components/image-viewer.md)

| Attribute | Property | Type | Description |
|---|---|---|---|
| `images` | `images` | `ImageItem[]` | `{ src, alt?, caption?, thumbnail? }` |
| — | `currentIndex` | `number` (read-only) | Index of the visible image |

**Event:** `change` → `detail: { index }`.

### `<matiq-bar-chart>` — [full docs](./docs/components/bar-chart.md)

| Attribute | Property | Type | Description |
|---|---|---|---|
| `data` | `data` | `ChartDatum[]` | `{ label, value, color? }` |
| `title` | — | `string` | Accessible name and table caption |
| `orientation` | — | `"vertical" \| "horizontal"` | Bar direction |
| `sort` | — | `"none" \| "asc" \| "desc"` | Sort order |
| `highlight` | — | `string` | Label of the bar to emphasize |

### `<matiq-pie-chart>` — [full docs](./docs/components/pie-chart.md)

| Attribute | Property | Type | Description |
|---|---|---|---|
| `data` | `data` | `ChartDatum[]` | `{ label, value, color? }` |
| `title` | — | `string` | Accessible name and table caption |
| `donut` | — | boolean attribute | Donut mode with a center total |
| `max-slices` | — | `number` | Slice cap before merging into "Other" (default 6) |

## Development

This is an [npm workspaces](https://docs.npmjs.com/cli/v10/using-npm/workspaces)
monorepo. Node.js ≥18 is required.

```bash
git clone https://github.com/mattina-dev/matiq.git
cd matiq
npm install
npm run verify        # build → typecheck → test
```

| Command | What it does |
|---|---|
| `npm run build` | Builds all three packages (ESM + `.d.ts` + sourcemaps) |
| `npm run typecheck` | `tsc --noEmit` across every workspace |
| `npm test` | Vitest + jsdom unit tests |
| `npm run smoke` | Playwright against real Chromium |
| `npm run verify` | build → typecheck → test, in the order CI uses |
| `npm run dev:demo` | Serves the repo for the demo |

> **Build before typechecking or testing.** The React and Vue packages resolve
> `@matiq/core` through its `exports` map, which points at `packages/core/dist`.
> On a fresh clone that directory does not exist yet, so `npm run typecheck` and
> `npm test` fail until `npm run build` has run once. `npm run verify` does this
> in the right order.

### Running the demo

```bash
npm run build
npm run dev:demo
# open http://localhost:3000/apps/demo/
```

The demo loads `packages/core/dist/index.js`, so rebuild after changing the core.
Do not open the HTML over `file://` — browsers refuse to load ES modules that
way.

### Testing

Three layers, each guaranteeing something different:

| Layer | Command | Guarantees |
|---|---|---|
| Types | `npm run typecheck` | The public API is internally consistent |
| Unit | `npm test` | Component behaviour, wrappers, cross-framework consistency and past regressions — 354 tests across 15 files |
| Browser | `npm run smoke` | Real DOM, real focus, real keyboard, real canvas painting and real layout — 54 checks |
| Coverage | `npm run test:coverage` | v8 coverage over the shipped source — currently 92% of statements, 89% of branches |

A dedicated suite mounts each component as a Web Component, through
`@matiq/react` and through `@matiq/vue`, runs the same interaction script
against all three and compares the results to each other, so a behavioural
difference between the usage modes fails the build.

The browser suite runs with every external request blocked, so it never
depends on network availability. It needs a Chromium: it uses Playwright's
own, or a locally installed Chrome, or the binary named by
`MATIQ_SMOKE_BROWSER`.

Regression tests deliberately re-create bugs that actually occurred, so they
cannot come back:

| Original bug | Test |
|---|---|
| Incorrect Gregorian ↔ Jalaali conversion | `core/src/utils/jalali.test.ts` |
| `el.data = [...]` did not sync to the attribute (blank charts and gallery) | `core/src/components/property-attribute-sync.test.ts` |
| Focusing the input reopened the panel right after selection | `core/src/components/date-picker.test.ts` |
| Focus was lost instead of restored when the lightbox closed | `core/src/components/image-viewer.test.ts` |

CI runs build, typecheck and unit tests on Node 18, 20 and 22, plus the browser
smoke test, on every pull request and every push to `main`.

## Project status and limitations

Matiq is **pre-1.0**. The architecture is settled and the five components are
complete and tested, but the API may still change in a minor version before 1.0.
Stated plainly, so you can judge whether it fits your project:

- **Not yet published to npm.** The packages are publish-ready; the first release
  has not been cut.
- **HLS/DASH streaming is not implemented.** The player uses native browser
  playback. The extension point for an external adapter is open, but adding a
  streaming dependency to a zero-dependency core is a deliberate non-goal.
- **Video `play()`/`pause()`/`seek()` are not exposed as public methods.** Only
  `toggle()` is. Playback is otherwise driven through the UI and keyboard.
- **Video scrub thumbnails are supplied by you** via `getPreviewThumbnail`; the
  core does not extract frames from the video.
- **ESM only.** No CommonJS build.
- **No formal accessibility audit.** See [Accessibility](#accessibility) for the
  precise scope of what is claimed.
- **The demo's sample media is remote** (MDN and picsum.photos) and may not load
  on a restricted network. That is an environment limitation, not a component
  bug.
- **Tier 2 components are not built yet** — Modal, Dropdown, Data Table, Tabs,
  Tooltip, Toast, Carousel, Pagination, Combobox, Accordion. The existing
  architecture is designed to absorb them without a redesign.

## Contributing

Contributions are welcome. Start with [CONTRIBUTING.md](./CONTRIBUTING.md), which
covers development setup, project structure, how to add a component, and the
accessibility expectations every change is held to. Participation is governed by
the [Code of Conduct](./CODE_OF_CONDUCT.md).

The one rule worth repeating: **behavior belongs in `@matiq/core`.** If a change
adds interaction logic to a wrapper, it is going in the wrong place.

To report a security vulnerability, please follow [SECURITY.md](./SECURITY.md)
rather than opening a public issue.

## License

[MIT](./LICENSE) © Matina Safaei
