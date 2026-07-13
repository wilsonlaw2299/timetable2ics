/**
 * Recurrence engine: computes the list of concrete occurrence dates
 * for an ExportEvent given a RecurrenceRule, term dates, holidays, and overrides.
 */

import type { RecurrenceRule, Holiday, HolidayAction } from "@/src/types/export";

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/** Convert a weekday name to 0 (Sun) – 6 (Sat) */
export function weekdayNameToIndex(name: string): number {
  return WEEKDAY_NAMES.findIndex(
    (w) => w.toLowerCase() === name.toLowerCase()
  );
}

/** ISO date string "YYYY-MM-DD" → Date object at midnight local time */
export function parseLocalDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Date → "YYYY-MM-DD" */
export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Add N days to a date (returns new Date) */
export function addDays(date: Date, n: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

/** Add N weeks to a date */
export function addWeeks(date: Date, n: number): Date {
  return addDays(date, n * 7);
}

/** Find first date on or after `from` that has `targetDow` (0=Sun) */
export function nextDateWithDow(from: Date, targetDow: number): Date {
  const current = new Date(from);
  while (current.getDay() !== targetDow) {
    current.setDate(current.getDate() + 1);
  }
  return current;
}

export interface RecurrenceOptions {
  rule: RecurrenceRule;
  weekday: string; // e.g. "Monday"
  termStart: string; // ISO date
  termEnd: string; // ISO date
  holidays: Holiday[];
  holidayAction: HolidayAction;
}

/**
 * Compute all occurrence dates for a single event.
 * Returns sorted array of ISO date strings.
 */
export function computeOccurrences(opts: RecurrenceOptions): string[] {
  const { rule, weekday, termStart, termEnd, holidays, holidayAction } = opts;

  const enabledHolidayDates = new Set(
    holidays.filter((h) => h.enabled).map((h) => h.date)
  );

  if (rule.type === "none") {
    // User-selected specific dates only
    return [...rule.specificDates]
      .filter((d) => !rule.excludedDates.includes(d))
      .sort();
  }

  // Determine effective start/end
  const effectiveStart = rule.startDate || termStart;
  const effectiveEnd = rule.endDate || termEnd;
  if (!effectiveStart || !effectiveEnd) return [];

  const startDate = parseLocalDate(effectiveStart);
  const endDate = parseLocalDate(effectiveEnd);
  const targetDow = weekdayNameToIndex(weekday);

  let intervalWeeks = 1;
  if (rule.type === "biweekly") intervalWeeks = 2;
  else if (rule.type === "triweekly") intervalWeeks = 3;
  else if (rule.type === "monthly") intervalWeeks = 4;
  else if (rule.type === "custom") intervalWeeks = rule.intervalWeeks || 1;

  // Find first occurrence on or after startDate with correct weekday
  let current = nextDateWithDow(startDate, targetDow);

  const occurrences = new Set<string>();

  while (current <= endDate) {
    const iso = toIsoDate(current);

    if (!rule.excludedDates.includes(iso)) {
      if (enabledHolidayDates.has(iso)) {
        if (holidayAction === "skip") {
          // skip — do nothing
        } else {
          // move-next-week
          const moved = addWeeks(current, 1);
          const movedIso = toIsoDate(moved);
          if (moved <= endDate) {
            occurrences.add(movedIso);
          }
        }
      } else {
        occurrences.add(iso);
      }
    }

    current = addWeeks(current, intervalWeeks);
  }

  // Add additional dates
  for (const extra of rule.additionalDates) {
    if (!rule.excludedDates.includes(extra)) {
      occurrences.add(extra);
    }
  }

  return [...occurrences].sort();
}

/**
 * Format "HH:MM" + "YYYY-MM-DD" → DateArray for ics [y, m, d, h, min]
 */
export function toIcsDateArray(
  isoDate: string,
  time: string
): [number, number, number, number, number] {
  const [y, m, d] = isoDate.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return [y, m, d, h, min];
}
