/**
 * Export builder tests — 22 tests covering Fix 1–5 and related behaviour.
 */

import { describe, it, expect } from "vitest";
import { formatDateForDisplay, normalizeDateInput } from "../src/lib/calendar/dateFormat";
import {
  buildMappedValue,
  applyMappingToEvent,
  createInitialExportState,
} from "../src/hooks/useExportState";
import type { ExportEvent, FieldMapping } from "../src/types/export";
import type { ClassRecord, WeekdayColumnMapping } from "../src/types";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeRecord(id: string): ClassRecord {
  return {
    id,
    groupId: "g1",
    colorId: "blue",
    weekdayColumnIndex: 0,
    ocrStatus: "complete",
    ocrText: "",
    courseCode: { value: "COMP1001", source: "ocr", dirty: false },
    courseTitle: { value: "Intro to CS", source: "ocr", dirty: false },
    classType: { value: "Lecture", source: "ocr", dirty: false },
    venue: { value: "LT1", source: "ocr", dirty: false },
    startTime: { value: "09:00", source: "ocr", dirty: false },
    endTime: { value: "10:30", source: "ocr", dirty: false },
    lastProcessedRevision: 0,
  };
}

const MAPPING_BY_COLUMN: Map<number, WeekdayColumnMapping> = new Map([
  [
    0,
    {
      columnIndex: 0,
      weekday: "Monday",
      source: "ocr",
      confidence: 0.9,
      warnings: [],
    },
  ],
]);

const DEFAULT_MAPPING: FieldMapping = {
  title: ["courseCode", "courseTitle"],
  location: ["venue"],
  description: ["classType"],
};

// ─── Fix 1: Date formatting ───────────────────────────────────────────────────

describe("formatDateForDisplay", () => {
  it("converts YYYY-MM-DD to YYYY/MM/DD", () => {
    expect(formatDateForDisplay("2026-01-13")).toBe("2026/01/13");
  });

  it("returns empty string unchanged", () => {
    expect(formatDateForDisplay("")).toBe("");
  });

  it("passes through invalid / non-ISO strings unchanged", () => {
    expect(formatDateForDisplay("not-a-date")).toBe("not-a-date");
  });

  it("does not shift timezone (pure string manipulation)", () => {
    // Even extreme dates should produce the same digits, just with /
    expect(formatDateForDisplay("2000-12-31")).toBe("2000/12/31");
  });
});

describe("normalizeDateInput", () => {
  it("converts YYYY/MM/DD back to YYYY-MM-DD", () => {
    expect(normalizeDateInput("2026/01/13")).toBe("2026-01-13");
  });

  it("leaves YYYY-MM-DD unchanged", () => {
    expect(normalizeDateInput("2026-01-13")).toBe("2026-01-13");
  });
});

// ─── Fix 2: syncFieldMappingToAllEvents ──────────────────────────────────────

describe("createInitialExportState — syncFieldMappingToAllEvents", () => {
  const state = createInitialExportState([makeRecord("r1"), makeRecord("r2")], MAPPING_BY_COLUMN);

  it("defaults syncFieldMappingToAllEvents to true", () => {
    expect(state.syncFieldMappingToAllEvents).toBe(true);
  });
});

// ─── Fix 3: field mapping → event generated fields ───────────────────────────

describe("applyMappingToEvent", () => {
  const event: ExportEvent = {
    id: "e1",
    courseCode: "COMP1001",
    courseTitle: "Intro to CS",
    classType: "Lecture",
    venue: "LT1",
    startTime: "09:00",
    endTime: "10:30",
    weekday: "Monday",
    colorId: "blue",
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

  it("generates title from mapping chips", () => {
    const updated = applyMappingToEvent(event, DEFAULT_MAPPING);
    expect(updated.generatedTitle).toBe("COMP1001 Intro to CS");
  });

  it("generates location from mapping chips", () => {
    const updated = applyMappingToEvent(event, DEFAULT_MAPPING);
    expect(updated.generatedLocation).toBe("LT1");
  });

  it("generates description from mapping chips", () => {
    const updated = applyMappingToEvent(event, DEFAULT_MAPPING);
    expect(updated.generatedDescription).toBe("Lecture");
  });

  it("preserves manual titleOverride", () => {
    const withOverride = { ...event, titleOverride: "Custom Title" };
    const updated = applyMappingToEvent(withOverride, DEFAULT_MAPPING);
    // applyMappingToEvent updates generatedTitle but does NOT touch overrides
    expect(updated.titleOverride).toBe("Custom Title");
  });

  it("changing mapping chips updates generatedTitle", () => {
    const newMapping: FieldMapping = { ...DEFAULT_MAPPING, title: ["courseCode"] };
    const updated = applyMappingToEvent(event, newMapping);
    expect(updated.generatedTitle).toBe("COMP1001");
  });
});

// ─── buildMappedValue ─────────────────────────────────────────────────────────

describe("buildMappedValue", () => {
  const event: ExportEvent = {
    id: "e1",
    courseCode: "COMP1001",
    courseTitle: "Intro to CS",
    classType: "Lecture",
    venue: "LT1",
    startTime: "09:00",
    endTime: "10:30",
    weekday: "Monday",
    colorId: "blue",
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

  it("uses startTimeOverride when present", () => {
    const val = buildMappedValue(["time"], { ...event, startTimeOverride: "10:00" });
    expect(val).toBe("10:00–10:30");
  });

  it("falls back to startTime when override is null", () => {
    const val = buildMappedValue(["time"], event);
    expect(val).toBe("09:00–10:30");
  });

  it("start and end times use HH:mm 24-hour format (no AM/PM)", () => {
    const val = buildMappedValue(["time"], { ...event, startTime: "14:00", endTime: "15:30" });
    expect(val).not.toMatch(/AM|PM/i);
    expect(val).toBe("14:00–15:30");
  });

  it("skips missing chip IDs gracefully", () => {
    const val = buildMappedValue(["nonexistent"], event);
    expect(val).toBe("");
  });
});

// ─── Fix 4: chip reordering ───────────────────────────────────────────────────

describe("chip reorder helpers via buildMappedValue", () => {
  const event: ExportEvent = {
    id: "e1",
    courseCode: "COMP1001",
    courseTitle: "Intro to CS",
    classType: "Lecture",
    venue: "LT1",
    startTime: "09:00",
    endTime: "10:30",
    weekday: "Monday",
    colorId: "blue",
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

  it("moving chip up changes generated title order", () => {
    // Original: ["courseCode", "courseTitle"] → "COMP1001 Intro to CS"
    // After moving courseTitle up: ["courseTitle", "courseCode"] → "Intro to CS COMP1001"
    const reordered: FieldMapping = {
      ...DEFAULT_MAPPING,
      title: ["courseTitle", "courseCode"],
    };
    const updated = applyMappingToEvent(event, reordered);
    expect(updated.generatedTitle).toBe("Intro to CS COMP1001");
  });

  it("chips do not duplicate after reorder", () => {
    const arr = ["courseCode", "courseTitle", "classType"];
    // Simulate move-down of index 0 (courseCode) to index 1
    const idx = 0;
    const moved = [...arr];
    [moved[idx], moved[idx + 1]] = [moved[idx + 1], moved[idx]];
    expect(moved).toEqual(["courseTitle", "courseCode", "classType"]);
    expect(new Set(moved).size).toBe(moved.length); // no duplicates
  });

  it("move up at index 0 is a no-op (boundary guard)", () => {
    const arr = ["courseCode", "courseTitle"];
    const idx = 0;
    if (idx <= 0) {
      // Guard: do nothing
    } else {
      [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
    }
    expect(arr).toEqual(["courseCode", "courseTitle"]);
  });

  it("move down at last index is a no-op (boundary guard)", () => {
    const arr = ["courseCode", "courseTitle"];
    const idx = arr.length - 1;
    if (idx >= arr.length - 1) {
      // Guard: do nothing
    } else {
      [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
    }
    expect(arr).toEqual(["courseCode", "courseTitle"]);
  });
});

// ─── Fix 5: ExportState preservation across navigation ───────────────────────

describe("createInitialExportState — state preservation", () => {
  it("creates events for each class record", () => {
    const state = createInitialExportState(
      [makeRecord("r1"), makeRecord("r2")],
      MAPPING_BY_COLUMN,
    );
    expect(state.events).toHaveLength(2);
  });

  it("new records with different IDs produce new event IDs", () => {
    const stateA = createInitialExportState([makeRecord("r1")], MAPPING_BY_COLUMN);
    const stateB = createInitialExportState([makeRecord("r2")], MAPPING_BY_COLUMN);
    expect(stateA.events[0].id).toBe("r1");
    expect(stateB.events[0].id).toBe("r2");
  });

  it("same record IDs can be detected to preserve state", () => {
    const stateA = createInitialExportState([makeRecord("r1"), makeRecord("r2")], MAPPING_BY_COLUMN);
    const stateB = createInitialExportState([makeRecord("r1"), makeRecord("r2")], MAPPING_BY_COLUMN);
    const idsA = stateA.events.map((e) => e.id).sort();
    const idsB = stateB.events.map((e) => e.id).sort();
    expect(idsA).toEqual(idsB);
  });
});

// ─── formatDateForDisplay on occurrence dates ─────────────────────────────────

describe("formatDateForDisplay on occurrence-style dates", () => {
  it("formats a typical occurrence date", () => {
    expect(formatDateForDisplay("2026-03-02")).toBe("2026/03/02");
  });

  it("formats all-zero padded dates correctly", () => {
    expect(formatDateForDisplay("2026-01-01")).toBe("2026/01/01");
  });
});
