"use client";

/**
 * ScheduleView — Google Calendar Schedule List style.
 * Shows a representative weekly schedule grouped by weekday (Mon–Sun).
 * No dates are displayed — only weekday names.
 * All seven weekday sections are always rendered (empty ones show nothing).
 * Clicking an event fires onSelectEvent.
 */

import { useMemo } from "react";
import type { ExportEvent, ExportState, FieldMapping } from "@/src/types/export";
import { CLASS_COLORS } from "@/src/lib/timetable/classColors";

interface ScheduleViewProps {
  state: ExportState;
  selectedEventId: string | null;
  onSelectEvent: (id: string) => void;
}

const ORDERED_WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

const WEEKDAY_SHORT: Record<string, string> = {
  Monday: "Mon",
  Tuesday: "Tue",
  Wednesday: "Wed",
  Thursday: "Thu",
  Friday: "Fri",
  Saturday: "Sat",
  Sunday: "Sun",
};

function buildFieldValue(event: ExportEvent, chipIds: string[]): string {
  const map: Record<string, string> = {
    courseCode: event.courseCode,
    courseTitle: event.courseTitle,
    classType: event.classType,
    venue: event.venue,
    time: `${event.startTimeOverride ?? event.startTime}–${event.endTimeOverride ?? event.endTime}`,
  };
  return chipIds.map((id) => map[id] ?? "").filter(Boolean).join(" ");
}

export function buildEventTitle(event: ExportEvent, mapping: FieldMapping): string {
  if (event.titleOverride !== null) return event.titleOverride;
  return buildFieldValue(event, mapping.title) || "(No Title)";
}

function buildEventLocation(event: ExportEvent, mapping: FieldMapping): string {
  if (event.locationOverride !== null) return event.locationOverride;
  return buildFieldValue(event, mapping.location);
}

export function ScheduleView({
  state,
  selectedEventId,
  onSelectEvent,
}: ScheduleViewProps) {
  const { events, fieldMapping } = state;

  // Group events by weekday — one entry per event, no recurrence expansion
  const eventsByWeekday = useMemo(() => {
    const map = new Map<string, ExportEvent[]>();
    for (const wd of ORDERED_WEEKDAYS) map.set(wd, []);
    for (const event of events) {
      const wd = event.weekday;
      if (!map.has(wd)) map.set(wd, []);
      map.get(wd)!.push(event);
    }
    // Sort each day's events by startTime
    for (const [, evts] of map) {
      evts.sort((a, b) => {
        const at = a.startTimeOverride ?? a.startTime;
        const bt = b.startTimeOverride ?? b.startTime;
        return at.localeCompare(bt);
      });
    }
    return map;
  }, [events]);

  return (
    <div className="space-y-1">
      {ORDERED_WEEKDAYS.map((wd) => {
        const dayEvents = eventsByWeekday.get(wd) ?? [];
        return (
          <div key={wd}>
            {/* Weekday header */}
            <div className="flex items-center gap-3 py-2">
              <span className="w-10 shrink-0 text-xs font-semibold text-gray-500 dark:text-gray-400">
                {WEEKDAY_SHORT[wd]}
              </span>
              <div className="flex-1 h-px bg-gray-100 dark:bg-gray-800" />
            </div>

            {/* Events for this day */}
            <div className="space-y-1.5 pb-1 pl-0">
              {dayEvents.length === 0 ? null : (
                dayEvents.map((event) => (
                  <div key={event.id} className="flex gap-3 items-start">
                    <span className="w-10 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <EventChip
                        event={event}
                        mapping={fieldMapping}
                        isSelected={selectedEventId === event.id}
                        onClick={() => onSelectEvent(event.id)}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── EventChip ────────────────────────────────────────────────────────────────

interface EventChipProps {
  event: ExportEvent;
  mapping: FieldMapping;
  isSelected: boolean;
  onClick: () => void;
}

function EventChip({ event, mapping, isSelected, onClick }: EventChipProps) {
  const color = CLASS_COLORS.find((c) => c.id === (event.colorOverride ?? event.colorId));
  const title = buildEventTitle(event, mapping);
  const location = buildEventLocation(event, mapping);
  const startTime = event.startTimeOverride ?? event.startTime;
  const endTime = event.endTimeOverride ?? event.endTime;

  return (
    <button
      onClick={onClick}
      className={[
        "w-full text-left rounded-lg px-3 py-2 flex items-start gap-3 transition-all",
        "border focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
        isSelected
          ? "border-blue-500 shadow-md ring-1 ring-blue-300 dark:ring-blue-700"
          : "border-transparent hover:border-gray-200 dark:hover:border-gray-700 hover:shadow-sm",
      ].join(" ")}
      style={{
        backgroundColor: color?.fill ?? "#f3f4f6",
        borderColor: isSelected ? undefined : color?.stroke ?? "transparent",
      }}
    >
      {/* Color stripe */}
      <div
        className="w-1 rounded-full shrink-0 self-stretch min-h-[24px]"
        style={{ backgroundColor: color?.stroke ?? "#9ca3af" }}
      />

      <div className="flex-1 min-w-0">
        <p
          className="text-sm font-semibold leading-tight truncate"
          style={{ color: color?.textColor ?? "#111827" }}
        >
          {title}
        </p>
        <p
          className="text-xs mt-0.5 opacity-80"
          style={{ color: color?.textColor ?? "#374151" }}
        >
          {startTime} – {endTime}
          {location ? ` · ${location}` : ""}
        </p>
      </div>
    </button>
  );
}
