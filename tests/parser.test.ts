/**
 * parser.test.ts
 *
 * Unit tests for the deterministic course-information parser pipeline.
 * Run with: npx vitest run
 */

import { describe, it, expect } from "vitest";
import { normalizeOcrLines } from "../src/lib/ocr/normalizeOcrText";
import {
  matchCourseCode,
  matchCourseHeader,
  matchTimeRange,
  isShortVenueCode,
  looksLikeClassDescription,
} from "../src/lib/ocr/fieldPatterns";
import { classifyOcrLines } from "../src/lib/ocr/classifyOcrLines";
import { extractAllCandidates } from "../src/lib/ocr/extractFieldCandidates";
import { scoreCandidates } from "../src/lib/ocr/scoreFieldCandidates";
import { parseOcrResult, parseOcrResultFull } from "../src/lib/ocr/parseOcrResult";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function parse(text: string) {
  return parseOcrResultFull(text);
}

// ─── normalizeOcrLines ────────────────────────────────────────────────────────

describe("normalizeOcrLines", () => {
  it("removes blank lines and trims whitespace", () => {
    const lines = normalizeOcrLines("  STAT 2003AEF - L01  \n\n  FT Lecture  ");
    expect(lines).toHaveLength(2);
    expect(lines[0].normalizedText).toBe("STAT 2003AEF - L01");
    expect(lines[1].normalizedText).toBe("FT Lecture");
  });

  it("replaces en dash with hyphen", () => {
    const lines = normalizeOcrLines("STAT 2003AEF \u2013 L01");
    expect(lines[0].normalizedText).toBe("STAT 2003AEF - L01");
  });

  it("replaces em dash with hyphen", () => {
    const lines = normalizeOcrLines("STAT 2003AEF \u2014 L01");
    expect(lines[0].normalizedText).toBe("STAT 2003AEF - L01");
  });

  it("collapses repeated whitespace", () => {
    const lines = normalizeOcrLines("STAT   2003AEF  -  L01");
    expect(lines[0].normalizedText).toBe("STAT 2003AEF - L01");
  });

  it("preserves original line", () => {
    const raw = "STAT 2003AEF \u2013 L01";
    const lines = normalizeOcrLines(raw);
    expect(lines[0].rawText).toBe(raw);
  });

  it("preserves line order", () => {
    const lines = normalizeOcrLines("A\nB\nC");
    expect(lines.map((l) => l.normalizedText)).toEqual(["A", "B", "C"]);
  });
});

// ─── fieldPatterns ────────────────────────────────────────────────────────────

describe("matchCourseCode", () => {
  it("matches STAT 2003AEF", () => expect(matchCourseCode("STAT 2003AEF - L01")).toBe("STAT 2003AEF"));
  it("matches ENGG 2020", () => expect(matchCourseCode("ENGG 2020 - LT7")).toBe("ENGG 2020"));
  it("matches COMP2011", () => expect(matchCourseCode("COMP2011 - R301")).toBe("COMP2011"));
  it("matches MATH 1013", () => expect(matchCourseCode("MATH 1013 - 608")).toBe("MATH 1013"));
  it("matches ELTU1001", () => expect(matchCourseCode("ELTU1001")).toBe("ELTU1001"));
  it("does not match plain time", () => expect(matchCourseCode("09:00 - 10:50")).toBeNull());
  it("does not match L01", () => expect(matchCourseCode("L01")).toBeNull());
});

describe("matchCourseHeader", () => {
  it("parses STAT 2003AEF - L01", () => {
    const r = matchCourseHeader("STAT 2003AEF - L01");
    expect(r?.courseCodePart).toBe("STAT 2003AEF");
    expect(r?.venuePart).toBe("L01");
  });

  it("parses ENGG 2020 - LT7", () => {
    const r = matchCourseHeader("ENGG 2020 - LT7");
    expect(r?.courseCodePart).toBe("ENGG 2020");
    expect(r?.venuePart).toBe("LT7");
  });

  it("parses MATH 1013 - 608", () => {
    const r = matchCourseHeader("MATH 1013 - 608");
    expect(r?.courseCodePart).toBe("MATH 1013");
    expect(r?.venuePart).toBe("608");
  });

  it("returns null for time range", () => {
    expect(matchCourseHeader("09:00 - 10:50")).toBeNull();
  });
});

describe("matchTimeRange", () => {
  it("parses 09:00 - 10:50", () => {
    const r = matchTimeRange("09:00 - 10:50");
    expect(r?.startTime).toBe("09:00");
    expect(r?.endTime).toBe("10:50");
  });

  it("parses with AM/PM", () => {
    const r = matchTimeRange("11:30 AM - 12:15 PM");
    expect(r?.startTime).toBe("11:30 AM");
    expect(r?.endTime).toBe("12:15 PM");
  });

  it("parses en-dash variant", () => {
    const r = matchTimeRange("09:00\u201310:50");
    expect(r?.startTime).toBe("09:00");
    expect(r?.endTime).toBe("10:50");
  });

  it("does not match course header", () => {
    expect(matchTimeRange("STAT 2003AEF - L01")).toBeNull();
  });

  // ── Noise-tolerant matching ────────────────────────────────────────────────
  // OCR grid-line artifacts (i, {, TT, :, H) must not prevent time extraction.

  it("extracts time range when a single noise char precedes it", () => {
    const r = matchTimeRange("i 09:00 - 10:50");
    expect(r?.startTime).toBe("09:00");
    expect(r?.endTime).toBe("10:50");
  });

  it("extracts time range when a single noise char follows it", () => {
    const r = matchTimeRange("09:00 - 10:50 H");
    expect(r?.startTime).toBe("09:00");
    expect(r?.endTime).toBe("10:50");
  });

  it("extracts time range surrounded by noise chars", () => {
    const r = matchTimeRange("{ 11:00 - 12:50 }");
    expect(r?.startTime).toBe("11:00");
    expect(r?.endTime).toBe("12:50");
  });

  it("extracts time range with TT prefix noise", () => {
    const r = matchTimeRange("TT 09:30 - 11:20");
    expect(r?.startTime).toBe("09:30");
    expect(r?.endTime).toBe("11:20");
  });

  it("extracts time range with colon-only noise prefix", () => {
    const r = matchTimeRange(": 14:00 - 15:50");
    expect(r?.startTime).toBe("14:00");
    expect(r?.endTime).toBe("15:50");
  });

  it("extracts time range with H prefix noise", () => {
    const r = matchTimeRange("H 08:30 - 09:20");
    expect(r?.startTime).toBe("08:30");
    expect(r?.endTime).toBe("09:20");
  });

  it("extracts time range with AM/PM surrounded by noise", () => {
    const r = matchTimeRange("i 9:30 AM - 11:15 AM H");
    expect(r?.startTime).toBe("9:30 AM");
    expect(r?.endTime).toBe("11:15 AM");
  });

  it("extracts time range with en-dash and surrounding noise", () => {
    const r = matchTimeRange("{ 09:00\u201310:50 }");
    expect(r?.startTime).toBe("09:00");
    expect(r?.endTime).toBe("10:50");
  });

  it("returns the first time range when multiple appear on one line", () => {
    // Pathological case — returns earliest match
    const r = matchTimeRange("09:00 - 10:50 and 11:00 - 12:50");
    expect(r?.startTime).toBe("09:00");
    expect(r?.endTime).toBe("10:50");
  });

  it("still returns null when there is no time range at all", () => {
    expect(matchTimeRange("CBBA9004-1A")).toBeNull();
    expect(matchTimeRange("CPD-LG.17")).toBeNull();
    expect(matchTimeRange("FT Lecture")).toBeNull();
    expect(matchTimeRange("i { TT : H")).toBeNull();
  });
});

describe("isShortVenueCode", () => {
  it.each(["L01", "L02", "L10", "LT1", "LT7", "R301", "608", "702"])(
    "%s is a short venue code",
    (v) => expect(isShortVenueCode(v)).toBe(true)
  );
  it("FT Lecture is not a short venue code", () => {
    expect(isShortVenueCode("FT Lecture")).toBe(false);
  });
});

describe("looksLikeClassDescription", () => {
  it.each(["FT Lecture", "PT Lecture", "Interactive Tutorial", "Laboratory", "Classwork"])(
    "%s looks like class description",
    (v) => expect(looksLikeClassDescription(v)).toBe(true)
  );
  it("L01 does not look like class description", () => {
    expect(looksLikeClassDescription("L01")).toBe(false);
  });
});

// ─── classifyOcrLines ─────────────────────────────────────────────────────────

describe("classifyOcrLines", () => {
  it("classifies STAT 2003AEF - L01 as course-header", () => {
    const [line] = normalizeOcrLines("STAT 2003AEF - L01");
    const [classified] = classifyOcrLines([line]);
    expect(classified.role).toBe("course-header");
  });

  it("classifies FT Lecture as class-description", () => {
    const [line] = normalizeOcrLines("FT Lecture");
    const [classified] = classifyOcrLines([line]);
    expect(classified.role).toBe("class-description");
  });

  it("classifies 09:00 - 10:50 as time-range", () => {
    const [line] = normalizeOcrLines("09:00 - 10:50");
    const [classified] = classifyOcrLines([line]);
    expect(classified.role).toBe("time-range");
  });

  it("classifies L01 standalone as venue", () => {
    const [line] = normalizeOcrLines("L01");
    const [classified] = classifyOcrLines([line]);
    expect(classified.role).toBe("venue");
  });

  it("classifies 'Data Structures and Algorithms' as course-title", () => {
    const [line] = normalizeOcrLines("Data Structures and Algorithms");
    const [classified] = classifyOcrLines([line]);
    expect(classified.role).toBe("course-title");
  });
});

// ─── Full pipeline tests (required test cases) ────────────────────────────────

describe("parseOcrResultFull — Test 1", () => {
  const result = parse("STAT 2003AEF - L01\nFT Lecture\n09:00 - 10:50");

  it("courseCode = STAT 2003AEF", () => expect(result.courseCode.value).toBe("STAT 2003AEF"));
  it("courseTitle is empty", () => expect(result.courseTitle.value).toBe(""));
  it("classType = FT Lecture", () => expect(result.classType.value).toBe("FT Lecture"));
  it("startTime = 09:00", () => expect(result.startTime.value).toBe("09:00"));
  it("endTime = 10:50", () => expect(result.endTime.value).toBe("10:50"));
  it("venue = L01", () => expect(result.venue.value).toBe("L01"));
});

describe("parseOcrResultFull — Test 2", () => {
  const result = parse("ENGG 2020 - LT7\nInteractive Tutorial\n11:30 AM - 12:15 PM");

  it("courseCode = ENGG 2020", () => expect(result.courseCode.value).toBe("ENGG 2020"));
  it("courseTitle is empty", () => expect(result.courseTitle.value).toBe(""));
  it("classType = Interactive Tutorial", () => expect(result.classType.value).toBe("Interactive Tutorial"));
  it("startTime = 11:30 (normalized from 11:30 AM)", () => expect(result.startTime.value).toBe("11:30"));
  it("endTime = 12:15 (normalized from 12:15 PM)", () => expect(result.endTime.value).toBe("12:15"));
  it("venue = LT7", () => expect(result.venue.value).toBe("LT7"));
});

describe("parseOcrResultFull — Test 3", () => {
  const result = parse("COMP 2011 - R301\nData Structures and Algorithms\nFT Lecture\n14:00 - 15:50");

  it("courseCode = COMP 2011", () => expect(result.courseCode.value).toBe("COMP 2011"));
  it("courseTitle = Data Structures and Algorithms", () =>
    expect(result.courseTitle.value).toBe("Data Structures and Algorithms"));
  it("classType = FT Lecture", () => expect(result.classType.value).toBe("FT Lecture"));
  it("startTime = 14:00", () => expect(result.startTime.value).toBe("14:00"));
  it("endTime = 15:50", () => expect(result.endTime.value).toBe("15:50"));
  it("venue = R301", () => expect(result.venue.value).toBe("R301"));
});

describe("parseOcrResultFull — Test 4", () => {
  const result = parse("MATH 1013 - 608\nLaboratory\n09:00 - 10:50");

  it("courseCode = MATH 1013", () => expect(result.courseCode.value).toBe("MATH 1013"));
  it("courseTitle is empty", () => expect(result.courseTitle.value).toBe(""));
  it("classType = Laboratory", () => expect(result.classType.value).toBe("Laboratory"));
  it("startTime = 09:00", () => expect(result.startTime.value).toBe("09:00"));
  it("endTime = 10:50", () => expect(result.endTime.value).toBe("10:50"));
  it("venue = 608 (numeric venue from header)", () => expect(result.venue.value).toBe("608"));
});

describe("parseOcrResultFull — Test 5", () => {
  const result = parse("ELTU 1001\nClasswork\n14:30 - 15:15\nYasumoto Academic Park 607");

  it("courseCode = ELTU 1001", () => expect(result.courseCode.value).toBe("ELTU 1001"));
  it("courseTitle is empty", () => expect(result.courseTitle.value).toBe(""));
  it("classType = Classwork", () => expect(result.classType.value).toBe("Classwork"));
  it("startTime = 14:30", () => expect(result.startTime.value).toBe("14:30"));
  it("endTime = 15:15", () => expect(result.endTime.value).toBe("15:15"));
  it("venue = Yasumoto Academic Park 607", () =>
    expect(result.venue.value).toBe("Yasumoto Academic Park 607"));
});

// ─── Specific correctness assertions ─────────────────────────────────────────

describe("L01 is accepted as Venue after Course Header separator", () => {
  it("venue is L01", () => {
    const r = parse("STAT 2003AEF - L01\nFT Lecture\n09:00 - 10:50");
    expect(r.venue.value).toBe("L01");
  });

  it("L01 is NOT included in classType", () => {
    const r = parse("STAT 2003AEF - L01\nFT Lecture\n09:00 - 10:50");
    expect(r.classType.value).not.toContain("L01");
  });
});

describe("LT7 is accepted as Venue after Course Header separator", () => {
  it("venue is LT7", () => {
    const r = parse("ENGG 2020 - LT7\nInteractive Tutorial\n11:30 AM - 12:15 PM");
    expect(r.venue.value).toBe("LT7");
  });
});

describe("Numeric 608 is accepted as Venue from header", () => {
  it("venue is 608", () => {
    const r = parse("MATH 1013 - 608\nLaboratory\n09:00 - 10:50");
    expect(r.venue.value).toBe("608");
  });
});

describe("Course Header is NOT used as Course Title", () => {
  it("courseTitle is empty when no title line exists", () => {
    const r = parse("STAT 2003AEF - L01\nFT Lecture\n09:00 - 10:50");
    expect(r.courseTitle.value).toBe("");
    expect(r.courseTitle.value).not.toBe("STAT 2003AEF - L01");
  });
});

describe("Missing Course Title remains empty", () => {
  it("courseTitle is empty string", () => {
    const r = parse("ENGG 2020 - LT7\nInteractive Tutorial\n11:30 AM - 12:15 PM");
    expect(r.courseTitle.value).toBe("");
  });
});

describe("Low-confidence unknown lines remain unassigned", () => {
  it("single-word unknown line does not become course title", () => {
    const r = parse("MATH 1013 - 608\nLaboratory\n09:00 - 10:50\nABC");
    expect(r.courseTitle.value).toBe("");
  });
});

describe("Every selected field records source line indexes", () => {
  it("courseCode has at least one source line index", () => {
    const r = parse("STAT 2003AEF - L01\nFT Lecture\n09:00 - 10:50");
    expect(r.courseCode.sourceLineIndexes.length).toBeGreaterThan(0);
  });

  it("venue has at least one source line index", () => {
    const r = parse("STAT 2003AEF - L01\nFT Lecture\n09:00 - 10:50");
    expect(r.venue.sourceLineIndexes.length).toBeGreaterThan(0);
  });
});

describe("Legacy parseOcrResult returns EditableFieldState shape", () => {
  it("returns correct values", () => {
    const r = parseOcrResult("STAT 2003AEF - L01\nFT Lecture\n09:00 - 10:50");
    expect(r.courseCode.value).toBe("STAT 2003AEF");
    expect(r.venue.value).toBe("L01");
    expect(r.classType.value).toBe("FT Lecture");
    expect(r.courseCode.dirty).toBe(false);
    expect(r.courseCode.source).toBe("ocr");
  });

  it("attaches _diagnostics", () => {
    const r = parseOcrResult("STAT 2003AEF - L01\nFT Lecture\n09:00 - 10:50");
    expect(r._diagnostics).toBeDefined();
    expect(r._diagnostics?.venue.value).toBe("L01");
  });
});
// ─── Wrapped time-range parsing ───────────────────────────────────────────────

describe("wrapped OCR time ranges", () => {
  it("parses an AM/PM time range split after the separator", () => {
    const result = parse(
      [
        "PHED 1027 - H",
        "Lecture",
        "9:30AM -",
        "11:15AM",
        "Lingnan Stadium",
      ].join("\n")
    );

    expect(result.courseCode.value).toBe("PHED 1027");
    expect(result.courseTitle.value).toBe("");
    expect(result.classType.value).toBe("Lecture");
    expect(result.startTime.value).toBe("09:30");
    expect(result.endTime.value).toBe("11:15");
    expect(result.venue.value).toBe("Lingnan Stadium");
  });

  it("parses an AM/PM time range when the separator starts the next line", () => {
    const result = parse(
      [
        "PHED 1027 - H",
        "Lecture",
        "9:30AM",
        "- 11:15AM",
        "Lingnan Stadium",
      ].join("\n")
    );

    expect(result.courseCode.value).toBe("PHED 1027");
    expect(result.courseTitle.value).toBe("");
    expect(result.classType.value).toBe("Lecture");
    expect(result.startTime.value).toBe("09:30");
    expect(result.endTime.value).toBe("11:15");
    expect(result.venue.value).toBe("Lingnan Stadium");
  });

  it("parses a wrapped 24-hour time range", () => {
    const result = parse(
      [
        "COMP 2011 - LT7",
        "FT Lecture",
        "14:00 -",
        "15:50",
      ].join("\n")
    );

    expect(result.courseCode.value).toBe("COMP 2011");
    expect(result.courseTitle.value).toBe("");
    expect(result.classType.value).toBe("FT Lecture");
    expect(result.startTime.value).toBe("14:00");
    expect(result.endTime.value).toBe("15:50");
    expect(result.venue.value).toBe("LT7");
  });

  it("parses a wrapped time range with spaces before AM and PM", () => {
    const result = parse(
      [
        "ENGG 2020 - R301",
        "Tutorial",
        "9:30 AM -",
        "11:15 AM",
      ].join("\n")
    );

    expect(result.startTime.value).toBe("09:30");
    expect(result.endTime.value).toBe("11:15");
    expect(result.venue.value).toBe("R301");
  });

  it("does not fabricate a time range from one isolated time", () => {
    const result = parse(
      [
        "PHED 1027 - H",
        "Lecture",
        "11:15AM",
        "Lingnan Stadium",
      ].join("\n")
    );

    expect(result.startTime.value).toBe("");
    expect(result.endTime.value).toBe("");
  });

  it("does not interpret the course number as a time", () => {
    const result = parse(
      [
        "PHED 1027 - H",
        "Lecture",
        "Lingnan Stadium",
      ].join("\n")
    );

    expect(result.courseCode.value).toBe("PHED 1027");
    expect(result.startTime.value).toBe("");
    expect(result.endTime.value).toBe("");
  });
});

// ─── Venue candidate competition ─────────────────────────────────────────────

describe("venue candidate scoring and override", () => {
  it("selects Lingnan Stadium over a weak one-letter header suffix", () => {
    const result = parse(
      [
        "PHED 1027 - H",
        "Lecture",
        "9:30AM - 11:15AM",
        "Lingnan Stadium",
      ].join("\n")
    );

    expect(result.venue.value).toBe("Lingnan Stadium");
    expect(result.venue.value).not.toBe("H");
  });

  it("selects Lingnan Stadium when the time range is wrapped", () => {
    const result = parse(
      [
        "PHED 1027 - H",
        "Lecture",
        "9:30AM -",
        "11:15AM",
        "Lingnan Stadium",
      ].join("\n")
    );

    expect(result.venue.value).toBe("Lingnan Stadium");
  });

  it("allows a strong separate venue to override L01", () => {
    const result = parse(
      [
        "PHED 1027 - L01",
        "Lecture",
        "9:30AM - 11:15AM",
        "Lingnan Stadium",
      ].join("\n")
    );

    expect(result.venue.value).toBe("Lingnan Stadium");
  });

  it("retains L01 when no stronger separate venue exists", () => {
    const result = parse(
      [
        "STAT 2003AEF - L01",
        "FT Lecture",
        "09:00 - 10:50",
      ].join("\n")
    );

    expect(result.venue.value).toBe("L01");
  });

  it("retains LT7 when no stronger separate venue exists", () => {
    const result = parse(
      [
        "ENGG 2020 - LT7",
        "Interactive Tutorial",
        "11:30 AM - 12:15 PM",
      ].join("\n")
    );

    expect(result.venue.value).toBe("LT7");
  });

  it("retains R301 when no stronger separate venue exists", () => {
    const result = parse(
      [
        "COMP 2011 - R301",
        "FT Lecture",
        "14:00 - 15:50",
      ].join("\n")
    );

    expect(result.venue.value).toBe("R301");
  });

  it("retains numeric venue 608 when no stronger venue exists", () => {
    const result = parse(
      [
        "MATH 1013 - 608",
        "Laboratory",
        "09:00 - 10:50",
      ].join("\n")
    );

    expect(result.venue.value).toBe("608");
  });

  it("does not put the header suffix into classType", () => {
    const result = parse(
      [
        "PHED 1027 - H",
        "Lecture",
        "9:30AM - 11:15AM",
        "Lingnan Stadium",
      ].join("\n")
    );

    expect(result.classType.value).toBe("Lecture");
    expect(result.classType.value).not.toContain("H");
  });

  it("does not use Lingnan Stadium as courseTitle", () => {
    const result = parse(
      [
        "PHED 1027 - H",
        "Lecture",
        "9:30AM - 11:15AM",
        "Lingnan Stadium",
      ].join("\n")
    );

    expect(result.courseTitle.value).toBe("");
    expect(result.venue.value).toBe("Lingnan Stadium");
  });
});

// ─── PHED example end-to-end regression ──────────────────────────────────────

describe("PHED 1027 wrapped OCR regression", () => {
  const input = [
    "PHED 1027 - H",
    "Lecture",
    "9:30AM -",
    "11:15AM",
    "Lingnan Stadium",
  ].join("\n");

  const result = parse(input);

  it("extracts PHED 1027 as the course code", () => {
    expect(result.courseCode.value).toBe("PHED 1027");
  });

  it("leaves the course title empty", () => {
    expect(result.courseTitle.value).toBe("");
  });

  it("extracts Lecture as the class type", () => {
    expect(result.classType.value).toBe("Lecture");
  });

  it("reconstructs start time normalized to HH:mm", () => {
    expect(result.startTime.value).toBe("09:30");
  });

  it("reconstructs end time normalized to HH:mm", () => {
    expect(result.endTime.value).toBe("11:15");
  });

  it("selects Lingnan Stadium as the venue", () => {
    expect(result.venue.value).toBe("Lingnan Stadium");
  });

  it("does not select H as the venue", () => {
    expect(result.venue.value).not.toBe("H");
  });

  it("does not add H to the class type", () => {
    expect(result.classType.value).not.toContain("H");
  });

  it("records source lines for the reconstructed start time", () => {
    expect(result.startTime.sourceLineIndexes).toContain(2);
  });

  it("records both wrapped source lines for the time range", () => {
    expect(result.startTime.sourceLineIndexes).toEqual(
      expect.arrayContaining([2, 3])
    );

    expect(result.endTime.sourceLineIndexes).toEqual(
      expect.arrayContaining([2, 3])
    );
  });

  it("records the Lingnan Stadium source line", () => {
    expect(result.venue.sourceLineIndexes).toContain(4);
  });
});

// ─── Diagnostics for wrapped lines and venue alternatives ────────────────────

describe("wrapped time and venue diagnostics", () => {
  it("keeps the complete wrapped-time result in diagnostics", () => {
    const result = parse(
      [
        "PHED 1027 - H",
        "Lecture",
        "9:30AM -",
        "11:15AM",
        "Lingnan Stadium",
      ].join("\n")
    );

    const diagnosticText = result.classifiedLines
      .map((line) => line.normalizedText)
      .join("\n");

    expect(diagnosticText).toContain(
      "9:30AM - 11:15AM"
    );
  });

  it("classifies the reconstructed time as time-range", () => {
    const result = parse(
      [
        "PHED 1027 - H",
        "Lecture",
        "9:30AM -",
        "11:15AM",
        "Lingnan Stadium",
      ].join("\n")
    );

    const timeLine = result.classifiedLines.find(
      (line) =>
        line.normalizedText ===
        "9:30AM - 11:15AM"
    );

    expect(timeLine).toBeDefined();
    expect(timeLine?.role).toBe("time-range");
  });

  it("classifies Lingnan Stadium as venue", () => {
    const result = parse(
      [
        "PHED 1027 - H",
        "Lecture",
        "9:30AM -",
        "11:15AM",
        "Lingnan Stadium",
      ].join("\n")
    );

    const venueLine = result.classifiedLines.find(
      (line) =>
        line.normalizedText ===
        "Lingnan Stadium"
    );

    expect(venueLine).toBeDefined();
    expect(venueLine?.role).toBe("venue");
  });
});

// ─── Legacy parser compatibility for PHED example ────────────────────────────

describe("legacy parseOcrResult handles wrapped PHED example", () => {
  it("returns correct editable field values", () => {
    const result = parseOcrResult(
      [
        "PHED 1027 - H",
        "Lecture",
        "9:30AM -",
        "11:15AM",
        "Lingnan Stadium",
      ].join("\n")
    );

    expect(result.courseCode.value).toBe("PHED 1027");
    expect(result.courseTitle.value).toBe("");
    expect(result.classType.value).toBe("Lecture");
    expect(result.startTime.value).toBe("09:30");
    expect(result.endTime.value).toBe("11:15");
    expect(result.venue.value).toBe("Lingnan Stadium");
  });

  it("preserves OCR source and clean dirty state", () => {
    const result = parseOcrResult(
      [
        "PHED 1027 - H",
        "Lecture",
        "9:30AM -",
        "11:15AM",
        "Lingnan Stadium",
      ].join("\n")
    );

    expect(result.courseCode.source).toBe("ocr");
    expect(result.courseCode.dirty).toBe(false);
    expect(result.venue.source).toBe("ocr");
    expect(result.venue.dirty).toBe(false);
  });

  it("attaches PHED parser diagnostics", () => {
    const result = parseOcrResult(
      [
        "PHED 1027 - H",
        "Lecture",
        "9:30AM -",
        "11:15AM",
        "Lingnan Stadium",
      ].join("\n")
    );

    expect(result._diagnostics).toBeDefined();
    expect(
      result._diagnostics?.courseCode.value
    ).toBe("PHED 1027");

    expect(
      result._diagnostics?.venue.value
    ).toBe("Lingnan Stadium");
  });
});

// ─── Weekday remapping pure-function tests ───────────────────────────────────

import {
  remapWeekdaysFromAnchor,
  setColumnUnassigned,
  validateWeekdayMappings,
} from "../src/lib/timetable/weekdayDetection";
import type { WeekdayColumnMapping } from "../src/types/index";

function makeMappings(count: number, columnIndexes?: number[]): WeekdayColumnMapping[] {
  const indexes = columnIndexes ?? Array.from({ length: count }, (_, i) => i);
  return indexes.map((columnIndex) => ({
    columnIndex,
    weekday: null,
    source: "unknown" as const,
    confidence: 0,
    warnings: [],
  }));
}

describe("remapWeekdaysFromAnchor — Test 1: Set Column 3 (idx 2) to Wednesday", () => {
  // 5 columns (indexes 0–4), anchor = index 2 (third column) → Wednesday
  const result = remapWeekdaysFromAnchor(makeMappings(5), 2, "Wednesday");

  it("Column 1 is Monday", () => expect(result.find(m => m.columnIndex === 0)?.weekday).toBe("Monday"));
  it("Column 2 is Tuesday", () => expect(result.find(m => m.columnIndex === 1)?.weekday).toBe("Tuesday"));
  it("Column 3 is Wednesday", () => expect(result.find(m => m.columnIndex === 2)?.weekday).toBe("Wednesday"));
  it("Column 4 is Thursday", () => expect(result.find(m => m.columnIndex === 3)?.weekday).toBe("Thursday"));
  it("Column 5 is Friday", () => expect(result.find(m => m.columnIndex === 4)?.weekday).toBe("Friday"));
});

describe("remapWeekdaysFromAnchor — Test 2: Set Column 2 (idx 1) to Tuesday", () => {
  const result = remapWeekdaysFromAnchor(makeMappings(5), 1, "Tuesday");

  it("Column 1 is Monday", () => expect(result.find(m => m.columnIndex === 0)?.weekday).toBe("Monday"));
  it("Column 2 is Tuesday", () => expect(result.find(m => m.columnIndex === 1)?.weekday).toBe("Tuesday"));
  it("Column 3 is Wednesday", () => expect(result.find(m => m.columnIndex === 2)?.weekday).toBe("Wednesday"));
  it("Column 4 is Thursday", () => expect(result.find(m => m.columnIndex === 3)?.weekday).toBe("Thursday"));
  it("Column 5 is Friday", () => expect(result.find(m => m.columnIndex === 4)?.weekday).toBe("Friday"));
});

describe("remapWeekdaysFromAnchor — Test 3: Set Column 3 (idx 2) to Thursday", () => {
  const result = remapWeekdaysFromAnchor(makeMappings(5), 2, "Thursday");

  it("Column 1 is Tuesday", () => expect(result.find(m => m.columnIndex === 0)?.weekday).toBe("Tuesday"));
  it("Column 2 is Wednesday", () => expect(result.find(m => m.columnIndex === 1)?.weekday).toBe("Wednesday"));
  it("Column 3 is Thursday", () => expect(result.find(m => m.columnIndex === 2)?.weekday).toBe("Thursday"));
  it("Column 4 is Friday", () => expect(result.find(m => m.columnIndex === 3)?.weekday).toBe("Friday"));
  it("Column 5 is Saturday", () => expect(result.find(m => m.columnIndex === 4)?.weekday).toBe("Saturday"));
});

describe("remapWeekdaysFromAnchor — Test 4: Set Column 3 (idx 2) to Monday", () => {
  const result = remapWeekdaysFromAnchor(makeMappings(5), 2, "Monday");

  it("Column 1 is Unassigned (null)", () => expect(result.find(m => m.columnIndex === 0)?.weekday).toBeNull());
  it("Column 2 is Unassigned (null)", () => expect(result.find(m => m.columnIndex === 1)?.weekday).toBeNull());
  it("Column 3 is Monday", () => expect(result.find(m => m.columnIndex === 2)?.weekday).toBe("Monday"));
  it("Column 4 is Tuesday", () => expect(result.find(m => m.columnIndex === 3)?.weekday).toBe("Tuesday"));
  it("Column 5 is Wednesday", () => expect(result.find(m => m.columnIndex === 4)?.weekday).toBe("Wednesday"));
  it("Column 1 has out-of-range warning", () =>
    expect(result.find(m => m.columnIndex === 0)?.warnings[0]).toContain("Not enough earlier weekdays"));
  it("Column 2 has out-of-range warning", () =>
    expect(result.find(m => m.columnIndex === 1)?.warnings[0]).toContain("Not enough earlier weekdays"));
});

describe("remapWeekdaysFromAnchor — Test 5: Set Column 3 (idx 2) to Sunday", () => {
  const result = remapWeekdaysFromAnchor(makeMappings(5), 2, "Sunday");

  it("Column 1 is Friday", () => expect(result.find(m => m.columnIndex === 0)?.weekday).toBe("Friday"));
  it("Column 2 is Saturday", () => expect(result.find(m => m.columnIndex === 1)?.weekday).toBe("Saturday"));
  it("Column 3 is Sunday", () => expect(result.find(m => m.columnIndex === 2)?.weekday).toBe("Sunday"));
  it("Column 4 is Unassigned (null)", () => expect(result.find(m => m.columnIndex === 3)?.weekday).toBeNull());
  it("Column 5 is Unassigned (null)", () => expect(result.find(m => m.columnIndex === 4)?.weekday).toBeNull());
  it("Column 4 has out-of-range warning", () =>
    expect(result.find(m => m.columnIndex === 3)?.warnings[0]).toContain("Not enough later weekdays"));
});

describe("remapWeekdaysFromAnchor — Test 6: Gaps in raw column indexes", () => {
  // Gaps: raw indexes 1, 3, 4, 6, 7 — third column (idx 4) set to Wednesday
  const gappedMappings = makeMappings(5, [1, 3, 4, 6, 7]);
  const result = remapWeekdaysFromAnchor(gappedMappings, 4, "Wednesday");

  it("raw column 1 is Monday", () => expect(result.find(m => m.columnIndex === 1)?.weekday).toBe("Monday"));
  it("raw column 3 is Tuesday", () => expect(result.find(m => m.columnIndex === 3)?.weekday).toBe("Tuesday"));
  it("raw column 4 is Wednesday", () => expect(result.find(m => m.columnIndex === 4)?.weekday).toBe("Wednesday"));
  it("raw column 6 is Thursday", () => expect(result.find(m => m.columnIndex === 6)?.weekday).toBe("Thursday"));
  it("raw column 7 is Friday", () => expect(result.find(m => m.columnIndex === 7)?.weekday).toBe("Friday"));
});

describe("setColumnUnassigned — Test 7: Selecting Unassigned changes only one column", () => {
  const before = remapWeekdaysFromAnchor(makeMappings(5), 2, "Wednesday");
  const after = setColumnUnassigned(before, 2);

  it("column 2 (anchor) becomes null", () => expect(after.find(m => m.columnIndex === 2)?.weekday).toBeNull());
  it("column 0 stays Monday", () => expect(after.find(m => m.columnIndex === 0)?.weekday).toBe("Monday"));
  it("column 1 stays Tuesday", () => expect(after.find(m => m.columnIndex === 1)?.weekday).toBe("Tuesday"));
  it("column 3 stays Thursday", () => expect(after.find(m => m.columnIndex === 3)?.weekday).toBe("Thursday"));
  it("column 4 stays Friday", () => expect(after.find(m => m.columnIndex === 4)?.weekday).toBe("Friday"));
  it("unassigned column has export warning", () =>
    expect(after.find(m => m.columnIndex === 2)?.warnings[0]).toContain("Assign a weekday"));
});

describe("remapWeekdaysFromAnchor — Test 8: Original array is not mutated", () => {
  const original = makeMappings(5);
  const snapshot = original.map(m => ({ ...m }));
  remapWeekdaysFromAnchor(original, 2, "Wednesday");

  it("original weekdays are unchanged after remap", () => {
    for (let i = 0; i < original.length; i++) {
      expect(original[i].weekday).toBe(snapshot[i].weekday);
    }
  });

  it("original mapping objects are not mutated", () => {
    for (let i = 0; i < original.length; i++) {
      expect(original[i]).toEqual(snapshot[i]);
    }
  });
});

describe("remapWeekdaysFromAnchor — Test 9 & 10: User source and confidence", () => {
  const result = remapWeekdaysFromAnchor(makeMappings(5), 2, "Wednesday");

  it("every changed mapping has source 'user'", () => {
    for (const m of result) {
      if (m.weekday !== null) {
        expect(m.source).toBe("user");
      }
    }
  });

  it("every user-directed mapping has confidence 1", () => {
    for (const m of result) {
      expect(m.confidence).toBe(1);
    }
  });
});

describe("validateWeekdayMappings — Test 17: Duplicate mapping produces warning", () => {
  const duplicates: WeekdayColumnMapping[] = [
    { columnIndex: 0, weekday: "Monday", source: "ocr", confidence: 0.9, warnings: [] },
    { columnIndex: 1, weekday: "Monday", source: "ocr", confidence: 0.9, warnings: [] },
    { columnIndex: 2, weekday: "Wednesday", source: "ocr", confidence: 0.9, warnings: [] },
  ];
  const validated = validateWeekdayMappings(duplicates);

  it("first Monday column receives a duplicate warning", () =>
    expect(validated[0].warnings[0]).toContain("more than one column"));
  it("second Monday column also receives a duplicate warning", () =>
    expect(validated[1].warnings[0]).toContain("more than one column"));
  it("Wednesday column has no warnings", () =>
    expect(validated[2].warnings).toHaveLength(0));
});

describe("validateWeekdayMappings — Test 18: Unassigned weekday produces export warning", () => {
  const mappings: WeekdayColumnMapping[] = [
    { columnIndex: 0, weekday: null, source: "unknown", confidence: 0, warnings: [] },
    { columnIndex: 1, weekday: "Tuesday", source: "ocr", confidence: 0.9, warnings: [] },
  ];
  const validated = validateWeekdayMappings(mappings);

  it("unassigned column has a warning mentioning export", () =>
    expect(validated[0].warnings[0]).toMatch(/weekday.*export|export.*weekday/i));
  it("assigned column has no warnings", () =>
    expect(validated[1].warnings).toHaveLength(0));
});
