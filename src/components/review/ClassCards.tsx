"use client";

import { ClassCard } from "./ClassCard";
import type { ClassGroup, ClassRecord, WeekdayColumnMapping, WeekdayName } from "@/src/types";

interface ClassCardsProps {
  classGroups: ClassGroup[];
  classRecords: ClassRecord[];
  weekdayMappingByColumn: Map<number, WeekdayColumnMapping>;
  onFieldChange: (
    recordId: string,
    field: "courseCode" | "courseTitle" | "classType" | "startTime" | "endTime" | "venue",
    value: string
  ) => void;
  onRetryOcr: (recordId: string) => void;
  onWeekdayChange: (columnIndex: number, weekday: WeekdayName | null) => void;
  onColorChange: (groupId: string, colorId: string) => void;
}

export function ClassCards({
  classGroups,
  classRecords,
  weekdayMappingByColumn,
  onFieldChange,
  onRetryOcr,
  onWeekdayChange,
  onColorChange,
}: ClassCardsProps) {
  if (classGroups.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-700 p-8 text-center">
        <p className="text-sm text-gray-400 dark:text-gray-500">
          Paint timetable cells above to create class cards here.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {classGroups.map((group, index) => {
        const record = classRecords.find((r) => r.groupId === group.id);
        if (!record) return null;
        const mapping = weekdayMappingByColumn.get(group.weekdayColumnIndex);
        const weekdayLabel = mapping?.weekday ?? "Unassigned";
        const weekdayUnassigned = !mapping?.weekday;
        return (
          <ClassCard
            key={group.id}
            group={group}
            record={record}
            cardNumber={index + 1}
            weekdayLabel={weekdayLabel}
            weekdayUnassigned={weekdayUnassigned}
            onFieldChange={onFieldChange}
            onRetryOcr={onRetryOcr}
            onWeekdayChange={onWeekdayChange}
            onColorChange={onColorChange}
          />
        );
      })}
    </div>
  );
}

