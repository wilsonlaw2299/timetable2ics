/**
 * normalizeTime.ts
 *
 * Pure functions for converting time strings to canonical 24-hour HH:mm format.
 *
 * Rules:
 *   - Two digits for hours.
 *   - Two digits for minutes.
 *   - AM/PM removed from final field values.
 *   - No JavaScript Date parsing.
 *   - No locale-dependent parsing.
 *   - No current date or timezone.
 *   - Colon required — compact times without a colon (930, 1115) are rejected.
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface NormalizedTimeResult {
  originalValue: string;
  normalizedValue: string;
  valid: boolean;
  sourceFormat: "12-hour" | "24-hour" | "unknown";
  hour: number | null;
  minute: number | null;
  warning?: string;
}

export interface NormalizedTimeRangeResult {
  originalStartTime: string;
  originalEndTime: string;
  startTime: string;
  endTime: string;
  valid: boolean;
  warnings: string[];
}

// ─── Internal regex ───────────────────────────────────────────────────────────

/**
 * Matches an optional AM/PM suffix (with optional surrounding whitespace).
 * Group 1: "AM" or "PM" (case-insensitive).
 */
const AMPM_RE = /\s*([AaPp][Mm])\s*$/;

/**
 * Matches H:mm or HH:mm (strict — colon required, no compact format).
 * Group 1: hour digits.
 * Group 2: minute digits.
 */
const HHMM_RE = /^(\d{1,2}):(\d{2})$/;

// ─── normalizeTimeTo24Hour ────────────────────────────────────────────────────

/**
 * Convert a single time string to canonical 24-hour HH:mm.
 *
 * Accepts:
 *   9:30AM   9:30 AM   11:15AM   12:00AM   12:30PM
 *   09:30    9:30      14:00     23:15
 *
 * Rejects:
 *   25:00   24:30   12:75   9:60   930   1115   PHED 1027   Room 703
 */
export function normalizeTimeTo24Hour(value: string): NormalizedTimeResult {
  const original = value;
  let working = value.trim();

  // ── Extract and remove AM/PM ──────────────────────────────────────────────
  const ampmMatch = AMPM_RE.exec(working);
  const ampm = ampmMatch ? ampmMatch[1].toUpperCase() as "AM" | "PM" : null;
  if (ampmMatch) {
    working = working.slice(0, ampmMatch.index).trim();
  }

  // ── Parse H:mm or HH:mm ──────────────────────────────────────────────────
  const hhmmMatch = HHMM_RE.exec(working);
  if (!hhmmMatch) {
    return {
      originalValue: original,
      normalizedValue: "",
      valid: false,
      sourceFormat: "unknown",
      hour: null,
      minute: null,
      warning: `"${original}" is not a valid time (colon-separated HH:mm required).`,
    };
  }

  let hour = parseInt(hhmmMatch[1], 10);
  const minute = parseInt(hhmmMatch[2], 10);

  // ── Validate minute range ─────────────────────────────────────────────────
  if (minute < 0 || minute > 59) {
    return {
      originalValue: original,
      normalizedValue: "",
      valid: false,
      sourceFormat: "unknown",
      hour: null,
      minute: null,
      warning: `"${original}" has invalid minutes (${minute} — must be 00–59).`,
    };
  }

  // ── Determine format and convert hour ────────────────────────────────────
  let sourceFormat: NormalizedTimeResult["sourceFormat"];

  if (ampm !== null) {
    // 12-hour format
    sourceFormat = "12-hour";

    // Validate 12-hour hour range
    if (hour < 1 || hour > 12) {
      return {
        originalValue: original,
        normalizedValue: "",
        valid: false,
        sourceFormat: "12-hour",
        hour: null,
        minute: null,
        warning: `"${original}" has invalid 12-hour hour (${hour} — must be 1–12 with AM/PM).`,
      };
    }

    // Convert to 24-hour
    if (ampm === "AM") {
      hour = hour === 12 ? 0 : hour;   // 12:xx AM → 00:xx
    } else {
      hour = hour === 12 ? 12 : hour + 12; // 12:xx PM → 12:xx, others +12
    }
  } else {
    // 24-hour format (no AM/PM)
    sourceFormat = "24-hour";

    // Validate 24-hour hour range
    if (hour < 0 || hour > 23) {
      return {
        originalValue: original,
        normalizedValue: "",
        valid: false,
        sourceFormat: "24-hour",
        hour: null,
        minute: null,
        warning: `"${original}" has invalid 24-hour hour (${hour} — must be 00–23).`,
      };
    }
  }

  // ── Format as HH:mm ───────────────────────────────────────────────────────
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");

  return {
    originalValue: original,
    normalizedValue: `${hh}:${mm}`,
    valid: true,
    sourceFormat,
    hour,
    minute,
  };
}

// ─── normalizeTimeRangeTo24Hour ───────────────────────────────────────────────

/**
 * Convert a start/end time pair to canonical 24-hour HH:mm.
 *
 * Warnings are added when:
 *   - Either time is invalid.
 *   - End equals start.
 *   - End is earlier than start (may cross noon; no automatic adjustment).
 *   - Duration exceeds six hours.
 *   - The range might cross noon (ambiguous without AM/PM).
 */
export function normalizeTimeRangeTo24Hour(
  startValue: string,
  endValue: string
): NormalizedTimeRangeResult {
  const warnings: string[] = [];

  const startResult = normalizeTimeTo24Hour(startValue);
  const endResult = normalizeTimeTo24Hour(endValue);

  if (!startResult.valid) {
    warnings.push(startResult.warning ?? `Invalid start time: "${startValue}".`);
  }
  if (!endResult.valid) {
    warnings.push(endResult.warning ?? `Invalid end time: "${endValue}".`);
  }

  const startTime = startResult.normalizedValue;
  const endTime = endResult.normalizedValue;

  if (startResult.valid && endResult.valid) {
    const cmp = compareNormalizedTimes(startTime, endTime);

    if (cmp !== null) {
      if (cmp === 0) {
        warnings.push(`End time equals start time (${startTime}).`);
      } else if (cmp < 0) {
        // End is before start
        // Check if this could be an ambiguous cross-noon range
        const startH = startResult.hour ?? 0;
        const endH = endResult.hour ?? 0;
        const noAmPm =
          startResult.sourceFormat === "24-hour" &&
          endResult.sourceFormat === "24-hour";
        if (noAmPm && startH >= 1 && startH <= 12 && endH < startH) {
          warnings.push(
            "The time range may cross noon. Please verify the Start Time and End Time."
          );
        } else {
          warnings.push(
            `End time (${endTime}) is earlier than start time (${startTime}).`
          );
        }
      } else {
        // End is after start — check duration > 6 hours
        const durationMinutes = cmp;
        if (durationMinutes > 6 * 60) {
          warnings.push(
            `Duration of ${Math.round(durationMinutes / 60)} hours exceeds six hours — please verify.`
          );
        }
      }
    }
  }

  return {
    originalStartTime: startValue,
    originalEndTime: endValue,
    startTime,
    endTime,
    valid: startResult.valid && endResult.valid,
    warnings,
  };
}

// ─── compareNormalizedTimes ───────────────────────────────────────────────────

/**
 * Compare two HH:mm strings.
 *
 * Returns:
 *   - Positive number (minutes difference) when endTime > startTime
 *   - 0 when equal
 *   - Negative number when endTime < startTime
 *   - null when either value is not a valid HH:mm string
 */
export function compareNormalizedTimes(
  startTime: string,
  endTime: string
): number | null {
  const sm = toMinutes(startTime);
  const em = toMinutes(endTime);
  if (sm === null || em === null) return null;
  return em - sm;
}

function toMinutes(hhmm: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}
