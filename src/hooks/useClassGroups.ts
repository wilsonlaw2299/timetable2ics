/**
 * useClassGroups
 *
 * Derives ClassGroups from the current cell state.
 * Returns sorted groups and a stable groups array.
 */

"use client";

import { useMemo } from "react";
import { buildClassGroups } from "@/src/lib/timetable/classGrouping";
import type { ClassGroup, TimetableCell } from "@/src/types";

export function useClassGroups(
  cells: TimetableCell[],
  existingGroups: ClassGroup[]
): ClassGroup[] {
  return useMemo(() => {
    const groups = buildClassGroups(cells, existingGroups);

    // Sort: weekday column → rowStart → x
    return groups.slice().sort((a, b) => {
      if (a.weekdayColumnIndex !== b.weekdayColumnIndex)
        return a.weekdayColumnIndex - b.weekdayColumnIndex;
      if (a.rowStart !== b.rowStart) return a.rowStart - b.rowStart;
      return a.x - b.x;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cells]);
}
