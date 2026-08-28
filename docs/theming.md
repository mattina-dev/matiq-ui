# Theming

Every color, font, radius, shadow, focus ring, duration and z-index in Matiq is a
CSS custom property prefixed `--matiq-*`, defined in
[`packages/core/src/tokens.css`](../packages/core/src/tokens.css).

Custom properties inherit **through** Shadow DOM boundaries. That is what makes
components with encapsulated styles themable: you set a token on any ancestor —
`:root` is typical — and every Matiq component below it picks it up.

```html
<link rel="stylesheet" href="node_modules/@matiq/core/tokens.css" />
<style>
  :root {
    --matiq-accent: #B87F1E;
    --matiq-radius-lg: 16px;
  }
</style>
```

Loading `tokens.css` is **optional**. Each component declares a fallback for
every token it reads, so components render correctly with no stylesheet at all.
Load it when you want the full documented palette in one place, or to build on
top of it.

## Token reference

### Color

| Token | Purpose |
|---|---|
| `--matiq-bg` | Page/base background |
| `--matiq-surface` | Raised surfaces: panels, popovers, thumbnails |
| `--matiq-ink` | Primary text |
| `--matiq-ink-muted` | Secondary text, captions, axis labels |
| `--matiq-line` | Borders and dividers |
| `--matiq-accent` | Interactive accent: selection, focus, active state |
| `--matiq-accent-ink` | Text drawn on top of the accent color |
| `--matiq-today-ring` | The "today" indicator in the calendar |
| `--matiq-danger` | Error and warning text |

### Charts

| Token | Purpose |
|---|---|
| `--matiq-chart-1` … `--matiq-chart-8` | Categorical series palette |

Chart colors are deliberately **separate from semantic UI colors**. A palette
that works for a pie chart is not the same set of constraints as a palette for
buttons and borders, and you should be able to change one without disturbing the
other. Individual data points can also override their color per-datum via
`ChartDatum.color`.

### Shape, depth and typography

| Token | Purpose |
|---|---|
| `--matiq-radius-sm` / `-md` / `-lg` | Corner radii |
| `--matiq-shadow-sm` / `-lg` | Elevation |
| `--matiq-focus-ring` / `--matiq-focus-color` | Focus indicator |
| `--matiq-font` | UI font stack |
| `--matiq-font-mono` | Monospace stack (numeric/tabular contexts) |

### Motion and layering

| Token | Purpose |
|---|---|
| `--matiq-duration-fast` / `-base` / `-slow` | 120ms / 180ms / 250ms |
| `--matiq-easing-standard` | Default easing curve |
| `--matiq-z-popover` | Calendar panel and similar popovers (40) |
| `--matiq-z-overlay` | Lightbox and fullscreen overlays (100) |

Under `prefers-reduced-motion: reduce`, `tokens.css` sets all three duration
tokens to `1ms`. The JavaScript animation system applies the same rule
independently, so motion is reduced whether or not you load the stylesheet.

## Dark mode: three states, not two

A two-state light/dark toggle cannot express "follow my operating system", which
is what most users actually want. Matiq models three:

| State | How it works |
|---|---|
| **System** (default) | No attribute set; `@media (prefers-color-scheme: dark)` decides |
| **Explicit dark** | `<html data-matiq-theme="dark">` |
| **Explicit light** | `<html data-matiq-theme="light">` |

The dark media query is scoped as `:root:not([data-matiq-theme='light'])`, so an
explicit light choice wins over a dark OS preference — the toggle works in both
directions rather than only being able to force dark.

```js
// Light / Dark / System toggle
function setTheme(mode) {
  if (mode === 'system') document.documentElement.removeAttribute('data-matiq-theme');
  else document.documentElement.setAttribute('data-matiq-theme', mode);
}
```

The [demo](../apps/demo/) implements exactly this pattern, including persisting
the choice, and is worth reading as a reference.

If you define your own tokens alongside Matiq's, mirror the same structure — the
complete palette on bare `:root`, overrides in both the media query and the
`[data-matiq-theme="dark"]` selector — so both paths stay in sync.

## Per-instance theming

Tokens are ordinary CSS custom properties, so they cascade. Scope them to theme
one region or one component differently:

```css
.marketing-section {
  --matiq-accent: #8B2635;
  --matiq-radius-lg: 20px;
}
```

```html
<matiq-bar-chart style="--matiq-chart-1: #2C5AA0; --matiq-chart-2: #B87F1E;"></matiq-bar-chart>
```

## What is not themable

Matiq deliberately does **not** expose its internal DOM structure for styling.
There is no supported way to write a selector against the elements inside a
component's shadow root, and internal class names may change in any release.

Inside each component's shadow styles you will also see private aliases such as
`--mn-ink: var(--matiq-ink, #16202B)`. These exist so a component reads each
public token once, with its fallback, and then uses a short name throughout its
rules. **They are implementation details and may be renamed at any time** — theme
through the `--matiq-*` tokens only.

This constraint is the point, not an oversight: it is what allows the internals
to be fixed and improved without breaking your stylesheets. If a token you need
is missing, that is worth
[an issue](https://github.com/mattina-dev/matiq/issues) — the token set is meant
to grow.
