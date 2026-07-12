"use client";

import { useCallback, useEffect, useState } from "react";
import { loadOpenCV, retryOpenCV } from "@/src/lib/image/opencv";
import type { OpenCVStatus } from "@/src/types";

interface UseOpenCVReturn {
  status: OpenCVStatus;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cv: any | null;
  error: string | null;
  /** Clear the error and retry OpenCV initialization. */
  retry: () => void;
}

/**
 * Loads OpenCV.js once on mount and tracks its readiness status.
 * Returns the cv object once loaded so callers never access window.cv directly.
 * Exposes a retry() function that can be called after an error to try again.
 */
export function useOpenCV(): UseOpenCVReturn {
  const [status, setStatus] = useState<OpenCVStatus>("idle");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [cv, setCv] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Increment to re-trigger the load effect without remounting
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    setStatus("loading");
    setError(null);

    loadOpenCV()
      .then((loadedCv) => {
        if (cancelled) return;
        setCv(loadedCv);
        setStatus("ready");
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setError(err.message);
        setStatus("error");
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setCv(null);
    retryOpenCV();           // clears the cached init promise
    setAttempt((n) => n + 1); // re-triggers the effect
  }, []);

  return { status, cv, error, retry };
}

