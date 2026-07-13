"use client";

/**
 * RecurrenceEditor — UI for configuring a RecurrenceRule.
 * Used in both per-event editor and global recurrence controls.
 */

import { useState } from "react";
import type { RecurrenceRule, RecurrenceType } from "@/src/types/export";
import { formatDateForDisplay } from "@/src/lib/calendar/dateFormat";

const TYPE_OPTIONS: { value: RecurrenceType; label: string }[] = [
  { value: "none", label: "Do not repeat" },
  { value: "weekly", label: "Every week" },
  { value: "biweekly", label: "Every 2 weeks" },
  { value: "triweekly", label: "Every 3 weeks" },
  { value: "monthly", label: "Every 4 weeks (monthly)" },
  { value: "custom", label: "Custom interval" },
];

interface RecurrenceEditorProps {
  rule: RecurrenceRule;
  onChange: (rule: RecurrenceRule) => void;
  weekday?: string;
  compact?: boolean;
}

export function RecurrenceEditor({
  rule,
  onChange,
  weekday,
  compact = false,
}: RecurrenceEditorProps) {
  function patch(p: Partial<RecurrenceRule>) {
    onChange({ ...rule, ...p });
  }

  return (
    <div className={`space-y-4 ${compact ? "text-xs" : "text-sm"}`}>
      {/* Recurrence type */}
      <div>
        <label className={labelClass}>Repeat</label>
        <select
          value={rule.type}
          onChange={(e) => patch({ type: e.target.value as RecurrenceType })}
          className={inputClass}
        >
          {TYPE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      {rule.type === "none" ? (
        /* Specific dates mode */
        <SpecificDatesEditor
          dates={rule.specificDates}
          onChange={(dates) => patch({ specificDates: dates })}
          compact={compact}
        />
      ) : (
        <>
          {/* Custom interval */}
          {rule.type === "custom" && (
            <div>
              <label className={labelClass}>Repeat every N weeks</label>
              <input
                type="number"
                min={1}
                max={52}
                value={rule.intervalWeeks}
                onChange={(e) => patch({ intervalWeeks: Math.max(1, Number(e.target.value)) })}
                className={`${inputClass} w-20`}
              />
            </div>
          )}

          {/* Date range */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Start Date</label>
              <input
                type="date"
                value={rule.startDate}
                onChange={(e) => patch({ startDate: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>End Date</label>
              <input
                type="date"
                value={rule.endDate}
                onChange={(e) => patch({ endDate: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          {weekday && (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Generating occurrences on <strong>{weekday}s</strong>.
            </p>
          )}

          {/* Excluded dates */}
          <DateListEditor
            label="Excluded Dates"
            dates={rule.excludedDates}
            onChange={(dates) => patch({ excludedDates: dates })}
            compact={compact}
          />

          {/* Additional dates */}
          <DateListEditor
            label="Additional Dates"
            dates={rule.additionalDates}
            onChange={(dates) => patch({ additionalDates: dates })}
            compact={compact}
          />
        </>
      )}
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SpecificDatesEditor({
  dates,
  onChange,
  compact,
}: {
  dates: string[];
  onChange: (dates: string[]) => void;
  compact?: boolean;
}) {
  const [input, setInput] = useState("");

  function add() {
    const trimmed = input.trim();
    if (!trimmed || dates.includes(trimmed)) return;
    onChange([...dates, trimmed].sort());
    setInput("");
  }

  return (
    <div>
      <label className={labelClass}>Specific Dates</label>
      <div className="flex flex-wrap gap-2 mb-2">
        {dates.map((d) => (
          <DatePill
            key={d}
            date={d}
            onRemove={() => onChange(dates.filter((x) => x !== d))}
          />
        ))}
      </div>
      <div className="flex gap-2">
        <input
          type="date"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          className={inputClass}
        />
        <button
          onClick={add}
          className="px-3 py-1.5 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors shrink-0"
        >
          Add
        </button>
      </div>
    </div>
  );
}

function DateListEditor({
  label,
  dates,
  onChange,
  compact,
}: {
  label: string;
  dates: string[];
  onChange: (dates: string[]) => void;
  compact?: boolean;
}) {
  const [input, setInput] = useState("");

  function add() {
    const trimmed = input.trim();
    if (!trimmed || dates.includes(trimmed)) return;
    onChange([...dates, trimmed].sort());
    setInput("");
  }

  return (
    <div>
      <label className={labelClass}>{label}</label>
      <div className="flex flex-wrap gap-2 mb-2">
        {dates.map((d) => (
          <DatePill
            key={d}
            date={d}
            onRemove={() => onChange(dates.filter((x) => x !== d))}
          />
        ))}
      </div>
      <div className="flex gap-2">
        <input
          type="date"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          className={inputClass}
        />
        <button
          onClick={add}
          className="px-3 py-1.5 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors shrink-0"
        >
          Add
        </button>
      </div>
    </div>
  );
}

function DatePill({ date, onRemove }: { date: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-700 text-xs font-mono text-gray-700 dark:text-gray-300">
      {formatDateForDisplay(date)}
      <button
        onClick={onRemove}
        className="text-gray-400 hover:text-red-500 dark:hover:text-red-400 leading-none ml-0.5"
        aria-label={`Remove ${formatDateForDisplay(date)}`}
      >
        ×
      </button>
    </span>
  );
}

const labelClass =
  "block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1";

const inputClass =
  "w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500";
