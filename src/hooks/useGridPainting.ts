/**
 * useGridPainting
 *
 * Manages TimetableCell painting state with pointer events, undo/redo, and clear.
 * Does not re-run grid detection.
 *
 * When externalCells + externalSetCells are provided the hook operates on that
 * external state instead of an internal useState — enabling state to be lifted
 * to a parent and survive ReviewScreen unmounting.
 */

"use client";

import { useCallback, useRef, useState } from "react";
import type { TimetableCell } from "@/src/types";

type PaintAction = { cellId: string; prevColorId: string | null; nextColorId: string | null };

interface UseGridPaintingReturn {
  cells: TimetableCell[];
  setCells: React.Dispatch<React.SetStateAction<TimetableCell[]>>;
  paintCell: (cellId: string, colorId: string | null) => void;
  undo: () => void;
  redo: () => void;
  clearAll: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onPointerDown: (cellId: string, colorId: string | null) => void;
  onPointerEnter: (cellId: string, colorId: string | null) => void;
  onPointerUp: () => void;
  onDoubleClick: (cellId: string) => void;
}

export function useGridPainting(
  initialCells: TimetableCell[],
  externalCells?: TimetableCell[],
  externalSetCells?: React.Dispatch<React.SetStateAction<TimetableCell[]>>
): UseGridPaintingReturn {
  // Internal state used only when no external state is provided
  const [internalCells, internalSetCells] = useState<TimetableCell[]>(initialCells);

  const cells = externalCells ?? internalCells;
  const setCells = externalSetCells ?? internalSetCells;
  const undoStack = useRef<PaintAction[][]>([]);
  const redoStack = useRef<PaintAction[][]>([]);
  const isPainting = useRef(false);
  const strokeColorId = useRef<string | null>(null); // resolved color for current stroke
  const currentStroke = useRef<PaintAction[]>([]);
  const paintedInStroke = useRef<Set<string>>(new Set());

  const applyActions = useCallback((actions: PaintAction[], direction: "do" | "undo") => {
    setCells((prev) => {
      const map = new Map(prev.map((c) => [c.id, c]));
      for (const action of actions) {
        const cell = map.get(action.cellId);
        if (cell) {
          map.set(action.cellId, {
            ...cell,
            colorId: direction === "do" ? action.nextColorId : action.prevColorId,
          });
        }
      }
      return prev.map((c) => map.get(c.id) ?? c);
    });
  }, []);

  const paintCell = useCallback(
    (cellId: string, colorId: string | null) => {
      setCells((prev) => {
        const cell = prev.find((c) => c.id === cellId);
        if (!cell) return prev;
        if (cell.colorId === colorId) return prev;
        return prev.map((c) => (c.id === cellId ? { ...c, colorId } : c));
      });
    },
    []
  );

  const onPointerDown = useCallback(
    (cellId: string, colorId: string | null) => {
      isPainting.current = true;
      currentStroke.current = [];
      paintedInStroke.current = new Set([cellId]);
      redoStack.current = [];

      setCells((prev) => {
        const cell = prev.find((c) => c.id === cellId);
        if (!cell) return prev;
        // Clicking an already-filled cell with the same paint color → erase (toggle off)
        const resolved = colorId !== null && cell.colorId === colorId ? null : colorId;
        strokeColorId.current = resolved;
        if (cell.colorId === resolved) return prev;
        currentStroke.current.push({ cellId, prevColorId: cell.colorId, nextColorId: resolved });
        return prev.map((c) => (c.id === cellId ? { ...c, colorId: resolved } : c));
      });
    },
    []
  );

  const onPointerEnter = useCallback(
    (cellId: string, _colorId: string | null) => {
      if (!isPainting.current) return;
      if (paintedInStroke.current.has(cellId)) return;
      paintedInStroke.current.add(cellId);
      // Use the stroke's resolved color (set on pointerdown) for the whole drag
      const resolved = strokeColorId.current;

      setCells((prev) => {
        const cell = prev.find((c) => c.id === cellId);
        if (!cell || cell.colorId === resolved) return prev;
        currentStroke.current.push({ cellId, prevColorId: cell.colorId, nextColorId: resolved });
        return prev.map((c) => (c.id === cellId ? { ...c, colorId: resolved } : c));
      });
    },
    []
  );

  const onPointerUp = useCallback(() => {
    if (!isPainting.current) return;
    isPainting.current = false;
    if (currentStroke.current.length > 0) {
      undoStack.current.push([...currentStroke.current]);
    }
    currentStroke.current = [];
    paintedInStroke.current = new Set();
  }, []);

  /** Double-click always erases the cell, regardless of active tool. */
  const onDoubleClick = useCallback((cellId: string) => {
    // Abort any in-progress stroke first (the preceding pointerdown already fired)
    isPainting.current = false;
    if (currentStroke.current.length > 0) {
      undoStack.current.push([...currentStroke.current]);
      currentStroke.current = [];
      paintedInStroke.current = new Set();
    }
    redoStack.current = [];
    setCells((prev) => {
      const cell = prev.find((c) => c.id === cellId);
      if (!cell || cell.colorId === null) return prev;
      undoStack.current.push([{ cellId, prevColorId: cell.colorId, nextColorId: null }]);
      return prev.map((c) => (c.id === cellId ? { ...c, colorId: null } : c));
    });
  }, []);

  const undo = useCallback(() => {
    const actions = undoStack.current.pop();
    if (!actions) return;
    redoStack.current.push(actions);
    applyActions(actions, "undo");
  }, [applyActions]);

  const redo = useCallback(() => {
    const actions = redoStack.current.pop();
    if (!actions) return;
    undoStack.current.push(actions);
    applyActions(actions, "do");
  }, [applyActions]);

  const clearAll = useCallback(() => {
    setCells((prev) => {
      const actions: PaintAction[] = prev
        .filter((c) => c.colorId !== null)
        .map((c) => ({ cellId: c.id, prevColorId: c.colorId, nextColorId: null }));
      if (actions.length > 0) {
        undoStack.current.push(actions);
        redoStack.current = [];
      }
      return prev.map((c) => (c.colorId !== null ? { ...c, colorId: null } : c));
    });
  }, []);

  return {
    cells,
    setCells,
    paintCell,
    undo,
    redo,
    clearAll,
    canUndo: undoStack.current.length > 0,
    canRedo: redoStack.current.length > 0,
    onPointerDown,
    onPointerEnter,
    onPointerUp,
    onDoubleClick,
  };
}
