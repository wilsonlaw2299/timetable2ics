"use client";

import { useCallback, useEffect, useRef } from "react";
import { getColor } from "@/src/lib/timetable/classColors";
import type { TimetableCell, UploadedImage } from "@/src/types";

interface GridPaintingAreaProps {
  image: UploadedImage;
  cells: TimetableCell[];
  activeColorId: string;
  activeTool: "paint" | "erase";
  onPointerDown: (cellId: string, colorId: string | null) => void;
  onPointerEnter: (cellId: string, colorId: string | null) => void;
  onPointerUp: () => void;
  onDoubleClick: (cellId: string) => void;
}

export function GridPaintingArea({
  image,
  cells,
  activeColorId,
  activeTool,
  onPointerDown,
  onPointerEnter,
  onPointerUp,
  onDoubleClick,
}: GridPaintingAreaProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const isPaintingRef = useRef(false);

  const getTargetColorId = useCallback(
    () => (activeTool === "paint" ? activeColorId : null),
    [activeTool, activeColorId]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<SVGRectElement>, cellId: string) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.currentTarget.setPointerCapture(e.pointerId);
      isPaintingRef.current = true;
      onPointerDown(cellId, getTargetColorId());
    },
    [onPointerDown, getTargetColorId]
  );

  const handlePointerEnter = useCallback(
    (cellId: string) => {
      if (!isPaintingRef.current) return;
      onPointerEnter(cellId, getTargetColorId());
    },
    [onPointerEnter, getTargetColorId]
  );

  const handlePointerUp = useCallback(() => {
    isPaintingRef.current = false;
    onPointerUp();
  }, [onPointerUp]);

  // Global pointer up so releasing outside SVG ends the stroke
  useEffect(() => {
    const handler = () => {
      if (isPaintingRef.current) {
        isPaintingRef.current = false;
        onPointerUp();
      }
    };
    window.addEventListener("pointerup", handler);
    return () => window.removeEventListener("pointerup", handler);
  }, [onPointerUp]);

  // All cells are paintable — including the header row and time-label column.
  const paintableCells = cells;

  return (
    <div className="relative rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image.objectUrl}
        alt="Timetable"
        className="block h-auto w-full"
        draggable={false}
      />

      <svg
        ref={svgRef}
        className="absolute inset-0 h-full w-full cursor-crosshair"
        viewBox={`0 0 ${image.width} ${image.height}`}
        preserveAspectRatio="none"
        aria-label="Timetable grid painting area"
        role="img"
        onPointerUp={handlePointerUp}
      >
        {paintableCells.map((cell) => {
          const color = cell.colorId ? getColor(cell.colorId) : null;
          return (
            <rect
              key={cell.id}
              x={cell.x}
              y={cell.y}
              width={cell.width}
              height={cell.height}
              fill={color ? color.fill : "transparent"}
              fillOpacity={color ? 0.5 : 0}
              stroke={color ? color.stroke : "transparent"}
              strokeWidth={color ? 1 : 0}
              strokeOpacity={color ? 0.7 : 0}
              tabIndex={0}
              role="button"
              aria-label={`Cell row ${cell.rowIndex} column ${cell.columnIndex}${cell.colorId ? ` painted ${cell.colorId}` : ""}`}
              className="outline-none"
              style={{ touchAction: "none" }}
              onPointerDown={(e) => handlePointerDown(e, cell.id)}
              onPointerEnter={() => handlePointerEnter(cell.id)}
              onDoubleClick={() => onDoubleClick(cell.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  onPointerDown(cell.id, getTargetColorId());
                  onPointerUp();
                } else if (e.key === "Delete" || e.key === "Backspace") {
                  onPointerDown(cell.id, null);
                  onPointerUp();
                }
              }}
            />
          );
        })}
      </svg>
    </div>
  );
}
