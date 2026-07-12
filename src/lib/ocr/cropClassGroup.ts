/**
 * Crops a class group region from the natural-resolution image.
 * Adds OCR_CROP_PADDING and clamps to image bounds.
 */

import type { ClassGroup, UploadedImage } from "@/src/types";

const OCR_CROP_PADDING = 4;

export function cropClassGroup(
  image: UploadedImage,
  group: ClassGroup
): HTMLCanvasElement {
  const padL = Math.max(0, group.x - OCR_CROP_PADDING);
  const padT = Math.max(0, group.y - OCR_CROP_PADDING);
  const padR = Math.min(image.width, group.x + group.width + OCR_CROP_PADDING);
  const padB = Math.min(image.height, group.y + group.height + OCR_CROP_PADDING);

  const cropW = padR - padL;
  const cropH = padB - padT;

  const canvas = document.createElement("canvas");
  canvas.width = cropW;
  canvas.height = cropH;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Cannot create canvas context for OCR crop.");

  const img = document.createElement("img");
  img.src = image.dataUrl;

  ctx.drawImage(img, padL, padT, cropW, cropH, 0, 0, cropW, cropH);

  return canvas;
}

/**
 * Crops using an already-loaded HTMLImageElement for synchronous access.
 */
export function cropClassGroupFromElement(
  imgEl: HTMLImageElement,
  group: ClassGroup,
  imageWidth: number,
  imageHeight: number
): HTMLCanvasElement {
  const padL = Math.max(0, group.x - OCR_CROP_PADDING);
  const padT = Math.max(0, group.y - OCR_CROP_PADDING);
  const padR = Math.min(imageWidth, group.x + group.width + OCR_CROP_PADDING);
  const padB = Math.min(imageHeight, group.y + group.height + OCR_CROP_PADDING);

  const cropW = padR - padL;
  const cropH = padB - padT;

  const canvas = document.createElement("canvas");
  canvas.width = cropW;
  canvas.height = cropH;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Cannot create canvas context for OCR crop.");

  ctx.drawImage(imgEl, padL, padT, cropW, cropH, 0, 0, cropW, cropH);

  return canvas;
}
