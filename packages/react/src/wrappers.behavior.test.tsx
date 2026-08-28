import { afterEach, describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  BarChart, DatePicker, ImageViewer, PieChart, VideoPlayer,
} from './index.js';
import {
  MatiqBarChart, MatiqDatePicker, MatiqImageViewer, MatiqPieChart, MatiqVideoPlayer,
} from '@matiq/core';
import type { ChartDatum, DateRangeValue, ImageItem } from '@matiq/core';
import { cleanup, flush, press, q } from '../../../test/helpers/dom.js';

/**
 * The React package is an integration layer, not an implementation. These
 * tests check the two things it is actually responsible for — mapping props
 * onto the element and re-exposing its events — and then check that the
 * behaviour itself still comes from the custom element rather than from
 * anything React added.
 */

interface Mounted {
  container: HTMLElement;
  root: Root;
}

const roots: Mounted[] = [];

function render(node: React.ReactNode): HTMLElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push({ container, root });
  act(() => { root.render(node); });
  return container;
}

/** Re-renders the most recently mounted tree. */
function rerender(node: React.ReactNode): void {
  const current = roots.at(-1)!;
  act(() => { current.root.render(node); });
}

function unmountAll(): void {
  while (roots.length) {
    const { container, root } = roots.pop()!;
    act(() => root.unmount());
    container.remove();
  }
}

afterEach(() => {
  unmountAll();
  cleanup();
});

describe('@matiq/react — mounting the real custom elements', () => {
  it.each([
    ['DatePicker', DatePicker, 'matiq-date-picker', MatiqDatePicker],
    ['VideoPlayer', VideoPlayer, 'matiq-video-player', MatiqVideoPlayer],
    ['ImageViewer', ImageViewer, 'matiq-image-viewer', MatiqImageViewer],
    ['BarChart', BarChart, 'matiq-bar-chart', MatiqBarChart],
    ['PieChart', PieChart, 'matiq-pie-chart', MatiqPieChart],
  ])('%s renders the upgraded <%s> element itself', (_name, Component, tag, CoreClass) => {
    const container = render(React.createElement(Component as React.ComponentType));
    const el = container.querySelector(tag)!;

    // Not merely "an element with the right tag" — the upgraded core class.
    expect(el).toBeInstanceOf(CoreClass);
    expect(el.shadowRoot).not.toBeNull();
  });

  it('forwards a ref to the underlying element', () => {
    const ref = React.createRef<MatiqDatePicker>();
    render(React.createElement(DatePicker, { ref, calendar: 'gregorian' }));
    expect(ref.current).toBeInstanceOf(MatiqDatePicker);
    expect(ref.current!.value).toBeNull();
  });

  it('applies className and style to the element', () => {
    const container = render(
      React.createElement(BarChart, { className: 'chart', style: { width: '300px' } }),
    );
    const el = container.querySelector('matiq-bar-chart')!;
    expect(el.getAttribute('class')).toBe('chart');
    expect(el.style.width).toBe('300px');
  });
});

describe('@matiq/react — primitive props map to attributes', () => {
  it('sets string props as attributes', () => {
    const container = render(
      React.createElement(DatePicker, { calendar: 'gregorian', value: '2026-08-28', placeholder: 'Pick' }),
    );
    const el = container.querySelector('matiq-date-picker')!!;
    expect(el.getAttribute('calendar')).toBe('gregorian');
    expect(el.getAttribute('value')).toBe('2026-08-28');
    expect(el.getAttribute('placeholder')).toBe('Pick');
  });

  it('renders a true boolean prop as a bare attribute and omits it when false', () => {
    const container = render(React.createElement(DatePicker, { range: true, calendar: 'gregorian' }));
    const el = container.querySelector('matiq-date-picker')!!;
    expect(el.hasAttribute('range')).toBe(true);
    expect(el.getAttribute('range')).toBe('');

    rerender(React.createElement(DatePicker, { range: false, calendar: 'gregorian' }));
    expect(el.hasAttribute('range')).toBe(false);
  });

  it('removes an attribute when its prop becomes undefined', () => {
    const container = render(React.createElement(DatePicker, { calendar: 'gregorian', min: '2026-01-01' }));
    const el = container.querySelector('matiq-date-picker')!!;
    expect(el.getAttribute('min')).toBe('2026-01-01');

    rerender(React.createElement(DatePicker, { calendar: 'gregorian' }));
    expect(el.hasAttribute('min')).toBe(false);
  });

  it('updates attributes when props change', () => {
    const container = render(React.createElement(BarChart, { title: 'First', sort: 'asc' }));
    const el = container.querySelector('matiq-bar-chart')!!;
    expect(el.getAttribute('title')).toBe('First');

    rerender(React.createElement(BarChart, { title: 'Second', sort: 'desc' }));
    expect(el.getAttribute('title')).toBe('Second');
    expect(el.getAttribute('sort')).toBe('desc');
  });

  it('maps the video title prop onto an accessible name', () => {
    const container = render(React.createElement(VideoPlayer, { src: '/clip.mp4', title: 'Intro' }));
    const el = container.querySelector('matiq-video-player')!!;
    expect(el.getAttribute('aria-label')).toBe('Intro');
  });
});

describe('@matiq/react — complex props map to element properties', () => {
  it('assigns arrays as properties, not serialised attributes', () => {
    const images: ImageItem[] = [{ src: '/a.jpg', alt: 'A' }, { src: '/b.jpg', alt: 'B' }];
    const container = render(React.createElement(ImageViewer, { images }));
    const el = container.querySelector('matiq-image-viewer')!;

    expect(el.images).toHaveLength(2);
    expect(el.images[0]!.alt).toBe('A');
  });

  it('assigns chart data as a property and updates it in place', () => {
    const first: ChartDatum[] = [{ label: 'a', value: 1 }];
    const container = render(React.createElement(BarChart, { data: first }));
    const el = container.querySelector('matiq-bar-chart')!;
    expect(el.data).toEqual(first);

    const second: ChartDatum[] = [{ label: 'b', value: 2 }, { label: 'c', value: 3 }];
    rerender(React.createElement(BarChart, { data: second }));
    expect(el.data).toEqual(second);
  });

  it('passes an object prop through without serialising it', () => {
    const container = render(
      React.createElement(DatePicker, { calendar: 'gregorian', disabledDates: { weekdays: [0, 6] } }),
    );
    const el = container.querySelector('matiq-date-picker')!;
    expect(el.disabledDates).toEqual({ weekdays: [0, 6] });
  });

  it('passes a function prop through by reference', () => {
    const provider = (t: number) => `/thumb/${t}.jpg`;
    const container = render(
      React.createElement(VideoPlayer, { src: '/clip.mp4', getPreviewThumbnail: provider }),
    );
    const el = container.querySelector('matiq-video-player')!;
    expect(el.getPreviewThumbnail).toBe(provider);
  });

  it('passes predicate-bearing configuration through intact', () => {
    const predicate = (iso: string) => iso.endsWith('-01');
    const container = render(
      React.createElement(DatePicker, { calendar: 'gregorian', disabledDates: { predicate } }),
    );
    const el = container.querySelector('matiq-date-picker')!;
    expect(el.disabledDates!.predicate).toBe(predicate);
  });

  it('sets a range value as a property', () => {
    const range: DateRangeValue = { start: '2026-08-03', end: '2026-08-07' };
    const container = render(
      React.createElement(DatePicker, { calendar: 'gregorian', range: true, rangeValue: range }),
    );
    const el = container.querySelector('matiq-date-picker')!;
    expect(el.rangeValue).toEqual(range);
  });
});

describe('@matiq/react — events surface as callbacks', () => {
  it('calls onChange with the event detail', () => {
    const onChange = vi.fn();
    const container = render(React.createElement(DatePicker, { calendar: 'gregorian', onChange }));
    const el = container.querySelector('matiq-date-picker')!;

    act(() => {
      el.dispatchEvent(new CustomEvent('change', { detail: { value: '2026-08-01', calendar: 'gregorian' } }));
    });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]![0]).toEqual({ value: '2026-08-01', calendar: 'gregorian' });
  });

  it('reports a real user selection, not just a synthetic event', () => {
    const onChange = vi.fn();
    const container = render(
      React.createElement(DatePicker, { calendar: 'gregorian', value: '2026-08-15', onChange }),
    );
    const el = container.querySelector('matiq-date-picker')!;

    act(() => {
      q<HTMLInputElement>(el, 'input').dispatchEvent(new FocusEvent('focus'));
      const day = [...el.shadowRoot!.querySelectorAll<HTMLButtonElement>('.day')]
        .find((b) => b.dataset.iso === '2026-08-20')!;
      day.click();
    });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]![0]).toMatchObject({ value: '2026-08-20' });
    expect(el.value).toBe('2026-08-20');
  });

  it('swaps the listener when the handler prop changes, without double-calling', () => {
    const first = vi.fn();
    const second = vi.fn();
    const container = render(React.createElement(ImageViewer, { images: [{ src: '/a.jpg' }], onChange: first }));
    const el = container.querySelector('matiq-image-viewer')!!;

    expect(first).not.toHaveBeenCalled(); // mounting is not a change

    rerender(React.createElement(ImageViewer, { images: [{ src: '/a.jpg' }], onChange: second }));
    act(() => { el.dispatchEvent(new CustomEvent('change', { detail: { index: 0 } })); });

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('stops delivering events after unmount', () => {
    const onChange = vi.fn();
    const container = render(React.createElement(DatePicker, { calendar: 'gregorian', onChange }));
    const el = container.querySelector('matiq-date-picker')!!;

    unmountAll();
    el.dispatchEvent(new CustomEvent('change', { detail: { value: '2026-01-01' } }));

    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('@matiq/react — unmounting', () => {
  it('removes the element from the document', () => {
    const container = render(React.createElement(BarChart, { data: [{ label: 'a', value: 1 }] }));
    expect(container.querySelector('matiq-bar-chart')!).not.toBeNull();

    unmountAll();

    expect(document.querySelector('matiq-bar-chart')!).toBeNull();
  });

  it('unmounts every component without throwing', () => {
    render(React.createElement(
      React.Fragment,
      null,
      React.createElement(DatePicker, { calendar: 'gregorian' }),
      React.createElement(VideoPlayer, { src: '/clip.mp4' }),
      React.createElement(ImageViewer, { images: [{ src: '/a.jpg' }] }),
      React.createElement(BarChart, { data: [{ label: 'a', value: 1 }] }),
      React.createElement(PieChart, { data: [{ label: 'a', value: 1 }] }),
    ));

    expect(() => unmountAll()).not.toThrow();
  });

  it('remounting produces a working element again', async () => {
    const container = render(React.createElement(ImageViewer, { images: [{ src: '/a.jpg', alt: 'A' }] }));
    const first = container.querySelector('matiq-image-viewer')!;
    await flush();
    expect(first.images).toHaveLength(1);

    unmountAll();

    const next = render(React.createElement(ImageViewer, { images: [{ src: '/b.jpg', alt: 'B' }] }));
    const second = next.querySelector('matiq-image-viewer')!;
    await flush();
    expect(second.images[0]!.alt).toBe('B');
  });
});

describe('@matiq/react — behaviour comes from the core, not the wrapper', () => {
  it('the keyboard model works on a React-rendered picker', () => {
    const container = render(React.createElement(DatePicker, { calendar: 'gregorian', value: '2026-08-15' }));
    const el = container.querySelector('matiq-date-picker')!;
    const input = q<HTMLInputElement>(el, 'input');

    input.dispatchEvent(new FocusEvent('focus'));
    press(input, 'ArrowDown');
    expect(el.shadowRoot!.querySelector('.panel')!.classList.contains('open')).toBe(true);

    const focused = () => (el.shadowRoot!.activeElement as HTMLElement | null)?.dataset.iso;
    expect(focused()).toBe('2026-08-15');

    press(el.shadowRoot!.activeElement!, 'ArrowRight');
    expect(focused()).toBe('2026-08-16');
  });

  it('the chart accessible table is produced by the core', () => {
    const container = render(
      React.createElement(BarChart, { title: 'Sales', data: [{ label: 'Mon', value: 5 }] }),
    );
    const el = container.querySelector('matiq-bar-chart')!;
    const table = el.shadowRoot!.querySelector('table.data-table')!;

    expect(table.querySelector('caption')!.textContent).toBe('Sales');
    expect(table.querySelector('th[scope="row"]')!.textContent).toBe('Mon');
  });

  it('validation of typed input is enforced by the element, not the wrapper', () => {
    const onChange = vi.fn();
    const container = render(
      React.createElement(DatePicker, { calendar: 'gregorian', value: '2026-06-15', onChange }),
    );
    const el = container.querySelector('matiq-date-picker')!;
    const input = q<HTMLInputElement>(el, 'input');

    act(() => {
      input.value = '2026-13-45';
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(el.value).toBe('2026-06-15');
    expect(onChange).not.toHaveBeenCalled();
  });
});
