/**
 * Global test environment.
 *
 * jsdom does not implement several browser APIs Matiq's core relies on:
 * `matchMedia`, the Web Animations API, `ResizeObserver`, 2D canvas
 * rendering, media playback, layout, and image loading. The stand-ins live in
 * `helpers/environment.ts` and `helpers/media.ts`, and are deliberately
 * controllable so tests can exercise both sides of a branch rather than only
 * the one a fixed stub happens to pick.
 *
 * None of this ships. Behaviour that genuinely needs a real engine — layout,
 * painting, native focus semantics — is covered by the Playwright smoke suite
 * (`scripts/smoke.mjs`) running in actual Chromium.
 */
import { afterEach, beforeEach } from 'vitest';
import {
  clearRecordedAnimations,
  installCanvas2D,
  installImageLoading,
  installLayoutMetrics,
  installMatchMedia,
  installResizeObserver,
  installWebAnimations,
  setImageLoadBehaviour,
  setReducedMotion,
} from './helpers/environment.js';
import { installMediaElement } from './helpers/media.js';

// Silences React 18's "not configured to support act(...)" warning in tests
// that mount React trees directly (outside @testing-library, which sets this
// itself).
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

installMatchMedia();
installWebAnimations();
installResizeObserver();
installCanvas2D();
installLayoutMetrics();
installImageLoading();
installMediaElement();

/**
 * Reduced motion defaults to ON so that any test not specifically about
 * animation is deterministic: durations collapse to 1ms and components take
 * the synchronous path. Suites that assert on motion opt out explicitly via
 * `setReducedMotion(false)`.
 */
beforeEach(() => {
  setReducedMotion(true);
  setImageLoadBehaviour('load');
  clearRecordedAnimations();
});

afterEach(() => {
  document.body.innerHTML = '';
  document.body.style.overflow = '';
});
