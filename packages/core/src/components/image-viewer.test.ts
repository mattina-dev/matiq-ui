import { afterEach, describe, expect, it } from 'vitest';
import '../index.js';
import type { MatiqImageViewer } from './image-viewer.js';

/**
 * Regression coverage for a real Shadow DOM focus bug found via the
 * Playwright smoke suite: closing the lightbox left focus stranded instead
 * of returning it to `.main` (the element that opened it). See
 * image-viewer.ts's `closeLightbox()`/`openedFromMain` comments for the
 * root-cause writeup — `document.activeElement` reports the shadow *host*
 * while focus is inside an open shadow root, and a generic "remember +
 * refocus the host" approach re-triggers the browser's delegatesFocus
 * "previously focused descendant" targeting, which fails silently once
 * that descendant (`.lb-close`) is hidden. The fix explicitly refocuses
 * `.main` instead of relying on that remembered snapshot.
 */

function mount(images: Array<{ src: string; alt?: string }>): MatiqImageViewer {
  const el = document.createElement('matiq-image-viewer') as MatiqImageViewer;
  document.body.appendChild(el);
  el.images = images;
  return el;
}

describe('MatiqImageViewer', () => {
  let el: MatiqImageViewer;

  afterEach(() => {
    el?.remove();
  });

  it('opens the lightbox on Enter and closes it on Escape', async () => {
    el = mount([{ src: 'a.jpg', alt: 'A' }, { src: 'b.jpg', alt: 'B' }]);
    const root = el.shadowRoot!;
    const main = root.querySelector<HTMLElement>('.main')!;
    main.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(root.querySelector('.lightbox')!.classList.contains('open')).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    // closeLightbox() waits on the (WAAPI-polyfilled) exit animation's
    // `finished` promise before flipping the class / restoring focus.
    await Promise.resolve();
    await Promise.resolve();
    expect(root.querySelector('.lightbox')!.classList.contains('open')).toBe(false);
  });

  it('returns focus to .main after the lightbox closes (regression: focus used to be stranded)', async () => {
    el = mount([{ src: 'a.jpg', alt: 'A' }]);
    const root = el.shadowRoot!;
    const main = root.querySelector<HTMLElement>('.main')!;

    main.focus();
    expect(root.activeElement).toBe(main);

    main.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(root.querySelector('.lightbox')!.classList.contains('open')).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await Promise.resolve();
    await Promise.resolve();
    expect(root.querySelector('.lightbox')!.classList.contains('open')).toBe(false);
    expect(root.activeElement).toBe(main);
  });

  it('el.images reflects assigned arrays (regression guard for the v0.1 blank-gallery bug)', () => {
    el = mount([{ src: 'a.jpg', alt: 'A' }, { src: 'b.jpg', alt: 'B' }, { src: 'c.jpg', alt: 'C' }]);
    expect(el.images.length).toBe(3);
    expect(el.shadowRoot!.querySelectorAll('.thumbs button').length).toBe(3);
  });
});
