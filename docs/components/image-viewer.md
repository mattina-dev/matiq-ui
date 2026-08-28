# Image viewer / gallery

`<matiq-image-viewer>` · `ImageViewer` (React, Vue)

## Purpose

A three-level image gallery: a **thumbnail strip**, a **main image**, and a
**fullscreen lightbox** with zoom and pan. Focus is fully trapped inside the
lightbox and restored to the triggering element when it closes.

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

<matiq-image-viewer id="gallery"></matiq-image-viewer>

<script type="module">
  const gallery = document.querySelector('#gallery');

  // `images` is an array, so it is assigned as a property.
  gallery.images = [
    {
      src: '/photos/harbour-full.jpg',
      thumbnail: '/photos/harbour-thumb.jpg',
      alt: 'Fishing boats moored in a harbour at dawn',
      caption: 'Harbour at dawn',
    },
    {
      src: '/photos/market-full.jpg',
      thumbnail: '/photos/market-thumb.jpg',
      alt: 'A covered market with produce stalls',
      caption: 'The covered market',
    },
  ];

  gallery.addEventListener('change', (e) => {
    console.log(e.detail.index); // 0-based index of the visible image
  });
</script>
```

### React

```tsx
import { useState, useMemo } from 'react';
import { ImageViewer } from '@matiq/react';
import type { ImageItem } from '@matiq/core';

export function Gallery() {
  const [index, setIndex] = useState(0);

  const images = useMemo<ImageItem[]>(() => [
    {
      src: '/photos/harbour-full.jpg',
      thumbnail: '/photos/harbour-thumb.jpg',
      alt: 'Fishing boats moored in a harbour at dawn',
      caption: 'Harbour at dawn',
    },
    {
      src: '/photos/market-full.jpg',
      thumbnail: '/photos/market-thumb.jpg',
      alt: 'A covered market with produce stalls',
      caption: 'The covered market',
    },
  ], []);

  return (
    <>
      <ImageViewer images={images} onChange={(d) => setIndex(d.index)} />
      <p>Showing image {index + 1} of {images.length}</p>
    </>
  );
}
```

> Memoize the `images` array with `useMemo`. A new array identity on every render
> causes the property to be reassigned unnecessarily.

### Vue 3

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { ImageViewer } from '@matiq/vue';
import type { ImageItem } from '@matiq/core';

const index = ref(0);

const images = ref<ImageItem[]>([
  {
    src: '/photos/harbour-full.jpg',
    thumbnail: '/photos/harbour-thumb.jpg',
    alt: 'Fishing boats moored in a harbour at dawn',
    caption: 'Harbour at dawn',
  },
]);
</script>

<template>
  <ImageViewer :images="images" @change="(d) => (index = d.index)" />
  <p>Showing image {{ index + 1 }} of {{ images.length }}</p>
</template>
```

## Properties

| Attribute | Property | Type | Default | Description |
|---|---|---|---|---|
| `images` | `images` | `ImageItem[]` | `[]` | The images to display |
| — | `currentIndex` | `number` | `0` | **Read-only.** Index of the visible image |

### `ImageItem`

```ts
interface ImageItem {
  src: string;         // full-size image URL
  alt?: string;        // text alternative
  caption?: string;    // visible caption
  thumbnail?: string;  // low-res placeholder / strip image
}
```

`thumbnail` is used for the strip and as a placeholder while the full image
loads; if omitted, `src` is used for both. Supplying real thumbnails is
noticeably faster for large galleries.

`alt` and `caption` serve different purposes and are not interchangeable: `alt`
is the text alternative for people who cannot see the image, while `caption` is
visible supplementary text everyone reads.

## Events

### `change`

Fired when the visible image changes — by thumbnail click, arrow navigation, or
keyboard.

```ts
detail: { index: number }
```

`bubbles: true, composed: true`.

## Interaction model

| Level | Behavior |
|---|---|
| **Thumbnail strip** | Click or keyboard-activate to change the main image |
| **Main image** | `Enter`/`Space`/click opens the lightbox |
| **Lightbox** | Fullscreen overlay: navigate, zoom, pan, close |

**Zoom and pan:** mouse wheel or double-click zooms; double-tap on touch. While
zoomed, drag to pan, and page scrolling is blocked so a scroll gesture pans the
image rather than scrolling the document out from under it.

## Keyboard interactions

| Key | Context | Action |
|---|---|---|
| `Tab` / `Shift+Tab` | Gallery | Move between thumbnails, main image, controls |
| `Enter` / `Space` | Thumbnail | Show that image |
| `Enter` / `Space` | Main image | Open the lightbox |
| `ArrowLeft` / `ArrowRight` | Lightbox | Previous / next image |
| `Escape` | Lightbox | Close and restore focus to the trigger |
| `Tab` / `Shift+Tab` | Lightbox | Cycles within the lightbox (trapped) |

## Accessibility

- **Focus trap.** While the lightbox is open, `Tab` and `Shift+Tab` cycle within
  it and cannot escape to the page behind.
- **Focus restoration.** Closing the lightbox returns focus to the element that
  opened it. This was broken once and is now guarded by both a unit test
  (`image-viewer.test.ts`) and a real-browser smoke check.
- **Text alternatives.** `alt` is applied to the thumbnail, the main image and
  the lightbox image alike. Provide meaningful alt text for informative images;
  pass an empty string for purely decorative ones.
- **Captions** are rendered as visible text associated with the image, not
  overlaid decoration.
- Thumbnails are real buttons — focusable, keyboard-activatable, with a visible
  focus ring and an active state that is not signalled by color alone.

## Responsive behavior

The main image scales to its container with a stable aspect ratio, so the layout
does not jump as images load. A skeleton placeholder is shown during loading —
and its shimmer animation is disabled under `prefers-reduced-motion`. The
lightbox scales to the viewport, and touch gestures (pinch and double-tap to
zoom, drag to pan) are supported alongside mouse and keyboard.

## Animation

The lightbox opens with a scale-and-fade entrance at the `slow` duration (250ms),
matching its larger surface, and closes with the corresponding exit. Image
transitions within the gallery use a short opacity fade. Under
`prefers-reduced-motion: reduce`, durations collapse to 1ms and the loading
skeleton's shimmer is turned off entirely.
