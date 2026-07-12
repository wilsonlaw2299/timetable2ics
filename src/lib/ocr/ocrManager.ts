/**
 * Tesseract.js OCR manager.
 *
 * - Initialises the worker once on first use.
 * - Queues OCR jobs; processes them sequentially.
 * - Ignores stale results via revision guard.
 * - Exposes a public API consumed by useClassOcr.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyWorker = any;

interface OcrJob {
  groupId: string;
  revision: number;
  canvas: HTMLCanvasElement;
  onResult: (groupId: string, revision: number, text: string) => void;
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
    // Dynamic import so server-side rendering doesn't break
    const Tesseract = await import("tesseract.js");
    worker = await Tesseract.createWorker("eng", 1, {
      logger: () => {},
    });
    workerReady = true;
  })();

  return workerInitPromise;
}

async function processQueue(): Promise<void> {
  if (processing || jobQueue.length === 0) return;
  processing = true;

  while (jobQueue.length > 0) {
    const job = jobQueue.shift()!;
    try {
      await initWorker();
      const result = await worker.recognize(job.canvas);
      const text: string = result.data.text ?? "";
      job.onResult(job.groupId, job.revision, text);
    } catch (err) {
      const message = err instanceof Error ? err.message : "OCR failed";
      job.onError(job.groupId, job.revision, message);
    }
  }

  processing = false;
}

/** Enqueue an OCR job for a class group. */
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
