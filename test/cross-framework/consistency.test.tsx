import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADAPTERS, type Instance } from './adapters.js';
import { cleanup, click, flush, flushAll, press, q, qa } from '../helpers/dom.js';
import { lastAnnouncement, readDataTable, resetAnnouncements } from '../helpers/a11y.js';
import { mockMedia } from '../helpers/media.js';

/**
 * Cross-framework consistency.
 *
 * Matiq's central claim is that React and Vue are integration layers over one
 * implementation, so the same interaction must produce the same result in all
 * three usage modes. Each test here runs one script through every adapter and
 * compares the outcomes to each other, rather than to a hardcoded expectation
 * per framework — a difference between modes fails the test regardless of
 * which mode is "right".
 */

const FIXED_NOW = new Date('2026-08-28T10:00:00Z');

const live: Instance[] = [];

async function mountAll(component: Parameters<(typeof ADAPTERS)[0]['mount']>[0], props: Record<string, unknown>) {
  const instances = await Promise.all(ADAPTERS.map(async (adapter) => ({
    name: adapter.name,
    instance: await adapter.mount(component, props),
  })));
  instances.forEach(({ instance }) => live.push(instance));
  return instances;
}

/**
 * Runs `script` against every mode and asserts each mode produced the same
 * observable result. Reports which modes disagreed, not merely that they did.
 */
async function expectConsistent<T>(
  component: Parameters<(typeof ADAPTERS)[0]['mount']>[0],
  props: Record<string, unknown>,
  script: (instance: Instance) => Promise<T> | T,
): Promise<T> {
  const mounted = await mountAll(component, props);
  const results: Array<{ name: string; value: T }> = [];

  for (const { name, instance } of mounted) {
    resetAnnouncements();
    results.push({ name, value: await script(instance) });
  }

  const [reference, ...rest] = results;
  for (const other of rest) {
    expect(
      other.value,
      `${other.name} behaved differently from ${reference!.name}`,
    ).toEqual(reference!.value);
  }
  return reference!.value;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FIXED_NOW);
});

afterEach(() => {
  vi.useRealTimers();
  live.forEach((instance) => { try { instance.unmount(); } catch { /* already gone */ } });
  live.length = 0;
  resetAnnouncements();
  cleanup();
});

describe('cross-framework — the same element backs every mode', () => {
  it('mounts the identical custom element class in all three modes', async () => {
    const mounted = await mountAll('DatePicker', { calendar: 'gregorian' });
    const constructors = mounted.map(({ instance }) => instance.el.constructor);
    expect(new Set(constructors).size).toBe(1);
  });

  it('produces the same shadow structure in all three modes', async () => {
    const structure = await expectConsistent('BarChart', { title: 'Sales', data: [{ label: 'a', value: 1 }] }, (i) => (
      qa(i.el, '*').map((n) => n.tagName.toLowerCase()).join(',')
    ));
    expect(structure).toContain('canvas');
  });
});

describe('cross-framework — date picker', () => {
  it('selecting the same day yields the same value and event payload', async () => {
    const outcome = await expectConsistent(
      'DatePicker',
      { calendar: 'gregorian', value: '2026-08-15' },
      (i) => {
        q<HTMLInputElement>(i.el, 'input').dispatchEvent(new FocusEvent('focus'));
        qa<HTMLButtonElement>(i.el, '.day').find((b) => b.dataset.iso === '2026-08-20')!.click();
        return {
          value: (i.el as unknown as { value: string }).value,
          input: q<HTMLInputElement>(i.el, 'input').value,
          events: i.events(),
        };
      },
    );

    expect(outcome.value).toBe('2026-08-20');
    expect(outcome.events).toEqual([{ value: '2026-08-20', calendar: 'gregorian' }]);
  });

  it('the same keyboard sequence moves focus to the same day', async () => {
    const outcome = await expectConsistent(
      'DatePicker',
      { calendar: 'gregorian', value: '2026-08-15' },
      (i) => {
        const input = q<HTMLInputElement>(i.el, 'input');
        input.dispatchEvent(new FocusEvent('focus'));
        press(input, 'ArrowDown');
        press(i.el.shadowRoot!.activeElement!, 'ArrowRight');
        press(i.el.shadowRoot!.activeElement!, 'ArrowDown');
        return (i.el.shadowRoot!.activeElement as HTMLElement).dataset.iso;
      },
    );

    expect(outcome).toBe('2026-08-23');
  });

  it('Home reaches the same day in every mode', async () => {
    const outcome = await expectConsistent(
      'DatePicker',
      { calendar: 'gregorian', value: '2026-08-19' },
      (i) => {
        const input = q<HTMLInputElement>(i.el, 'input');
        input.dispatchEvent(new FocusEvent('focus'));
        press(input, 'ArrowDown');
        press(i.el.shadowRoot!.activeElement!, 'Home');
        return (i.el.shadowRoot!.activeElement as HTMLElement).dataset.iso;
      },
    );

    expect(outcome).toBe('2026-08-16');
  });

  it('range mode renders the same panel before any interaction', async () => {
    /**
     * Regression: React rendered a single month with no presets here. The
     * wrappers apply attributes in a post-mount effect and `range` was
     * observed but never acted on, so the prop never reached the panel.
     *
     * This has to be measured on the panel as first rendered. Clicking a day
     * re-renders it, which repairs the difference and hides the defect — the
     * earlier version of this test did exactly that and passed against the
     * unfixed component.
     */
    const outcome = await expectConsistent(
      'DatePicker',
      { calendar: 'gregorian', range: true },
      (i) => {
        q<HTMLInputElement>(i.el, 'input').dispatchEvent(new FocusEvent('focus'));
        return {
          months: qa(i.el, '.month').length,
          presets: qa(i.el, '.preset').length,
          monthLabels: qa(i.el, '.month .label').map((n) => n.textContent),
          // Nullable on purpose: a mode that rendered the wrong panel must
          // surface as a compared difference, not as a thrown selector.
          hint: i.el.shadowRoot!.querySelector('.hint')?.textContent ?? null,
        };
      },
    );

    expect(outcome.months).toBe(2);
    expect(outcome.presets).toBeGreaterThan(0);
  });

  it('range mode commits the same range in every mode', async () => {
    const outcome = await expectConsistent(
      'DatePicker',
      { calendar: 'gregorian', range: true },
      (i) => {
        q<HTMLInputElement>(i.el, 'input').dispatchEvent(new FocusEvent('focus'));
        const day = (iso: string) => qa<HTMLButtonElement>(i.el, '.day').find((b) => b.dataset.iso === iso)!;
        day('2026-08-10').click();
        day('2026-08-18').click();
        return {
          range: (i.el as unknown as { rangeValue: unknown }).rangeValue,
          events: i.events(),
        };
      },
    );

    expect(outcome.range).toEqual({ start: '2026-08-10', end: '2026-08-18' });
    expect(outcome.events).toEqual([
      { value: { start: '2026-08-10', end: '2026-08-18' }, calendar: 'gregorian' },
    ]);
  });

  it('rejects the same invalid typed input in every mode', async () => {
    const outcome = await expectConsistent(
      'DatePicker',
      { calendar: 'gregorian', value: '2026-06-15' },
      (i) => {
        const input = q<HTMLInputElement>(i.el, 'input');
        input.value = '2026-02-30';
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return { value: (i.el as unknown as { value: string }).value, events: i.events() };
      },
    );

    expect(outcome).toEqual({ value: '2026-06-15', events: [] });
  });

  it('applies disabled dates identically', async () => {
    const outcome = await expectConsistent(
      'DatePicker',
      { calendar: 'gregorian', disabledDates: { weekdays: [0, 6] } },
      (i) => {
        q<HTMLInputElement>(i.el, 'input').dispatchEvent(new FocusEvent('focus'));
        return qa<HTMLButtonElement>(i.el, '.day:disabled').map((b) => b.dataset.iso).sort();
      },
    );

    expect(outcome.length).toBeGreaterThan(0);
  });

  it('renders the Jalaali calendar identically', async () => {
    const outcome = await expectConsistent(
      'DatePicker',
      { calendar: 'jalali', value: '2026-08-28' },
      (i) => ({
        input: q<HTMLInputElement>(i.el, 'input').value,
        label: q(i.el, '.month .label').textContent,
      }),
    );

    expect(outcome.input).toMatch(/^1405\//);
  });
});

describe('cross-framework — image viewer', () => {
  it('the same navigation reaches the same image and reports the same event', async () => {
    const images = [
      { src: '/a.jpg', alt: 'A', caption: 'First' },
      { src: '/b.jpg', alt: 'B', caption: 'Second' },
      { src: '/c.jpg', alt: 'C', caption: 'Third' },
    ];

    const outcome = await expectConsistent('ImageViewer', { images }, async (i) => {
      await flush();
      qa<HTMLButtonElement>(i.el, '.thumbs button')[2]!.click();
      await flush();
      return {
        index: (i.el as unknown as { currentIndex: number }).currentIndex,
        caption: q(i.el, '.caption').textContent,
        counter: q(i.el, '.main .counter').textContent,
        alt: q<HTMLImageElement>(i.el, '.main img').alt,
        announced: lastAnnouncement(),
        events: i.events(),
      };
    });

    expect(outcome.index).toBe(2);
    expect(outcome.alt).toBe('C');
    expect(outcome.events).toEqual([{ index: 2 }]);
  });

  it('mounting alone reports no change in any mode', async () => {
    const outcome = await expectConsistent(
      'ImageViewer',
      { images: [{ src: '/a.jpg', alt: 'A' }, { src: '/b.jpg', alt: 'B' }] },
      async (i) => { await flush(); return i.events(); },
    );

    expect(outcome).toEqual([]);
  });

  it('the lightbox opens, traps focus and restores it identically', async () => {
    const outcome = await expectConsistent(
      'ImageViewer',
      { images: [{ src: '/a.jpg', alt: 'A' }, { src: '/b.jpg', alt: 'B' }] },
      async (i) => {
        await flush();
        const main = q<HTMLElement>(i.el, '.main');
        main.focus();
        press(main, 'Enter');
        await flushAll();

        const openState = q(i.el, '.lightbox').classList.contains('open');
        const focusedInside = i.el.shadowRoot!.activeElement?.className;

        press(document, 'Escape');
        await flushAll();

        return {
          openState,
          focusedInside,
          closed: !q(i.el, '.lightbox').classList.contains('open'),
          focusRestored: i.el.shadowRoot!.activeElement === main,
        };
      },
    );

    expect(outcome).toEqual({
      openState: true,
      focusedInside: 'lb-close',
      closed: true,
      focusRestored: true,
    });
  });
});

describe('cross-framework — charts', () => {
  const data = [
    { label: 'Mon', value: 61 },
    { label: 'Tue', value: 74 },
    { label: 'Wed', value: 132 },
  ];

  it('the bar chart produces the same accessible table', async () => {
    const outcome = await expectConsistent('BarChart', { title: 'Sales', data }, (i) => ({
      caption: q(i.el, 'table.data-table caption').textContent,
      rows: readDataTable(i.el),
      ariaLabel: q(i.el, 'canvas').getAttribute('aria-label'),
    }));

    expect(outcome.rows).toHaveLength(3);
    expect(outcome.ariaLabel).toBe('Sales');
  });

  it('the pie chart caps and merges slices identically', async () => {
    const many = Array.from({ length: 9 }, (_, n) => ({ label: `c${n}`, value: 10 - n }));

    const outcome = await expectConsistent('PieChart', { maxSlices: 4, data: many }, (i) => ({
      data: (i.el as unknown as { data: Array<{ label: string; value: number }> }).data,
      legend: qa(i.el, '.legend-item').length,
      warningHidden: q<HTMLElement>(i.el, '.warning').hidden,
    }));

    expect(outcome.data).toHaveLength(4);
    expect(outcome.data.at(-1)!.label).toBe('Other');
    expect(outcome.warningHidden).toBe(false);
  });

  it('sorting produces the same order', async () => {
    const outcome = await expectConsistent('BarChart', { sort: 'desc', data }, (i) => (
      (i.el as unknown as { data: Array<{ label: string }> }).data.map((d) => d.label)
    ));

    expect(outcome).toEqual(['Wed', 'Tue', 'Mon']);
  });

  it('unplottable data is dropped identically', async () => {
    const messy = [
      { label: 'good', value: 10 },
      { label: 'bad', value: Number.NaN },
      { label: 'also good', value: 4 },
    ];

    const outcome = await expectConsistent('BarChart', { data: messy }, (i) => (
      (i.el as unknown as { data: Array<{ label: string }> }).data.map((d) => d.label).sort()
    ));

    expect(outcome).toEqual(['also good', 'good']);
  });

  it('updating data reaches the element the same way in every mode', async () => {
    const mounted = await mountAll('BarChart', { data });
    const after: string[][] = [];

    for (const { instance } of mounted) {
      await instance.update({ data: [{ label: 'Fri', value: 9 }] });
      after.push(readDataTable(instance.el).map((r) => r.header));
    }

    expect(new Set(after.map((rows) => rows.join(','))).size).toBe(1);
    expect(after[0]).toEqual(['Fri']);
  });
});

describe('cross-framework — video player', () => {
  it('the same shortcuts drive the same state transitions', async () => {
    const outcome = await expectConsistent('VideoPlayer', { src: '/fixtures/clip.mp4' }, async (i) => {
      const video = q<HTMLVideoElement>(i.el, 'video');
      const media = mockMedia(video, { duration: 120 });
      media.loadMetadata();

      const states: string[] = [i.el.getAttribute('data-state')!];
      press(i.el, ' ');
      await flush();
      states.push(i.el.getAttribute('data-state')!);

      media.stall();
      states.push(i.el.getAttribute('data-state')!);

      media.resume();
      states.push(i.el.getAttribute('data-state')!);

      press(i.el, 'ArrowRight');
      const time = video.currentTime;

      media.finish();
      states.push(i.el.getAttribute('data-state')!);

      return { states, time };
    });

    expect(outcome.states).toEqual(['loading', 'playing', 'buffering', 'playing', 'ended']);
    expect(outcome.time).toBe(5);
  });

  it('captions wire up identically', async () => {
    const outcome = await expectConsistent(
      'VideoPlayer',
      { src: '/fixtures/clip.mp4', captions: '/fixtures/clip.en.vtt', captionsLang: 'en' },
      (i) => ({
        trackSrc: q<HTMLVideoElement>(i.el, 'video').querySelector('track')!.getAttribute('src'),
        lang: q<HTMLVideoElement>(i.el, 'video').querySelector('track')!.getAttribute('srclang'),
        controlVisible: !q<HTMLButtonElement>(i.el, '.cc-btn').hidden,
      }),
    );

    expect(outcome).toEqual({
      trackSrc: '/fixtures/clip.en.vtt',
      lang: 'en',
      controlVisible: true,
    });
  });
});

describe('cross-framework — unmounting', () => {
  it('every mode detaches the element cleanly', async () => {
    const mounted = await mountAll('DatePicker', { calendar: 'gregorian' });

    for (const { instance } of mounted) {
      expect(instance.el.isConnected).toBe(true);
      instance.unmount();
      expect(instance.el.isConnected).toBe(false);
    }
    live.length = 0;
  });

  it('a document-level listener does not survive unmount in any mode', async () => {
    const mounted = await mountAll('ImageViewer', { images: [{ src: '/a.jpg' }] });
    await flush();

    for (const { instance } of mounted) instance.unmount();
    live.length = 0;

    // The gallery listens on document for Escape and arrows while open; after
    // unmount those handlers must be gone rather than acting on a detached tree.
    expect(() => press(document, 'Escape')).not.toThrow();
    expect(() => press(document, 'ArrowRight')).not.toThrow();
  });
});
