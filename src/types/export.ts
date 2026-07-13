// ─── Export Builder Types ─────────────────────────────────────────────────────

/** Which field chips are placed in which ICS field slot */
export type IcsFieldSlot = "title" | "location" | "description";

/** A chip representing one data field from a ClassRecord */
export interface FieldChip {
  id: string; // e.g. "courseCode", "courseTitle", "classType", "venue", "time"
  label: string; // display label
  value: string; // current value for this event
}

/** The current chip→slot mapping (shared across all events unless overridden) */
export interface FieldMapping {
  title: string[]; // chip ids in order
  location: string[]; // chip ids in order
  description: string[]; // chip ids in order
}

/** Default field mapping */
export const DEFAULT_FIELD_MAPPING: FieldMapping = {
  title: ["courseTitle"],
  location: ["venue"],
  description: ["courseCode", "classType", "time"],
};

// ─── Holiday ─────────────────────────────────────────────────────────────────

export interface Holiday {
  id: string;
  date: string; // ISO date "YYYY-MM-DD"
  name: string;
  enabled: boolean; // false = ignored
}

/** What to do when a class falls on a holiday */
export type HolidayAction = "skip" | "move-next-week";

// ─── Recurrence ──────────────────────────────────────────────────────────────

export type RecurrenceType =
  | "none"
  | "weekly"
  | "biweekly"
  | "triweekly"
  | "monthly"
  | "custom";

export interface RecurrenceRule {
  type: RecurrenceType;
  /** ISO date strings for "none" mode — user-selected individual dates */
  specificDates: string[];
  /** For recurring modes: ISO date of first occurrence */
  startDate: string;
  /** For recurring modes: ISO date of last occurrence (inclusive) */
  endDate: string;
  /** For "custom": repeat every N weeks */
  intervalWeeks: number;
  /** Extra dates added outside the pattern */
  additionalDates: string[];
  /** Dates explicitly excluded from the pattern */
  excludedDates: string[];
}

export const DEFAULT_RECURRENCE_RULE: RecurrenceRule = {
  type: "weekly",
  specificDates: [],
  startDate: "",
  endDate: "",
  intervalWeeks: 1,
  additionalDates: [],
  excludedDates: [],
};

// ─── Export Event ─────────────────────────────────────────────────────────────

/** Reminder in minutes before event start */
export type ReminderMinutes = 0 | 10 | 15 | 30 | 60 | 120 | 1440 | null;

export interface ExportEvent {
  /** Matches ClassRecord.id */
  id: string;
  /** Snapshot of source data — not directly edited */
  courseCode: string;
  courseTitle: string;
  classType: string;
  venue: string;
  startTime: string; // "HH:MM"
  endTime: string; // "HH:MM"
  weekday: string; // e.g. "Monday"
  colorId: string;

  /** Overridable display fields */
  titleOverride: string | null;
  locationOverride: string | null;
  descriptionOverride: string | null;
  startTimeOverride: string | null;
  endTimeOverride: string | null;
  colorOverride: string | null;

  /** Whether to follow global recurrence or use per-event override */
  followGlobalRecurrence: boolean;
  recurrenceOverride: RecurrenceRule | null;

  reminder: ReminderMinutes;
}

// ─── Term ─────────────────────────────────────────────────────────────────────

export interface AcademicTerm {
  startDate: string; // ISO date
  endDate: string; // ISO date
}

// ─── Export State ─────────────────────────────────────────────────────────────

export interface ExportState {
  events: ExportEvent[];
  fieldMapping: FieldMapping;
  globalRecurrence: RecurrenceRule;
  term: AcademicTerm;
  holidays: Holiday[];
  holidayAction: HolidayAction;
}
