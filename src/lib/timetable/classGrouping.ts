/**
 * Groups connected same-color cells in the same weekday column into ClassGroups.
 *
 * Connectivity: four-direction adjacency (up/down/left/right).
 * Cells from different weekday columns are never merged.
 * Cells with colorId === null are skipped.
 */

import type { ClassGroup, TimetableCell } from "@/src/types";

function buildAdjacencyKey(rowIndex: number, colIndex: number): string {
  return `${rowIndex},${colIndex}`;
}

export function buildClassGroups(
  cells: TimetableCell[],
  existingGroups: ClassGroup[]
): ClassGroup[] {
  // Index cells for fast neighbour lookup
  const cellMap = new Map<string, TimetableCell>();
  for (const cell of cells) {
    cellMap.set(buildAdjacencyKey(cell.rowIndex, cell.columnIndex), cell);
  }

  const painted = cells.filter((c) => c.colorId !== null && c.weekdayColumnIndex >= 0);
  const visited = new Set<string>();
  const groups: ClassGroup[] = [];

  // Build a stable ID map from existing groups so we can reuse IDs
  // keyed by the smallest cell id in the group (stable anchor).
  const existingIdByAnchor = new Map<string, string>();
  for (const g of existingGroups) {
    if (g.cellIds.length > 0) {
      existingIdByAnchor.set(g.cellIds[0], g.id);
    }
  }

  let groupCounter = 0;

  for (const startCell of painted) {
    const key = buildAdjacencyKey(startCell.rowIndex, startCell.columnIndex);
    if (visited.has(key)) continue;

    // BFS flood fill
    const queue: TimetableCell[] = [startCell];
    const groupCells: TimetableCell[] = [];
    visited.add(key);

    while (queue.length > 0) {
      const current = queue.shift()!;
      groupCells.push(current);

      const neighbours = [
        cellMap.get(buildAdjacencyKey(current.rowIndex - 1, current.columnIndex)),
        cellMap.get(buildAdjacencyKey(current.rowIndex + 1, current.columnIndex)),
        cellMap.get(buildAdjacencyKey(current.rowIndex, current.columnIndex - 1)),
        cellMap.get(buildAdjacencyKey(current.rowIndex, current.columnIndex + 1)),
      ];

      for (const neighbour of neighbours) {
        if (!neighbour) continue;
        const nKey = buildAdjacencyKey(neighbour.rowIndex, neighbour.columnIndex);
        if (visited.has(nKey)) continue;
        if (neighbour.colorId !== current.colorId) continue;
        if (neighbour.weekdayColumnIndex !== current.weekdayColumnIndex) continue;
        visited.add(nKey);
        queue.push(neighbour);
      }
    }

    // Sort cell IDs for stable anchor
    const cellIds = groupCells
      .map((c) => c.id)
      .sort();

    const left = Math.min(...groupCells.map((c) => c.x));
    const top = Math.min(...groupCells.map((c) => c.y));
    const right = Math.max(...groupCells.map((c) => c.x + c.width));
    const bottom = Math.max(...groupCells.map((c) => c.y + c.height));

    const rowStart = Math.min(...groupCells.map((c) => c.rowIndex));
    const rowEnd = Math.max(...groupCells.map((c) => c.rowIndex));

    // Reuse existing ID if we can match the anchor
    const anchor = cellIds[0];
    const existingId = existingIdByAnchor.get(anchor);
    const existingGroup = existingGroups.find((g) => g.id === existingId);
    const id = existingId ?? `group-${++groupCounter}-${Date.now()}`;

    // Determine if the group has changed (bounds or membership)
    const prevRevision = existingGroup?.revision ?? 0;
    const boundsChanged =
      !existingGroup ||
      existingGroup.x !== left ||
      existingGroup.y !== top ||
      existingGroup.width !== right - left ||
      existingGroup.height !== bottom - top ||
      existingGroup.cellIds.length !== cellIds.length;

    groups.push({
      id,
      colorId: startCell.colorId!,
      weekdayColumnIndex: startCell.weekdayColumnIndex,
      cellIds,
      rowStart,
      rowEnd,
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
      revision: boundsChanged ? prevRevision + 1 : prevRevision,
    });
  }

  return groups;
}
