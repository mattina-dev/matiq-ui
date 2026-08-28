# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

All three packages (`@matiq/core`, `@matiq/react`, `@matiq/vue`) are versioned
together and released in lockstep.

## [Unreleased]

### Added

- A substantially expanded test suite: 354 unit tests and 54 browser checks,
  including a cross-framework suite that runs the same interaction script as a
  Web Component, through React and through Vue and compares the three to each
  other, plus reduced-motion coverage that checks both that motion shortens and
  that the end state is unchanged. Coverage reporting via `npm run test:coverage`.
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

- The date picker accepted impossible typed dates. Input was matched against
  the *shape* of a date but never validated, so `2026-13-45`, `2026-02-30`
  and `2026-05-00` became the element's `value` and were emitted on
  `change`. Typed input is now validated against the length of the month in
  the displayed calendar, and rejected text is reverted.
- The `range` attribute was observed but never acted on, so switching it
  after connection left the panel in its previous mode. Because the framework
  wrappers apply attributes in a post-mount effect, `<DatePicker range />` in
  React rendered a single-month picker with no presets where the same markup
  used directly rendered two months.
- Calendar grid navigation ignored the rendered geometry. Movement indexed a
  filtered list of enabled days rather than the grid, so `Home`/`End` did not
  land on the ends of a week and `ArrowUp`/`ArrowDown` moved more than a week
  whenever a disabled day fell in between.
- The lightbox focus trap never trapped. `trapFocus` read `activeElement`
  from the root it was given, but only `Document` and `ShadowRoot` expose it,
  and the gallery roots its trap at an element — so `Tab` moved straight out
  of the open lightbox into the page behind it.
- The gallery emitted `change` when its `images` were assigned, reporting a
  change the user did not make and risking an update loop in a controlled
  consumer. It is now emitted only for user navigation.
- Charts rendered unplottable data. A non-array `data` attribute threw inside
  the attribute callback, where the reaction swallows it, leaving corrupt
  state; entries with missing, non-numeric, NaN or infinite values produced a
  NaN-sized mark and a blank cell in the screen-reader table. Both charts now
  drop what cannot be plotted.
- The video player's control bar could not shrink or wrap, so on a narrow
  viewport it overflowed the player and pushed content past the edge of the
  screen.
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
