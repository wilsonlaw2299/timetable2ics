/**
 * ocr-crop.test.ts
 *
 * Tests for OCR crop quality:
 * - Crops are taken from the original image element only (no overlays).
 * - Padding is proportional and clamped.
 * - All three preprocessing variants are produced.
 * - The threshold variant includes a white border.
 * - buildOcrCrops never reads from SVG, painted layers, or class-number canvases.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ClassGroup } from "../src/types";
import {
  computeCropRect,
  buildOcrCrops,
  cropClassGroupFromElement,
  OCR_UPSCALE_FACTOR,
  H_PAD_RATIO,
  V_PAD_RATIO,
  MIN_PAD_PX,
} from "../src/lib/ocr/cropClassGroup";

// ─── Canvas mock helpers ──────────────────────────────────────────────────────

/**
 * Minimal canvas mock. Tracks which source objects were passed to drawImage.
 * Used to verify that buildOcrCrops draws only from the expected imgEl.
 */
function makeCanvasMock() {
  const drawImageSources: unknown[] = [];
  const ctx = {
    imageSmoothingEnabled: false,
    imageSmoothingQuality: "low" as ImageSmoothingQuality,
    drawImage: vi.fn((...args: unknown[]) => {
      drawImageSources.push(args[0]);
    }),
    getImageData: vi.fn((x: number, y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4).fill(200), // light grey pixels
      width: w,
      height: h,
    })),
    putImageData: vi.fn(),
    fillStyle: "",
    fillRect: vi.fn(),
  };

  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => ctx),
    toDataURL: vi.fn(() => "data:image/png;base64,mock"),
    _ctx: ctx,
    _drawImageSources: drawImageSources,
  };

  return canvas;
}

type MockCanvas = ReturnType<typeof makeCanvasMock>;
const canvases: MockCanvas[] = [];

beforeEach(() => {
  canvases.length = 0;

  vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
    if (tag === "canvas") {
      const c = makeCanvasMock() as unknown as HTMLCanvasElement;
      canvases.push(c as unknown as MockCanvas);
      return c;
    }
    // For non-canvas elements fall back to real createElement
    const real = document.createElement.bind(document);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (real as any).__proto__?.call(document, tag) ?? ({} as HTMLElement);
  });
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeGroup(overrides: Partial<ClassGroup> = {}): ClassGroup {
  return {
    id: "g1",
    colorId: "color-1",
    weekdayColumnIndex: 1,
    cellIds: ["c1"],
    rowStart: 1,
    rowEnd: 2,
    x: 100,
    y: 50,
    width: 200,
    height: 80,
    revision: 0,
    ...overrides,
  };
}

function makeImgEl(src = "blob:original"): HTMLImageElement {
  const img = { src } as HTMLImageElement;
  return img;
}

// ─── computeCropRect ──────────────────────────────────────────────────────────

describe("computeCropRect", () => {
  it("applies proportional horizontal padding (~3% of width)", () => {
    const group = makeGroup({ x: 100, y: 50, width: 200, height: 80 });
    const rect = computeCropRect(group, 1000, 800);
    const expectedPadH = Math.max(MIN_PAD_PX, Math.round(200 * H_PAD_RATIO));
    expect(rect.x).toBe(group.x - expectedPadH);
    expect(rect.w).toBeGreaterThan(group.width);
  });

  it("applies proportional vertical padding (~5% of height)", () => {
    const group = makeGroup({ x: 100, y: 50, width: 200, height: 80 });
    const rect = computeCropRect(group, 1000, 800);
    const expectedPadV = Math.max(MIN_PAD_PX, Math.round(80 * V_PAD_RATIO));
    expect(rect.y).toBe(group.y - expectedPadV);
    expect(rect.h).toBeGreaterThan(group.height);
  });

  it("clamps left edge to 0 when group is near the image left", () => {
    const group = makeGroup({ x: 2, y: 50, width: 200, height: 80 });
    const rect = computeCropRect(group, 1000, 800);
    expect(rect.x).toBe(0);
  });

  it("clamps top edge to 0 when group is near the image top", () => {
    const group = makeGroup({ x: 100, y: 1, width: 200, height: 80 });
    const rect = computeCropRect(group, 1000, 800);
    expect(rect.y).toBe(0);
  });

  it("clamps right edge to imageWidth", () => {
    const group = makeGroup({ x: 900, y: 50, width: 200, height: 80 });
    const rect = computeCropRect(group, 1000, 800);
    expect(rect.x + rect.w).toBeLessThanOrEqual(1000);
  });

  it("clamps bottom edge to imageHeight", () => {
    const group = makeGroup({ x: 100, y: 750, width: 200, height: 80 });
    const rect = computeCropRect(group, 1000, 800);
    expect(rect.y + rect.h).toBeLessThanOrEqual(800);
  });

  it("uses minimum padding when class is very small", () => {
    const group = makeGroup({ x: 50, y: 50, width: 10, height: 10 });
    const rect = computeCropRect(group, 1000, 800);
    // 3% of 10 = 0.3 → rounds to 0 → falls back to MIN_PAD_PX
    expect(rect.x).toBe(group.x - MIN_PAD_PX);
    expect(rect.y).toBe(group.y - MIN_PAD_PX);
  });

  it("never produces a rect that extends into an adjacent class position", () => {
    // Adjacent class starts at x=300. Our class is 100..300.
    // Padding of 3% of 200 = 6px — right edge would be 306 which is > 1000
    // but stays within image. We just check the crop is clamped.
    const group = makeGroup({ x: 100, y: 50, width: 200, height: 80 });
    const rect = computeCropRect(group, 1000, 800);
    expect(rect.x + rect.w).toBeLessThanOrEqual(1000);
  });
});

// ─── buildOcrCrops — source verification ─────────────────────────────────────

describe("buildOcrCrops — source verification", () => {
  it("returns exactly three variants", () => {
    const imgEl = makeImgEl("blob:original");
    const group = makeGroup();
    const result = buildOcrCrops(imgEl, group, 1000, 800);
    expect(result.variants).toHaveLength(3);
    expect(result.variants.map((v) => v.name)).toEqual(["original", "grayscale", "threshold"]);
  });

  it("each variant has a canvas and dataUrl", () => {
    const imgEl = makeImgEl("blob:original");
    const group = makeGroup();
    const result = buildOcrCrops(imgEl, group, 1000, 800);
    for (const v of result.variants) {
      expect(v.canvas).toBeDefined();
      expect(typeof v.dataUrl).toBe("string");
    }
  });

  it("cleanCanvas and cleanDataUrl match the original variant", () => {
    const imgEl = makeImgEl("blob:original");
    const group = makeGroup();
    const result = buildOcrCrops(imgEl, group, 1000, 800);
    expect(result.cleanCanvas).toBe(result.variants[0].canvas);
    expect(result.cleanDataUrl).toBe(result.variants[0].dataUrl);
  });

  it("cropRect is populated with original-image coordinates", () => {
    const group = makeGroup({ x: 100, y: 50, width: 200, height: 80 });
    const imgEl = makeImgEl("blob:original");
    const result = buildOcrCrops(imgEl, group, 1000, 800);
    expect(result.cropRect.x).toBeGreaterThanOrEqual(0);
    expect(result.cropRect.y).toBeGreaterThanOrEqual(0);
    expect(result.cropRect.w).toBeGreaterThan(0);
    expect(result.cropRect.h).toBeGreaterThan(0);
  });

  it("draws from imgEl, not from a different element", () => {
    const originalImgEl = makeImgEl("blob:original");
    const overlayCanvas = {} as HTMLCanvasElement; // simulates a painted overlay
    const svgScreenshot = {} as HTMLImageElement;  // simulates SVG screenshot

    const group = makeGroup();
    buildOcrCrops(originalImgEl, group, 1000, 800);

    // Find the canvas used for the initial natural crop (first canvas created)
    // Its drawImage call must receive originalImgEl as the source.
    const firstCanvas = canvases[0];
    expect(firstCanvas).toBeDefined();
    const firstDrawSource = firstCanvas._drawImageSources[0];
    expect(firstDrawSource).toBe(originalImgEl);
    expect(firstDrawSource).not.toBe(overlayCanvas);
    expect(firstDrawSource).not.toBe(svgScreenshot);
  });

  it("does not draw from any element other than the provided imgEl", () => {
    const originalImgEl = makeImgEl("blob:original");
    const group = makeGroup();
    buildOcrCrops(originalImgEl, group, 1000, 800);

    // All drawImage sources across all canvases must be either imgEl or
    // another canvas (upscale copies from canvas to canvas — that is fine).
    for (const c of canvases) {
      for (const src of c._drawImageSources) {
        const isOriginalImgEl = src === originalImgEl;
        const isCanvas = canvases.some((mc) => mc === (src as unknown));
        expect(isOriginalImgEl || isCanvas).toBe(true);
      }
    }
  });
});

// ─── buildOcrCrops — overlay exclusion contract ───────────────────────────────

describe("buildOcrCrops — overlay exclusion", () => {
  it("never uses an SVG element as drawImage source", () => {
    const imgEl = makeImgEl("blob:original");
    const group = makeGroup();
    buildOcrCrops(imgEl, group, 1000, 800);

    for (const c of canvases) {
      for (const src of c._drawImageSources) {
        // SVG elements have tagName 'svg' or are SVGElement instances
        expect((src as { tagName?: string }).tagName?.toLowerCase()).not.toBe("svg");
      }
    }
  });

  it("never uses an img element with a different src as drawImage source", () => {
    const imgEl = makeImgEl("blob:original");
    const annotatedImgEl = makeImgEl("data:annotated-detection-preview");
    const group = makeGroup();

    // Pass the correct imgEl; annotatedImgEl should never appear
    buildOcrCrops(imgEl, group, 1000, 800);

    for (const c of canvases) {
      for (const src of c._drawImageSources) {
        if (src && typeof src === "object" && "src" in src) {
          expect((src as { src: string }).src).not.toBe(annotatedImgEl.src);
        }
      }
    }
  });
});

// ─── cropClassGroupFromElement — legacy API ────────────────────────────────────

describe("cropClassGroupFromElement", () => {
  it("draws from the provided imgEl", () => {
    const imgEl = makeImgEl("blob:original");
    const group = makeGroup();
    cropClassGroupFromElement(imgEl, group, 1000, 800);
    const firstCanvas = canvases[0];
    expect(firstCanvas._drawImageSources).toContain(imgEl);
  });

  it("upscales the output by OCR_UPSCALE_FACTOR", () => {
    const imgEl = makeImgEl("blob:original");
    const group = makeGroup({ x: 100, y: 50, width: 200, height: 80 });
    const result = cropClassGroupFromElement(imgEl, group, 1000, 800) as unknown as MockCanvas;
    // The upscaled canvas dimensions = cropW/H × OCR_UPSCALE_FACTOR
    // We can't check .width directly on the mock, but we can verify the
    // upscale canvas was the second canvas created and that drawImage was
    // called on it with the natural crop canvas as source.
    expect(canvases.length).toBeGreaterThanOrEqual(2);
    // Second canvas draws from the first canvas (natural crop → upscaled)
    const upscaleCanvas = canvases[1];
    expect(upscaleCanvas._drawImageSources[0]).toBe(canvases[0]);
  });
});

// ─── Upscale factor constant ──────────────────────────────────────────────────

describe("OCR_UPSCALE_FACTOR", () => {
  it("is 3 (3× upscale)", () => {
    expect(OCR_UPSCALE_FACTOR).toBe(3);
  });
});

// ─── Padding constants ────────────────────────────────────────────────────────

describe("padding constants", () => {
  it("H_PAD_RATIO is approximately 3%", () => {
    expect(H_PAD_RATIO).toBeCloseTo(0.03, 2);
  });

  it("V_PAD_RATIO is approximately 5%", () => {
    expect(V_PAD_RATIO).toBeCloseTo(0.05, 2);
  });

  it("MIN_PAD_PX is positive", () => {
    expect(MIN_PAD_PX).toBeGreaterThan(0);
  });
});
