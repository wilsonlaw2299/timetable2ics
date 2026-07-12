"use client";

import { useRef, useState } from "react";
import { ClassColorToolbar } from "./ClassColorToolbar";
import { GridPaintingArea } from "./GridPaintingArea";
import { ClassCards } from "./ClassCards";
import { useGridPainting } from "@/src/hooks/useGridPainting";
import { useClassGroups } from "@/src/hooks/useClassGroups";
import { useClassOcr } from "@/src/hooks/useClassOcr";
import { createGridCells } from "@/src/lib/timetable/createGridCells";
import { DEFAULT_COLOR_ID } from "@/src/lib/timetable/classColors";
import type { ClassGroup, GridDetectionResult, UploadedImage } from "@/src/types";

interface ReviewScreenProps {
  image: UploadedImage;
  detectionResult: GridDetectionResult;
  onBack: () => void;
}

export function ReviewScreen({ image, detectionResult, onBack }: ReviewScreenProps) {
  const [initialCells] = useState(() =>
    createGridCells(detectionResult.horizontalLines, detectionResult.finalVerticalLines)
  );

  const [activeColorId, setActiveColorId] = useState(DEFAULT_COLOR_ID);
  const [activeTool, setActiveTool] = useState<"paint" | "erase">("paint");

  const {
    cells,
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
        <button
          onClick={onBack}
          className="text-sm text-blue-600 dark:text-blue-400 underline underline-offset-2 self-start"
        >
          ← Back to detection
        </button>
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
              onFieldChange={updateField}
              onRetryOcr={retryOcr}
            />
          </div>
        </>
      )}
    </section>
  );
}
