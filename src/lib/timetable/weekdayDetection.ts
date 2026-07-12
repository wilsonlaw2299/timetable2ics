/**
 * weekdayDetection.ts
 *
 * Utilities for mapping timetable columns to weekday names.
 *
 * Exports:
 *   buildColumnBoundaries    — derive ColumnBoundary[] from sorted x coordinates
 *   detectWeekdayColumns     — find weekday labels in positioned OCR words
 *   applyMondayFallback      — sequential Monday-first mapping when auto-detect fails
 *   validateWeekdayMappings  — sanity-check a mapping list; add warnings
 */

import type {
  ColumnBoundary,
  OcrWord,
  WeekdayColumnMapping,
  WeekdayName,
} from "@/src/types";

// ─── Constants ────────────────────────────────────────────────────────────────

/** All supported weekday names in calendar order */
const WEEKDAY_ORDER: WeekdayName[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

/**
 * Map from lowercase label strings (including abbreviations and date-suffixed
 * forms like "Mon 12") to canonical WeekdayName.
 */
const WEEKDAY_LABELS: Map<string, WeekdayName> = new Map([
  ["monday", "Monday"],
  ["mon", "Monday"],
  ["tuesday", "Tuesday"],
  ["tue", "Tuesday"],
  ["tues", "Tuesday"],
  ["wednesday", "Wednesday"],
  ["wed", "Wednesday"],
  ["thursday", "Thursday"],
  ["thu", "Thursday"],
  ["thur", "Thursday"],
  ["thurs", "Thursday"],
  ["friday", "Friday"],
  ["fri", "Friday"],
  ["saturday", "Saturday"],
  ["sat", "Saturday"],
  ["sunday", "Sunday"],
  ["sun", "Sunday"],
]);

// ─── buildColumnBoundaries ────────────────────────────────────────────────────

/**
 * Build a sorted list of ColumnBoundary objects from the sorted unique x
 * coordinates of vertical grid lines.
 *
 * - Adjacent pairs of x values form the left/right boundary of each column.
 * - Zero-width intervals (duplicate x values) are silently skipped.
 *
 * @param sortedX  Ascending, deduplicated x coordinates of vertical lines.
 *                 Must contain at least 2 values to produce any columns.
 */
export function buildColumnBoundaries(sortedX: number[]): ColumnBoundary[] {
  const boundaries: ColumnBoundary[] = [];
  for (let i = 0; i + 1 < sortedX.length; i++) {
    const xStart = sortedX[i];
    const xEnd = sortedX[i + 1];
    if (xEnd <= xStart) continue; // skip zero-width
    boundaries.push({ columnIndex: i, xStart, xEnd });
  }
  return boundaries;
}

// ─── detectWeekdayColumns ─────────────────────────────────────────────────────

/**
 * Examine positioned OCR words and attempt to assign each detected weekday
 * label to the column whose x-boundary contains the word's horizontal centre.
 *
 * - Words whose centre falls outside every column boundary are ignored.
 * - When two labels map to the same column, the higher-confidence one wins.
 * - Does NOT assume the first column is Monday.
 * - Words are matched case-insensitively, ignoring trailing punctuation and
 *   date numbers (e.g. "Mon 12" → "Monday").
 *
 * @param words             Positioned words from Tesseract output.
 * @param columnBoundaries  As returned by buildColumnBoundaries.
 * @returns Partial mapping — only columns with a detected weekday are included.
 */
export function detectWeekdayColumns(
  words: OcrWord[],
  columnBoundaries: ColumnBoundary[]
): WeekdayColumnMapping[] {
  if (words.length === 0 || columnBoundaries.length === 0) return [];

  // columnIndex → best candidate so far
  const best = new Map<number, { weekday: WeekdayName; confidence: number }>();

  for (const word of words) {
    // Normalise: lowercase, strip trailing digits/punctuation (for "Mon 12")
    const raw = word.text.replace(/[\d\s.,-]+$/, "").toLowerCase().trim();
    const weekday = WEEKDAY_LABELS.get(raw);
    if (!weekday) continue;

    // Find which column contains this word's horizontal centre
    const cx = word.x + word.width / 2;
    const col = columnBoundaries.find((b) => cx >= b.xStart && cx < b.xEnd);
    if (!col) continue;

    const prev = best.get(col.columnIndex);
    const conf = typeof word.confidence === "number"
      ? Math.max(0, Math.min(1, word.confidence / 100))
      : 0.5;

    if (!prev || conf > prev.confidence) {
      best.set(col.columnIndex, { weekday, confidence: conf });
    }
  }

  return Array.from(best.entries())
    .sort(([a], [b]) => a - b)
    .map(([columnIndex, { weekday, confidence }]) => ({
      columnIndex,
      weekday,
      source: "ocr",
      confidence,
      warnings: [],
    }));
}

// ─── applyMondayFallback ──────────────────────────────────────────────────────

/**
 * Build a complete weekday mapping by assigning Monday → first schedule column,
 * Tuesday → next column, and so on, stopping at Sunday or when columns run out.
 *
 * Existing user-set mappings are replaced by this fallback.
 * All produced entries have source: "fallback".
 *
 * @param _existing         Ignored — fallback always produces a fresh mapping.
 * @param totalColumns      Total number of timetable columns.
 * @param scheduleColStart  0-based index of the first schedule column (Monday).
 */
export function applyMondayFallback(
  _existing: WeekdayColumnMapping[],
  totalColumns: number,
  scheduleColStart: number
): WeekdayColumnMapping[] {
  const result: WeekdayColumnMapping[] = [];
  let weekdayIdx = 0;

  for (let col = scheduleColStart; col < totalColumns && weekdayIdx < WEEKDAY_ORDER.length; col++) {
    result.push({
      columnIndex: col,
      weekday: WEEKDAY_ORDER[weekdayIdx],
      source: "fallback",
      confidence: 1,
      warnings: [],
    });
    weekdayIdx++;
  }

  return result;
}

// ─── validateWeekdayMappings ──────────────────────────────────────────────────

/**
 * Validate a list of WeekdayColumnMapping entries and attach warnings.
 *
 * Checks performed:
 * - Duplicate weekday assignments (same weekday on multiple columns)
 * - Missing weekday (columnIndex present but weekday is null)
 *
 * Returns a new array with warning strings attached to affected entries.
 * Valid entries have an empty warnings array.
 *
 * @param mappings  Candidate mappings (may contain nulls from user UI).
 */
export function validateWeekdayMappings(
  mappings: WeekdayColumnMapping[]
): WeekdayColumnMapping[] {
  // Count how many columns each weekday is assigned to
  const weekdayCounts = new Map<WeekdayName, number>();
  for (const m of mappings) {
    if (m.weekday) {
      weekdayCounts.set(m.weekday, (weekdayCounts.get(m.weekday) ?? 0) + 1);
    }
  }

  return mappings.map((m): WeekdayColumnMapping => {
    const warnings: string[] = [];

    if (m.weekday === null) {
      warnings.push(`Column ${m.columnIndex + 1} has no weekday assigned.`);
    } else if ((weekdayCounts.get(m.weekday) ?? 0) > 1) {
      warnings.push(
        `${m.weekday} is assigned to more than one column. Only one column per weekday is expected.`
      );
    }

    return { ...m, warnings };
  });
}
