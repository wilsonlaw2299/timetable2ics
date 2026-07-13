"use client";

import { useState, useCallback, useMemo } from "react";
import type { ClassRecord, WeekdayColumnMapping } from "@/src/types";
import type {
  ExportEvent,
  ExportState,
  FieldMapping,
  RecurrenceRule,
  Holiday,
  HolidayAction,
  AcademicTerm,
  ReminderMinutes,
} from "@/src/types/export";
import { DEFAULT_FIELD_MAPPING, DEFAULT_RECURRENCE_RULE } from "@/src/types/export";
import { getHkHolidaysForRange } from "@/src/lib/calendar/hkHolidays";
import { computeOccurrences } from "@/src/lib/calendar/recurrence";

// ─── Field-value generator ────────────────────────────────────────────────────

/**
 * Build the value for one ICS slot from a list of chip IDs and an event's
 * source data.  Pure function — no side effects.
 */
export function buildMappedValue(
  chipIds: string[],
  event: Pick<ExportEvent, "courseCode" | "courseTitle" | "classType" | "venue" | "startTime" | "endTime" | "startTimeOverride" | "endTimeOverride">
): string {
  const start = event.startTimeOverride ?? event.startTime;
  const end = event.endTimeOverride ?? event.endTime;
  const map: Record<string, string> = {
    courseCode: event.courseCode,
    courseTitle: event.courseTitle,
    classType: event.classType,
    venue: event.venue,
    time: `${start}–${end}`,
  };
  return chipIds.map((id) => map[id] ?? "").filter(Boolean).join(" ");
}

/**
 * Regenerate the three generated fields for one event given the current mapping.
 * Does NOT overwrite manual overrides.
 */
export function applyMappingToEvent(
  event: ExportEvent,
  mapping: FieldMapping
): ExportEvent {
  return {
    ...event,
    generatedTitle: buildMappedValue(mapping.title, event),
    generatedLocation: buildMappedValue(mapping.location, event),
    generatedDescription: buildMappedValue(mapping.description, event),
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function guessTermDates(): { startDate: string; endDate: string } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1; // 1-based
  // Semester 1: Sep – Dec; Semester 2: Jan – May
  if (month >= 8) {
    return { startDate: `${year}-09-01`, endDate: `${year}-12-20` };
  }
  return { startDate: `${year}-01-13`, endDate: `${year}-05-10` };
}

function classRecordToExportEvent(
  record: ClassRecord,
  mappingByColumn: Map<number, WeekdayColumnMapping>,
  mapping: FieldMapping
): ExportEvent {
  const weekday =
    mappingByColumn.get(record.weekdayColumnIndex)?.weekday ?? "Monday";

  const base: ExportEvent = {
    id: record.id,
    courseCode: record.courseCode.value,
    courseTitle: record.courseTitle.value,
    classType: record.classType.value,
    venue: record.venue.value,
    startTime: record.startTime.value,
    endTime: record.endTime.value,
    weekday,
    colorId: record.colorId,

    ocrCropDataUrl: record.ocrCropDataUrl,
    rawOcrText: record.ocrText || undefined,

    generatedTitle: "",
    generatedLocation: "",
    generatedDescription: "",

    titleOverride: null,
    locationOverride: null,
    descriptionOverride: null,
    startTimeOverride: null,
    endTimeOverride: null,
    colorOverride: null,

    followGlobalRecurrence: true,
    recurrenceOverride: null,

    reminder: 10,
  };
  return applyMappingToEvent(base, mapping);
}

// ─── Public initializer ───────────────────────────────────────────────────────

/**
 * Build an initial ExportState from ClassRecords.
 * Call this exactly once per timetable session (owned by page.tsx).
 */
export function createInitialExportState(
  classRecords: ClassRecord[],
  mappingByColumn: Map<number, WeekdayColumnMapping>
): ExportState {
  const term = guessTermDates();
  const mapping = DEFAULT_FIELD_MAPPING;
  const events = classRecords.map((r) =>
    classRecordToExportEvent(r, mappingByColumn, mapping)
  );
  return {
    events,
    fieldMapping: mapping,
    syncFieldMappingToAllEvents: true,
    globalRecurrence: {
      ...DEFAULT_RECURRENCE_RULE,
      startDate: term.startDate,
      endDate: term.endDate,
    },
    term,
    holidays: getHkHolidaysForRange(term.startDate, term.endDate),
    holidayAction: "skip",
  };
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export interface UseExportStateReturn {
  state: ExportState;
  // Field mapping
  setFieldMapping: (fm: FieldMapping, selectedEventId?: string | null) => void;
  setSyncFieldMapping: (enabled: boolean) => void;
  regenerateEventFromMapping: (eventId: string) => void;
  // Global recurrence
  setGlobalRecurrence: (r: RecurrenceRule) => void;
  // Term
  setTerm: (t: AcademicTerm) => void;
  // Holidays
  setHolidays: (h: Holiday[]) => void;
  addHoliday: (h: Holiday) => void;
  updateHoliday: (id: string, patch: Partial<Holiday>) => void;
  removeHoliday: (id: string) => void;
  reloadHolidaysForTerm: () => void;
  setHolidayAction: (a: HolidayAction) => void;
  // Events
  updateEvent: (id: string, patch: Partial<ExportEvent>) => void;
  // Preview
  getOccurrencesForEvent: (id: string) => string[];
}

/**
 * useExportState — manages an already-initialized ExportState.
 * The state is passed in (owned by page.tsx) so it persists across navigation.
 */
export function useExportState(
  externalState: ExportState,
  onStateChange: (s: ExportState) => void
): UseExportStateReturn {
  // Thin wrapper: all mutations go through onStateChange so the owner (page.tsx)
  // holds the single source of truth.
  function update(updater: (s: ExportState) => ExportState) {
    onStateChange(updater(externalState));
  }

  const setFieldMapping = useCallback(
    (fm: FieldMapping, selectedEventId?: string | null) => {
      update((s) => {
        const events = s.syncFieldMappingToAllEvents
          ? s.events.map((e) => applyMappingToEvent(e, fm))
          : s.events.map((e) =>
              e.id === selectedEventId ? applyMappingToEvent(e, fm) : e
            );
        return { ...s, fieldMapping: fm, events };
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [externalState, onStateChange]
  );

  const setSyncFieldMapping = useCallback(
    (enabled: boolean) => {
      update((s) => ({ ...s, syncFieldMappingToAllEvents: enabled }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [externalState, onStateChange]
  );

  const regenerateEventFromMapping = useCallback(
    (eventId: string) => {
      update((s) => ({
        ...s,
        events: s.events.map((e) =>
          e.id === eventId ? applyMappingToEvent(e, s.fieldMapping) : e
        ),
      }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [externalState, onStateChange]
  );

  const setGlobalRecurrence = useCallback(
    (r: RecurrenceRule) => {
      update((s) => ({ ...s, globalRecurrence: r }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [externalState, onStateChange]
  );

  const setTerm = useCallback(
    (t: AcademicTerm) => {
      update((s) => {
        const holidays = getHkHolidaysForRange(t.startDate, t.endDate);
        const updatedGlobal = {
          ...s.globalRecurrence,
          startDate: s.globalRecurrence.startDate || t.startDate,
          endDate: s.globalRecurrence.endDate || t.endDate,
        };
        return { ...s, term: t, holidays, globalRecurrence: updatedGlobal };
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [externalState, onStateChange]
  );

  const setHolidays = useCallback(
    (h: Holiday[]) => update((s) => ({ ...s, holidays: h })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [externalState, onStateChange]
  );

  const addHoliday = useCallback(
    (h: Holiday) => update((s) => ({ ...s, holidays: [...s.holidays, h] })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [externalState, onStateChange]
  );

  const updateHoliday = useCallback(
    (id: string, patch: Partial<Holiday>) => {
      update((s) => ({
        ...s,
        holidays: s.holidays.map((h) => (h.id === id ? { ...h, ...patch } : h)),
      }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [externalState, onStateChange]
  );

  const removeHoliday = useCallback(
    (id: string) => {
      update((s) => ({
        ...s,
        holidays: s.holidays.filter((h) => h.id !== id),
      }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [externalState, onStateChange]
  );

  const reloadHolidaysForTerm = useCallback(
    () => {
      update((s) => ({
        ...s,
        holidays: getHkHolidaysForRange(s.term.startDate, s.term.endDate),
      }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [externalState, onStateChange]
  );

  const setHolidayAction = useCallback(
    (a: HolidayAction) => update((s) => ({ ...s, holidayAction: a })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [externalState, onStateChange]
  );

  const updateEvent = useCallback(
    (id: string, patch: Partial<ExportEvent>) => {
      update((s) => ({
        ...s,
        events: s.events.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [externalState, onStateChange]
  );

  const getOccurrencesForEvent = useCallback(
    (id: string): string[] => {
      const event = externalState.events.find((e) => e.id === id);
      if (!event) return [];
      const rule =
        !event.followGlobalRecurrence && event.recurrenceOverride
          ? event.recurrenceOverride
          : externalState.globalRecurrence;
      return computeOccurrences({
        rule,
        weekday: event.weekday,
        termStart: externalState.term.startDate,
        termEnd: externalState.term.endDate,
        holidays: externalState.holidays,
        holidayAction: externalState.holidayAction,
      });
    },
    [externalState]
  );

  return {
    state: externalState,
    setFieldMapping,
    setSyncFieldMapping,
    regenerateEventFromMapping,
    setGlobalRecurrence,
    setTerm,
    setHolidays,
    addHoliday,
    updateHoliday,
    removeHoliday,
    reloadHolidaysForTerm,
    setHolidayAction,
    updateEvent,
    getOccurrencesForEvent,
  };
}

