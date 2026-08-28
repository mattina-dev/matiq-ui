/**
 * jsdom does not implement three browser APIs Matiq's core relies on:
 * matchMedia, the Web Animations API, and 2D canvas rendering. These
 * polyfills are test-only (never shipped) — they exist purely so component
 * logic can be exercised under Vitest without pulling in a native `canvas`
 * package or a headless browser. Real pixel output is verified separately
 * by the Playwright smoke test (scripts/smoke.mjs), which runs in an
 * actual Chromium.
 */

// Silences React 18's "not configured to support act(...)" warning in tests
// that mount React trees directly (outside @testing-library, which sets
// this itself).
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('reduce'), // default: reduced-motion ON, for deterministic sync tests
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

if (!Element.prototype.animate) {
  Element.prototype.animate = function animate() {
    return {
      finished: Promise.resolve(),
      cancel() {},
      play() {},
      pause() {},
      finish() {},
      onfinish: null,
    } as unknown as Animation;
  };
}

if (!('ResizeObserver' in window)) {
  class FakeResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  // @ts-expect-error -- test-only polyfill, not a spec-accurate ResizeObserver
  window.ResizeObserver = FakeResizeObserver;
  // @ts-expect-error -- also needed as a bare global for code referencing `ResizeObserver` directly
  globalThis.ResizeObserver = FakeResizeObserver;
}

class FakeCanvasContext {
  fillStyle = '#000';
  strokeStyle = '#000';
  globalAlpha = 1;
  globalCompositeOperation = 'source-over';
  font = '';
  lineWidth = 1;
  textAlign = 'start';
  setTransform() {}
  clearRect() {}
  beginPath() {}
  closePath() {}
  moveTo() {}
  lineTo() {}
  arc() {}
  stroke() {}
  fill() {}
  fillRect() {}
  fillText() {}
  measureText() { return { width: 0 }; }
}

// jsdom defines getContext but returns null for '2d' without the native `canvas`
// package installed, so every chart component would throw on mount. Replace it
// with a minimal no-op context — enough for draw() to run without crashing.
HTMLCanvasElement.prototype.getContext = function getContext() {
  return new FakeCanvasContext() as unknown as CanvasRenderingContext2D;
} as typeof HTMLCanvasElement.prototype.getContext;
