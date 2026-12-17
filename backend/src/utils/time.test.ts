import { describe, it, expect } from 'vitest';
import {
  isValidDateString,
  wibToUtc,
  utcToWibParts,
  intervalsOverlap,
  isBeforeCutoff,
} from './time';

describe('time utilities', () => {
  it('validates YYYY-MM-DD date strings', () => {
    expect(isValidDateString('2026-12-18')).toBe(true);
    expect(isValidDateString('2026-02-30')).toBe(false);
    expect(isValidDateString('18-12-2026')).toBe(false);
  });

  it('converts WIB to UTC and back accurately without date shift', () => {
    const utc = wibToUtc('2026-12-18', '23:00');
    expect(utc.toISOString()).toBe('2026-12-18T16:00:00.000Z');
    const parts = utcToWibParts(utc);
    expect(parts.dateStr).toBe('2026-12-18');
    expect(parts.timeStr).toBe('23:00');
  });

  it('handles half-open interval overlap [start, end) correctly', () => {
    const t08 = wibToUtc('2026-12-18', '08:00');
    const t09 = wibToUtc('2026-12-18', '09:00');
    const t10 = wibToUtc('2026-12-18', '10:00');
    const t0830 = wibToUtc('2026-12-18', '08:30');
    const t0930 = wibToUtc('2026-12-18', '09:30');

    // Adjacent [08:00, 09:00) and [09:00, 10:00) do NOT overlap
    expect(intervalsOverlap(t08, t09, t09, t10)).toBe(false);
    // Partial overlap [08:00, 09:00) and [08:30, 09:30) DO overlap
    expect(intervalsOverlap(t08, t09, t0830, t0930)).toBe(true);
  });

  it('enforces 3-hour cut-off policy', () => {
    const start = wibToUtc('2026-12-18', '19:00');
    const before = wibToUtc('2026-12-18', '15:59');
    const after = wibToUtc('2026-12-18', '16:01');
    expect(isBeforeCutoff(start, before)).toBe(true);
    expect(isBeforeCutoff(start, after)).toBe(false);
  });
});
