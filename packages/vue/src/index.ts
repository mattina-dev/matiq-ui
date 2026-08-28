import { defineComponent, h, ref, watch, onMounted, onBeforeUnmount, type PropType, type Ref } from 'vue';
import '@matiq/core';
import type {
  ChartDatum,
  CalendarSystem,
  DateRangeValue,
  DisabledDateConfig,
  DatePreset,
  ImageItem,
  ThumbnailPreviewFn,
} from '@matiq/core';

/**
 * Thin Vue 3 wrappers around the `<matiq-*>` custom elements. Same
 * philosophy as the React package: no behaviour lives here, only prop and
 * event translation, so Vue and React consumers get byte-identical
 * interaction behaviour sourced from `@matiq/core`.
 *
 * If your build uses Vue's template compiler (SFCs), make sure
 * `compilerOptions.isCustomElement` matches `/^matiq-/` so raw
 * `<matiq-*>` tags aren't misinterpreted as unresolved Vue components —
 * that setting only matters if you reach for the tags directly; it is not
 * needed to use these wrapper components.
 */

function setAttr(el: Element, name: string, value: unknown): void {
  if (value === undefined || value === null || value === false) {
    el.removeAttribute(name);
    return;
  }
  const str = typeof value === 'object' ? JSON.stringify(value) : String(value);
  el.setAttribute(name, value === true ? '' : str);
}

interface BridgeSpec<TEl extends HTMLElement> {
  tag: string;
  /** prop name -> DOM attribute name, for primitive/attribute-reflected props. */
  attrs?: Record<string, string>;
  /** prop name -> DOM property name, for complex (array/object/function) props set via JS property assignment. */
  props?: Record<string, string>;
  events?: string[];
  propTypes: Record<string, unknown>;
  onEl?: (el: TEl) => void;
}

function bridge<TEl extends HTMLElement>(spec: BridgeSpec<TEl>) {
  return defineComponent({
    name: spec.tag,
    props: spec.propTypes as never,
    emits: spec.events ?? [],
    setup(props: Record<string, unknown>, { emit, expose }) {
      const el = ref(null) as Ref<TEl | null>;
      expose({ el });

      const applyAll = () => {
        const node = el.value;
        if (!node) return;
        for (const [propName, attrName] of Object.entries(spec.attrs ?? {})) {
          setAttr(node, attrName, props[propName]);
        }
        for (const [propName, domProp] of Object.entries(spec.props ?? {})) {
          if (props[propName] !== undefined) (node as unknown as Record<string, unknown>)[domProp] = props[propName];
        }
      };

      onMounted(() => {
        applyAll();
        spec.onEl?.(el.value as TEl);
        (spec.events ?? []).forEach((evt) => {
          el.value?.addEventListener(evt, (e: Event) => emit(evt, (e as CustomEvent).detail, e));
        });
      });

      for (const propName of Object.keys({ ...(spec.attrs ?? {}), ...(spec.props ?? {}) })) {
        watch(() => props[propName], () => applyAll());
      }

      onBeforeUnmount(() => { /* listeners are released with the element itself */ });

      return () => h(spec.tag, { ref: el });
    },
  });
}

// ---------------------------------------------------------------- DatePicker

export const DatePicker = bridge({
  tag: 'matiq-date-picker',
  attrs: { value: 'value', calendar: 'calendar', placeholder: 'placeholder', min: 'min', max: 'max', range: 'range' },
  props: { disabledDates: 'disabledDates', presets: 'presets', rangeValue: 'rangeValue' },
  events: ['change'],
  propTypes: {
    value: { type: String as PropType<string | null>, default: null },
    range: { type: Boolean, default: false },
    rangeValue: { type: Object as PropType<DateRangeValue | null>, default: null },
    calendar: { type: String as PropType<CalendarSystem>, default: 'jalali' },
    placeholder: { type: String, default: undefined },
    disabledDates: { type: Object as PropType<DisabledDateConfig | null>, default: null },
    presets: { type: Array as PropType<DatePreset[]>, default: undefined },
    min: { type: String, default: undefined },
    max: { type: String, default: undefined },
  },
});

// --------------------------------------------------------------- VideoPlayer

export const VideoPlayer = bridge({
  tag: 'matiq-video-player',
  attrs: { src: 'src', poster: 'poster', captions: 'captions', captionsLang: 'captions-lang' },
  props: { getPreviewThumbnail: 'getPreviewThumbnail' },
  propTypes: {
    src: { type: String, default: undefined },
    poster: { type: String, default: undefined },
    captions: { type: String, default: undefined },
    captionsLang: { type: String, default: undefined },
    title: { type: String, default: undefined },
    getPreviewThumbnail: { type: Function as PropType<ThumbnailPreviewFn>, default: undefined },
  },
});

// -------------------------------------------------------------- ImageViewer

export const ImageViewer = bridge({
  tag: 'matiq-image-viewer',
  props: { images: 'images' },
  events: ['change'],
  propTypes: {
    images: { type: Array as PropType<ImageItem[]>, default: () => [] },
  },
});

// ----------------------------------------------------------------- BarChart

export const BarChart = bridge({
  tag: 'matiq-bar-chart',
  attrs: { title: 'title', orientation: 'orientation', sort: 'sort', highlight: 'highlight' },
  props: { data: 'data' },
  propTypes: {
    data: { type: Array as PropType<ChartDatum[]>, default: () => [] },
    title: { type: String, default: undefined },
    orientation: { type: String as PropType<'vertical' | 'horizontal'>, default: 'vertical' },
    sort: { type: String as PropType<'none' | 'asc' | 'desc'>, default: 'none' },
    highlight: { type: String, default: undefined },
  },
});

// ----------------------------------------------------------------- PieChart

export const PieChart = bridge({
  tag: 'matiq-pie-chart',
  attrs: { title: 'title', donut: 'donut', maxSlices: 'max-slices' },
  props: { data: 'data' },
  propTypes: {
    data: { type: Array as PropType<ChartDatum[]>, default: () => [] },
    title: { type: String, default: undefined },
    donut: { type: Boolean, default: false },
    maxSlices: { type: Number, default: 6 },
  },
});
