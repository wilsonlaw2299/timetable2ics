"use client";

import Image from "next/image";
import { UploadZone } from "@/src/components/UploadZone";
import { ImagePreview } from "@/src/components/ImagePreview";
import { useImageUpload } from "@/src/hooks/useImageUpload";
import type { UploadedImage } from "@/src/types";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

interface UploadScreenProps {
  onImageReady: (image: UploadedImage) => void;
}

export function UploadScreen({ onImageReady }: UploadScreenProps) {
  const {
    uploadedImage,
    isDragging,
    error,
    handleDragEnter,
    handleDragLeave,
    handleDragOver,
    handleDrop,
    handleInputChange,
    clearImage,
  } = useImageUpload();

  return (
    <section className="flex flex-col items-center gap-6 w-full">
      <div className="text-center">
        <h2 className="text-2xl font-semibold text-gray-800 dark:text-gray-100">
          Upload Your Timetable
        </h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Upload a screenshot of your university timetable to get started.
        </p>
      </div>

      {uploadedImage ? (
        <>
          <ImagePreview image={uploadedImage} onClear={clearImage} />
          <button
            onClick={() => onImageReady(uploadedImage)}
            className="mt-2 px-8 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold text-sm transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Detect Timetable →
          </button>
        </>
      ) : (
        <>
          <UploadZone
            isDragging={isDragging}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            onInputChange={handleInputChange}
          />
          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          <div className="w-full max-w-2xl rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/40 p-4">
            <p className="text-sm font-semibold text-amber-800 dark:text-amber-300 mb-1">📐 Before uploading, please make sure your image:</p>
            <ul className="list-disc list-inside text-sm text-amber-700 dark:text-amber-400 space-y-0.5 mb-3">
              <li>Is <strong>cropped to the table area only</strong> — remove any surrounding UI or chrome</li>
              <li>Is in the <strong>correct upright orientation</strong> — rotate if needed before uploading</li>
            </ul>
            <p className="text-xs text-amber-600 dark:text-amber-500 font-medium mb-2">Example of a good input image:</p>
            <Image
              src={`${BASE_PATH}/example.png`}
              alt="Example timetable screenshot cropped to table area in correct orientation"
              width={800}
              height={400}
              className="w-full rounded-lg border border-amber-200 dark:border-amber-800 object-contain"
            />
          </div>
        </>
      )}
    </section>
  );
}
