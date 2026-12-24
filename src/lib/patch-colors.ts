/**
 * Syntaxfarben eines Patches: gefärbt wird auf dem Server (src/server/diff-colors.ts), hier stehen nur das Format auf
 * dem Weg in den Browser und die Übersetzung in das, was @git-diff-view/react als Highlighter erwartet.
 */

/**
 * `styles` sind die vorkommenden Farben als CSS; `lines` hat je Zeile des Patches eine Zeile, darin abwechselnd Länge
 * und Stelle in `styles` (-1 ohne Farbe), bei Köpfen und Zeilen ohne Farben nichts. Eine Zeichenkette, weil
 * verschachtelte Listen auf dem Weg in den Browser etwa siebenmal so groß werden. Der Text steht nur im Patch.
 */
export type PatchColors = { styles: string[]; lines: string };

/** Farben einer Datei; `digest` ist der Abdruck des Patches, zu dem sie gehören */
export type FileColors = { path: string; digest: string; colors: PatchColors };

export const packLines = (lines: number[][]): string => lines.map((line) => line.join(" ")).join("\n");

const unpackLines = (lines: string): number[][] =>
  lines.split("\n").map((line) => (line ? line.split(" ").map(Number) : []));

/** Die Farben zu genau diesem Patch; kam zwischen Diff und Farben ein Push, passen sie nicht mehr */
export const colorsFor = (
  files: FileColors[] | undefined,
  file: { newName: string; digest: string },
): PatchColors | undefined =>
  files?.find(({ path, digest }) => path === file.newName && digest === file.digest)?.colors;

export type PatchLine = { index: number; text: string; old: number | null; new: number | null };

const HUNK = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

/** Die Codezeilen eines Patches je Abschnitt, ohne das Zeichen davor, mit ihrer Nummer auf beiden Seiten */
export function patchHunks(patch: string): PatchLine[][] {
  const hunks: PatchLine[][] = [];
  const next = { old: 0, new: 0 };
  for (const [index, line] of patch.split("\n").entries()) {
    const header = HUNK.exec(line);
    if (header) {
      hunks.push([]);
      next.old = Number(header[1]);
      next.new = Number(header[2]);
      continue;
    }
    const sign = line[0];
    const hunk = hunks.at(-1);
    if (!hunk || (sign !== " " && sign !== "+" && sign !== "-")) continue;
    hunk.push({
      index,
      text: line.slice(1),
      old: sign === "+" ? null : next.old++,
      new: sign === "-" ? null : next.new++,
    });
  }
  return hunks;
}

type TextNode = { type: "text"; value: string; lineNumber: number; startIndex: number; endIndex: number };
type SyntaxNode = { node: TextNode; wrapper?: TextNode & { properties: { style: string; className: string[] } } };
type SyntaxLine = { value: string; lineNumber: number; valueLength: number; nodeList: SyntaxNode[] };

/** Laufende Summe: aus 2, 3, 1 wird 2, 5, 6 */
export function runningSums(values: number[]): number[] {
  const sums: number[] = [];
  for (const value of values) sums.push((sums.at(-1) ?? 0) + value);
  return sums;
}

/** Stücke einer Zeile, lückenlos; was die Farben nicht abdecken, etwa das Zeilenende, bleibt ohne */
function toNodes(value: string, lineNumber: number, tokens: number[], styles: string[]): SyntaxNode[] {
  const pieces = Array.from({ length: tokens.length / 2 }, (_, at) => ({
    length: tokens[2 * at] ?? 0,
    style: styles[tokens[2 * at + 1] ?? -1],
  }));
  const ends = runningSums(pieces.map((piece) => piece.length));
  return [...pieces, { length: value.length - (ends.at(-1) ?? 0), style: undefined }].flatMap(
    ({ length, style }, at) => {
      const startIndex = ends[at - 1] ?? 0;
      const text = value.slice(startIndex, startIndex + length);
      if (!text) return [];
      const node: TextNode = {
        type: "text",
        value: text,
        lineNumber,
        startIndex,
        endIndex: startIndex + text.length - 1,
      };
      return [{ node, wrapper: style ? { ...node, properties: { style, className: [] } } : undefined }];
    },
  );
}

/**
 * Highlighter für @git-diff-view/react, der nichts rechnet, sondern die Farben vom Server einsetzt. Die Bibliothek
 * fragt je Seite mit dem zusammengesetzten Inhalt und sagt nicht, welche Seite es ist: Es gilt die Zeile, deren Nummer
 * und Text passen, sonst bleibt sie ohne Farben.
 */
export function patchHighlighter(patch: string, colors: PatchColors) {
  const lines = patchHunks(patch).flat();
  const tokensOf = unpackLines(colors.lines);
  const sides = (["new", "old"] as const).map(
    (side) => new Map(lines.flatMap((line) => (line[side] === null ? [] : [[line[side], line] as const]))),
  );
  const toLine = (value: string, lineNumber: number): SyntaxLine | null => {
    const text = value.replace(/\n$/, "");
    const line = sides.map((side) => side.get(lineNumber)).find((candidate) => candidate?.text === text);
    const tokens = line && tokensOf[line.index];
    if (!tokens?.length) return null;
    return {
      value,
      lineNumber,
      valueLength: value.length,
      nodeList: toNodes(value, lineNumber, tokens, colors.styles),
    };
  };
  return {
    name: "verzweigt",
    // Beide Themes stecken als CSS-Variablen in den Farben; ein Wechsel braucht keinen neuen Lauf
    type: "class" as const,
    maxLineToIgnoreSyntax: Number.POSITIVE_INFINITY,
    setMaxLineToIgnoreSyntax: () => undefined,
    ignoreSyntaxHighlightList: [],
    setIgnoreSyntaxHighlightList: () => undefined,
    hasRegisteredCurrentLang: () => true,
    // Statt eines Syntaxbaums der Text selbst; die Bibliothek reicht ihn nur an processAST weiter
    getAST: (raw: string) => ({ type: "root" as const, children: [{ type: "text" as const, value: raw }] }),
    processAST: (tree: { children: object[] }) => {
      const [text] = tree.children;
      const parts = text && "value" in text ? String(text.value).split("\n") : [];
      const entries = parts.flatMap((part, index) => {
        const line = toLine(index < parts.length - 1 ? `${part}\n` : part, index + 1);
        return line ? [[index + 1, line] as const] : [];
      });
      return { syntaxFileObject: Object.fromEntries(entries), syntaxFileLineNumber: parts.length };
    },
  };
}
