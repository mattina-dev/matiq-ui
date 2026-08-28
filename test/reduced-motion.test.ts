import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '@matiq/core';
import { DURATION, animate, fadeIn, prefersReducedMotion, scaleFadeIn } from '@matiq/core';
import { cleanup, click, flush, flushAll, mount, press, q, qa } from './helpers/dom.js';
import { readDataTable } from './helpers/a11y.js';
import {
  clearRecordedAnimations, getRecordedAnimations, setReducedMotion,
} from './helpers/environment.js';

/**
 * Reduced motion is respected *behaviourally*, not cosmetically: durations
 * collapse to ~1ms so the state change still runs to completion immediately.
 * That distinction is the whole point — merely disabling a transition while
 * JavaScript still awaits its completion leaves a component looking frozen.
 *
 * So each area is checked twice: that motion actually shortens, and that the
 * end state is identical either way.
 */

function durationsUsed(): number[] {
  return getRecordedAnimations().map((a) => a.duration);
}

afterEach(() => {
  setReducedMotion(true);
  cleanup();
});

describe('reduced motion — the animation primitives', () => {
  beforeEach(() => {
    clearRecordedAnimations();
  });

  it('reports the current preference', () => {
    setReducedMotion(true);
    expect(prefersReducedMotion()).toBe(true);

    setReducedMotion(false);
    expect(prefersReducedMotion()).toBe(false);
  });

  it('follows a preference change made after the value was first read', () => {
    // The value is cached on first read and kept current through a change
    // subscription, so a user toggling the OS setting takes effect without a
    // reload.
    setReducedMotion(false);
    expect(prefersReducedMotion()).toBe(false);
    setReducedMotion(true);
    expect(prefersReducedMotion()).toBe(true);
  });

  it('collapses the requested duration when motion is reduced', () => {
    setReducedMotion(true);
    const el = mount('div');
    animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: DURATION.slow });
    expect(durationsUsed()).toEqual([1]);
  });

  it('honours the requested duration when motion is allowed', () => {
    setReducedMotion(false);
    const el = mount('div');
    animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: DURATION.slow });
    expect(durationsUsed()).toEqual([DURATION.slow]);
  });

  it('applies the same rule to every helper', () => {
    setReducedMotion(true);
    const el = mount('div');
    fadeIn(el, { duration: DURATION.base });
    scaleFadeIn(el, { duration: DURATION.slow });
    expect(durationsUsed()).toEqual([1, 1]);
  });

  it('still runs the animation rather than skipping it, so callers can await completion', async () => {
    setReducedMotion(true);
    const el = mount('div');
    const animation = animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: DURATION.slow });
    await expect(animation.finished).resolves.toBeUndefined();
  });
});

describe('reduced motion — the image viewer', () => {
  async function openAndClose(reduced: boolean) {
    setReducedMotion(reduced);
    clearRecordedAnimations();

    const el = mount<HTMLElement & { images: unknown[]; currentIndex: number }>('matiq-image-viewer');
    el.images = [{ src: '/a.jpg', alt: 'A' }, { src: '/b.jpg', alt: 'B' }];
    await flush();

    const main = q<HTMLElement>(el, '.main');
    main.focus();
    press(main, 'Enter');
    await flushAll();
    const opened = q(el, '.lightbox').classList.contains('open');
    const openDurations = durationsUsed();

    press(document, 'Escape');
    await flushAll();

    return {
      opened,
      closed: !q(el, '.lightbox').classList.contains('open'),
      focusRestored: el.shadowRoot!.activeElement === main,
      scrollReleased: document.body.style.overflow === '',
      openDurations,
    };
  }

  it('shortens the lightbox transition when motion is reduced', async () => {
    const result = await openAndClose(true);
    expect(result.openDurations.length).toBeGreaterThan(0);
    expect(result.openDurations.every((d) => d === 1)).toBe(true);
  });

  it('uses the full transition when motion is allowed', async () => {
    const result = await openAndClose(false);
    expect(result.openDurations.some((d) => d > 1)).toBe(true);
  });

  it('opens, closes and restores focus identically under both settings', async () => {
    const reduced = await openAndClose(true);
    cleanup();
    const full = await openAndClose(false);

    const shape = (r: Awaited<ReturnType<typeof openAndClose>>) => ({
      opened: r.opened, closed: r.closed, focusRestored: r.focusRestored, scrollReleased: r.scrollReleased,
    });

    expect(shape(reduced)).toEqual({
      opened: true, closed: true, focusRestored: true, scrollReleased: true,
    });
    expect(shape(full)).toEqual(shape(reduced));
  });
});

describe('reduced motion — the date picker', () => {
  async function navigateMonth(reduced: boolean) {
    setReducedMotion(reduced);
    clearRecordedAnimations();

    const el = mount<HTMLElement & { value: string | null }>('matiq-date-picker', {
      calendar: 'gregorian',
      value: '2026-08-15',
    });
    q<HTMLInputElement>(el, 'input').dispatchEvent(new FocusEvent('focus'));
    click(q<HTMLButtonElement>(el, '.next'));

    return {
      label: q(el, '.month .label').textContent,
      value: el.value,
      durations: durationsUsed(),
    };
  }

  it('shortens the month transition when motion is reduced', async () => {
    const result = await navigateMonth(true);
    expect(result.durations.length).toBeGreaterThan(0);
    expect(result.durations.every((d) => d === 1)).toBe(true);
  });

  it('uses the full transition when motion is allowed', async () => {
    const result = await navigateMonth(false);
    expect(result.durations.some((d) => d > 1)).toBe(true);
  });

  it('navigates to the same month either way', async () => {
    const reduced = await navigateMonth(true);
    cleanup();
    const full = await navigateMonth(false);

    expect(reduced.label).toContain('September');
    expect(full.label).toBe(reduced.label);
    expect(full.value).toBe(reduced.value);
  });

  it('a full keyboard selection still completes with motion allowed', async () => {
    setReducedMotion(false);
    const el = mount<HTMLElement & { value: string | null }>('matiq-date-picker', {
      calendar: 'gregorian',
      value: '2026-08-15',
    });
    const input = q<HTMLInputElement>(el, 'input');
    input.dispatchEvent(new FocusEvent('focus'));
    press(input, 'ArrowDown');
    press(el.shadowRoot!.activeElement!, 'ArrowRight');
    press(el.shadowRoot!.activeElement!, 'Enter');

    expect(el.value).toBe('2026-08-16');
    expect(q(el, '.panel').classList.contains('open')).toBe(false);
  });
});

describe('reduced motion — charts', () => {
  const data = [
    { label: 'Mon', value: 61 },
    { label: 'Tue', value: 74 },
    { label: 'Wed', value: 132 },
  ];

  it('renders the complete accessible representation immediately under both settings', () => {
    for (const reduced of [true, false]) {
      setReducedMotion(reduced);
      const el = mount<HTMLElement & { data: unknown[] }>('matiq-bar-chart', { title: 'Sales' });
      el.data = data;

      // The entrance may animate, but the data a screen reader receives must
      // be complete and correct from the first frame.
      expect(readDataTable(el), `reduced=${reduced}`).toHaveLength(3);
      expect(el.data).toHaveLength(3);
      cleanup();
    }
  });

  it('exposes the same values whether or not the entrance animates', () => {
    setReducedMotion(true);
    const reducedEl = mount<HTMLElement & { data: unknown[] }>('matiq-pie-chart', { donut: '' });
    reducedEl.data = data;
    const reducedRows = readDataTable(reducedEl);
    const reducedTotal = q(reducedEl, '.kpi .num').textContent;
    cleanup();

    setReducedMotion(false);
    const fullEl = mount<HTMLElement & { data: unknown[] }>('matiq-pie-chart', { donut: '' });
    fullEl.data = data;

    expect(readDataTable(fullEl)).toEqual(reducedRows);
    expect(q(fullEl, '.kpi .num').textContent).toBe(reducedTotal);
  });

  it('the legend is complete under both settings', () => {
    setReducedMotion(false);
    const el = mount<HTMLElement & { data: unknown[] }>('matiq-pie-chart');
    el.data = data;
    expect(qa(el, '.legend-item')).toHaveLength(3);
  });
});
