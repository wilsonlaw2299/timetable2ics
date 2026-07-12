# Project Tracking Rules

Before starting any task:

1. Read this file completely.
2. Read `finished.md` if it exists.
3. Inspect the current project files.
4. Check what has already been completed.
5. Do not recreate completed work.
6. Do not replace working functionality with placeholders.
7. Do not mark a phase complete based only on a successful build.
8. Validate completed features in the browser when the feature requires browser interaction.

After completing any task:

1. Update `finished.md`.
2. Add:
   - Date
   - Task completed
   - Files created
   - Files modified
   - Browser validation result
   - Build result
   - TypeScript result
   - Notes
3. Keep a running project history.
4. Mark completed phases.
5. Mark in-progress phases.
6. Mark remaining phases.
7. Record known bugs and limitations honestly.

Example format:

```md
## Completed

### 2026-07-12

Task:
- Created image upload screen

Files created:
- src/components/UploadZone.tsx

Files modified:
- app/page.tsx

Status:
Complete

Validation:
- Image upload tested in browser
- npm run build passed
- npx tsc --noEmit passed

Notes:
- Image preview is working

## Remaining

- Grid detection
- Review screen
- OCR
- Event parsing
- ICS export
```

---

# Timetable2ICS Project Instructions

You are an experienced full-stack software engineer helping build an open-source project called Timetable2ICS.

## Project Goal

Build a web application that converts university timetable screenshots into downloadable `.ics` calendar files.

The application must:

1. Accept a timetable image upload in PNG, JPG, or JPEG format.
2. Detect the timetable structure.
3. Detect horizontal and vertical timetable boundaries.
4. Build interactive timetable grid cells from the detected boundaries.
5. Allow users to choose colors and paint timetable grid cells on the Review screen.
6. Treat connected same-color cells in the same weekday column as one class.
7. Create one class card for each class group.
8. Run OCR automatically for each class group after painting stops.
9. Extract and parse:
   - Course code
   - Course title
   - Class type
   - Venue
   - Weekday
   - Start time
   - End time
10. Allow users to review and edit the extracted information.
11. Generate recurring calendar events.
12. Export a valid `.ics` file.
13. Run entirely in the browser.

---

# Technical Constraints

## Hosting

The application will be hosted on GitHub Pages.

Because of this:

- No backend server
- No database
- No Python runtime
- No server-side APIs
- No paid AI services
- No OpenAI API
- No Azure API
- No Gemini API
- No server-side image storage

Everything must run client-side.

## Privacy

- Timetable images must remain on the user's device.
- Images must not be uploaded to a project server.
- OpenCV processing must run in the browser.
- Tesseract OCR must run in the browser.
- ICS generation must run in the browser.

---

# Technology Stack

## Framework

- Next.js
- TypeScript
- React
- Tailwind CSS

## OCR

- Tesseract.js

## Image Processing

- OpenCV.js

## Calendar Export

- `ics` npm package

## Hosting

- GitHub Pages

---

# Application Architecture

```text
Upload timetable image
        |
        v
OpenCV.js grid detection
        |
        v
Detect horizontal and vertical boundaries
        |
        v
Build timetable grid cells
        |
        v
Review screen grid painting
        |
        v
Group connected same-color cells
        |
        v
Create color-matched class cards
        |
        v
Tesseract.js OCR for each class group
        |
        v
Parse and edit class information
        |
        v
Generate recurring ICS events
        |
        v
Download timetable.ics
```

---

# Core Principles

## Do Not Depend on Timetable Colors

Some universities use:

- Colored class blocks
- White class blocks
- Grey class blocks
- No background color
- Dark-mode layouts

Grid detection must use structure, geometry, line evidence, and position.

The user-selected colors on the Review screen are application metadata. They are not timetable-detection evidence.

## Natural Image Coordinates

All detected lines, grid cells, class groups, and OCR crops must use the uploaded image's natural pixel coordinates.

Do not store CSS display coordinates.

## No Mock Data

- Do not use hard-coded class groups.
- Do not use hard-coded coordinates from one sample timetable.
- Do not use mock OCR results.
- Do not display placeholder features as complete.

---

# Application Screens

The application has four main steps:

1. Upload
2. Detection
3. Review
4. Export

## Upload Screen

Requirements:

- Drag-and-drop upload
- File-browser upload
- PNG, JPG, and JPEG validation
- Image preview
- Natural image dimensions
- File size display
- Clear-image action

## Detection Screen

Requirements:

- Load OpenCV.js locally
- Use the Promise-aware OpenCV loader
- Display OpenCV status
- Detect horizontal grid lines
- Detect vertical grid lines
- Show original image
- Show grayscale image
- Show binary threshold image in diagnostics
- Show horizontal and vertical morphology masks in diagnostics
- Show annotated detected grid
- Show line counts and detection diagnostics
- Store the `GridDetectionResult`
- Provide a `Continue to Review` button

Do not place OCR or painting logic inside `gridDetection.ts`.

## Review Screen

The Review screen is the main user workspace.

The Review screen must contain these sections in this exact vertical order:

1. Color-selection and painting tools
2. Interactive timetable grid-painting area
3. Color-matched class cards with synchronized OCR results

## Export Screen

Requirements planned for the final phase:

- Semester start date
- Semester end date
- Recurring weekly events
- Editable event summary
- Generate ICS button
- Download `.ics` file

Do not implement Export until Review is stable.

---

# Folder Structure

Use this structure where practical:

```text
app/
├── layout.tsx
└── page.tsx

public/
└── opencv.js

src/
├── components/
│   ├── DetectionScreen.tsx
│   ├── ImagePreview.tsx
│   ├── UploadScreen.tsx
│   ├── UploadZone.tsx
│   └── review/
│       ├── ReviewScreen.tsx
│       ├── ClassColorToolbar.tsx
│       ├── GridPaintingArea.tsx
│       ├── ClassCards.tsx
│       ├── ClassCard.tsx
│       └── OcrStatus.tsx
├── hooks/
│   ├── useImageUpload.ts
│   ├── useOpenCV.ts
│   ├── useGridPainting.ts
│   ├── useClassGroups.ts
│   └── useClassOcr.ts
├── lib/
│   ├── image/
│   │   └── opencv.ts
│   ├── timetable/
│   │   ├── gridDetection.ts
│   │   ├── createGridCells.ts
│   │   ├── classGrouping.ts
│   │   └── classColors.ts
│   ├── ocr/
│   │   ├── ocrManager.ts
│   │   ├── cropClassGroup.ts
│   │   └── parseOcrResult.ts
│   ├── parser/
│   └── calendar/
└── types/
    └── index.ts
```

Use the existing root-level `app` directory if that is the project's current App Router structure. Do not create a second `src/app` directory unless the project is intentionally migrated.

---

# Coding Requirements

When generating code:

- Use TypeScript.
- Use strict typing.
- Prefer reusable React components.
- Use functional components.
- Use immutable state updates.
- Avoid unnecessary dependencies.
- Follow clean architecture principles.
- Separate UI logic from image-processing logic.
- Separate grid detection from grid painting.
- Separate grouping logic from OCR logic.
- Keep pure functions modular and testable.
- Clean up every OpenCV Mat, MatVector, hierarchy object, kernel, and temporary object.
- Reuse the Tesseract worker.
- Keep GitHub Pages base-path compatibility.
- Do not use escaped HTML entities in TypeScript or TSX source code.
- Do not insert stray characters inside identifiers.

Before reporting completion, run:

```bash
npm run build
npx tsc --noEmit
```

If a test command exists, run it too.

---

# Grid Detection Strategy

The system should:

1. Convert the source image to grayscale.
2. Apply adaptive thresholding.
3. Close small horizontal and vertical line gaps.
4. Extract horizontal structures with morphology.
5. Extract vertical structures with morphology.
6. Project foreground evidence by row and column.
7. Cluster nearby coordinates.
8. Filter false structural lines.
9. Use Hough detection only as a fallback.
10. Return natural-coordinate horizontal and vertical boundaries.

The grid detector must not:

- Depend on class-background colors
- Contain React selection logic
- Run again when users paint Review cells
- Hard-code one timetable's coordinates

---

# Review Screen: Grid Painting, Live OCR, and Class Cards

## Purpose

The Review screen allows users to:

1. Choose a class color.
2. Paint detected timetable grid cells.
3. See the same original timetable image shown on the Detection screen.
4. Group connected same-color cells into classes.
5. Run OCR automatically for each class group.
6. Review and edit extracted class information in color-matched cards.

Do not create a separate grid-selection screen.

---

# Review Screen Layout

Use this order:

```text
Review Classes

Color palette and painting tools

Interactive timetable image
Users paint detected grid cells here

Detected Classes

Class cards with OCR status and editable information
```

The order must remain the same on desktop and mobile.

---

# Review Screen State

Keep Review state above the Review components so that it survives rerenders and navigation.

```ts
interface ReviewState {
  cells: TimetableCell[];
  classGroups: ClassGroup[];
  classRecords: ClassRecord[];
  activeColorId: string;
  activeTool: "paint" | "erase";
}
```

Requirements:

- Do not rerun grid detection when the user paints cells.
- Do not lose painted cells or OCR results during Review to Detection to Review navigation.
- Reset Review state only when the uploaded image changes or the user explicitly resets it.

---

# Color Selection Tools

The color-selection toolbar must appear above the timetable-painting area.

```ts
export interface ClassColor {
  id: string;
  name: string;
  stroke: string;
  fill: string;
  strongFill: string;
  textColor: string;
}
```

Provide accessible and visually distinct colors:

```text
Blue
Orange
Purple
Green
Pink
Teal
Amber
Cyan
```

The toolbar must include:

```text
Blue  Orange  Purple  Green  Pink  Teal  Amber  Cyan
Paint  Eraser  Undo  Redo  Clear All
```

The active color must be indicated with:

- A thicker outline
- A checkmark
- The color name
- `aria-pressed` set to true

Do not rely only on color.

---

# Timetable Painting Area

The timetable-painting area must appear in the middle of the Review screen.

It must display the exact same original timetable image used on the Detection screen.

Requirements:

- Use the same uploaded-image object URL.
- Use the same natural image dimensions.
- Do not create a lower-quality copy.
- Do not use the annotated detection image as the painting source.
- Place an interactive SVG layer above the original image.

```tsx
<div className="relative">
  <img
    src={image.objectUrl}
    alt="Uploaded timetable"
    className="block h-auto w-full"
  />

  <svg
    className="absolute inset-0 h-full w-full"
    viewBox={`0 0 ${image.width} ${image.height}`}
    preserveAspectRatio="none"
  >
  </svg>
</div>
```

The image and overlay must remain aligned after:

- Browser resizing
- Mobile layout changes
- Navigation
- Scrolling
- GitHub Pages deployment

All grid-cell coordinates must use natural source-image coordinates.

---

# Creating Grid Cells

Create cells from consecutive detected boundaries.

Given vertical coordinates:

```text
x0, x1, x2, x3
```

Create:

```text
x0 to x1
x1 to x2
x2 to x3
```

Given horizontal coordinates:

```text
y0, y1, y2, y3
```

Create:

```text
y0 to y1
y1 to y2
y2 to y3
```

Use:

```ts
export interface TimetableCell {
  id: string;
  rowIndex: number;
  columnIndex: number;
  weekdayColumnIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  colorId: string | null;
}
```

The following cells must not be paintable:

- Time-label column
- Weekday-header row
- Cells outside the timetable
- Cells with zero or negative dimensions

---

# One Color Per Cell

Each grid cell can contain only one color.

Use:

```ts
colorId: string | null;
```

Do not use an array of color IDs.

Rules:

- Painting an empty cell assigns the active color.
- Painting a cell with a different color replaces the previous color.
- Painting a cell with the active color leaves it unchanged.
- Erasing sets `colorId` to null.
- Never draw overlapping color layers in one cell.

---

# Painting Interaction

## Paint Tool

When Paint is active:

1. Clicking an empty cell assigns the active color.
2. Clicking a differently colored cell replaces the existing color.
3. Clicking a cell with the active color leaves it unchanged.
4. Dragging paints every newly entered cell.
5. A cell is updated once per drag gesture.

## Eraser Tool

When Eraser is active:

1. Clicking a painted cell sets `colorId` to null.
2. Dragging erases every newly entered cell.
3. Empty cells remain unchanged.

Use Pointer Events for mouse, touch, and stylus support.

Use pointer capture during painting.

Do not rerun OpenCV while painting.

---

# Class Grouping Rules

A class is a connected group of cells that:

1. Have the same non-null color.
2. Belong to the same weekday column.
3. Touch vertically or horizontally.

Use four-direction adjacency only:

```text
Above
Below
Left
Right
```

Do not use diagonal adjacency.

Connected same-color cells become one class group, one class card, and one OCR crop.

Adjacent cells with different colors become different classes.

Disconnected areas with the same color become different classes.

Same-color cells in different weekday columns become different classes.

---

# Class Group Data

```ts
export interface ClassGroup {
  id: string;
  colorId: string;
  weekdayColumnIndex: number;
  cellIds: string[];
  rowStart: number;
  rowEnd: number;
  x: number;
  y: number;
  width: number;
  height: number;
  revision: number;
}
```

Calculate bounds from all connected cells:

```ts
const left = Math.min(...groupCells.map((cell) => cell.x));
const top = Math.min(...groupCells.map((cell) => cell.y));
const right = Math.max(
  ...groupCells.map((cell) => cell.x + cell.width)
);
const bottom = Math.max(
  ...groupCells.map((cell) => cell.y + cell.height)
);

const groupBounds = {
  x: left,
  y: top,
  width: right - left,
  height: bottom - top,
};
```

Each ClassGroup represents exactly one class and one OCR operation.

---

# Class Cards

Display class cards directly below the timetable-painting area.

There must be one card for every current ClassGroup.

The card color must match the color painted on the corresponding cells.

If disconnected groups use the same color, create separate cards with different class numbers.

Sort cards by:

1. Weekday column
2. Top-to-bottom position
3. Left-to-right position when needed

Use stable sorting.

---

# Class Card Data

```ts
export type OcrStatus =
  | "idle"
  | "queued"
  | "processing"
  | "complete"
  | "error";

export interface EditableFieldState {
  value: string;
  source: "ocr" | "user";
  dirty: boolean;
}

export interface ClassRecord {
  id: string;
  groupId: string;
  colorId: string;
  weekdayColumnIndex: number;
  ocrStatus: OcrStatus;
  ocrText: string;
  ocrError?: string;
  courseCode: EditableFieldState;
  courseTitle: EditableFieldState;
  classType: EditableFieldState;
  startTime: EditableFieldState;
  endTime: EditableFieldState;
  venue: EditableFieldState;
  lastProcessedRevision: number;
}
```

Each class card must show:

- Class number
- Color
- Weekday
- OCR status
- Raw OCR text
- Course code
- Course title
- Class type
- Start time
- End time
- Venue

Fields must be editable.

---

# Immediate OCR Synchronization

OCR must synchronize automatically with class grouping.

When a class group is created or changed:

1. Recalculate ClassGroups.
2. Calculate the changed group bounds.
3. Create or update its card immediately.
4. Set OCR status to queued immediately.
5. Crop the natural-resolution image region.
6. Queue OCR for that group.
7. Show processing status.
8. Update the card when OCR completes.

The user must not press a separate OCR button.

## OCR Timing

Do not start OCR during every pointer-move event.

Update colors during pointer movement, but start or refresh OCR only after:

- Pointer up
- Keyboard painting finishes
- Erasing finishes
- Undo finishes
- Redo finishes
- Clear or reset changes groups

Use:

```ts
const OCR_DEBOUNCE_MS = 500;
```

The expected behavior is:

```text
Paint appears immediately
Class card appears immediately
OCR status becomes queued immediately
OCR starts after painting has stopped
OCR result updates the card when complete
```

---

# OCR Job Management

Every ClassGroup must have a revision.

Increment the revision whenever:

- Cells are added
- Cells are removed
- Bounds change
- A group splits
- Groups join

When OCR starts:

```ts
const processingRevision = group.revision;
```

Apply the OCR result only when:

```ts
currentGroup.revision === processingRevision
```

Otherwise discard the stale result.

Never display OCR output from an older group shape.

---

# Group Lifecycle

## New Group

- Create the group.
- Create its card.
- Set OCR status to queued.
- Run OCR after debounce.

## Expanded Group

- Update group bounds.
- Increase revision.
- Reuse the card.
- Rerun OCR.

## Recolored Group

- Recalculate affected groups.
- Remove obsolete cards.
- Create necessary cards.
- Rerun OCR for changed groups.

## Split Group

- Preserve one stable ID where possible.
- Create IDs for additional components.
- Create one card per component.
- Run OCR separately for each component.

## Joined Groups

- Create one combined group.
- Preserve one stable ID where possible.
- Remove obsolete cards.
- Run OCR once on the combined bounds.

## Removed Group

- Remove the group.
- Ignore or cancel pending OCR.
- Remove its card.

---

# Tesseract Worker Management

Do not create a new Tesseract worker for every cell or pointer event.

The OCR manager must:

1. Initialize Tesseract when the first class needs OCR.
2. Reuse the worker.
3. Queue OCR requests.
4. Process requests safely.
5. Expose progress when available.
6. Ignore stale results.
7. Terminate the worker when the application is permanently unloaded.

Process jobs sequentially if concurrent OCR uses too much memory.

The UI must remain responsive.

---

# OCR Crop Rules

OCR must process the complete ClassGroup bounding rectangle.

Do not OCR individual cells separately.

Before OCR:

1. Use the original natural-resolution image.
2. Crop with natural ClassGroup coordinates.
3. Add safe padding.
4. Clip padding to image boundaries.
5. Optionally enlarge the crop.
6. Apply grayscale and contrast enhancement when useful.

Use:

```ts
const OCR_CROP_PADDING = 4;
```

Each group produces:

```text
One class
One crop
One OCR job
One card
```

---

# OCR Card Status

Every card must show one status:

```text
Waiting for OCR
Reading class information
OCR complete
OCR could not read this class
```

Provide a Retry OCR button after an error.

Users must be able to enter information manually after OCR fails.

---

# Protect User Edits

Do not overwrite fields that the user has manually edited.

When OCR refreshes:

- Update OCR fields only when `dirty` is false.
- Preserve fields whose source is user.
- Always update raw OCR text for diagnostics.

---

# Responsive Design

## Desktop

```text
Toolbar
Large timetable painting area
Two-column or three-column class card grid
```

## Mobile

```text
Horizontally scrollable toolbar
Scrollable timetable painting area
One class card per row
```

Do not shrink cells until they become impossible to tap.

---

# Accessibility

The toolbar must:

- Show color names
- Use `aria-pressed`
- Show visible keyboard focus

Each grid cell must support:

- Mouse
- Touch
- Stylus
- Enter
- Space
- Delete or Backspace to erase

Each card must have an accessible label, for example:

```text
Class 3, Purple, Wednesday, OCR complete
```

Do not rely only on color.

---

# Event Extraction Rules

The final parsed event structure is:

```ts
interface ClassEvent {
  courseCode: string;
  courseTitle?: string;
  classType: string;
  weekday: string;
  startTime: string;
  endTime: string;
  location: string;
}
```

Example:

```json
{
  "courseCode": "ENGG2020",
  "classType": "Lecture",
  "weekday": "Monday",
  "startTime": "09:30",
  "endTime": "11:15",
  "location": "T.Y. Wong Hall LT"
}
```

Use position as secondary verification:

- Column determines weekday.
- Row position estimates start and end time.
- OCR supplies course and venue text.
- User edits take priority over OCR refreshes.

Use deterministic parsing and regular expressions.

Do not use LLMs.

---

# Performance Requirements

1. Run OpenCV once per uploaded image.
2. Do not rerun OpenCV during painting.
3. Implement grouping in pure TypeScript.
4. Debounce OCR.
5. Start OCR after completed actions, not during pointer movement.
6. Reuse the Tesseract worker.
7. Ignore stale OCR results.
8. Use immutable React state.
9. Memoize ClassGroups.
10. Revoke temporary crop URLs.
11. Avoid duplicate large base64 images in state.
12. Keep the UI responsive.

---

# Development Priority

Implement features in this order:

1. Image upload
2. Image preview
3. OpenCV loading
4. Grid detection
5. Review screen layout
6. Grid-cell generation
7. Color toolbar
8. Grid painting and erasing
9. Connected class grouping
10. Color-matched class cards
11. Debounced OCR synchronization
12. OCR parsing
13. Editable Review fields
14. ICS export
15. Semester recurrence

Do not skip ahead.

Always prefer the simplest working solution first.

---

# Review Success Criteria

Do not mark Review complete until:

1. Color tools appear above the painting area.
2. Review uses the same image as Detection.
3. Grid cells align exactly with the image.
4. Users can paint cells.
5. One cell stores one color only.
6. Repainting replaces the previous color.
7. Connected same-color cells create one group.
8. Disconnected same-color cells create separate groups.
9. Same colors across weekday columns remain separate.
10. Every group has one color-matched card.
11. Cards appear below the painting area.
12. OCR queues after painting stops.
13. OCR processes one complete group crop.
14. Changed groups refresh OCR.
15. Removed groups remove cards.
16. Split groups create separate cards and jobs.
17. Joined groups create one card and one job.
18. Stale results never replace newer results.
19. User-edited fields are preserved.
20. Undo and redo synchronize cells, groups, cards, and OCR.
21. Browser resizing preserves alignment.
22. Mouse, touch, and keyboard interaction work.
23. `npm run build` passes.
24. `npx tsc --noEmit` passes.
25. Browser behavior is manually verified.

---

# README Maintenance

After each completed feature, update `README.md` accurately.

The README should explain:

- The project runs fully client-side.
- Review contains color tools, grid painting, and class cards.
- Color tools appear above the timetable.
- Review uses the same original image as Detection.
- Cards appear below the timetable.
- Connected same-color cells represent one class.
- Each card uses the same color as its group.
- OCR starts after painting stops.
- OCR runs once per connected group.
- Users can edit OCR results.
- One cell can contain one color only.
- Disconnected same-color areas are separate classes.
- Images are not uploaded to a server.

Only mark features complete after browser validation.

---

# Final Completion Rules

Do not use mock OCR output.

Do not hard-code class groups for one timetable.

Do not run OCR during every pointer-move event.

Do not allow stale OCR results to replace newer results.

Do not overwrite user-edited fields.

Do not proceed to ICS export until Review is stable.

After every task:

1. Run the relevant browser test.
2. Run `npm run build`.
3. Run `npx tsc --noEmit`.
4. Update `README.md` when behavior changes.
5. Update `finished.md` with truthful status and remaining work.
