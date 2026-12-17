const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export const CUTOFF_HOURS = 3;
export const LOCK_DURATION_MINUTES = 10;
export const MAX_BOOKING_DAYS_AHEAD = 14;

/**
 * Validates YYYY-MM-DD format
 */
export function isValidDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Converts a WIB date (YYYY-MM-DD) and time (HH:MM or HH:MM:SS) to a UTC Date.
 */
export function wibToUtc(dateStr: string, timeStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const parts = timeStr.split(':').map(Number);
  const hh = parts[0] ?? 0;
  const mm = parts[1] ?? 0;
  const ss = parts[2] ?? 0;
  const utcMs = Date.UTC(y, m - 1, d, hh, mm, ss) - WIB_OFFSET_MS;
  return new Date(utcMs);
}

/**
 * Formats a UTC Date into WIB components: dateStr (YYYY-MM-DD), timeStr (HH:MM), dayOfWeek (0=Sun..6=Sat)
 */
export function utcToWibParts(utcDate: Date): {
  dateStr: string;
  timeStr: string;
  dayOfWeek: number;
} {
  const wib = new Date(utcDate.getTime() + WIB_OFFSET_MS);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const d = String(wib.getUTCDate()).padStart(2, '0');
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const mm = String(wib.getUTCMinutes()).padStart(2, '0');
  return {
    dateStr: `${y}-${m}-${d}`,
    timeStr: `${hh}:${mm}`,
    dayOfWeek: wib.getUTCDay(),
  };
}

/**
 * Half-open interval overlap check: [aStart, aEnd) overlaps [bStart, bEnd)
 */
export function intervalsOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

/**
 * Returns policy deadline UTC (start_time - CUTOFF_HOURS)
 */
export function getPolicyDeadlineUtc(startTime: Date): Date {
  return new Date(startTime.getTime() - CUTOFF_HOURS * 60 * 60 * 1000);
}

/**
 * Checks if current time is before the cut-off deadline
 */
export function isBeforeCutoff(startTime: Date, now: Date = new Date()): boolean {
  return now.getTime() < getPolicyDeadlineUtc(startTime).getTime();
}
