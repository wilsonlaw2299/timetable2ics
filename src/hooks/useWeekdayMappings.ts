/**
 * useWeekdayMappings
 *
 * Manages the weekday-column mapping state for the Review screen.
 *
 * Responsibilities:
 * - Holds the current list of WeekdayColumnMapping objects.
 * - Exposes a derived Map<columnIndex, WeekdayColumnMapping> for O(1) lookups.
 * - Initializes from OCR-detected mappings; remembers the last OCR snapshot
 *   so Reset can restore it.
 * - Applies sequential re-mapping when the user selects a weekday anchor.
 * - Handles Unassigned selection (single-column change, no sequence shift).
 * - Validates the full mapping list for duplicates and missing assignments.
 * - Respects user-mapping priority: user-set mappings are never overwritten by
 *   later OCR updates.
 * - Resets completely when the uploaded image changes.
 */

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  remapWeekdaysFromAnchor,
  setColumnUnassigned,
  validateWeekdayMappings,
} from "@/src/lib/timetable/weekdayDetection";
import type { WeekdayColumnMapping, WeekdayName } from "@/src/types";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface UseWeekdayMappingsResult {
  /** Current validated mappings (includes warning strings) */
  mappings: WeekdayColumnMapping[];
  /** Fast lookup: raw columnIndex → validated mapping */
  mappingByColumn: Map<number, WeekdayColumnMapping>;
  /**
   * Called when the user selects a weekday from a drop-down.
   * If weekday is null, only the selected column is unassigned.
   * Otherwise the selection acts as an anchor and the sequence is updated.
   */
  setWeekday: (columnIndex: number, weekday: WeekdayName | null) => void;
  /**
   * Replace the current mappings with fresh OCR-detected ones.
   * Only columns whose source is NOT "user" are updated.
   */
  applyOcrMappings: (ocrMappings: WeekdayColumnMapping[]) => void;
  /**
   * Restore the most recent OCR mappings.
   * If no OCR mappings exist, set all to Unassigned.
   * Does NOT apply the Monday-first fallback automatically.
   */
  resetToOcr: () => void;
  /**
   * Apply the Monday-first fallback explicitly.
   * Produces fallback-source mappings for all tracked columns.
   */
  applyMondayFirstFallback: () => void;
  /**
   * Announce text for the ARIA live region, cleared after each read.
   * Components should empty this after announcing.
   */
  liveAnnouncement: string;
  clearLiveAnnouncement: () => void;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useWeekdayMappings(
  /** Stable identity — changes when the uploaded image changes */
  imageKey: string,
  /** Optional seed mappings — used to restore persisted state on remount */
  seedMappings?: WeekdayColumnMapping[]
): UseWeekdayMappingsResult {
  const [mappings, setMappings] = useState<WeekdayColumnMapping[]>(seedMappings ?? []);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  // Snapshot of the last OCR-produced mappings (all columns, regardless of
  // whether the user has since changed them).
  const lastOcrRef = useRef<WeekdayColumnMapping[]>([]);

  // Track the previous imageKey so we only reset when it actually changes,
  // not on the initial mount (which would wipe out seedMappings).
  const prevImageKeyRef = useRef<string>(imageKey);

  // Reset everything when the image changes (not on initial mount)
  useEffect(() => {
    if (prevImageKeyRef.current === imageKey) return;
    prevImageKeyRef.current = imageKey;
    setMappings([]);
    lastOcrRef.current = [];
    setLiveAnnouncement("");
  }, [imageKey]);

  // ── applyOcrMappings ──────────────────────────────────────────────────────

  const applyOcrMappings = useCallback((ocrMappings: WeekdayColumnMapping[]) => {
    // Save the OCR snapshot unconditionally
    lastOcrRef.current = ocrMappings;

    setMappings((prev) => {
      if (prev.length === 0) {
        // No existing state — adopt OCR mappings wholesale
        return validateWeekdayMappings(ocrMappings);
      }

      // Merge: preserve user-set mappings, adopt OCR for the rest
      const ocrByColumn = new Map(ocrMappings.map((m) => [m.columnIndex, m]));
      const prevByColumn = new Map(prev.map((m) => [m.columnIndex, m]));

      // All columns referenced by either side
      const allColumns = new Set([
        ...Array.from(prevByColumn.keys()),
        ...Array.from(ocrByColumn.keys()),
      ]);

      const merged: WeekdayColumnMapping[] = [];
      for (const col of Array.from(allColumns).sort((a, b) => a - b)) {
        const existing = prevByColumn.get(col);
        const fromOcr = ocrByColumn.get(col);

        if (existing?.source === "user") {
          // User mapping takes priority
          merged.push(existing);
        } else if (fromOcr) {
          merged.push(fromOcr);
        } else if (existing) {
          merged.push(existing);
        }
      }

      return validateWeekdayMappings(merged);
    });
  }, []);

  // ── setWeekday ────────────────────────────────────────────────────────────

  const setWeekday = useCallback(
    (columnIndex: number, weekday: WeekdayName | null) => {
      setMappings((prev) => {
        let next: WeekdayColumnMapping[];

        if (weekday === null) {
          // Unassigned: only change the selected column
          next = setColumnUnassigned(prev, columnIndex);
        } else {
          // Anchor remap: sequence all columns around the anchor
          next = remapWeekdaysFromAnchor(prev, columnIndex, weekday);
        }

        const validated = validateWeekdayMappings(next);

        // Build an announcement for changed columns
        const prevByCol = new Map(prev.map((m) => [m.columnIndex, m]));
        const changed = validated.filter((m) => {
          const p = prevByCol.get(m.columnIndex);
          return p?.weekday !== m.weekday;
        });

        if (changed.length > 0) {
          const parts = changed.map((m) => {
            // Find display rank (1-based, sorted by columnIndex)
            const rank =
              validated
                .slice()
                .sort((a, b) => a.columnIndex - b.columnIndex)
                .findIndex((x) => x.columnIndex === m.columnIndex) + 1;
            return `Column ${rank} is ${m.weekday ?? "Unassigned"}`;
          });
          setLiveAnnouncement(`Weekday mapping updated. ${parts.join(", ")}.`);
        }

        return validated;
      });
    },
    []
  );

  // ── resetToOcr ────────────────────────────────────────────────────────────

  const resetToOcr = useCallback(() => {
    const ocr = lastOcrRef.current;
    if (ocr.length > 0) {
      setMappings(validateWeekdayMappings(ocr));
      setLiveAnnouncement("Weekday mapping reset to OCR-detected values.");
    } else {
      // No OCR mappings — set all tracked columns to Unassigned
      setMappings((prev) =>
        validateWeekdayMappings(
          prev.map((m) => ({
            ...m,
            weekday: null,
            source: "unknown" as const,
            confidence: 0,
            warnings: ["Assign a weekday before exporting this class."],
          }))
        )
      );
      setLiveAnnouncement("No OCR weekday data available. All columns set to Unassigned.");
    }
  }, []);

  // ── applyMondayFirstFallback ──────────────────────────────────────────────

  const applyMondayFirstFallback = useCallback(() => {
    setMappings((prev) => {
      if (prev.length === 0) return prev;
      const sorted = [...prev].sort((a, b) => a.columnIndex - b.columnIndex);
      const updated = sorted.map((m, rank) => ({
        ...m,
        weekday: rank < 7
          ? (["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][rank] as WeekdayName)
          : null,
        source: "fallback" as const,
        confidence: 1,
        warnings: [],
      }));
      return validateWeekdayMappings(updated);
    });
    setLiveAnnouncement("Weekday mapping updated using Monday-first fallback.");
  }, []);

  // ── Derived lookup map ────────────────────────────────────────────────────

  const mappingByColumn = new Map(mappings.map((m) => [m.columnIndex, m]));

  const clearLiveAnnouncement = useCallback(() => setLiveAnnouncement(""), []);

  return {
    mappings,
    mappingByColumn,
    setWeekday,
    applyOcrMappings,
    resetToOcr,
    applyMondayFirstFallback,
    liveAnnouncement,
    clearLiveAnnouncement,
  };
}
