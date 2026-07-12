"use client";

import React, { useId } from "react";

interface UploadZoneProps {
  isDragging: boolean;
  onDragEnter: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export function UploadZone({
  isDragging,
  onDragEnter,
  onDragLeave,
  onDragOver,
  onDrop,
  onInputChange,
}: UploadZoneProps) {
  const inputId = useId();

  return (
    <div
      role="region"
      aria-label="Timetable image upload area"
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={[
        "relative flex flex-col items-center justify-center gap-4",
        "w-full max-w-xl rounded-2xl border-2 border-dashed p-12",
        "transition-colors duration-200 cursor-pointer",
        isDragging
          ? "border-blue-500 bg-blue-50 dark:bg-blue-950/30"
          : "border-gray-300 bg-gray-50 hover:border-blue-400 hover:bg-blue-50/50 dark:border-gray-600 dark:bg-gray-800 dark:hover:border-blue-500",
      ].join(" ")}
    >
      <label htmlFor={inputId} className="flex flex-col items-center gap-3 cursor-pointer w-full">
        {/* Upload icon */}
        <svg
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
          className="h-14 w-14 text-gray-400 dark:text-gray-500"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
          />
        </svg>

        <div className="text-center">
          <p className="text-base font-medium text-gray-700 dark:text-gray-200">
            {isDragging ? "Drop your timetable here" : "Drag & drop your timetable image"}
          </p>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            or{" "}
            <span className="text-blue-600 dark:text-blue-400 font-medium underline underline-offset-2">
              browse to upload
            </span>
          </p>
          <p className="mt-2 text-xs text-gray-400 dark:text-gray-500">PNG, JPG up to 20 MB</p>
        </div>
      </label>

      <input
        id={inputId}
        type="file"
        accept="image/png,image/jpeg,image/jpg"
        aria-label="Upload timetable image"
        className="sr-only"
        onChange={onInputChange}
      />
    </div>
  );
}
