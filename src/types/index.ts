export interface ClassEvent {
  id: string;
  courseCode: string;
  courseTitle?: string;
  classType: string;
  weekday: string;
  startTime: string;
  endTime: string;
  location: string;
}

export type AppStep = "upload" | "detection" | "review" | "export";

export interface UploadedImage {
  file: File;
  dataUrl: string;
  objectUrl: string;
  width: number;
  height: number;
}

export type OpenCVStatus = "idle" | "loading" | "ready" | "error";

export interface DetectedLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export type GridStatus = "processing" | "detected" | "low-confidence" | "failed";

/**
 * A structural grid line that may be directly detected or geometrically inferred
 * and subsequently validated against image evidence.
 */
export interface StructuralGridLine {
  orientation: "horizontal" | "vertical";
  /** Pixel coordinate: y for horizontal, x for vertical */
  coordinate: number;
  /** How the line was found */
  source: "detected" | "inferred";
  /** Combined confidence 0–1 */
  confidence: number;
  /** Weighted sum of evidence sub-scores 0–1 */
  evidenceScore: number;
}

/** Per-candidate result from the vertical inference step */
export interface InferredLineAttempt {
  predictedCoordinate: number;
  bestFoundCoordinate: number;
  spacingScore: number;
  maskEvidenceScore: number;
  intersectionScore: number;
  combinedConfidence: number;
  accepted: boolean;
  rejectionReason?: string;
}

/** Full diagnostic output from the vertical-grid completion step */
export interface VerticalInferenceDiagnostics {
  sortedDetectedX: number[];
  adjacentGaps: number[];
  medianWeekdaySpacing: number;
  gapRatios: Array<{ leftX: number; rightX: number; gap: number; ratio: number }>;
  attempts: InferredLineAttempt[];
  searchRadius: number;
  minimumRequiredGaps: number;
  spacingCoefficientOfVariation: number;
}

export interface GridDetectionOptions {
  /** Block size for adaptive threshold (must be odd, ≥ 3) */
  adaptiveBlockSize: number;
  /** Constant subtracted from mean in adaptive threshold */
  adaptiveConstant: number;
  /** image.width / this = horizontal kernel width */
  horizontalKernelDivisor: number;
  /** image.height / this = vertical kernel height */
  verticalKernelDivisor: number;
  /** Minimum horizontal line length as a fraction of image width (0–1) */
  minimumHorizontalLengthRatio: number;
  /** Minimum vertical line length as a fraction of image height (0–1) */
  minimumVerticalLengthRatio: number;
  /** Max pixel distance to merge nearby parallel lines */
  coordinateMergeTolerance: number;

  // ── Vertical-gap inference ─────────────────────────────────────────────
  /** Gap / medianSpacing must be ≥ this to suspect a missing line */
  missingLineGapMinRatio: number;
  /** Gap / medianSpacing must be ≤ this to suspect a missing line (not a large skip) */
  missingLineGapMaxRatio: number;
  /** ±px radius to search for image evidence around predicted coordinate */
  missingLineSearchRadius: number;
  /** Fraction of image height that must have foreground pixels in vMask column */
  minimumInferredCoverageRatio: number;
  /** Minimum horizontal-line intersections required for an inferred vertical */
  minimumInferredIntersectionCount: number;
  /** Combined confidence threshold (0–1) below which inferred line is rejected */
  minimumInferredConfidence: number;
  /** Minimum number of reliable weekday-width gaps before inference is attempted */
  minimumReliableGapsForInference: number;
  /** Maximum number of inferred vertical lines allowed (guards against bad detection) */
  maximumInferredVerticalLines: number;
}

export interface GridDetectionDiagnostics {
  sourceWidth: number;
  sourceHeight: number;
  rawHorizontalCount: number;
  rawVerticalCount: number;
  mergedHorizontalCount: number;
  mergedVerticalCount: number;
  /** Number of inferred vertical lines that passed validation */
  inferredVerticalCount: number;
  /** Final total vertical lines (detected + accepted inferred) */
  finalVerticalCount: number;
  method: "morphology" | "hough-fallback";
  gridStatus: GridStatus;
  options: GridDetectionOptions;
  verticalInference: VerticalInferenceDiagnostics | null;
}

export interface GridDetectionResult {
  /** Directly detected horizontal lines */
  horizontalLines: DetectedLine[];
  /** Directly detected vertical lines */
  detectedVerticalLines: DetectedLine[];
  /** Geometrically inferred + evidence-validated vertical lines */
  inferredVerticalLines: StructuralGridLine[];
  /** detectedVerticalLines + accepted inferredVerticalLines, sorted by x */
  finalVerticalLines: DetectedLine[];
  grayscaleDataUrl: string;
  binaryDataUrl: string;
  horizontalMaskDataUrl: string;
  verticalMaskDataUrl: string;
  annotatedDataUrl: string;
  diagnostics: GridDetectionDiagnostics;
}

// ─── Review screen types ──────────────────────────────────────────────────────

export interface ClassColor {
  id: string;
  name: string;
  stroke: string;
  fill: string;
  strongFill: string;
  textColor: string;
}

export interface TimetableCell {
  id: string;
  rowIndex: number;
  columnIndex: number;
  weekdayColumnIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  colorId: string | null;
}

export interface ClassGroup {
  id: string;
  colorId: string;
  weekdayColumnIndex: number;
  cellIds: string[];
  rowStart: number;
  rowEnd: number;
  x: number;
  y: number;
  width: number;
  height: number;
  revision: number;
}

export type OcrStatus = "idle" | "queued" | "processing" | "complete" | "error";

export interface EditableFieldState {
  value: string;
  source: "ocr" | "user";
  dirty: boolean;
}

export interface ClassRecord {
  id: string;
  groupId: string;
  colorId: string;
  weekdayColumnIndex: number;
  ocrStatus: OcrStatus;
  ocrText: string;
  ocrError?: string;
  courseCode: EditableFieldState;
  courseTitle: EditableFieldState;
  classType: EditableFieldState;
  startTime: EditableFieldState;
  endTime: EditableFieldState;
  venue: EditableFieldState;
  lastProcessedRevision: number;
  /**
   * Data URL of the clean upscaled original crop (no overlays) sent to
   * Tesseract. Populated after first successful OCR.
   */
  ocrCropDataUrl?: string;
  /** Parser diagnostics — only populated after OCR; optional for dev tooling */
  ocrDiagnostics?: import("@/src/lib/ocr/parseOcrResult").ParsedClassInformation;
  /**
   * Diagnostics for the multi-variant OCR run.
   * Each entry contains the variant name, its raw OCR text, and field-evidence
   * score.  The selected variant's name is stored in `ocrSelectedVariant`.
   */
  ocrVariantResults?: import("@/src/lib/ocr/ocrManager").OcrVariantResult[];
  /** Which preprocessing variant produced the selected OCR text. */
  ocrSelectedVariant?: import("@/src/lib/ocr/cropClassGroup").OcrCropVariant["name"];
  /**
   * Data URLs for each preprocessing variant crop, keyed by variant name.
   * Used by the diagnostics panel.
   */
  ocrVariantDataUrls?: Partial<Record<import("@/src/lib/ocr/cropClassGroup").OcrCropVariant["name"], string>>;
}

export interface ReviewState {
  cells: TimetableCell[];
  classGroups: ClassGroup[];
  classRecords: ClassRecord[];
  activeColorId: string;
  activeTool: "paint" | "erase";
}

/**
 * Persisted snapshot of the Review screen state, lifted to page.tsx so it
 * survives ReviewScreen unmounting when the user navigates to the Export step.
 *
 * Initialized once per (sourceImageId, detectionRevision) pair and updated
 * whenever the user interacts with the Review screen. Never modified by export
 * logic. Cleared only when a new image is uploaded.
 */
export interface ReviewDraft {
  /** image.objectUrl — changes only when a new image is uploaded */
  sourceImageId: string;
  /** Cheap content hash of GridDetectionResult to detect grid re-runs */
  detectionRevision: string;
  /** Current painted cells */
  cells: TimetableCell[];
  /** Current class records (may have OCR results and user edits) */
  classRecords: ClassRecord[];
  /** Current weekday column mappings */
  weekdayMappings: WeekdayColumnMapping[];
  /** Active color in the color toolbar */
  activeColorId: string;
  /** Active painting tool */
  activeTool: "paint" | "erase";
  /** Whether weekday OCR initialization has completed */
  weekdayInitialized: boolean;
}

// ─── Input validation types ───────────────────────────────────────────────────

export type InputValidationStatus = "idle" | "processing" | "valid" | "warning" | "invalid";

export interface TimetableTextValidation {
  status: InputValidationStatus;
  /** Mean confidence of all recognized words (0–1), or null when unavailable */
  meanWordConfidence: number | null;
  /** Fraction of words with confidence ≥ 0.7 */
  highConfidenceFraction: number;
  /** Whether at least one course-code pattern was detected */
  hasCourseCode: boolean;
  /** Whether at least one time expression was detected */
  hasTimeExpression: boolean;
  /** Whether at least one weekday name was detected */
  hasWeekday: boolean;
  /** Whether at least one class-type keyword was detected */
  hasClassType: boolean;
  /** Human-readable warning strings (empty when status is valid) */
  warnings: string[];
}

// ─── Weekday mapping types ────────────────────────────────────────────────────

export type WeekdayName =
  | "Monday"
  | "Tuesday"
  | "Wednesday"
  | "Thursday"
  | "Friday"
  | "Saturday"
  | "Sunday";

/** All weekday names in calendar order */
export const ORDERED_WEEKDAYS: WeekdayName[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export interface WeekdayColumnMapping {
  /** 0-based column index in the timetable grid */
  columnIndex: number;
  /** Detected or user-assigned weekday, or null when unassigned */
  weekday: WeekdayName | null;
  /** How this mapping was established */
  source: "ocr" | "user" | "fallback" | "unknown";
  /** Confidence 0–1 (1 for user-set and fallback mappings) */
  confidence: number;
  /** Raw OCR text from which the weekday was detected */
  sourceText?: string;
  /** Non-fatal validation messages */
  warnings: string[];
}

/** A single column boundary derived from vertical grid lines */
export interface ColumnBoundary {
  columnIndex: number;
  xStart: number;
  xEnd: number;
}

/** A positioned word from OCR output used for weekday detection */
export interface OcrWord {
  text: string;
  confidence: number;
  x: number;
  y: number;
  width: number;
  height: number;
}
