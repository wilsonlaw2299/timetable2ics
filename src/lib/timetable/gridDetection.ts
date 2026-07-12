/**
 * Grid detection using OpenCV.js.
 * Uses adaptive thresholding, morphological closing/opening, projection,
 * coordinate clustering, and a Hough fallback.
 */

import type {
  DetectedLine,
  GridDetectionDiagnostics,
  GridDetectionOptions,
  GridDetectionResult,
  GridStatus,
  StructuralGridLine,
  VerticalInferenceDiagnostics,
  InferredLineAttempt,
} from "@/src/types";

export const DEFAULT_DETECTION_OPTIONS: GridDetectionOptions = {
  adaptiveBlockSize: 15,
  adaptiveConstant: 10,
  horizontalKernelDivisor: 20,
  verticalKernelDivisor: 20,
  minimumHorizontalLengthRatio: 0.2,
  minimumVerticalLengthRatio: 0.2,
  coordinateMergeTolerance: 6,
  // Vertical-gap inference defaults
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

const HOUGH_THRESHOLD = 40;
const HOUGH_MIN_LINE_LENGTH_RATIO = 0.15;
const HOUGH_MAX_LINE_GAP = 25;
const HOUGH_ANGLE_TOLERANCE = 12;

const H_LINE_COLOR = [0, 200, 0, 255] as const;
const V_LINE_COLOR = [200, 0, 0, 255] as const;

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

    // Join small breaks before extracting vertical structures.
    const verticalClosed = register(new cv.Mat());
    const verticalCloseKernel = register(
      cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 9))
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
      "[Grid Detection] Merged vertical lines:",
      mergedVerticalCoordinates.length
    );

    let horizontalLines: DetectedLine[];
    let verticalLines: DetectedLine[];
    let method: GridDetectionDiagnostics["method"];

    const morphologyHasMinimumEvidence =
      mergedHorizontalCoordinates.length >= 2 &&
      mergedVerticalCoordinates.length >= 2;

    if (morphologyHasMinimumEvidence) {
      method = "morphology";
      horizontalLines = mergedHorizontalCoordinates.map((y) => ({
        x1: 0,
        y1: y,
        x2: width - 1,
        y2: y,
      }));
      verticalLines = mergedVerticalCoordinates.map((x) => ({
        x1: x,
        y1: 0,
        x2: x,
        y2: height - 1,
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
    if (
      longestRun >= minimumRunLength ||
      coverageRatio >= minimumCoverageRatio
    ) {
      acceptedColumns.push(x);
    }
  }

  return acceptedColumns;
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
