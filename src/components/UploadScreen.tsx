"use client";

import { UploadZone } from "@/src/components/UploadZone";
import { ImagePreview } from "@/src/components/ImagePreview";
import { useImageUpload } from "@/src/hooks/useImageUpload";
import type { UploadedImage } from "@/src/types";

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
        </>
      )}
    </section>
  );
}
