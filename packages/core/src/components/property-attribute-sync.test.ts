import { afterEach, describe, expect, it } from 'vitest';
import '../index.js';

/**
 * Regression test for a real v0.1 bug: `el.data = [...]` and
 * `el.images = [...]` were plain JS property assignments with no
 * corresponding accessor on the element classes, so they silently did
 * nothing — the bar chart, pie chart and image gallery all rendered blank
 * in the shipped demo. The fix was adding `get`/`set` accessors that
 * reflect the property to its backing attribute and re-parse the
 * component's internal state. This test exercises the exact failure mode:
 * append (as any real app does), set via property, read back, and confirm
 * the component's internal parsed state actually updated.
 */
describe('property -> attribute synchronization', () => {
  const mounted: HTMLElement[] = [];
  afterEach(() => {
    mounted.forEach((el) => el.remove());
    mounted.length = 0;
  });

  function mount<T extends HTMLElement>(tag: string): T {
    const el = document.createElement(tag) as T;
    document.body.appendChild(el);
    mounted.push(el);
    return el;
  }

  it('MatiqBarChart: el.data = [...] updates internal state', () => {
    const el = mount<HTMLElement & { data: unknown[] }>('matiq-bar-chart');
    const rows = [{ label: 'Saturday', value: 10 }, { label: 'Sunday', value: 20 }];
    el.data = rows;
    expect(el.getAttribute('data')).toBe(JSON.stringify(rows));
    expect(el.data).toEqual(rows);
  });

  it('MatiqPieChart: el.data = [...] updates internal state', () => {
    const el = mount<HTMLElement & { data: unknown[] }>('matiq-pie-chart');
    const rows = [{ label: 'Chrome', value: 60 }, { label: 'Safari', value: 40 }];
    el.data = rows;
    expect(el.getAttribute('data')).toBe(JSON.stringify(rows));
    expect(el.data).toEqual(rows);
  });

  it('MatiqImageViewer: el.images = [...] updates internal state', () => {
    const el = mount<HTMLElement & { images: unknown[] }>('matiq-image-viewer');
    const images = [{ src: 'a.jpg', alt: 'A' }, { src: 'b.jpg', alt: 'B' }];
    el.images = images;
    expect(el.getAttribute('images')).toBe(JSON.stringify(images));
    expect(el.images).toEqual(images);
  });

  it('MatiqPieChart caps slices and merges the rest into an "Other" bucket', () => {
    const el = mount<HTMLElement & { data: unknown[] }>('matiq-pie-chart');
    el.setAttribute('max-slices', '3');
    el.data = [
      { label: 'a', value: 50 },
      { label: 'b', value: 20 },
      { label: 'c', value: 15 },
      { label: 'd', value: 10 },
      { label: 'e', value: 5 },
    ];
    const merged = el.data as Array<{ label: string; value: number }>;
    expect(merged).toHaveLength(3);
    expect(merged[2]!.label).toBe('Other');
    expect(merged[2]!.value).toBe(15 + 10 + 5);
  });

  it('MatiqDatePicker.value survives being set before connection (no reset to today)', () => {
    const el = document.createElement('matiq-date-picker') as HTMLElement & { value: string | null };
    el.value = '2026-08-28';
    document.body.appendChild(el);
    mounted.push(el);
    expect(el.value).toBe('2026-08-28');
  });
});
