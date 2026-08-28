# Matiq documentation

- **[Architecture](./architecture.md)** — how the core and the integration layers
  fit together, and why behavior is never duplicated.
- **[Accessibility](./accessibility.md)** — the approach, what is implemented,
  and per-component keyboard reference.
- **[Theming](./theming.md)** — design tokens, dark mode, chart palettes.
- **[Internationalization](./i18n.md)** — `configureMatiq()`, locales, calendars.

## Components

| Component | Element |
|---|---|
| [Date picker / range picker](./components/date-picker.md) | `<matiq-date-picker>` |
| [Video player](./components/video-player.md) | `<matiq-video-player>` |
| [Image viewer / gallery](./components/image-viewer.md) | `<matiq-image-viewer>` |
| [Bar chart](./components/bar-chart.md) | `<matiq-bar-chart>` |
| [Pie chart](./components/pie-chart.md) | `<matiq-pie-chart>` |

## Conventions used throughout these docs

**Attribute vs. property.** Primitive values (strings, booleans, numbers) can be
set as HTML attributes or as JavaScript properties. Complex values (arrays,
objects, functions) must be assigned as JavaScript properties:

```js
el.data = [{ label: 'Q1', value: 120 }];   // correct
el.setAttribute('data', '...');            // works, but you are serializing by hand
```

The React and Vue wrappers handle this distinction automatically — pass
everything as a prop.

**Events** are native `CustomEvent`s with `bubbles: true` and `composed: true`,
so they cross the shadow boundary and can be listened for on an ancestor. The
payload is always on `event.detail`.
