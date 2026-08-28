# Bar chart

`<matiq-bar-chart>` · `BarChart` (React, Vue)

## Purpose

A canvas-rendered bar chart for comparing values across categories, with a
zero-based axis, optional sorting and highlighting, and an always-present
semantic data table for assistive technology.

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

<matiq-bar-chart id="sales" title="Weekly sales (units)" sort="desc">
</matiq-bar-chart>

<script type="module">
  const chart = document.querySelector('#sales');

  // `data` is an array, so it is assigned as a property.
  chart.data = [
    { label: 'Mon', value: 61 },
    { label: 'Tue', value: 74 },
    { label: 'Wed', value: 88 },
    { label: 'Thu', value: 132 },
    { label: 'Fri', value: 149 },
  ];
</script>
```

### React

```tsx
import { useMemo } from 'react';
import { BarChart } from '@matiq/react';
import type { ChartDatum } from '@matiq/core';

export function SalesChart() {
  const data = useMemo<ChartDatum[]>(() => [
    { label: 'Mon', value: 61 },
    { label: 'Tue', value: 74 },
    { label: 'Wed', value: 88 },
    { label: 'Thu', value: 132 },
    { label: 'Fri', value: 149 },
  ], []);

  return (
    <BarChart
      title="Weekly sales (units)"
      data={data}
      sort="desc"
      highlight="Fri"
      orientation="vertical"
    />
  );
}
```

> Memoize `data` with `useMemo`. A new array identity every render reassigns the
> property and restarts the entrance animation.

### Vue 3

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { BarChart } from '@matiq/vue';
import type { ChartDatum } from '@matiq/core';

const data = ref<ChartDatum[]>([
  { label: 'Mon', value: 61 },
  { label: 'Tue', value: 74 },
  { label: 'Wed', value: 88 },
]);
</script>

<template>
  <BarChart
    title="Weekly sales (units)"
    :data="data"
    sort="desc"
    highlight="Wed"
  />
</template>
```

## Properties

| Attribute | Property | Type | Default | Description |
|---|---|---|---|---|
| `data` | `data` | `ChartDatum[]` | `[]` | The values to plot |
| `title` | — | `string` | — | Chart title; also the canvas `aria-label` and table caption |
| `orientation` | — | `'vertical' \| 'horizontal'` | `'vertical'` | Bar direction |
| `sort` | — | `'none' \| 'asc' \| 'desc'` | `'none'` | Sort order applied before rendering |
| `highlight` | — | `string` | — | Label of the bar to emphasize |

### `ChartDatum`

```ts
interface ChartDatum {
  label: string;
  value: number;
  color?: string;  // CSS color, overrides the palette for this bar
}
```

Assign `data` as a **property** (`el.data = [...]`). Assigning it does sync back
to the attribute as JSON — the property and attribute stay consistent in both
directions, which was broken once and is now covered by
`property-attribute-sync.test.ts`.

Prefer `orientation="horizontal"` when labels are long; horizontal bars give
category names room to be read without rotation.

## Events

The bar chart does not emit custom events. It shows a tooltip on hover and focus
internally; if you need interaction callbacks, please
[open an issue](https://github.com/mattina-dev/matiq/issues) describing the use
case.

## Accessibility

Canvas content is opaque to assistive technology, so the canvas is never the only
representation of the data:

- The `<canvas>` carries `role="img"` and an `aria-label` from `title` (falling
  back to a localized default).
- A **"Show data table"** button reveals the same values as a semantic `<table>`
  with a `<caption>` and `<th scope="row">` row headers. The table is **always in
  the DOM**, merely visually hidden until toggled, so screen readers and
  find-in-page reach it regardless.
- **The value axis always starts at zero.** A truncated axis exaggerates
  differences and misrepresents proportion; this is a correctness property as
  much as an accessibility one, and it is not configurable.
- Bars are directly labeled, so the chart is readable without distinguishing
  palette colors.
- The `highlight` emphasis is not conveyed by color alone.

Give every chart a `title`. Without one it falls back to a generic label like
"Bar chart", which tells a screen-reader user nothing about the data.

## Responsive behavior

The chart observes its own size with a `ResizeObserver` and redraws when the
container changes, so it adapts to layout changes and window resizes without any
work on your part. Canvas rendering is **device-pixel-ratio aware**, so the chart
stays sharp on high-density displays rather than looking soft.

Size it with ordinary CSS on the element:

```css
matiq-bar-chart { width: 100%; }
```

## Animation

Bars animate in from the zero baseline on first render and when the data changes,
using a `requestAnimationFrame` loop rather than the Web Animations API — the
canvas must be redrawn every frame, so there is no DOM property to animate. The
duration and easing still come from the shared `DURATION`/`EASING` constants in
`animation.ts`, so the motion matches the rest of the library.

Under `prefers-reduced-motion: reduce` the chart draws immediately at its final
state; no animation loop is started at all.

## Theming

Series colors come from `--matiq-chart-1` through `--matiq-chart-8`, cycling if
there are more bars than palette entries. Override them globally or per instance:

```html
<matiq-bar-chart style="--matiq-chart-1: #2C5AA0;"></matiq-bar-chart>
```

Individual bars can override the palette with `ChartDatum.color`. See
[theming](../theming.md).
