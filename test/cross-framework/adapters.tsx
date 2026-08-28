/**
 * Three ways to mount the same Matiq component, behind one interface.
 *
 * The consistency suite drives an identical interaction script through each
 * adapter and compares the outcomes. The adapters differ only in how a prop
 * reaches the element and how an event comes back — which is precisely the
 * whole job of the integration layers.
 */
import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { mount as vueMount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import * as ReactWrappers from '@matiq/react';
import * as VueWrappers from '@matiq/vue';
import '@matiq/core';

/** The components under comparison, and how each one is addressed. */
export const SPECS = {
  DatePicker: {
    tag: 'matiq-date-picker',
    /** prop name -> attribute name, for values that reflect as attributes. */
    attrs: { calendar: 'calendar', value: 'value', range: 'range', min: 'min', max: 'max', placeholder: 'placeholder' },
    /** prop name -> DOM property name, for values assigned as properties. */
    props: { disabledDates: 'disabledDates', rangeValue: 'rangeValue', presets: 'presets' },
    event: 'change',
  },
  ImageViewer: {
    tag: 'matiq-image-viewer',
    attrs: {},
    props: { images: 'images' },
    event: 'change',
  },
  BarChart: {
    tag: 'matiq-bar-chart',
    attrs: { title: 'title', sort: 'sort', orientation: 'orientation', highlight: 'highlight' },
    props: { data: 'data' },
    event: null,
  },
  PieChart: {
    tag: 'matiq-pie-chart',
    attrs: { title: 'title', donut: 'donut', maxSlices: 'max-slices' },
    props: { data: 'data' },
    event: null,
  },
  VideoPlayer: {
    tag: 'matiq-video-player',
    attrs: { src: 'src', poster: 'poster', captions: 'captions', captionsLang: 'captions-lang' },
    props: { getPreviewThumbnail: 'getPreviewThumbnail' },
    event: null,
  },
} as const;

export type ComponentName = keyof typeof SPECS;
export type Props = Record<string, unknown>;

export interface Instance {
  /** The custom element itself, identical in all three modes. */
  el: HTMLElement;
  /** Event payloads received through this mode's idiomatic channel. */
  events(): unknown[];
  update(props: Props): Promise<void>;
  unmount(): void;
}

export interface Adapter {
  name: string;
  mount(component: ComponentName, props: Props): Promise<Instance>;
}

function setAttr(el: Element, name: string, value: unknown): void {
  if (value === undefined || value === null || value === false) { el.removeAttribute(name); return; }
  el.setAttribute(name, value === true ? '' : String(value));
}

// ------------------------------------------------------------ Web Component

const webComponentAdapter: Adapter = {
  name: 'Web Component',
  async mount(component, props) {
    const spec = SPECS[component];
    const el = document.createElement(spec.tag);
    document.body.appendChild(el);

    const received: unknown[] = [];
    if (spec.event) {
      el.addEventListener(spec.event, (e) => received.push((e as CustomEvent).detail));
    }

    const apply = (next: Props) => {
      for (const [propName, attrName] of Object.entries(spec.attrs as Record<string, string>)) {
        if (propName in next) setAttr(el, attrName, next[propName]);
      }
      for (const [propName, domProp] of Object.entries(spec.props as Record<string, string>)) {
        if (propName in next) (el as unknown as Props)[domProp] = next[propName];
      }
    };

    apply(props);
    await Promise.resolve();

    return {
      el,
      events: () => received,
      async update(next) { apply(next); await Promise.resolve(); },
      unmount() { el.remove(); },
    };
  },
};

// -------------------------------------------------------------------- React

const reactAdapter: Adapter = {
  name: 'React',
  async mount(component, props) {
    const spec = SPECS[component];
    const Component = (ReactWrappers as Record<string, React.ComponentType<Props>>)[component]!;

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root: Root = createRoot(container);

    const received: unknown[] = [];
    const withHandler = (next: Props): Props => (
      spec.event ? { ...next, onChange: (detail: unknown) => received.push(detail) } : next
    );

    act(() => { root.render(React.createElement(Component, withHandler(props))); });
    await Promise.resolve();

    const el = container.querySelector<HTMLElement>(spec.tag)!;

    return {
      el,
      events: () => received,
      async update(next) {
        act(() => { root.render(React.createElement(Component, withHandler({ ...props, ...next }))); });
        await Promise.resolve();
      },
      unmount() { act(() => root.unmount()); container.remove(); },
    };
  },
};

// ---------------------------------------------------------------------- Vue

const vueAdapter: Adapter = {
  name: 'Vue',
  async mount(component, props) {
    const spec = SPECS[component];
    const Component = (VueWrappers as Record<string, unknown>)[component];

    const wrapper: VueWrapper = vueMount(Component as never, {
      props,
      attachTo: document.body,
    } as never);
    await nextTick();

    return {
      el: wrapper.element as HTMLElement,
      events: () => (spec.event
        ? (wrapper.emitted(spec.event) ?? []).map((args) => (args as unknown[])[0])
        : []),
      async update(next) { await wrapper.setProps(next); await nextTick(); },
      unmount() { wrapper.unmount(); },
    };
  },
};

/** Every mounting mode Matiq supports, in the order they are reported. */
export const ADAPTERS: Adapter[] = [webComponentAdapter, reactAdapter, vueAdapter];
