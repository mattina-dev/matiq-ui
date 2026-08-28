# Video player

`<matiq-video-player>` · `VideoPlayer` (React, Vue)

## Purpose

A custom video player built over the native `<video>` element, with an explicit
playback state machine, keyboard shortcuts, caption support, picture-in-picture,
fullscreen, touch gestures, and a pluggable scrub-preview thumbnail hook.

The state machine is the distinguishing feature: rather than a scattering of
booleans, playback is modeled as one of eight explicit states, mirrored onto a
`data-state` attribute so both CSS and `MutationObserver` can react to it.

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

<matiq-video-player
  id="player"
  src="/media/intro.mp4"
  poster="/media/intro-poster.jpg"
  captions="/media/intro.en.vtt"
  captions-lang="en"
  aria-label="Product introduction">
</matiq-video-player>

<script type="module">
  const player = document.querySelector('#player');

  // Scrub-preview thumbnails, sourced however you like.
  player.getPreviewThumbnail = (seconds) => `/thumbs/${Math.floor(seconds)}.jpg`;

  // React to playback state.
  new MutationObserver(() => {
    console.log(player.playbackState);
  }).observe(player, { attributes: true, attributeFilter: ['data-state'] });
</script>
```

### React

```tsx
import { useRef, useCallback } from 'react';
import { VideoPlayer } from '@matiq/react';
import type { MatiqVideoPlayer } from '@matiq/core';

export function Lesson() {
  const ref = useRef<MatiqVideoPlayer>(null);

  const getPreviewThumbnail = useCallback(
    (seconds: number) => `/thumbs/${Math.floor(seconds)}.jpg`,
    [],
  );

  return (
    <VideoPlayer
      ref={ref}
      src="/media/intro.mp4"
      poster="/media/intro-poster.jpg"
      captions="/media/intro.en.vtt"
      captionsLang="en"
      title="Product introduction"
      getPreviewThumbnail={getPreviewThumbnail}
    />
  );
}
```

> Memoize `getPreviewThumbnail` with `useCallback`. It is a function prop that is
> assigned to the element on every change; an inline arrow function creates a new
> identity each render.

### Vue 3

```vue
<script setup lang="ts">
import { VideoPlayer } from '@matiq/vue';

const getPreviewThumbnail = (seconds: number) => `/thumbs/${Math.floor(seconds)}.jpg`;
</script>

<template>
  <VideoPlayer
    src="/media/intro.mp4"
    poster="/media/intro-poster.jpg"
    captions="/media/intro.en.vtt"
    captions-lang="en"
    title="Product introduction"
    :get-preview-thumbnail="getPreviewThumbnail"
  />
</template>
```

## Properties

| Attribute | Property | Type | Default | Description |
|---|---|---|---|---|
| `src` | — | `string` | — | Video file URL |
| `poster` | — | `string` | — | Poster image shown before playback |
| `captions` | — | `string` | — | WebVTT track URL |
| `captions-lang` | — | `string` | — | Caption language code (e.g. `en`) |
| — | `getPreviewThumbnail` | `ThumbnailPreviewFn \| null` | `null` | Supplies scrub-preview images |
| — | `playbackState` | `PlaybackState` | `'idle'` | **Read-only.** Current playback state |

In React and Vue, the `title` prop sets the element's `aria-label`.

### `ThumbnailPreviewFn`

```ts
type ThumbnailPreviewFn = (
  timeSeconds: number,
) => string | null | undefined | Promise<string | null | undefined>;
```

Called as the user scrubs the progress bar. Return an image URL — from a
pre-generated sprite sheet, a thumbnail service, or a data URI. Returning
`null`/`undefined` falls back to a plain timestamp tooltip.

**The core does not extract frames from the video.** Doing so reliably requires
either a server-side pipeline or decoding video in a canvas, neither of which
belongs in a zero-dependency core. This hook is the deliberate extension point.
Results are guarded against stale responses, so out-of-order async resolutions
cannot show the wrong preview.

## Methods

| Method | Description |
|---|---|
| `toggle()` | Toggles play/pause |

`play()`, `pause()` and `seek()` are **not** currently exposed as public methods.
Playback is otherwise driven through the UI and keyboard.

## Playback state

```ts
type PlaybackState =
  | 'idle'       // no playback attempted yet
  | 'loading'    // metadata/initial data loading
  | 'buffering'  // stalled mid-playback waiting for data
  | 'playing'
  | 'paused'
  | 'seeking'
  | 'ended'
  | 'error';
```

The element mirrors this to a `data-state` attribute on itself, which gives you
two integration points without any JavaScript API:

```css
matiq-video-player[data-state="buffering"] { /* … */ }
matiq-video-player[data-state="error"]     { /* … */ }
```

```js
new MutationObserver(() => { /* … */ })
  .observe(player, { attributes: true, attributeFilter: ['data-state'] });
```

## Keyboard interactions

| Key | Action |
|---|---|
| `Space` or `K` | Play / pause |
| `ArrowRight` | Seek forward 5 seconds |
| `ArrowLeft` | Seek backward 5 seconds |
| `ArrowUp` | Volume up |
| `ArrowDown` | Volume down |
| `M` | Toggle mute |
| `F` | Toggle fullscreen |
| `C` | Toggle captions |

Every individual control is also focusable and operable on its own.

## Touch gestures

Gestures are **additional** shortcuts; everything they do is also available from
the controls and the keyboard.

| Gesture | Action |
|---|---|
| Double-tap left half | Seek backward 10s |
| Double-tap right half | Seek forward 10s |
| Vertical swipe | Adjust volume |

## Accessibility

- Every control is keyboard reachable with a visible focus indicator.
- Captions are a first-class attribute (`captions` + `captions-lang`), toggleable
  by keyboard (`C`) as well as by control.
- Give the player an accessible name describing the content — the `title` prop in
  React/Vue, or `aria-label` on the element directly. The component cannot infer
  one.
- Playback state is exposed via `data-state` rather than by color alone.
- The error state is rendered as visible text, not just an icon.

## Responsive behavior

The player fills the width of its container and preserves the video's aspect
ratio. Constrain it with ordinary CSS:

```css
matiq-video-player { max-width: 720px; }
```

## Animation

Controls fade in and out on hover, focus and inactivity using the shared `base`
duration (180ms). Under `prefers-reduced-motion: reduce` the fade collapses to
1ms — controls still appear and disappear at the same moments, just without the
transition. The buffering spinner slows rather than stopping entirely, so it
still communicates that something is happening.

## Limitations

- **HLS/DASH streaming is not implemented.** The player uses native browser
  playback. Adding a streaming dependency to a zero-dependency core is a
  deliberate non-goal; the native path is left open for an external adapter.
- **Frame extraction is not implemented** — supply `getPreviewThumbnail`.
- **`play()`/`pause()`/`seek()` are not public methods**; only `toggle()` is.
