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
 *   remapWeekdaysFromAnchor  — re-sequence mappings around a user-chosen anchor
 */

import type {
  ColumnBoundary,
  OcrWord,
  WeekdayColumnMapping,
  WeekdayName,
} from "../../types";
import { ORDERED_WEEKDAYS } from "../../types";

// ─── Constants ────────────────────────────────────────────────────────────────

/**
 * Re-export so callers can import from this module without reaching into types.
 * @deprecated Prefer importing ORDERED_WEEKDAYS directly from "@/src/types".
 */
export { ORDERED_WEEKDAYS };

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
  const best = new Map<number, { weekday: WeekdayName; confidence: number; sourceText: string }>();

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
      best.set(col.columnIndex, { weekday, confidence: conf, sourceText: word.text });
    }
  }

  return Array.from(best.entries())
    .sort(([a], [b]) => a - b)
    .map(([columnIndex, { weekday, confidence, sourceText }]) => ({
      columnIndex,
      weekday,
      source: "ocr" as const,
      confidence,
      sourceText,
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

  for (
    let col = scheduleColStart;
    col < totalColumns && weekdayIdx < ORDERED_WEEKDAYS.length;
    col++
  ) {
    result.push({
      columnIndex: col,
      weekday: ORDERED_WEEKDAYS[weekdayIdx],
      source: "fallback",
      confidence: 1,
      warnings: [],
    });
    weekdayIdx++;
  }

  return result;
}

// ─── remapWeekdaysFromAnchor ──────────────────────────────────────────────────

/**
 * Re-sequence all schedule-column weekday mappings around a user-chosen anchor.
 *
 * The anchor column's weekday is fixed as given. Columns before the anchor are
 * assigned earlier weekdays (backward); columns after are assigned later weekdays
 * (forward). Columns that go out of range (before Monday or after Sunday) are set
 * to null with an explanatory warning.
 *
 * Key points:
 * - Sequencing uses schedule-column position (rank among sorted mappings), NOT
 *   raw grid columnIndex. This handles gaps caused by time-axis or label columns.
 * - Never wraps (Sunday → Monday or Monday → Sunday).
 * - Does not mutate the input array or any mapping object.
 * - Every changed mapping receives source "user" and confidence 1.
 *
 * @param mappings           Current schedule-column mappings (any order, any gaps).
 * @param anchorColumnIndex  The raw grid columnIndex of the anchor column.
 * @param anchorWeekday      The weekday to assign to the anchor.
 * @returns A new array of updated mappings in the same order as the input.
 */
export function remapWeekdaysFromAnchor(
  mappings: WeekdayColumnMapping[],
  anchorColumnIndex: number,
  anchorWeekday: WeekdayName
): WeekdayColumnMapping[] {
  if (mappings.length === 0) return [];

  // Sort by columnIndex to get positional rank
  const sorted = [...mappings].sort((a, b) => a.columnIndex - b.columnIndex);

  // Find the anchor's position in the sorted list
  const anchorRank = sorted.findIndex((m) => m.columnIndex === anchorColumnIndex);
  if (anchorRank === -1) {
    // Anchor not found — return unchanged
    return mappings.map((m) => ({ ...m }));
  }

  const anchorWeekdayIdx = ORDERED_WEEKDAYS.indexOf(anchorWeekday);

  // Build updated sorted array
  const updated: WeekdayColumnMapping[] = sorted.map((m, rank) => {
    const offset = rank - anchorRank; // negative = before anchor, positive = after
    const weekdayIdx = anchorWeekdayIdx + offset;

    if (weekdayIdx < 0) {
      return {
        ...m,
        weekday: null,
        source: "user" as const,
        confidence: 1,
        warnings: ["Not enough earlier weekdays exist to assign this column."],
      };
    }

    if (weekdayIdx >= ORDERED_WEEKDAYS.length) {
      return {
        ...m,
        weekday: null,
        source: "user" as const,
        confidence: 1,
        warnings: ["Not enough later weekdays exist to assign this column."],
      };
    }

    return {
      ...m,
      weekday: ORDERED_WEEKDAYS[weekdayIdx],
      source: "user" as const,
      confidence: 1,
      warnings: [],
    };
  });

  // Return in the original input order to avoid surprising callers
  const updatedByIndex = new Map(updated.map((m) => [m.columnIndex, m]));
  return mappings.map((m) => updatedByIndex.get(m.columnIndex) ?? { ...m });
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
      warnings.push(
        `Column ${m.columnIndex + 1} has no weekday assigned. Assign a weekday before exporting this class.`
      );
    } else if ((weekdayCounts.get(m.weekday) ?? 0) > 1) {
      warnings.push(
        `${m.weekday} is assigned to more than one column. Only one column per weekday is expected.`
      );
    }

    return { ...m, warnings };
  });
}

// ─── setColumnUnassigned ──────────────────────────────────────────────────────

/**
 * Mark a single schedule column as Unassigned (weekday: null).
 *
 * Neighboring columns are NOT changed. The selected mapping receives
 * source "user" and confidence 1.
 *
 * @param mappings       Current mapping list.
 * @param columnIndex    The raw grid columnIndex to unassign.
 * @returns New mapping array with only the selected column changed.
 */
export function setColumnUnassigned(
  mappings: WeekdayColumnMapping[],
  columnIndex: number
): WeekdayColumnMapping[] {
  return mappings.map((m) => {
    if (m.columnIndex !== columnIndex) return { ...m };
    return {
      ...m,
      weekday: null,
      source: "user" as const,
      confidence: 1,
      warnings: ["Assign a weekday before exporting this class."],
    };
  });
}

