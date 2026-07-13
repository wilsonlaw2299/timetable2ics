/**
 * fieldPatterns.ts
 *
 * Central repository for all parser regular expressions.
 * Do NOT scatter regex patterns throughout other files.
 */

// ─── Course Code ─────────────────────────────────────────────────────────────

/**
 * Ordered list of course-code patterns (most specific first).
 *
 * Examples matched:
 *   STAT 2003AEF  ENGG 2020  COMP2011  MATH 1013  ELTU1001
 *
 * NOTE: These patterns are intentionally case-sensitive (no /i flag)
 * so that mixed-case words like "Park" are not matched as course prefixes.
 */
export const COURSE_CODE_PATTERNS: RegExp[] = [
  // With optional space between letters and digits, with optional suffix letters
  /\b([A-Z]{2,8}\s+\d{3,5}[A-Z]*)\b/,
  // No space variant
  /\b([A-Z]{2,8}\d{3,5}[A-Z]*)\b/,
];

/**
 * Returns the first course-code match in `text`, or null.
 * Normalises the match to uppercase with a single space between
 * the letter prefix and the digit part.
 */
export function matchCourseCode(text: string): string | null {
  for (const pattern of COURSE_CODE_PATTERNS) {
    // Use the pattern source directly (already case-sensitive)
    const m = new RegExp(pattern.source).exec(text);
    if (m) {
      // Normalise: uppercase, collapse internal whitespace
      return m[1].replace(/\s+/g, " ").toUpperCase().trim();
    }
  }
  return null;
}

// ─── Course Header ────────────────────────────────────────────────────────────

/**
 * Matches a full course header line:
 *   STAT 2003AEF - L01
 *   ENGG 2020 - LT7
 *   COMP2011 - R301
 *   MATH 1013 - 608
 *
 * Capture groups:
 *   [1] course-code part (before separator)
 *   [2] venue part       (after separator)
 *
 * Case-sensitive: the letter prefix must be ALL-CAPS to avoid
 * matching mixed-case words (e.g. "Yasumoto Academic Park 607").
 */
export const COURSE_HEADER_PATTERN =
  /^([A-Z]{2,8}\s*\d{3,5}[A-Z]*)\s*[-\u2013\u2014]\s*(.+)$/;

export interface CourseHeaderParts {
  courseCodePart: string;
  venuePart: string;
}

/**
 * Attempts to split a normalised line as a course header.
 * Returns null when the line does not match.
 */
export function matchCourseHeader(text: string): CourseHeaderParts | null {
  const m = COURSE_HEADER_PATTERN.exec(text.trim());
  if (!m) return null;
  return {
    courseCodePart: m[1].replace(/\s+/g, " ").toUpperCase().trim(),
    venuePart: m[2].trim(),
  };
}

// ─── Class Type ───────────────────────────────────────────────────────────────

/** Known study-mode prefixes (FT, PT, DL, ONLINE, HYBRID) */
const STUDY_MODE_TOKENS = ["FT", "PT", "DL", "ONLINE", "HYBRID"];

/** Known class-type keywords */
const CLASS_TYPE_KEYWORDS = [
  "LECTURE",
  "TUTORIAL",
  "LABORATORY",
  "LAB",
  "SEMINAR",
  "WORKSHOP",
  "CLASSWORK",
  "ASSEMBLY",
  "PRACTICAL",
  "PROJECT",
  "DEMONSTRATION",
  "INTERACTIVE",
  "ONLINE",
  "HYBRID",
];

const STUDY_MODE_RE = new RegExp(
  `^(${STUDY_MODE_TOKENS.join("|")})\\b`,
  "i"
);

const CLASS_TYPE_KEYWORD_RE = new RegExp(
  `\\b(${CLASS_TYPE_KEYWORDS.join("|")})\\b`,
  "i"
);

/**
 * Returns true when the line looks like a class description
 * (study-mode prefix or known class-type keyword anywhere in the line).
 */
export function looksLikeClassDescription(text: string): boolean {
  return STUDY_MODE_RE.test(text) || CLASS_TYPE_KEYWORD_RE.test(text);
}

/**
 * Returns true when the text is ONLY a study-mode token (no class-type keyword).
 * e.g. "FT" alone is not a useful class type.
 */
export function isStudyModeOnly(text: string): boolean {
  const upper = text.trim().toUpperCase();
  return (
    STUDY_MODE_TOKENS.includes(upper) && !CLASS_TYPE_KEYWORD_RE.test(upper)
  );
}

// ─── Time Range ───────────────────────────────────────────────────────────────

/**
 * Matches a time range anywhere within a line (no ^ / $ anchors).
 *
 * Supported formats (may appear with surrounding OCR noise):
 *   09:00 - 10:50
 *   9:00 - 10:50
 *   09:00–10:50          (en dash)
 *   09:00—10:50          (em dash)
 *   9:30 AM - 11:15 AM
 *   14:00 - 15:50
 *   2:00 PM - 3:50 PM
 *
 * No ^ / $ anchors: noise characters produced by grid lines (e.g. "i",
 * "{", "TT", "H") before or after the time tokens are ignored.
 *
 * Capture groups:
 *   [1] start time (full token including optional AM/PM)
 *   [2] end time   (full token including optional AM/PM)
 */
export const TIME_RANGE_PATTERN =
  /(\d{1,2}:\d{2}(?:\s*[AaPp][Mm])?)\s*[-\u2013\u2014]\s*(\d{1,2}:\d{2}(?:\s*[AaPp][Mm])?)/;

export interface TimeRangeParts {
  startTime: string;
  endTime: string;
}

/**
 * Extracts the first time range found anywhere in `text`.
 *
 * Noise characters before or after the time tokens (grid-line artifacts
 * such as "i", "{", "TT", "H") are ignored — the function returns only
 * the clean start and end time tokens.
 *
 * Returns null when no time range is present.
 */
export function matchTimeRange(text: string): TimeRangeParts | null {
  const m = TIME_RANGE_PATTERN.exec(text.trim());
  if (!m) return null;
  return {
    startTime: m[1].trim(),
    endTime: m[2].trim(),
  };
}

// ─── Venue ────────────────────────────────────────────────────────────────────

/**
 * Short venue code patterns:
 *   L01  L02  L10  LT1  LT7  R301  608  702
 */
export const SHORT_VENUE_PATTERNS: RegExp[] = [
  /^[A-Z]{1,3}\d{1,4}$/i, // L01, LT7, R301
  /^\d{2,4}$/,             // 608, 702
];

/**
 * Keywords that appear in verbose venue names.
 */
const VENUE_KEYWORDS = [
  "ROOM",
  "RM",
  "LAB",
  "LABORATORY",
  "LECTURE",
  "THEATRE",
  "THEATER",
  "HALL",
  "BUILDING",
  "BLDG",
  "PARK",
  "ACADEMIC",
  "STADIUM",
  "GYMNASIUM",
  "GYM",
  "COURT",
  "AUDITORIUM",
  "CAMPUS",
  "LIBRARY",
  "CENTRE",
  "CENTER",
  "COMPLEX",
  "SPORTS",
];

const VENUE_KEYWORD_RE = new RegExp(
  `\\b(${VENUE_KEYWORDS.join("|")})\\b`,
  "i"
);

/**
 * Returns true when `text` matches a short venue code pattern.
 */
export function isShortVenueCode(text: string): boolean {
  const t = text.trim();
  return SHORT_VENUE_PATTERNS.some((p) => p.test(t));
}

/**
 * Returns true when `text` contains a venue-related keyword.
 */
export function containsVenueKeyword(text: string): boolean {
  return VENUE_KEYWORD_RE.test(text);
}

/**
 * Returns a loose venue pattern match anywhere in a line,
 * used when scanning non-header lines for a separate venue line.
 */
export function matchVenueInLine(text: string): string | null {
  const t = text.trim();
  // Short code: whole line
  if (isShortVenueCode(t)) return t;
  // Venue keyword anywhere in line: use entire line as venue
  if (containsVenueKeyword(t)) return t;
  return null;
}
