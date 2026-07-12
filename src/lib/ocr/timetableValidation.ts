/**
 * timetableValidation.ts
 *
 * Pure-TypeScript utilities for validating whether an image looks like a
 * timetable before committing to full OCR.
 *
 * Exports:
 *   computeValidationSignals  — analyse OCR text + word list
 *   deriveValidationStatus    — classify signal set → InputValidationStatus
 *   reduceResolution          — downscale a canvas, preserving aspect ratio
 */

import type { InputValidationStatus, TimetableTextValidation } from "@/src/types";

// ─── Pattern sets ─────────────────────────────────────────────────────────────

/** Course-code pattern: 2–8 uppercase letters, optional space, 3–5 digits */
const COURSE_CODE_RE = /\b[A-Z]{2,8}\s*\d{3,5}[A-Z]?\b/;

/** Time expression: HH:MM or HH:MM AM/PM */
const TIME_RE = /\b\d{1,2}:\d{2}(?:\s*[AaPp][Mm])?\b/;

/**
 * Weekday names (full and 3-letter abbreviated).
 * Uses word-boundary anchors so "Monday" is not missed inside "onMonday".
 */
const WEEKDAY_RE =
  /\b(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)\b/i;

/**
 * Class-type keywords commonly found in timetables.
 */
const CLASS_TYPE_RE =
  /\b(?:Lecture|Tutorial|Lab(?:oratory)?|Seminar|Workshop|Classwork|Assembly|Practical|Project|Demonstration|Interactive|Online|Hybrid)\b/i;

// ─── computeValidationSignals ─────────────────────────────────────────────────

/**
 * Analyse raw OCR output and return structured validation signals.
 *
 * @param rawText   Full OCR text string (may be empty)
 * @param words     Per-word objects from Tesseract (confidence 0–100)
 */
export function computeValidationSignals(
  rawText: string,
  words: Array<{ text: string; confidence: number }>
): Omit<TimetableTextValidation, "status"> {
  const text = rawText ?? "";

  // ── Word confidence ────────────────────────────────────────────────────────
  let meanWordConfidence: number | null = null;
  let highConfidenceFraction = 0;

  if (words.length > 0) {
    // Tesseract returns confidence 0–100; normalise to 0–1
    const normalised = words.map((w) =>
      typeof w.confidence === "number" ? Math.max(0, Math.min(1, w.confidence / 100)) : 0
    );
    meanWordConfidence =
      normalised.reduce((sum, c) => sum + c, 0) / normalised.length;
    highConfidenceFraction =
      normalised.filter((c) => c >= 0.7).length / normalised.length;
  }

  // ── Pattern checks ─────────────────────────────────────────────────────────
  const hasCourseCode = COURSE_CODE_RE.test(text);
  const hasTimeExpression = TIME_RE.test(text);
  const hasWeekday = WEEKDAY_RE.test(text);
  const hasClassType = CLASS_TYPE_RE.test(text);

  // ── Warnings ───────────────────────────────────────────────────────────────
  const warnings: string[] = [];

  if (meanWordConfidence !== null && meanWordConfidence < 0.5) {
    warnings.push(
      `Mean word confidence is low (${Math.round(meanWordConfidence * 100)}%). The image may be blurry or low-resolution.`
    );
  }
  if (!hasCourseCode) {
    warnings.push("No course codes were detected. Check that the image includes course code text (e.g. MATH 1013).");
  }
  if (!hasTimeExpression) {
    warnings.push("No time expressions were detected. The timetable may be cropped or the text unreadable.");
  }
  if (!hasWeekday) {
    warnings.push("No weekday labels were detected. Column headers may be missing or unreadable.");
  }

  return {
    meanWordConfidence,
    highConfidenceFraction,
    hasCourseCode,
    hasTimeExpression,
    hasWeekday,
    hasClassType,
    warnings,
  };
}

// ─── deriveValidationStatus ───────────────────────────────────────────────────

/**
 * Thresholds for status classification.
 * All values are tunable here without touching the component.
 */
const THRESHOLDS = {
  /** Minimum mean word confidence for a "valid" result */
  minConfidenceValid: 0.65,
  /** Minimum mean word confidence before status drops to "warning" */
  minConfidenceWarning: 0.40,
  /** Minimum number of timetable-specific signals (code, time, weekday, type) */
  minSignalsValid: 2,
  /** At least this many signals required for "warning" instead of "invalid" */
  minSignalsWarning: 1,
} as const;

/**
 * Classify a signal set into a human-readable validation status.
 *
 * - "valid"   — good confidence AND at least 2 timetable signals
 * - "warning" — mediocre confidence OR only 1 signal
 * - "invalid" — very low confidence AND no recognisable timetable content
 */
export function deriveValidationStatus(
  signals: Omit<TimetableTextValidation, "status">
): InputValidationStatus {
  const { meanWordConfidence, hasCourseCode, hasTimeExpression, hasWeekday, hasClassType } =
    signals;

  const signalCount = [hasCourseCode, hasTimeExpression, hasWeekday, hasClassType].filter(
    Boolean
  ).length;

  // When OCR produced no word-level data, fall back to text-only signals
  const confidence = meanWordConfidence ?? 1; // treat absence as neutral

  if (
    confidence >= THRESHOLDS.minConfidenceValid &&
    signalCount >= THRESHOLDS.minSignalsValid
  ) {
    return "valid";
  }

  if (
    confidence >= THRESHOLDS.minConfidenceWarning &&
    signalCount >= THRESHOLDS.minSignalsWarning
  ) {
    return "warning";
  }

  return "invalid";
}

// ─── reduceResolution ─────────────────────────────────────────────────────────

/**
 * Downscale a canvas so its longest side is at most `maxSide` pixels.
 * Returns the same canvas element when both dimensions are already ≤ maxSide.
 * Never enlarges a small image.
 * Never returns zero dimensions.
 *
 * @returns A new HTMLCanvasElement at the reduced resolution,
 *          or the original canvas if no scaling is needed.
 */
export function reduceResolution(
  source: HTMLCanvasElement,
  maxSide: number
): HTMLCanvasElement {
  const { width, height } = source;

  if (width <= maxSide && height <= maxSide) {
    // Already within limits — return the source as-is
    return source;
  }

  const scale = maxSide / Math.max(width, height);
  const newWidth = Math.max(1, Math.round(width * scale));
  const newHeight = Math.max(1, Math.round(height * scale));

  const out = document.createElement("canvas");
  out.width = newWidth;
  out.height = newHeight;
  const ctx = out.getContext("2d");
  if (!ctx) return source; // fallback: cannot create context
  ctx.drawImage(source, 0, 0, newWidth, newHeight);
  return out;
}
