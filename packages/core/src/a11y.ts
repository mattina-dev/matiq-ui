/** Shared accessibility primitives: focus trapping, focus restoration, and
 * a visually-hidden live region for screen-reader announcements. Every
 * component that opens an overlay (date picker panel, video PiP, image
 * lightbox) uses the same trap/restore logic instead of reimplementing it. */

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function getFocusable(root: ParentNode): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null || el.getClientRects().length > 0,
  );
}

export interface FocusTrap {
  /** Detach the trap's keydown listener. Does not restore focus. */
  release: () => void;
}

/** Traps Tab/Shift+Tab focus cycling within `root` (typically a shadow root
 * or a container element). Call the returned `release()` when the overlay
 * closes. */
/** Resolves the focused element for any trap root.
 *
 * Only `Document` and `ShadowRoot` expose `activeElement`; on a plain element
 * it is `undefined`. Traps are usually rooted at an overlay element, so
 * reading it directly silently disabled the trap — the "is focus on the first
 * or last item?" test never matched and Tab escaped the overlay. Fall back to
 * the root's own document or shadow root, which is where focus is tracked. */
function activeElementFor(root: ParentNode): HTMLElement | null {
  const direct = (root as unknown as DocumentOrShadowRoot).activeElement;
  if (direct !== undefined) return direct as HTMLElement | null;
  const owner = (root as unknown as Node).getRootNode() as Document | ShadowRoot;
  return (owner.activeElement ?? null) as HTMLElement | null;
}

export function trapFocus(root: ParentNode & EventTarget): FocusTrap {
  const onKeydown = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const items = getFocusable(root);
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    const active = activeElementFor(root);

    if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };
  root.addEventListener('keydown', onKeydown as EventListener);
  return { release: () => root.removeEventListener('keydown', onKeydown as EventListener) };
}

/** Remembers `document.activeElement` and returns a function that restores
 * focus to it (a no-op if that element is gone). Use around any overlay
 * open/close cycle. */
export function rememberFocus(): () => void {
  const previous = document.activeElement as HTMLElement | null;
  return () => {
    if (previous && document.contains(previous) && typeof previous.focus === 'function') {
      previous.focus();
    }
  };
}

let liveRegion: HTMLElement | null = null;

function ensureLiveRegion(): HTMLElement {
  if (liveRegion && document.body.contains(liveRegion)) return liveRegion;
  const el = document.createElement('div');
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.setAttribute('aria-atomic', 'true');
  el.style.position = 'absolute';
  el.style.width = '1px';
  el.style.height = '1px';
  el.style.overflow = 'hidden';
  el.style.clip = 'rect(0 0 0 0)';
  el.style.whiteSpace = 'nowrap';
  document.body.appendChild(el);
  liveRegion = el;
  return el;
}

/** Announces a message to screen readers via a single shared visually-hidden
 * `aria-live="polite"` region appended to `document.body`. Safe to call
 * repeatedly; clears and re-sets the text so repeated identical messages
 * are still announced. */
export function announce(message: string): void {
  if (typeof document === 'undefined') return;
  const region = ensureLiveRegion();
  region.textContent = '';
  // Force a reflow so identical consecutive announcements still fire.
  void region.offsetWidth;
  region.textContent = message;
}
