import { afterEach, describe, expect, it } from 'vitest';
import { mount as vueMount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import {
  BarChart, DatePicker, ImageViewer, PieChart, VideoPlayer,
} from './index.js';
import {
  MatiqBarChart, MatiqDatePicker, MatiqImageViewer, MatiqPieChart, MatiqVideoPlayer,
} from '@matiq/core';
import type { ChartDatum, DateRangeValue, ImageItem } from '@matiq/core';
import { cleanup, flush, press, q } from '../../../test/helpers/dom.js';

/**
 * Mirrors the React suite. The Vue package has the same job — map props onto
 * the element, re-expose its events — and the same obligation not to
 * reimplement any behaviour of its own.
 */

const wrappers: VueWrapper[] = [];

function render(component: unknown, props: Record<string, unknown> = {}): VueWrapper {
  // The wrappers are built by a factory, so their prop types are not statically
  // known to test-utils; the individual assertions below carry the real typing.
  const wrapper = vueMount(component as never, { props, attachTo: document.body } as never);
  wrappers.push(wrapper);
  return wrapper;
}

function unmountAll(): void {
  while (wrappers.length) wrappers.pop()!.unmount();
}

afterEach(() => {
  unmountAll();
  cleanup();
});

describe('@matiq/vue — mounting the real custom elements', () => {
  it.each([
    ['DatePicker', DatePicker, 'matiq-date-picker', MatiqDatePicker],
    ['VideoPlayer', VideoPlayer, 'matiq-video-player', MatiqVideoPlayer],
    ['ImageViewer', ImageViewer, 'matiq-image-viewer', MatiqImageViewer],
    ['BarChart', BarChart, 'matiq-bar-chart', MatiqBarChart],
    ['PieChart', PieChart, 'matiq-pie-chart', MatiqPieChart],
  ])('%s renders the upgraded <%s> element itself', (_name, Component, tag, CoreClass) => {
    const wrapper = render(Component);
    const el = wrapper.element as HTMLElement;

    expect(el.tagName.toLowerCase()).toBe(tag);
    expect(el).toBeInstanceOf(CoreClass);
    expect(el.shadowRoot).not.toBeNull();
  });
});

describe('@matiq/vue — primitive props map to attributes', () => {
  it('sets string props as attributes', () => {
    const wrapper = render(DatePicker, { calendar: 'gregorian', value: '2026-08-28', placeholder: 'Pick' });
    const el = wrapper.element as HTMLElement;
    expect(el.getAttribute('calendar')).toBe('gregorian');
    expect(el.getAttribute('value')).toBe('2026-08-28');
    expect(el.getAttribute('placeholder')).toBe('Pick');
  });

  it('renders a true boolean prop as a bare attribute and omits it when false', async () => {
    const wrapper = render(DatePicker, { range: true, calendar: 'gregorian' });
    const el = wrapper.element as HTMLElement;
    expect(el.getAttribute('range')).toBe('');

    await wrapper.setProps({ range: false });
    expect(el.hasAttribute('range')).toBe(false);
  });

  it('updates attributes reactively when props change', async () => {
    const wrapper = render(BarChart, { title: 'First', sort: 'asc' });
    const el = wrapper.element as HTMLElement;
    expect(el.getAttribute('title')).toBe('First');

    await wrapper.setProps({ title: 'Second', sort: 'desc' });
    expect(el.getAttribute('title')).toBe('Second');
    expect(el.getAttribute('sort')).toBe('desc');
  });

  it('removes an attribute when its prop is cleared', async () => {
    const wrapper = render(DatePicker, { calendar: 'gregorian', min: '2026-01-01' });
    const el = wrapper.element as HTMLElement;
    expect(el.getAttribute('min')).toBe('2026-01-01');

    await wrapper.setProps({ min: undefined });
    expect(el.hasAttribute('min')).toBe(false);
  });
});

describe('@matiq/vue — complex props map to element properties', () => {
  it('assigns arrays as properties, not serialised attributes', () => {
    const images: ImageItem[] = [{ src: '/a.jpg', alt: 'A' }, { src: '/b.jpg', alt: 'B' }];
    const wrapper = render(ImageViewer, { images });
    const el = wrapper.element as MatiqImageViewer;

    expect(el.images).toHaveLength(2);
    expect(el.images[0]!.alt).toBe('A');
  });

  it('updates chart data reactively', async () => {
    const wrapper = render(BarChart, { data: [{ label: 'a', value: 1 }] as ChartDatum[] });
    const el = wrapper.element as MatiqBarChart;
    expect(el.data).toEqual([{ label: 'a', value: 1 }]);

    await wrapper.setProps({ data: [{ label: 'b', value: 2 }, { label: 'c', value: 3 }] });
    expect(el.data).toEqual([{ label: 'b', value: 2 }, { label: 'c', value: 3 }]);
  });

  it('passes an object prop through without serialising it', () => {
    const wrapper = render(DatePicker, { calendar: 'gregorian', disabledDates: { weekdays: [0, 6] } });
    const el = wrapper.element as MatiqDatePicker;
    expect(el.disabledDates).toEqual({ weekdays: [0, 6] });
  });

  it('passes a function prop through by reference', () => {
    const provider = (t: number) => `/thumb/${t}.jpg`;
    const wrapper = render(VideoPlayer, { src: '/clip.mp4', getPreviewThumbnail: provider });
    const el = wrapper.element as MatiqVideoPlayer;
    expect(el.getPreviewThumbnail).toBe(provider);
  });

  it('sets a range value as a property', () => {
    const range: DateRangeValue = { start: '2026-08-03', end: '2026-08-07' };
    const wrapper = render(DatePicker, { calendar: 'gregorian', range: true, rangeValue: range });
    const el = wrapper.element as MatiqDatePicker;
    expect(el.rangeValue).toEqual(range);
  });
});

describe('@matiq/vue — events surface as emits', () => {
  it('emits change with the event detail', async () => {
    const wrapper = render(DatePicker, { calendar: 'gregorian' });
    const el = wrapper.element as HTMLElement;

    el.dispatchEvent(new CustomEvent('change', { detail: { value: '2026-08-01', calendar: 'gregorian' } }));
    await nextTick();

    expect(wrapper.emitted('change')).toBeTruthy();
    expect(wrapper.emitted('change')![0]![0]).toEqual({ value: '2026-08-01', calendar: 'gregorian' });
  });

  it('reports a real user selection, not just a synthetic event', async () => {
    const wrapper = render(DatePicker, { calendar: 'gregorian', value: '2026-08-15' });
    const el = wrapper.element as MatiqDatePicker;

    q<HTMLInputElement>(el, 'input').dispatchEvent(new FocusEvent('focus'));
    [...el.shadowRoot!.querySelectorAll<HTMLButtonElement>('.day')]
      .find((b) => b.dataset.iso === '2026-08-20')!
      .click();
    await nextTick();

    expect(wrapper.emitted('change')![0]![0]).toMatchObject({ value: '2026-08-20' });
    expect(el.value).toBe('2026-08-20');
  });

  it('does not emit on mount, only on user navigation', async () => {
    const wrapper = render(ImageViewer, { images: [{ src: '/a.jpg' }, { src: '/b.jpg' }] });
    await flush();
    expect(wrapper.emitted('change')).toBeFalsy();

    const el = wrapper.element as MatiqImageViewer;
    el.shadowRoot!.querySelectorAll<HTMLButtonElement>('.thumbs button')[1]!.click();
    await flush();
    await nextTick();

    expect(wrapper.emitted('change')![0]![0]).toEqual({ index: 1 });
  });
});

describe('@matiq/vue — unmounting', () => {
  it('removes the element from the document', () => {
    const wrapper = render(BarChart, { data: [{ label: 'a', value: 1 }] });
    expect(document.querySelector('matiq-bar-chart')).not.toBeNull();

    wrappers.pop();
    wrapper.unmount();

    expect(document.querySelector('matiq-bar-chart')).toBeNull();
  });

  it('unmounts every component without throwing', () => {
    render(DatePicker, { calendar: 'gregorian' });
    render(VideoPlayer, { src: '/clip.mp4' });
    render(ImageViewer, { images: [{ src: '/a.jpg' }] });
    render(BarChart, { data: [{ label: 'a', value: 1 }] });
    render(PieChart, { data: [{ label: 'a', value: 1 }] });

    expect(() => unmountAll()).not.toThrow();
  });

  it('remounting produces a working element again', async () => {
    const first = render(ImageViewer, { images: [{ src: '/a.jpg', alt: 'A' }] });
    await flush();
    expect((first.element as MatiqImageViewer).images).toHaveLength(1);
    unmountAll();

    const second = render(ImageViewer, { images: [{ src: '/b.jpg', alt: 'B' }] });
    await flush();
    expect((second.element as MatiqImageViewer).images[0]!.alt).toBe('B');
  });
});

describe('@matiq/vue — behaviour comes from the core, not the wrapper', () => {
  it('the keyboard model works on a Vue-rendered picker', () => {
    const wrapper = render(DatePicker, { calendar: 'gregorian', value: '2026-08-15' });
    const el = wrapper.element as MatiqDatePicker;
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
    const wrapper = render(BarChart, { title: 'Sales', data: [{ label: 'Mon', value: 5 }] });
    const table = (wrapper.element as MatiqBarChart).shadowRoot!.querySelector('table.data-table')!;

    expect(table.querySelector('caption')!.textContent).toBe('Sales');
    expect(table.querySelector('th[scope="row"]')!.textContent).toBe('Mon');
  });

  it('validation of typed input is enforced by the element, not the wrapper', async () => {
    const wrapper = render(DatePicker, { calendar: 'gregorian', value: '2026-06-15' });
    const el = wrapper.element as MatiqDatePicker;
    const input = q<HTMLInputElement>(el, 'input');

    input.value = '2026-13-45';
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await nextTick();

    expect(el.value).toBe('2026-06-15');
    expect(wrapper.emitted('change')).toBeFalsy();
  });
});
