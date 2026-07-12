"use client";

import { useEffect, useRef, useState } from "react";
import { useOpenCV } from "@/src/hooks/useOpenCV";
import { detectGrid } from "@/src/lib/timetable/gridDetection";
import type { GridDetectionResult, GridStatus, UploadedImage } from "@/src/types";

interface DetectionScreenProps {
  image: UploadedImage;
  onBack: () => void;
  onContinue: (result: GridDetectionResult) => void;
}

// ─── OpenCV status badge ─────────────────────────────────────────────────────

function OpenCVBadge({
  status,
  error,
}: {
  status: "idle" | "loading" | "ready" | "error";
  error: string | null;
}) {
  const configs = {
    idle:    { dot: "bg-gray-400",              text: "text-gray-600 dark:text-gray-400",   label: "OpenCV idle" },
    loading: { dot: "bg-yellow-400 animate-pulse", text: "text-yellow-700 dark:text-yellow-400", label: "Loading OpenCV…" },
    ready:   { dot: "bg-green-500",             text: "text-green-700 dark:text-green-400", label: "OpenCV Ready" },
    error:   { dot: "bg-red-500",               text: "text-red-700 dark:text-red-400",     label: "OpenCV Failed" },
  };
  const c = configs[status];
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className={`inline-block w-2.5 h-2.5 rounded-full flex-shrink-0 ${c.dot}`} aria-hidden="true" />
      <span className={`font-medium ${c.text}`}>{c.label}</span>
      {status === "error" && error && (
        <span className="text-xs text-red-500 truncate max-w-xs" title={error}>— {error}</span>
      )}
    </div>
  );
}

// ─── Grid status badge ────────────────────────────────────────────────────────

function GridBadge({ status }: { status: GridStatus | "processing" | null }) {
  if (!status) return null;
  const configs: Record<string, { dot: string; text: string; label: string }> = {
    processing:     { dot: "bg-yellow-400 animate-pulse", text: "text-yellow-700 dark:text-yellow-400", label: "Processing…" },
    detected:       { dot: "bg-green-500",                text: "text-green-700 dark:text-green-400",   label: "Grid Detected" },
    "low-confidence": { dot: "bg-orange-400",             text: "text-orange-700 dark:text-orange-400", label: "Low Confidence" },
    failed:         { dot: "bg-red-500",                  text: "text-red-700 dark:text-red-400",        label: "Not Detected" },
  };
  const c = configs[status] ?? configs.failed;
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className={`inline-block w-2.5 h-2.5 rounded-full flex-shrink-0 ${c.dot}`} aria-hidden="true" />
      <span className={`font-medium ${c.text}`}>Grid: {c.label}</span>
    </div>
  );
}

function ImagePanel({ title, src, alt }: { title: string; src: string; alt: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300">{title}</h3>
      <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="w-full h-auto max-h-64 object-contain" />
      </div>
    </div>
  );
}

// ─── Stat chip ────────────────────────────────────────────────────────────────

function StatChip({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-3 rounded-xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 min-w-[110px]">
      <span className="text-xl font-bold text-gray-900 dark:text-white">{value}</span>
      <span className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 text-center">{label}</span>
    </div>
  );
}

// ─── Diagnostics panel (collapsible) ─────────────────────────────────────────

function DiagnosticsPanel({ result }: { result: GridDetectionResult }) {
  const [open, setOpen] = useState(false);
  const d = result.diagnostics;
  return (
    <div className="rounded-xl border border-gray-200 dark:border-gray-700">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/50 rounded-xl"
        aria-expanded={open}
      >
        <span>Detection diagnostics</span>
        <span aria-hidden="true">{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div className="px-4 pb-4 flex flex-col gap-4">
          {/* Stats row */}
          <div className="flex flex-wrap gap-3">
            <StatChip label="Source W" value={d.sourceWidth} />
            <StatChip label="Source H" value={d.sourceHeight} />
            <StatChip label="Raw H rows" value={d.rawHorizontalCount} />
            <StatChip label="Raw V cols" value={d.rawVerticalCount} />
            <StatChip label="Merged H" value={d.mergedHorizontalCount} />
            <StatChip label="Merged V" value={d.mergedVerticalCount} />
            <StatChip label="Method" value={d.method === "morphology" ? "Morph" : "Hough"} />
          </div>

          {/* Options used */}
          <details className="text-xs text-gray-500 dark:text-gray-400">
            <summary className="cursor-pointer select-none font-medium mb-1">Detection options</summary>
            <pre className="bg-gray-50 dark:bg-gray-900 rounded p-2 overflow-x-auto text-xs">
              {JSON.stringify(d.options, null, 2)}
            </pre>
          </details>

          {/* Intermediate image panels */}
          <h4 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
            Intermediate images
          </h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <ImagePanel title="Grayscale" src={result.grayscaleDataUrl} alt="Grayscale" />
            <ImagePanel title="Binary threshold" src={result.binaryDataUrl} alt="Binary threshold" />
            <ImagePanel title="H mask" src={result.horizontalMaskDataUrl} alt="Horizontal mask" />
            <ImagePanel title="V mask" src={result.verticalMaskDataUrl} alt="Vertical mask" />
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function DetectionScreen({ image, onBack, onContinue }: DetectionScreenProps) {
  const { status, cv, error: cvError, retry } = useOpenCV();

  const [result, setResult] = useState<GridDetectionResult | null>(null);
  const [gridStatus, setGridStatus] = useState<GridStatus | "processing" | null>(null);
  const [processingError, setProcessingError] = useState<string | null>(null);
  const [imageReady, setImageReady] = useState(false);

  const imgRef = useRef<HTMLImageElement>(null);
  const didRun = useRef(false);

  useEffect(() => {
    if (status !== "ready" || !cv || !imageReady || didRun.current) return;

    didRun.current = true;
    setGridStatus("processing");
    setProcessingError(null);

    requestAnimationFrame(() => {
      try {
        const detectionResult = detectGrid(cv, imgRef.current!);
        setResult(detectionResult);
        setGridStatus(detectionResult.diagnostics.gridStatus);
      } catch (err) {
        setProcessingError(err instanceof Error ? err.message : "Unknown error during grid detection.");
        setGridStatus("failed");
      }
    });
  }, [status, cv, imageReady]);

  function handleImageLoad() {
    setImageReady(true);
  }

  const lowConfidence = result && (
    result.horizontalLines.length < 2 || result.finalVerticalLines.length < 2
  );

  const canContinue = result && !lowConfidence;

  return (
    <section className="flex flex-col gap-6 w-full">
      {/* ── Header ── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-semibold text-gray-800 dark:text-gray-100">Grid Detection</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Detecting horizontal and vertical grid lines from your timetable.
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <OpenCVBadge status={status} error={cvError} />
          <GridBadge status={gridStatus} />
        </div>
      </div>

      {/* ── Back button ── */}
      <button
        onClick={onBack}
        className="self-start text-sm text-blue-600 dark:text-blue-400 underline underline-offset-2"
      >
        ← Back to upload
      </button>

      {/* Hidden source image */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={imgRef} src={image.dataUrl} alt="" aria-hidden="true" className="sr-only" onLoad={handleImageLoad} />

      {/* ── OpenCV error ── */}
      {status === "error" && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950/40 p-4 text-sm text-red-700 dark:text-red-400">
          <strong className="font-semibold">OpenCV failed to load.</strong>{" "}
          {cvError ?? "Please check your internet connection and reload the page."}
          <div className="mt-3">
            <button
              onClick={() => { didRun.current = false; retry(); }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-1"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* ── Spinner ── */}
      {(status === "loading" || gridStatus === "processing") && (
        <div className="flex items-center gap-3 text-sm text-gray-500 dark:text-gray-400">
          <svg aria-hidden="true" className="h-5 w-5 animate-spin text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
          </svg>
          {status === "loading" ? "Loading OpenCV…" : "Running grid detection…"}
        </div>
      )}

      {/* ── Detection error ── */}
      {processingError && (
        <div role="alert" className="rounded-xl border border-orange-200 bg-orange-50 dark:border-orange-800 dark:bg-orange-950/40 p-4 text-sm text-orange-700 dark:text-orange-400">
          <strong className="font-semibold">Detection error:</strong> {processingError}
        </div>
      )}

      {/* ── Low confidence warning ── */}
      {lowConfidence && (
        <div role="alert" className="rounded-xl border border-yellow-200 bg-yellow-50 dark:border-yellow-800 dark:bg-yellow-950/40 p-4 text-sm text-yellow-800 dark:text-yellow-300">
          <strong className="font-semibold">OpenCV is ready, but a timetable grid was not detected reliably.</strong>{" "}
          Horizontal: {result!.horizontalLines.length}, Vertical: {result!.finalVerticalLines.length}.
          Try uploading a clearer image, or expand Detection diagnostics below to inspect intermediate images.
        </div>
      )}

      {/* ── Results ── */}
      {result && !lowConfidence && (
        <div className="flex flex-wrap gap-3">
          <StatChip label="Horizontal lines" value={result.horizontalLines.length} />
          <StatChip label="Vertical lines" value={result.finalVerticalLines.length} />
          <StatChip label="Total" value={result.horizontalLines.length + result.finalVerticalLines.length} />
          <StatChip label="Method" value={result.diagnostics.method === "morphology" ? "Morphology" : "Hough"} />
        </div>
      )}

      {/* ── Primary image panels ── */}
      {result && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <ImagePanel title="Original" src={image.dataUrl} alt="Original timetable" />
          <ImagePanel title="Detected Grid" src={result.annotatedDataUrl} alt="Timetable with detected grid lines" />
        </div>
      )}

      {/* ── Legend ── */}
      {result && !lowConfidence && (
        <div className="flex items-center gap-6 text-xs text-gray-500 dark:text-gray-400">
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-4 h-1 rounded bg-green-500" aria-hidden="true" />
            Horizontal lines
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-4 h-1 rounded bg-red-500" aria-hidden="true" />
            Vertical lines
          </span>
        </div>
      )}

      {/* ── Diagnostics (collapsible) ── */}
      {result && <DiagnosticsPanel result={result} />}

      {/* ── Continue button ── */}
      {canContinue && (
        <div className="flex justify-end">
          <button
            onClick={() => onContinue(result!)}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            Continue to Review
            <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      )}
    </section>
  );
}
