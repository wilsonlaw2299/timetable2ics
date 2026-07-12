/**
 * reconstructOcrLines.ts
 *
 * Joins OCR line fragments that represent a single time range split across
 * multiple lines by OCR layout analysis.
 *
 * This stage runs AFTER basic normalisation and BEFORE line classification.
 * It only merges fragments when all four safety conditions are met:
 *   1. One fragment contains a valid colon-separated time token.
 *   2. A range separator appears at the end of the first fragment
 *      OR at the start of the second fragment.
 *   3. The other fragment contains another valid colon-separated time token.
 *   4. The combined text matches the complete TIME_RANGE_PATTERN.
 *
 * Lines that do not participate in a reconstruction are emitted as-is
 * with reconstruction === "none".
 */

import type { NormalizedOcrLine } from "./normalizeOcrText";
import { matchTimeRange } from "./fieldPatterns";

// ─── Types ────────────────────────────────────────────────────────────────────

export type OcrLineReconstruction =
  | "none"
  | "wrapped-time-range";

export interface ReconstructedOcrLine {
  /** Sequential index in the reconstructed array (may differ from original) */
  index: number;
  /** Original NormalizedOcrLine indexes that contributed to this line */
  sourceLineIndexes: number[];
  /** Original raw texts from each contributing line */
  rawTexts: string[];
  /** The normalised text that will be classified */
  normalizedText: string;
  /** How this line was produced */
  reconstruction: OcrLineReconstruction;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * A time fragment is a string that contains a colon-separated time token
 * (H:mm or HH:mm, optionally followed by AM/PM) but is NOT already a
 * complete time-range line.
 *
 * We must NOT match plain numbers, course codes, or room numbers.
 */
const TIME_TOKEN_RE = /\d{1,2}:\d{2}(?:\s*[AaPp][Mm])?/;

function containsTimeToken(text: string): boolean {
  return TIME_TOKEN_RE.test(text);
}

/**
 * Returns true when `text` ends with a range separator (possibly after a time token).
 * Examples:   "9:30AM -"   "14:00 -"   "9:30 AM–"
 */
const ENDS_WITH_SEPARATOR_RE = /[-\u2013\u2014]\s*$/;

function endsWithSeparator(text: string): boolean {
  return ENDS_WITH_SEPARATOR_RE.test(text.trim());
}

/**
 * Returns true when `text` starts with a range separator (possibly before a time token).
 * Examples:   "- 11:15AM"   "– 15:50"   "—3:50 PM"
 */
const STARTS_WITH_SEPARATOR_RE = /^\s*[-\u2013\u2014]/;

function startsWithSeparator(text: string): boolean {
  return STARTS_WITH_SEPARATOR_RE.test(text);
}

/**
 * Attempt to join two adjacent normalised texts into a valid time-range line.
 * Returns the joined text on success, null otherwise.
 */
function tryJoin(first: string, second: string): string | null {
  // Safety: neither line may be an already-complete time range
  if (matchTimeRange(first) !== null) return null;
  if (matchTimeRange(second) !== null) return null;

  // Condition 1+3: both fragments must contain a time token
  if (!containsTimeToken(first) || !containsTimeToken(second)) return null;

  // Condition 2: separator must be at the boundary
  const sepAtEnd = endsWithSeparator(first);
  const sepAtStart = startsWithSeparator(second);
  if (!sepAtEnd && !sepAtStart) return null;

  // Build the candidate joined text
  let joined: string;
  if (sepAtEnd) {
    // "9:30AM -"  +  "11:15AM"  →  "9:30AM - 11:15AM"
    joined = (first.trimEnd() + " " + second.trimStart()).replace(/\s+/g, " ").trim();
  } else {
    // "9:30AM"  +  "- 11:15AM"  →  "9:30AM - 11:15AM"
    joined = (first.trimEnd() + " " + second.trimStart()).replace(/\s+/g, " ").trim();
  }

  // Condition 4: the combined text must match the complete time-range pattern
  if (matchTimeRange(joined) === null) return null;

  return joined;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Given a list of normalised OCR lines, attempt to merge adjacent pairs that
 * together form a single time range.
 *
 * Lines that are merged produce one `ReconstructedOcrLine` with
 * `reconstruction === "wrapped-time-range"` and `sourceLineIndexes` containing
 * both original indexes.
 *
 * All other lines are passed through with `reconstruction === "none"`.
 *
 * The returned array is re-indexed starting from 0.
 */
export function reconstructOcrLines(
  lines: NormalizedOcrLine[]
): ReconstructedOcrLine[] {
  const result: ReconstructedOcrLine[] = [];
  let i = 0;
  let outIndex = 0;

  while (i < lines.length) {
    const current = lines[i];
    const next = i + 1 < lines.length ? lines[i + 1] : null;

    // Try to merge current + next into a wrapped time range
    if (next !== null) {
      const joined = tryJoin(current.normalizedText, next.normalizedText);
      if (joined !== null) {
        result.push({
          index: outIndex,
          sourceLineIndexes: [current.index, next.index],
          rawTexts: [current.rawText, next.rawText],
          normalizedText: joined,
          reconstruction: "wrapped-time-range",
        });
        outIndex += 1;
        i += 2; // consume both lines
        continue;
      }
    }

    // No merge — pass through as-is
    result.push({
      index: outIndex,
      sourceLineIndexes: [current.index],
      rawTexts: [current.rawText],
      normalizedText: current.normalizedText,
      reconstruction: "none",
    });
    outIndex += 1;
    i += 1;
  }

  return result;
}
