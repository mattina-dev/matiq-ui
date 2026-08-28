/**
 * Accessibility assertions that check real semantics rather than presence.
 *
 * These verify the specific properties Matiq claims: an accessible name
 * exists, ARIA state tracks actual state, focus is trapped and restored, and
 * chart data is reachable as a table. They are *not* a WCAG conformance
 * check — automated tooling cannot establish conformance, and this suite
 * makes no such claim.
 */

import { shadow } from './dom.js';

/**
 * Resolves an element's accessible name the way the practical subset of
 * accname applies here: `aria-label`, then `aria-labelledby`, then content.
 */
export function accessibleName(el: Element): string {
  const label = el.getAttribute('aria-label');
  if (label) return label.trim();

  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const root = el.getRootNode() as Document | ShadowRoot;
    const names = labelledBy
      .split(/\s+/)
      .map((id) => root.querySelector(`#${CSS.escape(id)}`)?.textContent?.trim() ?? '')
      .filter(Boolean);
    if (names.length) return names.join(' ');
  }

  if (el instanceof HTMLImageElement) return el.alt.trim();
  return (el.textContent ?? '').trim();
}

/** Every interactive control must be reachable and announced. */
export function assertHasAccessibleName(el: Element, context: string): void {
  const name = accessibleName(el);
  if (!name) {
    throw new Error(`${context}: <${el.tagName.toLowerCase()}> has no accessible name`);
  }
}

/** Elements a keyboard user can reach, in tab order, within a root. */
export function focusableWithin(root: ParentNode): HTMLElement[] {
  const selector = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(',');
  return [...root.querySelectorAll<HTMLElement>(selector)];
}

/** Reads the shared live region installed by `a11y.ts`, if present. */
export function liveRegion(): HTMLElement | null {
  return document.querySelector('[role="status"][aria-live="polite"]');
}

/** The text most recently announced to screen readers. */
export function lastAnnouncement(): string {
  return liveRegion()?.textContent?.trim() ?? '';
}

/** Removes the shared live region so an assertion cannot see a stale message. */
export function resetAnnouncements(): void {
  liveRegion()?.remove();
}

/**
 * Reads a chart's screen-reader data table as plain rows. Charts render to
 * canvas, so this table is the only representation assistive technology can
 * reach — asserting on it is asserting on the accessible output.
 */
export function readDataTable(chart: Element): Array<{ header: string; cells: string[] }> {
  const table = shadow(chart).querySelector('table.data-table');
  if (!table) throw new Error('chart has no data table');
  return [...table.querySelectorAll('tr')]
    .map((row) => {
      const header = row.querySelector('th[scope="row"]')?.textContent?.trim() ?? '';
      const cells = [...row.querySelectorAll('td')].map((td) => td.textContent?.trim() ?? '');
      return { header, cells };
    })
    .filter((row) => row.header !== '');
}

/** The caption a screen reader would read for a chart's data table. */
export function dataTableCaption(chart: Element): string {
  return shadow(chart).querySelector('table.data-table caption')?.textContent?.trim() ?? '';
}
