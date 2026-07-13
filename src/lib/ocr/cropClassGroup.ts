/**
 * cropClassGroup
 *
 * Produces OCR-ready image crops from the *original* uploaded image only.
 * No annotated grid overlays, painted SVG layers, class-number labels, or
 * detection previews are included.
 *
 * Pipeline:
 *   1. Crop from the natural-resolution original image element.
 *      - Horizontal padding ~3% of class width  (min 4 px).
 *      - Vertical padding   ~5% of class height (min 4 px).
 *      - Clamped to image bounds; never crosses adjacent class blocks.
 *   2. Upscale the clean crop 3× with bilinear image smoothing.
 *   3. Produce three OCR variants from the upscaled crop:
 *      a. `original`   – upscaled original pixels.
 *      b. `grayscale`  – grayscale + moderate contrast boost.
 *      c. `threshold`  – grayscale + high contrast + morphological line
 *                        removal + white border (reduces grid-line noise
 *                        without erasing character strokes).
 */

import type { ClassGroup, UploadedImage } from "@/src/types";

/** Scaling factor applied to the clean crop before OCR. */
export const OCR_UPSCALE_FACTOR = 3;

/** Horizontal padding as a fraction of class width. */
export const H_PAD_RATIO = 0.03;
/** Vertical padding as a fraction of class height. */
export const V_PAD_RATIO = 0.05;
/** Minimum padding in pixels in each direction. */
export const MIN_PAD_PX = 4;
/** White border added around the thresholded variant (in upscaled pixels). */
const THRESHOLD_BORDER_UPSCALED = 9; // 3 px × OCR_UPSCALE_FACTOR
/** Minimum run length (upscaled px) for morphological line removal. */
const LINE_REMOVAL_KERNEL = 25;

// ─── Public types ─────────────────────────────────────────────────────────────

export interface OcrCropVariant {
  /** Variant identifier. */
  name: "original" | "grayscale" | "threshold";
  /** Canvas ready to pass to Tesseract. */
  canvas: HTMLCanvasElement;
  /** Data URL for diagnostics display. */
  dataUrl: string;
}

export interface OcrCropResult {
  /** The clean, original-pixels upscaled canvas (also `variants[0].canvas`). */
  cleanCanvas: HTMLCanvasElement;
  /** Data URL of the clean upscaled crop for persistent storage on ClassRecord. */
  cleanDataUrl: string;
  /** All three preprocessing variants to run through OCR. */
  variants: OcrCropVariant[];
  /** Bounding box used for the crop (in original image coordinates). */
  cropRect: { x: number; y: number; w: number; h: number };
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Compute the padded crop rectangle in original-image coordinates.
 * Padding is proportional to the class dimensions but at least MIN_PAD_PX.
 * The result is clamped to [0, imageWidth] × [0, imageHeight].
 *
 * Exported for testing.
 */
export function computeCropRect(
  group: ClassGroup,
  imageWidth: number,
  imageHeight: number
): { x: number; y: number; w: number; h: number } {
  const padH = Math.max(MIN_PAD_PX, Math.round(group.width * H_PAD_RATIO));
  const padV = Math.max(MIN_PAD_PX, Math.round(group.height * V_PAD_RATIO));

  const x = Math.max(0, group.x - padH);
  const y = Math.max(0, group.y - padV);
  const x2 = Math.min(imageWidth, group.x + group.width + padH);
  const y2 = Math.min(imageHeight, group.y + group.height + padV);

  return { x, y, w: x2 - x, h: y2 - y };
}

/**
 * Crop the original image at natural resolution.
 * The caller is responsible for ensuring `imgEl` is loaded from the original
 * objectUrl — never from a composite, annotated, or SVG-overlaid source.
 */
function cropOriginal(
  imgEl: HTMLImageElement,
  rect: { x: number; y: number; w: number; h: number }
): HTMLCanvasElement {
  const canvas = makeCanvas(rect.w, rect.h);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Cannot get 2d context for OCR crop.");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(imgEl, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
  return canvas;
}

/**
 * Upscale a canvas by `scale` using bilinear interpolation.
 */
function upscaleCanvas(src: HTMLCanvasElement, scale: number): HTMLCanvasElement {
  const dstW = Math.round(src.width * scale);
  const dstH = Math.round(src.height * scale);
  const dst = makeCanvas(dstW, dstH);
  const ctx = dst.getContext("2d");
  if (!ctx) throw new Error("Cannot get 2d context for upscale.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, dstW, dstH);
  return dst;
}

/**
 * Grayscale variant: luminance-weighted grayscale + mild contrast stretch
 * (alpha=1.4, bias=-20 on 0-255 range).
 */
function makeGrayscaleVariant(upscaled: HTMLCanvasElement): HTMLCanvasElement {
  const { width: w, height: h } = upscaled;
  const dst = makeCanvas(w, h);
  const ctx = dst.getContext("2d");
  if (!ctx) throw new Error("Cannot get 2d context for grayscale variant.");

  ctx.drawImage(upscaled, 0, 0);
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  for (let i = 0; i < data.length; i += 4) {
    const gray = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    const stretched = Math.min(255, Math.max(0, Math.round(gray * 1.4 - 20)));
    data[i] = stretched;
    data[i + 1] = stretched;
    data[i + 2] = stretched;
    // alpha unchanged
  }

  ctx.putImageData(imageData, 0, 0);
  return dst;
}

/**
 * Threshold variant:
 *   1. Grayscale + contrast boost.
 *   2. Otsu global threshold → binary image.
 *   3. Morphological line removal: long horizontal/vertical dark runs
 *      (≥ LINE_REMOVAL_KERNEL px) are whitened.  Short character strokes
 *      (< kernel) are preserved.
 *   4. White border of THRESHOLD_BORDER_UPSCALED pixels on all sides.
 */
function makeThresholdVariant(upscaled: HTMLCanvasElement): HTMLCanvasElement {
  const { width: w, height: h } = upscaled;

  // Step 1: grayscale + contrast
  const grayCanvas = makeGrayscaleVariant(upscaled);
  const grayCtx = grayCanvas.getContext("2d")!;
  const imgData = grayCtx.getImageData(0, 0, w, h);
  const src = imgData.data;

  // Step 2: Otsu threshold
  const hist = new Uint32Array(256);
  for (let i = 0; i < src.length; i += 4) hist[src[i]]++;
  const total = w * h;
  let sumB = 0;
  let wB = 0;
  let maximum = 0;
  let threshold = 128;
  let sum1 = 0;
  for (let t = 0; t < 256; t++) sum1 += t * hist[t];
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum1 - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between >= maximum) { threshold = t; maximum = between; }
  }

  // Binarize: text = 0 (black), background = 255 (white)
  const binary = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < src.length; i += 4, p++) {
    binary[p] = src[i] <= threshold ? 0 : 255;
  }

  // Step 3: morphological line removal
  const k = LINE_REMOVAL_KERNEL;

  // Horizontal runs
  for (let y = 0; y < h; y++) {
    let runStart = -1;
    for (let x = 0; x <= w; x++) {
      const isDark = x < w && binary[y * w + x] === 0;
      if (isDark) {
        if (runStart < 0) runStart = x;
      } else {
        if (runStart >= 0 && x - runStart >= k) {
          for (let fx = runStart; fx < x; fx++) binary[y * w + fx] = 255;
        }
        runStart = -1;
      }
    }
  }

  // Vertical runs
  for (let x = 0; x < w; x++) {
    let runStart = -1;
    for (let y = 0; y <= h; y++) {
      const isDark = y < h && binary[y * w + x] === 0;
      if (isDark) {
        if (runStart < 0) runStart = y;
      } else {
        if (runStart >= 0 && y - runStart >= k) {
          for (let fy = runStart; fy < y; fy++) binary[fy * w + x] = 255;
        }
        runStart = -1;
      }
    }
  }

  // Step 4: render with white border
  const border = THRESHOLD_BORDER_UPSCALED;
  const dstW = w + border * 2;
  const dstH = h + border * 2;
  const dst = makeCanvas(dstW, dstH);
  const dstCtx = dst.getContext("2d")!;
  dstCtx.fillStyle = "#ffffff";
  dstCtx.fillRect(0, 0, dstW, dstH);

  const outData = dstCtx.getImageData(border, border, w, h);
  const out = outData.data;
  for (let p = 0; p < w * h; p++) {
    const v = binary[p];
    out[p * 4] = v;
    out[p * 4 + 1] = v;
    out[p * 4 + 2] = v;
    out[p * 4 + 3] = 255;
  }
  dstCtx.putImageData(outData, border, border);

  return dst;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Primary OCR crop entry point.
 *
 * `imgEl` MUST be the `<img>` element whose `src` is `image.objectUrl` — the
 * original uploaded file.  It must NOT be a canvas, SVG screenshot, annotated
 * detection preview, or any element containing painted overlays or class-number
 * labels.
 *
 * Returns the clean data URL (for ClassRecord storage) and all three OCR
 * preprocessing variants.
 */
export function buildOcrCrops(
  imgEl: HTMLImageElement,
  group: ClassGroup,
  imageWidth: number,
  imageHeight: number
): OcrCropResult {
  const rect = computeCropRect(group, imageWidth, imageHeight);
  const naturalCrop = cropOriginal(imgEl, rect);
  const upscaled = upscaleCanvas(naturalCrop, OCR_UPSCALE_FACTOR);
  const cleanDataUrl = upscaled.toDataURL("image/png");

  const grayscaleCanvas = makeGrayscaleVariant(upscaled);
  const thresholdCanvas = makeThresholdVariant(upscaled);

  const variants: OcrCropVariant[] = [
    { name: "original",   canvas: upscaled,         dataUrl: cleanDataUrl },
    { name: "grayscale",  canvas: grayscaleCanvas,  dataUrl: grayscaleCanvas.toDataURL("image/png") },
    { name: "threshold",  canvas: thresholdCanvas,  dataUrl: thresholdCanvas.toDataURL("image/png") },
  ];

  return { cleanCanvas: upscaled, cleanDataUrl, variants, cropRect: rect };
}

/**
 * Legacy single-canvas crop — used by weekday-header OCR in ReviewScreen and
 * anywhere that only needs a basic upscaled crop from the original image.
 * Always draws from the original `imgEl` (objectUrl source); never from
 * annotated or composite elements.
 */
export function cropClassGroupFromElement(
  imgEl: HTMLImageElement,
  group: ClassGroup,
  imageWidth: number,
  imageHeight: number
): HTMLCanvasElement {
  const rect = computeCropRect(group, imageWidth, imageHeight);
  const naturalCrop = cropOriginal(imgEl, rect);
  return upscaleCanvas(naturalCrop, OCR_UPSCALE_FACTOR);
}

/**
 * Variant that accepts an `UploadedImage` record and draws from `objectUrl`.
 * The returned canvas is populated synchronously only if the browser has the
 * image decoded already (same-origin objectUrl).
 *
 * @deprecated Prefer `buildOcrCrops` with a pre-loaded HTMLImageElement.
 */
export function cropClassGroup(
  image: UploadedImage,
  group: ClassGroup
): HTMLCanvasElement {
  const padH = Math.max(MIN_PAD_PX, Math.round(group.width * H_PAD_RATIO));
  const padV = Math.max(MIN_PAD_PX, Math.round(group.height * V_PAD_RATIO));

  const padL = Math.max(0, group.x - padH);
  const padT = Math.max(0, group.y - padV);
  const padR = Math.min(image.width, group.x + group.width + padH);
  const padB = Math.min(image.height, group.y + group.height + padV);

  const cropW = padR - padL;
  const cropH = padB - padT;
  const dstW = Math.round(cropW * OCR_UPSCALE_FACTOR);
  const dstH = Math.round(cropH * OCR_UPSCALE_FACTOR);

  const canvas = makeCanvas(dstW, dstH);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Cannot create canvas context for OCR crop.");

  // objectUrl contains no overlays
  const img = document.createElement("img");
  img.src = image.objectUrl;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, padL, padT, cropW, cropH, 0, 0, dstW, dstH);

  return canvas;
}
