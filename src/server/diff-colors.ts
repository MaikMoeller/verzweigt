import {
  type FileColors,
  type PatchColors,
  type PatchLine,
  packLines,
  patchHunks,
  runningSums,
} from "../lib/patch-colors.ts";
import type { DiffFile } from "../lib/types.ts";
import { highlightTokens, languageFor } from "./highlight.ts";

/**
 * Färbt Patches mit Shiki. Jede Seite eines Abschnitts wird für sich gefärbt; was vor dem Abschnitt steht, kennt der
 * Patch nicht, ein mitten im Kommentar beginnender Abschnitt kann deshalb falsche Farben haben.
 */

/** Größer bleibt ein Patch einfarbig */
const MAX_COLORED_BYTES = 256 * 1024;

/** So lange rechnet eine Antwort höchstens, über alle Dateien */
const BUDGET_MS = 3_000;

/** So viele Zeilen färbt eine Antwort für die mitgeschickten Dateien höchstens; der Rest bleibt einfarbig */
const MAX_COLORED_LINES = 4_000;

const sideOf = (hunk: PatchLine[], side: "old" | "new") => hunk.filter((line) => line[side] !== null);

/** Die Farben eines Patches; null ohne bekannte Sprache, ohne Farben oder wenn er zu groß ist */
export async function colorPatch(
  patch: string,
  fileName: string,
  deadline = performance.now() + BUDGET_MS,
): Promise<PatchColors | null> {
  const language = languageFor(fileName);
  if (language === "text" || patch.length > MAX_COLORED_BYTES) return null;
  const styles = new Map<string, number>();
  const styleIndex = (style: string) => {
    if (!style) return -1;
    const known = styles.get(style) ?? styles.size;
    styles.set(style, known);
    return known;
  };
  const lines: number[][] = Array.from({ length: patch.split("\n").length }, () => []);
  for (const hunk of patchHunks(patch)) {
    // Zeilen ohne Änderung stehen auf beiden Seiten; es gilt die neue, sie wird zuletzt eingetragen
    for (const side of ["old", "new"] as const) {
      const rows = sideOf(hunk, side);
      const tokens = await highlightTokens(rows.map((line) => line.text).join("\n"), language, deadline);
      if (!tokens) return null;
      for (const [at, row] of rows.entries())
        lines[row.index] = (tokens[at] ?? []).flatMap((token) => [token.content.length, styleIndex(token.style)]);
    }
  }
  return styles.size > 0 ? { styles: [...styles.keys()], lines: packLines(lines) } : null;
}

/** Die ersten Dateien mit Patch, zusammen höchstens MAX_COLORED_LINES Zeilen */
function withinLimit(files: DiffFile[]): DiffFile[] {
  const textual = files.filter((file) => file.patch && !file.binary);
  const sums = runningSums(textual.map((file) => file.patch.split("\n").length));
  const end = sums.findIndex((sum) => sum > MAX_COLORED_LINES);
  return end < 0 ? textual : textual.slice(0, end);
}

/** Die Farben der mitgeschickten Patches eines Diffs, der Reihe nach bis MAX_COLORED_LINES */
export async function colorFiles(files: DiffFile[]): Promise<FileColors[]> {
  const deadline = performance.now() + BUDGET_MS;
  const colored: FileColors[] = [];
  for (const { patch, newName, digest } of withinLimit(files)) {
    const colors = await colorPatch(patch, newName, deadline);
    if (colors) colored.push({ path: newName, digest, colors });
  }
  return colored;
}
