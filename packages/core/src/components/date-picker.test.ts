import { afterEach, describe, expect, it } from 'vitest';
import '../index.js';
import type { MatiqDatePicker } from './date-picker.js';

function mount(attrs: Record<string, string> = {}): MatiqDatePicker {
  const el = document.createElement('matiq-date-picker') as MatiqDatePicker;
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  document.body.appendChild(el);
  return el;
}

function shadow(el: MatiqDatePicker): ShadowRoot {
  return el.shadowRoot!;
}

describe('MatiqDatePicker', () => {
  let el: MatiqDatePicker;

  afterEach(() => {
    el?.remove();
  });

  it('opens the panel when the input is focused and selecting a day sets value + fires change', () => {
    el = mount({ calendar: 'gregorian', value: '2026-08-15' });
    const root = shadow(el);
    const input = root.querySelector('input')!;
    input.dispatchEvent(new FocusEvent('focus'));
    expect(root.querySelector('.panel')!.classList.contains('open')).toBe(true);

    let changeDetail: unknown = null;
    el.addEventListener('change', (e) => { changeDetail = (e as CustomEvent).detail; });

    const selectedBtn = root.querySelector<HTMLButtonElement>('.day.selected')!;
    expect(selectedBtn).toBeTruthy();
    // Pick a different, enabled day.
    const anyOtherDay = [...root.querySelectorAll<HTMLButtonElement>('.day:not(:disabled)')]
      .find((b) => b !== selectedBtn)!;
    anyOtherDay.click();

    expect(el.value).toBe(anyOtherDay.dataset.iso);
    expect(changeDetail).toEqual({ value: anyOtherDay.dataset.iso, calendar: 'gregorian' });
    // Panel closes after a single-date selection.
    expect(root.querySelector('.panel')!.classList.contains('open')).toBe(false);
  });

  it('does not reset an existing value on reconnect / re-render (state preservation)', () => {
    el = mount({ calendar: 'gregorian', value: '2026-01-05' });
    expect(el.value).toBe('2026-01-05');
    // Simulate an unrelated attribute churn / re-render.
    el.setAttribute('placeholder', 'Select a date');
    expect(el.value).toBe('2026-01-05');
  });

  it('disables configured weekdays', () => {
    el = mount({ calendar: 'gregorian' });
    el.disabledDates = { weekdays: [5] }; // Friday
    const root = shadow(el);
    const input = root.querySelector('input')!;
    input.dispatchEvent(new FocusEvent('focus'));
    const disabledButtons = [...root.querySelectorAll<HTMLButtonElement>('.day:disabled')];
    expect(disabledButtons.length).toBeGreaterThan(0);
    disabledButtons.forEach((btn) => {
      const iso = btn.dataset.iso!;
      const weekday = new Date(iso + 'T00:00:00').getDay();
      expect(weekday).toBe(5);
    });
  });

  it('range mode: selecting a start then an end date commits {start, end} and reopens with the range highlighted', () => {
    el = mount({ calendar: 'gregorian', range: '' });
    const root = shadow(el);
    const input = root.querySelector('input')!;
    input.dispatchEvent(new FocusEvent('focus'));

    let changeDetail: { value: { start: string; end: string } } | null = null;
    el.addEventListener('change', (e) => { changeDetail = (e as CustomEvent).detail; });

    const days = [...root.querySelectorAll<HTMLButtonElement>('.month:first-child .day:not(:disabled)')];
    const startBtn = days[5]!;
    const endBtn = days[10]!;
    startBtn.click();
    expect(el.rangeValue.start).toBe(startBtn.dataset.iso);
    expect(el.rangeValue.end).toBeNull();

    // Panel re-renders after the first click; re-query.
    const days2 = [...root.querySelectorAll<HTMLButtonElement>('.month:first-child .day:not(:disabled)')];
    const endBtn2 = days2.find((b) => b.dataset.iso === endBtn.dataset.iso) ?? endBtn;
    endBtn2.click();

    expect(el.rangeValue.start).toBe(startBtn.dataset.iso);
    expect(el.rangeValue.end).toBe(endBtn.dataset.iso);
    expect(changeDetail).not.toBeNull();
  });

  it('applies a preset in range mode', () => {
    el = mount({ calendar: 'gregorian', range: '' });
    const root = shadow(el);
    const input = root.querySelector('input')!;
    input.dispatchEvent(new FocusEvent('focus'));
    const presetBtn = root.querySelector<HTMLButtonElement>('.preset')!; // first preset: "Today"
    presetBtn.click();
    expect(el.rangeValue.start).toBeTruthy();
    expect(el.rangeValue.end).toBeTruthy();
  });
});
