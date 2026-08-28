# Architecture

Matiq has one organizing idea: **behavior is implemented exactly once**, as a
Web Component, and every framework integration is a translation layer over that
same component.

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

## The core

`@matiq/core` contains the five components as Custom Elements with Shadow DOM,
plus the shared systems they are built from. It has **no runtime dependencies**
and no knowledge of any framework.

### What lives in the core, and why

**Interaction logic.** Every keyboard handler, pointer gesture and interaction
rule. The date picker's arrow-key grid navigation, the video player's shortcut
keys, the gallery's wheel-zoom and drag-to-pan are all element-level code.

**Accessibility.** ARIA attributes and roles are set by the element itself, so
they cannot be forgotten by a consumer. `a11y.ts` provides the three primitives
every overlay needs:

| Helper | Purpose |
|---|---|
| `trapFocus(root)` | Cycles `Tab`/`Shift+Tab` within a root; returns `{ release() }` |
| `rememberFocus()` | Captures the active element; returns a restore function |
| `announce(message)` | Writes to one shared `aria-live="polite"` region |

There is a single live region for the whole library, not one per component
instance, so announcements do not compete with each other.

**State.** State lives on the element instance, which has a useful consequence:
it is framework-independent and survives re-renders of whatever framework
mounted it. The video player, for example, exposes an explicit `PlaybackState`
union of eight values rather than a scattering of booleans, and mirrors it to a
`data-state` attribute so CSS and `MutationObserver` can both react to it.

**Animation.** `animation.ts` owns three durations (`fast` 120ms, `base` 180ms,
`slow` 250ms), three easing curves, and reduced-motion handling. Components call
helpers like `fadeIn`, `scaleFadeIn` and `slideIn` rather than writing their own
keyframes, so motion is consistent and adjustable in one place.

**Text.** `i18n.ts` holds every user-facing string — labels, `aria-label`s, table
captions, warnings — with English defaults. Components read from `getMessages()`
at render time, so `configureMatiq()` affects elements already on the page.

**Design tokens.** `tokens.css` defines the public theming API as `--matiq-*`
custom properties. Custom properties inherit through Shadow DOM boundaries,
which is what makes a component with encapsulated styles themable at all.

### Internal style aliases

Inside each component's shadow styles you will see private aliases:

```css
:host {
  --mn-ink: var(--matiq-ink, #16202B);
  --mn-line: var(--matiq-line, #D6DBDA);
}
```

These are **implementation details, not public API**. They exist so each
component reads a public token once, with its fallback, and then uses the short
name throughout its rules. Theme Matiq through the `--matiq-*` tokens; the
`--mn-*` names may be renamed at any time.

## The integration layers

`@matiq/react` and `@matiq/vue` do exactly two things.

**1. Map props onto the element.** Primitives become attributes; arrays, objects
and functions become JavaScript properties. Both packages share the same small
`setAttr` helper for this, which also handles the boolean-attribute convention
(`true` → empty attribute, `false`/`null`/`undefined` → attribute removed).

**2. Re-expose events.** The element's native `CustomEvent`s become an
`onChange` callback prop in React, and an `emit` in Vue. The `detail` payload is
passed through unchanged.

React adds `forwardRef` + `useImperativeHandle` so consumers can get a typed ref
to the underlying element; Vue exposes the element through `expose({ el })`.

That is the entire surface. `packages/react/src/index.ts` is about 210 lines and
`packages/vue/src/index.ts` about 160, most of it type declarations. **If either
file grows an interaction handler, a keyboard listener, an ARIA attribute or an
animation, that is a bug** — the logic belongs in the core.

## Why duplication is the thing being avoided

The alternative architecture — a React component library and a Vue component
library sharing nothing but a design spec — fails in a specific, predictable way:

- A keyboard fix lands in one implementation. Months later the other still has
  the bug, because nothing forced the fix to propagate.
- An ARIA correction is applied once and forgotten in the other.
- Animation timings drift apart, so the two products feel subtly different.
- Each new component costs two implementations, two test suites, two reviews.

None of these are hypothetical; they are the normal outcome of having two places
where behavior can live. Matiq has one. A fix to the focus trap is simultaneously
a fix for React consumers, Vue consumers, and everyone using the element
directly, because there is only one focus trap.

The cost of this choice is honest to state: Shadow DOM means styling is
encapsulated, so you theme through tokens rather than arbitrary descendant
selectors, and server-side rendering of shadow content requires declarative
Shadow DOM. In exchange, upgrades do not break your CSS, and the component works
in environments the library authors never anticipated.

## Repository layout

```
packages/
├── core/                          @matiq/core
│   └── src/
│       ├── components/            the five Custom Elements
│       │   ├── date-picker.ts
│       │   ├── video-player.ts
│       │   ├── image-viewer.ts
│       │   ├── bar-chart.ts
│       │   └── pie-chart.ts
│       ├── utils/
│       │   ├── jalali.ts          Gregorian ↔ Jalaali conversion (pure)
│       │   ├── date-math.ts       calendar arithmetic
│       │   ├── disabled-dates.ts  disabled-date rules, range presets
│       │   └── canvas-utils.ts    DPR-aware sizing, number formatting, palette
│       ├── a11y.ts                focus trap, focus restore, announcer
│       ├── animation.ts           durations, easings, reduced motion
│       ├── i18n.ts                all user-facing strings
│       ├── tokens.css             public theming API
│       ├── types.ts               shared domain types
│       └── index.ts               exports + HTMLElementTagNameMap augmentation
├── react/                         @matiq/react
└── vue/                           @matiq/vue
apps/demo/                         framework-free showcase
scripts/smoke.mjs                  Playwright browser smoke test
test/setup.ts                      jsdom polyfills (test-only)
```

## Build and module format

Each package is built with [tsup](https://tsup.egoist.dev/) (esbuild) and emits
**ESM only**, with sourcemaps and `.d.ts` declarations generated by `tsc`. There
is no CommonJS output: every current bundler and Node.js ≥18 handle ESM
natively, and a second format would add size and complexity for no practical
gain.

`@matiq/core` declares `sideEffects` for its entry, because importing it
registers the custom elements via `customElements.define`. Without that
declaration, bundlers would tree-shake away an import whose entire purpose is a
side effect. Unused *named* exports are still eliminable.

**Build ordering matters during development.** The wrappers import `@matiq/core`
by package name and resolve it through its `exports` map, which points at
`packages/core/dist`. On a fresh clone that directory does not exist yet, so
typechecking and testing the wrappers requires `npm run build` to have run at
least once. `npm run verify` does build, typecheck and test in the correct order.
