"use client";

import { useState } from "react";
import { UploadScreen } from "@/src/components/UploadScreen";
import { DetectionScreen } from "@/src/components/DetectionScreen";
import { ReviewScreen } from "@/src/components/review/ReviewScreen";
import { ExportScreen } from "@/src/components/export/ExportScreen";
import type { AppStep, GridDetectionResult, UploadedImage } from "@/src/types";
import type { ClassRecord, WeekdayColumnMapping } from "@/src/types";

export default function Home() {
  const [step, setStep] = useState<AppStep>("upload");
  const [uploadedImage, setUploadedImage] = useState<UploadedImage | null>(null);
  const [detectionResult, setDetectionResult] = useState<GridDetectionResult | null>(null);
  const [exportRecords, setExportRecords] = useState<ClassRecord[]>([]);
  const [exportMappings, setExportMappings] = useState<Map<number, WeekdayColumnMapping>>(new Map());

  function handleImageReady(image: UploadedImage) {
    setUploadedImage(image);
    setDetectionResult(null);
    setStep("detection");
  }

  const steps: { id: AppStep; label: string }[] = [
    { id: "upload", label: "Upload" },
    { id: "detection", label: "Detection" },
    { id: "review", label: "Review" },
    { id: "export", label: "Export" },
  ];

  const stepIndex = steps.findIndex((s) => s.id === step);

  return (
    <div className="flex flex-col min-h-screen bg-gray-50 dark:bg-gray-950 font-sans">
      <header className="w-full border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">Timetable2ICS</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Convert timetable screenshots to calendar files
          </p>
        </div>
      </header>

      <nav
        aria-label="Progress"
        className="w-full bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800"
      >
        <ol className="max-w-4xl mx-auto px-4 py-3 flex items-center">
          {steps.map((s, i) => (
            <li key={s.id} className="flex items-center">
              <div className="flex items-center gap-2">
                <span
                  aria-current={s.id === step ? "step" : undefined}
                  className={[
                    "flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold transition-colors",
                    i < stepIndex
                      ? "bg-blue-600 text-white"
                      : i === stepIndex
                      ? "bg-blue-600 text-white ring-2 ring-blue-300"
                      : "bg-gray-200 text-gray-400 dark:bg-gray-700 dark:text-gray-500",
                  ].join(" ")}
                >
                  {i < stepIndex ? (
                    <svg
                      aria-hidden="true"
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-3.5 w-3.5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={3}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    i + 1
                  )}
                </span>
                <span
                  className={[
                    "text-sm font-medium",
                    i <= stepIndex
                      ? "text-gray-900 dark:text-white"
                      : "text-gray-400 dark:text-gray-500",
                  ].join(" ")}
                >
                  {s.label}
                </span>
              </div>
              {i < steps.length - 1 && (
                <span aria-hidden="true" className="mx-3 h-px w-8 bg-gray-200 dark:bg-gray-700" />
              )}
            </li>
          ))}
        </ol>
      </nav>

      {/* Export step: full-width, fills remaining viewport height */}
      {step === "export" ? (
        <div className="flex-1 flex flex-col min-h-0">
          <ExportScreen
            classRecords={exportRecords}
            mappingByColumn={exportMappings}
            onBack={() => setStep("review")}
          />
        </div>
      ) : (
        <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-12">
          {step === "upload" && <UploadScreen onImageReady={handleImageReady} />}
          {step === "detection" && uploadedImage && (
            <DetectionScreen
              image={uploadedImage}
              onBack={() => setStep("upload")}
              onContinue={(result) => { setDetectionResult(result); setStep("review"); }}
            />
          )}
          {step === "review" && uploadedImage && detectionResult && (
            <ReviewScreen
              image={uploadedImage}
              detectionResult={detectionResult}
              onBack={() => setStep("detection")}
              onContinue={(records, mappings) => {
                setExportRecords(records);
                setExportMappings(mappings);
                setStep("export");
              }}
            />
          )}
        </main>
      )}

      <footer className="w-full border-t border-gray-200 dark:border-gray-800 py-4">
        <p className="text-center text-xs text-gray-400 dark:text-gray-600">
          Timetable2ICS — runs entirely in your browser
        </p>
      </footer>
    </div>
  );
}
