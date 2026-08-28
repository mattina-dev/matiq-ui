# Contributing to Matiq

Thanks for your interest in Matiq. This document covers everything you need to
get the project running locally, plus the conventions a change is expected to
follow before it can be merged.

Matiq has one architectural rule that shapes almost every review comment:
**behavior is implemented exactly once, in `@matiq/core`.** The React and Vue
packages are translation layers. If a pull request adds interaction logic,
keyboard handling, ARIA wiring or animation to `packages/react` or
`packages/vue`, it will be asked to move that logic into the core instead.

---

## Development setup

**Requirements:** Node.js >= 18 and npm >= 9 (npm workspaces).

```bash
git clone https://github.com/mattina-dev/matiq.git
cd matiq
npm install          # one install at the root links all three workspaces
npm run build        # REQUIRED before typecheck/test — see the note below
```

> **Build first.** `@matiq/react` and `@matiq/vue` resolve `@matiq/core` through
> its published `exports` map, which points at `packages/core/dist`. On a fresh
> clone that directory does not exist yet, so `npm run typecheck` and `npm test`
> will fail with `Cannot find module '@matiq/core'` until `npm run build` has
> been run at least once. `npm run verify` runs the three in the correct order.

---

## Project structure

```
matiq/
├── packages/
│   ├── core/                     @matiq/core — the single source of truth
│   │   └── src/
│   │       ├── components/       the five Custom Elements
│   │       ├── utils/            date math, Jalaali conversion, canvas helpers
│   │       ├── a11y.ts           focus trap, focus restore, aria-live announcer
│   │       ├── animation.ts      shared durations, easings, reduced-motion
│   │       ├── i18n.ts           every user-facing string, in one place
│   │       ├── tokens.css        design tokens as CSS custom properties
│   │       └── types.ts          shared domain types
│   ├── react/                    @matiq/react — prop/event translation only
│   └── vue/                      @matiq/vue   — prop/event translation only
├── apps/demo/                    framework-free showcase of all five components
├── docs/                         architecture, accessibility, component reference
├── scripts/smoke.mjs             Playwright smoke test against real Chromium
└── test/setup.ts                 jsdom polyfills (test-only, never shipped)
```

---

## Everyday commands

| Command | What it does |
|---|---|
| `npm run build` | Builds all three packages with tsup (ESM + `.d.ts` + sourcemaps) |
| `npm run typecheck` | `tsc --noEmit` across every workspace |
| `npm test` | Vitest + jsdom — component logic, wrappers, regressions |
| `npm run test:watch` | The same suite in watch mode |
| `npm run smoke` | Playwright against real Chromium — requires a prior build |
| `npm run test:coverage` | The unit suite with v8 coverage, written to `coverage/` |
| `npm run verify` | build → typecheck → test, in the order CI uses |
| `npm run dev:demo` | Serves the repo so the demo can be opened in a browser |

### Running the demo

```bash
npm run build
npm run dev:demo
# then open http://localhost:3000/apps/demo/
```

The demo loads `packages/core/dist/index.js` directly, so it reflects a build,
not the TypeScript source — rebuild after changing the core. Do not open the
HTML file over `file://`; browsers refuse to load ES modules that way.

### Running the tests

```bash
npm run build && npm test          # unit tests
npm run build && npm run smoke     # real-browser smoke test
```

The unit tests run in jsdom, which implements neither `matchMedia`, the Web
Animations API, `ResizeObserver`, 2D canvas, media playback nor layout.
`test/setup.ts` installs controllable stand-ins for all of them, and the
shared helpers under `test/helpers/` let a test flip `prefers-reduced-motion`,
drive a mocked media element through its event sequence, inspect the drawing
commands a chart issued, and assert on accessible names and the charts'
screen-reader tables. Anything that depends on real layout, real focus
behaviour or real pixels belongs in the Playwright smoke test instead.

Two conventions are worth knowing before adding tests:

- **Test behaviour, not presence.** A test that only asserts an element
  exists will not fail when the behaviour breaks. Prefer driving a real
  interaction and asserting on the outcome a user or an assistive technology
  would perceive.
- **Check the test can fail.** When adding a regression test, break the fix
  and confirm the test catches it. Several tests in this suite were found to
  be passing vacuously that way, including one that missed a real
  cross-framework difference.

Behaviour that must be identical across the three usage modes belongs in
`test/cross-framework/`, which mounts a component as a Web Component, through
React and through Vue, and compares the three to each other.

---

## Adding a component

1. **Build the Custom Element in `packages/core/src/components/`.** It owns all
   of its behavior: rendering, state, keyboard handling, ARIA, animation.
2. **Register it** with `customElements.define('matiq-<name>', ...)`, guarded so
   a double import does not throw, and export the class from
   `packages/core/src/index.ts`.
3. **Augment `HTMLElementTagNameMap`** in `packages/core/src/index.ts` so
   `document.querySelector('matiq-<name>')` is correctly typed.
4. **Put every user-facing string in `i18n.ts`.** No hardcoded English anywhere
   else — labels, `aria-label`s, table captions, warnings, all of it.
5. **Use the shared systems.** Motion goes through `animation.ts`; focus
   trapping, focus restoration and announcements go through `a11y.ts`; colors,
   radii, shadows and z-indices come from `tokens.css` custom properties. Do not
   hardcode a color or a duration in a component.
6. **Support property *and* attribute access.** `el.data = [...]` must work in
   plain JavaScript, not just `setAttribute`. This has broken before — see
   `property-attribute-sync.test.ts`.
7. **Add the thin wrappers** in `packages/react/src/index.ts` and
   `packages/vue/src/index.ts`. Translation only: props to attributes/properties,
   `CustomEvent`s to callbacks (React) or emits (Vue). No behavior.
8. **Add tests** — unit tests for the logic, and a smoke check in
   `scripts/smoke.mjs` for anything involving real focus or rendering.
9. **Add it to the demo** (`apps/demo/`) and document it in `docs/components/`.

---

## Accessibility expectations

Accessibility is not a follow-up issue here; a component is not finished
without it. Every contribution is expected to:

- Follow the relevant [WAI-ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/)
  pattern rather than inventing an interaction model.
- Be fully operable by keyboard alone, with a visible focus indicator on every
  interactive element.
- Trap focus inside overlays and **restore focus to the trigger** when they
  close (use the helpers in `a11y.ts`).
- Announce meaningful state changes through the shared `aria-live` region.
- Respect `prefers-reduced-motion` *behaviorally* — the state change must still
  complete immediately, not merely skip a CSS transition.
- Never use color as the only carrier of meaning. Charts must expose their data
  as a semantic `<table>` as well as a canvas.
- Provide text alternatives: `alt` for images, caption support for video.

If you are unsure how a pattern should behave, cite the APG section in your pull
request and we will work it out there.

---

## Coding conventions

- **TypeScript, `strict: true`**, plus `noUncheckedIndexedAccess` and
  `noImplicitOverride`. New code must typecheck with no `@ts-ignore`; a narrowly
  scoped `@ts-expect-error` with a comment explaining why is acceptable in
  test-only code.
- **No runtime dependencies in `@matiq/core`.** Adding one needs a strong
  justification in the pull request. React and Vue are `peerDependencies` in
  their wrappers, never bundled.
- **ESM only.** No CommonJS output.
- **Comments explain *why*, not *what*.** Match the density and tone of the
  surrounding code.
- **Naming:** custom elements are `matiq-<kebab-case>`; exported classes are
  `Matiq<PascalCase>`; CSS custom properties are `--matiq-<kebab-case>`.
- **Formatting:** match the existing file. There is no enforced formatter, so
  keep diffs focused — do not reformat code you did not otherwise change.

---

## Pull request expectations

Before opening a pull request:

```bash
npm run verify     # build, typecheck, tests
npm run smoke      # if you touched rendering, focus or keyboard behavior
```

In the pull request itself:

- **Keep it focused.** One logical change per PR. Unrelated refactors and
  reformatting make review much harder.
- **Explain the *why*.** What problem does this solve, and what alternatives did
  you weigh?
- **Cover behavior changes with a test.** Bug fixes should come with a
  regression test that fails before the fix.
- **Call out breaking changes explicitly** — any change to an attribute,
  property, event name or event payload is breaking.
- **Note accessibility impact**, including which keyboard interactions you
  verified manually.
- **Update the docs** in `docs/` and the README table when the public API
  changes, and add a `CHANGELOG.md` entry under `Unreleased`.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/)
(`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`). This is a convention,
not an automated gate.

All contributions are made under the project's [MIT License](./LICENSE), and all
participants are expected to follow the [Code of Conduct](./CODE_OF_CONDUCT.md).
