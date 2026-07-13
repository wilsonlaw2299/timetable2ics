"use client";

/**
 * TermControls — Academic term dates + global recurrence + holiday manager.
 */

import { useState } from "react";
import type { AcademicTerm, Holiday, HolidayAction, RecurrenceRule } from "@/src/types/export";
import { RecurrenceEditor } from "./RecurrenceEditor";
import { formatDateForDisplay } from "@/src/lib/calendar/dateFormat";

interface TermControlsProps {
  term: AcademicTerm;
  onTermChange: (t: AcademicTerm) => void;
  globalRecurrence: RecurrenceRule;
  onGlobalRecurrenceChange: (r: RecurrenceRule) => void;
  holidays: Holiday[];
  holidayAction: HolidayAction;
  onHolidayAction: (a: HolidayAction) => void;
  onUpdateHoliday: (id: string, patch: Partial<Holiday>) => void;
  onAddHoliday: (h: Holiday) => void;
  onRemoveHoliday: (id: string) => void;
  onReloadHolidays: () => void;
}

export function TermControls({
  term,
  onTermChange,
  globalRecurrence,
  onGlobalRecurrenceChange,
  holidays,
  holidayAction,
  onHolidayAction,
  onUpdateHoliday,
  onAddHoliday,
  onRemoveHoliday,
  onReloadHolidays,
}: TermControlsProps) {
  const [holidaySection, setHolidaySection] = useState(false);

  return (
    <div className="space-y-6">
      {/* Academic Term */}
      <section>
        <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
          Academic Term
        </h3>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Term Start</label>
            <input
              type="date"
              value={term.startDate}
              onChange={(e) => onTermChange({ ...term, startDate: e.target.value })}
              className={inputClass}
            />
            {term.startDate && (
              <span className="text-xs text-gray-400 dark:text-gray-500 mt-0.5 block">
                {formatDateForDisplay(term.startDate)}
              </span>
            )}
          </div>
          <div>
            <label className={labelClass}>Term End</label>
            <input
              type="date"
              value={term.endDate}
              onChange={(e) => onTermChange({ ...term, endDate: e.target.value })}
              className={inputClass}
            />
            {term.endDate && (
              <span className="text-xs text-gray-400 dark:text-gray-500 mt-0.5 block">
                {formatDateForDisplay(term.endDate)}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Global Recurrence */}
      <section>
        <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
          Global Recurrence
        </h3>
        <RecurrenceEditor
          rule={globalRecurrence}
          onChange={onGlobalRecurrenceChange}
        />
      </section>

      {/* Holiday Manager */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300">
            Public Holidays
          </h3>
          <div className="flex items-center gap-2">
            <button
              onClick={onReloadHolidays}
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
            >
              Reload HK holidays
            </button>
            <button
              onClick={() => setHolidaySection((v) => !v)}
              className="text-xs text-gray-500 dark:text-gray-400 hover:underline"
            >
              {holidaySection ? "Hide" : "Manage"}
            </button>
          </div>
        </div>

        {/* Holiday action setting */}
        <div className="mb-3">
          <label className={labelClass}>When a class falls on a holiday</label>
          <select
            value={holidayAction}
            onChange={(e) => onHolidayAction(e.target.value as HolidayAction)}
            className={inputClass}
          >
            <option value="skip">Skip that occurrence</option>
            <option value="move-next-week">Move to next week</option>
          </select>
        </div>

        {holidaySection && (
          <HolidayManager
            holidays={holidays}
            onUpdate={onUpdateHoliday}
            onAdd={onAddHoliday}
            onRemove={onRemoveHoliday}
          />
        )}

        {!holidaySection && (
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {holidays.filter((h) => h.enabled).length} of {holidays.length} holidays active.
          </p>
        )}
      </section>
    </div>
  );
}

// ─── HolidayManager ───────────────────────────────────────────────────────────

interface HolidayManagerProps {
  holidays: Holiday[];
  onUpdate: (id: string, patch: Partial<Holiday>) => void;
  onAdd: (h: Holiday) => void;
  onRemove: (id: string) => void;
}

function HolidayManager({ holidays, onUpdate, onAdd, onRemove }: HolidayManagerProps) {
  const [newDate, setNewDate] = useState("");
  const [newName, setNewName] = useState("");

  function handleAdd() {
    if (!newDate || !newName.trim()) return;
    onAdd({ id: `custom-${newDate}-${Date.now()}`, date: newDate, name: newName.trim(), enabled: true });
    setNewDate("");
    setNewName("");
  }

  const sorted = [...holidays].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="space-y-2">
      {sorted.map((h) => (
        <div
          key={h.id}
          className="flex items-center gap-2 py-1.5 border-b border-gray-100 dark:border-gray-800 last:border-0"
        >
          <input
            type="checkbox"
            checked={h.enabled}
            onChange={(e) => onUpdate(h.id, { enabled: e.target.checked })}
            className="rounded text-blue-600 shrink-0"
            aria-label={`Enable ${h.name}`}
          />
          <input
            type="date"
            value={h.date}
            onChange={(e) => onUpdate(h.id, { date: e.target.value })}
            className="text-xs border border-gray-200 dark:border-gray-700 rounded px-1.5 py-0.5 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 w-32 shrink-0"
          />
          {h.date && (
            <span className="text-xs text-gray-400 dark:text-gray-500 shrink-0 font-mono">
              {formatDateForDisplay(h.date)}
            </span>
          )}
          <input
            type="text"
            value={h.name}
            onChange={(e) => onUpdate(h.id, { name: e.target.value })}
            className="flex-1 text-xs border border-gray-200 dark:border-gray-700 rounded px-1.5 py-0.5 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 min-w-0"
          />
          <button
            onClick={() => onRemove(h.id)}
            className="text-gray-300 hover:text-red-500 dark:text-gray-600 dark:hover:text-red-400 text-sm shrink-0"
            aria-label={`Delete ${h.name}`}
          >
            ×
          </button>
        </div>
      ))}

      {/* Add new holiday */}
      <div className="flex items-center gap-2 pt-2">
        <input
          type="date"
          value={newDate}
          onChange={(e) => setNewDate(e.target.value)}
          className="text-xs border border-gray-200 dark:border-gray-700 rounded px-1.5 py-0.5 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 w-32 shrink-0"
          placeholder="Date"
        />
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleAdd()}
          className="flex-1 text-xs border border-gray-200 dark:border-gray-700 rounded px-1.5 py-0.5 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 min-w-0"
          placeholder="Holiday name"
        />
        <button
          onClick={handleAdd}
          className="px-2.5 py-0.5 rounded bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors shrink-0"
        >
          Add
        </button>
      </div>
    </div>
  );
}

const labelClass =
  "block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1";

const inputClass =
  "w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500";
