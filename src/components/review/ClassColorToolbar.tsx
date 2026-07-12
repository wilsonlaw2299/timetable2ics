"use client";

import { CLASS_COLORS } from "@/src/lib/timetable/classColors";

interface ClassColorToolbarProps {
  activeColorId: string;
  activeTool: "paint" | "erase";
  canUndo: boolean;
  canRedo: boolean;
  onColorSelect: (colorId: string) => void;
  onToolSelect: (tool: "paint" | "erase") => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearAll: () => void;
}

export function ClassColorToolbar({
  activeColorId,
  activeTool,
  canUndo,
  canRedo,
  onColorSelect,
  onToolSelect,
  onUndo,
  onRedo,
  onClearAll,
}: ClassColorToolbarProps) {
  return (
    <div
      className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
      role="toolbar"
      aria-label="Painting tools"
    >
      {/* Color swatches */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Class colors">
        {CLASS_COLORS.map((color) => {
          const isActive = color.id === activeColorId && activeTool === "paint";
          return (
            <button
              key={color.id}
              onClick={() => { onColorSelect(color.id); onToolSelect("paint"); }}
              aria-label={color.name}
              aria-pressed={isActive}
              title={color.name}
              className={[
                "relative w-8 h-8 rounded-full transition-all focus:outline-none focus:ring-2 focus:ring-offset-1",
                `focus:ring-[${color.stroke}]`,
                isActive
                  ? "ring-2 ring-offset-2 scale-110"
                  : "hover:scale-105 ring-1 ring-gray-200 dark:ring-gray-700",
              ].join(" ")}
              style={{
                backgroundColor: color.strongFill,
                outlineColor: color.stroke,
                ...(isActive ? { boxShadow: `0 0 0 3px ${color.stroke}` } : {}),
              }}
            >
              {isActive && (
                <svg
                  aria-hidden="true"
                  className="absolute inset-0 m-auto w-4 h-4 text-white drop-shadow"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={3}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              )}
              <span className="sr-only">{color.name}{isActive ? " (active)" : ""}</span>
            </button>
          );
        })}
      </div>

      <div className="h-6 w-px bg-gray-200 dark:bg-gray-700 mx-1" aria-hidden="true" />

      {/* Tool buttons */}
      <div className="flex items-center gap-1" role="group" aria-label="Drawing tools">
        <ToolButton
          label="Paint"
          pressed={activeTool === "paint"}
          onClick={() => onToolSelect("paint")}
          icon={
            <svg aria-hidden="true" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536M9 13l6.5-6.5a2 2 0 112.828 2.828L11.828 15.828a2 2 0 01-1.414.586H8v-2.414a2 2 0 01.586-1.414z" />
            </svg>
          }
        />
        <ToolButton
          label="Eraser"
          pressed={activeTool === "erase"}
          onClick={() => onToolSelect("erase")}
          icon={
            <svg aria-hidden="true" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L17 7M9 21H3v-3l9-9 3 3-6 6z" />
            </svg>
          }
        />
      </div>

      <div className="h-6 w-px bg-gray-200 dark:bg-gray-700 mx-1" aria-hidden="true" />

      {/* History buttons */}
      <div className="flex items-center gap-1" role="group" aria-label="History">
        <ToolButton
          label="Undo"
          pressed={false}
          onClick={onUndo}
          disabled={!canUndo}
          icon={
            <svg aria-hidden="true" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h10a7 7 0 017 7v2M3 10l4-4M3 10l4 4" />
            </svg>
          }
        />
        <ToolButton
          label="Redo"
          pressed={false}
          onClick={onRedo}
          disabled={!canRedo}
          icon={
            <svg aria-hidden="true" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 10H11a7 7 0 00-7 7v2M21 10l-4-4M21 10l-4 4" />
            </svg>
          }
        />
        <ToolButton
          label="Clear All"
          pressed={false}
          onClick={onClearAll}
          icon={
            <svg aria-hidden="true" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          }
        />
      </div>
    </div>
  );
}

function ToolButton({
  label,
  pressed,
  disabled,
  onClick,
  icon,
}: {
  label: string;
  pressed: boolean;
  disabled?: boolean;
  onClick: () => void;
  icon: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={label}
      title={label}
      className={[
        "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1",
        pressed
          ? "bg-blue-600 text-white"
          : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700",
        disabled ? "opacity-40 cursor-not-allowed" : "",
      ].join(" ")}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
