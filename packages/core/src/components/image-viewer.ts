import { announce, trapFocus, type FocusTrap } from '../a11y.js';
import { scaleFadeIn, scaleFadeOut, whenDone } from '../animation.js';
import { getMessages, format } from '../i18n.js';
import type { ImageItem } from '../types.js';

const STYLE = `
  :host {
    --mn-accent: var(--matiq-accent, #2C5AA0);
    --mn-bg: var(--matiq-bg, #FFFFFF);
    --mn-surface: var(--matiq-surface, #F4F5F2);
    --mn-ink: var(--matiq-ink, #16202B);
    --mn-ink-muted: var(--matiq-ink-muted, #57626E);
    --mn-line: var(--matiq-line, #D6DBDA);
    --mn-dur: var(--matiq-duration-base, 180ms);
    display: block; font-family: var(--matiq-font, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);
  }
  .main {
    position: relative; aspect-ratio: 4 / 3; background: var(--mn-surface); border-radius: var(--matiq-radius-lg, 12px);
    overflow: hidden; border: 1px solid var(--mn-line); cursor: zoom-in;
  }
  .main img { width: 100%; height: 100%; object-fit: cover; display: block; opacity: 0; transition: opacity var(--mn-dur) ease; }
  .main img.loaded { opacity: 1; }
  .skeleton {
    position: absolute; inset: 0; background: linear-gradient(100deg, var(--mn-surface) 30%, var(--mn-line) 50%, var(--mn-surface) 70%);
    background-size: 200% 100%; animation: mn-shimmer 1.4s infinite;
  }
  .skeleton.hidden { display: none; }
  @keyframes mn-shimmer { to { background-position: -200% 0; } }
  @media (prefers-reduced-motion: reduce) { .skeleton { animation: none; } }
  .nav-arrow {
    position: absolute; top: 50%; transform: translateY(-50%); width: 34px; height: 34px; border-radius: 50%;
    background: rgba(20,20,20,.5); color: #fff; border: 0; cursor: pointer; display: flex; align-items: center; justify-content: center;
  }
  .nav-arrow.prev { inset-inline-start: 10px; } .nav-arrow.next { inset-inline-end: 10px; }
  .counter {
    position: absolute; bottom: 10px; inset-inline-start: 10px; background: rgba(20,20,20,.55); color: #fff;
    font-size: 11px; padding: 3px 8px; border-radius: 999px; font-variant-numeric: tabular-nums;
  }
  .caption { margin-top: 8px; font-size: 13px; color: var(--mn-ink-muted); min-height: 1.4em; }
  .thumbs { display: flex; gap: 8px; margin-top: 10px; overflow-x: auto; padding-bottom: 4px; }
  .thumbs button {
    flex: 0 0 auto; width: 56px; height: 56px; border-radius: 8px; overflow: hidden; padding: 0;
    border: 2px solid transparent; cursor: pointer; background: var(--mn-surface); position: relative;
  }
  .thumbs button.active { border-color: var(--mn-accent); }
  .thumbs button.active::after { content: ""; position: absolute; inset: 0; box-shadow: inset 0 0 0 1px #fff; border-radius: 6px; }
  .thumbs img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .thumbs button:focus-visible, .nav-arrow:focus-visible, .main:focus-visible { outline: 2px solid var(--mn-accent); outline-offset: 2px; }

  .lightbox {
    position: fixed; inset: 0; background: rgba(8,10,12,.92); z-index: var(--matiq-z-overlay, 100);
    display: none; align-items: center; justify-content: center; touch-action: none;
  }
  .lightbox.open { display: flex; }
  .lightbox .frame { max-width: 90vw; max-height: 88vh; overflow: hidden; touch-action: none; }
  .lightbox img {
    max-width: 90vw; max-height: 88vh; cursor: zoom-in; user-select: none; transition: transform .15s ease;
    transform-origin: center center; touch-action: none;
  }
  .lightbox img.zoomed { cursor: grab; touch-action: none; }
  .lightbox img.dragging { cursor: grabbing; transition: none; }
  .lb-close {
    position: absolute; top: 16px; inset-inline-start: 16px; width: 38px; height: 38px; border-radius: 50%;
    background: rgba(255,255,255,.1); color: #fff; border: 0; cursor: pointer; font-size: 18px;
  }
  .lb-counter { position: absolute; top: 16px; inset-inline-end: 16px; color: #fff; font-size: 12px; background: rgba(255,255,255,.1); padding: 6px 10px; border-radius: 999px; font-variant-numeric: tabular-nums; }
  .lb-nav { position: absolute; top: 50%; transform: translateY(-50%); width: 44px; height: 44px; border-radius: 50%; background: rgba(255,255,255,.12); color: #fff; border: 0; cursor: pointer; font-size: 20px; }
  .lb-nav.prev { inset-inline-start: 16px; } .lb-nav.next { inset-inline-end: 16px; }
  .lb-caption { position: absolute; bottom: 20px; color: #fff; font-size: 13px; opacity: .8; }
  .lb-close:focus-visible, .lb-nav:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
`;

const TEMPLATE = document.createElement('template');
TEMPLATE.innerHTML = `
<style>${STYLE}</style>
<div class="main" part="main" tabindex="0" role="button">
  <div class="skeleton"></div>
  <img alt="" />
  <button class="nav-arrow prev" type="button">‹</button>
  <button class="nav-arrow next" type="button">›</button>
  <span class="counter"></span>
</div>
<div class="caption"></div>
<div class="thumbs" role="tablist"></div>

<div class="lightbox" role="dialog" aria-modal="true">
  <button class="lb-close" type="button">×</button>
  <span class="lb-counter"></span>
  <button class="lb-nav prev" type="button">‹</button>
  <div class="frame"><img alt="" /></div>
  <button class="lb-nav next" type="button">›</button>
  <span class="lb-caption"></span>
</div>
`;

export class MatiqImageViewer extends HTMLElement {
  static get observedAttributes() { return ['images']; }

  private root: ShadowRoot;
  private items: ImageItem[] = [];
  private index = 0;
  private zoomed = false;
  private zoomScale = 2;
  private trap: FocusTrap | null = null;
  private openedFromMain = false;

  private mainImg!: HTMLImageElement;
  private skeleton!: HTMLElement;
  private captionEl!: HTMLElement;
  private counterEl!: HTMLElement;
  private thumbsEl!: HTMLElement;
  private lightbox!: HTMLElement;
  private lbImg!: HTMLImageElement;
  private lbCaption!: HTMLElement;
  private lbCounter!: HTMLElement;
  private mainEl!: HTMLElement;
  private docKeyHandler = (e: KeyboardEvent) => this.onDocKeydown(e);

  constructor() {
    super();
    // `delegatesFocus: true` is the fix for a real Shadow DOM focus-restore
    // bug: without it, `document.activeElement` while focus is inside this
    // shadow tree reports the *host* element, and calling `.focus()` on a
    // non-delegating host is a no-op (it does not move focus back into the
    // shadow tree). With delegation on, `host.focus()` forwards focus to the
    // shadow tree's first focusable element (`.main`, which precedes the
    // thumbnail buttons and the lightbox controls in tree order), so
    // `rememberFocus()`/`restoreFocus()` in closeLightbox() correctly lands
    // focus back on `.main` rather than stranding it on the host.
    this.root = this.attachShadow({ mode: 'open', delegatesFocus: true });
    this.root.appendChild(TEMPLATE.content.cloneNode(true));
  }

  connectedCallback(): void {
    this.mainImg = this.root.querySelector('.main img')!;
    this.skeleton = this.root.querySelector('.skeleton')!;
    this.captionEl = this.root.querySelector('.caption')!;
    this.counterEl = this.root.querySelector('.main .counter')!;
    this.thumbsEl = this.root.querySelector('.thumbs')!;
    this.lightbox = this.root.querySelector('.lightbox')!;
    this.lbImg = this.lightbox.querySelector('img')!;
    this.lbCaption = this.root.querySelector('.lb-caption')!;
    this.lbCounter = this.root.querySelector('.lb-counter')!;
    this.mainEl = this.root.querySelector('.main')!;

    const t = getMessages().imageViewer;
    this.mainEl.setAttribute('aria-label', t.zoomImage);
    this.thumbsEl.setAttribute('aria-label', t.thumbnails);
    this.lightbox.setAttribute('aria-label', t.fullscreenView);
    this.root.querySelector('.lb-close')!.setAttribute('aria-label', t.close);
    this.root.querySelector('.main .nav-arrow.prev')!.setAttribute('aria-label', t.previousImage);
    this.root.querySelector('.main .nav-arrow.next')!.setAttribute('aria-label', t.nextImage);
    this.root.querySelector('.lb-nav.prev')!.setAttribute('aria-label', t.previousImage);
    this.root.querySelector('.lb-nav.next')!.setAttribute('aria-label', t.nextImage);

    this.parseItems();
    this.renderThumbs();
    this.show(0, { silent: true });

    this.mainEl.addEventListener('click', () => this.openLightbox());
    this.mainEl.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.openLightbox(); } });
    // `.prev` always steps to the previous image (-1) and `.next` to the next
    // (+1) — a semantic, not visual, direction. CSS logical properties above
    // handle mirroring the on-screen position for `dir="rtl"` automatically.
    this.root.querySelector('.main .nav-arrow.prev')!.addEventListener('click', (e) => { e.stopPropagation(); this.step(-1); });
    this.root.querySelector('.main .nav-arrow.next')!.addEventListener('click', (e) => { e.stopPropagation(); this.step(1); });
    this.root.querySelector('.lb-close')!.addEventListener('click', () => this.closeLightbox());
    this.root.querySelector('.lb-nav.prev')!.addEventListener('click', () => { this.step(-1); this.openLightbox({ keepFocus: true }); });
    this.root.querySelector('.lb-nav.next')!.addEventListener('click', () => { this.step(1); this.openLightbox({ keepFocus: true }); });
    this.lightbox.addEventListener('click', (e) => { if (e.target === this.lightbox) this.closeLightbox(); });
    this.lbImg.addEventListener('click', () => this.toggleZoom());
    this.lbImg.addEventListener('dblclick', () => this.toggleZoom());
    this.lbImg.addEventListener('pointerdown', (e) => this.startPan(e));
    this.lbImg.addEventListener('wheel', (e) => this.onWheelZoom(e), { passive: false });

    document.addEventListener('keydown', this.docKeyHandler);
  }

  disconnectedCallback(): void {
    document.removeEventListener('keydown', this.docKeyHandler);
    this.trap?.release();
  }

  attributeChangedCallback(name: string): void {
    if (!this.mainEl) return;
    if (name === 'images') { this.parseItems(); this.renderThumbs(); this.show(0, { silent: true }); }
  }

  /** Allow `el.images = [...]` in plain JS, not just the `images="[...]"` attribute. */
  get images(): ImageItem[] { return this.items; }
  set images(v: ImageItem[]) { this.setAttribute('images', JSON.stringify(v || [])); }

  get currentIndex(): number { return this.index; }

  private parseItems(): void {
    try { this.items = JSON.parse(this.getAttribute('images') || '[]'); }
    catch { this.items = []; }
  }

  private renderThumbs(): void {
    const t = getMessages().imageViewer;
    this.thumbsEl.innerHTML = this.items.map((it, i) => `
      <button type="button" data-i="${i}" role="tab" aria-selected="${i === this.index}" aria-label="${format(t.thumbnailLabel, { index: i + 1, total: this.items.length })}">
        <img src="${it.thumbnail || it.src}" alt="" loading="lazy" />
      </button>`).join('');
    this.thumbsEl.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      b.addEventListener('click', () => this.show(Number(b.dataset.i)));
    });
  }

  private show(i: number, opts: { silent?: boolean } = {}): void {
    if (!this.items.length) return;
    this.index = (i + this.items.length) % this.items.length;
    const item = this.items[this.index]!;
    this.skeleton.classList.remove('hidden');
    this.mainImg.classList.remove('loaded');
    const img = new Image();
    img.onload = () => {
      this.mainImg.src = item.src;
      this.mainImg.alt = item.alt || '';
      this.mainImg.classList.add('loaded');
      this.skeleton.classList.add('hidden');
    };
    img.src = item.src;
    this.captionEl.textContent = item.caption || '';
    this.counterEl.textContent = `${this.index + 1} / ${this.items.length}`;
    this.thumbsEl.querySelectorAll('button').forEach((b, idx) => {
      b.classList.toggle('active', idx === this.index);
      b.setAttribute('aria-selected', String(idx === this.index));
    });
    // `silent` marks the programmatic paths — the initial render and a new
    // `images` assignment — as opposed to the user stepping through the
    // gallery. Neither announces, and neither reports a change: emitting one
    // for a render the user did not cause is misleading, and it can drive a
    // controlled consumer that rebuilds its `images` array in response into
    // an update loop.
    if (!opts.silent) {
      this.dispatchEvent(new CustomEvent('change', { detail: { index: this.index }, bubbles: true, composed: true }));
      const t = getMessages().imageViewer;
      const base = format(t.imageAnnouncement, { index: this.index + 1, total: this.items.length });
      announce(item.caption ? `${base}: ${item.caption}` : base);
    }
  }

  private step(dir: number): void { this.show(this.index + dir); }

  private openLightbox(opts: { keepFocus?: boolean } = {}): void {
    if (!this.items.length) return;
    const item = this.items[this.index]!;
    this.lbImg.src = item.src;
    this.lbImg.alt = item.alt || '';
    this.lbCaption.textContent = item.caption || '';
    this.lbCounter.textContent = `${this.index + 1} / ${this.items.length}`;
    this.lbImg.classList.remove('zoomed');
    this.lbImg.style.transform = '';
    this.zoomed = false;

    if (!this.lightbox.classList.contains('open')) {
      // The lightbox is only ever opened by interacting with `.main` (click
      // or Enter/Space) — the `lb-nav`/keyboard-arrow paths re-invoke this
      // with `keepFocus: true` and never flip this flag. So "the triggering
      // element" is always `.main`, and we restore focus there explicitly on
      // close rather than snapshotting `document.activeElement`: while this
      // shadow root delegates focus, a plain `.focus()` call restores the
      // browser's internally-remembered "previously focused descendant"
      // first — which, right after we hide `.lb-close` via `display:none`,
      // is no longer focusable and silently drops focus instead of falling
      // back to `.main`.
      if (!opts.keepFocus) this.openedFromMain = true;
      this.lightbox.classList.add('open');
      scaleFadeIn(this.lightbox.querySelector('.frame')!, { duration: 200 });
      this.trap = trapFocus(this.lightbox);
      window.setTimeout(() => this.root.querySelector<HTMLButtonElement>('.lb-close')?.focus(), 0);
      document.body.style.overflow = 'hidden';
    }
  }

  private closeLightbox(): void {
    if (!this.lightbox.classList.contains('open')) return;
    this.trap?.release();
    this.trap = null;
    document.body.style.overflow = '';
    const frame = this.lightbox.querySelector('.frame');
    const anim = frame ? scaleFadeOut(frame, { duration: 160 }) : null;
    const finish = () => {
      this.lightbox.classList.remove('open');
      if (this.openedFromMain) this.mainEl.focus();
      this.openedFromMain = false;
    };
    if (anim) whenDone(anim).then(finish);
    else finish();
  }

  private toggleZoom(): void {
    this.zoomed = !this.zoomed;
    this.lbImg.classList.toggle('zoomed', this.zoomed);
    this.lbImg.style.transform = this.zoomed ? `scale(${this.zoomScale})` : '';
  }

  private onWheelZoom(e: WheelEvent): void {
    e.preventDefault();
    this.zoomScale = Math.min(4, Math.max(1, this.zoomScale + (e.deltaY < 0 ? 0.25 : -0.25)));
    this.zoomed = this.zoomScale > 1;
    this.lbImg.classList.toggle('zoomed', this.zoomed);
    this.lbImg.style.transform = this.zoomed ? `scale(${this.zoomScale})` : '';
  }

  private startPan(e: PointerEvent): void {
    if (!this.zoomed) return;
    const img = this.lbImg;
    img.classList.add('dragging');
    const startX = e.clientX; const startY = e.clientY;
    const match = /translate\(([-.\d]+)px,\s*([-.\d]+)px\)/.exec(img.style.transform);
    const baseX = match ? parseFloat(match[1]!) || 0 : 0;
    const baseY = match ? parseFloat(match[2]!) || 0 : 0;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX; const dy = ev.clientY - startY;
      img.style.transform = `translate(${baseX + dx}px, ${baseY + dy}px) scale(${this.zoomScale})`;
    };
    const onUp = () => {
      img.classList.remove('dragging');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  private onDocKeydown(e: KeyboardEvent): void {
    if (!this.lightbox.classList.contains('open')) return;
    if (e.key === 'Escape') this.closeLightbox();
    if (e.key === 'ArrowRight') { this.step(1); this.openLightbox({ keepFocus: true }); }
    if (e.key === 'ArrowLeft') { this.step(-1); this.openLightbox({ keepFocus: true }); }
  }
}

if (!customElements.get('matiq-image-viewer')) {
  customElements.define('matiq-image-viewer', MatiqImageViewer);
}
