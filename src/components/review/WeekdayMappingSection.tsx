"use client";

import { useEffect, useRef } from "react";
import { ORDERED_WEEKDAYS } from "@/src/types";
import type { WeekdayColumnMapping, WeekdayName } from "@/src/types";

// ─── Props ────────────────────────────────────────────────────────────────────

interface WeekdayMappingSectionProps {
  mappings: WeekdayColumnMapping[];
  liveAnnouncement: string;
  onWeekdayChange: (columnIndex: number, weekday: WeekdayName | null) => void;
  onReset: () => void;
  onMondayFallback: () => void;
  onClearAnnouncement: () => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function WeekdayMappingSection({
  mappings,
  liveAnnouncement,
  onWeekdayChange,
  onReset,
  onMondayFallback,
  onClearAnnouncement,
}: WeekdayMappingSectionProps) {
  // Sort mappings by columnIndex for consistent display order
  const sorted = [...mappings].sort((a, b) => a.columnIndex - b.columnIndex);

  // Live region ref — announce changes to screen readers
  const liveRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (liveAnnouncement && liveRef.current) {
      // Force re-announcement by briefly clearing then setting
      liveRef.current.textContent = "";
      const id = setTimeout(() => {
        if (liveRef.current) {
          liveRef.current.textContent = liveAnnouncement;
        }
        onClearAnnouncement();
      }, 50);
      return () => clearTimeout(id);
    }
  }, [liveAnnouncement, onClearAnnouncement]);

  if (mappings.length === 0) return null;

  return (
    <section aria-labelledby="weekday-mapping-heading" className="flex flex-col gap-4">
      {/* Screen-reader live region */}
      <div
        ref={liveRef}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      />

      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3
          id="weekday-mapping-heading"
          className="text-lg font-semibold text-gray-800 dark:text-gray-100"
        >
          Weekday Mapping
        </h3>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onReset}
            className="text-sm text-blue-600 dark:text-blue-400 underline underline-offset-2"
          >
            Reset Weekday Mapping
          </button>
          <button
            type="button"
            onClick={onMondayFallback}
            className="text-sm text-blue-600 dark:text-blue-400 underline underline-offset-2"
          >
            Use first schedule column as Monday
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {sorted.map((mapping, rank) => (
          <WeekdayMappingCard
            key={mapping.columnIndex}
            mapping={mapping}
            rank={rank + 1}
            onChange={(weekday) => onWeekdayChange(mapping.columnIndex, weekday)}
          />
        ))}
      </div>
    </section>
  );
}

// ─── WeekdayMappingCard ───────────────────────────────────────────────────────

interface WeekdayMappingCardProps {
  mapping: WeekdayColumnMapping;
  rank: number; // 1-based schedule column position
  onChange: (weekday: WeekdayName | null) => void;
}

function WeekdayMappingCard({ mapping, rank, onChange }: WeekdayMappingCardProps) {
  const hasWarning = mapping.warnings.length > 0;
  const selectId = `weekday-select-col-${mapping.columnIndex}`;

  const currentLabel = mapping.weekday ?? "Unassigned";
  const ariaLabel = `Weekday for schedule column ${rank}, currently ${currentLabel}`;

  function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const val = e.target.value;
    onChange(val === "" ? null : (val as WeekdayName));
  }

  return (
    <div
      className={`rounded-lg border p-3 flex flex-col gap-2 ${
        hasWarning
          ? "border-yellow-300 bg-yellow-50 dark:border-yellow-700 dark:bg-yellow-950/30"
          : "border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900"
      }`}
    >
      {/* Column label */}
      <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">
        Column {rank}
      </p>

      {/* Detected text */}
      {mapping.sourceText && (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Detected text:{" "}
          <span className="font-mono">{mapping.sourceText}</span>
        </p>
      )}

      {/* Drop-down */}
      <div className="flex flex-col gap-1">
        <label
          htmlFor={selectId}
          className="text-xs font-medium text-gray-500 dark:text-gray-400"
        >
          Current weekday
        </label>
        <select
          id={selectId}
          aria-label={ariaLabel}
          value={mapping.weekday ?? ""}
          onChange={handleChange}
          className="text-sm rounded border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">Unassigned</option>
          {ORDERED_WEEKDAYS.map((day) => (
            <option key={day} value={day}>
              {day}
            </option>
          ))}
        </select>
      </div>

      {/* Metadata row */}
      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-400 dark:text-gray-500">
        <span>Source: {mapping.source}</span>
        <span>Confidence: {(mapping.confidence * 100).toFixed(0)}%</span>
      </div>

      {/* Warnings */}
      {hasWarning && (
        <ul className="flex flex-col gap-0.5 text-xs text-yellow-700 dark:text-yellow-400">
          {mapping.warnings.map((w, i) => (
            <li key={i} className="flex gap-1 items-start">
              <span aria-hidden="true">⚠</span>
              <span>{w}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
