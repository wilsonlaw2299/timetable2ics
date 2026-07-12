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
  it("startTime = 11:30 AM", () => expect(result.startTime.value).toBe("11:30 AM"));
  it("endTime = 12:15 PM", () => expect(result.endTime.value).toBe("12:15 PM"));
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
