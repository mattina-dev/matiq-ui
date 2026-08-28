import { resizeCanvasToDisplaySize, formatNumber, normalizeChartData, readChartPalette } from '../utils/canvas-utils.js';
import { prefersReducedMotion, DURATION } from '../animation.js';
import { getMessages, format } from '../i18n.js';
import type { ChartDatum } from '../types.js';

const STYLE = `
  :host {
    --mn-ink: var(--matiq-ink, #16202B); --mn-ink-muted: var(--matiq-ink-muted, #57626E);
    --mn-line: var(--matiq-line, #D6DBDA); --mn-bg: var(--matiq-bg, #FFFFFF);
    display: block; font-family: var(--matiq-font, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);
  }
  .title { font-size: 14px; font-weight: 700; color: var(--mn-ink); margin-bottom: 10px; }
  .layout { display: flex; gap: 22px; align-items: center; flex-wrap: wrap; }
  .wrap { position: relative; width: 200px; height: 200px; flex: 0 0 auto; }
  canvas { width: 100%; height: 100%; display: block; cursor: pointer; }
  .kpi {
    position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
    pointer-events: none; text-align: center;
  }
  .kpi .num { font-size: 20px; font-weight: 800; color: var(--mn-ink); font-variant-numeric: tabular-nums; }
  .kpi .lbl { font-size: 10.5px; color: var(--mn-ink-muted); }
  .legend { display: flex; flex-direction: column; gap: 7px; flex: 1; min-width: 160px; }
  .legend-item { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--mn-ink); cursor: pointer; padding: 3px 6px; border-radius: 6px; }
  .legend-item:hover, .legend-item.active { background: var(--mn-line); }
  .swatch { width: 11px; height: 11px; border-radius: 3px; flex: 0 0 auto; }
  .pct { color: var(--mn-ink-muted); font-variant-numeric: tabular-nums; margin-inline-start: auto; font-size: 12px; }
  .tooltip {
    position: absolute; background: var(--mn-ink); color: var(--mn-bg, #fff); font-size: 12px; padding: 5px 9px; border-radius: 6px;
    pointer-events: none; opacity: 0; transition: opacity .1s ease; white-space: nowrap; z-index: 2;
  }
  .tooltip.show { opacity: 1; }
  .warning { font-size: 12px; color: var(--matiq-danger, #B3261E); margin-top: 6px; max-width: 46ch; }
  table.data-table { border-collapse: collapse; font-size: 13px; margin-top: 8px; }
  table.data-table:not(.visible) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  table.data-table th, table.data-table td { border: 1px solid var(--mn-line); padding: 5px 10px; text-align: start; font-variant-numeric: tabular-nums; }
  .sr-only-toggle { font-size: 11px; color: var(--mn-ink-muted); background: transparent; border: 1px dashed var(--mn-line); border-radius: 5px; padding: 3px 8px; margin-top: 8px; cursor: pointer; }
`;

const TEMPLATE = document.createElement('template');
TEMPLATE.innerHTML = `
<style>${STYLE}</style>
<div class="title" part="title"></div>
<div class="layout">
  <div class="wrap">
    <canvas role="img" aria-label=""></canvas>
    <div class="kpi"><span class="num"></span><span class="lbl"></span></div>
    <div class="tooltip"></div>
  </div>
  <div class="legend"></div>
</div>
<div class="warning" hidden></div>
<table class="data-table"></table>
<button type="button" class="sr-only-toggle"></button>
`;

interface SliceGeom { start: number; end: number; d: ChartDatum; i: number; }

export class MatiqPieChart extends HTMLElement {
  static get observedAttributes() { return ['data', 'title', 'donut', 'max-slices']; }

  private root: ShadowRoot;
  private _data: ChartDatum[] = [];
  private hoverIdx = -1;
  private slices: SliceGeom[] = [];
  private ro: ResizeObserver | null = null;
  private progress = 0;
  private rafId: number | null = null;

  private canvas!: HTMLCanvasElement;
  private tooltip!: HTMLElement;
  private legend!: HTMLElement;
  private titleEl!: HTMLElement;
  private kpiNum!: HTMLElement;
  private warningEl!: HTMLElement;
  private table!: HTMLTableElement;
  private tableToggle!: HTMLButtonElement;

  constructor() {
    super();
    this.root = this.attachShadow({ mode: 'open' });
    this.root.appendChild(TEMPLATE.content.cloneNode(true));
  }

  connectedCallback(): void {
    this.canvas = this.root.querySelector('canvas')!;
    this.tooltip = this.root.querySelector('.tooltip')!;
    this.legend = this.root.querySelector('.legend')!;
    this.titleEl = this.root.querySelector('.title')!;
    this.kpiNum = this.root.querySelector('.kpi .num')!;
    this.warningEl = this.root.querySelector('.warning')!;
    this.table = this.root.querySelector('.data-table')!;
    this.tableToggle = this.root.querySelector('.sr-only-toggle')!;
    this.tableToggle.textContent = getMessages().pieChart.showDataTable;
    this.root.querySelector('.kpi .lbl')!.textContent = getMessages().pieChart.total;

    this.parse();
    this.runEntrance();
    this.renderLegend();

    this.ro = new ResizeObserver(() => this.draw());
    this.ro.observe(this.canvas);
    this.canvas.addEventListener('mousemove', (e) => this.onHover(e));
    this.canvas.addEventListener('mouseleave', () => { this.hoverIdx = -1; this.tooltip.classList.remove('show'); this.draw(); });
    this.tableToggle.addEventListener('click', () => {
      const visible = this.table.classList.toggle('visible');
      const t = getMessages().pieChart;
      this.tableToggle.textContent = visible ? t.hideDataTable : t.showDataTable;
    });
  }

  disconnectedCallback(): void {
    this.ro?.disconnect();
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  attributeChangedCallback(): void {
    if (!this.canvas) return;
    this.parse();
    this.draw();
    this.renderLegend();
  }

  /** Allow `el.data = [...]` in plain JS, not just the `data="[...]"` attribute. */
  get data(): ChartDatum[] { return this._data; }
  set data(v: ChartDatum[]) { this.setAttribute('data', JSON.stringify(v || [])); }

  private parse(): void {
    let raw: ChartDatum[] = [];
    try { raw = normalizeChartData(JSON.parse(this.getAttribute('data') || '[]')); } catch { raw = []; }
    raw = [...raw].sort((a, b) => b.value - a.value);

    const t = getMessages().pieChart;
    const maxSlices = Number(this.getAttribute('max-slices') || 6);
    this.warningEl.hidden = true;
    if (raw.length > maxSlices) {
      const head = raw.slice(0, maxSlices - 1);
      const restSum = raw.slice(maxSlices - 1).reduce((s, d) => s + d.value, 0);
      this._data = [...head, { label: t.otherLabel, value: restSum }];
      if (raw.length > maxSlices + 3) {
        this.warningEl.hidden = false;
        this.warningEl.textContent = format(t.tooManySlicesWarning, { count: raw.length, shown: maxSlices - 1 });
      }
    } else {
      this._data = raw;
    }

    this.titleEl.textContent = this.getAttribute('title') || '';
    this.canvas.setAttribute('aria-label', this.getAttribute('title') || t.defaultAriaLabel);
    const total = this._data.reduce((s, d) => s + d.value, 0);
    this.kpiNum.textContent = formatNumber(total);
    this.renderTable(total);
  }

  private renderTable(total: number): void {
    const t = getMessages().pieChart;
    const rows = this._data.map((d) => `<tr><th scope="row">${d.label}</th><td>${d.value}</td><td>${total ? ((d.value / total) * 100).toFixed(1) : '0'}%</td></tr>`).join('');
    this.table.innerHTML = `<caption>${this.getAttribute('title') || t.defaultCaption}</caption><tr><th></th><th scope="col">${t.valueColumn}</th><th scope="col">${t.percentColumn}</th></tr>${rows}`;
  }

  private renderLegend(): void {
    const total = this._data.reduce((s, d) => s + d.value, 0) || 1;
    const palette = readChartPalette(this);
    this.legend.innerHTML = this._data.map((d, i) => `
      <div class="legend-item" data-i="${i}" role="button" tabindex="0" aria-label="${d.label}: ${formatNumber(d.value)}, ${((d.value / total) * 100).toFixed(1)}%">
        <span class="swatch" style="background:${palette[i % palette.length]}"></span>
        <span>${d.label}</span>
        <span class="pct">${((d.value / total) * 100).toFixed(1)}%</span>
      </div>`).join('');
    this.legend.querySelectorAll<HTMLElement>('.legend-item').forEach((el) => {
      const setHover = (v: boolean) => { this.hoverIdx = v ? Number(el.dataset.i) : -1; this.draw(); };
      el.addEventListener('mouseenter', () => setHover(true));
      el.addEventListener('mouseleave', () => setHover(false));
      el.addEventListener('focus', () => setHover(true));
      el.addEventListener('blur', () => setHover(false));
    });
  }

  private runEntrance(): void {
    if (prefersReducedMotion()) { this.progress = 1; this.draw(); return; }
    const start = performance.now();
    const duration = DURATION.slow + 150;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      this.progress = 1 - Math.pow(1 - t, 3);
      this.draw();
      if (t < 1) this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  private draw(): void {
    const { ctx, cssWidth, cssHeight } = resizeCanvasToDisplaySize(this.canvas);
    ctx.clearRect(0, 0, cssWidth, cssHeight);
    if (!this._data.length) return;

    const palette = readChartPalette(this);
    const total = this._data.reduce((s, d) => s + d.value, 0) || 1;
    const cx = cssWidth / 2;
    const cy = cssHeight / 2;
    const r = Math.min(cssWidth, cssHeight) / 2 - 6;
    const inner = this.hasAttribute('donut') ? r * 0.62 : 0;
    let angle = -Math.PI / 2;
    const sweep = Math.PI * 2 * this.progress;

    this.slices = [];

    this._data.forEach((d, i) => {
      const fullSlice = (d.value / total) * Math.PI * 2;
      const sliceEnd = Math.min(angle + fullSlice, -Math.PI / 2 + sweep);
      if (sliceEnd <= angle) { angle += fullSlice; return; }
      const isHover = i === this.hoverIdx;
      const rOuter = isHover ? r + 4 : r;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, rOuter, angle, sliceEnd);
      ctx.closePath();
      ctx.fillStyle = palette[i % palette.length]!;
      ctx.globalAlpha = this.hoverIdx === -1 || isHover ? 1 : 0.45;
      ctx.fill();
      ctx.globalAlpha = 1;
      this.slices.push({ start: angle, end: angle + fullSlice, d, i });
      angle += fullSlice;
    });

    if (inner > 0) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(cx, cy, inner, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    (this.root.querySelector('.kpi') as HTMLElement).style.display = inner > 0 ? 'flex' : 'none';
  }

  private onHover(e: MouseEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const x = e.clientX - rect.left - cx;
    const y = e.clientY - rect.top - cy;
    const dist = Math.hypot(x, y);
    const r = Math.min(rect.width, rect.height) / 2 - 6;
    let a = Math.atan2(y, x);
    if (a < -Math.PI / 2) a += Math.PI * 2;
    if (dist > r) { this.hoverIdx = -1; this.tooltip.classList.remove('show'); this.draw(); return; }
    const hit = this.slices.find((s) => a >= s.start && a <= s.end);
    if (!hit) { this.hoverIdx = -1; this.draw(); return; }
    this.hoverIdx = hit.i;
    const total = this._data.reduce((s, d) => s + d.value, 0);
    this.tooltip.textContent = `${hit.d.label}: ${formatNumber(hit.d.value)} (${((hit.d.value / total) * 100).toFixed(1)}%)`;
    this.tooltip.style.left = e.clientX - rect.left + 12 + 'px';
    this.tooltip.style.top = e.clientY - rect.top + 8 + 'px';
    this.tooltip.classList.add('show');
    this.draw();
  }
}

if (!customElements.get('matiq-pie-chart')) {
  customElements.define('matiq-pie-chart', MatiqPieChart);
}
