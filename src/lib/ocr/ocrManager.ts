/**
 * Tesseract.js OCR manager.
 *
 * - Initialises the worker once on first use.
 * - Queues OCR jobs; processes them sequentially.
 * - For each job, runs OCR on all provided canvas variants and selects the
 *   result with the strongest parser-field evidence (course code + time + venue).
 * - Ignores stale results via revision guard.
 * - Exposes a public API consumed by useClassOcr.
 */

import { parseOcrResultFull } from "@/src/lib/ocr/parseOcrResult";
import type { OcrCropVariant } from "@/src/lib/ocr/cropClassGroup";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyWorker = any;

/** Per-variant OCR result, surfaced in diagnostics. */
export interface OcrVariantResult {
  variantName: OcrCropVariant["name"];
  text: string;
  score: number;
}

/** Extended result delivered to the caller after variant selection. */
export interface OcrMultiVariantResult {
  /** The OCR text from the winning variant. */
  text: string;
  /** Name of the variant that was selected. */
  selectedVariant: OcrCropVariant["name"];
  /** Raw results from every variant (for diagnostics). */
  variantResults: OcrVariantResult[];
}

export interface OcrJob {
  groupId: string;
  revision: number;
  /**
   * All preprocessing variants to OCR.  At least one canvas must be provided.
   * If only one variant is given the manager runs it directly (no selection
   * overhead) — this preserves backward compatibility with callers that pass
   * a single canvas.
   */
  variants: OcrCropVariant[];
  onResult: (groupId: string, revision: number, result: OcrMultiVariantResult) => void;
  onError: (groupId: string, revision: number, error: string) => void;
}

let worker: AnyWorker | null = null;
let workerReady = false;
let workerInitPromise: Promise<void> | null = null;
const jobQueue: OcrJob[] = [];
let processing = false;

async function initWorker(): Promise<void> {
  if (workerReady) return;
  if (workerInitPromise) return workerInitPromise;

  workerInitPromise = (async () => {
    const Tesseract = await import("tesseract.js");
    worker = await Tesseract.createWorker("eng", 1, {
      logger: () => {},
    });
    workerReady = true;
  })();

  return workerInitPromise;
}

/**
 * Score an OCR text string by the number of parser fields it successfully
 * recognises.  Heavier weight is given to course code and time because they
 * are the most reliable discriminators.
 */
function scoreOcrText(text: string): number {
  if (!text.trim()) return 0;
  const parsed = parseOcrResultFull(text);
  let score = 0;
  if (parsed.courseCode.value)  score += 3;
  if (parsed.startTime.value)   score += 2;
  if (parsed.endTime.value)     score += 2;
  if (parsed.venue.value)       score += 1;
  if (parsed.courseTitle.value) score += 1;
  if (parsed.classType.value)   score += 1;
  return score;
}

async function processQueue(): Promise<void> {
  if (processing || jobQueue.length === 0) return;
  processing = true;

  while (jobQueue.length > 0) {
    const job = jobQueue.shift()!;
    try {
      await initWorker();

      // Run OCR on every variant and collect results
      const variantResults: OcrVariantResult[] = [];
      for (const variant of job.variants) {
        const result = await worker.recognize(variant.canvas);
        const text: string = result.data.text ?? "";
        const score = scoreOcrText(text);
        variantResults.push({ variantName: variant.name, text, score });
      }

      // Select the variant with the highest parser-field score.
      // Tie-break: prefer earlier variants (original > grayscale > threshold).
      let best = variantResults[0];
      for (let i = 1; i < variantResults.length; i++) {
        if (variantResults[i].score > best.score) best = variantResults[i];
      }

      job.onResult(job.groupId, job.revision, {
        text: best.text,
        selectedVariant: best.variantName,
        variantResults,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "OCR failed";
      job.onError(job.groupId, job.revision, message);
    }
  }

  processing = false;
}

/** Enqueue a multi-variant OCR job for a class group. */
export function enqueueOcrJob(job: OcrJob): void {
  // Remove any existing queued job for the same group (superseded)
  const existing = jobQueue.findIndex((j) => j.groupId === job.groupId);
  if (existing >= 0) jobQueue.splice(existing, 1);

  jobQueue.push(job);
  processQueue();
}

/** Remove a pending job for a group (e.g. when the group is deleted). */
export function cancelOcrJob(groupId: string): void {
  const index = jobQueue.findIndex((j) => j.groupId === groupId);
  if (index >= 0) jobQueue.splice(index, 1);
}

/** Terminate the worker on app unload. */
export function terminateOcrWorker(): void {
  if (worker) {
    worker.terminate();
    worker = null;
    workerReady = false;
    workerInitPromise = null;
  }
}
