/**
 * Grid detection using OpenCV.js.
 * Uses adaptive thresholding, morphological closing/opening, projection,
 * coordinate clustering, structural verification, and a Hough fallback.
 */

import type {
  DetectedLine,
  GridDetectionDiagnostics,
  GridDetectionOptions,
  GridDetectionResult,
  GridStatus,
} from "@/src/types";

export const DEFAULT_DETECTION_OPTIONS: GridDetectionOptions = {
  adaptiveBlockSize: 15,
  adaptiveConstant: 10,
  horizontalKernelDivisor: 20,
  verticalKernelDivisor: 20,
  minimumHorizontalLengthRatio: 0.2,
  // Keep morphology permissive enough to retain faint genuine boundaries.
  // A later spacing pass removes at most one obvious internal class edge.
  minimumVerticalLengthRatio: 0.2,
  coordinateMergeTolerance: 6,
  // Vertical-gap inference defaults. Inference remains disabled in this file;
  // these values are preserved for compatibility with GridDetectionOptions.
  missingLineGapMinRatio: 1.65,
  missingLineGapMaxRatio: 2.35,
  missingLineSearchRadius: 12,
  minimumInferredCoverageRatio: 0.15,
  minimumInferredIntersectionCount: 2,
  minimumInferredConfidence: 0.35,
  minimumReliableGapsForInference: 4,
  maximumInferredVerticalLines: 2,
};

const MINIMUM_HORIZONTAL_COVERAGE_RATIO = 0.35;
const MINIMUM_VERTICAL_COVERAGE_RATIO = 0.12;
const MINIMUM_CONFIDENT_HORIZONTAL_LINES = 5;
const MINIMUM_CONFIDENT_VERTICAL_LINES = 6;

const MINIMUM_STRUCTURAL_INTERSECTION_RATIO = 0.35;
const MINIMUM_COMBINED_VERTICAL_RUN_RATIO = 0.35;
const MINIMUM_COMBINED_VERTICAL_COVERAGE_RATIO = 0.2;
const VERTICAL_SAMPLE_RADIUS = 2;
const MINIMUM_NORMAL_COLUMN_GAP_RATIO = 0.62;
const MAXIMUM_NORMAL_COLUMN_GAP_RATIO = 1.45;
const MAXIMUM_SPACING_REMOVAL_PASSES = 1;

const HOUGH_THRESHOLD = 40;
const HOUGH_MIN_LINE_LENGTH_RATIO = 0.15;
const HOUGH_MAX_LINE_GAP = 25;
const HOUGH_ANGLE_TOLERANCE = 12;

const H_LINE_COLOR = [0, 200, 0, 255] as const;
const V_LINE_COLOR = [200, 0, 0, 255] as const;

interface ColumnEvidence {
  x: number;
  foregroundCount: number;
  coverageRatio: number;
  longestRun: number;
  longestRunRatio: number;
  intersectionCount: number;
  intersectionRatio: number;
}

interface VerifiedColumnEvidence extends ColumnEvidence {
  accepted: boolean;
  reasons: string[];
}

export function detectGrid(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cv: any,
  imgEl: HTMLImageElement,
  opts: Partial<GridDetectionOptions> = {}
): GridDetectionResult {
  const options: GridDetectionOptions = {
    ...DEFAULT_DETECTION_OPTIONS,
    ...opts,
  };

  if (options.adaptiveBlockSize % 2 === 0) options.adaptiveBlockSize += 1;
  if (options.adaptiveBlockSize < 3) options.adaptiveBlockSize = 3;

  const width = imgEl.naturalWidth;
  const height = imgEl.naturalHeight;
  if (width <= 0 || height <= 0) {
    throw new Error("The source image has invalid natural dimensions.");
  }

  console.log("[Grid Detection] Source width:", width);
  console.log("[Grid Detection] Source height:", height);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const objectsToDelete: any[] = [];
  const register = <T,>(object: T): T => {
    objectsToDelete.push(object);
    return object;
  };

  try {
    const sourceCanvas = document.createElement("canvas");
    sourceCanvas.width = width;
    sourceCanvas.height = height;
    const sourceContext = sourceCanvas.getContext("2d");
    if (!sourceContext) throw new Error("Unable to create a canvas context.");
    sourceContext.drawImage(imgEl, 0, 0, width, height);

    const source = register(cv.imread(sourceCanvas));

    const grayscale = register(new cv.Mat());
    cv.cvtColor(source, grayscale, cv.COLOR_RGBA2GRAY);
    const grayscaleDataUrl = matToDataUrl(cv, grayscale, width, height);

    const binary = register(new cv.Mat());
    cv.adaptiveThreshold(
      grayscale,
      binary,
      255,
      cv.ADAPTIVE_THRESH_MEAN_C,
      cv.THRESH_BINARY_INV,
      options.adaptiveBlockSize,
      options.adaptiveConstant
    );
    const binaryDataUrl = matToDataUrl(cv, binary, width, height);

    // Join small breaks before extracting horizontal structures.
    const horizontalClosed = register(new cv.Mat());
    const horizontalCloseKernel = register(
      cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(9, 3))
    );
    cv.morphologyEx(
      binary,
      horizontalClosed,
      cv.MORPH_CLOSE,
      horizontalCloseKernel
    );

    const horizontalKernelWidth = Math.max(
      10,
      Math.floor(width / options.horizontalKernelDivisor)
    );
    const horizontalKernel = register(
      cv.getStructuringElement(
        cv.MORPH_RECT,
        new cv.Size(horizontalKernelWidth, 1)
      )
    );
    const horizontalMask = register(new cv.Mat());
    cv.morphologyEx(
      horizontalClosed,
      horizontalMask,
      cv.MORPH_OPEN,
      horizontalKernel
    );
    const horizontalMaskDataUrl = matToDataUrl(
      cv,
      horizontalMask,
      width,
      height
    );

    // Use a less aggressive closing kernel than 3x9. A tall kernel can join
    // dashed class-box borders and make them appear to be full grid columns.
    const verticalClosed = register(new cv.Mat());
    const verticalCloseKernel = register(
      cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 5))
    );
    cv.morphologyEx(
      binary,
      verticalClosed,
      cv.MORPH_CLOSE,
      verticalCloseKernel
    );

    const verticalKernelHeight = Math.max(
      10,
      Math.floor(height / options.verticalKernelDivisor)
    );
    const verticalKernel = register(
      cv.getStructuringElement(
        cv.MORPH_RECT,
        new cv.Size(1, verticalKernelHeight)
      )
    );
    const verticalMask = register(new cv.Mat());
    cv.morphologyEx(
      verticalClosed,
      verticalMask,
      cv.MORPH_OPEN,
      verticalKernel
    );
    const verticalMaskDataUrl = matToDataUrl(
      cv,
      verticalMask,
      width,
      height
    );

    const minimumHorizontalRunLength = Math.floor(
      width * options.minimumHorizontalLengthRatio
    );
    const minimumVerticalRunLength = Math.floor(
      height * options.minimumVerticalLengthRatio
    );

    const rawHorizontalCoordinates = projectRows(
      horizontalMask,
      width,
      minimumHorizontalRunLength,
      MINIMUM_HORIZONTAL_COVERAGE_RATIO
    );
    const rawVerticalCoordinates = projectCols(
      verticalMask,
      height,
      minimumVerticalRunLength,
      MINIMUM_VERTICAL_COVERAGE_RATIO
    );

    const scaledMergeTolerance = Math.max(
      options.coordinateMergeTolerance,
      Math.round(Math.min(width, height) * 0.006)
    );

    const mergedHorizontalCoordinates = clusterCoordinates(
      rawHorizontalCoordinates,
      scaledMergeTolerance
    );
    const mergedVerticalCoordinates = clusterCoordinates(
      rawVerticalCoordinates,
      scaledMergeTolerance
    );

    const timetableTop = mergedHorizontalCoordinates[0] ?? 0;
    const timetableBottom =
      mergedHorizontalCoordinates[mergedHorizontalCoordinates.length - 1] ??
      height - 1;

    const verifiedVerticalEvidence = verifyVerticalCoordinates(
      verticalMask,
      mergedVerticalCoordinates,
      mergedHorizontalCoordinates,
      timetableTop,
      timetableBottom,
      options.minimumVerticalLengthRatio,
      MINIMUM_VERTICAL_COVERAGE_RATIO
    );

    const verifiedVerticalCoordinates = verifiedVerticalEvidence
      .filter((candidate) => candidate.accepted)
      .map((candidate) => candidate.x);

    const spacingFilteredVerticalCoordinates =
      removeFalseVerticalsBySpacing(
        mergedVerticalCoordinates,
        verifiedVerticalEvidence
      );

    // Structural verification is retained for diagnostics, but faint genuine
    // lines may fail it. Use the permissive merged set as the source and remove
    // at most one obvious spacing anomaly.
    const structuralVerticalCoordinates =
      spacingFilteredVerticalCoordinates.length >= 2
        ? spacingFilteredVerticalCoordinates
        : mergedVerticalCoordinates;

    console.log(
      "[Grid Detection] Raw horizontal candidate rows:",
      rawHorizontalCoordinates.length
    );
    console.log(
      "[Grid Detection] Raw vertical candidate columns:",
      rawVerticalCoordinates.length
    );
    console.log(
      "[Grid Detection] Merged horizontal lines:",
      mergedHorizontalCoordinates.length
    );
    console.log(
      "[Grid Detection] Merged vertical coordinates:",
      mergedVerticalCoordinates
    );
    console.log(
      "[Grid Detection] Verified vertical coordinates:",
      verifiedVerticalCoordinates
    );
    console.log(
      "[Grid Detection] Spacing-filtered vertical coordinates:",
      spacingFilteredVerticalCoordinates
    );
    console.log(
      "[Grid Detection] Vertical gaps before spacing filter:",
      calculateGaps(verifiedVerticalCoordinates)
    );
    console.log(
      "[Grid Detection] Vertical gaps after spacing filter:",
      calculateGaps(spacingFilteredVerticalCoordinates)
    );
    console.table(
      verifiedVerticalEvidence.map((candidate) => ({
        x: candidate.x,
        accepted: candidate.accepted,
        coverage: candidate.coverageRatio.toFixed(3),
        longestRun: candidate.longestRunRatio.toFixed(3),
        intersections: candidate.intersectionCount,
        intersectionRatio: candidate.intersectionRatio.toFixed(3),
        reasons: candidate.reasons.join("; "),
      }))
    );

    let horizontalLines: DetectedLine[];
    let verticalLines: DetectedLine[];
    let method: GridDetectionDiagnostics["method"];

    const morphologyHasMinimumEvidence =
      mergedHorizontalCoordinates.length >= 2 &&
      structuralVerticalCoordinates.length >= 2;

    if (morphologyHasMinimumEvidence) {
      method = "morphology";
      horizontalLines = mergedHorizontalCoordinates.map((y) => ({
        x1: 0,
        y1: y,
        x2: width - 1,
        y2: y,
      }));
      verticalLines = structuralVerticalCoordinates.map((x) => ({
        x1: x,
        y1: timetableTop,
        x2: x,
        y2: timetableBottom,
      }));
    } else {
      method = "hough-fallback";
      console.log("[Grid Detection] Trying Hough fallback.");

      const blurred = register(new cv.Mat());
      cv.GaussianBlur(grayscale, blurred, new cv.Size(3, 3), 0);

      const edges = register(new cv.Mat());
      cv.Canny(blurred, edges, 30, 100, 3, false);

      const houghLines = register(new cv.Mat());
      const minimumHoughLineLength = Math.floor(
        Math.min(width, height) * HOUGH_MIN_LINE_LENGTH_RATIO
      );
      cv.HoughLinesP(
        edges,
        houghLines,
        1,
        Math.PI / 180,
        HOUGH_THRESHOLD,
        minimumHoughLineLength,
        HOUGH_MAX_LINE_GAP
      );

      const rawHorizontalLines: DetectedLine[] = [];
      const rawVerticalLines: DetectedLine[] = [];

      for (let index = 0; index < houghLines.rows; index++) {
        const offset = index * 4;
        const x1 = houghLines.data32S[offset];
        const y1 = houghLines.data32S[offset + 1];
        const x2 = houghLines.data32S[offset + 2];
        const y2 = houghLines.data32S[offset + 3];
        const angleDegrees = Math.abs(
          (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI
        );

        const isHorizontal =
          angleDegrees <= HOUGH_ANGLE_TOLERANCE ||
          angleDegrees >= 180 - HOUGH_ANGLE_TOLERANCE;
        const isVertical =
          Math.abs(angleDegrees - 90) <= HOUGH_ANGLE_TOLERANCE;

        if (isHorizontal) rawHorizontalLines.push({ x1, y1, x2, y2 });
        else if (isVertical) rawVerticalLines.push({ x1, y1, x2, y2 });
      }

      horizontalLines = deduplicateByAxis(rawHorizontalLines, "horizontal");
      verticalLines = deduplicateByAxis(rawVerticalLines, "vertical");
    }

    const gridStatus = assessGridStatus(
      horizontalLines.length,
      verticalLines.length
    );

    const annotated = register(source.clone());
    for (const line of horizontalLines) {
      cv.line(
        annotated,
        new cv.Point(line.x1, line.y1),
        new cv.Point(line.x2, line.y2),
        H_LINE_COLOR,
        2
      );
    }
    for (const line of verticalLines) {
      cv.line(
        annotated,
        new cv.Point(line.x1, line.y1),
        new cv.Point(line.x2, line.y2),
        V_LINE_COLOR,
        2
      );
    }

    const annotatedCanvas = document.createElement("canvas");
    annotatedCanvas.width = width;
    annotatedCanvas.height = height;
    cv.imshow(annotatedCanvas, annotated);
    const annotatedDataUrl = annotatedCanvas.toDataURL("image/png");

    const diagnostics: GridDetectionDiagnostics = {
      sourceWidth: width,
      sourceHeight: height,
      rawHorizontalCount: rawHorizontalCoordinates.length,
      rawVerticalCount: rawVerticalCoordinates.length,
      mergedHorizontalCount: horizontalLines.length,
      mergedVerticalCount: verticalLines.length,
      inferredVerticalCount: 0,
      finalVerticalCount: verticalLines.length,
      method,
      gridStatus,
      options,
      verticalInference: null,
    };

    return {
      horizontalLines,
      detectedVerticalLines: verticalLines,
      inferredVerticalLines: [],
      finalVerticalLines: verticalLines,
      grayscaleDataUrl,
      binaryDataUrl,
      horizontalMaskDataUrl,
      verticalMaskDataUrl,
      annotatedDataUrl,
      diagnostics,
    };
  } finally {
    for (let index = objectsToDelete.length - 1; index >= 0; index--) {
      try {
        objectsToDelete[index]?.delete?.();
      } catch {
        // Preserve the original processing error if cleanup fails.
      }
    }
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function matToDataUrl(
  cv: any,
  sourceMat: any,
  width: number,
  height: number
): string {
  const rgba = new cv.Mat();
  try {
    const conversionCode =
      sourceMat.channels() === 1 ? cv.COLOR_GRAY2RGBA : cv.COLOR_BGRA2RGBA;
    cv.cvtColor(sourceMat, rgba, conversionCode);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    cv.imshow(canvas, rgba);
    return canvas.toDataURL("image/png");
  } finally {
    rgba.delete();
  }
}

/** Accept a row using either a long continuous run or total foreground coverage. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function projectRows(
  mask: any,
  imageWidth: number,
  minimumRunLength: number,
  minimumCoverageRatio = MINIMUM_HORIZONTAL_COVERAGE_RATIO
): number[] {
  const acceptedRows: number[] = [];
  const data: Uint8Array = mask.data;
  const rowCount = mask.rows;
  const columnCount = mask.cols;
  const effectiveWidth = imageWidth > 0 ? imageWidth : columnCount;

  for (let y = 0; y < rowCount; y++) {
    let foregroundCount = 0;
    let longestRun = 0;
    let currentRun = 0;

    for (let x = 0; x < columnCount; x++) {
      if (data[y * columnCount + x] > 0) {
        foregroundCount++;
        currentRun++;
        longestRun = Math.max(longestRun, currentRun);
      } else {
        currentRun = 0;
      }
    }

    const coverageRatio = foregroundCount / effectiveWidth;
    if (
      longestRun >= minimumRunLength ||
      coverageRatio >= minimumCoverageRatio
    ) {
      acceptedRows.push(y);
    }
  }

  return acceptedRows;
}

/** Accept a column using either a long continuous run or total foreground coverage. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function projectCols(
  mask: any,
  imageHeight: number,
  minimumRunLength: number,
  minimumCoverageRatio = MINIMUM_VERTICAL_COVERAGE_RATIO
): number[] {
  const acceptedColumns: number[] = [];
  const data: Uint8Array = mask.data;
  const rowCount = mask.rows;
  const columnCount = mask.cols;
  const effectiveHeight = imageHeight > 0 ? imageHeight : rowCount;

  for (let x = 0; x < columnCount; x++) {
    let foregroundCount = 0;
    let longestRun = 0;
    let currentRun = 0;

    for (let y = 0; y < rowCount; y++) {
      if (data[y * columnCount + x] > 0) {
        foregroundCount++;
        currentRun++;
        longestRun = Math.max(longestRun, currentRun);
      } else {
        currentRun = 0;
      }
    }

    const coverageRatio = foregroundCount / effectiveHeight;
    const longestRunRatio = longestRun / effectiveHeight;
    const strongContinuousLine = longestRun >= minimumRunLength;
    const strongDistributedCoverage = coverageRatio >= minimumCoverageRatio;
    const moderateCombinedEvidence =
      longestRunRatio >= MINIMUM_COMBINED_VERTICAL_RUN_RATIO &&
      coverageRatio >= MINIMUM_COMBINED_VERTICAL_COVERAGE_RATIO;

    if (
      strongContinuousLine ||
      strongDistributedCoverage ||
      moderateCombinedEvidence
    ) {
      acceptedColumns.push(x);
    }
  }

  return acceptedColumns;
}

function verifyVerticalCoordinates(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  verticalMask: any,
  coordinates: number[],
  horizontalCoordinates: number[],
  top: number,
  bottom: number,
  minimumRunRatio: number,
  minimumCoverageRatio: number
): VerifiedColumnEvidence[] {
  return coordinates.map((x) => {
    const evidence = measureColumnEvidence(
      verticalMask,
      x,
      horizontalCoordinates,
      top,
      bottom
    );

    const strongRun = evidence.longestRunRatio >= minimumRunRatio;
    const strongCoverage = evidence.coverageRatio >= minimumCoverageRatio;
    const strongIntersections =
      evidence.intersectionCount >= 3 &&
      evidence.intersectionRatio >= MINIMUM_STRUCTURAL_INTERSECTION_RATIO;
    const moderateCombinedEvidence =
      evidence.longestRunRatio >= MINIMUM_COMBINED_VERTICAL_RUN_RATIO &&
      evidence.coverageRatio >= MINIMUM_COMBINED_VERTICAL_COVERAGE_RATIO &&
      strongIntersections;

    const accepted =
      (strongRun && strongIntersections) ||
      (strongCoverage && strongIntersections) ||
      moderateCombinedEvidence;

    const reasons: string[] = [];
    if (strongRun) reasons.push("strong continuous vertical run");
    if (strongCoverage) reasons.push("strong vertical coverage");
    if (strongIntersections) reasons.push("intersects many horizontal lines");
    if (!strongRun) reasons.push("continuous run below threshold");
    if (!strongCoverage) reasons.push("coverage below threshold");
    if (!strongIntersections) reasons.push("too few horizontal intersections");

    return {
      ...evidence,
      accepted,
      reasons,
    };
  });
}

function measureColumnEvidence(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mask: any,
  x: number,
  horizontalCoordinates: number[],
  top: number,
  bottom: number
): ColumnEvidence {
  const data: Uint8Array = mask.data;
  const rowCount = mask.rows;
  const columnCount = mask.cols;
  const startY = clamp(Math.floor(top), 0, rowCount - 1);
  const endY = clamp(Math.ceil(bottom), startY, rowCount - 1);
  const span = Math.max(1, endY - startY + 1);

  let foregroundCount = 0;
  let longestRun = 0;
  let currentRun = 0;

  for (let y = startY; y <= endY; y++) {
    let foregroundAtRow = false;

    for (
      let sampleX = Math.max(0, x - VERTICAL_SAMPLE_RADIUS);
      sampleX <= Math.min(columnCount - 1, x + VERTICAL_SAMPLE_RADIUS);
      sampleX++
    ) {
      if (data[y * columnCount + sampleX] > 0) {
        foregroundAtRow = true;
        break;
      }
    }

    if (foregroundAtRow) {
      foregroundCount++;
      currentRun++;
      longestRun = Math.max(longestRun, currentRun);
    } else {
      currentRun = 0;
    }
  }

  const relevantHorizontalCoordinates = horizontalCoordinates.filter(
    (y) => y >= startY && y <= endY
  );

  const intersectionCount = countHorizontalIntersections(
    mask,
    x,
    relevantHorizontalCoordinates,
    VERTICAL_SAMPLE_RADIUS
  );

  return {
    x,
    foregroundCount,
    coverageRatio: foregroundCount / span,
    longestRun,
    longestRunRatio: longestRun / span,
    intersectionCount,
    intersectionRatio:
      relevantHorizontalCoordinates.length > 0
        ? intersectionCount / relevantHorizontalCoordinates.length
        : 0,
  };
}

function countHorizontalIntersections(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mask: any,
  x: number,
  horizontalCoordinates: number[],
  radius: number
): number {
  const data: Uint8Array = mask.data;
  const rowCount = mask.rows;
  const columnCount = mask.cols;
  let intersectionCount = 0;

  for (const y of horizontalCoordinates) {
    let found = false;

    for (let offsetY = -radius; offsetY <= radius && !found; offsetY++) {
      const sampleY = y + offsetY;
      if (sampleY < 0 || sampleY >= rowCount) continue;

      for (let offsetX = -radius; offsetX <= radius; offsetX++) {
        const sampleX = x + offsetX;
        if (sampleX < 0 || sampleX >= columnCount) continue;

        if (data[sampleY * columnCount + sampleX] > 0) {
          found = true;
          break;
        }
      }
    }

    if (found) intersectionCount++;
  }

  return intersectionCount;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;

  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function calculateGaps(coordinates: number[]): number[] {
  const sorted = [...coordinates].sort((a, b) => a - b);
  return sorted
    .slice(1)
    .map((coordinate, index) => coordinate - sorted[index]);
}

function calculateTypicalScheduleGap(coordinates: number[]): number {
  const gaps = calculateGaps(coordinates);
  if (gaps.length === 0) return 0;

  // The first gap may be the narrower time-axis column. Exclude it when
  // enough schedule-column gaps are available.
  const scheduleGaps = gaps.length >= 4 ? gaps.slice(1) : gaps;
  return median(scheduleGaps);
}

function removeFalseVerticalsBySpacing(
  coordinates: number[],
  _evidence: VerifiedColumnEvidence[]
): number[] {
  let filtered = [...coordinates].sort((a, b) => a - b);

  for (let pass = 0; pass < MAXIMUM_SPACING_REMOVAL_PASSES; pass++) {
    if (filtered.length < 4) break;

    const typicalGap = calculateTypicalScheduleGap(filtered);
    if (typicalGap <= 0) break;

    const gaps = calculateGaps(filtered);

    // The first interval may be the narrower time-axis column, so do not use
    // that interval to decide that an internal schedule boundary is false.
    const firstCheckedGapIndex = gaps.length >= 4 ? 1 : 0;
    let suspiciousCoordinateIndex = -1;

    for (
      let gapIndex = firstCheckedGapIndex;
      gapIndex < gaps.length - 1;
      gapIndex++
    ) {
      const leftGap = gaps[gapIndex];
      const rightGap = gaps[gapIndex + 1];
      const combinedGap = leftGap + rightGap;

      const bothTooNarrow =
        leftGap < typicalGap * MINIMUM_NORMAL_COLUMN_GAP_RATIO &&
        rightGap < typicalGap * MINIMUM_NORMAL_COLUMN_GAP_RATIO;

      const combinedLooksLikeOneColumn =
        combinedGap >= typicalGap * MINIMUM_NORMAL_COLUMN_GAP_RATIO &&
        combinedGap <= typicalGap * MAXIMUM_NORMAL_COLUMN_GAP_RATIO;

      if (bothTooNarrow && combinedLooksLikeOneColumn) {
        // The coordinate shared by two narrow gaps is the probable internal
        // class-box border. Remove only that coordinate, never its neighbors.
        suspiciousCoordinateIndex = gapIndex + 1;
        break;
      }
    }

    if (
      suspiciousCoordinateIndex <= 0 ||
      suspiciousCoordinateIndex >= filtered.length - 1
    ) {
      break;
    }

    const removedCoordinate = filtered[suspiciousCoordinateIndex];
    const previousCoordinate = filtered[suspiciousCoordinateIndex - 1];
    const nextCoordinate = filtered[suspiciousCoordinateIndex + 1];

    console.warn(
      '[Grid Detection] Removed probable internal class boundary:',
      {
        coordinate: removedCoordinate,
        typicalGap,
        leftGap: removedCoordinate - previousCoordinate,
        rightGap: nextCoordinate - removedCoordinate,
        combinedGap: nextCoordinate - previousCoordinate,
      }
    );

    filtered = filtered.filter(
      (_, index) => index !== suspiciousCoordinateIndex
    );
  }

  return filtered;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function clusterCoordinates(coordinates: number[], tolerance: number): number[] {
  if (coordinates.length === 0) return [];

  const sorted = [...coordinates].sort((a, b) => a - b);
  const clusters: number[][] = [[sorted[0]]];

  for (let index = 1; index < sorted.length; index++) {
    const cluster = clusters[clusters.length - 1];
    if (sorted[index] - cluster[cluster.length - 1] <= tolerance) {
      cluster.push(sorted[index]);
    } else {
      clusters.push([sorted[index]]);
    }
  }

  return clusters.map((cluster) =>
    Math.round(cluster.reduce((sum, value) => sum + value, 0) / cluster.length)
  );
}

function deduplicateByAxis(
  lines: DetectedLine[],
  orientation: "horizontal" | "vertical"
): DetectedLine[] {
  const coordinate = (line: DetectedLine): number =>
    orientation === "horizontal"
      ? (line.y1 + line.y2) / 2
      : (line.x1 + line.x2) / 2;

  const sorted = [...lines].sort((a, b) => coordinate(a) - coordinate(b));
  const result: DetectedLine[] = [];

  for (const line of sorted) {
    const previous = result[result.length - 1];
    if (!previous || Math.abs(coordinate(line) - coordinate(previous)) >= 8) {
      result.push(line);
    }
  }

  return result;
}

function assessGridStatus(
  horizontalLineCount: number,
  verticalLineCount: number
): GridStatus {
  if (
    horizontalLineCount >= MINIMUM_CONFIDENT_HORIZONTAL_LINES &&
    verticalLineCount >= MINIMUM_CONFIDENT_VERTICAL_LINES
  ) {
    return "detected";
  }

  if (horizontalLineCount > 0 || verticalLineCount > 0) {
    return "low-confidence";
  }

  return "failed";
}
