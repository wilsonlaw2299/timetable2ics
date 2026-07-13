"use client";

import { useEffect, useMemo, useCallback, useRef, useState } from "react";
import { ClassColorToolbar } from "./ClassColorToolbar";
import { GridPaintingArea } from "./GridPaintingArea";
import { ClassCards } from "./ClassCards";
import { useGridPainting } from "@/src/hooks/useGridPainting";
import { useClassGroups } from "@/src/hooks/useClassGroups";
import { useClassOcr } from "@/src/hooks/useClassOcr";
import { useWeekdayMappings } from "@/src/hooks/useWeekdayMappings";
import { createGridCells } from "@/src/lib/timetable/createGridCells";
import { DEFAULT_COLOR_ID } from "@/src/lib/timetable/classColors";
import {
  buildColumnBoundaries,
  detectWeekdayColumns,
} from "@/src/lib/timetable/weekdayDetection";
import type { ClassGroup, ClassRecord, GridDetectionResult, UploadedImage, WeekdayColumnMapping } from "@/src/types";

interface ReviewScreenProps {
  image: UploadedImage;
  detectionResult: GridDetectionResult;
  onBack: () => void;
  onContinue?: (records: ClassRecord[], mappingByColumn: Map<number, WeekdayColumnMapping>) => void;
}

export function ReviewScreen({ image, detectionResult, onBack, onContinue }: ReviewScreenProps) {
  const [initialCells] = useState(() =>
    createGridCells(detectionResult.horizontalLines, detectionResult.finalVerticalLines)
  );

  const [activeColorId, setActiveColorId] = useState(DEFAULT_COLOR_ID);
  const [activeTool, setActiveTool] = useState<"paint" | "erase">("paint");

  const {
    cells,
    setCells,
    undo,
    redo,
    clearAll,
    canUndo,
    canRedo,
    onPointerDown,
    onPointerEnter,
    onPointerUp,
    onDoubleClick,
  } = useGridPainting(initialCells);

  const prevGroupsRef = useRef<ClassGroup[]>([]);
  const classGroups = useClassGroups(cells, prevGroupsRef.current);
  prevGroupsRef.current = classGroups;

  const imgRef = useRef<HTMLImageElement>(null);

  const { records, updateField, retryOcr } = useClassOcr(
    classGroups,
    imgRef,
    image.width,
    image.height
  );

  // Change the color of all cells belonging to a group
  const changeGroupColor = useCallback(
    (groupId: string, colorId: string) => {
      const group = classGroups.find((g) => g.id === groupId);
      if (!group) return;
      const cellIdSet = new Set(group.cellIds);
      setCells((prev) =>
        prev.map((c) => (cellIdSet.has(c.id) ? { ...c, colorId } : c))
      );
    },
    [classGroups, setCells]
  );

  // ── Weekday mapping ────────────────────────────────────────────────────────

  // Use the image objectUrl as a stable identity key that changes only when
  // the uploaded image changes.
  const {
    mappingByColumn: weekdayMappingByColumn,
    setWeekday,
    applyOcrMappings,
  } = useWeekdayMappings(image.objectUrl);

  // Determine the set of unique schedule column indexes from the grid cells.
  // These are the weekdayColumnIndex values (>= 0) present in the current grid.
  const scheduleColumnIndexes = useMemo(() => {
    const seen = new Set<number>();
    for (const cell of initialCells) {
      if (cell.weekdayColumnIndex >= 0) seen.add(cell.weekdayColumnIndex);
    }
    return Array.from(seen).sort((a, b) => a - b);
  }, [initialCells]);

  // Initialize weekday mappings: first try OCR on the header row, fall back to Unassigned.
  const initializedRef = useRef(false);
  useEffect(() => {
    if (initializedRef.current || scheduleColumnIndexes.length === 0) return;
    initializedRef.current = true;

    // Build column boundaries from the vertical lines (skip col 0 = time label).
    // finalVerticalLines are sorted by x; adjacent pairs form column boundaries.
    const xCoords = Array.from(
      new Set(detectionResult.finalVerticalLines.map((l) => l.x1))
    ).sort((a, b) => a - b);
    // Skip the first boundary pair (col 0 = time-label col); schedule columns start at xCoords[1]
    const scheduleBoundaries = buildColumnBoundaries(xCoords).filter(
      (b) => b.columnIndex >= 1
    ).map((b, i) => ({ ...b, columnIndex: i })); // re-index to 0-based schedule columns

    // Use the header row height as the crop region for weekday detection.
    // The first two horizontal lines bound the header row.
    const yCoords = Array.from(
      new Set(detectionResult.horizontalLines.map((l) => l.y1))
    ).sort((a, b) => a - b);
    const headerTop = yCoords[0] ?? 0;
    const headerBottom = yCoords[1] ?? Math.round(image.height * 0.12);

    // OCR the header strip and detect weekday labels
    const detectFromHeaderOcr = async () => {
      try {
        const Tesseract = await import("tesseract.js");
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = Math.max(1, headerBottom - headerTop);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("canvas 2d context unavailable");

        const img = new Image();
        img.src = image.dataUrl;
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = reject;
        });

        ctx.drawImage(img, 0, headerTop, image.width, headerBottom - headerTop, 0, 0, canvas.width, canvas.height);

        const result = await Tesseract.recognize(canvas, "eng", { logger: () => {} });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const rawWords: any[] = (result.data as any).words ?? [];
        const words = rawWords.map((w) => ({
          text: w.text as string,
          x: (w.bbox?.x0 ?? w.x ?? 0) as number,
          y: (w.bbox?.y0 ?? w.y ?? 0) as number,
          width: (w.bbox ? w.bbox.x1 - w.bbox.x0 : w.width ?? 0) as number,
          height: (w.bbox ? w.bbox.y1 - w.bbox.y0 : w.height ?? 0) as number,
          confidence: (w.confidence ?? 50) as number,
        }));

        const detected = detectWeekdayColumns(words, scheduleBoundaries);

        // Build final mappings: use detected weekday if found, else Unassigned
        const ocrByColumn = new Map(detected.map((m) => [m.columnIndex, m]));
        const initialMappings: WeekdayColumnMapping[] = scheduleColumnIndexes.map((idx) => {
          const ocr = ocrByColumn.get(idx);
          if (ocr) return ocr;
          return {
            columnIndex: idx,
            weekday: null,
            source: "unknown" as const,
            confidence: 0,
            warnings: ["Assign a weekday before exporting this class."],
          };
        });
        applyOcrMappings(initialMappings);
      } catch {
        // OCR failed — fall back to all-Unassigned
        const initialMappings: WeekdayColumnMapping[] = scheduleColumnIndexes.map((idx) => ({
          columnIndex: idx,
          weekday: null,
          source: "unknown" as const,
          confidence: 0,
          warnings: ["Assign a weekday before exporting this class."],
        }));
        applyOcrMappings(initialMappings);
      }
    };

    detectFromHeaderOcr();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheduleColumnIndexes]);

  const hasLines =
    detectionResult.horizontalLines.length >= 2 &&
    detectionResult.finalVerticalLines.length >= 2;

  return (
    <section className="flex flex-col gap-6 w-full">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={imgRef} src={image.dataUrl} alt="" aria-hidden="true" className="sr-only" />

      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-semibold text-gray-800 dark:text-gray-100">Review Classes</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Paint timetable cells to identify your classes. OCR runs automatically.
          </p>
        </div>
        <div className="flex items-center gap-3 self-start">
          <button
            onClick={onBack}
            className="text-sm text-blue-600 dark:text-blue-400 underline underline-offset-2"
          >
            ← Back to detection
          </button>
          {onContinue && (
            <button
              onClick={() => onContinue(records, weekdayMappingByColumn)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
            >
              Continue to Export →
            </button>
          )}
        </div>
      </div>

      {/* No grid warning */}
      {!hasLines && (
        <div role="alert" className="rounded-xl border border-yellow-200 bg-yellow-50 dark:border-yellow-800 dark:bg-yellow-950/40 p-4 text-sm text-yellow-800 dark:text-yellow-300">
          <strong className="font-semibold">Not enough grid lines detected.</strong>{" "}
          Go back to Detection and check the results before reviewing.
        </div>
      )}

      {hasLines && (
        <>
          {/* 1. Color-selection and painting tools */}
          <ClassColorToolbar
            activeColorId={activeColorId}
            activeTool={activeTool}
            canUndo={canUndo}
            canRedo={canRedo}
            onColorSelect={setActiveColorId}
            onToolSelect={setActiveTool}
            onUndo={undo}
            onRedo={redo}
            onClearAll={clearAll}
          />

          {/* 2. Interactive timetable grid-painting area */}
          <GridPaintingArea
            image={image}
            cells={cells}
            classGroups={classGroups}
            activeColorId={activeColorId}
            activeTool={activeTool}
            onPointerDown={onPointerDown}
            onPointerEnter={onPointerEnter}
            onPointerUp={onPointerUp}
            onDoubleClick={onDoubleClick}
          />

          {/* 3. Color-matched class cards with OCR */}
          <div className="flex flex-col gap-4">
            <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-100">
              Detected Classes
              {classGroups.length > 0 && (
                <span className="ml-2 text-sm font-normal text-gray-400 dark:text-gray-500">
                  ({classGroups.length})
                </span>
              )}
            </h3>
            <ClassCards
              classGroups={classGroups}
              classRecords={records}
              weekdayMappingByColumn={weekdayMappingByColumn}
              onFieldChange={updateField}
              onRetryOcr={retryOcr}
              onWeekdayChange={setWeekday}
              onColorChange={changeGroupColor}
            />
          </div>
        </>
      )}
    </section>
  );
}
