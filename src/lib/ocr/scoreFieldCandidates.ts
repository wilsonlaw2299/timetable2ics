/**
 * scoreFieldCandidates.ts
 *
 * Scores each raw field candidate and selects the best one per field.
 *
 * All weights are declared in SCORING_WEIGHTS.
 * finalScore = clamp(positiveScore - negativeScore, 0, 1)
 */

import type { ClassifiedOcrLine } from "./classifyOcrLines";
import type {
  RawFieldCandidate,
  CourseFieldName,
  CandidateSourcePart,
} from "./extractFieldCandidates";
import {
  matchCourseCode,
  matchTimeRange,
  isShortVenueCode,
  containsVenueKeyword,
  looksLikeClassDescription,
  matchCourseHeader,
} from "./fieldPatterns";

// ─── Weights ──────────────────────────────────────────────────────────────────

export const SCORING_WEIGHTS = {
  courseCode: {
    positive: {
      exactPattern: 0.75,
      beforeHeaderSeparator: 0.20,
      nearBeginning: 0.05,
    },
    negative: {
      isTimeRange: 1.00,
      isVenueOnly: 0.80,
      isClassTypeOnly: 0.80,
    },
  },
  courseTitle: {
    positive: {
      separateLine: 0.45,
      multipleAlphaWords: 0.20,
      betweenHeaderAndDescription: 0.15,
      noOtherStructuredField: 0.10,
      additionalWordBonus: 0.10,
    },
    negative: {
      isCourseHeader: 1.00,
      isCourseCode: 1.00,
      isTimeRange: 1.00,
      isClassType: 0.80,
      isVenue: 0.80,
      equalsFullHeader: 1.00,
    },
  },
  classType: {
    positive: {
      knownKeyword: 0.60,
      studyModeToken: 0.20,
      completeDescriptionRole: 0.20,
    },
    negative: {
      isTimeRange: 1.00,
      isCourseHeader: 1.00,
      isVenueCandidate: 0.80,
      isCourseCode: 1.00,
    },
  },
  startTime: {
    positive: {
      extractedFromTimeRange: 0.95,
      validTimeFormat: 0.05,
    },
    negative: {
      notFromTimeRange: 1.00,
    },
  },
  endTime: {
    positive: {
      extractedFromTimeRange: 0.95,
      validTimeFormat: 0.05,
    },
    negative: {
      notFromTimeRange: 1.00,
    },
  },
  venue: {
    positive: {
      afterHeaderSeparator: 0.60,
      shortVenueCode: 0.20,
      sourceIsHeader: 0.05,
      venueKeyword: 0.50,
      buildingOrRoomStructure: 0.25,
      /** Bonus for a separate-line venue with a venue keyword */
      separateLineWithKeyword: 0.30,
      /** Bonus when the candidate has multiple distinct alphabetic words */
      multipleAlphaWords: 0.15,
    },
    negative: {
      isTimeRange: 1.00,
      completeHeaderNoExtraction: 1.00,
      completeClassTypeLine: 0.80,
      isCourseCode: 1.00,
      isCourseTitle: 0.80,
      /** Penalise a header-suffix that is a single alphabetic character (e.g. "H") */
      singleCharHeaderSuffix: 0.45,
    },
  },
} as const;

// ─── Field Thresholds ─────────────────────────────────────────────────────────

export const FIELD_THRESHOLDS: Record<string, number> = {
  courseCode: 0.70,
  courseTitle: 0.60,
  classType: 0.65,
  startTime: 0.85,
  endTime: 0.85,
  venue: 0.70,
};

// ─── Scored Candidate ─────────────────────────────────────────────────────────

export interface ScoredCandidate extends RawFieldCandidate {
  positiveScore: number;
  negativeScore: number;
  finalScore: number;
  reasons: string[];
  warnings: string[];
}

function clamp(v: number): number {
  return Math.max(0, Math.min(1, v));
}

// ─── Negative evidence helpers ────────────────────────────────────────────────

function cannotBeCourseCode(value: string): boolean {
  return matchTimeRange(value) !== null;
}

function cannotBeCourseTitle(
  value: string,
  sourcePart: CandidateSourcePart,
  headerText: string | null
): boolean {
  if (matchTimeRange(value) !== null) return true;
  if (matchCourseHeader(value) !== null) return true;
  if (sourcePart === "header-before-separator") return true;
  if (sourcePart === "header-after-separator") return true;
  if (headerText !== null && value.toUpperCase() === headerText.toUpperCase()) return true;
  const code = matchCourseCode(value);
  if (code && code.toUpperCase() === value.trim().toUpperCase()) return true;
  return false;
}

function cannotBeClassType(
  value: string,
  sourcePart: CandidateSourcePart
): boolean {
  if (matchTimeRange(value) !== null) return true;
  if (matchCourseHeader(value) !== null) return true;
  if (sourcePart === "header-after-separator") return true;
  return false;
}

function cannotBeVenue(
  value: string,
  sourcePart: CandidateSourcePart
): boolean {
  if (matchTimeRange(value) !== null) return true;
  // Never reject header-after-separator as venue
  if (sourcePart === "header-after-separator") return false;
  // Complete course header used without extraction
  if (matchCourseHeader(value) !== null) return true;
  return false;
}

function cannotBeTime(
  sourcePart: CandidateSourcePart
): boolean {
  return sourcePart !== "time-start" && sourcePart !== "time-end";
}

// ─── Scorers ──────────────────────────────────────────────────────────────────

function scoreCourseCode(
  candidate: RawFieldCandidate,
  allLines: ClassifiedOcrLine[]
): ScoredCandidate {
  const reasons: string[] = [...candidate.extractionNotes];
  const warnings: string[] = [];
  let pos = 0;
  let neg = 0;

  // Hard negative
  if (cannotBeCourseCode(candidate.value)) {
    neg += SCORING_WEIGHTS.courseCode.negative.isTimeRange;
    reasons.push("NEGATIVE: value is a time range");
  } else {
    // Positive: exact pattern
    const code = matchCourseCode(candidate.value);
    if (code) {
      pos += SCORING_WEIGHTS.courseCode.positive.exactPattern;
      reasons.push("POSITIVE: matches course code pattern");
    }

    // Positive: before header separator
    if (candidate.sourcePart === "header-before-separator") {
      pos += SCORING_WEIGHTS.courseCode.positive.beforeHeaderSeparator;
      reasons.push("POSITIVE: positioned before course header separator");
    }

    // Positive: near beginning (first two lines)
    const minLineIndex = Math.min(...candidate.sourceLineIndexes);
    if (minLineIndex <= 1) {
      pos += SCORING_WEIGHTS.courseCode.positive.nearBeginning;
      reasons.push("POSITIVE: appears near beginning of OCR text");
    }

    // Negative: venue-only evidence
    const isVenueOnly = isShortVenueCode(candidate.value) && !code;
    if (isVenueOnly) {
      neg += SCORING_WEIGHTS.courseCode.negative.isVenueOnly;
      reasons.push("NEGATIVE: value matches only venue pattern, not course code");
    }

    // Negative: class-type-only
    if (
      looksLikeClassDescription(candidate.value) &&
      !code
    ) {
      neg += SCORING_WEIGHTS.courseCode.negative.isClassTypeOnly;
      reasons.push("NEGATIVE: value looks like a class description");
    }
  }

  const finalScore = clamp(pos - neg);
  if (finalScore < FIELD_THRESHOLDS.courseCode) {
    warnings.push(
      `Course code candidate "${candidate.value}" below threshold (score ${finalScore.toFixed(2)} < ${FIELD_THRESHOLDS.courseCode})`
    );
  }

  return { ...candidate, positiveScore: pos, negativeScore: neg, finalScore, reasons, warnings };
}

function scoreCourseTitle(
  candidate: RawFieldCandidate,
  allLines: ClassifiedOcrLine[],
  headerText: string | null
): ScoredCandidate {
  const reasons: string[] = [...candidate.extractionNotes];
  const warnings: string[] = [];
  let pos = 0;
  let neg = 0;

  if (cannotBeCourseTitle(candidate.value, candidate.sourcePart, headerText)) {
    neg += SCORING_WEIGHTS.courseTitle.negative.isCourseHeader;
    reasons.push("NEGATIVE: value is or equals a course header / code / time range");
  } else {
    // Positive: separate line
    pos += SCORING_WEIGHTS.courseTitle.positive.separateLine;
    reasons.push("POSITIVE: exists on a separate line");

    // Positive: multiple alphabetic words
    const alphaWords = candidate.value.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w));
    if (alphaWords.length >= 2) {
      pos += SCORING_WEIGHTS.courseTitle.positive.multipleAlphaWords;
      reasons.push(`POSITIVE: ${alphaWords.length} alphabetic words`);
    }
    if (alphaWords.length >= 4) {
      pos += SCORING_WEIGHTS.courseTitle.positive.additionalWordBonus;
      reasons.push("POSITIVE: additional word count bonus");
    }

    // Positive: between header and description
    const headerLine = allLines.find((l) => l.role === "course-header");
    const descLine = allLines.find(
      (l) =>
        l.role === "class-description" &&
        (headerLine ? l.index > headerLine.index : true)
    );
    const myIndex = candidate.sourceLineIndexes[0] ?? 0;
    if (
      headerLine &&
      descLine &&
      myIndex > headerLine.index &&
      myIndex < descLine.index
    ) {
      pos += SCORING_WEIGHTS.courseTitle.positive.betweenHeaderAndDescription;
      reasons.push("POSITIVE: appears between course header and class description");
    }

    // Negative: if it also matches class type
    if (looksLikeClassDescription(candidate.value)) {
      neg += SCORING_WEIGHTS.courseTitle.negative.isClassType;
      reasons.push("NEGATIVE: also matches class-type pattern");
    }

    // Negative: if it matches venue
    if (isShortVenueCode(candidate.value) || containsVenueKeyword(candidate.value)) {
      neg += SCORING_WEIGHTS.courseTitle.negative.isVenue;
      reasons.push("NEGATIVE: also matches venue pattern");
    }
  }

  const finalScore = clamp(pos - neg);
  if (finalScore < FIELD_THRESHOLDS.courseTitle) {
    warnings.push(
      `Course title candidate "${candidate.value}" below threshold (score ${finalScore.toFixed(2)} < ${FIELD_THRESHOLDS.courseTitle})`
    );
  }

  return { ...candidate, positiveScore: pos, negativeScore: neg, finalScore, reasons, warnings };
}

function scoreClassType(candidate: RawFieldCandidate): ScoredCandidate {
  const reasons: string[] = [...candidate.extractionNotes];
  const warnings: string[] = [];
  let pos = 0;
  let neg = 0;

  if (cannotBeClassType(candidate.value, candidate.sourcePart)) {
    neg += SCORING_WEIGHTS.classType.negative.isTimeRange;
    reasons.push("NEGATIVE: value is a time range or course header");
  } else {
    // Positive: known keyword
    if (looksLikeClassDescription(candidate.value)) {
      pos += SCORING_WEIGHTS.classType.positive.knownKeyword;
      reasons.push("POSITIVE: contains known class-type keyword");
    }

    // Positive: study mode prefix
    if (/^(FT|PT|DL|ONLINE|HYBRID)\b/i.test(candidate.value)) {
      pos += SCORING_WEIGHTS.classType.positive.studyModeToken;
      reasons.push("POSITIVE: has study-mode prefix");
    }

    // Positive: came from a class-description line
    if (candidate.sourcePart === "complete-line") {
      pos += SCORING_WEIGHTS.classType.positive.completeDescriptionRole;
      reasons.push("POSITIVE: extracted from complete class-description line");
    }

    // Negative: looks like venue
    if (
      candidate.sourcePart === "header-after-separator" ||
      isShortVenueCode(candidate.value)
    ) {
      neg += SCORING_WEIGHTS.classType.negative.isVenueCandidate;
      reasons.push("NEGATIVE: value appears to be a venue code");
    }

    // Negative: course code
    const code = matchCourseCode(candidate.value);
    if (code && code.toUpperCase() === candidate.value.trim().toUpperCase()) {
      neg += SCORING_WEIGHTS.classType.negative.isCourseCode;
      reasons.push("NEGATIVE: value is a course code");
    }
  }

  const finalScore = clamp(pos - neg);
  if (finalScore < FIELD_THRESHOLDS.classType) {
    warnings.push(
      `Class type candidate "${candidate.value}" below threshold (score ${finalScore.toFixed(2)} < ${FIELD_THRESHOLDS.classType})`
    );
  }

  return { ...candidate, positiveScore: pos, negativeScore: neg, finalScore, reasons, warnings };
}

function scoreTime(
  candidate: RawFieldCandidate,
  field: "startTime" | "endTime"
): ScoredCandidate {
  const reasons: string[] = [...candidate.extractionNotes];
  const warnings: string[] = [];
  let pos = 0;
  let neg = 0;

  const weights = SCORING_WEIGHTS[field];

  if (cannotBeTime(candidate.sourcePart)) {
    neg += weights.negative.notFromTimeRange;
    reasons.push("NEGATIVE: not extracted from a time-range line");
  } else {
    pos += weights.positive.extractedFromTimeRange;
    reasons.push("POSITIVE: extracted from validated time-range line");
    pos += weights.positive.validTimeFormat;
    reasons.push("POSITIVE: valid time format");
  }

  const finalScore = clamp(pos - neg);
  if (finalScore < FIELD_THRESHOLDS[field]) {
    warnings.push(
      `${field} candidate "${candidate.value}" below threshold (score ${finalScore.toFixed(2)} < ${FIELD_THRESHOLDS[field]})`
    );
  }

  return { ...candidate, positiveScore: pos, negativeScore: neg, finalScore, reasons, warnings };
}

function scoreVenue(
  candidate: RawFieldCandidate
): ScoredCandidate {
  const reasons: string[] = [...candidate.extractionNotes];
  const warnings: string[] = [];
  let pos = 0;
  let neg = 0;

  if (cannotBeVenue(candidate.value, candidate.sourcePart)) {
    neg += SCORING_WEIGHTS.venue.negative.isTimeRange;
    reasons.push("NEGATIVE: value is a time range or complete course header");
  } else {
    const isSingleAlphaChar = /^[A-Za-z]$/.test(candidate.value.trim());

    // Positive: after header separator — strongest signal
    if (candidate.sourcePart === "header-after-separator") {
      pos += SCORING_WEIGHTS.venue.positive.afterHeaderSeparator;
      reasons.push("POSITIVE: appears after course header separator");
      pos += SCORING_WEIGHTS.venue.positive.sourceIsHeader;
      reasons.push("POSITIVE: extracted from course header line");

      // Negative: single alphabetic character in header suffix (e.g. "H") — very weak venue
      if (isSingleAlphaChar) {
        neg += SCORING_WEIGHTS.venue.negative.singleCharHeaderSuffix;
        reasons.push("NEGATIVE: single-character header suffix is too ambiguous to be a venue");
      }
    }

    // Positive: short venue code
    if (isShortVenueCode(candidate.value)) {
      pos += SCORING_WEIGHTS.venue.positive.shortVenueCode;
      reasons.push("POSITIVE: matches short venue code pattern");
    }

    // Positive: venue keyword
    if (containsVenueKeyword(candidate.value)) {
      pos += SCORING_WEIGHTS.venue.positive.venueKeyword;
      reasons.push("POSITIVE: contains venue keyword");

      // Extra bonus when the keyword appears on a dedicated venue line (not header suffix)
      if (candidate.sourcePart === "complete-line") {
        pos += SCORING_WEIGHTS.venue.positive.separateLineWithKeyword;
        reasons.push("POSITIVE: venue keyword on a separate standalone line");
      }
    }

    // Positive: multiple distinct alphabetic words (e.g. "Lingnan Stadium", "Lau Ming Wai")
    const alphaWords = candidate.value.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w));
    if (alphaWords.length >= 2) {
      pos += SCORING_WEIGHTS.venue.positive.multipleAlphaWords;
      reasons.push(`POSITIVE: ${alphaWords.length} alphabetic words (likely proper venue name)`);
    }

    // Positive: building/room structure (multi-word with number)
    if (/\d/.test(candidate.value) && candidate.value.split(/\s+/).length > 1) {
      pos += SCORING_WEIGHTS.venue.positive.buildingOrRoomStructure;
      reasons.push("POSITIVE: multi-word value containing number (building/room structure)");
    }

    // Negative: complete class-type line
    if (
      candidate.sourcePart === "complete-line" &&
      looksLikeClassDescription(candidate.value)
    ) {
      neg += SCORING_WEIGHTS.venue.negative.completeClassTypeLine;
      reasons.push("NEGATIVE: value is a complete class-type line");
    }

    // Negative: course code
    const code = matchCourseCode(candidate.value);
    if (code && code.toUpperCase() === candidate.value.trim().toUpperCase()) {
      neg += SCORING_WEIGHTS.venue.negative.isCourseCode;
      reasons.push("NEGATIVE: value is a course code");
    }
  }

  const finalScore = clamp(pos - neg);
  if (finalScore < FIELD_THRESHOLDS.venue) {
    warnings.push(
      `Venue candidate "${candidate.value}" below threshold (score ${finalScore.toFixed(2)} < ${FIELD_THRESHOLDS.venue})`
    );
  }

  return { ...candidate, positiveScore: pos, negativeScore: neg, finalScore, reasons, warnings };
}

// ─── Main scorer ──────────────────────────────────────────────────────────────

/**
 * Score all raw candidates and select the best one per field.
 *
 * Returns both the selected candidates and all scored candidates
 * (for diagnostics).
 */
export function scoreCandidates(
  candidates: RawFieldCandidate[],
  classifiedLines: ClassifiedOcrLine[]
): {
  selected: Partial<Record<CourseFieldName, ScoredCandidate>>;
  all: ScoredCandidate[];
} {
  // Find header text for negative-evidence checks
  const headerLine = classifiedLines.find((l) => l.role === "course-header");
  const headerText = headerLine?.normalizedText ?? null;

  const scored: ScoredCandidate[] = candidates.map((c) => {
    switch (c.field) {
      case "courseCode":
        return scoreCourseCode(c, classifiedLines);
      case "courseTitle":
        return scoreCourseTitle(c, classifiedLines, headerText);
      case "classType":
        return scoreClassType(c);
      case "startTime":
        return scoreTime(c, "startTime");
      case "endTime":
        return scoreTime(c, "endTime");
      case "venue":
        return scoreVenue(c);
      default:
        return { ...c, positiveScore: 0, negativeScore: 0, finalScore: 0, reasons: [], warnings: [] };
    }
  });

  // Select best candidate per field
  const selected: Partial<Record<CourseFieldName, ScoredCandidate>> = {};
  const fields: CourseFieldName[] = [
    "courseCode",
    "courseTitle",
    "classType",
    "startTime",
    "endTime",
    "venue",
  ];

  for (const field of fields) {
    const fieldCandidates = scored.filter((c) => c.field === field);
    if (fieldCandidates.length === 0) continue;

    const best = fieldCandidates.reduce((a, b) =>
      b.finalScore > a.finalScore ? b : a
    );

    if (best.finalScore >= FIELD_THRESHOLDS[field]) {
      selected[field] = best;
    }
  }

  return { selected, all: scored };
}
