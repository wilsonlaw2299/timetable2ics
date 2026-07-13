"use client";

import { useState } from "react";
import { CLASS_COLORS, getColor } from "@/src/lib/timetable/classColors";
import { ORDERED_WEEKDAYS } from "@/src/types";
import type { ClassGroup, ClassRecord, WeekdayName } from "@/src/types";
import type { ParsedClassInformation } from "@/src/lib/ocr/parseOcrResult";
import type { ScoredCandidate } from "@/src/lib/ocr/scoreFieldCandidates";

interface ClassCardProps {
  record: ClassRecord;
  group: ClassGroup;
  cardNumber: number;
  /** Resolved weekday label for this card's column, e.g. "Monday" or "Unassigned" */
  weekdayLabel: string;
  /** True when the column has no weekday assigned (prevents export) */
  weekdayUnassigned: boolean;
  onFieldChange: (
    recordId: string,
    field: "courseCode" | "courseTitle" | "classType" | "startTime" | "endTime" | "venue",
    value: string
  ) => void;
  onRetryOcr: (recordId: string) => void;
  /** Called when user changes the weekday directly from the card */
  onWeekdayChange: (columnIndex: number, weekday: WeekdayName | null) => void;
  /** Called when user changes the color of this class from the card */
  onColorChange: (groupId: string, colorId: string) => void;
}

export function ClassCard({
  record,
  group,
  cardNumber,
  weekdayLabel,
  weekdayUnassigned,
  onFieldChange,
  onRetryOcr,
  onWeekdayChange,
  onColorChange,
}: ClassCardProps) {
  const color = getColor(record.colorId);
  const weekday = weekdayLabel;

  const statusLabel = {
    idle: "Waiting for OCR",
    queued: "Waiting for OCR",
    processing: "Reading class information…",
    complete: "OCR complete",
    error: "OCR could not read this class",
  }[record.ocrStatus];

  const ariaLabel = `Class ${cardNumber}, ${color.name}, ${weekday}, ${statusLabel}`;

  return (
    <article
      aria-label={ariaLabel}
      className="rounded-xl border overflow-hidden"
      style={{ borderColor: color.stroke }}
    >
      {/* Card header */}
      <div
        className="flex items-center justify-between px-4 py-2.5"
        style={{ backgroundColor: color.fill }}
      >
        <div className="flex items-center gap-2">
          <ColorPicker
            currentColorId={record.colorId}
            onColorChange={(colorId) => onColorChange(group.id, colorId)}
          />
          <span className="text-sm font-semibold" style={{ color: color.textColor }}>
             {cardNumber}
          </span>
          <select
            aria-label={`Weekday for class ${cardNumber}`}
            value={weekdayUnassigned ? "" : weekdayLabel}
            onChange={(e) => {
              const val = e.target.value;
              onWeekdayChange(group.weekdayColumnIndex, val === "" ? null : (val as WeekdayName));
            }}
            className="text-xs rounded px-1.5 py-0.5 border-0 cursor-pointer font-medium"
            style={{ backgroundColor: color.strongFill, color: "#fff" }}
          >
            <option value="">Unassigned</option>
            {ORDERED_WEEKDAYS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
        <OcrStatusBadge status={record.ocrStatus} />
      </div>

      {/* Card body */}
      <div className="px-4 py-3 flex flex-col gap-2.5 bg-white dark:bg-gray-900">
        {weekdayUnassigned && (
          <div
            role="alert"
            className="flex items-center gap-1.5 text-xs text-yellow-700 dark:text-yellow-400 bg-yellow-50 dark:bg-yellow-950/40 border border-yellow-200 dark:border-yellow-800 rounded px-2 py-1"
          >
            <span aria-hidden="true">⚠</span>
            Assign a weekday before exporting this class.
          </div>
        )}
        {record.ocrStatus === "processing" && (
          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
            <svg aria-hidden="true" className="w-3.5 h-3.5 animate-spin text-blue-500" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
            Reading class information…
          </div>
        )}

        {record.ocrStatus === "error" && (
          <div className="flex items-center gap-3">
            <span className="text-xs text-red-600 dark:text-red-400">
              {record.ocrError ?? "OCR failed"}
            </span>
            <button
              onClick={() => onRetryOcr(record.id)}
              className="text-xs text-blue-600 dark:text-blue-400 underline"
            >
              Retry OCR
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <EditableField
            label="Course Code"
            value={record.courseCode.value}
            dirty={record.courseCode.dirty}
            onChange={(v) => onFieldChange(record.id, "courseCode", v)}
          />
          <EditableField
            label="Class Type"
            value={record.classType.value}
            dirty={record.classType.dirty}
            onChange={(v) => onFieldChange(record.id, "classType", v)}
          />
          <EditableField
            label="Course Title"
            value={record.courseTitle.value}
            dirty={record.courseTitle.dirty}
            onChange={(v) => onFieldChange(record.id, "courseTitle", v)}
            className="sm:col-span-2"
          />
          <EditableField
            label="Start Time"
            value={record.startTime.value}
            dirty={record.startTime.dirty}
            onChange={(v) => onFieldChange(record.id, "startTime", v)}
            inputType="time"
          />
          <EditableField
            label="End Time"
            value={record.endTime.value}
            dirty={record.endTime.dirty}
            onChange={(v) => onFieldChange(record.id, "endTime", v)}
            inputType="time"
          />
          <VenueField
            value={record.venue.value}
            dirty={record.venue.dirty}
            venueCandidates={
              record.ocrDiagnostics?.allCandidates
                .filter((c) => c.field === "venue" && c.finalScore >= 0.5)
                .sort((a, b) => b.finalScore - a.finalScore) ?? []
            }
            onChange={(v) => onFieldChange(record.id, "venue", v)}
            className="sm:col-span-2"
          />
        </div>

        {record.ocrText && (
          <details className="text-xs text-gray-400 dark:text-gray-500 mt-1">
            <summary className="cursor-pointer select-none">Raw OCR text</summary>
            <pre className="mt-1 whitespace-pre-wrap break-words bg-gray-50 dark:bg-gray-800 rounded p-2 text-xs">
              {record.ocrText}
            </pre>
          </details>
        )}

        {record.ocrDiagnostics && (
          <OcrDiagnosticsPanel diagnostics={record.ocrDiagnostics} />
        )}
      </div>
    </article>
  );
}

function OcrStatusBadge({ status }: { status: ClassRecord["ocrStatus"] }) {
  const configs = {
    idle:       { dot: "bg-gray-400",                  text: "text-gray-500",                   label: "Waiting" },
    queued:     { dot: "bg-gray-400 animate-pulse",    text: "text-gray-500",                   label: "Queued" },
    processing: { dot: "bg-blue-400 animate-pulse",    text: "text-blue-600 dark:text-blue-400", label: "Reading…" },
    complete:   { dot: "bg-green-500",                 text: "text-green-700 dark:text-green-400", label: "Complete" },
    error:      { dot: "bg-red-500",                   text: "text-red-600 dark:text-red-400",   label: "Error" },
  };
  const c = configs[status];
  return (
    <div className="flex items-center gap-1.5 text-xs">
      <span className={`inline-block w-2 h-2 rounded-full ${c.dot}`} aria-hidden="true" />
      <span className={c.text}>{c.label}</span>
    </div>
  );
}

function EditableField({
  label,
  value,
  dirty,
  onChange,
  className = "",
  inputType = "text",
}: {
  label: string;
  value: string;
  dirty: boolean;
  onChange: (v: string) => void;
  className?: string;
  inputType?: "text" | "time";
}) {
  return (
    <div className={`flex flex-col gap-0.5 ${className}`}>
      <label className="text-xs font-medium text-gray-500 dark:text-gray-400 flex items-center gap-1">
        {label}
        {dirty && (
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-blue-500" title="Manually edited" aria-label="manually edited" />
        )}
      </label>
      <input
        type={inputType}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="text-sm px-2 py-1 rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
        placeholder={inputType === "text" ? `Enter ${label.toLowerCase()}…` : undefined}
      />
    </div>
  );
}

/**
 * Venue field with an optional candidate drop-down.
 * Shows a text input for manual entry alongside a `<select>` populated with
 * OCR venue candidates that scored ≥ 0.50.
 */
function VenueField({
  value,
  dirty,
  venueCandidates,
  onChange,
  className = "",
}: {
  value: string;
  dirty: boolean;
  venueCandidates: ScoredCandidate[];
  onChange: (v: string) => void;
  className?: string;
}) {
  const SENTINEL_KEEP = "__keep__";
  const SENTINEL_CLEAR = "__clear__";

  const hasCandidates = venueCandidates.length > 0;

  return (
    <div className={`flex flex-col gap-0.5 ${className}`}>
      <label className="text-xs font-medium text-gray-500 dark:text-gray-400 flex items-center gap-1">
        Venue
        {dirty && (
          <span
            className="inline-block w-1.5 h-1.5 rounded-full bg-blue-500"
            title="Manually edited"
            aria-label="manually edited"
          />
        )}
      </label>
      <div className="flex flex-wrap gap-1.5">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="flex-[4_1_10rem] min-w-0 text-sm px-2 py-1 rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="Enter venue…"
        />
        {hasCandidates && (
          <select
            aria-label="Venue suggestions from OCR"
            value={SENTINEL_KEEP}
            onChange={(e) => {
              const v = e.target.value;
              if (v === SENTINEL_KEEP) return;
              if (v === SENTINEL_CLEAR) { onChange(""); return; }
              onChange(v);
            }}
            className="flex-[1_1_5rem] min-w-0 text-sm px-1.5 py-1 rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value={SENTINEL_KEEP}>Suggestions…</option>
            {venueCandidates.map((c) => (
              <option key={`${c.value}-${c.sourcePart}`} value={c.value}>
                {c.value} ({Math.round(c.finalScore * 100)}%)
              </option>
            ))}
            <option value={SENTINEL_CLEAR}>Clear venue</option>
          </select>
        )}
      </div>
    </div>
  );
}

function ColorPicker({
  currentColorId,
  onColorChange,
}: {
  currentColorId: string;
  onColorChange: (colorId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = getColor(currentColorId);

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Change color, current: ${current.name}`}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 rounded-full p-0.5 focus:outline-none focus:ring-2 focus:ring-white/60"
      >
        <span
          className="inline-block w-3.5 h-3.5 rounded-full flex-shrink-0 ring-2 ring-white/60"
          style={{ backgroundColor: current.strongFill }}
        />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Pick a color"
          className="absolute left-0 top-full mt-1.5 z-10 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg p-2 flex flex-wrap gap-1.5"
          style={{ minWidth: "7rem" }}
        >
          {CLASS_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-label={c.name}
              aria-pressed={c.id === currentColorId}
              onClick={() => { onColorChange(c.id); setOpen(false); }}
              className="w-5 h-5 rounded-full focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-gray-400"
              style={{
                backgroundColor: c.strongFill,
                boxShadow: c.id === currentColorId ? `0 0 0 2px white, 0 0 0 4px ${c.stroke}` : undefined,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function OcrDiagnosticsPanel({ diagnostics }: { diagnostics: ParsedClassInformation }) {
  const fields = [
    "courseCode",
    "courseTitle",
    "classType",
    "startTime",
    "endTime",
    "venue",
  ] as const;

  return (
    <details className="text-xs text-gray-400 dark:text-gray-500 mt-1">
      <summary className="cursor-pointer select-none">Parser diagnostics</summary>
      <div className="mt-2 space-y-3">
        {/* Classified lines */}
        <div>
          <p className="font-semibold text-gray-500 dark:text-gray-400 mb-1">Classified lines</p>
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700">
                <th className="text-left py-0.5 pr-2">#</th>
                <th className="text-left py-0.5 pr-2">Role</th>
                <th className="text-left py-0.5 pr-2">Conf</th>
                <th className="text-left py-0.5">Text</th>
              </tr>
            </thead>
            <tbody>
              {diagnostics.classifiedLines.map((line) => (
                <tr key={line.index} className="border-b border-gray-100 dark:border-gray-800">
                  <td className="py-0.5 pr-2">{line.index}</td>
                  <td className="py-0.5 pr-2">
                    <span className="font-mono">{line.role}</span>
                  </td>
                  <td className="py-0.5 pr-2">{line.confidence.toFixed(2)}</td>
                  <td className="py-0.5 font-mono break-all">{line.normalizedText}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Field results */}
        {fields.map((field) => {
          const pf = diagnostics[field];
          const allForField = diagnostics.allCandidates.filter((c) => c.field === field);
          return (
            <div key={field}>
              <p className="font-semibold text-gray-500 dark:text-gray-400 mb-1">
                {field} — {pf.value ? `"${pf.value}"` : "(empty)"}{" "}
                <span className="font-normal text-gray-400">
                  (confidence {pf.confidence.toFixed(2)})
                </span>
              </p>
              {pf.warning && (
                <p className="text-yellow-600 dark:text-yellow-400 mb-1">⚠ {pf.warning}</p>
              )}
              {allForField.length > 0 && (
                <table className="w-full text-xs border-collapse mb-1">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-gray-700">
                      <th className="text-left py-0.5 pr-2">Value</th>
                      <th className="text-left py-0.5 pr-2">Part</th>
                      <th className="text-left py-0.5 pr-2">+</th>
                      <th className="text-left py-0.5 pr-2">−</th>
                      <th className="text-left py-0.5">Final</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allForField.map((c, i) => (
                      <tr key={i} className="border-b border-gray-100 dark:border-gray-800">
                        <td className="py-0.5 pr-2 font-mono break-all">{c.value}</td>
                        <td className="py-0.5 pr-2 font-mono">{c.sourcePart}</td>
                        <td className="py-0.5 pr-2">{c.positiveScore.toFixed(2)}</td>
                        <td className="py-0.5 pr-2">{c.negativeScore.toFixed(2)}</td>
                        <td className="py-0.5 font-semibold">{c.finalScore.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          );
        })}

        {/* Validation warnings */}
        {diagnostics.warnings.length > 0 && (
          <div>
            <p className="font-semibold text-yellow-600 dark:text-yellow-400 mb-1">Validation warnings</p>
            <ul className="list-disc list-inside space-y-0.5">
              {diagnostics.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </details>
  );
}
