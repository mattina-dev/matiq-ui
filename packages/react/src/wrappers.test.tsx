import { describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { BarChart, DatePicker, ImageViewer, PieChart } from './index.js';

/**
 * These are intentionally thin smoke tests: they exist to prove the React
 * wrappers render the real `<matiq-*>` custom elements (not a parallel
 * React-only implementation), forward props down to attributes/properties,
 * and forward native CustomEvents back up as onChange callbacks. The actual
 * interaction behaviour (keyboard nav, ARIA, animation) is core's
 * responsibility and is covered by the core package's own test suite plus
 * the Playwright browser smoke test.
 */

function mountRoot() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  return { container, root };
}

describe('@matiq/react wrappers', () => {
  it('DatePicker renders the underlying custom element and forwards the calendar prop', () => {
    const { container, root } = mountRoot();
    act(() => { root.render(React.createElement(DatePicker, { calendar: 'gregorian', value: '2026-08-28' })); });
    const el = container.querySelector('matiq-date-picker');
    expect(el).toBeTruthy();
    expect(el!.getAttribute('calendar')).toBe('gregorian');
    expect(el!.getAttribute('value')).toBe('2026-08-28');
    act(() => root.unmount());
    container.remove();
  });

  it('DatePicker onChange receives the native CustomEvent detail', () => {
    const { container, root } = mountRoot();
    const onChange = vi.fn();
    act(() => { root.render(React.createElement(DatePicker, { calendar: 'gregorian', onChange })); });
    const el = container.querySelector('matiq-date-picker')!;
    act(() => {
      el.dispatchEvent(new CustomEvent('change', { detail: { value: '2026-08-01', calendar: 'gregorian' } }));
    });
    expect(onChange).toHaveBeenCalledWith({ value: '2026-08-01', calendar: 'gregorian' }, expect.anything());
    act(() => root.unmount());
    container.remove();
  });

  it('ImageViewer forwards the images array as a JS property, not just an attribute', () => {
    const { container, root } = mountRoot();
    const images = [{ src: 'a.jpg', alt: 'A' }];
    act(() => { root.render(React.createElement(ImageViewer, { images })); });
    const el = container.querySelector('matiq-image-viewer') as HTMLElement & { images: unknown[] };
    expect(el.images).toEqual(images);
    act(() => root.unmount());
    container.remove();
  });

  it('BarChart and PieChart mount without throwing and receive their data prop', () => {
    const { container, root } = mountRoot();
    const data = [{ label: 'a', value: 1 }, { label: 'b', value: 2 }];
    act(() => {
      root.render(
        React.createElement(React.Fragment, null,
          React.createElement(BarChart, { data, title: 'Test' }),
          React.createElement(PieChart, { data, donut: true }),
        ),
      );
    });
    const bar = container.querySelector('matiq-bar-chart') as HTMLElement & { data: unknown[] };
    const pie = container.querySelector('matiq-pie-chart') as HTMLElement & { data: typeof data };
    expect(bar.data).toEqual(data);
    // PieChart sorts slices descending by value (by design) — compare as a set, not by order.
    expect(pie.data).toHaveLength(data.length);
    expect([...pie.data].sort((a, b) => a.label.localeCompare(b.label))).toEqual(
      [...data].sort((a, b) => a.label.localeCompare(b.label)),
    );
    act(() => root.unmount());
    container.remove();
  });
});
