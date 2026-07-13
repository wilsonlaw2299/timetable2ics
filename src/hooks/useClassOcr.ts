/**
 * useClassOcr
 *
 * Manages ClassRecord state and debounced OCR synchronization.
 *
 * - Creates/updates records whenever classGroups change.
 * - After OCR_DEBOUNCE_MS of inactivity, enqueues OCR for stale groups.
 * - Applies OCR results only when the group revision still matches.
 * - Never overwrites user-edited fields (dirty === true).
 *
 * When externalRecords + externalSetRecords are provided the hook operates on
 * that external state — enabling records to be lifted to a parent and survive
 * ReviewScreen unmounting.
 */

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cancelOcrJob, enqueueOcrJob } from "@/src/lib/ocr/ocrManager";
import { buildOcrCrops } from "@/src/lib/ocr/cropClassGroup";
import { parseOcrResult } from "@/src/lib/ocr/parseOcrResult";
import type { ClassGroup, ClassRecord, EditableFieldState } from "@/src/types";

const OCR_DEBOUNCE_MS = 500;

function makeField(value: string): EditableFieldState {
  return { value, source: "ocr", dirty: false };
}

function makeBlankRecord(group: ClassGroup): ClassRecord {
  return {
    id: `record-${group.id}`,
    groupId: group.id,
    colorId: group.colorId,
    weekdayColumnIndex: group.weekdayColumnIndex,
    ocrStatus: "queued",
    ocrText: "",
    courseCode: makeField(""),
    courseTitle: makeField(""),
    classType: makeField(""),
    startTime: makeField(""),
    endTime: makeField(""),
    venue: makeField(""),
    lastProcessedRevision: -1,
  };
}

export function useClassOcr(
  classGroups: ClassGroup[],
  imageRef: React.RefObject<HTMLImageElement | null>,
  imageWidth: number,
  imageHeight: number,
  externalRecords?: ClassRecord[],
  externalSetRecords?: React.Dispatch<React.SetStateAction<ClassRecord[]>>
) {
  // Internal state used only when no external state is provided
  const [internalRecords, internalSetRecords] = useState<ClassRecord[]>([]);
  const records = externalRecords ?? internalRecords;
  const setRecords = externalSetRecords ?? internalSetRecords;

  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync records with groups whenever groups change
  useEffect(() => {
    setRecords((prev) => {
      const prevMap = new Map(prev.map((r) => [r.groupId, r]));
      const next: ClassRecord[] = classGroups.map((group) => {
        const existing = prevMap.get(group.id);
        if (!existing) {
          // New group
          return makeBlankRecord(group);
        }
        if (existing.lastProcessedRevision !== group.revision) {
          // Group changed — requeue OCR but preserve user-edited fields
          return {
            ...existing,
            colorId: group.colorId,
            ocrStatus: "queued" as const,
            lastProcessedRevision: existing.lastProcessedRevision,
          };
        }
        return { ...existing, colorId: group.colorId };
      });
      // Cancel OCR for removed groups
      const nextIds = new Set(next.map((r) => r.groupId));
      for (const r of prev) {
        if (!nextIds.has(r.groupId)) cancelOcrJob(r.groupId);
      }
      return next;
    });
  }, [classGroups]);

  // Debounced OCR trigger
  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    debounceTimer.current = setTimeout(() => {
      const imgEl = imageRef.current;
      if (!imgEl) return;

      setRecords((prev) => {
        const updated = prev.map((record) => {
          const group = classGroups.find((g) => g.id === record.groupId);
          if (!group) return record;
          if (record.lastProcessedRevision === group.revision) return record;
          if (record.ocrStatus === "processing") return record;

          // Build OCR crops from the original image element.
          // imgEl.src must point to image.objectUrl — the original upload.
          // buildOcrCrops never reads annotated canvases, SVG overlays, or
          // class-number labels.
          let cropResult: ReturnType<typeof buildOcrCrops>;
          try {
            cropResult = buildOcrCrops(imgEl, group, imageWidth, imageHeight);
          } catch {
            return { ...record, ocrStatus: "error" as const, ocrError: "Crop failed" };
          }

          enqueueOcrJob({
            groupId: group.id,
            revision: group.revision,
            variants: cropResult.variants,
            onResult(groupId, revision, multiResult) {
              setRecords((rs) =>
                rs.map((r) => {
                  if (r.groupId !== groupId) return r;
                  const currentGroup = classGroups.find((g) => g.id === groupId);
                  if (!currentGroup || currentGroup.revision !== revision) return r;
                  const parsed = parseOcrResult(multiResult.text);
                  // Build variant data URL map for diagnostics
                  const variantDataUrls: Partial<Record<"original" | "grayscale" | "threshold", string>> = {};
                  for (const v of cropResult.variants) {
                    variantDataUrls[v.name] = v.dataUrl;
                  }
                  return {
                    ...r,
                    ocrStatus: "complete" as const,
                    ocrText: multiResult.text,
                    ocrCropDataUrl: cropResult.cleanDataUrl,
                    ocrSelectedVariant: multiResult.selectedVariant,
                    ocrVariantResults: multiResult.variantResults,
                    ocrVariantDataUrls: variantDataUrls,
                    lastProcessedRevision: revision,
                    ocrDiagnostics: parsed._diagnostics,
                    courseCode: r.courseCode.dirty ? r.courseCode : parsed.courseCode,
                    courseTitle: r.courseTitle.dirty ? r.courseTitle : parsed.courseTitle,
                    classType: r.classType.dirty ? r.classType : parsed.classType,
                    startTime: r.startTime.dirty ? r.startTime : parsed.startTime,
                    endTime: r.endTime.dirty ? r.endTime : parsed.endTime,
                    venue: r.venue.dirty ? r.venue : parsed.venue,
                  };
                })
              );
            },
            onError(groupId, revision, error) {
              setRecords((rs) =>
                rs.map((r) => {
                  if (r.groupId !== groupId) return r;
                  const currentGroup = classGroups.find((g) => g.id === groupId);
                  if (!currentGroup || currentGroup.revision !== revision) return r;
                  return {
                    ...r,
                    ocrStatus: "error" as const,
                    ocrError: error,
                    lastProcessedRevision: revision,
                  };
                })
              );
            },
          });

          return { ...record, ocrStatus: "processing" as const };
        });
        return updated;
      });
    }, OCR_DEBOUNCE_MS);

    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classGroups, imageWidth, imageHeight]);

  const updateField = useCallback(
    (
      recordId: string,
      field: keyof Pick<ClassRecord, "courseCode" | "courseTitle" | "classType" | "startTime" | "endTime" | "venue">,
      value: string
    ) => {
      setRecords((prev) =>
        prev.map((r) =>
          r.id === recordId
            ? { ...r, [field]: { value, source: "user" as const, dirty: true } }
            : r
        )
      );
    },
    []
  );

  const retryOcr = useCallback(
    (recordId: string) => {
      setRecords((prev) =>
        prev.map((r) => {
          if (r.id !== recordId) return r;
          return { ...r, ocrStatus: "queued" as const, lastProcessedRevision: -1 };
        })
      );
    },
    []
  );

  return { records, updateField, retryOcr };
}
