/**
 * extractFieldCandidates.ts
 *
 * Extracts raw field candidates from classified OCR lines.
 * Each candidate records its source line indexes and source part
 * so that later scoring and validation steps can apply context-aware evidence.
 */

import type { ClassifiedOcrLine } from "./classifyOcrLines";
import {
  matchCourseHeader,
  matchTimeRange,
  isStudyModeOnly,
  matchCourseCode,
} from "./fieldPatterns";

export type CourseFieldName =
  | "courseCode"
  | "courseTitle"
  | "classType"
  | "startTime"
  | "endTime"
  | "venue";

export type CandidateSourcePart =
  | "complete-line"
  | "header-before-separator"
  | "header-after-separator"
  | "time-start"
  | "time-end";

export interface RawFieldCandidate {
  field: CourseFieldName;
  value: string;
  sourceLineIndexes: number[];
  sourcePart: CandidateSourcePart;
  /** Human-readable notes for the scoring step */
  extractionNotes: string[];
}

// ─── Course Header ────────────────────────────────────────────────────────────

/**
 * Splits a course-header line into a courseCode candidate and a venue candidate.
 * Both come from the same source line but from different parts.
 */
export function extractCourseHeaderParts(
  line: ClassifiedOcrLine
): RawFieldCandidate[] {
  const header = matchCourseHeader(line.normalizedText);
  if (!header) return [];

  const results: RawFieldCandidate[] = [
    {
      field: "courseCode",
      value: header.courseCodePart,
      sourceLineIndexes: [line.index],
      sourcePart: "header-before-separator",
      extractionNotes: [
        "Extracted from course header (before separator)",
        `Full header: "${line.normalizedText}"`,
      ],
    },
    {
      field: "venue",
      value: header.venuePart,
      sourceLineIndexes: [line.index],
      sourcePart: "header-after-separator",
      extractionNotes: [
        "Extracted from course header (after separator)",
        `Full header: "${line.normalizedText}"`,
      ],
    },
  ];

  return results;
}

// ─── Class Description ────────────────────────────────────────────────────────

/**
 * Extracts the entire class-description line as a classType candidate.
 */
export function extractClassDescription(
  line: ClassifiedOcrLine
): RawFieldCandidate | null {
  if (line.role !== "class-description") return null;
  if (isStudyModeOnly(line.normalizedText)) return null; // standalone "FT" etc.

  return {
    field: "classType",
    value: line.normalizedText,
    sourceLineIndexes: [line.index],
    sourcePart: "complete-line",
    extractionNotes: ["Extracted from class-description line"],
  };
}

// ─── Time Range ───────────────────────────────────────────────────────────────

/**
 * Extracts start-time and end-time candidates from a time-range line.
 */
export function extractTimeRange(
  line: ClassifiedOcrLine
): RawFieldCandidate[] {
  const times = matchTimeRange(line.normalizedText);
  if (!times) return [];

  return [
    {
      field: "startTime",
      value: times.startTime,
      sourceLineIndexes: [line.index],
      sourcePart: "time-start",
      extractionNotes: ["Extracted from time-range line"],
    },
    {
      field: "endTime",
      value: times.endTime,
      sourceLineIndexes: [line.index],
      sourcePart: "time-end",
      extractionNotes: ["Extracted from time-range line"],
    },
  ];
}

// ─── Course Title ─────────────────────────────────────────────────────────────

/**
 * Attempts to extract a course-title candidate from a classified line.
 *
 * Valid sources:
 *   - Lines with role "course-title"
 *   - Multi-word alphabetic "unknown" lines that appear between
 *     the course-header and the first class-description line
 *
 * Must NOT use:
 *   - course-header lines
 *   - class-description lines
 *   - time-range lines
 *   - venue lines
 *   - study-mode-only lines
 */
export function extractCourseTitleCandidate(
  line: ClassifiedOcrLine,
  allLines: ClassifiedOcrLine[],
  headerLineIndex: number
): RawFieldCandidate | null {
  // Only consider lines after the course header
  if (line.index <= headerLineIndex) return null;

  // Only from course-title or unknown roles
  if (line.role !== "course-title" && line.role !== "unknown") return null;

  // Skip study-mode-only
  if (isStudyModeOnly(line.normalizedText)) return null;

  // Must appear before the first class-description line
  const firstDescriptionIndex = allLines.find(
    (l) => l.role === "class-description" && l.index > headerLineIndex
  )?.index;

  if (
    firstDescriptionIndex !== undefined &&
    line.index >= firstDescriptionIndex
  ) {
    return null;
  }

  // Must have multiple alphabetic words
  const words = line.normalizedText.split(/\s+/);
  const alphaWords = words.filter((w) => /^[A-Za-z]/.test(w));
  if (alphaWords.length < 2) return null;

  // Must not look like a course code
  const code = matchCourseCode(line.normalizedText);
  if (code && code === line.normalizedText.trim().toUpperCase()) return null;

  return {
    field: "courseTitle",
    value: line.normalizedText,
    sourceLineIndexes: [line.index],
    sourcePart: "complete-line",
    extractionNotes: [
      "Extracted as course-title candidate",
      `Role: ${line.role}`,
      `Position: after header (index ${headerLineIndex}), before class description`,
    ],
  };
}

// ─── Standalone Venue ─────────────────────────────────────────────────────────

/**
 * Extracts a venue candidate from a standalone venue line
 * (i.e. a line whose role is "venue", NOT a course-header line).
 */
export function extractVenueCandidate(
  line: ClassifiedOcrLine
): RawFieldCandidate | null {
  if (line.role !== "venue") return null;

  return {
    field: "venue",
    value: line.normalizedText,
    sourceLineIndexes: [line.index],
    sourcePart: "complete-line",
    extractionNotes: ["Extracted from standalone venue line"],
  };
}

// ─── Orchestrator ─────────────────────────────────────────────────────────────

/**
 * Produces all raw field candidates from a list of classified lines.
 *
 * Processing order preserves line order.
 * A single line may produce candidates for multiple fields
 * only through explicit part extraction (header → code + venue; time → start + end).
 */
export function extractAllCandidates(
  classifiedLines: ClassifiedOcrLine[]
): RawFieldCandidate[] {
  const candidates: RawFieldCandidate[] = [];

  // Find the first course-header line index (needed for title extraction)
  const headerLine = classifiedLines.find((l) => l.role === "course-header");
  const headerLineIndex = headerLine?.index ?? -1;

  for (const line of classifiedLines) {
    switch (line.role) {
      case "course-header": {
        const parts = extractCourseHeaderParts(line);
        candidates.push(...parts);
        break;
      }
      case "class-description": {
        const ct = extractClassDescription(line);
        if (ct) candidates.push(ct);
        break;
      }
      case "time-range": {
        const times = extractTimeRange(line);
        candidates.push(...times);
        break;
      }
      case "venue": {
        const v = extractVenueCandidate(line);
        if (v) candidates.push(v);
        break;
      }
      case "course-title":
      case "unknown": {
        const title = extractCourseTitleCandidate(
          line,
          classifiedLines,
          headerLineIndex
        );
        if (title) candidates.push(title);
        break;
      }
    }
  }

  // Fallback: if no course header was found, scan for a bare course code
  const hasCodeCandidate = candidates.some((c) => c.field === "courseCode");
  if (!hasCodeCandidate) {
    for (const line of classifiedLines) {
      const code = matchCourseCode(line.normalizedText);
      if (code) {
        candidates.push({
          field: "courseCode",
          value: code,
          sourceLineIndexes: [line.index],
          sourcePart: "complete-line",
          extractionNotes: ["Fallback: bare course code extracted from line"],
        });
        break; // take first only
      }
    }
  }

  return candidates;
}
