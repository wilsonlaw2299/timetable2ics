"use client";

import Image from "next/image";
import type { UploadedImage } from "@/src/types";

interface ImagePreviewProps {
  image: UploadedImage;
  onClear: () => void;
}

export function ImagePreview({ image, onClear }: ImagePreviewProps) {
  const fileSizeKB = (image.file.size / 1024).toFixed(1);
  const fileSizeMB = (image.file.size / (1024 * 1024)).toFixed(2);
  const displaySize = image.file.size >= 1024 * 1024 ? `${fileSizeMB} MB` : `${fileSizeKB} KB`;

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-xl">
      {/* Preview card */}
      <div className="relative w-full rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image.dataUrl}
          alt="Uploaded timetable preview"
          className="w-full h-auto max-h-[480px] object-contain"
        />

        {/* Clear button */}
        <button
          onClick={onClear}
          aria-label="Remove uploaded image"
          className="absolute top-3 right-3 flex items-center justify-center w-8 h-8 rounded-full bg-gray-900/70 hover:bg-red-600 text-white transition-colors duration-150"
        >
          <svg
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* File metadata */}
      <div className="flex items-center gap-3 text-sm text-gray-500 dark:text-gray-400 w-full px-1">
        <svg
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
          className="h-4 w-4 flex-shrink-0"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
        <span className="truncate font-medium text-gray-700 dark:text-gray-200">{image.file.name}</span>
        <span className="flex-shrink-0">
          {image.width}&times;{image.height}px &bull; {displaySize}
        </span>
      </div>
    </div>
  );
}
