"use client";

/**
 * EventEditor — side panel (desktop) / bottom sheet (mobile) for editing a single ExportEvent.
 * Supports editing all fields plus per-event recurrence override.
 */

import { useState, useEffect } from "react";
import type { ExportEvent, RecurrenceRule, ReminderMinutes } from "@/src/types/export";
import { DEFAULT_RECURRENCE_RULE } from "@/src/types/export";
import { CLASS_COLORS } from "@/src/lib/timetable/classColors";
import { RecurrenceEditor } from "./RecurrenceEditor";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const REMINDER_OPTIONS: { value: ReminderMinutes; label: string }[] = [
  { value: null, label: "No reminder" },
  { value: 0, label: "At time of event" },
  { value: 10, label: "10 minutes before" },
  { value: 15, label: "15 minutes before" },
  { value: 30, label: "30 minutes before" },
  { value: 60, label: "1 hour before" },
  { value: 120, label: "2 hours before" },
  { value: 1440, label: "1 day before" },
];

interface EventEditorProps {
  event: ExportEvent;
  occurrences: string[];
  onUpdate: (patch: Partial<ExportEvent>) => void;
  onClose: () => void;
  globalRecurrence: RecurrenceRule;
}

export function EventEditor({
  event,
  occurrences,
  onUpdate,
  onClose,
  globalRecurrence,
}: EventEditorProps) {
  // Local draft for immediate editing
  const [draft, setDraft] = useState<ExportEvent>(event);

  // Sync when selected event changes
  useEffect(() => {
    setDraft(event);
  }, [event.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function patch(p: Partial<ExportEvent>) {
    setDraft((d) => ({ ...d, ...p }));
    onUpdate(p);
  }

  const localRule: RecurrenceRule =
    draft.recurrenceOverride ?? { ...DEFAULT_RECURRENCE_RULE, ...globalRecurrence };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-gray-900 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700 shrink-0">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Edit Event</h2>
        <button
          onClick={onClose}
          aria-label="Close editor"
          className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
          </svg>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* Source data summary */}
        <div className="rounded-md bg-gray-50 dark:bg-gray-800 p-3 text-xs text-gray-500 dark:text-gray-400 space-y-0.5">
          <p><span className="font-medium">Code:</span> {event.courseCode}</p>
          <p><span className="font-medium">Title:</span> {event.courseTitle}</p>
          <p><span className="font-medium">Type:</span> {event.classType}</p>
          <p><span className="font-medium">Weekday:</span> {event.weekday}</p>
        </div>

        {/* Title override */}
        <Field label="Title">
          <input
            type="text"
            value={draft.titleOverride ?? ""}
            placeholder={`${event.courseTitle || event.courseCode || "(auto)"}`}
            onChange={(e) =>
              patch({ titleOverride: e.target.value === "" ? null : e.target.value })
            }
            className={inputClass}
          />
        </Field>

        {/* Location override */}
        <Field label="Location">
          <input
            type="text"
            value={draft.locationOverride ?? ""}
            placeholder={event.venue || "(auto)"}
            onChange={(e) =>
              patch({ locationOverride: e.target.value === "" ? null : e.target.value })
            }
            className={inputClass}
          />
        </Field>

        {/* Description override */}
        <Field label="Description">
          <textarea
            rows={3}
            value={draft.descriptionOverride ?? ""}
            placeholder="(auto from field mapping)"
            onChange={(e) =>
              patch({ descriptionOverride: e.target.value === "" ? null : e.target.value })
            }
            className={`${inputClass} resize-none`}
          />
        </Field>

        {/* Time */}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start Time">
            <input
              type="time"
              value={draft.startTimeOverride ?? draft.startTime}
              onChange={(e) => patch({ startTimeOverride: e.target.value || null })}
              className={inputClass}
            />
          </Field>
          <Field label="End Time">
            <input
              type="time"
              value={draft.endTimeOverride ?? draft.endTime}
              onChange={(e) => patch({ endTimeOverride: e.target.value || null })}
              className={inputClass}
            />
          </Field>
        </div>

        {/* Weekday */}
        <Field label="Weekday">
          <select
            value={draft.weekday}
            onChange={(e) => patch({ weekday: e.target.value })}
            className={inputClass}
          >
            {WEEKDAYS.map((w) => (
              <option key={w} value={w}>{w}</option>
            ))}
          </select>
        </Field>

        {/* Color */}
        <Field label="Color">
          <div className="flex flex-wrap gap-2">
            {CLASS_COLORS.map((c) => {
              const active = (draft.colorOverride ?? draft.colorId) === c.id;
              return (
                <button
                  key={c.id}
                  title={c.name}
                  onClick={() => patch({ colorOverride: c.id })}
                  className={[
                    "w-7 h-7 rounded-full border-2 transition-transform",
                    active ? "scale-125 border-gray-900 dark:border-white" : "border-transparent hover:scale-110",
                  ].join(" ")}
                  style={{ backgroundColor: c.strongFill }}
                  aria-pressed={active}
                  aria-label={c.name}
                />
              );
            })}
          </div>
        </Field>

        {/* Reminder */}
        <Field label="Reminder">
          <select
            value={String(draft.reminder)}
            onChange={(e) => {
              const v = e.target.value === "null" ? null : Number(e.target.value);
              patch({ reminder: v as ReminderMinutes });
            }}
            className={inputClass}
          >
            {REMINDER_OPTIONS.map((o) => (
              <option key={String(o.value)} value={String(o.value)}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>

        {/* Recurrence */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <input
              id="follow-global"
              type="checkbox"
              checked={draft.followGlobalRecurrence}
              onChange={(e) =>
                patch({
                  followGlobalRecurrence: e.target.checked,
                  recurrenceOverride: e.target.checked ? null : { ...globalRecurrence },
                })
              }
              className="rounded text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="follow-global" className="text-sm text-gray-700 dark:text-gray-300">
              Follow Global Recurrence Rules
            </label>
          </div>

          {!draft.followGlobalRecurrence && (
            <RecurrenceEditor
              rule={localRule}
              onChange={(r) => patch({ recurrenceOverride: r })}
              weekday={draft.weekday}
            />
          )}
        </div>

        {/* Occurrences preview */}
        <OccurrencePreview occurrences={occurrences} />
      </div>
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const inputClass =
  "w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500";

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">
        {label}
      </label>
      {children}
    </div>
  );
}

function OccurrencePreview({ occurrences }: { occurrences: string[] }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? occurrences : occurrences.slice(0, 5);

  return (
    <div>
      <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">
        Occurrences ({occurrences.length})
      </p>
      {occurrences.length === 0 ? (
        <p className="text-xs text-gray-400 dark:text-gray-500">No occurrences generated.</p>
      ) : (
        <div className="space-y-1">
          {shown.map((d) => (
            <p key={d} className="text-xs text-gray-600 dark:text-gray-400 font-mono">
              {d}
            </p>
          ))}
          {occurrences.length > 5 && (
            <button
              onClick={() => setExpanded((e) => !e)}
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline mt-1"
            >
              {expanded ? "Show less" : `Show ${occurrences.length - 5} more…`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
