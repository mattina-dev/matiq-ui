import { afterEach, describe, expect, it } from 'vitest';
import { announce, rememberFocus, trapFocus } from './a11y.js';
import { cleanup, press, track } from '../../../test/helpers/dom.js';
import { lastAnnouncement, liveRegion, resetAnnouncements } from '../../../test/helpers/a11y.js';

/**
 * Direct coverage for the shared accessibility primitives. Every overlay in
 * the library delegates to these, so a defect here is a defect in every
 * component at once — which is exactly how the trap root bug below went
 * unnoticed.
 */

interface Fixture {
  root: ParentNode & EventTarget;
  buttons: HTMLButtonElement[];
  activeElement(): Element | null;
}

/** Builds a trap rooted at a plain element, as the image viewer does. */
function elementRootFixture(): Fixture {
  const host = document.createElement('div');
  document.body.appendChild(host);
  track(host);
  host.innerHTML = '<button>one</button><button>two</button><button>three</button>';
  const buttons = [...host.querySelectorAll('button')];
  return { root: host, buttons, activeElement: () => document.activeElement };
}

/** Builds a trap rooted at a shadow root. */
function shadowRootFixture(): Fixture {
  const host = document.createElement('div');
  document.body.appendChild(host);
  track(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<button>one</button><button>two</button><button>three</button>';
  const buttons = [...root.querySelectorAll('button')];
  return { root, buttons, activeElement: () => root.activeElement };
}

afterEach(() => {
  resetAnnouncements();
  cleanup();
});

describe('trapFocus', () => {
  /**
   * Regression: the trap read `activeElement` straight off its root, but only
   * Document and ShadowRoot expose it — on a plain element it is `undefined`.
   * The "is focus on the first or last item?" comparison therefore never
   * matched, preventDefault never ran, and Tab escaped the overlay entirely.
   */
  it.each([
    ['a plain element root', elementRootFixture],
    ['a shadow root', shadowRootFixture],
  ])('cycles Tab from the last item to the first with %s', (_label, build) => {
    const { root, buttons, activeElement } = build();
    const trap = trapFocus(root);

    buttons.at(-1)!.focus();
    const event = press(root, 'Tab');

    expect(event.defaultPrevented).toBe(true);
    expect(activeElement()).toBe(buttons[0]);
    trap.release();
  });

  it.each([
    ['a plain element root', elementRootFixture],
    ['a shadow root', shadowRootFixture],
  ])('cycles Shift+Tab from the first item to the last with %s', (_label, build) => {
    const { root, buttons, activeElement } = build();
    const trap = trapFocus(root);

    buttons[0]!.focus();
    const event = press(root, 'Tab', { shiftKey: true });

    expect(event.defaultPrevented).toBe(true);
    expect(activeElement()).toBe(buttons.at(-1));
    trap.release();
  });

  it('lets Tab through in the middle of the sequence, leaving it to the browser', () => {
    const { root, buttons } = elementRootFixture();
    const trap = trapFocus(root);

    buttons[1]!.focus();
    const event = press(root, 'Tab');

    expect(event.defaultPrevented).toBe(false);
    trap.release();
  });

  it('ignores keys other than Tab', () => {
    const { root, buttons } = elementRootFixture();
    const trap = trapFocus(root);

    buttons.at(-1)!.focus();
    const event = press(root, 'ArrowRight');

    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(buttons.at(-1));
    trap.release();
  });

  it('stops trapping once released', () => {
    const { root, buttons } = elementRootFixture();
    const trap = trapFocus(root);
    trap.release();

    buttons.at(-1)!.focus();
    const event = press(root, 'Tab');

    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(buttons.at(-1));
  });

  it('recomputes the focusable set, so controls added later are included', () => {
    const { root, buttons } = elementRootFixture();
    const trap = trapFocus(root);

    const added = document.createElement('button');
    added.textContent = 'four';
    (root as HTMLElement).appendChild(added);

    added.focus();
    press(root, 'Tab');
    expect(document.activeElement).toBe(buttons[0]);
    trap.release();
  });

  it('skips disabled controls, which a keyboard user cannot reach', () => {
    const { root, buttons } = elementRootFixture();
    buttons.at(-1)!.disabled = true;
    const trap = trapFocus(root);

    buttons[1]!.focus();
    const event = press(root, 'Tab');

    // The second button is now the last reachable one, so Tab must wrap.
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(buttons[0]);
    trap.release();
  });

  it('does nothing when there is nothing focusable to trap', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    track(host);
    const trap = trapFocus(host);

    const event = press(host, 'Tab');

    expect(event.defaultPrevented).toBe(false);
    trap.release();
  });
});

describe('rememberFocus', () => {
  it('restores focus to the element that was focused when it was called', () => {
    const before = document.createElement('button');
    const after = document.createElement('button');
    document.body.append(before, after);
    track(before);
    track(after);

    before.focus();
    const restore = rememberFocus();
    after.focus();
    expect(document.activeElement).toBe(after);

    restore();
    expect(document.activeElement).toBe(before);
  });

  it('is a no-op when the remembered element has since been removed', () => {
    const temporary = document.createElement('button');
    document.body.appendChild(temporary);
    temporary.focus();
    const restore = rememberFocus();

    temporary.remove();

    expect(() => restore()).not.toThrow();
  });
});

describe('announce', () => {
  it('creates exactly one polite, atomic live region', () => {
    announce('first message');
    const region = liveRegion();

    expect(region).not.toBeNull();
    expect(region!.getAttribute('role')).toBe('status');
    expect(region!.getAttribute('aria-live')).toBe('polite');
    expect(region!.getAttribute('aria-atomic')).toBe('true');
    expect(lastAnnouncement()).toBe('first message');
  });

  it('reuses the same region across calls rather than stacking them up', () => {
    announce('one');
    announce('two');
    announce('three');

    expect(document.querySelectorAll('[aria-live]')).toHaveLength(1);
    expect(lastAnnouncement()).toBe('three');
  });

  it('re-announces an identical consecutive message', () => {
    announce('same');
    expect(lastAnnouncement()).toBe('same');
    announce('same');
    expect(lastAnnouncement()).toBe('same');
  });

  it('is visually hidden rather than removed from the accessibility tree', () => {
    announce('hello');
    const region = liveRegion()!;

    expect(region.hidden).toBe(false);
    expect(region.getAttribute('aria-hidden')).toBeNull();
    expect(region.style.position).toBe('absolute');
    expect(region.style.width).toBe('1px');
  });

  it('recreates the region if it has been removed from the document', () => {
    announce('one');
    liveRegion()!.remove();

    announce('two');

    expect(liveRegion()).not.toBeNull();
    expect(lastAnnouncement()).toBe('two');
  });
});
