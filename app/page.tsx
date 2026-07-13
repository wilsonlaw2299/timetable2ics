"use client";

import { useState, useCallback } from "react";
import { UploadScreen } from "@/src/components/UploadScreen";
import { DetectionScreen } from "@/src/components/DetectionScreen";
import { ReviewScreen } from "@/src/components/review/ReviewScreen";
import { ExportScreen } from "@/src/components/export/ExportScreen";
import { DEFAULT_COLOR_ID } from "@/src/lib/timetable/classColors";
import type { AppStep, GridDetectionResult, ReviewDraft, UploadedImage } from "@/src/types";
import type { ClassRecord, WeekdayColumnMapping } from "@/src/types";
import type { ExportState } from "@/src/types/export";
import { createInitialExportState } from "@/src/hooks/useExportState";

/** Cheap content-hash for GridDetectionResult used to detect grid re-runs. */
function detectionRevisionKey(result: GridDetectionResult): string {
  return `h${result.horizontalLines.length}-v${result.finalVerticalLines.length}`;
}

/** Build the initial ReviewDraft for a new (image, detection) pair. */
function makeInitialDraft(
  image: UploadedImage,
  detection: GridDetectionResult
): ReviewDraft {
  return {
    sourceImageId: image.objectUrl,
    detectionRevision: detectionRevisionKey(detection),
    cells: [],            // ReviewScreen will call createGridCells on first mount
    classRecords: [],
    weekdayMappings: [],
    activeColorId: DEFAULT_COLOR_ID,
    activeTool: "paint",
    weekdayInitialized: false,
  };
}

export default function Home() {
  const [step, setStep] = useState<AppStep>("upload");
  const [uploadedImage, setUploadedImage] = useState<UploadedImage | null>(null);
  const [detectionResult, setDetectionResult] = useState<GridDetectionResult | null>(null);
  const [exportRecords, setExportRecords] = useState<ClassRecord[]>([]);
  const [exportMappings, setExportMappings] = useState<Map<number, WeekdayColumnMapping>>(new Map());
  // Persisted export state — survives Review ↔ Export navigation
  const [exportState, setExportState] = useState<ExportState | null>(null);
  // Persisted review draft — survives ReviewScreen unmount on Export navigation
  const [reviewDraft, setReviewDraft] = useState<ReviewDraft | null>(null);

  const handleImageReady = useCallback((image: UploadedImage) => {
    setUploadedImage(image);
    setDetectionResult(null);
    // Clear stale drafts whenever a new image is loaded
    setReviewDraft(null);
    setExportState(null);
    setStep("detection");
  }, []);

  const handleDetectionContinue = useCallback(
    (result: GridDetectionResult) => {
      setDetectionResult(result);
      setUploadedImage((currentImage) => {
        if (currentImage) {
          // Initialize review draft only if the detection result changed
          setReviewDraft((prev) => {
            const newRevision = detectionRevisionKey(result);
            if (
              prev &&
              prev.sourceImageId === currentImage.objectUrl &&
              prev.detectionRevision === newRevision
            ) {
              return prev; // reuse existing draft
            }
            return makeInitialDraft(currentImage, result);
          });
        }
        return currentImage;
      });
      setStep("review");
    },
    []
  );

  const handleReviewDraftChange = useCallback((patch: Partial<ReviewDraft>) => {
    setReviewDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const handleReviewContinue = useCallback(
    (records: ClassRecord[], mappings: Map<number, WeekdayColumnMapping>) => {
      // Only rebuild export state if the timetable changed
      const recordsChanged =
        records.length !== exportRecords.length ||
        records.some((r, i) => r.id !== exportRecords[i]?.id);
      setExportRecords(records);
      setExportMappings(mappings);
      if (recordsChanged || exportState === null) {
        setExportState(createInitialExportState(records, mappings));
      } else {
        // Preserve existing export state but refresh OCR crop/text from the
        // latest ClassRecords without overwriting any manual edits.
        setExportState((prev) => {
          if (!prev) return prev;
          const recordMap = new Map(records.map((r) => [r.id, r]));
          const events = prev.events.map((e) => {
            const r = recordMap.get(e.id);
            if (!r) return e;
            return {
              ...e,
              ocrCropDataUrl: r.ocrCropDataUrl ?? e.ocrCropDataUrl,
              rawOcrText: r.ocrText || e.rawOcrText,
            };
          });
          return { ...prev, events };
        });
      }
      setStep("export");
    },
    [exportRecords, exportState]
  );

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
      {step === "export" && exportState ? (
        <div className="flex-1 flex flex-col min-h-0">
          <ExportScreen
            exportState={exportState}
            onExportStateChange={setExportState}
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
              onContinue={handleDetectionContinue}
            />
          )}
          {step === "review" && uploadedImage && detectionResult && (
            <ReviewScreen
              image={uploadedImage}
              detectionResult={detectionResult}
              onBack={() => setStep("detection")}
              onContinue={handleReviewContinue}
              reviewDraft={reviewDraft}
              onReviewDraftChange={handleReviewDraftChange}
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

