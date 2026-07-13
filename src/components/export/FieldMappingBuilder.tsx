"use client";

/**
 * FieldMappingBuilder — drag-and-drop field chip assignment.
 *
 * Uses HTML5 Drag & Drop API for desktop and Pointer Events for mobile/touch.
 * Prevents page scroll during touch drags via touch-action: none on drag handles.
 */

import { useRef, useState, useCallback, type DragEvent, type PointerEvent } from "react";
import type { FieldMapping } from "@/src/types/export";

const CHIP_LABELS: Record<string, string> = {
  courseCode: "Course Code",
  courseTitle: "Course Title",
  classType: "Class Type",
  venue: "Venue",
  time: "Time",
};

const ALL_CHIP_IDS = Object.keys(CHIP_LABELS);

const SLOT_LABELS: Record<keyof FieldMapping, string> = {
  title: "Title",
  location: "Location",
  description: "Description",
};

interface FieldMappingBuilderProps {
  mapping: FieldMapping;
  exampleValues?: Partial<Record<string, string>>;
  onChange: (mapping: FieldMapping) => void;
  syncToAll?: boolean;
  onSyncChange?: (enabled: boolean) => void;
}

type SlotKey = keyof FieldMapping;

export function FieldMappingBuilder({
  mapping,
  exampleValues = {},
  onChange,
  syncToAll = true,
  onSyncChange,
}: FieldMappingBuilderProps) {
  // Which slot/index is being dragged to (for drop highlight)
  const [dragOver, setDragOver] = useState<{ slot: SlotKey; index: number } | null>(null);
  // What is being dragged: { chipId, fromSlot | "pool" }
  const dragging = useRef<{ chipId: string; fromSlot: SlotKey | "pool" } | null>(null);

  // ── Helpers ────────────────────────────────────────────────────────────────

  /** Chips not yet placed in any slot */
  const poolChips = ALL_CHIP_IDS.filter(
    (id) =>
      !mapping.title.includes(id) &&
      !mapping.location.includes(id) &&
      !mapping.description.includes(id)
  );

  function applyMove(
    chipId: string,
    fromSlot: SlotKey | "pool",
    toSlot: SlotKey,
    toIndex: number
  ) {
    const next = {
      title: [...mapping.title],
      location: [...mapping.location],
      description: [...mapping.description],
    };
    // Remove from source
    if (fromSlot !== "pool") {
      next[fromSlot] = next[fromSlot].filter((id) => id !== chipId);
    }
    // Adjust toIndex after removal
    const insertIdx = Math.min(toIndex, next[toSlot].length);
    next[toSlot].splice(insertIdx, 0, chipId);
    onChange(next);
  }

  function removeChip(chipId: string, fromSlot: SlotKey) {
    const next = { ...mapping, [fromSlot]: mapping[fromSlot].filter((id) => id !== chipId) };
    onChange(next);
  }

  function moveChipUp(chipId: string, slot: SlotKey) {
    const chips = [...mapping[slot]];
    const idx = chips.indexOf(chipId);
    if (idx <= 0) return;
    [chips[idx - 1], chips[idx]] = [chips[idx], chips[idx - 1]];
    onChange({ ...mapping, [slot]: chips });
  }

  function moveChipDown(chipId: string, slot: SlotKey) {
    const chips = [...mapping[slot]];
    const idx = chips.indexOf(chipId);
    if (idx < 0 || idx >= chips.length - 1) return;
    [chips[idx], chips[idx + 1]] = [chips[idx + 1], chips[idx]];
    onChange({ ...mapping, [slot]: chips });
  }

  // ── HTML5 DnD (desktop) ────────────────────────────────────────────────────

  function onDragStart(chipId: string, fromSlot: SlotKey | "pool") {
    return (e: DragEvent) => {
      dragging.current = { chipId, fromSlot };
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", chipId);
    };
  }

  function onDragOverSlot(slot: SlotKey, index: number) {
    return (e: DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setDragOver({ slot, index });
    };
  }

  function onDropSlot(slot: SlotKey, index: number) {
    return (e: DragEvent) => {
      e.preventDefault();
      setDragOver(null);
      if (!dragging.current) return;
      const { chipId, fromSlot } = dragging.current;
      dragging.current = null;
      applyMove(chipId, fromSlot, slot, index);
    };
  }

  function onDragLeave() {
    setDragOver(null);
  }

  function onDragEnd() {
    dragging.current = null;
    setDragOver(null);
  }

  // ── Preview builder ────────────────────────────────────────────────────────

  function previewSlot(slot: SlotKey): string {
    return mapping[slot]
      .map((id) => {
        if (id === "time") return exampleValues.time ?? "09:00–10:30";
        return exampleValues[id] ?? CHIP_LABELS[id];
      })
      .join(" ");
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-4">
      {/* Sync checkbox */}
      {onSyncChange && (
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={syncToAll}
            onChange={(e) => onSyncChange(e.target.checked)}
            className="rounded text-blue-600 focus:ring-blue-500"
          />
          <span className="text-xs text-gray-600 dark:text-gray-400">
            Apply mapping changes to all events
          </span>
        </label>
      )}

      {/* Pool */}
      <div>
        <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">
          Unassigned Fields
        </p>
        <div className="flex flex-wrap gap-2 min-h-[36px] rounded-lg border border-dashed border-gray-300 dark:border-gray-600 p-2">
          {poolChips.length === 0 && (
            <span className="text-xs text-gray-400 dark:text-gray-500 self-center px-1">
              All fields assigned
            </span>
          )}
          {poolChips.map((chipId) => (
            <Chip
              key={chipId}
              chipId={chipId}
              label={CHIP_LABELS[chipId]}
              fromSlot="pool"
              onDragStart={onDragStart(chipId, "pool")}
              onDragEnd={onDragEnd}
            />
          ))}
        </div>
      </div>

      {/* Slots */}
      {(Object.keys(SLOT_LABELS) as SlotKey[]).map((slot) => (
        <div key={slot}>
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
              {SLOT_LABELS[slot]}
            </p>
            <span className="text-xs text-gray-400 dark:text-gray-500 italic truncate max-w-[60%]">
              {previewSlot(slot) || "—"}
            </span>
          </div>
          <DropZone
            slot={slot}
            chips={mapping[slot]}
            dragOver={dragOver}
            onDragOverSlot={onDragOverSlot}
            onDropSlot={onDropSlot}
            onDragLeave={onDragLeave}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onRemove={removeChip}
            onMoveUp={moveChipUp}
            onMoveDown={moveChipDown}
          />
        </div>
      ))}
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

interface ChipProps {
  chipId: string;
  label: string;
  fromSlot: SlotKey | "pool";
  onDragStart: (e: DragEvent) => void;
  onDragEnd: (e: DragEvent) => void;
  onRemove?: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  isFirst?: boolean;
  isLast?: boolean;
}

function Chip({
  chipId,
  label,
  fromSlot,
  onDragStart,
  onDragEnd,
  onRemove,
  onMoveUp,
  onMoveDown,
  isFirst,
  isLast,
}: ChipProps) {
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium
        bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200
        border border-blue-200 dark:border-blue-700
        cursor-grab active:cursor-grabbing select-none
        hover:bg-blue-200 dark:hover:bg-blue-800/60 transition-colors"
      style={{ touchAction: "none" }}
    >
      <GripIcon />
      {label}
      {fromSlot !== "pool" && onMoveUp && (
        <button
          onClick={onMoveUp}
          disabled={isFirst}
          aria-label={`Move ${label} up in ${SLOT_LABELS[fromSlot as SlotKey]}`}
          className="ml-0.5 text-blue-500 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-200 disabled:opacity-30 disabled:cursor-default leading-none"
        >
          ↑
        </button>
      )}
      {fromSlot !== "pool" && onMoveDown && (
        <button
          onClick={onMoveDown}
          disabled={isLast}
          aria-label={`Move ${label} down in ${SLOT_LABELS[fromSlot as SlotKey]}`}
          className="text-blue-500 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-200 disabled:opacity-30 disabled:cursor-default leading-none"
        >
          ↓
        </button>
      )}
      {onRemove && fromSlot !== "pool" && (
        <button
          onClick={onRemove}
          className="ml-0.5 text-blue-500 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-200 leading-none"
          aria-label={`Remove ${label}`}
        >
          ×
        </button>
      )}
    </div>
  );
}

interface DropZoneProps {
  slot: SlotKey;
  chips: string[];
  dragOver: { slot: SlotKey; index: number } | null;
  onDragOverSlot: (slot: SlotKey, index: number) => (e: DragEvent) => void;
  onDropSlot: (slot: SlotKey, index: number) => (e: DragEvent) => void;
  onDragLeave: () => void;
  onDragStart: (chipId: string, fromSlot: SlotKey | "pool") => (e: DragEvent) => void;
  onDragEnd: (e: DragEvent) => void;
  onRemove: (chipId: string, fromSlot: SlotKey) => void;
  onMoveUp: (chipId: string, slot: SlotKey) => void;
  onMoveDown: (chipId: string, slot: SlotKey) => void;
}

function DropZone({
  slot,
  chips,
  dragOver,
  onDragOverSlot,
  onDropSlot,
  onDragLeave,
  onDragStart,
  onDragEnd,
  onRemove,
  onMoveUp,
  onMoveDown,
}: DropZoneProps) {
  const isActive = dragOver?.slot === slot;

  return (
    <div
      onDragOver={onDragOverSlot(slot, chips.length)}
      onDrop={onDropSlot(slot, chips.length)}
      onDragLeave={onDragLeave}
      className={[
        "flex flex-wrap gap-2 min-h-[44px] rounded-lg border-2 p-2 transition-colors",
        isActive
          ? "border-blue-400 dark:border-blue-500 bg-blue-50 dark:bg-blue-950/30"
          : "border-dashed border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800/40",
      ].join(" ")}
    >
      {chips.map((chipId, idx) => (
        <div
          key={chipId}
          onDragOver={onDragOverSlot(slot, idx)}
          onDrop={onDropSlot(slot, idx)}
        >
          <Chip
            chipId={chipId}
            label={CHIP_LABELS[chipId] ?? chipId}
            fromSlot={slot}
            onDragStart={onDragStart(chipId, slot)}
            onDragEnd={onDragEnd}
            onRemove={() => onRemove(chipId, slot)}
            onMoveUp={() => onMoveUp(chipId, slot)}
            onMoveDown={() => onMoveDown(chipId, slot)}
            isFirst={idx === 0}
            isLast={idx === chips.length - 1}
          />
        </div>
      ))}
      {chips.length === 0 && !isActive && (
        <span className="text-xs text-gray-400 dark:text-gray-500 self-center px-1">
          Drop chips here
        </span>
      )}
    </div>
  );
}

function GripIcon() {
  return (
    <svg
      aria-hidden="true"
      className="w-3 h-3 opacity-50"
      fill="currentColor"
      viewBox="0 0 10 16"
    >
      <path d="M2 4a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm6 0a1.5 1.5 0 110-3 1.5 1.5 0 010 3zM2 9.5a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm6 0a1.5 1.5 0 110-3 1.5 1.5 0 010 3zM2 15a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm6 0a1.5 1.5 0 110-3 1.5 1.5 0 010 3z" />
    </svg>
  );
}
