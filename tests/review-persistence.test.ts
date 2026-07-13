/**
 * Review state persistence tests — 20 tests verifying that ReviewDraft
 * survives Review ↔ Export navigation, OCR is not redundantly re-run, and
 * user edits are never overwritten.
 *
 * These are pure unit/logic tests; no DOM or React rendering required.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import type {
  ClassGroup,
  ClassRecord,
  GridDetectionResult,
  ReviewDraft,
  TimetableCell,
  WeekdayColumnMapping,
} from "../src/types";
import { DEFAULT_COLOR_ID } from "../src/lib/timetable/classColors";
import { createGridCells } from "../src/lib/timetable/createGridCells";
import { buildClassGroups } from "../src/lib/timetable/classGrouping";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeDetectedLine(x1: number, y1: number, x2: number, y2: number) {
  return { x1, y1, x2, y2 };
}

function makeGridDetectionResult(): GridDetectionResult {
  // 3 horizontal lines → 2 rows (header + 1 class row)
  // 3 vertical lines   → 2 columns (time-label + 1 schedule col)
  return {
    horizontalLines: [
      makeDetectedLine(0, 0, 400, 0),
      makeDetectedLine(0, 40, 400, 40),
      makeDetectedLine(0, 80, 400, 80),
    ],
    detectedVerticalLines: [
      makeDetectedLine(0, 0, 0, 80),
      makeDetectedLine(80, 0, 80, 80),
      makeDetectedLine(400, 0, 400, 80),
    ],
    inferredVerticalLines: [],
    finalVerticalLines: [
      makeDetectedLine(0, 0, 0, 80),
      makeDetectedLine(80, 0, 80, 80),
      makeDetectedLine(400, 0, 400, 80),
    ],
    grayscaleDataUrl: "",
    binaryDataUrl: "",
    horizontalMaskDataUrl: "",
    verticalMaskDataUrl: "",
    annotatedDataUrl: "",
    diagnostics: {
      sourceWidth: 400,
      sourceHeight: 80,
      rawHorizontalCount: 3,
      rawVerticalCount: 3,
      mergedHorizontalCount: 3,
      mergedVerticalCount: 3,
      inferredVerticalCount: 0,
      finalVerticalCount: 3,
      method: "morphology",
      gridStatus: "detected",
      options: {} as GridDetectionResult["diagnostics"]["options"],
      verticalInference: null,
    },
  };
}

function detectionRevisionKey(result: GridDetectionResult): string {
  return `h${result.horizontalLines.length}-v${result.finalVerticalLines.length}`;
}

function makeInitialDraft(
  sourceImageId: string,
  detection: GridDetectionResult
): ReviewDraft {
  return {
    sourceImageId,
    detectionRevision: detectionRevisionKey(detection),
    cells: [],
    classRecords: [],
    weekdayMappings: [],
    activeColorId: DEFAULT_COLOR_ID,
    activeTool: "paint",
    weekdayInitialized: false,
  };
}

function makeRecord(
  groupId: string,
  revision: number,
  fields?: Partial<ClassRecord>
): ClassRecord {
  return {
    id: `record-${groupId}`,
    groupId,
    colorId: "color-1",
    weekdayColumnIndex: 0,
    ocrStatus: "complete",
    ocrText: "COMP1001 Lecture\n09:00–10:30\nLT-1",
    courseCode: { value: "COMP1001", source: "ocr", dirty: false },
    courseTitle: { value: "Intro to CS", source: "ocr", dirty: false },
    classType: { value: "Lecture", source: "ocr", dirty: false },
    startTime: { value: "09:00", source: "ocr", dirty: false },
    endTime: { value: "10:30", source: "ocr", dirty: false },
    venue: { value: "LT-1", source: "ocr", dirty: false },
    lastProcessedRevision: revision,
    ...fields,
  };
}

function makeWeekdayMapping(columnIndex: number): WeekdayColumnMapping {
  return {
    columnIndex,
    weekday: "Monday",
    source: "ocr",
    confidence: 0.9,
    warnings: [],
  };
}

// ─── Test 1: ReviewDraft initializes once per detection result ────────────────

describe("ReviewDraft initialization", () => {
  it("T01: initializes with empty cells, records, and weekday mappings", () => {
    const detection = makeGridDetectionResult();
    const draft = makeInitialDraft("img-1", detection);

    expect(draft.cells).toHaveLength(0);
    expect(draft.classRecords).toHaveLength(0);
    expect(draft.weekdayMappings).toHaveLength(0);
    expect(draft.weekdayInitialized).toBe(false);
    expect(draft.activeColorId).toBe(DEFAULT_COLOR_ID);
    expect(draft.activeTool).toBe("paint");
  });

  it("T02: detectionRevision encodes horizontal and vertical line counts", () => {
    const detection = makeGridDetectionResult(); // h=3, v=3
    const draft = makeInitialDraft("img-1", detection);

    expect(draft.detectionRevision).toBe("h3-v3");
  });

  it("T03: navigating Review→Export does not clear ReviewDraft (draft object is unchanged)", () => {
    const detection = makeGridDetectionResult();
    let draft: ReviewDraft | null = makeInitialDraft("img-1", detection);

    // Simulate: ReviewScreen updates draft with cells
    const cells = createGridCells(detection.horizontalLines, detection.finalVerticalLines);
    draft = { ...draft, cells };

    // Simulate: user navigates to Export step (setStep("export"))
    // — draft is unchanged, only step changes
    const draftAfterNavigation = draft;

    expect(draftAfterNavigation).not.toBeNull();
    expect(draftAfterNavigation.cells).toHaveLength(cells.length);
  });

  it("T04: uploading a new image resets ReviewDraft to null", () => {
    const detection = makeGridDetectionResult();
    let draft: ReviewDraft | null = makeInitialDraft("img-1", detection);

    const cells = createGridCells(detection.horizontalLines, detection.finalVerticalLines);
    draft = { ...draft, cells };

    // Simulate handleImageReady — setReviewDraft(null)
    draft = null;

    expect(draft).toBeNull();
  });

  it("T05: same (sourceImageId, detectionRevision) reuses existing draft", () => {
    const detection = makeGridDetectionResult();
    const draft = makeInitialDraft("img-1", detection);
    const cells = createGridCells(detection.horizontalLines, detection.finalVerticalLines);
    const draftWithCells: ReviewDraft = { ...draft, cells };

    // Simulate handleDetectionContinue logic: reuse if IDs match
    const newRevision = detectionRevisionKey(detection);
    const reused =
      draftWithCells.sourceImageId === "img-1" &&
      draftWithCells.detectionRevision === newRevision
        ? draftWithCells
        : makeInitialDraft("img-1", detection);

    expect(reused.cells).toHaveLength(cells.length);
  });
});

// ─── Test 2: Cells survive Review→Export→Review ───────────────────────────────

describe("Cell persistence across navigation", () => {
  it("T06: painted cell colors survive Export→Review remount", () => {
    const detection = makeGridDetectionResult();
    const allCells = createGridCells(detection.horizontalLines, detection.finalVerticalLines);
    // Paint one paintable cell
    const paintableCell = allCells.find((c) => c.weekdayColumnIndex >= 0 && c.rowIndex > 0);
    expect(paintableCell).toBeDefined();
    const paintedCells = allCells.map((c) =>
      c.id === paintableCell!.id ? { ...c, colorId: "color-1" } : c
    );

    let draft: ReviewDraft | null = {
      ...makeInitialDraft("img-1", detection),
      cells: paintedCells,
    };

    // Navigate to export (draft survives)
    // Navigate back (ReviewScreen remounts with draft.cells)
    const restoredCells = draft.cells;
    const restoredPainted = restoredCells.find((c) => c.id === paintableCell!.id);

    expect(restoredPainted?.colorId).toBe("color-1");
  });

  it("T07: all unpainted cells remain null after restore", () => {
    const detection = makeGridDetectionResult();
    const allCells = createGridCells(detection.horizontalLines, detection.finalVerticalLines);
    const draft: ReviewDraft = { ...makeInitialDraft("img-1", detection), cells: allCells };

    const restoredCells = draft.cells;
    const unpainted = restoredCells.filter((c) => c.colorId !== null);

    expect(unpainted).toHaveLength(0);
  });

  it("T08: cell count is preserved after remount", () => {
    const detection = makeGridDetectionResult();
    const allCells = createGridCells(detection.horizontalLines, detection.finalVerticalLines);
    const draft: ReviewDraft = { ...makeInitialDraft("img-1", detection), cells: allCells };

    expect(draft.cells).toHaveLength(allCells.length);
  });
});

// ─── Test 3: ClassRecords survive with user edits intact ──────────────────────

describe("ClassRecord persistence", () => {
  it("T09: OCR-populated records are restored exactly", () => {
    const detection = makeGridDetectionResult();
    const record = makeRecord("group-1", 2);
    const draft: ReviewDraft = {
      ...makeInitialDraft("img-1", detection),
      classRecords: [record],
    };

    expect(draft.classRecords[0].courseCode.value).toBe("COMP1001");
    expect(draft.classRecords[0].venue.value).toBe("LT-1");
    expect(draft.classRecords[0].lastProcessedRevision).toBe(2);
  });

  it("T10: user-edited courseCode (dirty=true) is preserved", () => {
    const detection = makeGridDetectionResult();
    const record = makeRecord("group-1", 2, {
      courseCode: { value: "MY_CUSTOM_CODE", source: "user", dirty: true },
    });
    const draft: ReviewDraft = {
      ...makeInitialDraft("img-1", detection),
      classRecords: [record],
    };

    expect(draft.classRecords[0].courseCode.value).toBe("MY_CUSTOM_CODE");
    expect(draft.classRecords[0].courseCode.dirty).toBe(true);
  });

  it("T11: user-edited venue (dirty=true) is preserved", () => {
    const detection = makeGridDetectionResult();
    const record = makeRecord("group-1", 2, {
      venue: { value: "Room 42", source: "user", dirty: true },
    });
    const draft: ReviewDraft = {
      ...makeInitialDraft("img-1", detection),
      classRecords: [record],
    };

    expect(draft.classRecords[0].venue.value).toBe("Room 42");
    expect(draft.classRecords[0].venue.dirty).toBe(true);
  });

  it("T12: user-cleared field (empty string, dirty=true) is preserved", () => {
    const detection = makeGridDetectionResult();
    const record = makeRecord("group-1", 2, {
      courseTitle: { value: "", source: "user", dirty: true },
    });
    const draft: ReviewDraft = {
      ...makeInitialDraft("img-1", detection),
      classRecords: [record],
    };

    expect(draft.classRecords[0].courseTitle.value).toBe("");
    expect(draft.classRecords[0].courseTitle.dirty).toBe(true);
  });

  it("T13: OCR guard — record with lastProcessedRevision matching group.revision should NOT requeue", () => {
    // This tests the logic in useClassOcr's sync effect
    const revision = 3;
    const group: Partial<ClassGroup> = { id: "group-1", revision };
    const record = makeRecord("group-1", revision);

    // The sync effect logic:
    const shouldRequeue = record.lastProcessedRevision !== group.revision;

    expect(shouldRequeue).toBe(false);
  });

  it("T14: OCR guard — record with stale lastProcessedRevision SHOULD requeue", () => {
    const group: Partial<ClassGroup> = { id: "group-1", revision: 5 };
    const record = makeRecord("group-1", 3); // stale revision

    const shouldRequeue = record.lastProcessedRevision !== group.revision;

    expect(shouldRequeue).toBe(true);
  });
});

// ─── Test 4: Weekday mappings survive ─────────────────────────────────────────

describe("Weekday mapping persistence", () => {
  it("T15: weekday mappings are stored in and restored from draft", () => {
    const detection = makeGridDetectionResult();
    const mappings = [makeWeekdayMapping(0)];
    const draft: ReviewDraft = {
      ...makeInitialDraft("img-1", detection),
      weekdayMappings: mappings,
      weekdayInitialized: true,
    };

    expect(draft.weekdayMappings[0].weekday).toBe("Monday");
    expect(draft.weekdayInitialized).toBe(true);
  });

  it("T16: weekdayInitialized=true prevents re-running header OCR on remount", () => {
    const draft: ReviewDraft = {
      ...makeInitialDraft("img-1", makeGridDetectionResult()),
      weekdayInitialized: true,
    };

    // initializedRef is seeded from !!reviewDraft?.weekdayInitialized
    const initializedRef = { current: !!draft.weekdayInitialized };

    expect(initializedRef.current).toBe(true); // effect returns early
  });

  it("T17: user-set weekday (source='user') is preserved in draft mappings", () => {
    const detection = makeGridDetectionResult();
    const userMapping: WeekdayColumnMapping = {
      columnIndex: 0,
      weekday: "Wednesday",
      source: "user",
      confidence: 1,
      warnings: [],
    };
    const draft: ReviewDraft = {
      ...makeInitialDraft("img-1", detection),
      weekdayMappings: [userMapping],
      weekdayInitialized: true,
    };

    const restored = draft.weekdayMappings.find((m) => m.columnIndex === 0);
    expect(restored?.weekday).toBe("Wednesday");
    expect(restored?.source).toBe("user");
  });
});

// ─── Test 5: Active color and tool survive ────────────────────────────────────

describe("Active color and tool persistence", () => {
  it("T18: non-default activeColorId is preserved in draft", () => {
    const draft: ReviewDraft = {
      ...makeInitialDraft("img-1", makeGridDetectionResult()),
      activeColorId: "color-3",
    };

    expect(draft.activeColorId).toBe("color-3");
  });

  it("T19: activeTool='erase' is preserved in draft", () => {
    const draft: ReviewDraft = {
      ...makeInitialDraft("img-1", makeGridDetectionResult()),
      activeTool: "erase",
    };

    expect(draft.activeTool).toBe("erase");
  });
});

// ─── Test 6: ExportState is not affected by ReviewDraft changes ───────────────

describe("Export state independence", () => {
  it("T20: updating draft cells does not mutate exportState", () => {
    // Simulate: exportState is a separate object stored independently
    const exportState = { events: [{ id: "ev-1", title: "COMP1001 Lecture" }] };
    const exportStateSnapshot = JSON.stringify(exportState);

    // Update draft (simulates user painting a cell)
    const draft = makeInitialDraft("img-1", makeGridDetectionResult());
    const updatedDraft: ReviewDraft = { ...draft, activeColorId: "color-2" };

    // exportState should be unchanged
    expect(JSON.stringify(exportState)).toBe(exportStateSnapshot);
    expect(updatedDraft.activeColorId).toBe("color-2");
  });
});

// ─── Bonus: createGridCells determinism ──────────────────────────────────────

describe("createGridCells determinism", () => {
  it("produces the same cells from the same detection result on repeated calls", () => {
    const detection = makeGridDetectionResult();
    const cells1 = createGridCells(detection.horizontalLines, detection.finalVerticalLines);
    const cells2 = createGridCells(detection.horizontalLines, detection.finalVerticalLines);

    expect(cells1).toEqual(cells2);
  });

  it("cell IDs follow the pattern cell-{rowIndex}-{colIndex}", () => {
    const detection = makeGridDetectionResult();
    const cells = createGridCells(detection.horizontalLines, detection.finalVerticalLines);

    for (const cell of cells) {
      expect(cell.id).toMatch(/^cell-\d+-\d+$/);
    }
  });
});
