import type { ISODate } from '../types.js';

export function toISO(y: number, m: number, d: number): ISODate {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function isoToDate(iso: ISODate): Date {
  return new Date(iso + 'T00:00:00');
}

export function dateToISO(d: Date): ISODate {
  return toISO(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export function todayISO(): ISODate {
  return dateToISO(new Date());
}

export function addDaysISO(iso: ISODate, days: number): ISODate {
  const d = isoToDate(iso);
  d.setDate(d.getDate() + days);
  return dateToISO(d);
}

export function compareISO(a: ISODate, b: ISODate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function clampRange(start: ISODate, end: ISODate): [ISODate, ISODate] {
  return compareISO(start, end) <= 0 ? [start, end] : [end, start];
}

export function isBetween(iso: ISODate, start: ISODate, end: ISODate): boolean {
  const [lo, hi] = clampRange(start, end);
  return iso >= lo && iso <= hi;
}

export function startOfMonthISO(iso: ISODate): ISODate {
  const d = isoToDate(iso);
  return toISO(d.getFullYear(), d.getMonth() + 1, 1);
}
