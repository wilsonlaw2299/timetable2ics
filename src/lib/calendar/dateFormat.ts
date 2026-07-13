/**
 * dateFormat.ts
 *
 * Pure, locale-independent date formatting helpers for the export pipeline.
 *
 * Internal storage format : ISO date-only  "YYYY-MM-DD"
 * Display format          : slash-separated "YYYY/MM/DD"
 *
 * No Date objects are constructed — string manipulation only — so timezone
 * shifts cannot affect date-only values.
 */

/**
 * Format an ISO date string for display.
 * "2026-01-13" → "2026/01/13"
 * Returns "" for empty / invalid input.
 */
export function formatDateForDisplay(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso ?? "";
  const [y, m, d] = iso.split("-");
  return `${y}/${m}/${d}`;
}

/**
 * Normalize a user-entered date string back to ISO YYYY-MM-DD.
 * Accepts "YYYY/MM/DD" or "YYYY-MM-DD".
 * Returns the original string unchanged for other formats.
 */
export function normalizeDateInput(raw: string): string {
  const trimmed = raw.trim();
  // YYYY/MM/DD → YYYY-MM-DD
  if (/^\d{4}\/\d{2}\/\d{2}$/.test(trimmed)) {
    return trimmed.replace(/\//g, "-");
  }
  return trimmed;
}
