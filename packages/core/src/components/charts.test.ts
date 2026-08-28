import { afterEach, describe, expect, it } from 'vitest';
import '../index.js';
import type { MatiqBarChart } from './bar-chart.js';
import type { MatiqPieChart } from './pie-chart.js';
import type { ChartDatum } from '../types.js';
import { cleanup, click, mount, q, qa } from '../../../../test/helpers/dom.js';
import { accessibleName, dataTableCaption, readDataTable } from '../../../../test/helpers/a11y.js';
import {
  clearCanvasCalls, getCanvasCalls, setReducedMotion, triggerResize,
} from '../../../../test/helpers/environment.js';

/**
 * Charts render to canvas, which the DOM cannot see, so "did it draw?" is
 * asserted through the recorded 2D context calls, and "what does a screen
 * reader get?" through the data table that is the accessible representation.
 */

const SALES: ChartDatum[] = [
  { label: 'Mon', value: 61 },
  { label: 'Tue', value: 74 },
  { label: 'Wed', value: 132 },
];

type AnyChart = MatiqBarChart | MatiqPieChart;

function canvasOf(el: AnyChart): HTMLCanvasElement {
  return q<HTMLCanvasElement>(el, 'canvas');
}

function drewSomething(el: AnyChart): boolean {
  return getCanvasCalls(canvasOf(el)).some((c) => c.method === 'fill' || c.method === 'fillRect');
}

function labelsDrawn(el: AnyChart): string[] {
  return getCanvasCalls(canvasOf(el))
    .filter((c) => c.method === 'fillText')
    .map((c) => String(c.args[0]));
}

afterEach(() => {
  cleanup();
});

describe.each([
  ['matiq-bar-chart'],
  ['matiq-pie-chart'],
])('%s — data property and attribute synchronization', (tag) => {
  /**
   * Regression: `el.data = [...]` was a plain property assignment with no
   * accessor, so it silently did nothing and every chart rendered blank.
   */
  it('accepts data assigned as a JavaScript property', () => {
    const el = mount<AnyChart>(tag);
    el.data = SALES;
    expect(el.data).toHaveLength(3);
    expect(el.data.map((d) => d.label).sort()).toEqual(['Mon', 'Tue', 'Wed']);
  });

  it('reflects a property assignment onto the attribute', () => {
    const el = mount<AnyChart>(tag);
    el.data = SALES;
    expect(JSON.parse(el.getAttribute('data')!)).toEqual(SALES);
  });

  it('accepts data supplied as an attribute', () => {
    const el = mount<AnyChart>(tag);
    el.setAttribute('data', JSON.stringify(SALES));
    expect(el.data).toHaveLength(3);
  });

  it('renders after a property assignment, not just after an attribute write', () => {
    const el = mount<AnyChart>(tag);
    clearCanvasCalls(canvasOf(el));
    el.data = SALES;
    expect(drewSomething(el)).toBe(true);
  });

  it('redraws when the data changes', () => {
    const el = mount<AnyChart>(tag);
    el.data = SALES;
    clearCanvasCalls(canvasOf(el));

    el.data = [{ label: 'Thu', value: 20 }];

    expect(el.data).toHaveLength(1);
    expect(drewSomething(el)).toBe(true);
    expect(readDataTable(el).map((r) => r.header)).toEqual(['Thu']);
  });

  it('clears back to the empty state when data is emptied', () => {
    const el = mount<AnyChart>(tag);
    el.data = SALES;
    el.data = [];
    expect(el.data).toEqual([]);
    expect(readDataTable(el)).toHaveLength(0);
  });

  it('treats a null assignment as empty rather than throwing', () => {
    const el = mount<AnyChart>(tag);
    el.data = SALES;
    el.data = null as unknown as ChartDatum[];
    expect(el.data).toEqual([]);
  });

  it('redraws when its container is resized', () => {
    const el = mount<AnyChart>(tag);
    el.data = SALES;
    clearCanvasCalls(canvasOf(el));

    triggerResize(canvasOf(el));

    expect(drewSomething(el)).toBe(true);
  });
});

describe.each([
  ['matiq-bar-chart'],
  ['matiq-pie-chart'],
])('%s — invalid data', (tag) => {
  it('ignores malformed JSON', () => {
    const el = mount<AnyChart>(tag);
    el.setAttribute('data', 'definitely not json');
    expect(el.data).toEqual([]);
    expect(readDataTable(el)).toHaveLength(0);
  });

  it('ignores a non-array payload instead of corrupting its state', () => {
    // A JSON object is valid in an attribute, and used to throw inside the
    // attribute callback where the reaction swallowed it.
    const el = mount<AnyChart>(tag);
    el.data = SALES;
    el.setAttribute('data', '{"not":"an array"}');
    expect(Array.isArray(el.data)).toBe(true);
    expect(el.data).toEqual([]);
  });

  it('drops entries that are not plottable data points', () => {
    const el = mount<AnyChart>(tag);
    el.data = [
      { label: 'good', value: 10 },
      null as unknown as ChartDatum,
      { label: 'no value' } as ChartDatum,
      { value: 5 } as unknown as ChartDatum,
      { label: 'text', value: 'lots' as unknown as number },
      { label: 'nan', value: Number.NaN },
      { label: 'infinite', value: Number.POSITIVE_INFINITY },
      { label: 'also good', value: 4 },
    ];

    expect(el.data.map((d) => d.label)).toEqual(expect.arrayContaining(['good', 'also good']));
    expect(el.data).toHaveLength(2);
    // Nothing unplottable reaches the accessible table either.
    expect(readDataTable(el).map((r) => r.header).sort()).toEqual(['also good', 'good']);
  });

  it('handles an all-zero dataset without dividing by zero', () => {
    const el = mount<AnyChart>(tag);
    expect(() => {
      el.data = [{ label: 'a', value: 0 }, { label: 'b', value: 0 }];
    }).not.toThrow();
    expect(el.data).toHaveLength(2);
    for (const row of readDataTable(el)) {
      expect(row.cells.join(' ')).not.toContain('NaN');
    }
  });

  it('never writes NaN into the accessible table', () => {
    const el = mount<AnyChart>(tag);
    el.data = SALES;
    for (const row of readDataTable(el)) {
      expect(row.cells.join(' ')).not.toMatch(/NaN|undefined/);
    }
  });
});

describe('MatiqBarChart — rendering and options', () => {
  it('draws one filled bar per data point', () => {
    const el = mount<MatiqBarChart>('matiq-bar-chart');
    clearCanvasCalls(canvasOf(el));
    el.data = SALES;
    const fills = getCanvasCalls(canvasOf(el)).filter((c) => c.method === 'fillRect');
    expect(fills.length).toBeGreaterThanOrEqual(SALES.length);
  });

  it('labels bars directly so colour is not the only carrier of meaning', () => {
    const el = mount<MatiqBarChart>('matiq-bar-chart');
    el.data = SALES;
    const drawn = labelsDrawn(el);
    for (const point of SALES) {
      expect(drawn).toContain(point.label);
    }
  });

  it('sorts descending when asked', () => {
    const el = mount<MatiqBarChart>('matiq-bar-chart', { sort: 'desc' });
    el.data = SALES;
    expect(el.data.map((d) => d.value)).toEqual([132, 74, 61]);
  });

  it('sorts ascending when asked', () => {
    const el = mount<MatiqBarChart>('matiq-bar-chart', { sort: 'asc' });
    el.data = SALES;
    expect(el.data.map((d) => d.value)).toEqual([61, 74, 132]);
  });

  it('preserves the supplied order by default', () => {
    const el = mount<MatiqBarChart>('matiq-bar-chart');
    el.data = SALES;
    expect(el.data.map((d) => d.label)).toEqual(['Mon', 'Tue', 'Wed']);
  });

  it('re-sorts when the sort attribute changes', () => {
    const el = mount<MatiqBarChart>('matiq-bar-chart');
    el.data = SALES;
    el.setAttribute('sort', 'desc');
    expect(el.data.map((d) => d.value)).toEqual([132, 74, 61]);
    el.setAttribute('sort', 'asc');
    expect(el.data.map((d) => d.value)).toEqual([61, 74, 132]);
  });

  it('redraws in the horizontal orientation', () => {
    const el = mount<MatiqBarChart>('matiq-bar-chart');
    el.data = SALES;
    clearCanvasCalls(canvasOf(el));
    el.setAttribute('orientation', 'horizontal');
    expect(drewSomething(el)).toBe(true);
  });

  it('shows the title', () => {
    const el = mount<MatiqBarChart>('matiq-bar-chart', { title: 'Weekly sales' });
    el.data = SALES;
    expect(q(el, '.title').textContent).toBe('Weekly sales');
  });
});

describe('MatiqPieChart — rendering and options', () => {
  it('draws one arc per slice', () => {
    const el = mount<MatiqPieChart>('matiq-pie-chart');
    clearCanvasCalls(canvasOf(el));
    el.data = SALES;
    const arcs = getCanvasCalls(canvasOf(el)).filter((c) => c.method === 'arc');
    expect(arcs.length).toBeGreaterThanOrEqual(SALES.length);
  });

  it('sorts slices descending so the largest is identifiable', () => {
    const el = mount<MatiqPieChart>('matiq-pie-chart');
    el.data = SALES;
    expect(el.data.map((d) => d.value)).toEqual([132, 74, 61]);
  });

  it('lists every slice in the legend with its percentage', () => {
    const el = mount<MatiqPieChart>('matiq-pie-chart');
    el.data = [{ label: 'Chrome', value: 75 }, { label: 'Safari', value: 25 }];
    const items = qa(el, '.legend-item');
    expect(items).toHaveLength(2);
    expect(items[0]!.textContent).toContain('Chrome');
    expect(items[0]!.textContent).toContain('75.0%');
    expect(items[1]!.textContent).toContain('25.0%');
  });

  it('shows the total in donut mode', () => {
    const el = mount<MatiqPieChart>('matiq-pie-chart', { donut: '' });
    el.data = SALES;
    expect(q(el, '.kpi .num').textContent).toBe('267');
  });

  it('caps slices and merges the remainder into a single bucket', () => {
    const el = mount<MatiqPieChart>('matiq-pie-chart', { 'max-slices': '3' });
    el.data = [
      { label: 'a', value: 50 },
      { label: 'b', value: 20 },
      { label: 'c', value: 15 },
      { label: 'd', value: 10 },
      { label: 'e', value: 5 },
    ];

    expect(el.data).toHaveLength(3);
    expect(el.data.at(-1)!.label).toBe('Other');
    expect(el.data.at(-1)!.value).toBe(30);
  });

  it('does not merge when the data fits within the cap', () => {
    const el = mount<MatiqPieChart>('matiq-pie-chart', { 'max-slices': '6' });
    el.data = SALES;
    expect(el.data).toHaveLength(3);
    expect(el.data.map((d) => d.label)).not.toContain('Other');
  });

  it('warns only when the data is far past the cap', () => {
    const el = mount<MatiqPieChart>('matiq-pie-chart', { 'max-slices': '6' });

    el.data = Array.from({ length: 7 }, (_, i) => ({ label: `c${i}`, value: 10 }));
    expect(q<HTMLElement>(el, '.warning').hidden).toBe(true);

    el.data = Array.from({ length: 14 }, (_, i) => ({ label: `c${i}`, value: 10 }));
    const warning = q<HTMLElement>(el, '.warning');
    expect(warning.hidden).toBe(false);
    expect(warning.textContent).toContain('14');
  });

  it('the merged total equals the sum of the values it replaced', () => {
    const el = mount<MatiqPieChart>('matiq-pie-chart', { 'max-slices': '3' });
    const input = [
      { label: 'a', value: 7 }, { label: 'b', value: 5 },
      { label: 'c', value: 3 }, { label: 'd', value: 2 }, { label: 'e', value: 1 },
    ];
    el.data = input;
    const rendered = el.data.reduce((sum, d) => sum + d.value, 0);
    expect(rendered).toBe(input.reduce((sum, d) => sum + d.value, 0));
  });
});

describe.each([
  ['matiq-bar-chart'],
  ['matiq-pie-chart'],
])('%s — accessible data representation', (tag) => {
  it('exposes the canvas as an image with an accessible name', () => {
    const el = mount<AnyChart>(tag, { title: 'Weekly sales' });
    el.data = SALES;
    const canvas = canvasOf(el);
    expect(canvas.getAttribute('role')).toBe('img');
    expect(accessibleName(canvas)).toBe('Weekly sales');
  });

  it('falls back to a descriptive name when no title is given', () => {
    const el = mount<AnyChart>(tag);
    el.data = SALES;
    expect(accessibleName(canvasOf(el))).toBeTruthy();
  });

  it('keeps the data table in the DOM at all times, not only once revealed', () => {
    const el = mount<AnyChart>(tag);
    el.data = SALES;
    const table = q(el, 'table.data-table');
    expect(table.classList.contains('visible')).toBe(false);
    expect(readDataTable(el)).toHaveLength(3);
  });

  it('gives every value a row header and a caption', () => {
    const el = mount<AnyChart>(tag, { title: 'Weekly sales' });
    el.data = SALES;

    expect(dataTableCaption(el)).toBe('Weekly sales');
    const rows = readDataTable(el);
    expect(rows.map((r) => r.header).sort()).toEqual(['Mon', 'Tue', 'Wed']);
    for (const row of rows) {
      expect(row.cells[0]).toBeTruthy();
    }
  });

  it('the table mirrors the values that were plotted', () => {
    const el = mount<AnyChart>(tag);
    el.data = SALES;
    const table = readDataTable(el);
    for (const point of el.data) {
      const row = table.find((r) => r.header === point.label);
      expect(row, `no table row for ${point.label}`).toBeTruthy();
      expect(row!.cells[0]).toBe(String(point.value));
    }
  });

  it('the toggle reveals and hides the table and reports its own state', () => {
    const el = mount<AnyChart>(tag);
    el.data = SALES;
    const toggle = q<HTMLButtonElement>(el, '.sr-only-toggle');
    const table = q(el, 'table.data-table');
    const initialLabel = toggle.textContent;

    click(toggle);
    expect(table.classList.contains('visible')).toBe(true);
    expect(toggle.textContent).not.toBe(initialLabel);

    click(toggle);
    expect(table.classList.contains('visible')).toBe(false);
    expect(toggle.textContent).toBe(initialLabel);
  });

  it('the toggle has an accessible name', () => {
    const el = mount<AnyChart>(tag);
    el.data = SALES;
    expect(accessibleName(q(el, '.sr-only-toggle'))).toBeTruthy();
  });
});

describe('MatiqPieChart — accessible percentages', () => {
  it('gives the table a percentage column, so proportion is not left to arc angle', () => {
    const el = mount<MatiqPieChart>('matiq-pie-chart');
    el.data = [{ label: 'Chrome', value: 75 }, { label: 'Safari', value: 25 }];
    const rows = readDataTable(el);
    expect(rows.find((r) => r.header === 'Chrome')!.cells).toEqual(['75', '75.0%']);
    expect(rows.find((r) => r.header === 'Safari')!.cells).toEqual(['25', '25.0%']);
  });

  it('labels each legend entry with its value and percentage', () => {
    const el = mount<MatiqPieChart>('matiq-pie-chart');
    el.data = [{ label: 'Chrome', value: 75 }, { label: 'Safari', value: 25 }];
    const name = accessibleName(qa(el, '.legend-item')[0]!);
    expect(name).toContain('Chrome');
    expect(name).toContain('75');
  });
});

describe('charts — entrance animation', () => {
  it('draws immediately at full state under reduced motion', () => {
    setReducedMotion(true);
    const el = mount<MatiqBarChart>('matiq-bar-chart');
    clearCanvasCalls(canvasOf(el));
    el.data = SALES;
    expect(drewSomething(el)).toBe(true);
  });

  it('still renders every data point when motion is enabled', () => {
    setReducedMotion(false);
    const el = mount<MatiqBarChart>('matiq-bar-chart');
    el.data = SALES;
    // The entrance animates over several frames, but the accessible
    // representation must be complete and correct immediately.
    expect(readDataTable(el)).toHaveLength(3);
    expect(el.data).toHaveLength(3);
  });
});
