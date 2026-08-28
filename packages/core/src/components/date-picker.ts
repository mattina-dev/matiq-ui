import { toJalali, toGregorian, jalaliMonthLength } from '../utils/jalali.js';
import { addDaysISO, clampRange, isBetween, todayISO, toISO } from '../utils/date-math.js';
import { isDateDisabled, defaultPresets } from '../utils/disabled-dates.js';
import { announce } from '../a11y.js';
import { slideIn } from '../animation.js';
import { getMessages } from '../i18n.js';
import type { CalendarSystem, DatePreset, DateRangeValue, DisabledDateConfig, ISODate } from '../types.js';

/** Gregorian month/weekday names are locale-derived via `Intl`, not a fixed
 * English array — so `configureMatiq({ locale: 'fr-FR' })` (or any other
 * BCP-47 tag) localizes Gregorian-mode labels automatically. Jalali names
 * come from `i18n.ts`'s `datePicker.jalaliMonths`/`jalaliWeekdaysShort`
 * instead, since `Intl`'s Persian-calendar support is inconsistent across
 * runtimes and this library already hand-rolls Jalali math for that reason. */
function gregorianMonthName(month: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: 'long' }).format(new Date(2000, month - 1, 1));
}
function gregorianWeekdaysShort(locale: string): string[] {
  // 2023-01-01 was a Sunday — used purely as a known Sunday to walk from.
  const fmt = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2023, 0, 1 + i)));
}

const STYLE = `
  :host {
    --mn-accent: var(--matiq-accent, #2C5AA0);
    --mn-accent-ink: var(--matiq-accent-ink, #ffffff);
    --mn-bg: var(--matiq-bg, #FFFFFF);
    --mn-ink: var(--matiq-ink, #16202B);
    --mn-ink-muted: var(--matiq-ink-muted, #57626E);
    --mn-line: var(--matiq-line, #D6DBDA);
    --mn-today-ring: var(--matiq-today-ring, #C2762B);
    --mn-radius: var(--matiq-radius-md, 10px);
    --mn-shadow: var(--matiq-shadow-lg, 0 8px 28px rgba(20,30,40,.18));
    --mn-dur: var(--matiq-duration-base, 180ms);
    display: inline-block;
    font-family: var(--matiq-font, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);
    position: relative;
  }
  .field {
    display: flex; align-items: center; gap: 6px;
    border: 1px solid var(--mn-line); border-radius: var(--matiq-radius-sm, 6px); background: var(--mn-bg);
    padding: 8px 10px; min-width: 220px;
  }
  .field:focus-within { border-color: var(--mn-accent); box-shadow: var(--matiq-focus-ring, 0 0 0 3px rgba(44,90,160,.2)); }
  input { flex: 1; border: 0; outline: 0; background: transparent; color: var(--mn-ink); font: inherit; font-size: 15px; min-width: 0; }
  button.trigger {
    border: 0; background: transparent; cursor: pointer; color: var(--mn-ink-muted);
    display: flex; align-items: center; justify-content: center; padding: 2px; border-radius: 6px;
  }
  button.trigger:hover { color: var(--mn-accent); }
  button:focus-visible, .day:focus-visible, .preset:focus-visible { outline: 2px solid var(--mn-accent); outline-offset: 2px; }

  .panel {
    position: absolute; top: calc(100% + 6px); z-index: var(--matiq-z-popover, 40);
    background: var(--mn-bg); border: 1px solid var(--mn-line); border-radius: var(--mn-radius);
    box-shadow: var(--mn-shadow); padding: 12px; display: none;
  }
  .panel.open { display: flex; gap: 14px; }
  .panel.single { width: 268px; }
  .panel.range { width: min(92vw, 620px); }
  @media (max-width: 640px) { .panel.range { flex-direction: column; width: min(94vw, 300px); } }

  .presets { display: flex; flex-direction: column; gap: 2px; min-width: 120px; border-inline-end: 1px dashed var(--mn-line); padding-inline-end: 12px; }
  .presets .preset { text-align: start; border: 0; background: transparent; color: var(--mn-ink); font: inherit; font-size: 12.5px; padding: 7px 8px; border-radius: 6px; cursor: pointer; }
  .presets .preset:hover { background: color-mix(in srgb, var(--mn-accent) 10%, transparent); color: var(--mn-accent); }

  .months { display: flex; gap: 16px; }
  @media (max-width: 640px) { .months { flex-direction: column; } }
  .month { width: 244px; }
  .head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
  .head .label { font-weight: 700; font-size: 14px; color: var(--mn-ink); }
  .nav-btn {
    border: 1px solid var(--mn-line); background: transparent; color: var(--mn-ink);
    width: 28px; height: 28px; border-radius: 7px; cursor: pointer; display: flex; align-items: center; justify-content: center;
  }
  .nav-btn:hover { border-color: var(--mn-accent); color: var(--mn-accent); }
  .nav-btn[hidden] { visibility: hidden; }
  .weekdays, .week { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; }
  .weekdays div { font-size: 11px; color: var(--mn-ink-muted); text-align: center; padding: 4px 0; }
  .day {
    border: 0; background: transparent; color: var(--mn-ink); font: inherit; font-size: 13px; font-variant-numeric: tabular-nums;
    height: 30px; border-radius: 7px; cursor: pointer; position: relative; width: 100%;
  }
  .day:hover:not(:disabled) { background: color-mix(in srgb, var(--mn-accent) 12%, transparent); }
  .day.muted { color: var(--mn-ink-muted); opacity: .45; }
  .day.today::after { content: ""; position: absolute; inset: 3px; border: 1.5px solid var(--mn-today-ring); border-radius: 6px; pointer-events: none; }
  .day.selected { background: var(--mn-accent); color: var(--mn-accent-ink); }
  .day.range-edge { background: var(--mn-accent); color: var(--mn-accent-ink); border-radius: 7px; }
  .day.in-range { background: color-mix(in srgb, var(--mn-accent) 16%, transparent); border-radius: 0; }
  .day:disabled { opacity: .3; cursor: not-allowed; }
  .footer { display: flex; justify-content: space-between; margin-top: 10px; padding-top: 8px; border-top: 1px dashed var(--mn-line); }
  .link-btn { border: 0; background: transparent; color: var(--mn-accent); font: inherit; font-size: 12px; cursor: pointer; padding: 4px 6px; }
  .hint { font-size: 11.5px; color: var(--mn-ink-muted); margin-bottom: 6px; min-height: 1.4em; }
`;

const TEMPLATE = document.createElement('template');
TEMPLATE.innerHTML = `
<style>${STYLE}</style>
<div class="field">
  <input type="text" autocomplete="off" part="input" />
  <button class="trigger" type="button" aria-haspopup="dialog" aria-expanded="false">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>
  </button>
</div>
<div class="panel" role="dialog" aria-modal="false"></div>
`;

interface MonthMeta {
  daysInMonth: number;
  firstWeekday: number;
  toISO: (day: number) => ISODate;
}

export class MatiqDatePicker extends HTMLElement {
  static get observedAttributes() {
    return ['value', 'calendar', 'placeholder', 'range', 'min', 'max'];
  }

  private root: ShadowRoot;
  private calendar: CalendarSystem = 'jalali';
  private viewYear: number;
  private viewMonth: number;
  private selectedISO: ISODate | null = null;
  private rangeStart: ISODate | null = null;
  private rangeEnd: ISODate | null = null;
  private hoverISO: ISODate | null = null;
  private selectingEnd = false;
  private suppressNextFocusOpen = false;
  private disabledConfig: DisabledDateConfig | null = null;
  private presetList: DatePreset[] = defaultPresets();

  private input!: HTMLInputElement;
  private panel!: HTMLElement;
  private triggerBtn!: HTMLButtonElement;
  private docClickHandler = (e: MouseEvent) => {
    if (!this.contains(e.target as Node)) this.close();
  };

  constructor() {
    super();
    this.root = this.attachShadow({ mode: 'open' });
    this.root.appendChild(TEMPLATE.content.cloneNode(true));
    const now = new Date();
    this.viewYear = now.getFullYear();
    this.viewMonth = now.getMonth() + 1;
  }

  connectedCallback(): void {
    this.calendar = (this.getAttribute('calendar') as CalendarSystem) || 'jalali';
    this.input = this.root.querySelector('input')!;
    this.panel = this.root.querySelector('.panel')!;
    this.triggerBtn = this.root.querySelector('.trigger')!;
    this.triggerBtn.setAttribute('aria-label', getMessages().datePicker.openCalendar);

    this.selectedISO = this.getAttribute('value') || null;
    if (this.hasAttribute('min') || this.hasAttribute('max')) {
      this.disabledConfig = {
        ...(this.disabledConfig ?? {}),
        min: this.getAttribute('min') ?? undefined,
        max: this.getAttribute('max') ?? undefined,
      };
    }

    {
      const t = getMessages().datePicker;
      this.input.placeholder = this.getAttribute('placeholder')
        || (this.calendar === 'jalali' ? t.jalaliPlaceholder : t.gregorianPlaceholder);
    }

    this.syncViewToSelection();
    this.renderPanel();
    this.updateInputFromSelection();

    this.triggerBtn.addEventListener('click', () => this.toggle());
    this.input.addEventListener('focus', () => {
      if (this.suppressNextFocusOpen) { this.suppressNextFocusOpen = false; return; }
      this.open();
    });
    this.input.addEventListener('keydown', (e) => this.onInputKeydown(e));
    this.input.addEventListener('change', () => this.onInputChange());
    document.addEventListener('click', this.docClickHandler);
  }

  disconnectedCallback(): void {
    document.removeEventListener('click', this.docClickHandler);
  }

  attributeChangedCallback(name: string, oldV: string | null, newV: string | null): void {
    if (oldV === newV || !this.input) return;
    if (name === 'value') {
      this.selectedISO = newV || null;
      this.syncViewToSelection();
      this.renderPanel();
      this.updateInputFromSelection();
    }
    if (name === 'calendar' && newV) {
      this.calendar = newV as CalendarSystem;
      this.syncViewToSelection();
      this.renderPanel();
      this.updateInputFromSelection();
    }
    if (name === 'min' || name === 'max') {
      this.disabledConfig = { ...(this.disabledConfig ?? {}), [name]: newV ?? undefined };
      this.renderPanel();
    }
    // `range` switches the panel between one and two months and toggles the
    // presets column, so it has to re-render like any other view-affecting
    // attribute. Framework wrappers set attributes in a post-mount effect,
    // which means without this a `range` prop passed at first render never
    // reaches the rendered panel.
    if (name === 'range') {
      this.syncViewToSelection();
      this.renderPanel();
      this.updateInputFromSelection();
    }
  }

  // ---------- public property API ----------

  get value(): ISODate | null { return this.selectedISO; }
  set value(v: ISODate | null) { this.setAttribute('value', v || ''); }

  get rangeValue(): DateRangeValue { return { start: this.rangeStart, end: this.rangeEnd }; }
  set rangeValue(v: DateRangeValue | null) {
    this.rangeStart = v?.start ?? null;
    this.rangeEnd = v?.end ?? null;
    this.selectingEnd = !!this.rangeStart && !this.rangeEnd;
    // Guard: a framework wrapper may set this property before the element
    // has connected (and thus before connectedCallback populated `panel`/
    // `input`). The fields above are still recorded and will be picked up
    // by the initial render once connectedCallback does run.
    if (!this.panel) return;
    this.syncViewToSelection();
    this.renderPanel();
    this.updateInputFromSelection();
  }

  get disabledDates(): DisabledDateConfig | null { return this.disabledConfig; }
  set disabledDates(v: DisabledDateConfig | null) { this.disabledConfig = v; if (this.panel) this.renderPanel(); }

  get presets(): DatePreset[] { return this.presetList; }
  set presets(v: DatePreset[]) { this.presetList = v ?? []; if (this.panel) this.renderPanel(); }

  private get isRange(): boolean { return this.hasAttribute('range'); }

  // ---------- rendering ----------

  private renderPanel(): void {
    const isRange = this.isRange;
    const t = getMessages().datePicker;
    this.panel.classList.toggle('range', isRange);
    this.panel.classList.toggle('single', !isRange);
    this.panel.setAttribute('aria-label', isRange ? t.selectDateRange : t.selectDate);

    const monthsHtml = isRange
      ? this.monthHtml(this.viewYear, this.viewMonth, 'left') + this.nextMonthHtml()
      : this.monthHtml(this.viewYear, this.viewMonth, 'only');

    const presetsHtml = isRange && this.presetList.length
      ? `<div class="presets" role="group" aria-label="${t.presetsGroupLabel}">${this.presetList
        .map((p, i) => `<button type="button" class="preset" data-preset="${i}">${p.label}</button>`)
        .join('')}</div>`
      : '';

    const hint = isRange
      ? `<div class="hint">${this.rangeStart && !this.rangeEnd ? t.selectRangeEnd : t.selectRangeStart}</div>`
      : '';

    this.panel.innerHTML = `${presetsHtml}<div style="flex:1; min-width:0;">${hint}<div class="months">${monthsHtml}</div>${this.footerHtml()}</div>`;

    this.panel.querySelectorAll<HTMLButtonElement>('.preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = this.presetList[Number(btn.dataset.preset)];
        if (!preset) return;
        const range = preset.getRange();
        this.commitRange(range.start, range.end, true);
      });
    });
    this.panel.querySelectorAll<HTMLButtonElement>('.prev').forEach((btn) => btn.addEventListener('click', () => this.shiftMonth(-1)));
    this.panel.querySelectorAll<HTMLButtonElement>('.next').forEach((btn) => btn.addEventListener('click', () => this.shiftMonth(1)));
    this.panel.querySelectorAll<HTMLButtonElement>('.day').forEach((btn) => {
      btn.addEventListener('click', () => this.onDayClick(btn.dataset.iso!));
      if (isRange) {
        btn.addEventListener('mouseenter', () => this.onDayHover(btn.dataset.iso!));
      }
    });
    const todayBtn = this.panel.querySelector<HTMLButtonElement>('.today-btn');
    todayBtn?.addEventListener('click', () => this.selectToday());
    const toggleBtn = this.panel.querySelector<HTMLButtonElement>('.calendar-toggle');
    toggleBtn?.addEventListener('click', () => this.switchCalendar());

    const grid = this.panel.querySelector<HTMLElement>('.days');
    if (grid) this.setInitialFocusable(grid);
  }

  private footerHtml(): string {
    const t = getMessages().datePicker;
    return `
      <div class="footer">
        <button type="button" class="link-btn today-btn">${t.today}</button>
        <button type="button" class="link-btn calendar-toggle">${this.calendar === 'jalali' ? t.switchToGregorian : t.switchToJalali}</button>
      </div>`;
  }

  private nextMonthHtml(): string {
    let y = this.viewYear;
    let m = this.viewMonth + 1;
    if (m > 12) { m = 1; y += 1; }
    return this.monthHtml(y, m, 'right');
  }

  private monthHtml(year: number, month: number, side: 'left' | 'right' | 'only'): string {
    const meta = this.monthMeta(year, month);
    const t = getMessages().datePicker;
    const weekdays = this.calendar === 'jalali' ? t.jalaliWeekdaysShort : gregorianWeekdaysShort(getMessages().locale);
    const monthName = this.calendar === 'jalali' ? t.jalaliMonths[month - 1] : gregorianMonthName(month, getMessages().locale);
    const todayIso = todayISO();

    let cells = '';
    for (let i = 0; i < meta.firstWeekday; i += 1) cells += '<span></span>';
    for (let day = 1; day <= meta.daysInMonth; day += 1) {
      const iso = meta.toISO(day);
      cells += this.dayCellHtml(iso, day, todayIso);
    }

    const showPrev = side !== 'right';
    const showNext = side !== 'left';

    return `
      <div class="month" data-year="${year}" data-month="${month}">
        <div class="head">
          <button type="button" class="nav-btn prev" ${showPrev ? '' : 'hidden'} aria-label="${t.previousMonth}">‹</button>
          <span class="label">${monthName} ${year}</span>
          <button type="button" class="nav-btn next" ${showNext ? '' : 'hidden'} aria-label="${t.nextMonth}">›</button>
        </div>
        <div class="weekdays">${weekdays.map((w) => `<div>${w}</div>`).join('')}</div>
        <div class="days" role="grid" aria-label="${monthName} ${year}">${cells}</div>
      </div>`;
  }

  private dayCellHtml(iso: ISODate, day: number, todayIso: ISODate): string {
    const isDisabled = isDateDisabled(iso, this.disabledConfig);
    const classes = ['day'];
    const isToday = iso === todayIso;
    if (isToday) classes.push('today');

    let selected = false;
    if (this.isRange) {
      if (iso === this.rangeStart || iso === this.rangeEnd) { classes.push('range-edge'); selected = true; }
      else if (this.rangeStart && this.rangeEnd && isBetween(iso, this.rangeStart, this.rangeEnd)) {
        classes.push('in-range');
      } else if (this.rangeStart && !this.rangeEnd && this.hoverISO && isBetween(iso, this.rangeStart, this.hoverISO)) {
        classes.push('in-range');
      }
    } else if (iso === this.selectedISO) {
      classes.push('selected');
      selected = true;
    }
    if (isDisabled) classes.push('muted');

    const label = `${day}${isToday ? getMessages().datePicker.todaySuffix : ''}`;
    return `<button type="button" class="${classes.join(' ')}" data-iso="${iso}"
      ${isDisabled ? 'disabled' : ''} tabindex="-1"
      aria-selected="${selected}" ${isToday ? 'aria-current="date"' : ''} aria-label="${label}">${day}</button>`;
  }

  private monthMeta(year: number, month: number): MonthMeta {
    if (this.calendar === 'jalali') {
      const daysInMonth = jalaliMonthLength(year, month);
      const g = toGregorian(year, month, 1);
      const jsDate = new Date(g.gy, g.gm - 1, g.gd);
      const firstWeekday = (jsDate.getDay() + 1) % 7; // Jalali week starts Saturday
      const toISOFn = (day: number) => {
        const gg = toGregorian(year, month, day);
        return toISO(gg.gy, gg.gm, gg.gd);
      };
      return { daysInMonth, firstWeekday, toISO: toISOFn };
    }
    const daysInMonth = new Date(year, month, 0).getDate();
    const firstWeekday = new Date(year, month - 1, 1).getDay();
    return { daysInMonth, firstWeekday, toISO: (day: number) => toISO(year, month, day) };
  }

  private setInitialFocusable(grid: HTMLElement): void {
    const buttons = [...grid.querySelectorAll<HTMLButtonElement>('.day:not(:disabled)')];
    if (!buttons.length) return;
    const target = buttons.find((b) => b.classList.contains('selected') || b.classList.contains('range-edge'))
      || buttons.find((b) => b.classList.contains('today'))
      || buttons[0]!;
    buttons.forEach((b) => { b.tabIndex = -1; });
    target.tabIndex = 0;
  }

  // ---------- selection ----------

  private onDayClick(iso: ISODate): void {
    if (this.isRange) {
      if (!this.rangeStart || (this.rangeStart && this.rangeEnd)) {
        this.rangeStart = iso;
        this.rangeEnd = null;
        this.selectingEnd = true;
        this.renderPanel();
        this.focusGrid();
      } else {
        const [start, end] = clampRange(this.rangeStart, iso);
        this.commitRange(start, end, true);
      }
    } else {
      this.select(iso);
    }
  }

  private onDayHover(iso: ISODate): void {
    if (!this.isRange || !this.rangeStart || this.rangeEnd) return;
    this.hoverISO = iso;
    this.renderPanel();
  }

  private commitRange(start: ISODate | null, end: ISODate | null, close: boolean): void {
    this.rangeStart = start;
    this.rangeEnd = end;
    this.selectingEnd = false;
    this.hoverISO = null;
    this.syncViewToSelection();
    this.renderPanel();
    this.updateInputFromSelection();
    if (close) this.close();
    this.dispatchEvent(new CustomEvent('change', {
      detail: { value: { start, end }, calendar: this.calendar },
      bubbles: true, composed: true,
    }));
  }

  private select(iso: ISODate): void {
    this.selectedISO = iso;
    this.setAttribute('value', iso);
    this.renderPanel();
    this.updateInputFromSelection();
    this.close();
    this.suppressNextFocusOpen = true;
    this.input.focus();
    this.dispatchEvent(new CustomEvent('change', {
      detail: { value: iso, calendar: this.calendar },
      bubbles: true, composed: true,
    }));
  }

  private selectToday(): void {
    const iso = todayISO();
    this.syncViewYearMonthToToday();
    if (this.isRange) this.commitRange(iso, iso, true);
    else this.select(iso);
  }

  // ---------- calendar switching / navigation ----------

  private switchCalendar(): void {
    this.calendar = this.calendar === 'jalali' ? 'gregorian' : 'jalali';
    this.syncViewToSelection();
    this.renderPanel();
    this.updateInputFromSelection();
  }

  private syncViewToSelection(): void {
    const iso = this.isRange ? (this.rangeStart ?? undefined) : (this.selectedISO ?? undefined);
    const base = iso ? new Date(iso + 'T00:00:00') : new Date();
    if (this.calendar === 'jalali') {
      const j = toJalali(base.getFullYear(), base.getMonth() + 1, base.getDate());
      this.viewYear = j.jy; this.viewMonth = j.jm;
    } else {
      this.viewYear = base.getFullYear(); this.viewMonth = base.getMonth() + 1;
    }
  }

  private syncViewYearMonthToToday(): void {
    const now = new Date();
    if (this.calendar === 'jalali') {
      const j = toJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
      this.viewYear = j.jy; this.viewMonth = j.jm;
    } else {
      this.viewYear = now.getFullYear(); this.viewMonth = now.getMonth() + 1;
    }
  }

  private shiftMonth(delta: number): void {
    this.viewMonth += delta;
    if (this.viewMonth < 1) { this.viewMonth = 12; this.viewYear -= 1; }
    if (this.viewMonth > 12) { this.viewMonth = 1; this.viewYear += 1; }
    this.animateAndRender(delta > 0 ? 1 : -1);
    this.announceMonth();
  }

  private shiftYear(delta: number): void {
    this.viewYear += delta;
    this.animateAndRender(delta > 0 ? 1 : -1);
    this.announceMonth();
  }

  private announceMonth(): void {
    const t = getMessages().datePicker;
    const name = this.calendar === 'jalali' ? t.jalaliMonths[this.viewMonth - 1] : gregorianMonthName(this.viewMonth, getMessages().locale);
    announce(`${name} ${this.viewYear}`);
  }

  private animateAndRender(dir: 1 | -1): void {
    this.renderPanel();
    const months = this.panel.querySelectorAll('.month');
    months.forEach((m) => slideIn(m, dir, { duration: 160 }));
  }

  // ---------- input <-> value sync ----------

  private updateInputFromSelection(): void {
    if (this.isRange) {
      this.input.value = this.formatRangeInput();
      return;
    }
    if (!this.selectedISO) { this.input.value = ''; return; }
    this.input.value = this.formatISO(this.selectedISO);
  }

  private formatISO(iso: ISODate): string {
    const d = new Date(iso + 'T00:00:00');
    if (this.calendar === 'jalali') {
      const j = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
      return `${j.jy}/${String(j.jm).padStart(2, '0')}/${String(j.jd).padStart(2, '0')}`;
    }
    return iso;
  }

  private formatRangeInput(): string {
    if (!this.rangeStart) return '';
    const s = this.formatISO(this.rangeStart);
    if (!this.rangeEnd) return s;
    return `${s} – ${this.formatISO(this.rangeEnd)}`;
  }

  private onInputChange(): void {
    if (this.isRange) return; // range value is chosen from the panel only
    const raw = this.input.value.trim();
    const iso = this.parseInput(raw);
    // Anything that is not a real, selectable date is rejected outright and
    // the field is restored to the current selection. Without the calendar
    // bounds check below, a typed "2026-13-45" was formatted straight into
    // `value` and emitted on `change`, handing consumers a string that is
    // not a date at all.
    if (!iso || isDateDisabled(iso, this.disabledConfig)) {
      this.updateInputFromSelection();
      return;
    }
    this.select(iso);
  }

  /** Parses typed input in the displayed calendar, returning a Gregorian ISO
   * date, or null if the text is not a real date in that calendar. */
  private parseInput(raw: string): ISODate | null {
    const m = raw.match(/^(\d{3,4})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (!m) return null;
    const y = Number(m[1]); const mo = Number(m[2]); const da = Number(m[3]);
    if (mo < 1 || mo > 12 || da < 1) return null;
    if (this.calendar === 'jalali') {
      if (da > jalaliMonthLength(y, mo)) return null;
      const g = toGregorian(y, mo, da);
      return toISO(g.gy, g.gm, g.gd);
    }
    // Day 0 of the following month is the last day of month `mo`.
    if (da > new Date(y, mo, 0).getDate()) return null;
    return toISO(y, mo, da);
  }

  private onInputKeydown(e: KeyboardEvent): void {
    if (e.key === 'Enter') { this.onInputChange(); this.close(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); this.open(); this.focusGrid(); }
    if (e.key === 'Escape') this.close();
  }

  private focusGrid(): void {
    const target = this.panel.querySelector<HTMLButtonElement>('.day[tabindex="0"]');
    target?.focus();
  }

  // ---------- keyboard grid navigation (W3C ARIA APG datepicker pattern) ----------

  private onGridKeydown = (e: KeyboardEvent): void => {
    const active = this.root.activeElement as HTMLButtonElement | null;
    if (!active || !active.classList.contains('day')) return;
    // ArrowRight/ArrowLeft should move to the visually-rightward/leftward
    // cell, which flips depending on the page's actual text direction —
    // read it from the resolved style rather than assuming either default.
    const rtl = getComputedStyle(this).direction === 'rtl';

    // Vertical and Home/End movement is *grid geometry*, so it has to be
    // computed over the rendered cells of the focused month — which include
    // the leading blank placeholders before the 1st and any disabled days.
    // Indexing a filtered "enabled days" list instead made `% 7` unrelated
    // to the weekday column (Home landed mid-week) and `± 7` skip more than
    // a week whenever a disabled day fell in between.
    const grid = active.closest('.days');
    const cells = grid ? ([...grid.children] as HTMLElement[]) : [];
    const idx = cells.indexOf(active);
    if (idx === -1) return;
    const rowStart = idx - (idx % 7);

    const focusCell = (cell: HTMLButtonElement) => {
      this.panel.querySelectorAll<HTMLButtonElement>('.day').forEach((b) => { b.tabIndex = -1; });
      cell.tabIndex = 0;
      cell.focus();
    };

    const enabledDayAt = (i: number): HTMLButtonElement | null => {
      const cell = cells[i];
      if (!cell || !cell.classList.contains('day')) return null;
      const btn = cell as HTMLButtonElement;
      return btn.disabled ? null : btn;
    };

    /** Exact geometric move; stays put if the target cell is blank or disabled. */
    const moveTo = (target: number) => {
      const cell = enabledDayAt(target);
      if (cell) focusCell(cell);
    };

    /** First/last selectable day of the focused week row. */
    const moveWithinRow = (dir: 1 | -1) => {
      const from = dir === 1 ? rowStart : rowStart + 6;
      for (let i = from; i >= rowStart && i <= rowStart + 6; i += dir) {
        const cell = enabledDayAt(i);
        if (cell) { focusCell(cell); return; }
      }
    };

    /** Steps to the next selectable day, crossing into the adjacent month in
     * range mode, and skipping over disabled days rather than stopping. */
    const step = (dir: 1 | -1) => {
      const all = [...this.panel.querySelectorAll<HTMLButtonElement>('.day')];
      for (let i = all.indexOf(active) + dir; i >= 0 && i < all.length; i += dir) {
        if (!all[i]!.disabled) { focusCell(all[i]!); return; }
      }
    };

    switch (e.key) {
      case 'ArrowRight': e.preventDefault(); step(rtl ? -1 : 1); break;
      case 'ArrowLeft': e.preventDefault(); step(rtl ? 1 : -1); break;
      case 'ArrowDown': e.preventDefault(); moveTo(idx + 7); break;
      case 'ArrowUp': e.preventDefault(); moveTo(idx - 7); break;
      case 'Home': e.preventDefault(); moveWithinRow(1); break;
      case 'End': e.preventDefault(); moveWithinRow(-1); break;
      case 'PageUp':
        e.preventDefault();
        if (e.shiftKey) this.shiftYear(-1); else this.shiftMonth(-1);
        this.focusGrid();
        break;
      case 'PageDown':
        e.preventDefault();
        if (e.shiftKey) this.shiftYear(1); else this.shiftMonth(1);
        this.focusGrid();
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        active.click();
        break;
      case 'Escape':
        e.preventDefault();
        this.close();
        this.suppressNextFocusOpen = true;
        this.input.focus();
        break;
      default:
        break;
    }
  };

  // ---------- open / close ----------

  private open(): void {
    this.panel.classList.add('open');
    this.triggerBtn.setAttribute('aria-expanded', 'true');
    this.panel.addEventListener('keydown', this.onGridKeydown);
  }

  private close(): void {
    this.panel.classList.remove('open');
    this.triggerBtn.setAttribute('aria-expanded', 'false');
    this.panel.removeEventListener('keydown', this.onGridKeydown);
  }

  private toggle(): void {
    if (this.panel.classList.contains('open')) this.close();
    else this.open();
  }
}

if (!customElements.get('matiq-date-picker')) {
  customElements.define('matiq-date-picker', MatiqDatePicker);
}
