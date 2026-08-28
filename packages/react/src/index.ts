import * as React from 'react';
import '@matiq/core';
import type {
  ChartDatum,
  CalendarSystem,
  DateRangeValue,
  DisabledDateConfig,
  DatePreset,
  ImageItem,
  MatiqDatePicker,
  MatiqVideoPlayer,
  MatiqImageViewer,
  MatiqBarChart,
  MatiqPieChart,
  ThumbnailPreviewFn,
} from '@matiq/core';

/**
 * Thin React wrappers around the framework-agnostic `<matiq-*>` custom
 * elements. They translate React props <-> DOM attributes/properties and
 * re-expose native CustomEvents as `onX` callback props. All real behaviour
 * — keyboard handling, ARIA, animation, state — lives once in `@matiq/core`.
 * Nothing here re-implements interaction logic.
 */

function setAttr(el: Element, name: string, value: unknown): void {
  if (value === undefined || value === null || value === false) {
    el.removeAttribute(name);
    return;
  }
  const str = typeof value === 'object' ? JSON.stringify(value) : String(value);
  el.setAttribute(name, value === true ? '' : str);
}

function useForwardedEvent<T = unknown>(
  ref: React.RefObject<Element | null>,
  eventName: string,
  handler: ((detail: T, event: CustomEvent<T>) => void) | undefined,
): void {
  React.useEffect(() => {
    const el = ref.current;
    if (!el || !handler) return undefined;
    const listener = (e: Event) => handler((e as CustomEvent<T>).detail, e as CustomEvent<T>);
    el.addEventListener(eventName, listener);
    return () => el.removeEventListener(eventName, listener);
  }, [ref, eventName, handler]);
}

// ---------------------------------------------------------------- DatePicker

export interface DatePickerProps {
  value?: string | null;
  range?: boolean;
  rangeValue?: DateRangeValue | null;
  calendar?: CalendarSystem;
  placeholder?: string;
  disabledDates?: DisabledDateConfig | null;
  presets?: DatePreset[];
  min?: string;
  max?: string;
  onChange?: (detail: { value: string | DateRangeValue; calendar: CalendarSystem }) => void;
  style?: React.CSSProperties;
  className?: string;
}

export const DatePicker = React.forwardRef<MatiqDatePicker, DatePickerProps>(function DatePicker(
  { value, range, rangeValue, calendar = 'jalali', placeholder, disabledDates, presets, min, max, onChange, style, className },
  forwardedRef,
) {
  const ref = React.useRef<MatiqDatePicker | null>(null);
  React.useImperativeHandle(forwardedRef, () => ref.current as MatiqDatePicker);
  useForwardedEvent(ref, 'change', onChange);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setAttr(el, 'value', value);
    setAttr(el, 'calendar', calendar);
    setAttr(el, 'placeholder', placeholder);
    setAttr(el, 'min', min);
    setAttr(el, 'max', max);
    setAttr(el, 'range', range);
    if (disabledDates !== undefined) el.disabledDates = disabledDates;
    if (presets !== undefined) el.presets = presets;
  }, [value, calendar, placeholder, min, max, range, disabledDates, presets]);

  React.useEffect(() => {
    const el = ref.current;
    if (el && rangeValue !== undefined) el.rangeValue = rangeValue;
  }, [rangeValue]);

  return React.createElement('matiq-date-picker', { ref, style, class: className });
});

// --------------------------------------------------------------- VideoPlayer

export interface VideoPlayerProps {
  src?: string;
  poster?: string;
  captions?: string;
  captionsLang?: string;
  title?: string;
  getPreviewThumbnail?: ThumbnailPreviewFn;
  style?: React.CSSProperties;
  className?: string;
}

export const VideoPlayer = React.forwardRef<MatiqVideoPlayer, VideoPlayerProps>(function VideoPlayer(
  { src, poster, captions, captionsLang, title, getPreviewThumbnail, style, className },
  forwardedRef,
) {
  const ref = React.useRef<MatiqVideoPlayer | null>(null);
  React.useImperativeHandle(forwardedRef, () => ref.current as MatiqVideoPlayer);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setAttr(el, 'src', src);
    setAttr(el, 'poster', poster);
    setAttr(el, 'captions', captions);
    setAttr(el, 'captions-lang', captionsLang);
    if (title) el.setAttribute('aria-label', title);
    el.getPreviewThumbnail = getPreviewThumbnail ?? null;
  }, [src, poster, captions, captionsLang, title, getPreviewThumbnail]);

  return React.createElement('matiq-video-player', { ref, style, class: className });
});

// -------------------------------------------------------------- ImageViewer

export interface ImageViewerProps {
  images?: ImageItem[];
  onChange?: (detail: { index: number }) => void;
  style?: React.CSSProperties;
  className?: string;
}

export const ImageViewer = React.forwardRef<MatiqImageViewer, ImageViewerProps>(function ImageViewer(
  { images = [], onChange, style, className },
  forwardedRef,
) {
  const ref = React.useRef<MatiqImageViewer | null>(null);
  React.useImperativeHandle(forwardedRef, () => ref.current as MatiqImageViewer);
  useForwardedEvent(ref, 'change', onChange);

  React.useEffect(() => {
    if (ref.current) ref.current.images = images;
  }, [images]);

  return React.createElement('matiq-image-viewer', { ref, style, class: className });
});

// ----------------------------------------------------------------- BarChart

export interface BarChartProps {
  data?: ChartDatum[];
  title?: string;
  orientation?: 'vertical' | 'horizontal';
  sort?: 'none' | 'asc' | 'desc';
  highlight?: string;
  style?: React.CSSProperties;
  className?: string;
}

export const BarChart = React.forwardRef<MatiqBarChart, BarChartProps>(function BarChart(
  { data = [], title, orientation = 'vertical', sort = 'none', highlight, style, className },
  forwardedRef,
) {
  const ref = React.useRef<MatiqBarChart | null>(null);
  React.useImperativeHandle(forwardedRef, () => ref.current as MatiqBarChart);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.data = data;
    setAttr(el, 'title', title);
    setAttr(el, 'orientation', orientation);
    setAttr(el, 'sort', sort);
    setAttr(el, 'highlight', highlight);
  }, [data, title, orientation, sort, highlight]);

  return React.createElement('matiq-bar-chart', { ref, style, class: className });
});

// ----------------------------------------------------------------- PieChart

export interface PieChartProps {
  data?: ChartDatum[];
  title?: string;
  donut?: boolean;
  maxSlices?: number;
  style?: React.CSSProperties;
  className?: string;
}

export const PieChart = React.forwardRef<MatiqPieChart, PieChartProps>(function PieChart(
  { data = [], title, donut = false, maxSlices = 6, style, className },
  forwardedRef,
) {
  const ref = React.useRef<MatiqPieChart | null>(null);
  React.useImperativeHandle(forwardedRef, () => ref.current as MatiqPieChart);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.data = data;
    setAttr(el, 'title', title);
    setAttr(el, 'donut', donut);
    setAttr(el, 'max-slices', maxSlices);
  }, [data, title, donut, maxSlices]);

  return React.createElement('matiq-pie-chart', { ref, style, class: className });
});
