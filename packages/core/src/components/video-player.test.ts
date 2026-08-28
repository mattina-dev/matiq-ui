import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../index.js';
import type { MatiqVideoPlayer } from './video-player.js';
import type { PlaybackState } from '../types.js';
import {
  cleanup, click, flush, mount, press, q, qa,
} from '../../../../test/helpers/dom.js';
import {
  mockFullscreen, mockMedia, mockPictureInPicture, mockTextTrack,
  type FullscreenHandle, type MediaMockHandle,
} from '../../../../test/helpers/media.js';
import { accessibleName } from '../../../../test/helpers/a11y.js';
import { setElementRect } from '../../../../test/helpers/environment.js';

/**
 * The video player is a state machine driven entirely by media events, so
 * every test here drives the mocked element's event sequence rather than
 * loading a file. Nothing touches the network or a codec — the media element
 * itself is mocked (see test/helpers/media.ts).
 */

type Player = MatiqVideoPlayer;

interface Harness {
  el: Player;
  video: HTMLVideoElement;
  media: MediaMockHandle;
}

function mountPlayer(attrs: Record<string, string> = {}, duration = 120): Harness {
  const el = mount<Player>('matiq-video-player', { src: '/fixtures/clip.mp4', ...attrs });
  const video = q<HTMLVideoElement>(el, 'video');
  const media = mockMedia(video, { duration });
  return { el, video, media };
}

function state(el: Player): PlaybackState {
  return el.playbackState;
}

/** The state a consumer styles against, which must mirror `playbackState`. */
function domState(el: Player): string | null {
  return el.getAttribute('data-state');
}

let fullscreen: FullscreenHandle;

beforeEach(() => {
  fullscreen = mockFullscreen();
  mockPictureInPicture();
});

afterEach(() => {
  fullscreen.restore();
  cleanup();
});

describe('MatiqVideoPlayer — initialization', () => {
  it('starts idle and mirrors that onto data-state', () => {
    const { el } = mountPlayer();
    expect(state(el)).toBe('idle');
    expect(domState(el)).toBe('idle');
  });

  it('applies src and poster to the underlying media element', () => {
    const { el, video } = mountPlayer({ poster: '/fixtures/poster.jpg' });
    expect(video.getAttribute('src')).toBe('/fixtures/clip.mp4');
    expect(video.getAttribute('poster')).toBe('/fixtures/poster.jpg');
    expect(el.playbackState).toBe('idle');
  });

  it('is focusable so its keyboard shortcuts are reachable', () => {
    const { el } = mountPlayer();
    expect(el.tabIndex).toBeGreaterThanOrEqual(0);
  });

  it('follows a src change made through the attribute', () => {
    const { el, video } = mountPlayer();
    el.setAttribute('src', '/fixtures/other.mp4');
    expect(video.getAttribute('src')).toBe('/fixtures/other.mp4');
  });
});

describe('MatiqVideoPlayer — play and pause', () => {
  it('toggle() starts playback and reports the playing state', async () => {
    const { el, video } = mountPlayer();
    el.toggle();
    await flush();
    expect(video.paused).toBe(false);
    expect(state(el)).toBe('playing');
    expect(domState(el)).toBe('playing');
  });

  it('toggle() pauses a playing video', async () => {
    const { el, video } = mountPlayer();
    el.toggle();
    await flush();
    el.toggle();
    await flush();
    expect(video.paused).toBe(true);
    expect(state(el)).toBe('paused');
  });

  it('the play button drives the same transition as the public method', async () => {
    const { el, video } = mountPlayer();
    click(q<HTMLButtonElement>(el, '.play'));
    await flush();
    expect(video.paused).toBe(false);
    expect(state(el)).toBe('playing');
  });

  it('the centre overlay button also toggles playback', async () => {
    const { el, video } = mountPlayer();
    click(q<HTMLButtonElement>(el, '.center-btn'));
    await flush();
    expect(video.paused).toBe(false);
  });

  it('enters the error state when playback is rejected', async () => {
    const { el, media } = mountPlayer();
    media.setFailPlayback(true);
    el.toggle();
    await flush();
    expect(state(el)).toBe('error');
    expect(domState(el)).toBe('error');
  });
});

describe('MatiqVideoPlayer — playback states', () => {
  it('reports loading while metadata is being fetched', () => {
    const { el, video } = mountPlayer();
    video.dispatchEvent(new Event('loadstart'));
    expect(state(el)).toBe('loading');
  });

  it('shows the duration once metadata arrives', () => {
    const { el, media } = mountPlayer({}, 125);
    media.loadMetadata();
    expect(q(el, '.dur').textContent).toBe('02:05');
  });

  it('reports buffering when playback stalls, and playing when it recovers', async () => {
    const { el, media } = mountPlayer();
    el.toggle();
    await flush();
    expect(state(el)).toBe('playing');

    media.stall();
    expect(state(el)).toBe('buffering');
    expect(domState(el)).toBe('buffering');

    media.resume();
    expect(state(el)).toBe('playing');
  });

  it('reports ended when playback runs out', async () => {
    const { el, media } = mountPlayer();
    el.toggle();
    await flush();
    media.finish();
    expect(state(el)).toBe('ended');
    expect(domState(el)).toBe('ended');
  });

  it('a pause event after ending does not overwrite the ended state', async () => {
    const { el, video, media } = mountPlayer();
    el.toggle();
    await flush();
    media.finish();
    video.pause();
    expect(state(el)).toBe('ended');
  });

  it('reports error when the media element fails', () => {
    const { el, media } = mountPlayer();
    media.fail();
    expect(state(el)).toBe('error');
  });

  it('surfaces a visible message in the error state rather than only an icon', () => {
    const { el, media } = mountPlayer();
    media.fail();
    expect(q(el, '.error-box .msg').textContent!.trim()).not.toBe('');
  });

  it('data-state mirrors playbackState across a full transition sequence', async () => {
    const { el, media } = mountPlayer();
    const seen: string[] = [];
    const record = () => seen.push(domState(el)!);

    record();
    el.toggle();
    await flush();
    record();
    media.stall();
    record();
    media.resume();
    record();
    media.finish();
    record();

    expect(seen).toEqual(['idle', 'playing', 'buffering', 'playing', 'ended']);
    expect(domState(el)).toBe(state(el));
  });
});

describe('MatiqVideoPlayer — seeking', () => {
  it('clicking the progress bar seeks proportionally', () => {
    const { el, video, media } = mountPlayer({}, 120);
    media.loadMetadata();
    const progress = q(el, '.progress');
    setElementRect(progress, { left: 0, width: 200, right: 200, height: 8, bottom: 8 });

    progress.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 50 }));

    expect(video.currentTime).toBeCloseTo(30, 5);
  });

  it('arrow keys on the progress bar seek by five seconds and clamp at the ends', () => {
    const { el, video, media } = mountPlayer({}, 120);
    media.loadMetadata();
    const progress = q(el, '.progress');

    press(progress, 'ArrowRight');
    expect(video.currentTime).toBe(5);

    press(progress, 'ArrowLeft');
    expect(video.currentTime).toBe(0);

    // Already at zero — must not go negative.
    press(progress, 'ArrowLeft');
    expect(video.currentTime).toBe(0);
  });

  it('updates the elapsed time and the progress position as playback advances', () => {
    const { el, media } = mountPlayer({}, 120);
    media.loadMetadata();
    media.advanceTo(30);

    expect(q(el, '.cur').textContent).toBe('00:30');
    expect(q<HTMLElement>(el, '.played').style.width).toBe('25%');
  });

  it('exposes progress to assistive technology as a percentage', () => {
    const { el, media } = mountPlayer({}, 120);
    media.loadMetadata();
    media.advanceTo(60);
    expect(q(el, '.progress').getAttribute('aria-valuenow')).toBe('50');
  });

  it('reflects the buffered range', () => {
    const { el, media } = mountPlayer({}, 120);
    media.loadMetadata();
    media.setBuffered(60);
    expect(q<HTMLElement>(el, '.buffered').style.width).toBe('50%');
  });
});

describe('MatiqVideoPlayer — volume and mute', () => {
  it('arrow up and down step the volume by five percent', () => {
    const { el, video } = mountPlayer();
    video.volume = 0.5;

    press(el, 'ArrowUp');
    expect(video.volume).toBeCloseTo(0.55, 5);

    press(el, 'ArrowDown');
    expect(video.volume).toBeCloseTo(0.5, 5);
  });

  it('never attempts a volume outside the range the media element accepts', () => {
    // A real element rejects an out-of-range volume by throwing inside the
    // listener that set it, where the exception is swallowed — so the final
    // value cannot show whether the component clamped. Assert on the attempt.
    const { el, video, media } = mountPlayer();

    video.volume = 1;
    press(el, 'ArrowUp');
    press(el, 'ArrowUp');

    video.volume = 0;
    press(el, 'ArrowDown');
    press(el, 'ArrowDown');

    expect(media.volumeAttempts().length).toBeGreaterThan(0);
    for (const attempted of media.volumeAttempts()) {
      expect(attempted).toBeGreaterThanOrEqual(0);
      expect(attempted).toBeLessThanOrEqual(1);
    }
    expect(video.volume).toBe(0);
  });

  it('keeps the volume slider in step with the volume', () => {
    const { el, video } = mountPlayer();
    video.volume = 0.5;
    press(el, 'ArrowUp');
    expect(Number(q<HTMLInputElement>(el, '.vol-slider').value)).toBeCloseTo(video.volume, 5);
  });

  it('dragging the slider sets the volume, and zero implies muted', () => {
    const { el, video } = mountPlayer();
    const slider = q<HTMLInputElement>(el, '.vol-slider');

    slider.value = '0.3';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    expect(video.volume).toBeCloseTo(0.3, 5);
    expect(video.muted).toBe(false);

    slider.value = '0';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    expect(video.muted).toBe(true);
  });

  it('M toggles mute without changing the volume', () => {
    const { el, video } = mountPlayer();
    video.volume = 0.7;

    press(el, 'm');
    expect(video.muted).toBe(true);
    expect(video.volume).toBeCloseTo(0.7, 5);

    press(el, 'M');
    expect(video.muted).toBe(false);
  });

  it('the mute button toggles the same state as the shortcut', () => {
    const { el, video } = mountPlayer();
    click(q<HTMLButtonElement>(el, '.mute'));
    expect(video.muted).toBe(true);
    click(q<HTMLButtonElement>(el, '.mute'));
    expect(video.muted).toBe(false);
  });
});

describe('MatiqVideoPlayer — captions', () => {
  it('hides the captions control when no track is supplied', () => {
    const { el } = mountPlayer();
    expect(q<HTMLButtonElement>(el, '.cc-btn').hidden).toBe(true);
  });

  it('adds a track element and reveals the control when captions are set', () => {
    const { el, video } = mountPlayer({ captions: '/fixtures/clip.en.vtt', 'captions-lang': 'en' });
    const track = video.querySelector('track')!;
    expect(track.getAttribute('src')).toBe('/fixtures/clip.en.vtt');
    expect(track.getAttribute('srclang')).toBe('en');
    expect(q<HTMLButtonElement>(el, '.cc-btn').hidden).toBe(false);
  });

  it('C toggles the track between showing and hidden', () => {
    const { el, video } = mountPlayer({ captions: '/fixtures/clip.en.vtt' });
    const track = mockTextTrack(video, 'hidden');

    press(el, 'c');
    expect(track.mode).toBe('showing');

    press(el, 'C');
    expect(track.mode).toBe('hidden');
  });

  it('the captions button reflects the active state for styling', () => {
    const { el, video } = mountPlayer({ captions: '/fixtures/clip.en.vtt' });
    mockTextTrack(video, 'hidden');
    const button = q<HTMLButtonElement>(el, '.cc-btn');

    click(button);
    expect(button.classList.contains('active')).toBe(true);
    click(button);
    expect(button.classList.contains('active')).toBe(false);
  });

  it('replaces the previous track when the captions source changes', () => {
    const { el, video } = mountPlayer({ captions: '/fixtures/a.vtt' });
    el.setAttribute('captions', '/fixtures/b.vtt');
    const tracks = video.querySelectorAll('track');
    expect(tracks).toHaveLength(1);
    expect(tracks[0]!.getAttribute('src')).toBe('/fixtures/b.vtt');
  });

  it('toggling captions with no track present is a no-op rather than a crash', () => {
    const { el } = mountPlayer();
    expect(() => press(el, 'c')).not.toThrow();
  });
});

describe('MatiqVideoPlayer — fullscreen and picture-in-picture', () => {
  it('F requests fullscreen for the player and exits on a second press', () => {
    const { el } = mountPlayer();

    press(el, 'f');
    expect(fullscreen.current()).toBe(el);

    press(el, 'F');
    expect(fullscreen.current()).toBeNull();
  });

  it('the fullscreen button drives the same transition', () => {
    const { el } = mountPlayer();
    click(q<HTMLButtonElement>(el, '.fs'));
    expect(fullscreen.current()).toBe(el);
  });

  it('reveals the picture-in-picture control only where the API exists', () => {
    const { el } = mountPlayer();
    expect(q<HTMLButtonElement>(el, '.pip-btn').hidden).toBe(false);
  });
});

describe('MatiqVideoPlayer — keyboard shortcuts', () => {
  it('Space and K both toggle playback and prevent the page from scrolling', async () => {
    const { el, video } = mountPlayer();

    const spaceEvent = press(el, ' ');
    await flush();
    expect(video.paused).toBe(false);
    expect(spaceEvent.defaultPrevented).toBe(true);

    press(el, 'k');
    await flush();
    expect(video.paused).toBe(true);
  });

  it('arrow keys seek by five seconds from the host element', () => {
    const { el, video, media } = mountPlayer({}, 120);
    media.loadMetadata();

    press(el, 'ArrowRight');
    expect(video.currentTime).toBe(5);
    press(el, 'ArrowLeft');
    expect(video.currentTime).toBe(0);
  });

  it('ignores unrelated keys', async () => {
    const { el, video } = mountPlayer();
    press(el, 'q');
    await flush();
    expect(video.paused).toBe(true);
    expect(el.playbackState).toBe('idle');
  });
});

describe('MatiqVideoPlayer — scrub preview extension point', () => {
  it('shows a plain timestamp when no thumbnail provider is set', () => {
    const { el, media } = mountPlayer({}, 120);
    media.loadMetadata();
    const progress = q(el, '.progress');
    setElementRect(progress, { left: 0, width: 200, right: 200, height: 8, bottom: 8 });

    progress.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 100 }));

    expect(q(el, '.preview .t').textContent).toBe('01:00');
    expect(q<HTMLElement>(el, '.preview img').style.display).toBe('none');
  });

  it('asks the provider for a thumbnail at the scrubbed time', async () => {
    const { el, media } = mountPlayer({}, 120);
    media.loadMetadata();
    const provider = vi.fn((t: number) => `/thumbs/${Math.floor(t)}.jpg`);
    el.getPreviewThumbnail = provider;

    const progress = q(el, '.progress');
    setElementRect(progress, { left: 0, width: 200, right: 200, height: 8, bottom: 8 });
    progress.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 50 }));
    await flush();

    expect(provider).toHaveBeenCalledWith(30);
    expect(q<HTMLImageElement>(el, '.preview img').getAttribute('src')).toBe('/thumbs/30.jpg');
  });

  it('accepts an asynchronous provider', async () => {
    const { el, media } = mountPlayer({}, 120);
    media.loadMetadata();
    el.getPreviewThumbnail = async (t: number) => `/async/${Math.floor(t)}.jpg`;

    const progress = q(el, '.progress');
    setElementRect(progress, { left: 0, width: 200, right: 200, height: 8, bottom: 8 });
    progress.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 100 }));
    await flush(5);

    expect(q<HTMLImageElement>(el, '.preview img').getAttribute('src')).toBe('/async/60.jpg');
  });

  it('ignores a stale response that resolves after a newer scrub', async () => {
    const { el, media } = mountPlayer({}, 120);
    media.loadMetadata();
    const resolvers: Array<(v: string) => void> = [];
    el.getPreviewThumbnail = () => new Promise<string>((resolve) => { resolvers.push(resolve); });

    const progress = q(el, '.progress');
    setElementRect(progress, { left: 0, width: 200, right: 200, height: 8, bottom: 8 });
    progress.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 50 }));
    progress.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 150 }));

    // Resolve the newer request first, then the stale one.
    resolvers[1]!('/thumbs/newer.jpg');
    await flush(5);
    resolvers[0]!('/thumbs/stale.jpg');
    await flush(5);

    expect(q<HTMLImageElement>(el, '.preview img').getAttribute('src')).toBe('/thumbs/newer.jpg');
  });

  it('falls back to the timestamp when the provider returns nothing', async () => {
    const { el, media } = mountPlayer({}, 120);
    media.loadMetadata();
    el.getPreviewThumbnail = () => null;

    const progress = q(el, '.progress');
    setElementRect(progress, { left: 0, width: 200, right: 200, height: 8, bottom: 8 });
    progress.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 50 }));
    await flush();

    expect(q<HTMLElement>(el, '.preview img').style.display).toBe('none');
    expect(q(el, '.preview .t').textContent).toBe('00:30');
  });
});

describe('MatiqVideoPlayer — accessibility', () => {
  it('every control exposes an accessible name', () => {
    const { el } = mountPlayer({ captions: '/fixtures/clip.en.vtt' });
    const controls = qa<HTMLElement>(el, 'button, input, select');
    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) {
      expect(accessibleName(control), `<${control.tagName.toLowerCase()}> in the video player`).toBeTruthy();
    }
  });

  it('the progress bar is a labelled slider carrying its current value', () => {
    const { el, media } = mountPlayer({}, 120);
    media.loadMetadata();
    media.advanceTo(30);
    const progress = q(el, '.progress');
    expect(accessibleName(progress)).toBeTruthy();
    expect(progress.getAttribute('aria-valuenow')).toBe('25');
  });

  it('playback state is exposed as an attribute, not only as colour', () => {
    const { el, media } = mountPlayer();
    media.stall();
    expect(el.getAttribute('data-state')).toBe('buffering');
  });
});
