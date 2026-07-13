/**
 * Hong Kong Public Holidays — statically embedded for 2025, 2026, 2027.
 * Source: https://www.gov.hk/en/about/abouthk/holiday/
 */

import type { Holiday } from "@/src/types/export";

export interface HkHolidayEntry {
  date: string; // YYYY-MM-DD
  name: string;
}

const HK_HOLIDAYS_BY_YEAR: Record<number, HkHolidayEntry[]> = {
  2025: [
    { date: "2025-01-01", name: "New Year's Day" },
    { date: "2025-01-29", name: "Lunar New Year's Day" },
    { date: "2025-01-30", name: "Second day of Lunar New Year" },
    { date: "2025-01-31", name: "Third day of Lunar New Year" },
    { date: "2025-04-04", name: "Ching Ming Festival" },
    { date: "2025-04-18", name: "Good Friday" },
    { date: "2025-04-19", name: "Day following Good Friday" },
    { date: "2025-04-21", name: "Easter Monday" },
    { date: "2025-05-01", name: "Labour Day" },
    { date: "2025-05-05", name: "The Birthday of the Buddha" },
    { date: "2025-06-02", name: "Tuen Ng Festival" },
    { date: "2025-07-01", name: "Hong Kong SAR Establishment Day" },
    { date: "2025-10-01", name: "National Day" },
    { date: "2025-10-02", name: "Day following the National Day" },
    { date: "2025-10-07", name: "Chung Yeung Festival" },
    { date: "2025-12-25", name: "Christmas Day" },
    { date: "2025-12-26", name: "First weekday after Christmas Day" },
  ],
  2026: [
    { date: "2026-01-01", name: "New Year's Day" },
    { date: "2026-02-17", name: "Lunar New Year's Day" },
    { date: "2026-02-18", name: "Second day of Lunar New Year" },
    { date: "2026-02-19", name: "Third day of Lunar New Year" },
    { date: "2026-04-05", name: "Ching Ming Festival" },
    { date: "2026-04-03", name: "Good Friday" },
    { date: "2026-04-04", name: "Day following Good Friday" },
    { date: "2026-04-06", name: "Easter Monday" },
    { date: "2026-05-01", name: "Labour Day" },
    { date: "2026-05-24", name: "The Birthday of the Buddha" },
    { date: "2026-06-20", name: "Tuen Ng Festival" },
    { date: "2026-07-01", name: "Hong Kong SAR Establishment Day" },
    { date: "2026-10-01", name: "National Day" },
    { date: "2026-10-26", name: "Chung Yeung Festival" },
    { date: "2026-10-03", name: "Day following the National Day" },
    { date: "2026-12-25", name: "Christmas Day" },
    { date: "2026-12-26", name: "First weekday after Christmas Day" },
  ],
  2027: [
    { date: "2027-01-01", name: "New Year's Day" },
    { date: "2027-02-06", name: "Lunar New Year's Day" },
    { date: "2027-02-07", name: "Second day of Lunar New Year" },
    { date: "2027-02-08", name: "Third day of Lunar New Year" },
    { date: "2027-04-05", name: "Ching Ming Festival" },
    { date: "2027-03-26", name: "Good Friday" },
    { date: "2027-03-27", name: "Day following Good Friday" },
    { date: "2027-03-29", name: "Easter Monday" },
    { date: "2027-05-01", name: "Labour Day" },
    { date: "2027-05-13", name: "The Birthday of the Buddha" },
    { date: "2027-06-09", name: "Tuen Ng Festival" },
    { date: "2027-07-01", name: "Hong Kong SAR Establishment Day" },
    { date: "2027-10-01", name: "National Day" },
    { date: "2027-10-15", name: "Chung Yeung Festival" },
    { date: "2027-12-25", name: "Christmas Day" },
    { date: "2027-12-26", name: "First weekday after Christmas Day" },
  ],
};

/**
 * Return HK public holiday list for a given year as Holiday objects.
 * Falls back to empty array for unsupported years.
 */
export function getHkHolidaysForYear(year: number): Holiday[] {
  const entries = HK_HOLIDAYS_BY_YEAR[year] ?? [];
  return entries.map((e) => ({
    id: e.date,
    date: e.date,
    name: e.name,
    enabled: true,
  }));
}

/**
 * Return holidays covering the date range [startDate, endDate].
 * If the range spans multiple years, merges all relevant years.
 */
export function getHkHolidaysForRange(startDate: string, endDate: string): Holiday[] {
  if (!startDate || !endDate) return [];
  const startYear = new Date(startDate).getFullYear();
  const endYear = new Date(endDate).getFullYear();
  const result: Holiday[] = [];
  for (let y = startYear; y <= endYear; y++) {
    const holidays = getHkHolidaysForYear(y);
    for (const h of holidays) {
      if (h.date >= startDate && h.date <= endDate) {
        result.push(h);
      }
    }
  }
  // Deduplicate by id
  return result.filter((h, i, arr) => arr.findIndex((x) => x.id === h.id) === i);
}
