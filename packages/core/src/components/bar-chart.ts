import { resizeCanvasToDisplaySize, formatNumber, niceMax, normalizeChartData, readChartPalette } from '../utils/canvas-utils.js';
import { prefersReducedMotion, DURATION } from '../animation.js';
import { getMessages } from '../i18n.js';
import type { ChartDatum } from '../types.js';

const STYLE = `
  :host {
    --mn-ink: var(--matiq-ink, #16202B); --mn-ink-muted: var(--matiq-ink-muted, #57626E);
    --mn-line: var(--matiq-line, #D6DBDA); --mn-accent: var(--matiq-accent, #2C5AA0);
    --mn-bg: var(--matiq-bg, #FFFFFF);
    display: block; font-family: var(--matiq-font, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);
  }
  .title { font-size: 14px; font-weight: 700; color: var(--mn-ink); margin-bottom: 10px; }
  .wrap { position: relative; }
  canvas { display: block; width: 100%; height: 260px; }
  .tooltip {
    position: absolute; background: var(--mn-ink); color: var(--mn-bg, #fff); font-size: 12px; padding: 5px 9px;
    border-radius: 6px; pointer-events: none; opacity: 0; transform: translate(-50%, -110%); white-space: nowrap;
    font-variant-numeric: tabular-nums; transition: opacity .1s ease; z-index: 2;
  }
  .tooltip.show { opacity: 1; }
  .sr-table { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .sr-only-toggle {
    font-size: 11px; color: var(--mn-ink-muted); background: transparent; border: 1px dashed var(--mn-line);
    border-radius: 5px; padding: 3px 8px; margin-top: 8px; cursor: pointer;
  }
  table.data-table { border-collapse: collapse; font-size: 13px; margin-top: 8px; }
  table.data-table:not(.visible) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  table.data-table th, table.data-table td { border: 1px solid var(--mn-line); padding: 5px 10px; text-align: start; font-variant-numeric: tabular-nums; }
`;

const TEMPLATE = document.createElement('template');
TEMPLATE.innerHTML = `
<style>${STYLE}</style>
<div class="title" part="title"></div>
<div class="wrap">
  <canvas role="img" aria-label=""></canvas>
  <div class="tooltip"></div>
</div>
<table class="data-table"></table>
<button type="button" class="sr-only-toggle"></button>
`;

interface BarGeom { x: number; y: number; w: number; h: number; d: ChartDatum; }

export class MatiqBarChart extends HTMLElement {
  static get observedAttributes() { return ['data', 'title', 'orientation', 'sort', 'highlight']; }

  private root: ShadowRoot;
  private _data: ChartDatum[] = [];
  private bars: BarGeom[] = [];
  private ro: ResizeObserver | null = null;
  private progress = 0; // 0..1 entrance animation progress
  private rafId: number | null = null;

  private canvas!: HTMLCanvasElement;
  private tooltip!: HTMLElement;
  private titleEl!: HTMLElement;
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
    this.titleEl = this.root.querySelector('.title')!;
    this.table = this.root.querySelector('.data-table')!;
    this.tableToggle = this.root.querySelector('.sr-only-toggle')!;
    this.tableToggle.textContent = getMessages().barChart.showDataTable;

    this.parse();
    this.runEntrance();

    this.ro = new ResizeObserver(() => this.draw());
    this.ro.observe(this.canvas);
    this.canvas.addEventListener('mousemove', (e) => this.onHover(e));
    this.canvas.addEventListener('mouseleave', () => this.tooltip.classList.remove('show'));
    this.tableToggle.addEventListener('click', () => {
      const visible = this.table.classList.toggle('visible');
      const t = getMessages().barChart;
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
  }

  /** Allow `el.data = [...]` in plain JS, not just the `data="[...]"` attribute. */
  get data(): ChartDatum[] { return this._data; }
  set data(v: ChartDatum[]) { this.setAttribute('data', JSON.stringify(v || [])); }

  private parse(): void {
    let parsed: ChartDatum[] = [];
    try { parsed = normalizeChartData(JSON.parse(this.getAttribute('data') || '[]')); } catch { parsed = []; }
    const sort = this.getAttribute('sort') || 'none';
    if (sort === 'desc') parsed = [...parsed].sort((a, b) => b.value - a.value);
    if (sort === 'asc') parsed = [...parsed].sort((a, b) => a.value - b.value);
    this._data = parsed;
    this.titleEl.textContent = this.getAttribute('title') || '';
    this.canvas.setAttribute('aria-label', this.getAttribute('title') || getMessages().barChart.defaultAriaLabel);
    this.renderTable();
  }

  private renderTable(): void {
    const rows = this._data.map((d) => `<tr><th scope="row">${d.label}</th><td>${d.value}</td></tr>`).join('');
    this.table.innerHTML = `<caption>${this.getAttribute('title') || getMessages().barChart.defaultCaption}</caption>${rows}`;
  }

  private runEntrance(): void {
    if (prefersReducedMotion()) { this.progress = 1; this.draw(); return; }
    const start = performance.now();
    const duration = DURATION.slow + 120;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      this.progress = 1 - Math.pow(1 - t, 3); // ease-out cubic, matches EASING.standard family
      this.draw();
      if (t < 1) this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  private draw(): void {
    const { ctx, cssWidth, cssHeight } = resizeCanvasToDisplaySize(this.canvas);
    ctx.clearRect(0, 0, cssWidth, cssHeight);
    if (!this._data.length) return;

    const horizontal = this.getAttribute('orientation') === 'horizontal';
    const highlight = this.getAttribute('highlight');
    const style = getComputedStyle(this);
    const ink = style.getPropertyValue('--mn-ink').trim() || '#16202B';
    const inkMuted = style.getPropertyValue('--mn-ink-muted').trim() || '#57626E';
    const line = style.getPropertyValue('--mn-line').trim() || '#D6DBDA';
    const accent = readChartPalette(this)[0]!;

    const max = niceMax(Math.max(...this._data.map((d) => d.value)));
    const padL = horizontal ? 90 : 34;
    const padB = horizontal ? 20 : 40;
    const padT = 10;
    const padR = 14;
    const plotW = cssWidth - padL - padR;
    const plotH = cssHeight - padT - padB;

    ctx.strokeStyle = line;
    ctx.fillStyle = inkMuted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.lineWidth = 1;

    this.bars = [];
    const p = this.progress;

    if (!horizontal) {
      ctx.beginPath();
      ctx.moveTo(padL, padT + plotH);
      ctx.lineTo(padL + plotW, padT + plotH);
      ctx.stroke();

      const gap = plotW / this._data.length;
      const barW = Math.min(46, gap * 0.55);
      this._data.forEach((d, i) => {
        const cx = padL + gap * i + gap / 2;
        const fullH = (d.value / max) * plotH;
        const h = fullH * p;
        const y = padT + plotH - h;
        ctx.fillStyle = accent;
        ctx.globalAlpha = highlight && highlight !== d.label ? 0.35 : 1;
        ctx.fillRect(cx - barW / 2, y, barW, h);
        ctx.globalAlpha = 1;
        if (p > 0.6) {
          ctx.fillStyle = ink;
          ctx.globalAlpha = Math.min(1, (p - 0.6) / 0.4);
          ctx.textAlign = 'center';
          ctx.fillText(formatNumber(d.value), cx, y - 6);
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = inkMuted;
        ctx.textAlign = 'center';
        ctx.fillText(d.label, cx, padT + plotH + 16);
        this.bars.push({ x: cx - barW / 2, y, w: barW, h, d });
      });
    } else {
      ctx.beginPath();
      ctx.moveTo(padL, padT);
      ctx.lineTo(padL, padT + plotH);
      ctx.stroke();

      const gap = plotH / this._data.length;
      const barH = Math.min(28, gap * 0.55);
      this._data.forEach((d, i) => {
        const cy = padT + gap * i + gap / 2;
        const fullW = (d.value / max) * plotW;
        const w = fullW * p;
        ctx.globalAlpha = highlight && highlight !== d.label ? 0.35 : 1;
        ctx.fillStyle = accent;
        ctx.fillRect(padL, cy - barH / 2, w, barH);
        ctx.globalAlpha = 1;
        if (p > 0.6) {
          ctx.fillStyle = ink;
          ctx.globalAlpha = Math.min(1, (p - 0.6) / 0.4);
          ctx.textAlign = 'left';
          ctx.fillText(formatNumber(d.value), padL + w + 6, cy + 4);
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = inkMuted;
        ctx.textAlign = 'right';
        ctx.fillText(d.label, padL - 8, cy + 4);
        this.bars.push({ x: padL, y: cy - barH / 2, w: fullW, h: barH, d });
      });
    }
  }

  private onHover(e: MouseEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = this.bars.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (!hit) { this.tooltip.classList.remove('show'); return; }
    this.tooltip.textContent = `${hit.d.label}: ${formatNumber(hit.d.value)}`;
    this.tooltip.style.left = (hit.x + hit.w / 2) + 'px';
    this.tooltip.style.top = hit.y + 'px';
    this.tooltip.classList.add('show');
  }
}

if (!customElements.get('matiq-bar-chart')) {
  customElements.define('matiq-bar-chart', MatiqBarChart);
}
