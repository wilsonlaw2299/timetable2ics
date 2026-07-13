# Timetable2ICS — Completion History

## Completed

---

### 2026-07-14 — Review State Persistence

Task: All Review state survives Review → Export → Review navigation. 22 tests added (total 209).

**Problem:** `ReviewScreen`'s local hook state (painted cells, class records, weekday mappings, active color/tool) was garbage-collected on unmount (navigating to Export). Returning to Review reset everything.

**Architecture:** Lift all Review state into a `ReviewDraft` object in `page.tsx`. Hooks accept optional `(externalState, externalSetState)` params and use parent state when provided. `ReviewScreen` creates functional-updater wrapper setters that propagate up via `onReviewDraftChange`.

**Key design decisions:**
- OCR re-run guard: `useClassOcr` effect skips a group if `record.lastProcessedRevision === group.revision` — restored records never re-trigger OCR
- Weekday init guard: `initializedRef.current = !!reviewDraft?.weekdayInitialized` — header OCR is skipped on remount when `weekdayInitialized: true`
- Undo/redo stacks remain `useRef` — they reset on unmount (acceptable; cross-step undo was never promised)
- `handleDetectionContinue` in `page.tsx` reuses an existing draft when `(sourceImageId, detectionRevision)` matches; creates a fresh blank draft otherwise
- `handleImageReady` resets both `reviewDraft` and `exportState` to `null` on new upload

**Modified files:**
- `src/types/index.ts` — added `ReviewDraft` interface
- `src/hooks/useGridPainting.ts` — optional `externalCells` + `externalSetCells` params
- `src/hooks/useClassOcr.ts` — optional `externalRecords` + `externalSetRecords` params
- `src/hooks/useWeekdayMappings.ts` — `seedMappings?` param + skip-initial-mount reset pattern (`prevImageKeyRef`)
- `src/components/review/ReviewScreen.tsx` — new props `reviewDraft` + `onReviewDraftChange`, all state externalised; old duplicate body removed
- `app/page.tsx` — `ReviewDraft` state, `makeInitialDraft`, `detectionRevisionKey`, `handleDetectionContinue`, `handleReviewDraftChange`

**New files:**
- `tests/review-persistence.test.ts` — 22 tests (T01–T20 + 2 bonus)

Build: ✅ `npx tsc --noEmit` — clean
Tests: ✅ 209 tests pass (187 previous + 22 new)

---

### 2026-07-13 — Export Builder: 5 Post-Ship Fixes

Task: Fix 5 user-reported issues in the export builder and add 25 tests.

**Fix 1 — YYYY/MM/DD date display**
All date labels in `RecurrenceEditor` (date pills) and `TermControls` (term start/end, holiday rows) now show `formatDateForDisplay()` output (`YYYY/MM/DD`) alongside the native `<input type="date">` element. Pure string manipulation — no `Date` objects, no timezone shift.

**Fix 2 — Field mapping sync checkbox**
`FieldMappingBuilder` gained `syncToAll: boolean` + `onSyncChange` props. A checkbox renders above the slots when `onSyncChange` is provided. `ExportState` gained `syncFieldMappingToAllEvents: boolean` (default `true`). When sync is on, every `setFieldMapping` call regenerates `generatedTitle / generatedLocation / generatedDescription` on all events.

**Fix 3 — Field mapping → EventEditor data flow**
`ExportEvent` now carries pre-computed `generatedTitle / generatedLocation / generatedDescription` fields. `EventEditor` receives `fieldMapping` + `onRegenerate` props and uses `event.generatedTitle ?? ""` as display values. A ↺ Regen button lets the user re-derive fields from the current mapping. `EventEditor`'s `useEffect` depends on the full event object so mapping-driven updates propagate without reopening the panel. Both the desktop side-panel and the mobile bottom-sheet `EventEditor` calls were updated.

**Fix 4 — Mobile chip reorder arrows**
`FieldMappingBuilder` chips inside a slot now show ↑/↓ buttons (disabled at boundaries). `moveChipUp` / `moveChipDown` helpers swap adjacent items in the chip array and call `onChange`.

**Fix 5 — Preserve Review/Export state on navigation**
`ExportState` ownership was lifted from `useExportState` internal to `app/page.tsx`. `handleReviewContinue` checks whether the incoming record IDs match the existing state; if they do, the state is preserved. `useExportState` now accepts `(externalState, onStateChange)` instead of building state internally. `ExportScreen` props updated accordingly.

**Supporting changes:**
- `src/lib/calendar/dateFormat.ts` (new) — `formatDateForDisplay(iso)` and `normalizeDateInput(raw)`
- `src/lib/calendar/icsExport.ts` — uses `event.titleOverride ?? event.generatedTitle` (pre-computed) instead of re-deriving from mapping at export time
- `src/components/export/ScheduleView.tsx` — `buildEventTitle` updated to use `event.generatedTitle`; `buildFieldValue` helper and `FieldMapping` import removed
- `vitest.config.ts` (new) — adds `@/` path alias resolution so `tests/export.test.ts` can import from `src/`

**New files:**
- `src/lib/calendar/dateFormat.ts`
- `tests/export.test.ts` (25 tests)
- `vitest.config.ts`

**Modified files:**
- `src/types/export.ts` — `ExportEvent` + `ExportState`
- `src/hooks/useExportState.ts` — new signature, `buildMappedValue`, `applyMappingToEvent`, `createInitialExportState` exported
- `app/page.tsx` — lifted `ExportState`, state-preservation logic
- `src/components/export/ExportScreen.tsx` — new props, desktop + mobile panels updated
- `src/components/export/FieldMappingBuilder.tsx` — sync checkbox, ↑/↓ chip buttons
- `src/components/export/EventEditor.tsx` — `fieldMapping` + `onRegenerate` props, ↺ Regen button, `useEffect([event])` dep
- `src/components/export/RecurrenceEditor.tsx` — date-pill display
- `src/components/export/TermControls.tsx` — term date + holiday date display
- `src/lib/calendar/icsExport.ts` — pre-computed field values
- `src/components/export/ScheduleView.tsx` — pre-computed field values

Build: ✅ `npx tsc --noEmit` — clean
Tests: ✅ 187 tests pass (162 original + 25 new)

---

### 2026-07-13 — Phase 3: Export Builder

Task: Build a complete Google Calendar Schedule-style export builder.

**New files:**
- `src/types/export.ts` — all export-builder types: `ExportEvent`, `ExportState`, `FieldMapping`, `RecurrenceRule`, `Holiday`, `HolidayAction`, `AcademicTerm`, `ReminderMinutes`
- `src/lib/calendar/hkHolidays.ts` — static HK public holidays for 2025–2027 with range-based lookup
- `src/lib/calendar/recurrence.ts` — recurrence engine: `computeOccurrences`, date helpers, weekday index mapping
- `src/lib/calendar/icsExport.ts` — ICS builder using `ics` package; respects field mapping, recurrence, holidays, exclusions, additions; `downloadIcs` helper
- `src/hooks/useExportState.ts` — central state hook converting `ClassRecord[]` → `ExportEvent[]`; manages term dates, holidays, global/per-event recurrence, field mapping
- `src/components/export/FieldMappingBuilder.tsx` — HTML5 DnD + pointer-event drag-and-drop chip builder for mapping course fields to ICS title/location/description slots
- `src/components/export/ScheduleView.tsx` — Google Calendar Schedule List view; groups by week→day; event chips with color stripe; click-to-select
- `src/components/export/RecurrenceEditor.tsx` — recurrence rule editor (do-not-repeat / weekly / biweekly / triweekly / monthly / custom); specific-date picker; excluded + additional date lists
- `src/components/export/EventEditor.tsx` — side-panel event editor: title, location, description, start/end time, weekday, color, reminder, per-event recurrence override with occurrence preview
- `src/components/export/TermControls.tsx` — academic term date controls, global recurrence, holiday manager (add/edit/delete/toggle, reload HK holidays, holiday action selector)
- `src/components/export/ExportScreen.tsx` — main export page; desktop: schedule left + editor right with 3 tabs (Event / Term & Holidays / Field Mapping); mobile: schedule full-width + bottom sheet; Export .ics button

**Modified files:**
- `src/components/review/ReviewScreen.tsx` — added `onContinue(records, mappingByColumn)` prop + "Continue to Export →" button
- `app/page.tsx` — wired `ExportScreen` into the `export` step with `exportRecords` + `exportMappings` state

**Features implemented:**
- Schedule view groups events chronologically by week, event colors match review page
- Click event → opens editor panel (desktop) or bottom sheet (mobile)
- Field mapping: drag-and-drop chips (courseCode / courseTitle / classType / venue / time) into title / location / description slots; live preview
- Mobile drag: `touchAction: none` on chip elements prevents page scroll during drag
- Academic term start/end dates editable (auto-guesses current semester)
- HK public holidays preloaded for term range, editable (add/edit/delete/toggle)
- Holiday handling configurable: skip or move-next-week
- Global recurrence rule applied to all events by default
- Per-event recurrence override when "Follow Global Recurrence Rules" unchecked
- Recurrence types: none / weekly / biweekly / triweekly / monthly / custom N-week interval
- "Do not repeat" mode: unlimited specific date selection
- Recurring mode: start/end date, excluded dates, additional dates
- Occurrence preview shown in event editor
- ICS export: all recurrence rules, exceptions, additional dates, holidays, field mapping, reminders

Build: ✅ `npm run build` passes
Tests: ✅ 162 tests pass (`npm test`)

---

### 2026-07-12 — Checkpoint Merge Repair

Task:
- A Copilot checkpoint restore produced a partially merged project with three blocking errors
- Repaired the inconsistency without adding new features

Root causes:
1. **Duplicate ReviewScreen**: The checkpoint merged two versions of ReviewScreen.tsx. Lines 30–282 contained the newer implementation (with weekday detection, column mapping UI, `WeekdayColumnMapping` state, `buildColumnBoundaries`/`detectWeekdayColumns`/`applyMondayFallback`/`validateWeekdayMappings` calls). Lines 284–end contained the older, simpler implementation (no weekday support). The duplicate `ReviewScreenProps` interface and `export function ReviewScreen` declaration at line 284 caused a Turbopack duplicate-declaration error. **Retained**: the newer implementation (lines 30–282). **Removed**: the older duplicate body and its orphaned tail.
2. **Missing `src/lib/ocr/timetableValidation.ts`**: File not present. `DetectionScreen` imported `computeValidationSignals`, `deriveValidationStatus`, `reduceResolution` from it. **Reconstructed** from DetectionScreen call sites and the type shapes used.
3. **Missing `src/lib/timetable/weekdayDetection.ts`**: File not present. ReviewScreen imported `buildColumnBoundaries`, `detectWeekdayColumns`, `applyMondayFallback`, `validateWeekdayMappings` from it. **Reconstructed** from ReviewScreen call sites and the type shapes used.
4. **Missing types**: `InputValidationStatus`, `TimetableTextValidation`, `WeekdayName`, `WeekdayColumnMapping`, `ColumnBoundary`, `OcrWord` were absent from `src/types/index.ts`. Added.
5. **Stale `ocrVariantResults` reference**: ReviewScreen line 88 referenced `r.ocrVariantResults` which does not exist on `ClassRecord` (it was introduced by the checkpoint merge but never implemented). Fixed to an empty array with a comment noting that positioned word data requires multi-variant OCR.

Files created:
- `src/lib/ocr/timetableValidation.ts` — `computeValidationSignals`, `deriveValidationStatus`, `reduceResolution`
- `src/lib/timetable/weekdayDetection.ts` — `buildColumnBoundaries`, `detectWeekdayColumns`, `applyMondayFallback`, `validateWeekdayMappings`

Files modified:
- `src/components/review/ReviewScreen.tsx` — removed duplicate implementation (lines 284–end); fixed stale `ocrVariantResults` reference
- `src/types/index.ts` — added `InputValidationStatus`, `TimetableTextValidation`, `WeekdayName`, `WeekdayColumnMapping`, `ColumnBoundary`, `OcrWord`

Filename casing: no hidden characters or unusual casing involved — the files simply did not exist.

Test result: 82/82 passing (parser.test.ts — no new tests added)

TypeScript result: npx tsc --noEmit — clean

Build result: npm run build — clean (Next.js 16 Turbopack)

Browser result: GET http://localhost:3000/ → 200

Remaining limitations:
- `detectWeekdayColumns` returns an empty result in practice because positioned word data (`OcrWord[]`) is not yet available from the current single-pass OCR implementation. The weekday mapping UI falls back to manual assignment and the Monday-first fallback button. This is pre-existing behaviour, not a regression.

Status:
✅ Checkpoint merge repair complete

---

### 2026-07-12 — Phase 3a: Deterministic OCR Parser (pipeline rewrite)

Task:
- Rewrote the OCR text parser from a single-regex approach to a structured 6-step pipeline
- Fixed incorrect field assignment: venue codes (L01, LT7, R301, 608) were previously misclassified or rejected
- Fixed course header being used as course title
- Fixed class type being contaminated with venue codes
- Added parser diagnostics visible in ClassCard (expandable panel)
- Added unit tests (vitest, 82 tests, all passing)

Files created:
- `src/lib/ocr/normalizeOcrText.ts` — splits raw OCR into NormalizedOcrLine[], replaces en/em dashes, collapses whitespace; no global character substitutions
- `src/lib/ocr/fieldPatterns.ts` — centralizes all parser regex patterns; case-sensitive course-code patterns prevent mixed-case words (e.g. "Park") from being matched as course codes
- `src/lib/ocr/classifyOcrLines.ts` — assigns OcrLineRole to each normalized line before part extraction; priority: time-range → course-header → class-description → venue → course-title → unknown
- `src/lib/ocr/extractFieldCandidates.ts` — produces RawFieldCandidate[] from classified lines; course headers yield separate courseCode + venue candidates via explicit part extraction
- `src/lib/ocr/scoreFieldCandidates.ts` — positive/negative evidence scoring; all weights in SCORING_WEIGHTS; field-specific thresholds in FIELD_THRESHOLDS; candidates below threshold are discarded
- `src/lib/ocr/validateParsedClass.ts` — post-parse validation: courseTitle ≠ courseCode, venue ≠ classType, time ordering, L01/608 etc. accepted as valid venues
- `tests/parser.test.ts` — 82 unit tests covering all required test cases

Files modified:
- `src/lib/ocr/parseOcrResult.ts` — replaced old single-regex parser with new pipeline; exports `parseOcrResult` (legacy EditableFieldState shape) and `parseOcrResultFull` (rich ParsedClassInformation with diagnostics)
- `src/types/index.ts` — added optional `ocrDiagnostics` field to ClassRecord
- `src/hooks/useClassOcr.ts` — stores `_diagnostics` from parseOcrResult into `record.ocrDiagnostics`
- `src/components/review/ClassCard.tsx` — added OcrDiagnosticsPanel (expandable, shows classified lines, per-field candidate scores, validation warnings)
- `package.json` — added `test` script (vitest run)
- `README.md` — documented OCR parser pipeline

Key correctness verified:
- STAT 2003AEF - L01 / FT Lecture / 09:00 - 10:50 → courseCode=STAT 2003AEF, courseTitle=empty, classType=FT Lecture, startTime=09:00, endTime=10:50, venue=L01 ✅
- ENGG 2020 - LT7 / Interactive Tutorial / 11:30 AM - 12:15 PM → venue=LT7 ✅
- COMP 2011 - R301 / Data Structures and Algorithms / FT Lecture / 14:00 - 15:50 → courseTitle=Data Structures and Algorithms, venue=R301 ✅
- MATH 1013 - 608 / Laboratory / 09:00 - 10:50 → venue=608 (numeric) ✅
- ELTU 1001 / Classwork / 14:30 - 15:15 / Yasumoto Academic Park 607 → venue=Yasumoto Academic Park 607 ✅
- L01 not included in classType ✅
- Course header not used as courseTitle ✅
- User-edited fields preserved on re-parse ✅

Test results:
- 82/82 tests passing
- npm run build: clean (Next.js 16 Turbopack)
- npx tsc --noEmit: clean

Status:
✅ Phase 3a Complete

---

### 2026-07-12 — Phase 1: Image Upload + Preview

Task:
- Scaffolded Next.js project (TypeScript, Tailwind CSS, App Router, static export)
- Installed dependencies: tesseract.js, ics, @techstark/opencv-js
- Created folder structure: src/components, src/hooks, src/lib/*, src/types
- Implemented image upload with drag-and-drop, file-browser, type/size validation
- Implemented image preview with filename, dimensions, size metadata, clear button

Files created:
- src/types/index.ts — ClassEvent, AppStep, UploadedImage, OpenCVStatus, DetectedLine, GridDetectionResult
- src/hooks/useImageUpload.ts — drag/drop and file-input logic, validates PNG/JPG ≤ 20 MB
- src/components/UploadZone.tsx — accessible drag-and-drop upload area
- src/components/ImagePreview.tsx — image preview with metadata and clear button
- src/components/UploadScreen.tsx — Phase 1 screen composing UploadZone + ImagePreview

Files modified:
- app/page.tsx — 4-step progress nav, step state, uploadedImage state, renders UploadScreen
- app/layout.tsx — updated metadata title and description

Status:
✅ Phase 1 Complete

Notes:
- Build passes. tsc --noEmit clean.
- Drag & drop, click-to-browse, validation all functional.

---

### 2026-07-12 — Phase 2: Grid Detection (OpenCV loader fix)

Task:
- Implemented grid detection using OpenCV.js (Canny + HoughLinesP)
- Fixed OpenCV initialization: this OpenCV 5 build sets window.cv to a Promise
  after the script loads. The previous onRuntimeInitialized hook approach did not
  work because the script overwrites window.cv with a Promise, ignoring any preset
  callback. The fix: await window.cv after the script's onload event.
- Added console diagnostics for each init stage
- Added Retry button in error state; retry clears init cache without re-injecting script
- Added NEXT_PUBLIC_BASE_PATH support for GitHub Pages sub-path deployments
- Script URL is constructed as ${BASE_PATH}/opencv.js so it works at both localhost
  and https://username.github.io/repo/

Root cause of original failure:
  window.cv after script load: typeof "object", typeof window.cv.then === "function"
  → window.cv IS a Promise. Must be awaited, not polled or hook-watched.

Files created:
- src/lib/image/opencv.ts — Promise-aware loader: loadScript() → await window.cv →
  validate getBuildInformation → cache resolved Module. Exports loadOpenCV(),
  retryOpenCV(), isOpenCVReady(). Separate script/init caches for clean retry.
- src/lib/timetable/gridDetection.ts — detectGrid(cv, imgEl): grayscale, Gaussian
  blur, Canny, HoughLinesP, classify H/V by angle, deduplicate, annotate, return
  data URLs. All Mat objects deleted.
- src/hooks/useOpenCV.ts — useOpenCV() hook: returns {status, cv, error, retry}.
  retry() calls retryOpenCV() and increments attempt counter to re-trigger effect.
- src/components/DetectionScreen.tsx — Phase 2 UI: OpenCV badge, hidden source image,
  race-free detection (imageReady + cv-ready state), stat chips, image panels (original
  / grayscale / annotated), legend, retry button on error.

Files modified:
- app/page.tsx — renders DetectionScreen for detection step, passes uploadedImage + onBack

Files added to public/:
- public/opencv.js — copy of @techstark/opencv-js dist/opencv.js (OpenCV 5.0.0, 13 MB,
  WASM inline). Loaded from same origin — no CORS risk, no Turbopack fs polyfill issue.

Status:
⚠️  Phase 2 — Build passes and TypeScript is clean. OpenCV loader is correct per
    confirmed browser diagnosis (window.cv is Promise-like; awaiting it gives the
    Module). Runtime validation (status → Ready, grayscale + line detection output)
    must be confirmed in the browser before marking ✅ complete.

Notes:
- npm run build: clean
- npx tsc --noEmit: clean
- Detection is race-free: useEffect fires when both status==="ready" AND imageReady===true
- All OpenCV Mat objects explicitly deleted to prevent WASM heap leaks
- No CDN dependencies; all assets served from same origin

---
