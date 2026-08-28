/**
 * Controllable stand-ins for the browser APIs jsdom does not implement.
 *
 * These are installed once by `test/setup.ts` and are deliberately
 * *controllable* rather than hardcoded: the point of the suite is to exercise
 * real behaviour on both sides of a branch (reduced motion on and off, a
 * video that plays and one that errors), which a fixed stub cannot do.
 *
 * Nothing here is shipped — it exists only so component logic can be driven
 * under Vitest without a headless browser. Behaviour that genuinely needs a
 * real engine (layout, painting, native focus) is covered by the Playwright
 * smoke suite instead.
 */

// ---------------------------------------------------------------- matchMedia

interface FakeMediaQueryList extends MediaQueryList {
  __setMatches(value: boolean): void;
}

const mediaQueryLists = new Map<string, FakeMediaQueryList>();

/** Media features the fake `matchMedia` knows about, and their current value. */
const mediaState = new Map<string, boolean>([['(prefers-reduced-motion: reduce)', true]]);

function matchesFor(query: string): boolean {
  if (mediaState.has(query)) return mediaState.get(query)!;
  // Unknown queries default to false, matching a browser asked about a
  // feature that is not active.
  return false;
}

function createMediaQueryList(query: string): FakeMediaQueryList {
  const listeners = new Set<(e: MediaQueryListEvent) => void>();
  let matches = matchesFor(query);

  const mql = {
    get matches() { return matches; },
    media: query,
    onchange: null as ((e: MediaQueryListEvent) => void) | null,
    addEventListener(type: string, cb: (e: MediaQueryListEvent) => void) {
      if (type === 'change') listeners.add(cb);
    },
    removeEventListener(type: string, cb: (e: MediaQueryListEvent) => void) {
      if (type === 'change') listeners.delete(cb);
    },
    // Deprecated API surface, still used by some libraries.
    addListener(cb: (e: MediaQueryListEvent) => void) { listeners.add(cb); },
    removeListener(cb: (e: MediaQueryListEvent) => void) { listeners.delete(cb); },
    dispatchEvent: () => false,
    __setMatches(value: boolean) {
      if (matches === value) return;
      matches = value;
      const event = { matches: value, media: query } as MediaQueryListEvent;
      mql.onchange?.(event);
      listeners.forEach((cb) => cb(event));
    },
  };

  return mql as unknown as FakeMediaQueryList;
}

export function installMatchMedia(): void {
  window.matchMedia = ((query: string) => {
    let mql = mediaQueryLists.get(query);
    if (!mql) {
      mql = createMediaQueryList(query);
      mediaQueryLists.set(query, mql);
    }
    return mql;
  }) as unknown as typeof window.matchMedia;
}

/**
 * Sets a media feature and notifies every listener, exactly as a browser does
 * when the underlying OS preference changes. This is what makes it possible to
 * flip `prefers-reduced-motion` mid-suite: `animation.ts` caches the value on
 * first read but subscribes to `change`, so the cache follows.
 */
export function setMediaQuery(query: string, matches: boolean): void {
  mediaState.set(query, matches);
  mediaQueryLists.get(query)?.__setMatches(matches);
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** Turns `prefers-reduced-motion: reduce` on or off for the current test. */
export function setReducedMotion(reduced: boolean): void {
  setMediaQuery(REDUCED_MOTION_QUERY, reduced);
}

export function getReducedMotion(): boolean {
  return matchesFor(REDUCED_MOTION_QUERY);
}

// ------------------------------------------------- Web Animations API

export interface RecordedAnimation {
  target: Element;
  keyframes: Keyframe[] | PropertyIndexedKeyframes | null;
  options: KeyframeAnimationOptions;
  /** Resolved duration in ms, which is what reduced-motion actually changes. */
  duration: number;
}

const recordedAnimations: RecordedAnimation[] = [];

/** Every `Element.animate()` call made since the last reset, in order. */
export function getRecordedAnimations(): readonly RecordedAnimation[] {
  return recordedAnimations;
}

export function clearRecordedAnimations(): void {
  recordedAnimations.length = 0;
}

export function installWebAnimations(): void {
  Element.prototype.animate = function animate(
    this: Element,
    keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
    options?: number | KeyframeAnimationOptions,
  ) {
    const opts: KeyframeAnimationOptions =
      typeof options === 'number' ? { duration: options } : (options ?? {});
    recordedAnimations.push({
      target: this,
      keyframes,
      options: opts,
      duration: typeof opts.duration === 'number' ? opts.duration : 0,
    });

    let onfinish: (() => void) | null = null;
    const finished = Promise.resolve();
    // Resolve on a microtask so `whenDone(anim).then(...)` ordering matches a
    // real engine finishing a 1ms animation, which is what components await.
    void finished.then(() => onfinish?.());

    return {
      finished,
      currentTime: opts.duration ?? 0,
      playState: 'finished',
      cancel() {},
      play() {},
      pause() {},
      finish() {},
      reverse() {},
      get onfinish() { return onfinish; },
      set onfinish(cb: (() => void) | null) { onfinish = cb; },
    } as unknown as Animation;
  } as typeof Element.prototype.animate;
}

// -------------------------------------------------------------- ResizeObserver

const resizeObservers = new Set<{ callback: ResizeObserverCallback; targets: Set<Element> }>();

export function installResizeObserver(): void {
  class FakeResizeObserver implements ResizeObserver {
    private entry: { callback: ResizeObserverCallback; targets: Set<Element> };
    constructor(cb: ResizeObserverCallback) {
      this.entry = { callback: cb, targets: new Set() };
      resizeObservers.add(this.entry);
    }
    observe(target: Element) { this.entry.targets.add(target); }
    unobserve(target: Element) { this.entry.targets.delete(target); }
    disconnect() { resizeObservers.delete(this.entry); }
  }
  (window as unknown as { ResizeObserver: typeof ResizeObserver }).ResizeObserver =
    FakeResizeObserver as unknown as typeof ResizeObserver;
  (globalThis as unknown as { ResizeObserver: typeof ResizeObserver }).ResizeObserver =
    FakeResizeObserver as unknown as typeof ResizeObserver;
}

/** Fires every live ResizeObserver, simulating the element being resized. */
export function triggerResize(target?: Element): void {
  resizeObservers.forEach(({ callback, targets }) => {
    const affected = target ? [...targets].filter((t) => t === target) : [...targets];
    if (!affected.length) return;
    callback(
      affected.map((t) => ({ target: t, contentRect: t.getBoundingClientRect() })) as ResizeObserverEntry[],
      {} as ResizeObserver,
    );
  });
}

// ---------------------------------------------------------------- 2D canvas

export interface CanvasCall { method: string; args: unknown[] }

const canvasCalls = new WeakMap<HTMLCanvasElement, CanvasCall[]>();

/**
 * Records every 2D context call made against a canvas. Charts render to
 * canvas, which is invisible to the DOM, so "did it actually draw?" can only
 * be asserted by looking at the drawing commands it issued.
 */
export function getCanvasCalls(canvas: HTMLCanvasElement): CanvasCall[] {
  return canvasCalls.get(canvas) ?? [];
}

export function clearCanvasCalls(canvas: HTMLCanvasElement): void {
  // Truncate in place: the recording context closes over this exact array, so
  // replacing it would leave the context writing to the discarded one.
  const calls = canvasCalls.get(canvas);
  if (calls) calls.length = 0;
}

const CONTEXT_METHODS = [
  'setTransform', 'clearRect', 'beginPath', 'closePath', 'moveTo', 'lineTo',
  'arc', 'stroke', 'fill', 'fillRect', 'strokeRect', 'fillText', 'strokeText',
  'save', 'restore', 'translate', 'rotate', 'scale', 'rect', 'bezierCurveTo',
  'quadraticCurveTo', 'setLineDash', 'clip',
] as const;

export function installCanvas2D(): void {
  const contexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();

  HTMLCanvasElement.prototype.getContext = function getContext(this: HTMLCanvasElement) {
    const existing = contexts.get(this);
    if (existing) return existing;

    const calls: CanvasCall[] = [];
    canvasCalls.set(this, calls);

    const ctx: Record<string, unknown> = {
      canvas: this,
      fillStyle: '#000',
      strokeStyle: '#000',
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      font: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      textAlign: 'start',
      textBaseline: 'alphabetic',
      shadowBlur: 0,
      shadowColor: 'transparent',
      measureText: (text: string) => ({ width: String(text).length * 6 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
    };

    for (const method of CONTEXT_METHODS) {
      ctx[method] = (...args: unknown[]) => { calls.push({ method, args }); };
    }

    contexts.set(this, ctx as unknown as CanvasRenderingContext2D);
    return ctx as unknown as CanvasRenderingContext2D;
  } as unknown as typeof HTMLCanvasElement.prototype.getContext;
}

// ------------------------------------------------------------------- layout

/**
 * jsdom performs no layout, so every element reports a zero-sized rect. Charts
 * legitimately refuse to draw into a zero-width canvas, and the date picker's
 * hit-testing needs non-degenerate geometry, so give elements a plausible box.
 */
export function installLayoutMetrics(): void {
  const DEFAULT_WIDTH = 600;
  const DEFAULT_HEIGHT = 260;

  Element.prototype.getBoundingClientRect = function getBoundingClientRect(this: Element) {
    const override = (this as Element & { __rect?: DOMRect }).__rect;
    if (override) return override;
    const width = DEFAULT_WIDTH;
    const height = this instanceof HTMLCanvasElement ? DEFAULT_HEIGHT : 40;
    return {
      x: 0, y: 0, top: 0, left: 0, right: width, bottom: height, width, height,
      toJSON: () => ({}),
    } as DOMRect;
  };

  // Elements are "rendered" as far as the focus-trap's visibility filter is
  // concerned; jsdom reports offsetParent === null for everything otherwise.
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
    configurable: true,
    get(this: HTMLElement) {
      return this.isConnected ? (this.parentElement ?? document.body) : null;
    },
  });
}

/** Gives one element an explicit rect, for hit-testing assertions. */
export function setElementRect(el: Element, rect: Partial<DOMRect>): void {
  const full = {
    x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0,
    ...rect,
    toJSON: () => ({}),
  } as DOMRect;
  (el as Element & { __rect?: DOMRect }).__rect = full;
}

// -------------------------------------------------------------------- images

let imageLoadBehaviour: 'load' | 'error' = 'load';

/** Controls whether `new Image()` resolves or fails for subsequent loads. */
export function setImageLoadBehaviour(behaviour: 'load' | 'error'): void {
  imageLoadBehaviour = behaviour;
}

/**
 * jsdom never fetches images, so `onload` never fires and any component that
 * swaps in a source only after a successful decode would appear permanently
 * empty. Resolve on a microtask instead.
 */
export function installImageLoading(): void {
  const proto = HTMLImageElement.prototype;
  const original = Object.getOwnPropertyDescriptor(proto, 'src');

  Object.defineProperty(proto, 'src', {
    configurable: true,
    enumerable: true,
    get(this: HTMLImageElement) {
      return original?.get?.call(this) ?? this.getAttribute('src') ?? '';
    },
    set(this: HTMLImageElement, value: string) {
      if (original?.set) original.set.call(this, value);
      else this.setAttribute('src', value);
      queueMicrotask(() => {
        if (imageLoadBehaviour === 'load') this.dispatchEvent(new Event('load'));
        else this.dispatchEvent(new Event('error'));
      });
    },
  });
}
