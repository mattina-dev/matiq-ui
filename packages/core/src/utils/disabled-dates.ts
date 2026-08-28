import type { DisabledDateConfig, DatePreset, ISODate } from '../types.js';
import { addDaysISO, isoToDate, startOfMonthISO, todayISO } from './date-math.js';
import { getMessages } from '../i18n.js';

export function isDateDisabled(iso: ISODate, config: DisabledDateConfig | null | undefined): boolean {
  if (!config) return false;
  if (config.min && iso < config.min) return true;
  if (config.max && iso > config.max) return true;
  if (config.dates?.includes(iso)) return true;
  if (config.weekdays?.length) {
    const weekday = isoToDate(iso).getDay();
    if (config.weekdays.includes(weekday)) return true;
  }
  if (config.predicate?.(iso)) return true;
  return false;
}

/** Built from the current `configureMatiq()` messages at call time (not
 * cached), so a global locale change is reflected in newly-created preset
 * lists without needing to re-import anything. */
export function defaultPresets(): DatePreset[] {
  const today = todayISO();
  const t = getMessages().datePicker.presets;
  return [
    { label: t.today, getRange: () => ({ start: today, end: today }) },
    {
      label: t.yesterday,
      getRange: () => {
        const y = addDaysISO(today, -1);
        return { start: y, end: y };
      },
    },
    {
      label: t.last7Days,
      getRange: () => ({ start: addDaysISO(today, -6), end: today }),
    },
    {
      label: t.last30Days,
      getRange: () => ({ start: addDaysISO(today, -29), end: today }),
    },
    {
      label: t.thisMonth,
      getRange: () => ({ start: startOfMonthISO(today), end: today }),
    },
  ];
}
