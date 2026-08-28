# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

All three packages (`@matiq/core`, `@matiq/react`, `@matiq/vue`) are versioned
together and released in lockstep.

## [Unreleased]

### Added

- Open source project scaffolding: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`,
  `SECURITY.md`, this changelog, GitHub issue and pull request templates, and a
  continuous integration workflow.
- A `docs/` directory with a dedicated architecture guide, accessibility guide,
  theming and internationalization guides, and a reference page for each of the
  five components.
- `npm run verify` — runs build, typecheck and tests in the order CI uses.
- An architecture section in the demo, showing the Web Component core and the
  React/Vue integration layers built on top of it.

### Changed

- The project is now published under the name **Matiq**. The root workspace
  package was renamed from `matiq-ui` to `matiq`; the published package names
  (`@matiq/core`, `@matiq/react`, `@matiq/vue`) and every custom element name
  (`<matiq-*>`) are unchanged.
- The README was restructured around the project's positioning — *framework
  agnostic UI components for Web, React and Vue* — with installation, usage and
  architecture up front.
- `.gitignore` was expanded to cover environment files, credentials, editor and
  OS metadata, tool caches and local archives.

### Fixed

- Chart tooltips were unreadable in dark mode. Both charts draw the tooltip as
  `background: var(--mn-ink)` with `color: var(--mn-bg, #fff)`, but neither
  defined `--mn-bg`, so the text was always white — white-on-near-white once
  `--matiq-ink` inverts for a dark theme. Both charts now alias
  `--mn-bg: var(--matiq-bg, #FFFFFF)`, so tooltip text follows the theme.
- Documented the build ordering requirement: `@matiq/react` and `@matiq/vue`
  resolve `@matiq/core` through its `exports` map, so `npm run build` must run
  before `npm run typecheck` and `npm test` on a fresh clone.

## [0.2.0]

### Added

- **Date picker / range picker** (`<matiq-date-picker>`) — Jalaali and Gregorian
  calendars, direct text entry, range mode with hover preview, configurable
  presets, and per-date/weekday/min/max/predicate disabling.
- **Video player** (`<matiq-video-player>`) — eight explicit playback states
  mirrored onto `data-state`, a scrub-preview thumbnail extension point, caption
  support, picture-in-picture, fullscreen and touch gestures.
- **Image viewer / gallery** (`<matiq-image-viewer>`) — a thumbnail → main image
  → lightbox model with wheel and double-click zoom, drag-to-pan, and a complete
  focus trap with focus restoration.
- **Bar chart** (`<matiq-bar-chart>`) — zero-based axis, vertical and horizontal
  orientation, sorting, highlighting, and a screen-reader data table.
- **Pie chart** (`<matiq-pie-chart>`) — donut mode with a center total, a slice
  cap that merges the remainder into "Other", and a data-table alternative.
- Shared animation system (`animation.ts`) with fixed durations, shared easing
  curves and behavioral `prefers-reduced-motion` support.
- Shared accessibility primitives (`a11y.ts`): focus trap, focus restoration and
  a single `aria-live` announcement region.
- Global internationalization through `configureMatiq()`, with every
  user-facing string defined once in `i18n.ts`.
- Design tokens as `--matiq-*` CSS custom properties, with a three-state
  light/dark model (system, explicit light, explicit dark).
- Thin, typed React and Vue 3 wrapper packages containing no interaction logic.

### Fixed

- Gregorian ↔ Jalaali conversion produced incorrect dates around leap years
  (covered by `utils/jalali.test.ts`).
- Assigning a complex value as a JavaScript property (`el.data = [...]`) did not
  sync to the underlying attribute, leaving charts and the gallery blank
  (covered by `components/property-attribute-sync.test.ts`).
- Focusing the date picker input immediately reopened the panel after a
  selection (covered by `components/date-picker.test.ts`).
- Closing the image lightbox lost focus instead of returning it to the element
  that opened it (covered by `components/image-viewer.test.ts`).

## [0.1.0]

- Initial internal prototype. Not published.

[Unreleased]: https://github.com/mattina-dev/matiq/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/mattina-dev/matiq/releases/tag/v0.2.0
