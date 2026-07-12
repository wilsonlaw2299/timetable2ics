/**
 * Creates TimetableCell objects from detected grid boundaries.
 *
 * The first column (time-label column) and first row (weekday-header row)
 * are marked as non-paintable via weekdayColumnIndex === -1 or rowIndex === 0.
 *
 * Assumption: the leftmost vertical boundary is the left edge, the
 * second vertical boundary is the end of the time-label column, and
 * subsequent vertical boundaries delimit weekday columns.
 *
 * The topmost horizontal boundary is the top edge, and the second
 * horizontal boundary is the end of the weekday-header row.
 */

import type { DetectedLine, TimetableCell } from "@/src/types";

function extractCoordinates(
  lines: DetectedLine[],
  axis: "h" | "v"
): number[] {
  const coords = lines.map((l) => (axis === "h" ? l.y1 : l.x1));
  const unique = Array.from(new Set(coords));
  unique.sort((a, b) => a - b);
  return unique;
}

export function createGridCells(
  horizontalLines: DetectedLine[],
  verticalLines: DetectedLine[]
): TimetableCell[] {
  const yCoords = extractCoordinates(horizontalLines, "h");
  const xCoords = extractCoordinates(verticalLines, "v");

  if (yCoords.length < 2 || xCoords.length < 2) return [];

  const cells: TimetableCell[] = [];

  for (let rowIndex = 0; rowIndex < yCoords.length - 1; rowIndex++) {
    const y = yCoords[rowIndex];
    const cellHeight = yCoords[rowIndex + 1] - y;
    if (cellHeight <= 0) continue;

    for (let colIndex = 0; colIndex < xCoords.length - 1; colIndex++) {
      const x = xCoords[colIndex];
      const cellWidth = xCoords[colIndex + 1] - x;
      if (cellWidth <= 0) continue;

      // colIndex 0 = time-label column → weekdayColumnIndex -1 (not paintable)
      // rowIndex 0 = weekday-header row → weekdayColumnIndex -1 (not paintable)
      const isHeaderRow = rowIndex === 0;
      const isTimeLabelCol = colIndex === 0;
      const weekdayColumnIndex =
        isHeaderRow || isTimeLabelCol ? -1 : colIndex - 1;

      const id = `cell-${rowIndex}-${colIndex}`;
      cells.push({
        id,
        rowIndex,
        columnIndex: colIndex,
        weekdayColumnIndex,
        x,
        y,
        width: cellWidth,
        height: cellHeight,
        colorId: null,
      });
    }
  }

  return cells;
}
