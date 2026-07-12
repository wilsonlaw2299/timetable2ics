/**
 * normalizeOcrText.ts
 *
 * Normalizes raw OCR text into a list of structured lines.
 * Does NOT apply global character substitutions (O→0 etc.).
 * Field-specific corrections belong in the field parsers.
 */

export interface NormalizedOcrLine {
  index: number;
  rawText: string;
  normalizedText: string;
}

/**
 * Split raw OCR output into normalized lines, preserving order.
 *
 * Rules applied per line:
 *   1. Split on line breaks (\r\n | \r | \n)
 *   2. Replace en dash (–) and em dash (—) with ASCII hyphen (-)
 *   3. Collapse runs of whitespace to a single space
 *   4. Trim leading / trailing whitespace
 *   5. Discard blank lines (after trimming)
 */
export function normalizeOcrLines(rawText: string): NormalizedOcrLine[] {
  const rawLines = rawText.split(/\r\n|\r|\n/);
  const result: NormalizedOcrLine[] = [];
  let index = 0;

  for (const rawLine of rawLines) {
    // Step 2-4: normalise the line
    const normalizedText = rawLine
      .replace(/[\u2013\u2014]/g, "-") // en dash / em dash → hyphen
      .replace(/\s+/g, " ")            // collapse whitespace
      .trim();

    // Step 5: discard blank lines
    if (normalizedText.length === 0) continue;

    result.push({
      index,
      rawText: rawLine,
      normalizedText,
    });
    index += 1;
  }

  return result;
}
