"use client";

/**
 * ExportScreen — Phase 3 Export Builder.
 *
 * Layout:
 *   [Toolbar]
 *   [Term & Holidays — full width, collapsible, starts collapsed]
 *   [Weekly Preview | Event Editor] ← always visible, fills remaining height
 *
 * Mobile: Term & Holidays → Weekly Preview → bottom sheet (Event/Field Mapping).
 */

import { useState, useMemo, useCallback } from "react";
import type { ExportState } from "@/src/types/export";
import { useExportState } from "@/src/hooks/useExportState";
import { ScheduleView } from "./ScheduleView";
import { EventEditor } from "./EventEditor";
import { TermControls } from "./TermControls";
import { FieldMappingBuilder } from "./FieldMappingBuilder";
import { buildIcsFromExportState, downloadIcs } from "@/src/lib/calendar/icsExport";
import type { AcademicTerm, RecurrenceRule, Holiday, HolidayAction } from "@/src/types/export";

type EditorTab = "event" | "mapping";

export interface ExportScreenProps {
  exportState: ExportState;
  onExportStateChange: (s: ExportState) => void;
  onBack: () => void;
}

export function ExportScreen({
  exportState,
  onExportStateChange,
  onBack,
}: ExportScreenProps) {
  const {
    state,
    updateEvent,
    setFieldMapping,
    setSyncFieldMapping,
    regenerateEventFromMapping,
    setGlobalRecurrence,
    setTerm,
    addHoliday,
    updateHoliday,
    removeHoliday,
    reloadHolidaysForTerm,
    setHolidayAction,
    getOccurrencesForEvent,
  } = useExportState(exportState, onExportStateChange);

  const [selectedEventId, setSelectedEventId] = useState<string | null>(
    exportState.events[0]?.id ?? null
  );
  const [editorTab, setEditorTab] = useState<EditorTab>("event");
  const [bottomSheetOpen, setBottomSheetOpen] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState(false);

  const selectedEvent = state.events.find((e) => e.id === selectedEventId) ?? null;

  const occurrences = useMemo(
    () => (selectedEventId ? getOccurrencesForEvent(selectedEventId) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedEventId, state]
  );

  // Example values for the field mapping preview — from first event's generated fields
  const exampleValues = useMemo(() => {
    const first = state.events[0];
    if (!first) return {};
    return {
      courseCode: first.courseCode,
      courseTitle: first.courseTitle,
      classType: first.classType,
      venue: first.venue,
      time: `${first.startTime}–${first.endTime}`,
    };
  }, [state.events]);

  function handleSelectEvent(id: string) {
    setSelectedEventId(id);
    setEditorTab("event");
    setBottomSheetOpen(true);
  }

  function handleExport() {
    setExportError(null);
    setExportSuccess(false);
    const { value, error } = buildIcsFromExportState(state);
    if (error || !value) {
      setExportError(error?.message ?? "Export failed.");
      return;
    }
    downloadIcs(value, "timetable.ics");
    setExportSuccess(true);
    setTimeout(() => setExportSuccess(false), 3000);
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden bg-gray-50 dark:bg-gray-950">
      {/* Centered content wrapper */}
      <div className="flex flex-col flex-1 min-h-0 w-full max-w-[1500px] mx-auto">

      {/* Top toolbar */}
      <div className="flex items-center justify-between px-6 lg:px-8 py-3 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shrink-0">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clipRule="evenodd" />
          </svg>
          Review
        </button>

        <div className="flex items-center gap-2">
          {exportSuccess && (
            <span className="text-xs text-green-600 dark:text-green-400 font-medium">
              Downloaded!
            </span>
          )}
          {exportError && (
            <span className="text-xs text-red-600 dark:text-red-400">
              {exportError}
            </span>
          )}
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
            Export .ics
          </button>
        </div>
      </div>

      {/* ── Term & Holidays — full width ── */}
      <div className="shrink-0 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-6 lg:px-8">
        <TermControlsCollapsible
          term={state.term}
          onTermChange={setTerm}
          globalRecurrence={state.globalRecurrence}
          onGlobalRecurrenceChange={setGlobalRecurrence}
          holidays={state.holidays}
          holidayAction={state.holidayAction}
          onHolidayAction={setHolidayAction}
          onUpdateHoliday={updateHoliday}
          onAddHoliday={addHoliday}
          onRemoveHoliday={removeHoliday}
          onReloadHolidays={reloadHolidaysForTerm}
        />
      </div>

      {/* ── Schedule + Editor row ── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Schedule list (left on desktop, full on mobile) */}
        <div className="flex-1 overflow-y-auto px-6 lg:px-8 py-4 min-w-0">
          <ScheduleView
            state={state}
            selectedEventId={selectedEventId}
            onSelectEvent={handleSelectEvent}
          />
        </div>

        {/* Editor panel (right, desktop only) */}
        <div className="hidden lg:flex flex-col w-96 shrink-0 border-l border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-hidden">
          <EditorTabs tab={editorTab} onChange={setEditorTab} hasEvent={!!selectedEvent} />
          <div className="flex-1 overflow-y-auto">
            {editorTab === "event" && selectedEvent ? (
              <EventEditor
                key={selectedEvent.id}
                event={selectedEvent}
                occurrences={occurrences}
                fieldMapping={state.fieldMapping}
                onUpdate={(patch) => updateEvent(selectedEvent.id, patch)}
                onRegenerate={() => regenerateEventFromMapping(selectedEvent.id)}
                onClose={() => setSelectedEventId(null)}
                globalRecurrence={state.globalRecurrence}
              />
            ) : editorTab === "event" ? (
              <NoSelection />
            ) : (
              <div className="p-4">
                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-4">
                  Field Mapping
                </p>
                <FieldMappingBuilder
                  mapping={state.fieldMapping}
                  exampleValues={exampleValues}
                  onChange={(fm) => setFieldMapping(fm, selectedEventId)}
                  syncToAll={state.syncFieldMappingToAllEvents}
                  onSyncChange={setSyncFieldMapping}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Mobile bottom sheet ── */}
      {bottomSheetOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setBottomSheetOpen(false)}
          />
          <div className="relative z-10 bg-white dark:bg-gray-900 rounded-t-2xl shadow-xl max-h-[85vh] flex flex-col">
            <div className="flex justify-center pt-3 pb-1 shrink-0">
              <div className="w-8 h-1 rounded-full bg-gray-300 dark:bg-gray-600" />
            </div>
            <EditorTabs tab={editorTab} onChange={setEditorTab} hasEvent={!!selectedEvent} />
            <div className="flex-1 overflow-y-auto">
              {editorTab === "event" && selectedEvent ? (
                <EventEditor
                  key={selectedEvent.id}
                  event={selectedEvent}
                  occurrences={occurrences}
                  fieldMapping={state.fieldMapping}
                  onUpdate={(patch) => updateEvent(selectedEvent.id, patch)}
                  onRegenerate={() => regenerateEventFromMapping(selectedEvent.id)}
                  onClose={() => setBottomSheetOpen(false)}
                  globalRecurrence={state.globalRecurrence}
                />
              ) : (
                <div className="p-4">
                  <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-4">
                    Field Mapping
                  </p>
                  <FieldMappingBuilder
                    mapping={state.fieldMapping}
                    exampleValues={exampleValues}
                    onChange={(fm) => setFieldMapping(fm, selectedEventId)}
                    syncToAll={state.syncFieldMappingToAllEvents}
                    onSyncChange={setSyncFieldMapping}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile FAB — open mapping sheet */}
      {!bottomSheetOpen && (
        <div className="lg:hidden fixed bottom-4 right-4 z-40">
          <button
            onClick={() => { setEditorTab("mapping"); setBottomSheetOpen(true); }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-blue-600 text-white text-sm font-medium shadow-lg hover:bg-blue-700 transition-colors"
          >
            Field Mapping
          </button>
        </div>
      )}

      </div>{/* end centered wrapper */}
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function EditorTabs({
  tab,
  onChange,
  hasEvent,
}: {
  tab: EditorTab;
  onChange: (t: EditorTab) => void;
  hasEvent: boolean;
}) {
  return (
    <div className="flex border-b border-gray-200 dark:border-gray-700 shrink-0">
      {(["event", "mapping"] as EditorTab[]).map((t) => (
        <button
          key={t}
          onClick={() => onChange(t)}
          disabled={t === "event" && !hasEvent}
          className={[
            "flex-1 py-2.5 text-xs font-medium transition-colors border-b-2",
            tab === t
              ? "border-blue-600 text-blue-600 dark:text-blue-400"
              : "border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200",
            t === "event" && !hasEvent ? "opacity-40 cursor-default" : "",
          ].join(" ")}
        >
          {t === "event" ? "Event" : "Field Mapping"}
        </button>
      ))}
    </div>
  );
}

function NoSelection() {
  return (
    <div className="flex items-center justify-center h-48 text-gray-400 dark:text-gray-500 text-sm px-6 text-center">
      Click an event in the schedule to edit it.
    </div>
  );
}

// ── Collapsible Term & Holidays wrapper ──────────────────────────────────────

interface TermControlsCollapsibleProps {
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

function TermControlsCollapsible(props: TermControlsCollapsibleProps) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between py-2.5 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors"
        aria-expanded={open}
      >
        <span>Term &amp; Holidays</span>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
        </svg>
      </button>
      {open && (
        <div className="pb-4">
          <TermControls
            term={props.term}
            onTermChange={props.onTermChange}
            globalRecurrence={props.globalRecurrence}
            onGlobalRecurrenceChange={props.onGlobalRecurrenceChange}
            holidays={props.holidays}
            holidayAction={props.holidayAction}
            onHolidayAction={props.onHolidayAction}
            onUpdateHoliday={props.onUpdateHoliday}
            onAddHoliday={props.onAddHoliday}
            onRemoveHoliday={props.onRemoveHoliday}
            onReloadHolidays={props.onReloadHolidays}
          />
        </div>
      )}
    </div>
  );
}
