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

// ─── Helpers ──────────────────────────────────────────────────────────────────

function guessTermDates(): { startDate: string; endDate: string } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1; // 1-based
  // Semester 1: Sep – Dec; Semester 2: Jan – May
  if (month >= 8) {
    return {
      startDate: `${year}-09-01`,
      endDate: `${year}-12-20`,
    };
  }
  return {
    startDate: `${year}-01-13`,
    endDate: `${year}-05-10`,
  };
}

function classRecordToExportEvent(
  record: ClassRecord,
  mappingByColumn: Map<number, WeekdayColumnMapping>
): ExportEvent {
  const weekday =
    mappingByColumn.get(record.weekdayColumnIndex)?.weekday ?? "Monday";

  return {
    id: record.id,
    courseCode: record.courseCode.value,
    courseTitle: record.courseTitle.value,
    classType: record.classType.value,
    venue: record.venue.value,
    startTime: record.startTime.value,
    endTime: record.endTime.value,
    weekday,
    colorId: record.colorId,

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
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export interface UseExportStateReturn {
  state: ExportState;
  // Field mapping
  setFieldMapping: (fm: FieldMapping) => void;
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

export function useExportState(
  classRecords: ClassRecord[],
  mappingByColumn: Map<number, WeekdayColumnMapping>
): UseExportStateReturn {
  const term = useMemo(guessTermDates, []);

  // Convert class records to export events on mount
  const initialEvents = useMemo(
    () => classRecords.map((r) => classRecordToExportEvent(r, mappingByColumn)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [] // only on mount
  );

  const initialHolidays = useMemo(
    () => getHkHolidaysForRange(term.startDate, term.endDate),
    [term.startDate, term.endDate]
  );

  const [state, setState] = useState<ExportState>({
    events: initialEvents,
    fieldMapping: DEFAULT_FIELD_MAPPING,
    globalRecurrence: {
      ...DEFAULT_RECURRENCE_RULE,
      startDate: term.startDate,
      endDate: term.endDate,
    },
    term,
    holidays: initialHolidays,
    holidayAction: "skip",
  });

  const setFieldMapping = useCallback((fm: FieldMapping) => {
    setState((s) => ({ ...s, fieldMapping: fm }));
  }, []);

  const setGlobalRecurrence = useCallback((r: RecurrenceRule) => {
    setState((s) => ({ ...s, globalRecurrence: r }));
  }, []);

  const setTerm = useCallback((t: AcademicTerm) => {
    setState((s) => {
      const holidays = getHkHolidaysForRange(t.startDate, t.endDate);
      const updatedGlobal = {
        ...s.globalRecurrence,
        startDate: s.globalRecurrence.startDate || t.startDate,
        endDate: s.globalRecurrence.endDate || t.endDate,
      };
      return { ...s, term: t, holidays, globalRecurrence: updatedGlobal };
    });
  }, []);

  const setHolidays = useCallback((h: Holiday[]) => {
    setState((s) => ({ ...s, holidays: h }));
  }, []);

  const addHoliday = useCallback((h: Holiday) => {
    setState((s) => ({ ...s, holidays: [...s.holidays, h] }));
  }, []);

  const updateHoliday = useCallback((id: string, patch: Partial<Holiday>) => {
    setState((s) => ({
      ...s,
      holidays: s.holidays.map((h) => (h.id === id ? { ...h, ...patch } : h)),
    }));
  }, []);

  const removeHoliday = useCallback((id: string) => {
    setState((s) => ({
      ...s,
      holidays: s.holidays.filter((h) => h.id !== id),
    }));
  }, []);

  const reloadHolidaysForTerm = useCallback(() => {
    setState((s) => ({
      ...s,
      holidays: getHkHolidaysForRange(s.term.startDate, s.term.endDate),
    }));
  }, []);

  const setHolidayAction = useCallback((a: HolidayAction) => {
    setState((s) => ({ ...s, holidayAction: a }));
  }, []);

  const updateEvent = useCallback((id: string, patch: Partial<ExportEvent>) => {
    setState((s) => ({
      ...s,
      events: s.events.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    }));
  }, []);

  const getOccurrencesForEvent = useCallback(
    (id: string): string[] => {
      const event = state.events.find((e) => e.id === id);
      if (!event) return [];
      const rule =
        !event.followGlobalRecurrence && event.recurrenceOverride
          ? event.recurrenceOverride
          : state.globalRecurrence;
      return computeOccurrences({
        rule,
        weekday: event.weekday,
        termStart: state.term.startDate,
        termEnd: state.term.endDate,
        holidays: state.holidays,
        holidayAction: state.holidayAction,
      });
    },
    [state]
  );

  return {
    state,
    setFieldMapping,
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
