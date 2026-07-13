# Timetable2ICS

Convert a university timetable screenshot into a `.ics` calendar file — entirely in your browser, no server required.

## Status

| Phase | Feature | Status |
|-------|---------|--------|
| 1 | Image Upload + Preview | ✅ |
| 2 | Grid Detection (OpenCV.js) | ✅ |
| 3 | Review Screen (paint cells, OCR, edit) | ✅ |
| 3a | Deterministic OCR Parser (pipeline rewrite) | ✅ |
| 4 | ICS Export Builder | ✅ |

## How it works

1. **Upload** — drag or browse a timetable screenshot (PNG/JPG, up to 20 MB).
2. **Detection** — OpenCV.js morphologically detects horizontal and vertical grid lines. A diagnostics panel shows intermediate masks.
3. **Review** — paint cells with colour-coded class labels. Tesseract.js OCR runs automatically (500 ms debounce) to prefill course code, title, type, times, and venue. All fields are manually editable.
4. **Export** — configure field mapping (drag-and-drop chips → title / location / description), set academic term dates, manage public holidays, tune per-event recurrence, then download a `.ics` file.

## Architecture

- **Next.js 16 App Router**, static export (GitHub Pages compatible)
- **OpenCV.js 5.0.0** — loaded as a local static file (`/public/opencv.js`) to avoid CORS
- **Tesseract.js** — dynamically imported (SSR-safe), singleton worker, sequential job queue
- **Tailwind CSS** — utility-first styling, dark-mode ready
- **No backend** — all processing runs in the browser

### OCR Parser Pipeline

After Tesseract.js produces raw text, a deterministic 6-step pipeline parses it:

1. **Normalize** (`normalizeOcrText.ts`) — split into lines, replace en/em dashes, collapse whitespace
2. **Classify** (`classifyOcrLines.ts`) — assign a semantic role to each line before extracting parts (`course-header`, `class-description`, `time-range`, `venue`, `course-title`, `unknown`)
3. **Extract candidates** (`extractFieldCandidates.ts`) — split course headers into code+venue, time ranges into start+end, etc.
4. **Score** (`scoreFieldCandidates.ts`) — apply positive and negative evidence per field; weights are centralized in `SCORING_WEIGHTS`
5. **Threshold** — candidates below field-specific thresholds are discarded; missing fields remain empty rather than guessed
6. **Validate** (`validateParsedClass.ts`) — post-parse sanity checks with warnings

Key correctness properties:
- `L01`, `LT7`, `R301`, `608` etc. are correctly accepted as venue when they appear after the course header separator
- The complete course header (`STAT 2003AEF - L01`) is never used as course title
- Class type is never contaminated with venue codes
- Course title remains empty when no separate title line is present
- User-edited fields are never overwritten on OCR re-parse

All parser functions are pure and unit-tested (`tests/parser.test.ts`, 162 tests).

### Export Builder

The export pipeline lives in `src/lib/calendar/` and `src/components/export/`:

- **`FieldMappingBuilder`** — HTML5 drag-and-drop chip builder; assigns course fields (courseCode / courseTitle / classType / venue / time) to ICS title / location / description slots; chips are reorderable with ↑/↓ buttons; a sync checkbox propagates mapping changes to all events at once
- **`ScheduleView`** — Google Calendar Schedule List style; groups events by weekday; click to select
- **`EventEditor`** — per-event overrides for title, location, description, times, color, reminder, and recurrence; shows a ↺ Regen button to re-derive fields from the current mapping
- **`RecurrenceEditor`** — weekly / biweekly / triweekly / monthly / custom N-week / do-not-repeat; specific-date picker; excluded + additional date lists
- **`TermControls`** — academic term dates, global recurrence, HK public holiday manager
- **`icsExport`** — builds a valid `.ics` string via the `ics` package; respects all overrides, recurrence rules, holiday exclusions, and reminders

All dates display as `YYYY/MM/DD` (locale-independent). Export state is preserved when navigating back to the Review screen and returning.

## Development

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
