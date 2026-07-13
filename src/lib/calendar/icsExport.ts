/**
 * ICS export builder.
 * Converts ExportState → .ics file content using the `ics` npm package.
 */

import { createEvents } from "ics";
import type { EventAttributes } from "ics";
import type { ExportState, ExportEvent, FieldMapping } from "@/src/types/export";
import { computeOccurrences, toIcsDateArray } from "./recurrence";

/** Build the title string from field mapping */
function buildField(
  event: ExportEvent,
  chipIds: string[],
  fieldMapping: FieldMapping
): string {
  const fieldMap: Record<string, string> = {
    courseCode: event.courseCode,
    courseTitle: event.courseTitle,
    classType: event.classType,
    venue: event.venue,
    time: `${event.startTime}–${event.endTime}`,
  };
  return chipIds
    .map((id) => fieldMap[id] ?? "")
    .filter(Boolean)
    .join(" ");
}

/** Convert ExportState to ICS file string. Returns { value, error }. */
export function buildIcsFromExportState(state: ExportState): {
  value: string | undefined;
  error: Error | undefined;
} {
  const { events, fieldMapping, globalRecurrence, term, holidays, holidayAction } = state;

  const icsEvents: EventAttributes[] = [];

  for (const event of events) {
    const rule =
      !event.followGlobalRecurrence && event.recurrenceOverride
        ? event.recurrenceOverride
        : globalRecurrence;

    const effectiveStart = event.startTimeOverride ?? event.startTime;
    const effectiveEnd = event.endTimeOverride ?? event.endTime;

    const title =
      event.titleOverride !== null
        ? event.titleOverride
        : buildField(event, fieldMapping.title, fieldMapping);

    const location =
      event.locationOverride !== null
        ? event.locationOverride
        : buildField(event, fieldMapping.location, fieldMapping);

    const description =
      event.descriptionOverride !== null
        ? event.descriptionOverride
        : buildField(event, fieldMapping.description, fieldMapping);

    const occurrences = computeOccurrences({
      rule,
      weekday: event.weekday,
      termStart: term.startDate,
      termEnd: term.endDate,
      holidays,
      holidayAction,
    });

    for (const dateIso of occurrences) {
      const startArr = toIcsDateArray(dateIso, effectiveStart);
      const endArr = toIcsDateArray(dateIso, effectiveEnd);

      const icsEvent: EventAttributes = {
        title: title || "(No Title)",
        start: startArr,
        end: endArr,
        location: location || undefined,
        description: description || undefined,
      };

      if (event.reminder !== null && event.reminder !== undefined) {
        icsEvent.alarms = [
          {
            action: "display",
            description: "Reminder",
            trigger: { minutes: event.reminder, before: true },
          },
        ];
      }

      icsEvents.push(icsEvent);
    }
  }

  if (icsEvents.length === 0) {
    return { value: undefined, error: new Error("No events to export.") };
  }

  const { error, value } = createEvents(icsEvents);
  return { value: value ?? undefined, error: error ? new Error(String(error)) : undefined };
}

/** Trigger browser download of the ICS string */
export function downloadIcs(icsContent: string, filename = "timetable.ics"): void {
  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
