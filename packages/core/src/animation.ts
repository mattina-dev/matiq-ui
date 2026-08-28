/**
 * Shared animation system. Every Matiq component that animates goes
 * through here, so React and Vue consumers get byte-identical motion —
 * there is nowhere else in the stack that could animate differently.
 *
 * Principles: short (120-250ms), transform/opacity only, respects
 * `prefers-reduced-motion`, never blocks interaction.
 */

export const DURATION = {
  /** Hover/focus micro-interactions, tooltip fades. */
  fast: 120,
  /** Default: dropdown/menu open, chart entrance, controls fade. */
  base: 180,
  /** Larger surfaces: lightbox, month transitions. */
  slow: 250,
} as const;

export const EASING = {
  /** Default — decelerate in, no overshoot. Good for entrances. */
  standard: 'cubic-bezier(0.22, 1, 0.36, 1)',
  /** Symmetric ease, good for toggles/fades. */
  inOut: 'cubic-bezier(0.45, 0, 0.55, 1)',
  /** Snappy exit. */
  accelerate: 'cubic-bezier(0.4, 0, 1, 1)',
} as const;

let cachedPrefersReducedMotion: boolean | null = null;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  if (cachedPrefersReducedMotion === null) {
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    cachedPrefersReducedMotion = mql.matches;
    mql.addEventListener('change', (e) => {
      cachedPrefersReducedMotion = e.matches;
    });
  }
  return cachedPrefersReducedMotion;
}

export interface AnimateOptions {
  duration?: number;
  easing?: string;
  fill?: FillMode;
}

/** Thin Web Animations API wrapper: collapses to a near-instant, functionally
 * identical animation when the user prefers reduced motion — state still
 * changes, feedback still happens, only the motion is removed. */
export function animate(
  el: Element,
  keyframes: Keyframe[] | PropertyIndexedKeyframes,
  options: AnimateOptions = {},
): Animation {
  const reduced = prefersReducedMotion();
  const duration = reduced ? 1 : (options.duration ?? DURATION.base);
  return el.animate(keyframes, {
    duration,
    easing: options.easing ?? EASING.standard,
    fill: options.fill ?? 'both',
  });
}

export function fadeIn(el: Element, opts?: AnimateOptions): Animation {
  return animate(el, [{ opacity: 0 }, { opacity: 1 }], opts);
}

export function fadeOut(el: Element, opts?: AnimateOptions): Animation {
  return animate(el, [{ opacity: 1 }, { opacity: 0 }], opts);
}

export function scaleFadeIn(el: Element, opts?: AnimateOptions): Animation {
  return animate(
    el,
    [
      { opacity: 0, transform: 'scale(0.96)' },
      { opacity: 1, transform: 'scale(1)' },
    ],
    { easing: EASING.standard, ...opts },
  );
}

export function scaleFadeOut(el: Element, opts?: AnimateOptions): Animation {
  return animate(
    el,
    [
      { opacity: 1, transform: 'scale(1)' },
      { opacity: 0, transform: 'scale(0.96)' },
    ],
    { easing: EASING.accelerate, ...opts },
  );
}

/** Directional slide, used for calendar month transitions. dir=1 -> content
 * enters from the end side (next month), dir=-1 -> from the start side. */
export function slideIn(el: Element, dir: 1 | -1, opts?: AnimateOptions): Animation {
  const dx = dir * 14;
  return animate(
    el,
    [
      { opacity: 0, transform: `translateX(${dx}px)` },
      { opacity: 1, transform: 'translateX(0)' },
    ],
    opts,
  );
}

/** Waits for an Animation to finish (or cancel), never throws. */
export function whenDone(anim: Animation): Promise<void> {
  return anim.finished.then(
    () => undefined,
    () => undefined,
  );
}
