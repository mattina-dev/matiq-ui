/**
 * A controllable `HTMLMediaElement` stand-in.
 *
 * jsdom implements the media element's *shape* but none of its behaviour:
 * `play()` and `pause()` throw "not implemented", `duration` is always NaN,
 * and no media events ever fire. The video player is a state machine driven
 * entirely by those events, so without this it cannot be tested at all.
 *
 * This mock deliberately models the parts of the spec the player depends on —
 * `paused` flipping, the `play`/`pause`/`playing`/`waiting`/`seeking`/
 * `seeked`/`ended`/`error` event sequence, `currentTime` clamping, `volume`,
 * `muted`, `buffered` and `textTracks` — and nothing else. No test here talks
 * to a real network or a real codec.
 */

export interface MediaMockOptions {
  duration?: number;
  /** When true, `play()` rejects, exercising the player's error path. */
  failPlayback?: boolean;
}

export interface MediaMockHandle {
  /** Fires `loadedmetadata` with the configured duration. */
  loadMetadata(): void;
  /** Fires `waiting`, as a real element does when it stalls mid-playback. */
  stall(): void;
  /** Fires `playing`, as a real element does when it recovers from a stall. */
  resume(): void;
  /** Advances playback and fires `timeupdate`. */
  advanceTo(seconds: number): void;
  /** Plays through to the end, firing `ended`. */
  finish(): void;
  /** Fires `error`, as a real element does when the source cannot be decoded. */
  fail(): void;
  /** Reports a buffered range and fires `progress`. */
  setBuffered(end: number): void;
  /** Makes `play()` reject from this point on. */
  setFailPlayback(fail: boolean): void;
  /** Every value the component assigned to `volume`, before clamping. */
  volumeAttempts(): readonly number[];
}

interface MockState {
  duration: number;
  failPlayback: boolean;
  bufferedEnd: number;
  /** Every value assigned to `volume`, before clamping. */
  volumeAttempts: number[];
}

const states = new WeakMap<HTMLMediaElement, MockState>();
let installed = false;

/**
 * Replaces the unimplemented parts of `HTMLMediaElement.prototype` once, for
 * the whole suite. Individual elements are configured via `mockMedia()`.
 */
export function installMediaElement(): void {
  if (installed) return;
  installed = true;

  const proto = HTMLMediaElement.prototype;

  const stateOf = (el: HTMLMediaElement): MockState => {
    let s = states.get(el);
    if (!s) {
      s = { duration: NaN, failPlayback: false, bufferedEnd: 0, volumeAttempts: [] };
      states.set(el, s);
    }
    return s;
  };

  let pausedFlag = new WeakMap<HTMLMediaElement, boolean>();
  let currentTimes = new WeakMap<HTMLMediaElement, number>();
  let volumes = new WeakMap<HTMLMediaElement, number>();
  let muteds = new WeakMap<HTMLMediaElement, boolean>();
  let rates = new WeakMap<HTMLMediaElement, number>();

  Object.defineProperty(proto, 'paused', {
    configurable: true,
    get(this: HTMLMediaElement) {
      const v = pausedFlag.get(this);
      return v === undefined ? true : v;
    },
  });

  Object.defineProperty(proto, 'duration', {
    configurable: true,
    get(this: HTMLMediaElement) { return stateOf(this).duration; },
  });

  Object.defineProperty(proto, 'currentTime', {
    configurable: true,
    get(this: HTMLMediaElement) { return currentTimes.get(this) ?? 0; },
    set(this: HTMLMediaElement, value: number) {
      const { duration } = stateOf(this);
      const max = Number.isFinite(duration) ? duration : Number.MAX_SAFE_INTEGER;
      const clamped = Math.min(max, Math.max(0, value));
      const previous = currentTimes.get(this) ?? 0;
      currentTimes.set(this, clamped);
      if (clamped !== previous) {
        this.dispatchEvent(new Event('seeking'));
        this.dispatchEvent(new Event('seeked'));
        this.dispatchEvent(new Event('timeupdate'));
      }
    },
  });

  Object.defineProperty(proto, 'volume', {
    configurable: true,
    get(this: HTMLMediaElement) { return volumes.get(this) ?? 1; },
    set(this: HTMLMediaElement, value: number) {
      // Every attempted write is recorded *before* clamping. A real element
      // rejects an out-of-range volume, but it does so by throwing inside the
      // DOM listener that set it, where jsdom swallows the exception — so the
      // final value alone cannot reveal a component that forgot to clamp.
      // Recording the attempt makes that observable; see the volume tests.
      stateOf(this).volumeAttempts.push(value);
      volumes.set(this, Math.min(1, Math.max(0, value)));
      this.dispatchEvent(new Event('volumechange'));
    },
  });

  Object.defineProperty(proto, 'muted', {
    configurable: true,
    get(this: HTMLMediaElement) { return muteds.get(this) ?? false; },
    set(this: HTMLMediaElement, value: boolean) {
      muteds.set(this, !!value);
      this.dispatchEvent(new Event('volumechange'));
    },
  });

  Object.defineProperty(proto, 'playbackRate', {
    configurable: true,
    get(this: HTMLMediaElement) { return rates.get(this) ?? 1; },
    set(this: HTMLMediaElement, value: number) { rates.set(this, value); },
  });

  Object.defineProperty(proto, 'buffered', {
    configurable: true,
    get(this: HTMLMediaElement) {
      const end = stateOf(this).bufferedEnd;
      return {
        length: end > 0 ? 1 : 0,
        start: () => 0,
        end: () => end,
      } as unknown as TimeRanges;
    },
  });

  proto.play = function play(this: HTMLMediaElement) {
    if (stateOf(this).failPlayback) {
      return Promise.reject(new DOMException('playback failed', 'NotAllowedError'));
    }
    pausedFlag.set(this, false);
    this.dispatchEvent(new Event('play'));
    this.dispatchEvent(new Event('playing'));
    return Promise.resolve();
  };

  proto.pause = function pause(this: HTMLMediaElement) {
    if (pausedFlag.get(this) === true) return;
    pausedFlag.set(this, true);
    this.dispatchEvent(new Event('pause'));
  };

  proto.load = function load() { /* no-op: nothing to fetch */ };

  proto.canPlayType = function canPlayType() { return 'probably' as CanPlayTypeResult; };

  // Reset the per-element maps between files so state cannot leak.
  (installMediaElement as unknown as { __reset(): void }).__reset = () => {
    pausedFlag = new WeakMap();
    currentTimes = new WeakMap();
    volumes = new WeakMap();
    muteds = new WeakMap();
    rates = new WeakMap();
  };
}

/**
 * Configures one media element and returns a handle for driving the media
 * events a real element would emit.
 */
export function mockMedia(el: HTMLMediaElement, options: MediaMockOptions = {}): MediaMockHandle {
  installMediaElement();
  const state: MockState = {
    duration: options.duration ?? 120,
    failPlayback: options.failPlayback ?? false,
    bufferedEnd: 0,
    volumeAttempts: [],
  };
  states.set(el, state);

  return {
    loadMetadata() {
      el.dispatchEvent(new Event('loadstart'));
      el.dispatchEvent(new Event('loadedmetadata'));
    },
    stall() { el.dispatchEvent(new Event('waiting')); },
    resume() { el.dispatchEvent(new Event('playing')); },
    advanceTo(seconds: number) {
      el.currentTime = seconds;
      el.dispatchEvent(new Event('timeupdate'));
    },
    finish() {
      el.currentTime = state.duration;
      el.dispatchEvent(new Event('ended'));
    },
    fail() { el.dispatchEvent(new Event('error')); },
    setBuffered(end: number) {
      state.bufferedEnd = end;
      el.dispatchEvent(new Event('progress'));
    },
    setFailPlayback(fail: boolean) { state.failPlayback = fail; },
    volumeAttempts() { return state.volumeAttempts; },
  };
}

/** Adds a fake text track so caption toggling can be exercised. */
export function mockTextTrack(video: HTMLVideoElement, mode: TextTrackMode = 'hidden'): { mode: TextTrackMode } {
  const track = { mode, kind: 'subtitles', language: 'en', label: 'English' };
  Object.defineProperty(video, 'textTracks', {
    configurable: true,
    get: () => Object.assign([track], { length: 1 }),
  });
  return track as { mode: TextTrackMode };
}

// ------------------------------------------------------- fullscreen / PiP

/**
 * jsdom implements neither the Fullscreen API nor Picture-in-Picture. Both are
 * user-agent state machines the player only *drives* — it does not implement
 * them — so a minimal model of "who is currently fullscreen" is enough to
 * assert that the player asks for the right transition.
 */
export interface FullscreenHandle {
  /** The element currently presented fullscreen, or null. */
  current(): Element | null;
  restore(): void;
}

export function mockFullscreen(): FullscreenHandle {
  let element: Element | null = null;

  Object.defineProperty(document, 'fullscreenElement', {
    configurable: true,
    get: () => element,
  });

  Element.prototype.requestFullscreen = function requestFullscreen(this: Element) {
    element = this;
    document.dispatchEvent(new Event('fullscreenchange'));
    return Promise.resolve();
  };

  document.exitFullscreen = function exitFullscreen() {
    element = null;
    document.dispatchEvent(new Event('fullscreenchange'));
    return Promise.resolve();
  };

  return {
    current: () => element,
    restore: () => { element = null; },
  };
}

export interface PictureInPictureHandle {
  current(): Element | null;
  restore(): void;
}

export function mockPictureInPicture(): PictureInPictureHandle {
  let element: Element | null = null;

  Object.defineProperty(document, 'pictureInPictureEnabled', {
    configurable: true,
    get: () => true,
  });
  Object.defineProperty(document, 'pictureInPictureElement', {
    configurable: true,
    get: () => element,
  });

  HTMLVideoElement.prototype.requestPictureInPicture = function requestPiP(this: HTMLVideoElement) {
    element = this;
    return Promise.resolve({} as PictureInPictureWindow);
  };

  document.exitPictureInPicture = function exitPiP() {
    element = null;
    return Promise.resolve();
  };

  return {
    current: () => element,
    restore: () => { element = null; },
  };
}
