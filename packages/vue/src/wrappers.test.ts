import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { BarChart, DatePicker, ImageViewer, PieChart } from './index.js';

/**
 * Mirrors packages/react/src/wrappers.test.tsx: proves the Vue wrappers
 * render the same real `<matiq-*>` custom elements React does (not a
 * parallel Vue-only implementation), forward props correctly, and forward
 * native CustomEvents as Vue emits.
 */

describe('@matiq/vue wrappers', () => {
  it('DatePicker renders the underlying custom element and forwards the calendar prop', () => {
    const wrapper = mount(DatePicker, { props: { calendar: 'gregorian', value: '2026-08-28' }, attachTo: document.body });
    const el = wrapper.element as HTMLElement;
    expect(el.tagName.toLowerCase()).toBe('matiq-date-picker');
    expect(el.getAttribute('calendar')).toBe('gregorian');
    expect(el.getAttribute('value')).toBe('2026-08-28');
    wrapper.unmount();
  });

  it('DatePicker emits "change" with the native CustomEvent detail', async () => {
    const wrapper = mount(DatePicker, { props: { calendar: 'gregorian' }, attachTo: document.body });
    const el = wrapper.element as HTMLElement;
    el.dispatchEvent(new CustomEvent('change', { detail: { value: '2026-08-01', calendar: 'gregorian' } }));
    await nextTick();
    expect(wrapper.emitted('change')).toBeTruthy();
    expect(wrapper.emitted('change')![0]![0]).toEqual({ value: '2026-08-01', calendar: 'gregorian' });
    wrapper.unmount();
  });

  it('ImageViewer forwards the images array as a JS property', () => {
    const images = [{ src: 'a.jpg', alt: 'A' }];
    const wrapper = mount(ImageViewer, { props: { images }, attachTo: document.body });
    const el = wrapper.element as HTMLElement & { images: unknown[] };
    expect(el.images).toEqual(images);
    wrapper.unmount();
  });

  it('BarChart and PieChart mount without throwing and receive their data prop', () => {
    const data = [{ label: 'a', value: 1 }, { label: 'b', value: 2 }];
    const barWrapper = mount(BarChart, { props: { data, title: 'Test' }, attachTo: document.body });
    const pieWrapper = mount(PieChart, { props: { data, donut: true }, attachTo: document.body });
    const bar = barWrapper.element as HTMLElement & { data: unknown[] };
    const pie = pieWrapper.element as HTMLElement & { data: unknown[] };
    expect(bar.data).toEqual(data);
    // PieChart sorts slices descending by value (by design) — compare as a set, not by order.
    expect(pie.data).toHaveLength(data.length);
    expect([...(pie.data as typeof data)].sort((a, b) => a.label.localeCompare(b.label))).toEqual(
      [...data].sort((a, b) => a.label.localeCompare(b.label)),
    );
    barWrapper.unmount();
    pieWrapper.unmount();
  });
});
