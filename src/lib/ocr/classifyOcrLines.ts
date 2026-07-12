/**
 * classifyOcrLines.ts
 *
 * Assigns a semantic role to each normalized OCR line.
 * Lines must be classified BEFORE smaller parts are extracted.
 */

import type { NormalizedOcrLine } from "./normalizeOcrText";
import {
  matchCourseHeader,
  matchTimeRange,
  looksLikeClassDescription,
  isShortVenueCode,
  containsVenueKeyword,
  matchCourseCode,
} from "./fieldPatterns";

export type OcrLineRole =
  | "course-header"
  | "course-title"
  | "class-description"
  | "time-range"
  | "venue"
  | "unknown";

export interface ClassifiedOcrLine extends NormalizedOcrLine {
  role: OcrLineRole;
  confidence: number;
  reasons: string[];
}

/**
 * Classify a single normalised line.
 *
 * Priority order:
 *   1. time-range
 *   2. course-header
 *   3. class-description
 *   4. venue
 *   5. course-title   (multi-word alphabetic line)
 *   6. unknown
 */
export function classifyOcrLine(line: NormalizedOcrLine): ClassifiedOcrLine {
  const text = line.normalizedText;

  // ── 1. Time range ──────────────────────────────────────────────────────────
  if (matchTimeRange(text) !== null) {
    return {
      ...line,
      role: "time-range",
      confidence: 0.98,
      reasons: ["Matches time-range pattern HH:MM - HH:MM"],
    };
  }

  // ── 2. Course header ───────────────────────────────────────────────────────
  const header = matchCourseHeader(text);
  if (header !== null) {
    return {
      ...line,
      role: "course-header",
      confidence: 0.95,
      reasons: [
        "Matches course-header pattern (code - venue)",
        `Course code part: "${header.courseCodePart}"`,
        `Venue part: "${header.venuePart}"`,
      ],
    };
  }

  // ── 3. Class description ───────────────────────────────────────────────────
  if (looksLikeClassDescription(text)) {
    return {
      ...line,
      role: "class-description",
      confidence: 0.90,
      reasons: ["Contains known class-type keyword or study-mode prefix"],
    };
  }

  // ── 4. Venue (standalone) ──────────────────────────────────────────────────
  if (isShortVenueCode(text) || containsVenueKeyword(text)) {
    // Don't classify a line that also contains a course code as venue
    const code = matchCourseCode(text);
    if (!code) {
      return {
        ...line,
        role: "venue",
        confidence: 0.75,
        reasons: [
          isShortVenueCode(text)
            ? "Matches short venue code pattern"
            : "Contains venue keyword",
        ],
      };
    }
  }

  // ── 5. Course title (multi-word alphabetic line) ───────────────────────────
  const words = text.split(/\s+/);
  const alphaWords = words.filter((w) => /^[A-Za-z]/.test(w));
  if (alphaWords.length >= 3 && text.length > 8) {
    return {
      ...line,
      role: "course-title",
      confidence: 0.55,
      reasons: [
        "Multi-word alphabetic line with no structured-field match",
        `Word count: ${alphaWords.length}`,
      ],
    };
  }

  // ── 6. Unknown ─────────────────────────────────────────────────────────────
  return {
    ...line,
    role: "unknown",
    confidence: 0.3,
    reasons: ["No structural pattern matched"],
  };
}

/**
 * Classify all lines from a normalised OCR result.
 */
export function classifyOcrLines(
  lines: NormalizedOcrLine[]
): ClassifiedOcrLine[] {
  return lines.map((line) => classifyOcrLine(line));
}
