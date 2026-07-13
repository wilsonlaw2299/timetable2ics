"use client";

/**
 * EventEditor — side panel (desktop) / bottom sheet (mobile) for editing a single ExportEvent.
 *
 * Fix 3: When a field has no manual override (titleOverride/locationOverride/descriptionOverride
 * is null), the input shows the GENERATED value derived from the field mapping — not a placeholder.
 * Setting a field to an empty string also clears the override (reverts to generated).
 */

import { useState, useEffect } from "react";
import type { ExportEvent, FieldMapping, RecurrenceRule, ReminderMinutes } from "@/src/types/export";
import { DEFAULT_RECURRENCE_RULE } from "@/src/types/export";
import { CLASS_COLORS } from "@/src/lib/timetable/classColors";
import { RecurrenceEditor } from "./RecurrenceEditor";
import { formatDateForDisplay } from "@/src/lib/calendar/dateFormat";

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

export interface EventEditorProps {
  event: ExportEvent;
  occurrences: string[];
  fieldMapping: FieldMapping;
  onUpdate: (patch: Partial<ExportEvent>) => void;
  onRegenerate: () => void;
  onClose: () => void;
  globalRecurrence: RecurrenceRule;
}

export function EventEditor({
  event,
  occurrences,
  fieldMapping,
  onUpdate,
  onRegenerate,
  onClose,
  globalRecurrence,
}: EventEditorProps) {
  // Local draft mirrors the event so UI is snappy
  const [draft, setDraft] = useState<ExportEvent>(event);

  // Sync draft when selected event changes (or when generated fields change due to mapping sync)
  useEffect(() => {
    setDraft(event);
  }, [event]); // eslint-disable-line react-hooks/exhaustive-deps

  function patch(p: Partial<ExportEvent>) {
    setDraft((d) => ({ ...d, ...p }));
    onUpdate(p);
  }

  const localRule: RecurrenceRule =
    draft.recurrenceOverride ?? { ...DEFAULT_RECURRENCE_RULE, ...globalRecurrence };

  // Resolved display values: manual override → generated → ""
  const titleValue = draft.titleOverride ?? draft.generatedTitle;
  const locationValue = draft.locationOverride ?? draft.generatedLocation;
  const descriptionValue = draft.descriptionOverride ?? draft.generatedDescription;

  return (
    <div className="flex flex-col h-full bg-white dark:bg-gray-900 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700 shrink-0">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Edit Event</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={onRegenerate}
            title="Regenerate all fields from current field mapping"
            className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
          >
            ↺ Regen
          </button>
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
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* OCR comparison panel */}
        {(event.ocrCropDataUrl || event.rawOcrText) && (
          <div className="flex flex-col sm:flex-row gap-3 rounded-md border border-gray-200 dark:border-gray-700 overflow-hidden">
            {event.ocrCropDataUrl && (
              <div className="sm:w-1/2 bg-gray-100 dark:bg-gray-800 flex items-center justify-center p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={event.ocrCropDataUrl}
                  alt="OCR class crop"
                  className="max-w-full max-h-48 object-contain"
                />
              </div>
            )}
            <div
              className={[
                "sm:w-1/2 p-2 bg-gray-50 dark:bg-gray-800/50 overflow-auto",
                !event.ocrCropDataUrl ? "sm:w-full" : "",
              ].join(" ")}
            >
              <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500 mb-1">
                Raw OCR text
              </p>
              <pre className="text-xs text-gray-600 dark:text-gray-300 whitespace-pre-wrap break-words leading-relaxed">
                {event.rawOcrText ?? "—"}
              </pre>
            </div>
          </div>
        )}

        {/* Title */}
        <OverrideField
          label="Title"
          value={titleValue}
          isOverridden={draft.titleOverride !== null}
          onClear={() => patch({ titleOverride: null })}
          onChange={(v) => patch({ titleOverride: v === "" ? null : v })}
        />

        {/* Location */}
        <OverrideField
          label="Location"
          value={locationValue}
          isOverridden={draft.locationOverride !== null}
          onClear={() => patch({ locationOverride: null })}
          onChange={(v) => patch({ locationOverride: v === "" ? null : v })}
        />

        {/* Description */}
        <OverrideField
          label="Description"
          value={descriptionValue}
          isOverridden={draft.descriptionOverride !== null}
          onClear={() => patch({ descriptionOverride: null })}
          onChange={(v) => patch({ descriptionOverride: v === "" ? null : v })}
          multiline
        />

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

// ─── OverrideField ────────────────────────────────────────────────────────────

/**
 * A text input/textarea that shows the generated value but marks
 * "manually overridden" state with a subtle indicator and a reset button.
 */
function OverrideField({
  label,
  value,
  isOverridden,
  onChange,
  onClear,
  multiline = false,
}: {
  label: string;
  value: string;
  isOverridden: boolean;
  onChange: (v: string) => void;
  onClear: () => void;
  multiline?: boolean;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
          {label}
        </label>
        {isOverridden && (
          <button
            onClick={onClear}
            className="text-xs text-orange-500 dark:text-orange-400 hover:underline"
            title="Reset to field mapping value"
          >
            Reset
          </button>
        )}
      </div>
      {multiline ? (
        <textarea
          rows={3}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputClass} resize-none ${isOverridden ? "border-orange-400 dark:border-orange-500" : ""}`}
        />
      ) : (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputClass} ${isOverridden ? "border-orange-400 dark:border-orange-500" : ""}`}
        />
      )}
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
              {formatDateForDisplay(d)}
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
