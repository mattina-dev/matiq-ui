# Pie chart

`<matiq-pie-chart>` · `PieChart` (React, Vue)

## Purpose

A canvas-rendered pie or donut chart for showing composition — parts of a whole.
It caps the number of slices, merging the remainder into "Other", and warns when
the data is unsuited to a pie chart at all.

**Use a pie chart only for part-of-a-whole relationships.** For comparing
near-equal values, or for anything over time, a [bar chart](./bar-chart.md) is
easier to read — humans compare lengths far more accurately than angles.

## Installation

```bash
npm install @matiq/core     # Web Components
npm install @matiq/react    # React
npm install @matiq/vue      # Vue 3
```

## Basic usage

### Web Component

```html
<script type="module">
  import '@matiq/core';
</script>

<matiq-pie-chart id="browsers" title="Browser share of visits" donut max-slices="6">
</matiq-pie-chart>

<script type="module">
  const chart = document.querySelector('#browsers');

  chart.data = [
    { label: 'Chrome', value: 64 },
    { label: 'Safari', value: 18 },
    { label: 'Firefox', value: 6 },
    { label: 'Edge', value: 5 },
    { label: 'Opera', value: 2 },
  ];
</script>
```

### React

```tsx
import { useMemo } from 'react';
import { PieChart } from '@matiq/react';
import type { ChartDatum } from '@matiq/core';

export function BrowserShare() {
  const data = useMemo<ChartDatum[]>(() => [
    { label: 'Chrome', value: 64 },
    { label: 'Safari', value: 18 },
    { label: 'Firefox', value: 6 },
    { label: 'Edge', value: 5 },
    { label: 'Opera', value: 2 },
  ], []);

  return (
    <PieChart
      title="Browser share of visits"
      data={data}
      donut
      maxSlices={6}
    />
  );
}
```

### Vue 3

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { PieChart } from '@matiq/vue';
import type { ChartDatum } from '@matiq/core';

const data = ref<ChartDatum[]>([
  { label: 'Chrome', value: 64 },
  { label: 'Safari', value: 18 },
  { label: 'Firefox', value: 6 },
]);
</script>

<template>
  <PieChart
    title="Browser share of visits"
    :data="data"
    donut
    :max-slices="6"
  />
</template>
```

## Properties

| Attribute | Property | Type | Default | Description |
|---|---|---|---|---|
| `data` | `data` | `ChartDatum[]` | `[]` | The values to plot |
| `title` | — | `string` | — | Chart title; also the canvas `aria-label` and table caption |
| `donut` | — | boolean attribute | absent | Donut mode with a center total |
| `max-slices` | — | `number` | `6` | Slice cap before merging into "Other" |

In React the prop is `maxSlices`; in Vue, `:max-slices`.

### `ChartDatum`

```ts
interface ChartDatum {
  label: string;
  value: number;
  color?: string;  // CSS color, overrides the palette for this slice
}
```

## Slice capping

Pie charts become unreadable past a handful of slices, so the component enforces
a limit rather than rendering an unreadable chart:

- If the data has **more than `max-slices` entries**, the largest
  `max-slices - 1` are kept and the rest are summed into a single **"Other"**
  slice.
- If the data has **more than `max-slices + 3` entries**, a visible warning is
  also shown, suggesting a bar chart instead.

The `data` property reflects the **merged** result, so reading `el.data` back
returns what is actually rendered, not what you assigned.

The "Other" label is localizable, along with the warning text, via
`configureMatiq()` — see [i18n](../i18n.md).

## Donut mode

With the `donut` attribute the chart renders as a ring with the **total** of all
values in the center — useful when the absolute total matters as much as the
breakdown. The center label ("Total") is localizable.

## Rendering rules

- Slices are sorted **descending** and start at **12 o'clock**, so the largest
  category is immediately identifiable and comparisons start from a consistent
  reference point.
- The legend shows each label with its computed percentage.
- Hovering or focusing a legend entry highlights the corresponding slice, and
  vice versa.

## Events

The pie chart does not emit custom events. If you need selection callbacks,
please [open an issue](https://github.com/mattina-dev/matiq/issues).

## Accessibility

- The `<canvas>` carries `role="img"` and an `aria-label` derived from `title`.
- A **"Show data table"** button reveals a semantic `<table>` with a `<caption>`,
  `<th scope="row">` headers, and a column for each slice's **computed
  percentage** — so proportion is available as text and is never conveyed by arc
  angle alone. The table is always in the DOM, merely visually hidden until
  toggled.
- Legend entries are labeled with text, not color swatches alone.
- The too-many-slices warning is rendered as visible text.

Give every chart a `title`; without one it falls back to a generic label.

## Responsive behavior

The chart observes its own size with a `ResizeObserver` and redraws on change,
and rendering is device-pixel-ratio aware so it stays sharp on high-density
displays. The legend sits beside the chart on wide containers and wraps below it
on narrow ones.

## Animation

Slices sweep in on first render and when the data changes, using a
`requestAnimationFrame` loop — the canvas is redrawn each frame, so there is no
DOM property for the Web Animations API to animate. Duration and easing come
from the shared constants in `animation.ts`.

Under `prefers-reduced-motion: reduce` the chart draws immediately at its final
state and no animation loop runs.

## Theming

Slice colors come from `--matiq-chart-1` through `--matiq-chart-8`, cycling if
needed, and individual slices can override the palette with `ChartDatum.color`.
The warning uses `--matiq-danger`. See [theming](../theming.md).
