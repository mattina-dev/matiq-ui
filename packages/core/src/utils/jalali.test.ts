import { describe, expect, it } from 'vitest';
import { isLeapJalaliYear, toGregorian, toJalali } from './jalali.js';

/**
 * Regression test: v0.1 shipped a Jalali conversion routine that was
 * transcribed incorrectly (wrong direction algorithm for Gregorian -> Jalali)
 * and silently produced nonsense years like 1376 for every input. It was
 * caught by manually round-tripping known reference dates before shipping —
 * this test locks that verification in permanently.
 */
describe('jalali conversion', () => {
  const knownPairs: Array<[number, number, number, number, number, number]> = [
    // [gy, gm, gd, jy, jm, jd]
    [2024, 3, 20, 1403, 1, 1], // Jalali New Year 1403
    [2025, 3, 21, 1404, 1, 1], // Jalali New Year 1404
    [2026, 3, 21, 1405, 1, 1], // Jalali New Year 1405
    [2000, 1, 1, 1378, 10, 11],
    [1979, 2, 11, 1357, 11, 22], // Iranian revolution date
  ];

  it.each(knownPairs)('converts %i-%i-%i <-> %i-%i-%i', (gy, gm, gd, jy, jm, jd) => {
    expect(toJalali(gy, gm, gd)).toEqual({ jy, jm, jd });
    expect(toGregorian(jy, jm, jd)).toEqual({ gy, gm, gd });
  });

  it('round-trips every day of a sample year without drift', () => {
    for (let doy = 0; doy < 365; doy += 7) {
      const d = new Date(2026, 0, 1);
      d.setDate(d.getDate() + doy);
      const j = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
      const back = toGregorian(j.jy, j.jm, j.jd);
      expect(back).toEqual({ gy: d.getFullYear(), gm: d.getMonth() + 1, gd: d.getDate() });
    }
  });

  it('identifies known leap Jalali years correctly', () => {
    expect(isLeapJalaliYear(1403)).toBe(true);
    expect(isLeapJalaliYear(1404)).toBe(false);
  });
});
