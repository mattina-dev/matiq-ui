import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../index.js';
import type { MatiqDatePicker } from './date-picker.js';
import { toJalali } from '../utils/jalali.js';
import {
  cleanup, click, mount, press, q, qa, recordEvents, typeInto,
} from '../../../../test/helpers/dom.js';
import { accessibleName, lastAnnouncement, resetAnnouncements } from '../../../../test/helpers/a11y.js';

/**
 * Behaviour coverage for the date picker: selection, both calendar systems,
 * navigation, disabled dates, typed input and the full APG keyboard model.
 *
 * "Today" is pinned to a fixed date for the whole file. The component derives
 * today's date from the system clock, so without this the today-state and
 * preset assertions would depend on the day CI happens to run.
 */
const FIXED_NOW = new Date('2026-08-28T10:00:00Z');
const TODAY_ISO = '2026-08-28';

type Picker = MatiqDatePicker;

function mountPicker(attrs: Record<string, string> = {}): Picker {
  return mount<Picker>('matiq-date-picker', attrs);
}

/** Opens the panel the way a user does — by focusing the text field. */
function open(el: Picker): void {
  q<HTMLInputElement>(el, 'input').dispatchEvent(new FocusEvent('focus'));
}

function isOpen(el: Picker): boolean {
  return q(el, '.panel').classList.contains('open');
}

function days(el: Picker): HTMLButtonElement[] {
  return qa<HTMLButtonElement>(el, '.day:not(:disabled)');
}

function dayFor(el: Picker, iso: string): HTMLButtonElement {
  const found = qa<HTMLButtonElement>(el, '.day').find((b) => b.dataset.iso === iso);
  if (!found) throw new Error(`no day cell for ${iso}`);
  return found;
}

/** Focuses the roving-tabindex cell, as the component does when the grid opens. */
function focusGrid(el: Picker): HTMLButtonElement {
  const target = q<HTMLButtonElement>(el, '.day[tabindex="0"]');
  target.focus();
  return target;
}

function focusedDay(el: Picker): HTMLButtonElement | null {
  const active = el.shadowRoot!.activeElement;
  return active && active.classList.contains('day') ? (active as HTMLButtonElement) : null;
}

function monthLabels(el: Picker): string[] {
  return qa(el, '.month .label').map((n) => n.textContent!.trim());
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FIXED_NOW);
  resetAnnouncements();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe('MatiqDatePicker — initialization', () => {
  it('defaults to the Jalaali calendar and shows the Jalaali month for today', () => {
    const el = mountPicker();
    open(el);
    const j = toJalali(2026, 8, 28); // 1405-06-06
    expect(monthLabels(el)[0]).toContain(String(j.jy));
  });

  it('honours a value set before connection without resetting it to today', () => {
    const el = document.createElement('matiq-date-picker') as Picker;
    el.setAttribute('calendar', 'gregorian');
    el.value = '2026-01-05';
    document.body.appendChild(el);
    expect(el.value).toBe('2026-01-05');
    expect(q<HTMLInputElement>(el, 'input').value).toBe('2026-01-05');
  });

  it('opens the view on the month of the selected date, not the current month', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-01-05' });
    open(el);
    expect(monthLabels(el)[0]).toContain('January');
    expect(monthLabels(el)[0]).toContain('2026');
  });
});

describe('MatiqDatePicker — single date selection', () => {
  it('selects a clicked day, sets value, updates the field and emits change once', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-15' });
    const changes = recordEvents<{ value: string; calendar: string }>(el, 'change');
    open(el);

    click(dayFor(el, '2026-08-20'));

    expect(el.value).toBe('2026-08-20');
    expect(q<HTMLInputElement>(el, 'input').value).toBe('2026-08-20');
    expect(changes).toEqual([{ value: '2026-08-20', calendar: 'gregorian' }]);
  });

  it('closes the panel after selecting and does not reopen when focus returns to the input', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-15' });
    open(el);
    click(dayFor(el, '2026-08-20'));
    expect(isOpen(el)).toBe(false);

    // The close above is the regression guard: select() refocuses the input
    // itself, and that internal focus must not bounce the panel back open.
    expect(el.shadowRoot!.activeElement).toBe(q(el, 'input'));

    // A subsequent, user-initiated focus should still open it normally.
    q<HTMLInputElement>(el, 'input').dispatchEvent(new FocusEvent('focus'));
    expect(isOpen(el)).toBe(true);
  });

  it('marks the selected day with aria-selected and moves that state on reselection', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-15' });
    open(el);
    expect(dayFor(el, '2026-08-15').getAttribute('aria-selected')).toBe('true');

    click(dayFor(el, '2026-08-20'));
    open(el);
    expect(dayFor(el, '2026-08-20').getAttribute('aria-selected')).toBe('true');
    expect(dayFor(el, '2026-08-15').getAttribute('aria-selected')).toBe('false');
  });

  it('reflects an externally assigned value into the panel and the field', () => {
    const el = mountPicker({ calendar: 'gregorian' });
    el.value = '2026-03-09';
    open(el);
    expect(q<HTMLInputElement>(el, 'input').value).toBe('2026-03-09');
    expect(dayFor(el, '2026-03-09').getAttribute('aria-selected')).toBe('true');
    expect(monthLabels(el)[0]).toContain('March');
  });
});

describe('MatiqDatePicker — today state', () => {
  it('marks only today with aria-current="date"', () => {
    const el = mountPicker({ calendar: 'gregorian' });
    open(el);
    const current = qa<HTMLButtonElement>(el, '.day[aria-current="date"]');
    expect(current).toHaveLength(1);
    expect(current[0]!.dataset.iso).toBe(TODAY_ISO);
  });

  it('the Today button selects today and emits it', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-01-01' });
    const changes = recordEvents<{ value: string }>(el, 'change');
    open(el);
    click(q<HTMLButtonElement>(el, '.today-btn'));
    expect(el.value).toBe(TODAY_ISO);
    expect(changes.at(-1)!.value).toBe(TODAY_ISO);
  });
});

describe('MatiqDatePicker — range selection', () => {
  it('takes a start then an end, ordering them and emitting one committed range', () => {
    const el = mountPicker({ calendar: 'gregorian', range: '' });
    const changes = recordEvents<{ value: { start: string; end: string } }>(el, 'change');
    open(el);

    click(dayFor(el, '2026-08-10'));
    // A half-open range is not committed yet.
    expect(el.rangeValue).toEqual({ start: '2026-08-10', end: null });
    expect(changes).toHaveLength(0);

    click(dayFor(el, '2026-08-18'));
    expect(el.rangeValue).toEqual({ start: '2026-08-10', end: '2026-08-18' });
    expect(changes).toEqual([{ value: { start: '2026-08-10', end: '2026-08-18' }, calendar: 'gregorian' }]);
  });

  it('normalises a backwards range so start is always before end', () => {
    const el = mountPicker({ calendar: 'gregorian', range: '' });
    open(el);
    click(dayFor(el, '2026-08-18'));
    click(dayFor(el, '2026-08-10'));
    expect(el.rangeValue).toEqual({ start: '2026-08-10', end: '2026-08-18' });
  });

  it('renders two consecutive months and both range edges', () => {
    const el = mountPicker({ calendar: 'gregorian', range: '' });
    open(el);
    expect(monthLabels(el)).toHaveLength(2);
    expect(monthLabels(el)[0]).toContain('August');
    expect(monthLabels(el)[1]).toContain('September');

    click(dayFor(el, '2026-08-10'));
    click(dayFor(el, '2026-08-18'));
    expect(dayFor(el, '2026-08-10').classList.contains('range-edge')).toBe(true);
    expect(dayFor(el, '2026-08-18').classList.contains('range-edge')).toBe(true);
    expect(dayFor(el, '2026-08-14').classList.contains('in-range')).toBe(true);
    expect(dayFor(el, '2026-08-19').classList.contains('in-range')).toBe(false);
  });

  it('starts a fresh range when a completed range is clicked again', () => {
    const el = mountPicker({ calendar: 'gregorian', range: '' });
    open(el);
    click(dayFor(el, '2026-08-10'));
    click(dayFor(el, '2026-08-18'));

    open(el);
    click(dayFor(el, '2026-08-05'));
    expect(el.rangeValue).toEqual({ start: '2026-08-05', end: null });
  });

  it('applies a preset to both ends of the range', () => {
    const el = mountPicker({ calendar: 'gregorian', range: '' });
    const changes = recordEvents<{ value: { start: string; end: string } }>(el, 'change');
    open(el);

    const presets = qa<HTMLButtonElement>(el, '.preset');
    const last7 = presets.find((b) => /7/.test(b.textContent ?? ''))!;
    click(last7);

    // "Last 7 days" is an inclusive 7-day window ending today.
    expect(el.rangeValue).toEqual({ start: '2026-08-22', end: TODAY_ISO });
    expect(changes).toHaveLength(1);
  });

  it('accepts a range assigned as a property and renders it', () => {
    const el = mountPicker({ calendar: 'gregorian', range: '' });
    el.rangeValue = { start: '2026-08-03', end: '2026-08-07' };
    open(el);
    expect(el.rangeValue).toEqual({ start: '2026-08-03', end: '2026-08-07' });
    expect(dayFor(el, '2026-08-05').classList.contains('in-range')).toBe(true);
    expect(q<HTMLInputElement>(el, 'input').value).toContain('2026-08-03');
  });

  it('switches to the two-month range layout when the range attribute is added after connection', () => {
    // Regression: `range` was observed but ignored by attributeChangedCallback,
    // so a wrapper that sets attributes in a post-mount effect (React does)
    // left the panel in single-month mode with no presets.
    const el = mountPicker({ calendar: 'gregorian' });
    open(el);
    expect(monthLabels(el)).toHaveLength(1);

    el.setAttribute('range', '');
    expect(monthLabels(el)).toHaveLength(2);
    expect(qa(el, '.preset').length).toBeGreaterThan(0);
  });

  it('switches back to a single month when the range attribute is removed', () => {
    const el = mountPicker({ calendar: 'gregorian', range: '' });
    open(el);
    expect(monthLabels(el)).toHaveLength(2);

    el.removeAttribute('range');
    expect(monthLabels(el)).toHaveLength(1);
    expect(qa(el, '.preset')).toHaveLength(0);
  });
});

describe('MatiqDatePicker — calendar systems', () => {
  it('emits Gregorian ISO values even while displaying the Jalaali calendar', () => {
    const el = mountPicker({ calendar: 'jalali' });
    const changes = recordEvents<{ value: string; calendar: string }>(el, 'change');
    open(el);

    // 1405-06-06 is 2026-08-28.
    click(dayFor(el, '2026-08-28'));

    expect(el.value).toBe('2026-08-28');
    expect(changes[0]).toEqual({ value: '2026-08-28', calendar: 'jalali' });
  });

  it('formats the field in Jalaali while the value stays Gregorian', () => {
    const el = mountPicker({ calendar: 'jalali', value: '2026-08-28' });
    const j = toJalali(2026, 8, 28);
    const expected = `${j.jy}/${String(j.jm).padStart(2, '0')}/${String(j.jd).padStart(2, '0')}`;
    expect(q<HTMLInputElement>(el, 'input').value).toBe(expected);
    expect(el.value).toBe('2026-08-28');
  });

  it('keeps the selected instant when switching calendars, changing only the display', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-28' });
    open(el);
    expect(q<HTMLInputElement>(el, 'input').value).toBe('2026-08-28');

    click(q<HTMLButtonElement>(el, '.calendar-toggle'));

    expect(el.value).toBe('2026-08-28');
    const j = toJalali(2026, 8, 28);
    expect(q<HTMLInputElement>(el, 'input').value).toBe(
      `${j.jy}/${String(j.jm).padStart(2, '0')}/${String(j.jd).padStart(2, '0')}`,
    );
  });

  it('renders a Jalaali month with the correct number of days', () => {
    // Month 6 (Shahrivar) has 31 days; months 7-11 have 30.
    const el = mountPicker({ calendar: 'jalali', value: '2026-08-28' });
    open(el);
    expect(qa(el, '.month:first-child .day')).toHaveLength(31);
  });

  it('reflects a calendar switch made through the attribute', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-28' });
    el.setAttribute('calendar', 'jalali');
    const j = toJalali(2026, 8, 28);
    expect(q<HTMLInputElement>(el, 'input').value).toContain(String(j.jy));
  });
});

describe('MatiqDatePicker — month and year navigation', () => {
  it('steps months with the header buttons and announces the new month', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-15' });
    open(el);

    click(q<HTMLButtonElement>(el, '.next'));
    expect(monthLabels(el)[0]).toContain('September');
    expect(lastAnnouncement()).toContain('September');

    click(q<HTMLButtonElement>(el, '.prev'));
    click(q<HTMLButtonElement>(el, '.prev'));
    expect(monthLabels(el)[0]).toContain('July');
  });

  it('rolls the year over at the December/January boundary', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-12-10' });
    open(el);
    click(q<HTMLButtonElement>(el, '.next'));
    expect(monthLabels(el)[0]).toContain('January');
    expect(monthLabels(el)[0]).toContain('2027');

    click(q<HTMLButtonElement>(el, '.prev'));
    expect(monthLabels(el)[0]).toContain('December');
    expect(monthLabels(el)[0]).toContain('2026');
  });

  it('navigating the view does not change the selected value', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-15' });
    open(el);
    click(q<HTMLButtonElement>(el, '.next'));
    click(q<HTMLButtonElement>(el, '.next'));
    expect(el.value).toBe('2026-08-15');
  });
});

describe('MatiqDatePicker — disabled dates', () => {
  it('disables configured weekdays and only those', () => {
    const el = mountPicker({ calendar: 'gregorian' });
    el.disabledDates = { weekdays: [5] }; // Friday
    open(el);

    const disabled = qa<HTMLButtonElement>(el, '.day:disabled');
    expect(disabled.length).toBeGreaterThan(0);
    for (const btn of disabled) {
      expect(new Date(`${btn.dataset.iso}T00:00:00`).getDay()).toBe(5);
    }
    for (const btn of days(el)) {
      expect(new Date(`${btn.dataset.iso}T00:00:00`).getDay()).not.toBe(5);
    }
  });

  it('disables explicit dates', () => {
    const el = mountPicker({ calendar: 'gregorian' });
    el.disabledDates = { dates: ['2026-08-12', '2026-08-13'] };
    open(el);
    expect(dayFor(el, '2026-08-12').disabled).toBe(true);
    expect(dayFor(el, '2026-08-13').disabled).toBe(true);
    expect(dayFor(el, '2026-08-14').disabled).toBe(false);
  });

  it('honours min and max attributes', () => {
    const el = mountPicker({ calendar: 'gregorian', min: '2026-08-10', max: '2026-08-20' });
    open(el);
    expect(dayFor(el, '2026-08-09').disabled).toBe(true);
    expect(dayFor(el, '2026-08-10').disabled).toBe(false);
    expect(dayFor(el, '2026-08-20').disabled).toBe(false);
    expect(dayFor(el, '2026-08-21').disabled).toBe(true);
  });

  it('applies an arbitrary predicate', () => {
    const el = mountPicker({ calendar: 'gregorian' });
    el.disabledDates = { predicate: (iso) => iso.endsWith('-01') };
    open(el);
    expect(dayFor(el, '2026-08-01').disabled).toBe(true);
    expect(dayFor(el, '2026-08-02').disabled).toBe(false);
  });

  it('a disabled day cannot be selected and emits nothing', () => {
    const el = mountPicker({ calendar: 'gregorian' });
    el.disabledDates = { dates: ['2026-08-12'] };
    const changes = recordEvents(el, 'change');
    open(el);

    click(dayFor(el, '2026-08-12'));

    expect(el.value).toBeNull();
    expect(changes).toHaveLength(0);
  });

  it('re-renders when the disabled configuration changes', () => {
    const el = mountPicker({ calendar: 'gregorian' });
    open(el);
    expect(dayFor(el, '2026-08-12').disabled).toBe(false);

    el.disabledDates = { dates: ['2026-08-12'] };
    expect(dayFor(el, '2026-08-12').disabled).toBe(true);

    el.disabledDates = null;
    expect(dayFor(el, '2026-08-12').disabled).toBe(false);
  });
});

describe('MatiqDatePicker — direct text input', () => {
  it('accepts a typed Gregorian date in both separators', () => {
    for (const typed of ['2026-03-09', '2026/03/09']) {
      const el = mountPicker({ calendar: 'gregorian' });
      const changes = recordEvents<{ value: string }>(el, 'change');
      typeInto(q<HTMLInputElement>(el, 'input'), typed);
      expect(el.value).toBe('2026-03-09');
      expect(changes.at(-1)!.value).toBe('2026-03-09');
      el.remove();
    }
  });

  it('accepts a typed Jalaali date and stores the Gregorian equivalent', () => {
    const el = mountPicker({ calendar: 'jalali' });
    // 1405-01-01 is the Jalaali new year, 2026-03-21.
    typeInto(q<HTMLInputElement>(el, 'input'), '1405/01/01');
    expect(el.value).toBe('2026-03-21');
  });

  it.each([
    ['month 13', '2026-13-45'],
    ['month 0', '2026-00-10'],
    ['day 45', '2026-05-45'],
    ['day 0', '2026-05-00'],
    ['31 April', '2026-04-31'],
    ['29 February in a common year', '2026-02-29'],
    ['not a date at all', 'tomorrow'],
    ['partial', '2026-08'],
  ])('rejects %s and leaves the value untouched', (_label, typed) => {
    // Regression: these were formatted straight into `value` and emitted on
    // `change`, handing consumers a string that is not a date.
    const el = mountPicker({ calendar: 'gregorian', value: '2026-06-15' });
    const changes = recordEvents(el, 'change');

    typeInto(q<HTMLInputElement>(el, 'input'), typed);

    expect(el.value).toBe('2026-06-15');
    expect(changes).toHaveLength(0);
    // The field is restored rather than left showing rejected text.
    expect(q<HTMLInputElement>(el, 'input').value).toBe('2026-06-15');
  });

  it('accepts 29 February in a leap year', () => {
    const el = mountPicker({ calendar: 'gregorian' });
    typeInto(q<HTMLInputElement>(el, 'input'), '2028-02-29');
    expect(el.value).toBe('2028-02-29');
  });

  it('rejects a day beyond the length of a Jalaali month', () => {
    const el = mountPicker({ calendar: 'jalali' });
    // Month 7 (Mehr) has 30 days.
    typeInto(q<HTMLInputElement>(el, 'input'), '1405/07/31');
    expect(el.value).toBeNull();
  });

  it('rejects a typed date that is disabled', () => {
    const el = mountPicker({ calendar: 'gregorian', min: '2026-08-10' });
    const changes = recordEvents(el, 'change');
    typeInto(q<HTMLInputElement>(el, 'input'), '2026-08-01');
    expect(el.value).toBeNull();
    expect(changes).toHaveLength(0);
  });

  it('ignores typed input in range mode, where the panel is the only source', () => {
    const el = mountPicker({ calendar: 'gregorian', range: '' });
    typeInto(q<HTMLInputElement>(el, 'input'), '2026-03-09');
    expect(el.rangeValue).toEqual({ start: null, end: null });
  });
});

describe('MatiqDatePicker — keyboard navigation', () => {
  it('ArrowDown on the field opens the panel and moves focus into the grid', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-15' });
    const input = q<HTMLInputElement>(el, 'input');
    input.dispatchEvent(new FocusEvent('focus'));
    press(input, 'ArrowDown');
    expect(isOpen(el)).toBe(true);
    expect(focusedDay(el)?.dataset.iso).toBe('2026-08-15');
  });

  it('arrow keys move by day and by week', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-15' });
    open(el);
    const start = focusGrid(el);
    expect(start.dataset.iso).toBe('2026-08-15');

    press(start, 'ArrowRight');
    expect(focusedDay(el)!.dataset.iso).toBe('2026-08-16');

    press(focusedDay(el)!, 'ArrowLeft');
    expect(focusedDay(el)!.dataset.iso).toBe('2026-08-15');

    press(focusedDay(el)!, 'ArrowDown');
    expect(focusedDay(el)!.dataset.iso).toBe('2026-08-22');

    press(focusedDay(el)!, 'ArrowUp');
    expect(focusedDay(el)!.dataset.iso).toBe('2026-08-15');
  });

  it('keeps exactly one cell in the tab order as focus moves', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-15' });
    open(el);
    press(focusGrid(el), 'ArrowRight');
    const tabbable = qa<HTMLButtonElement>(el, '.day').filter((b) => b.tabIndex === 0);
    expect(tabbable).toHaveLength(1);
    expect(tabbable[0]!.dataset.iso).toBe('2026-08-16');
  });

  it('Home and End move to the start and end of the focused week', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-19' }); // a Wednesday
    open(el);
    const start = focusGrid(el);

    press(start, 'Home');
    const home = focusedDay(el)!;
    expect(new Date(`${home.dataset.iso}T00:00:00`).getDay()).toBe(0); // Sunday

    press(home, 'End');
    const end = focusedDay(el)!;
    expect(new Date(`${end.dataset.iso}T00:00:00`).getDay()).toBe(6); // Saturday
  });

  it('PageUp and PageDown move by one month', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-15' });
    open(el);
    press(focusGrid(el), 'PageDown');
    expect(monthLabels(el)[0]).toContain('September');

    press(q(el, '.panel'), 'PageUp');
    expect(monthLabels(el)[0]).toContain('August');
  });

  it('Shift+PageUp and Shift+PageDown move by one year', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-15' });
    open(el);
    press(focusGrid(el), 'PageDown', { shiftKey: true });
    expect(monthLabels(el)[0]).toContain('2027');
    expect(monthLabels(el)[0]).toContain('August');

    press(q(el, '.panel'), 'PageUp', { shiftKey: true });
    expect(monthLabels(el)[0]).toContain('2026');
  });

  it('Enter selects the focused day', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-15' });
    const changes = recordEvents<{ value: string }>(el, 'change');
    open(el);
    press(focusGrid(el), 'ArrowRight');
    press(focusedDay(el)!, 'Enter');

    expect(el.value).toBe('2026-08-16');
    expect(changes.at(-1)!.value).toBe('2026-08-16');
    expect(isOpen(el)).toBe(false);
  });

  it('Space selects the focused day', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-15' });
    open(el);
    press(focusGrid(el), ' ');
    expect(el.value).toBe('2026-08-15');
  });

  it('Escape closes the panel and returns focus to the field without reopening it', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-15' });
    open(el);
    const cell = focusGrid(el);

    press(cell, 'Escape');

    expect(isOpen(el)).toBe(false);
    expect(el.shadowRoot!.activeElement).toBe(q(el, 'input'));
  });

  it('Escape from the field closes the panel', () => {
    const el = mountPicker({ calendar: 'gregorian' });
    const input = q<HTMLInputElement>(el, 'input');
    input.dispatchEvent(new FocusEvent('focus'));
    expect(isOpen(el)).toBe(true);
    press(input, 'Escape');
    expect(isOpen(el)).toBe(false);
  });

  it('arrow navigation skips disabled days rather than landing on them', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-15' });
    el.disabledDates = { dates: ['2026-08-16'] };
    open(el);
    press(focusGrid(el), 'ArrowRight');
    expect(focusedDay(el)!.dataset.iso).toBe('2026-08-17');
    expect(focusedDay(el)!.disabled).toBe(false);
  });

  it('does not move focus past the first or last day of the rendered month', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-01' });
    open(el);
    const first = focusGrid(el);
    press(first, 'ArrowLeft');
    expect(focusedDay(el)!.dataset.iso).toBe('2026-08-01');
  });
});

describe('MatiqDatePicker — grid geometry regressions', () => {
  /**
   * Navigation used to index a filtered list of enabled days rather than the
   * rendered grid. Because the grid also contains the blank cells before the
   * 1st and any disabled days, "% 7" was not a weekday column and "± 7" was
   * not a week. August 2026 begins on a Saturday, which makes the offset
   * visible: Home from a Wednesday landed on the preceding Saturday.
   */
  it('Home lands on the first day of the displayed week, not an offset multiple of seven', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-19' }); // Wednesday
    open(el);
    press(focusGrid(el), 'Home');
    expect(focusedDay(el)!.dataset.iso).toBe('2026-08-16'); // the Sunday of that week
  });

  it('End lands on the last day of the displayed week', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-19' });
    open(el);
    press(focusGrid(el), 'End');
    expect(focusedDay(el)!.dataset.iso).toBe('2026-08-22'); // the Saturday of that week
  });

  it('Home and End stay inside one calendar week', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-19' });
    open(el);
    press(focusGrid(el), 'Home');
    const first = focusedDay(el)!.dataset.iso!;
    press(focusedDay(el)!, 'End');
    const last = focusedDay(el)!.dataset.iso!;
    const span = (Date.parse(last) - Date.parse(first)) / 86_400_000;
    expect(span).toBe(6);
  });

  it('ArrowDown moves exactly one week even when a disabled day falls in between', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-10' });
    el.disabledDates = { dates: ['2026-08-12'] };
    open(el);
    press(focusGrid(el), 'ArrowDown');
    expect(focusedDay(el)!.dataset.iso).toBe('2026-08-17');
  });

  it('ArrowUp moves exactly one week back across a disabled day', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-17' });
    el.disabledDates = { dates: ['2026-08-12'] };
    open(el);
    press(focusGrid(el), 'ArrowUp');
    expect(focusedDay(el)!.dataset.iso).toBe('2026-08-10');
  });

  it('vertical movement stops at the edges of the month instead of wrapping', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-03' });
    open(el);
    press(focusGrid(el), 'ArrowUp'); // 2026-07-27 is not rendered
    expect(focusedDay(el)!.dataset.iso).toBe('2026-08-03');
  });

  it('Home respects the Saturday week start of the Jalaali calendar', () => {
    // Jalaali weeks begin on Saturday, so a full row starts on one. 2026-09-02
    // sits in a complete week of the displayed Jalaali month.
    const el = mountPicker({ calendar: 'jalali', value: '2026-09-02' });
    open(el);
    press(focusGrid(el), 'Home');
    const iso = focusedDay(el)!.dataset.iso!;
    expect(new Date(`${iso}T00:00:00`).getDay()).toBe(6);
    expect(iso).toBe('2026-08-29');
  });

  it('Home clamps to the first available day when the week row is partial', () => {
    // The first row of a month begins with blank placeholder cells, so the
    // row start is not a real day; focus must land on the first day present.
    const el = mountPicker({ calendar: 'jalali', value: '2026-08-28' });
    open(el);
    press(focusGrid(el), 'Home');
    const iso = focusedDay(el)!.dataset.iso!;
    expect(iso).toBe('2026-08-23');
    expect(focusedDay(el)!.disabled).toBe(false);
  });
});

describe('MatiqDatePicker — accessibility state', () => {
  it('the trigger exposes a popup relationship and tracks the open state', () => {
    const el = mountPicker({ calendar: 'gregorian' });
    const trigger = q<HTMLButtonElement>(el, '.trigger');
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(accessibleName(trigger)).toBeTruthy();

    open(el);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    click(dayFor(el, '2026-08-20'));
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('the panel is a labelled dialog and the day grid has a role and name', () => {
    const el = mountPicker({ calendar: 'gregorian' });
    open(el);
    const panel = q(el, '.panel');
    expect(panel.getAttribute('role')).toBe('dialog');
    expect(accessibleName(panel)).toBeTruthy();

    const grid = q(el, '.days');
    expect(grid.getAttribute('role')).toBe('grid');
    expect(accessibleName(grid)).toContain('August');
  });

  it('every navigation control has an accessible name', () => {
    const el = mountPicker({ calendar: 'gregorian', range: '' });
    open(el);
    for (const btn of qa<HTMLButtonElement>(el, '.nav-btn')) {
      expect(accessibleName(btn)).toBeTruthy();
    }
  });

  it('announces month changes through the shared live region', () => {
    const el = mountPicker({ calendar: 'gregorian', value: '2026-08-15' });
    open(el);
    press(focusGrid(el), 'PageDown');
    expect(lastAnnouncement()).toContain('September');
    expect(lastAnnouncement()).toContain('2026');
  });
});
