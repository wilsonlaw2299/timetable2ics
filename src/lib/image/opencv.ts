/**
 * OpenCV.js loader — loads /opencv.js from the same origin (public folder).
 *
 * This OpenCV 5 build (from @techstark/opencv-js) replaces window.cv with a
 * Promise after the script evaluates. Awaiting that Promise gives the resolved
 * cv Module. The previous onRuntimeInitialized hook approach does not work
 * with this build because the script overwrites window.cv with a Promise
 * before the hook is ever called.
 *
 * Initialization flow:
 *   1. Inject <script src="/opencv.js"> once (idempotent).
 *   2. Wait for the script's load event.
 *   3. Read window.cv — it will be a Promise-like object.
 *   4. Await window.cv to get the resolved Module.
 *   5. Validate: typeof resolvedCV.getBuildInformation === "function"
 *   6. Cache the resolved Module; return it on all subsequent calls.
 *
 * Retry:
 *   Call retryOpenCV() to clear the init Promise (not the script tag) and
 *   re-attempt resolution. The script is never injected twice.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type CV = any;

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    cv: any;
  }
}

/**
 * The base path the Next.js app is served under.
 * Set NEXT_PUBLIC_BASE_PATH in .env.local (e.g. "/cap2cal") for GitHub Pages.
 * Defaults to "" (root) for localhost and plain domain deployments.
 */
const BASE_PATH: string =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_BASE_PATH) || "";

const OPENCV_URL = `${BASE_PATH}/opencv.js`;
const LOAD_TIMEOUT_MS = 90_000; // 13 MB WASM — allow 90 s on slow connections

// Separate caches for the two async stages so retry can reset only the
// init stage without re-injecting the script.
let scriptPromise: Promise<void> | null = null;   // resolves when <script> fires onload
let initPromise: Promise<CV> | null = null;        // resolves with the validated cv Module

/** Inject the <script> tag once and return a Promise that resolves on load. */
function loadScript(): Promise<void> {
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector("script[data-opencv]");
    if (existing) {
      // Script was already injected (e.g. React Strict Mode double-mount).
      // If window.cv is already set the script has fully executed — resolve
      // immediately. Otherwise wait for the load event on the existing tag.
      if (window.cv !== undefined) {
        resolve();
      } else {
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener(
          "error",
          () => {
            scriptPromise = null;
            reject(
              new Error(
                `Failed to load ${OPENCV_URL}. Make sure public/opencv.js exists.`
              )
            );
          },
          { once: true }
        );
      }
      return;
    }

    const script = document.createElement("script");
    script.setAttribute("data-opencv", "true");
    script.async = true;
    script.src = OPENCV_URL;

    script.onload = () => {
      console.log("[OpenCV] Script loaded");
      console.log("[OpenCV] window.cv type:", typeof window.cv);
      console.log(
        "[OpenCV] Promise-like:",
        typeof window.cv?.then === "function"
      );
      resolve();
    };

    script.onerror = () => {
      scriptPromise = null; // allow retry
      reject(
        new Error(
          `Failed to load ${OPENCV_URL}. Make sure public/opencv.js exists.`
        )
      );
    };

    document.head.appendChild(script);
  });

  return scriptPromise;
}

/** Await the cv Module after the script has loaded. */
function initCV(): Promise<CV> {
  return new Promise<CV>((resolve, reject) => {
    const deadline = setTimeout(() => {
      reject(new Error("OpenCV.js timed out while initializing."));
    }, LOAD_TIMEOUT_MS);

    const finish = (cv: CV) => {
      clearTimeout(deadline);

      const hasBuildInfo = typeof cv?.getBuildInformation === "function";
      console.log(
        "[OpenCV] Build information available:",
        hasBuildInfo
      );

      if (!hasBuildInfo) {
        reject(
          new Error("OpenCV resolved, but its API is unavailable.")
        );
        return;
      }

      resolve(cv);
    };

    const candidate: CV = window.cv;

    if (typeof candidate?.then === "function") {
      console.log("[OpenCV] Awaiting runtime");
      // window.cv is a Promise — await it
      Promise.resolve(candidate).then((resolved: CV) => {
        console.log("[OpenCV] Runtime ready");
        finish(resolved);
      }).catch((err: unknown) => {
        clearTimeout(deadline);
        reject(err instanceof Error ? err : new Error(String(err)));
      });
    } else if (candidate?.getBuildInformation) {
      // Already a fully-resolved Module (e.g. Strict Mode second mount)
      console.log("[OpenCV] Already initialized");
      finish(candidate);
    } else {
      clearTimeout(deadline);
      reject(
        new Error(
          `Unexpected window.cv value after script load (type: ${typeof candidate}).`
        )
      );
    }
  });
}

/**
 * Returns a Promise that resolves with the initialised OpenCV Module.
 * Safe to call multiple times — script injection and init are each done once.
 */
export function loadOpenCV(): Promise<CV> {
  if (initPromise) return initPromise;

  if (typeof window === "undefined") {
    return Promise.reject(new Error("OpenCV requires a browser environment."));
  }

  initPromise = loadScript().then(() => initCV());

  return initPromise;
}

/**
 * Clears the cached init Promise so loadOpenCV() will re-attempt resolution.
 * Does NOT re-inject the script — the script tag is reused.
 * Call this when the user clicks the Retry button after an error.
 */
export function retryOpenCV(): void {
  initPromise = null;
  // Also reset script cache if the script itself failed to load
  if (!document.querySelector("script[data-opencv]")) {
    scriptPromise = null;
  }
}

/**
 * Returns true if OpenCV has already been initialised and validated.
 * Synchronous — safe to call during render.
 */
export function isOpenCVReady(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.cv?.getBuildInformation === "function"
  );
}

