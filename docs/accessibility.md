# Accessibility

Matiq is developed with **WCAG 2.1 AA and WAI-ARIA Authoring Practices (APG)
guidance in mind**.

To be precise about what that means and does not mean:

- The components follow published APG patterns rather than inventing their own
  interaction models.
- Keyboard operability, focus trapping and focus restoration are covered by
  automated tests, including tests that run in a real browser where focus
  actually behaves like focus.
- **No formal WCAG audit or certification has been performed**, and no
  conformance claim is made.
- Accessibility is a property of a whole page, not of a component in isolation.
  A well-built component can still be used in an inaccessible way — heading
  order, page landmarks, color contrast of your surrounding theme, and form
  labeling remain your responsibility.

If you find an accessibility defect, please
[open an issue](https://github.com/mattina-dev/matiq/issues) — these are treated
as bugs, not enhancements.

## Principles

**Behavior in the core.** Because the React and Vue packages contain no logic,
an accessibility fix cannot land in one framework and miss the other. There is
one focus trap, one live region, one keyboard model.

**Follow the APG, don't invent.** Where a pattern exists in the
[ARIA Authoring Practices Guide](https://www.w3.org/WAI/ARIA/apg/), the component
implements that pattern.

**Keyboard is not an afterthought.** Every action reachable by mouse or touch is
reachable by keyboard. Touch gestures are always *additional* shortcuts, never
the only route to a capability.

**Never rely on color alone.** Charts use direct labels and expose their data as
a semantic table; state is never communicated by hue alone.

**Reduced motion is behavioral.** See [Reduced motion](#reduced-motion) below.

## Shared primitives

All of these live in `packages/core/src/a11y.ts` and are used by every component
that needs them.

### Focus trapping

`trapFocus(root)` cycles `Tab` and `Shift+Tab` within a root — typically a shadow
root or an overlay container — and returns a handle with `release()`. It
recomputes the focusable set on every keypress rather than caching it, so
elements that appear or disappear while the overlay is open are handled
correctly, and it filters out elements that are not actually rendered.

### Focus restoration

`rememberFocus()` captures the currently focused element and returns a function
that restores focus to it. Every overlay in Matiq calls this on open and invokes
the result on close, so dismissing a lightbox or a calendar panel returns you to
the control that opened it rather than dropping you at the top of the document.

This is covered by a regression test — it was broken once
(`components/image-viewer.test.ts`), and both a unit test and a real-browser
smoke check now guard it.

### Announcements

`announce(message)` writes to a **single** shared `aria-live="polite"` region for
the entire library, rather than one region per component instance. Multiple live
regions on a page compete and produce unpredictable screen-reader output; one
shared, polite region does not interrupt the user and queues cleanly.

## Reduced motion

`prefers-reduced-motion: reduce` is respected **behaviorally**, not cosmetically.
When it is set, animation durations collapse to 1ms, so the state change still
runs to completion — immediately.

This distinction matters. A common bug is to disable a CSS transition under
reduced motion while JavaScript still awaits its completion event. The animation
never fires, the promise never resolves, and the component appears frozen — a
worse experience than the animation it was meant to spare the user. Matiq keeps
the same code path and shortens the duration, so nothing can hang.

The preference is also tracked live: `animation.ts` subscribes to the media
query, so toggling the OS setting takes effect without a reload.

## Keyboard reference

### `<matiq-date-picker>`

Pattern: [APG date picker dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).

| Key | Action |
|---|---|
| `ArrowDown` (on input) | Open the calendar panel |
| `ArrowLeft` / `ArrowRight` | Previous / next day |
| `ArrowUp` / `ArrowDown` | Previous / next week |
| `Home` / `End` | First / last day of the week |
| `PageUp` / `PageDown` | Previous / next month |
| `Shift` + `PageUp` / `PageDown` | Previous / next year |
| `Enter` or `Space` | Select the focused day |
| `Escape` | Close the panel |

ARIA: `aria-haspopup`, `aria-expanded`, `aria-current="date"`, `aria-selected`.
Month and year changes are announced through the shared live region.

**Right-to-left is handled correctly.** Arrow-key direction is derived from the
element's *resolved* text direction (`getComputedStyle(this).direction`), not
assumed to be left-to-right, so `ArrowRight` moves in the visually expected
direction under `dir="rtl"`.

### `<matiq-video-player>`

| Key | Action |
|---|---|
| `Space` or `K` | Play / pause |
| `ArrowLeft` / `ArrowRight` | Seek −5s / +5s |
| `ArrowUp` / `ArrowDown` | Volume up / down |
| `M` | Toggle mute |
| `F` | Toggle fullscreen |
| `C` | Toggle captions |

Every control is also individually focusable and operable. Captions are supplied
as a WebVTT track via the `captions` attribute with a `captions-lang`, and are
toggleable both by keyboard and by control — a caption track is the primary
accommodation for deaf and hard-of-hearing users, so it is a first-class
attribute rather than a slot you have to wire yourself.

Touch gestures (double-tap left/right to seek, vertical swipe for volume) are
additive shortcuts only.

### `<matiq-image-viewer>`

| Key | Context | Action |
|---|---|---|
| `Tab` / `Shift+Tab` | Anywhere | Move between thumbnails, main image and controls |
| `Enter` or `Space` | Main image | Open the lightbox |
| `ArrowLeft` / `ArrowRight` | Lightbox | Previous / next image |
| `Escape` | Lightbox | Close, **restoring focus to the trigger** |
| `Tab` / `Shift+Tab` | Lightbox | Cycles within the lightbox (trapped) |

Alt text and captions are carried on each `ImageItem` and applied to the
thumbnail, the main image and the lightbox image. Supply meaningful `alt` text
for informative images; pass an empty string for purely decorative ones.

### `<matiq-bar-chart>` and `<matiq-pie-chart>`

Canvas is opaque to assistive technology, so neither chart treats the canvas as
the only representation of its data:

- The `<canvas>` carries `role="img"` and an `aria-label` derived from the
  chart's `title`.
- A **"Show data table"** button reveals the same values as a semantic
  `<table>` with a `<caption>` and `<th scope="row">` headers. The table is
  present in the DOM at all times and merely visually hidden, so screen readers
  and find-in-page reach it whether or not it has been toggled visible.
- The pie chart's table includes the computed percentage for each slice, so that
  information is not conveyed by arc angle alone.
- The bar chart's value axis **always starts at zero**, because a truncated axis
  misrepresents proportion — a correctness issue as much as an accessibility one.
- Direct labels are drawn alongside the marks, so the chart is readable without
  distinguishing the palette colors.

The chart palette lives in separate tokens (`--matiq-chart-1` … `--matiq-chart-8`)
so you can substitute a palette that meets your contrast requirements without
touching semantic UI colors.

## What you are still responsible for

- **Labeling.** Give the video player an accessible name (`title` prop / an
  `aria-label`) describing the content. Provide real `alt` text for images.
- **Contrast of your theme.** Matiq's default tokens aim for AA contrast, but if
  you override `--matiq-*` colors, verify the result.
- **Page structure.** Headings, landmarks and reading order around the
  components are yours.
- **Captions and transcripts.** Matiq renders a caption track; it cannot author
  one.
- **Testing with real assistive technology.** Automated checks catch a fraction
  of accessibility defects. Test with a screen reader.
