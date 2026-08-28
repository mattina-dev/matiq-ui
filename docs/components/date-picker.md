# Date picker / range picker

`<matiq-date-picker>` · `DatePicker` (React, Vue)

## Purpose

A date and date-range input supporting both the **Jalaali (Persian solar)** and
**Gregorian** calendars, with direct text entry, configurable disabled dates,
range presets, and the complete
[APG date picker dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
keyboard model.

Values are **always Gregorian ISO 8601** (`YYYY-MM-DD`) regardless of the
calendar displayed, so your application never has to reason about calendar
systems.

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

<matiq-date-picker id="picker" calendar="gregorian" placeholder="Pick a date">
</matiq-date-picker>

<script type="module">
  const picker = document.querySelector('#picker');

  // Complex values are assigned as properties, not attributes.
  picker.disabledDates = { weekdays: [0, 6] }; // disable weekends

  picker.addEventListener('change', (e) => {
    console.log(e.detail.value);    // "2026-08-28"
    console.log(e.detail.calendar); // "gregorian"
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
      min="2026-01-01"
      max="2026-12-31"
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

function onChange(detail: { value: DateRangeValue; calendar: string }) {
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

## Properties

| Attribute | Property | Type | Default | Description |
|---|---|---|---|---|
| `value` | `value` | `ISODate \| null` | `null` | Selected date, Gregorian ISO `YYYY-MM-DD` |
| — | `rangeValue` | `DateRangeValue` | `{ start: null, end: null }` | Selected range; range mode only |
| `calendar` | — | `'gregorian' \| 'jalali'` | `'jalali'` | Calendar system displayed |
| `range` | — | boolean attribute | absent | Enables range mode (two months side by side) |
| `min` | — | `ISODate` | — | Earliest selectable date |
| `max` | — | `ISODate` | — | Latest selectable date |
| `placeholder` | — | `string` | — | Text input placeholder |
| — | `disabledDates` | `DisabledDateConfig \| null` | `null` | Disabled-date rules |
| — | `presets` | `DatePreset[]` | `[]` | Quick-range buttons; range mode only |

`rangeValue`, `disabledDates` and `presets` are **properties only** — they hold
objects and functions, so there is no attribute equivalent.

### `DisabledDateConfig`

```ts
interface DisabledDateConfig {
  dates?: ISODate[];              // specific dates
  weekdays?: number[];            // 0 = Sunday … 6 = Saturday
  min?: ISODate;                  // disable everything before
  max?: ISODate;                  // disable everything after
  predicate?: (iso: ISODate) => boolean;  // arbitrary rule
}
```

Rules combine: a date is disabled if **any** rule matches.

```js
picker.disabledDates = {
  weekdays: [0, 6],
  dates: ['2026-12-25', '2026-01-01'],
  predicate: (iso) => bookedDates.has(iso),
};
```

### `DatePreset`

```ts
interface DatePreset {
  label: string;
  getRange: () => DateRangeValue;  // evaluated when clicked
}
```

`getRange` is called at click time, not at configuration time, so presets like
"Last 7 days" stay correct in a long-lived page.

`@matiq/core` exports `defaultPresets()`, which returns Today, Yesterday, Last 7
days, Last 30 days and This month, built from the current `configureMatiq()`
messages:

```js
import { defaultPresets } from '@matiq/core';
picker.presets = defaultPresets();
```

## Events

### `change`

Fired when a date or a complete range is selected.

```ts
// Single mode
detail: { value: ISODate; calendar: CalendarSystem }

// Range mode — fired when both ends are set
detail: { value: { start: ISODate; end: ISODate }; calendar: CalendarSystem }
```

The event is `bubbles: true, composed: true`, so it crosses the shadow boundary
and can be listened for on an ancestor.

## Utilities

`@matiq/core` also exports the date logic directly, if you need the same rules
outside the component:

| Export | Description |
|---|---|
| `isDateDisabled(iso, config)` | Whether a date matches a `DisabledDateConfig` |
| `defaultPresets()` | The built-in range presets |
| `jalali` | Gregorian ↔ Jalaali conversion namespace |
| `dateMath` | Calendar arithmetic helpers |

## Keyboard interactions

| Key | Action |
|---|---|
| `ArrowDown` (on the input) | Open the calendar panel |
| `ArrowLeft` / `ArrowRight` | Previous / next day |
| `ArrowUp` / `ArrowDown` | Previous / next week |
| `Home` / `End` | First / last day of the current week |
| `PageUp` / `PageDown` | Previous / next month |
| `Shift` + `PageUp` / `PageDown` | Previous / next year |
| `Enter` or `Space` | Select the focused day |
| `Escape` | Close the panel |

Dates can also be typed directly into the input.

## Accessibility

- Implements the APG date picker dialog pattern: `aria-haspopup`,
  `aria-expanded`, `aria-current="date"`, `aria-selected`.
- Month and year changes are announced through the shared `aria-live="polite"`
  region.
- Disabled dates are conveyed to assistive technology, not only styled.
- **RTL-correct:** arrow direction is derived from the resolved text direction
  (`getComputedStyle(this).direction`), so `ArrowRight` moves in the visually
  expected direction under `dir="rtl"`.
- After a selection the panel closes and focus returns to the input — without
  re-opening the panel, a bug that is now covered by a regression test
  (`date-picker.test.ts`).

## Responsive behavior

Below 640px the two-month range layout stacks vertically instead of sitting side
by side, and the panel width is constrained to `min(94vw, 300px)` so it never
overflows a phone viewport.

## Animation

The panel opens with a scale-and-fade entrance and closes with the matching exit,
using the shared `base` duration (180ms) and standard easing from
`animation.ts`. Under `prefers-reduced-motion: reduce` the duration collapses to
1ms, so the panel appears and disappears instantly while all state transitions
still complete normally.

## Notes

- The default calendar is `jalali`. Set `calendar="gregorian"` explicitly if that
  is what you want.
- `min`/`max` on the element and `min`/`max` inside `disabledDates` both work;
  the attributes are the simpler path for a plain bounded range.
- To display Jalaali month names in Persian script rather than transliteration,
  override `datePicker.jalaliMonths` via `configureMatiq()` — see
  [i18n](../i18n.md).
