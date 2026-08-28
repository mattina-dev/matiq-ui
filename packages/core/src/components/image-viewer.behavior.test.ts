import { afterEach, describe, expect, it } from 'vitest';
import '../index.js';
import type { MatiqImageViewer } from './image-viewer.js';
import type { ImageItem } from '../types.js';
import {
  cleanup, click, flush, flushAll, mount, press, q, qa, recordEvents,
} from '../../../../test/helpers/dom.js';
import {
  accessibleName, focusableWithin, lastAnnouncement, resetAnnouncements,
} from '../../../../test/helpers/a11y.js';
import { setImageLoadBehaviour } from '../../../../test/helpers/environment.js';

/**
 * Behaviour coverage for the gallery: selection, the lightbox lifecycle,
 * zoom, and the focus contract that makes an overlay usable by keyboard.
 */

const IMAGES: ImageItem[] = [
  { src: '/a-full.jpg', thumbnail: '/a-thumb.jpg', alt: 'A harbour at dawn', caption: 'Harbour' },
  { src: '/b-full.jpg', thumbnail: '/b-thumb.jpg', alt: 'A covered market', caption: 'Market' },
  { src: '/c-full.jpg', alt: 'An empty street', caption: 'Street' },
];

type Viewer = MatiqImageViewer;

async function mountViewer(images: ImageItem[] = IMAGES): Promise<Viewer> {
  const el = mount<Viewer>('matiq-image-viewer');
  el.images = images;
  await flush();
  return el;
}

function lightboxOpen(el: Viewer): boolean {
  return q(el, '.lightbox').classList.contains('open');
}

async function openLightbox(el: Viewer): Promise<void> {
  q<HTMLElement>(el, '.main').focus();
  press(q(el, '.main'), 'Enter');
  await flushAll();
}

async function closeLightbox(el: Viewer): Promise<void> {
  press(document, 'Escape');
  await flushAll();
}

afterEach(() => {
  setImageLoadBehaviour('load');
  resetAnnouncements();
  cleanup();
});

describe('MatiqImageViewer — loading and selection', () => {
  it('renders one thumbnail per image and shows the first by default', async () => {
    const el = await mountViewer();
    expect(qa(el, '.thumbs button')).toHaveLength(3);
    expect(el.currentIndex).toBe(0);
    expect(q<HTMLImageElement>(el, '.main img').getAttribute('src')).toBe('/a-full.jpg');
  });

  it('prefers a supplied thumbnail and falls back to the full image', async () => {
    const el = await mountViewer();
    const thumbs = qa<HTMLImageElement>(el, '.thumbs button img');
    expect(thumbs[0]!.getAttribute('src')).toBe('/a-thumb.jpg');
    expect(thumbs[2]!.getAttribute('src')).toBe('/c-full.jpg');
  });

  it('swaps the main image in only once it has loaded', async () => {
    const el = await mountViewer();
    const main = q<HTMLImageElement>(el, '.main img');
    expect(main.classList.contains('loaded')).toBe(true);
    expect(q(el, '.skeleton').classList.contains('hidden')).toBe(true);
  });

  it('keeps the loading placeholder visible when an image fails to load', async () => {
    const el = await mountViewer();
    setImageLoadBehaviour('error');
    click(qa<HTMLButtonElement>(el, '.thumbs button')[1]!);
    await flush();
    expect(q(el, '.skeleton').classList.contains('hidden')).toBe(false);
    expect(q<HTMLImageElement>(el, '.main img').classList.contains('loaded')).toBe(false);
  });

  it('selecting a thumbnail changes the image, the caption and the counter', async () => {
    const el = await mountViewer();
    click(qa<HTMLButtonElement>(el, '.thumbs button')[1]!);
    await flush();

    expect(el.currentIndex).toBe(1);
    expect(q<HTMLImageElement>(el, '.main img').getAttribute('src')).toBe('/b-full.jpg');
    expect(q(el, '.caption').textContent).toBe('Market');
    expect(q(el, '.main .counter').textContent).toBe('2 / 3');
  });

  it('does not emit change when images are assigned, only when the user navigates', async () => {
    // A change event for a render the user did not cause is misleading, and
    // can drive a controlled consumer that rebuilds its images array in
    // response into an update loop.
    const el = mount<Viewer>('matiq-image-viewer');
    const changes = recordEvents<{ index: number }>(el, 'change');
    el.images = IMAGES;
    await flush();
    expect(changes).toHaveLength(0);

    click(qa<HTMLButtonElement>(el, '.thumbs button')[1]!);
    await flush();
    expect(changes).toEqual([{ index: 1 }]);
  });

  it('emits change with the new index when the image changes', async () => {
    const el = await mountViewer();
    const changes = recordEvents<{ index: number }>(el, 'change');
    click(qa<HTMLButtonElement>(el, '.thumbs button')[2]!);
    await flush();
    expect(changes).toEqual([{ index: 2 }]);
  });

  it('replaces the gallery when a new array is assigned', async () => {
    const el = await mountViewer();
    el.images = [{ src: '/only.jpg', alt: 'Only' }];
    await flush();
    expect(qa(el, '.thumbs button')).toHaveLength(1);
    expect(el.currentIndex).toBe(0);
    expect(el.images).toHaveLength(1);
  });

  it('handles an empty gallery without rendering a broken image', async () => {
    const el = await mountViewer([]);
    expect(qa(el, '.thumbs button')).toHaveLength(0);
    expect(q<HTMLImageElement>(el, '.main img').getAttribute('src')).toBeFalsy();
  });

  it('ignores malformed image data rather than throwing', () => {
    const el = mount<Viewer>('matiq-image-viewer');
    el.setAttribute('images', 'not json at all');
    expect(el.images).toEqual([]);
    expect(qa(el, '.thumbs button')).toHaveLength(0);
  });
});

describe('MatiqImageViewer — next and previous', () => {
  it('the arrows step forward and back', async () => {
    const el = await mountViewer();
    click(q<HTMLButtonElement>(el, '.main .nav-arrow.next'));
    await flush();
    expect(el.currentIndex).toBe(1);

    click(q<HTMLButtonElement>(el, '.main .nav-arrow.prev'));
    await flush();
    expect(el.currentIndex).toBe(0);
  });

  it('wraps around at both ends', async () => {
    const el = await mountViewer();
    click(q<HTMLButtonElement>(el, '.main .nav-arrow.prev'));
    await flush();
    expect(el.currentIndex).toBe(2);

    click(q<HTMLButtonElement>(el, '.main .nav-arrow.next'));
    await flush();
    expect(el.currentIndex).toBe(0);
  });

  it('marks the active thumbnail for assistive technology', async () => {
    const el = await mountViewer();
    click(qa<HTMLButtonElement>(el, '.thumbs button')[1]!);
    await flush();
    const selected = qa(el, '.thumbs button').map((b) => b.getAttribute('aria-selected'));
    expect(selected).toEqual(['false', 'true', 'false']);
  });

  it('an arrow click does not also open the lightbox', async () => {
    const el = await mountViewer();
    click(q<HTMLButtonElement>(el, '.main .nav-arrow.next'));
    await flushAll();
    expect(lightboxOpen(el)).toBe(false);
  });
});

describe('MatiqImageViewer — lightbox', () => {
  it('opens on click and on Enter, and closes on Escape', async () => {
    const el = await mountViewer();

    click(q<HTMLElement>(el, '.main'));
    await flushAll();
    expect(lightboxOpen(el)).toBe(true);

    await closeLightbox(el);
    expect(lightboxOpen(el)).toBe(false);

    press(q(el, '.main'), 'Enter');
    await flushAll();
    expect(lightboxOpen(el)).toBe(true);
  });

  it('opens on Space from the main image', async () => {
    const el = await mountViewer();
    press(q(el, '.main'), ' ');
    await flushAll();
    expect(lightboxOpen(el)).toBe(true);
  });

  it('shows the current image, its alt text and its caption', async () => {
    const el = await mountViewer();
    click(qa<HTMLButtonElement>(el, '.thumbs button')[1]!);
    await flush();
    await openLightbox(el);

    const img = q<HTMLImageElement>(el, '.lightbox img');
    expect(img.getAttribute('src')).toBe('/b-full.jpg');
    expect(img.alt).toBe('A covered market');
    expect(q(el, '.lb-caption').textContent).toBe('Market');
    expect(q(el, '.lb-counter').textContent).toBe('2 / 3');
  });

  it('closes when the backdrop is clicked but not when the image is', async () => {
    const el = await mountViewer();
    await openLightbox(el);

    q(el, '.lightbox img').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flushAll();
    expect(lightboxOpen(el)).toBe(true);

    q(el, '.lightbox').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flushAll();
    expect(lightboxOpen(el)).toBe(false);
  });

  it('closes from the close button', async () => {
    const el = await mountViewer();
    await openLightbox(el);
    click(q<HTMLButtonElement>(el, '.lb-close'));
    await flushAll();
    expect(lightboxOpen(el)).toBe(false);
  });

  it('locks page scrolling while open and releases it on close', async () => {
    const el = await mountViewer();
    await openLightbox(el);
    expect(document.body.style.overflow).toBe('hidden');
    await closeLightbox(el);
    expect(document.body.style.overflow).toBe('');
  });

  it('arrow keys navigate between images while open', async () => {
    const el = await mountViewer();
    await openLightbox(el);

    press(document, 'ArrowRight');
    await flushAll();
    expect(el.currentIndex).toBe(1);
    expect(q<HTMLImageElement>(el, '.lightbox img').getAttribute('src')).toBe('/b-full.jpg');

    press(document, 'ArrowLeft');
    await flushAll();
    expect(el.currentIndex).toBe(0);
  });

  it('ignores document key presses while closed', async () => {
    const el = await mountViewer();
    press(document, 'ArrowRight');
    await flush();
    expect(el.currentIndex).toBe(0);
    expect(lightboxOpen(el)).toBe(false);
  });

  it('does nothing when there are no images to show', async () => {
    const el = await mountViewer([]);
    press(q(el, '.main'), 'Enter');
    await flushAll();
    expect(lightboxOpen(el)).toBe(false);
  });
});

describe('MatiqImageViewer — zoom', () => {
  it('clicking the lightbox image toggles zoom', async () => {
    const el = await mountViewer();
    await openLightbox(el);
    const img = q<HTMLImageElement>(el, '.lightbox img');

    click(img);
    expect(img.classList.contains('zoomed')).toBe(true);
    expect(img.style.transform).toContain('scale(2)');

    click(img);
    expect(img.classList.contains('zoomed')).toBe(false);
    expect(img.style.transform).toBe('');
  });

  it('the wheel zooms in and out within bounds', async () => {
    const el = await mountViewer();
    await openLightbox(el);
    const img = q<HTMLImageElement>(el, '.lightbox img');

    img.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
    expect(img.classList.contains('zoomed')).toBe(true);
    expect(img.style.transform).toContain('scale(2.25)');

    // Zooming out far past the minimum must settle at 1, not invert.
    for (let i = 0; i < 12; i += 1) {
      img.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }));
    }
    expect(img.classList.contains('zoomed')).toBe(false);
    expect(img.style.transform).toBe('');
  });

  it('does not exceed the maximum zoom level', async () => {
    const el = await mountViewer();
    await openLightbox(el);
    const img = q<HTMLImageElement>(el, '.lightbox img');

    for (let i = 0; i < 30; i += 1) {
      img.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
    }
    expect(img.style.transform).toContain('scale(4)');
  });

  it('blocks page scrolling while zooming so the page does not move underneath', async () => {
    const el = await mountViewer();
    await openLightbox(el);
    const wheel = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });
    q(el, '.lightbox img').dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(true);
  });

  it('resets zoom when the lightbox is reopened', async () => {
    const el = await mountViewer();
    await openLightbox(el);
    const img = q<HTMLImageElement>(el, '.lightbox img');
    click(img);
    expect(img.classList.contains('zoomed')).toBe(true);

    await closeLightbox(el);
    await openLightbox(el);

    expect(q<HTMLImageElement>(el, '.lightbox img').classList.contains('zoomed')).toBe(false);
    expect(q<HTMLImageElement>(el, '.lightbox img').style.transform).toBe('');
  });
});

describe('MatiqImageViewer — focus management', () => {
  it('moves focus into the lightbox when it opens', async () => {
    const el = await mountViewer();
    await openLightbox(el);
    expect(el.shadowRoot!.activeElement).toBe(q(el, '.lb-close'));
  });

  it('traps Tab within the lightbox, cycling from the last control to the first', async () => {
    const el = await mountViewer();
    await openLightbox(el);
    const lightbox = q(el, '.lightbox');
    const controls = focusableWithin(lightbox);
    expect(controls.length).toBeGreaterThan(1);

    controls.at(-1)!.focus();
    press(lightbox, 'Tab');
    expect(el.shadowRoot!.activeElement).toBe(controls[0]!);
  });

  it('traps Shift+Tab, cycling from the first control to the last', async () => {
    const el = await mountViewer();
    await openLightbox(el);
    const lightbox = q(el, '.lightbox');
    const controls = focusableWithin(lightbox);

    controls[0]!.focus();
    press(lightbox, 'Tab', { shiftKey: true });
    expect(el.shadowRoot!.activeElement).toBe(controls.at(-1)!);
  });

  it('returns focus to the element that opened it', async () => {
    const el = await mountViewer();
    const main = q<HTMLElement>(el, '.main');
    main.focus();
    expect(el.shadowRoot!.activeElement).toBe(main);

    await openLightbox(el);
    expect(el.shadowRoot!.activeElement).not.toBe(main);

    await closeLightbox(el);
    expect(el.shadowRoot!.activeElement).toBe(main);
  });

  it('releases the focus trap on close so the page is usable again', async () => {
    const el = await mountViewer();
    const outside = document.createElement('button');
    document.body.appendChild(outside);

    await openLightbox(el);
    await closeLightbox(el);

    outside.focus();
    press(q(el, '.lightbox'), 'Tab');
    expect(document.activeElement).toBe(outside);
  });

  it('closing an already-closed lightbox is a no-op', async () => {
    const el = await mountViewer();
    await closeLightbox(el);
    expect(lightboxOpen(el)).toBe(false);
    expect(document.body.style.overflow).toBe('');
  });
});

describe('MatiqImageViewer — accessibility', () => {
  it('every gallery control has an accessible name', async () => {
    const el = await mountViewer();
    for (const control of qa<HTMLElement>(el, 'button')) {
      expect(accessibleName(control), `<button> in the gallery`).toBeTruthy();
    }
  });

  it('thumbnails are labelled with their position in the gallery', async () => {
    const el = await mountViewer();
    const label = accessibleName(qa(el, '.thumbs button')[1]!);
    expect(label).toContain('2');
    expect(label).toContain('3');
  });

  it('applies alt text to the main image and the lightbox image alike', async () => {
    const el = await mountViewer();
    expect(q<HTMLImageElement>(el, '.main img').alt).toBe('A harbour at dawn');

    await openLightbox(el);
    expect(q<HTMLImageElement>(el, '.lightbox img').alt).toBe('A harbour at dawn');
  });

  it('treats a missing alt as decorative rather than inventing one', async () => {
    const el = await mountViewer([{ src: '/plain.jpg' }]);
    expect(q<HTMLImageElement>(el, '.main img').alt).toBe('');
  });

  it('thumbnail images are decorative, since their button carries the name', async () => {
    const el = await mountViewer();
    for (const img of qa<HTMLImageElement>(el, '.thumbs button img')) {
      expect(img.alt).toBe('');
    }
  });

  it('announces the new position when the user changes image', async () => {
    const el = await mountViewer();
    click(qa<HTMLButtonElement>(el, '.thumbs button')[1]!);
    await flush();

    const announced = lastAnnouncement();
    expect(announced).toContain('2');
    expect(announced).toContain('3');
    expect(announced).toContain('Market');
  });

  it('does not announce the initial image, which the user did not navigate to', async () => {
    resetAnnouncements();
    const el = await mountViewer();
    expect(el.currentIndex).toBe(0);
    expect(lastAnnouncement()).toBe('');
  });

  it('uses a single polite live region rather than one per component', async () => {
    await mountViewer();
    const second = mount<Viewer>('matiq-image-viewer');
    second.images = IMAGES;
    await flush();
    click(qa<HTMLButtonElement>(second, '.thumbs button')[1]!);
    await flush();

    expect(document.querySelectorAll('[aria-live]')).toHaveLength(1);
  });

  it('labels the lightbox as a named region', async () => {
    const el = await mountViewer();
    await openLightbox(el);
    expect(accessibleName(q(el, '.lightbox'))).toBeTruthy();
  });
});
