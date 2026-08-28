import { getMessages } from '../i18n.js';
import type { ChartDatum } from '../types.js';

/** Shared canvas + color helpers used by the chart components. */

/**
 * Coerces attribute-sourced chart data into well-formed data points.
 *
 * `data` reaches a chart as a JSON string from an attribute, so it can be any
 * shape at all — `<matiq-bar-chart data='{"a":1}'>` is valid HTML. Anything
 * that is not a `{ label, value }` pair with a finite numeric value cannot be
 * plotted, and rendering it produced a NaN-sized mark and a blank table cell;
 * a non-array threw inside the attribute callback, where the custom element
 * reaction swallowed it and left the chart holding corrupt state.
 */
export function normalizeChartData(raw: unknown): ChartDatum[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((d): d is ChartDatum => (
    !!d
    && typeof d === 'object'
    && typeof (d as ChartDatum).label === 'string'
    && Number.isFinite((d as ChartDatum).value)
  ));
}

/** Fallback categorical palette, used only when the host page hasn't linked
 * tokens.css (charts prefer the live `--matiq-chart-N` custom properties
 * read via getComputedStyle so palette theming works without a rebuild). */
export const PALETTE = [
  '#2C5AA0', '#3C8F7B', '#C2762B', '#8A5FC4',
  '#B84B5E', '#4C9BC9', '#7A8B45', '#C4577A',
];

export function readChartPalette(el: Element): string[] {
  const style = getComputedStyle(el);
  const colors: string[] = [];
  for (let i = 1; i <= 8; i += 1) {
    const v = style.getPropertyValue(`--matiq-chart-${i}`).trim();
    colors.push(v || PALETTE[i - 1]!);
  }
  return colors;
}

export interface ResizeResult {
  ctx: CanvasRenderingContext2D;
  cssWidth: number;
  cssHeight: number;
}

export function resizeCanvasToDisplaySize(canvas: HTMLCanvasElement): ResizeResult {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('matiq: 2D canvas context unavailable');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, cssWidth: rect.width, cssHeight: rect.height };
}

/** Formats chart values using the current `configureMatiq({ locale })`
 * setting (English/`en-US` digits and grouping by default). */
export function formatNumber(n: number): string {
  return new Intl.NumberFormat(getMessages().locale).format(n);
}

export function niceMax(value: number): number {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const residual = value / magnitude;
  let niceResidual: number;
  if (residual <= 1) niceResidual = 1;
  else if (residual <= 2) niceResidual = 2;
  else if (residual <= 5) niceResidual = 5;
  else niceResidual = 10;
  return niceResidual * magnitude;
}
