/**
 * parseOcrResult.ts
 *
 * Pipeline:
 *   Raw OCR text
 *   → normalizeOcrLines
 *   → classifyOcrLines
 *   → extractAllCandidates
 *   → scoreCandidates
 *   → validateParsedClass
 *   → ParsedClassInformation
 *
 * This file also owns the ParsedField and ParsedClassInformation types
 * because they are tightly coupled to the parser output.
 *
 * The legacy ParsedClassFields interface (EditableFieldState-based) is
 * preserved for backward compatibility with useClassOcr.ts.
 */

import type { NormalizedOcrLine } from "./normalizeOcrText";
import type { ClassifiedOcrLine } from "./classifyOcrLines";
import type { ScoredCandidate } from "./scoreFieldCandidates";
import type { CourseFieldName } from "./extractFieldCandidates";
import type { EditableFieldState } from "@/src/types";
import { normalizeOcrLines } from "./normalizeOcrText";
import { classifyOcrLines } from "./classifyOcrLines";
import { extractAllCandidates } from "./extractFieldCandidates";
import { scoreCandidates, FIELD_THRESHOLDS } from "./scoreFieldCandidates";
import { validateParsedClass } from "./validateParsedClass";

// ─── Rich parsed types ────────────────────────────────────────────────────────

export interface ParsedField {
  value: string;
  confidence: number;
  sourceLineIndexes: number[];
  reasons: string[];
  warning?: string;
}

export interface ParsedClassInformation {
  courseCode: ParsedField;
  courseTitle: ParsedField;
  classType: ParsedField;
  startTime: ParsedField;
  endTime: ParsedField;
  venue: ParsedField;
  rawText: string;
  normalizedLines: NormalizedOcrLine[];
  classifiedLines: ClassifiedOcrLine[];
  allCandidates: ScoredCandidate[];
  warnings: string[];
}

// ─── Legacy type for useClassOcr compatibility ────────────────────────────────

export interface ParsedClassFields {
  courseCode: EditableFieldState;
  courseTitle: EditableFieldState;
  classType: EditableFieldState;
  startTime: EditableFieldState;
  endTime: EditableFieldState;
  venue: EditableFieldState;
  /** Attached diagnostics for dev tools (optional) */
  _diagnostics?: ParsedClassInformation;
}

function makeOcrField(value: string): EditableFieldState {
  return { value: value.trim(), source: "ocr", dirty: false };
}

function emptyParsedField(): ParsedField {
  return {
    value: "",
    confidence: 0,
    sourceLineIndexes: [],
    reasons: ["No qualifying candidate found"],
  };
}

function toParsedField(
  candidate: ScoredCandidate | undefined,
  field: CourseFieldName
): ParsedField {
  if (!candidate) {
    return {
      ...emptyParsedField(),
      warning: `No candidate met the threshold (${FIELD_THRESHOLDS[field]}) for ${field}`,
    };
  }
  return {
    value: candidate.value,
    confidence: candidate.finalScore,
    sourceLineIndexes: candidate.sourceLineIndexes,
    reasons: candidate.reasons,
    warning:
      candidate.warnings.length > 0 ? candidate.warnings.join("; ") : undefined,
  };
}

// ─── Main public API ──────────────────────────────────────────────────────────

/**
 * Full pipeline: raw OCR text → ParsedClassInformation (rich diagnostics).
 */
export function parseOcrResultFull(rawText: string): ParsedClassInformation {
  // Step 1: Normalise
  const normalizedLines = normalizeOcrLines(rawText);

  // Step 2: Classify
  const classifiedLines = classifyOcrLines(normalizedLines);

  // Step 3: Extract candidates
  const rawCandidates = extractAllCandidates(classifiedLines);

  // Step 4: Score
  const { selected, all } = scoreCandidates(rawCandidates, classifiedLines);

  // Step 5: Assemble
  const parsed: ParsedClassInformation = {
    courseCode: toParsedField(selected.courseCode, "courseCode"),
    courseTitle: toParsedField(selected.courseTitle, "courseTitle"),
    classType: toParsedField(selected.classType, "classType"),
    startTime: toParsedField(selected.startTime, "startTime"),
    endTime: toParsedField(selected.endTime, "endTime"),
    venue: toParsedField(selected.venue, "venue"),
    rawText,
    normalizedLines,
    classifiedLines,
    allCandidates: all,
    warnings: [],
  };

  // Step 6: Validate
  const validationWarnings = validateParsedClass(parsed);
  parsed.warnings.push(...validationWarnings);

  return parsed;
}

/**
 * Convenience wrapper: returns the legacy ParsedClassFields shape
 * that useClassOcr.ts already depends on.
 * Attaches diagnostics as _diagnostics for optional dev use.
 */
export function parseOcrResult(rawText: string): ParsedClassFields {
  const full = parseOcrResultFull(rawText);
  return {
    courseCode: makeOcrField(full.courseCode.value),
    courseTitle: makeOcrField(full.courseTitle.value),
    classType: makeOcrField(full.classType.value),
    startTime: makeOcrField(full.startTime.value),
    endTime: makeOcrField(full.endTime.value),
    venue: makeOcrField(full.venue.value),
    _diagnostics: full,
  };
}
