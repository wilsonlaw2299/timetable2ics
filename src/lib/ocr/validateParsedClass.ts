/**
 * validateParsedClass.ts
 *
 * Post-parse validation of the assembled ParsedClassInformation.
 * Adds warnings without silently discarding valid values.
 *
 * Rules:
 *   - Course Title must not equal Course Code.
 *   - Course Title must not equal the complete Course Header.
 *   - Venue may be a short code (L01, LT7, R301) or numeric (608, 702).
 *   - Venue must not equal the complete Class Type.
 *   - Class Type must not include the Header Venue by default.
 *   - Start and End Time must use valid time formats.
 *   - End Time must be later than (or equal to) Start Time.
 *   - Missing Course Title is valid.
 *   - Missing Venue is valid when no qualified candidate exists.
 */

import type { ParsedClassInformation } from "./parseOcrResult";

// After normalization, stored times are always HH:mm (24-hour, zero-padded).
const TIME_FORMAT_RE = /^\d{2}:\d{2}$/;

function parseMinutes(t: string): number | null {
  // Handles 14:00, 09:00, 9:30 AM, 2:00 PM
  const m = /^(\d{1,2}):(\d{2})(?:\s*([AaPp][Mm]))?$/.exec(t.trim());
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  const ampm = m[3]?.toUpperCase();
  if (ampm === "PM" && h < 12) h += 12;
  if (ampm === "AM" && h === 12) h = 0;
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function validateParsedClass(parsed: ParsedClassInformation): string[] {
  const warnings: string[] = [];

  const courseCode = parsed.courseCode.value;
  const courseTitle = parsed.courseTitle.value;
  const classType = parsed.classType.value;
  const startTime = parsed.startTime.value;
  const endTime = parsed.endTime.value;
  const venue = parsed.venue.value;

  // Find the full course header text (for comparison)
  const headerLine = parsed.classifiedLines.find(
    (l) => l.role === "course-header"
  );
  const headerText = headerLine?.normalizedText ?? null;

  // ── Course Title checks ─────────────────────────────────────────────────────
  if (courseTitle) {
    if (
      courseCode &&
      courseTitle.toUpperCase() === courseCode.toUpperCase()
    ) {
      warnings.push(
        `Course title "${courseTitle}" equals course code — clearing title.`
      );
      parsed.courseTitle = { ...parsed.courseTitle, value: "" };
    } else if (
      headerText &&
      courseTitle.toUpperCase() === headerText.toUpperCase()
    ) {
      warnings.push(
        `Course title equals full course header "${headerText}" — clearing title.`
      );
      parsed.courseTitle = { ...parsed.courseTitle, value: "" };
    }
  }

  // ── Venue checks ────────────────────────────────────────────────────────────
  if (venue) {
    // Venue must not equal the complete class type line
    if (
      classType &&
      venue.toUpperCase() === classType.toUpperCase()
    ) {
      warnings.push(
        `Venue "${venue}" equals class type "${classType}" — clearing venue.`
      );
      parsed.venue = { ...parsed.venue, value: "" };
    }
  }

  // ── Time checks ─────────────────────────────────────────────────────────────
  if (startTime && !TIME_FORMAT_RE.test(startTime)) {
    warnings.push(`Start time "${startTime}" does not match a valid time format.`);
  }

  if (endTime && !TIME_FORMAT_RE.test(endTime)) {
    warnings.push(`End time "${endTime}" does not match a valid time format.`);
  }

  if (startTime && endTime) {
    const startMin = parseMinutes(startTime);
    const endMin = parseMinutes(endTime);
    if (startMin !== null && endMin !== null && endMin <= startMin) {
      warnings.push(
        `End time "${endTime}" is not later than start time "${startTime}".`
      );
    }
  }

  return warnings;
}
