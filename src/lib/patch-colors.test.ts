import { describe, expect, it } from "vitest";
import { colorsFor, packLines, patchHighlighter, patchHunks } from "./patch-colors.ts";

const PATCH = [
  "diff --git a/a.ts b/a.ts",
  "--- a/a.ts",
  "+++ b/a.ts",
  "@@ -3,3 +3,3 @@ context",
  " const a = 1;",
  "-let b = 2;",
  "+const b = 2;",
  " // end",
  "\\ No newline at end of file",
  "@@ -40 +40,2 @@",
  " x",
  "+y",
].join("\n");

describe("patchHunks", () => {
  it("nummeriert die Zeilen je Seite und überspringt Köpfe und Hinweise", () => {
    expect(patchHunks(PATCH)).toEqual([
      [
        { index: 4, text: "const a = 1;", old: 3, new: 3 },
        { index: 5, text: "let b = 2;", old: 4, new: null },
        { index: 6, text: "const b = 2;", old: null, new: 4 },
        { index: 7, text: "// end", old: 5, new: 5 },
      ],
      [
        { index: 10, text: "x", old: 40, new: 40 },
        { index: 11, text: "y", old: null, new: 41 },
      ],
    ]);
  });
});

describe("patchHighlighter", () => {
  const lines = PATCH.split("\n").map((): number[] => []);
  lines[5] = [3, 0, 7, -1];
  lines[6] = [5, 1, 7, -1];
  const highlighter = patchHighlighter(PATCH, { styles: ["old", "new"], lines: packLines(lines) });
  const run = (raw: string) => highlighter.processAST(highlighter.getAST(raw)).syntaxFileObject;
  const styled = (raw: string, line: number) =>
    run(raw)[line]?.nodeList.map(({ node, wrapper }) => [node.value, wrapper?.properties.style]);

  it("nimmt je Seite die Farben der Zeile mit derselben Nummer und demselben Text", () => {
    expect(styled("\n\nconst a = 1;\nlet b = 2;\n", 4)).toEqual([
      ["let", "old"],
      [" b = 2;", undefined],
      ["\n", undefined],
    ]);
    expect(styled("\n\nconst a = 1;\nconst b = 2;", 4)).toEqual([
      ["const", "new"],
      [" b = 2;", undefined],
    ]);
  });

  it("lässt Zeilen ohne Farben oder mit anderem Text einfarbig", () => {
    expect(run("\n\nconst a = 1;\nsomething else\n")).toEqual({});
  });

  it("legt die Stellen lückenlos und mit einschließendem Ende ab", () => {
    const nodes = run("\n\n\nlet b = 2;\n")[4]?.nodeList.map(({ node }) => [node.startIndex, node.endIndex]);
    expect(nodes).toEqual([
      [0, 2],
      [3, 9],
      [10, 10],
    ]);
  });
});

describe("colorsFor", () => {
  const colors = { styles: ["x"], lines: "1 0" };
  const files = [{ path: "constructor", digest: "a", colors }];

  it("nimmt nur die Farben zu genau diesem Patch, auch bei Namen wie constructor", () => {
    expect(colorsFor(files, { newName: "constructor", digest: "a" })).toBe(colors);
    expect(colorsFor(files, { newName: "constructor", digest: "b" })).toBeUndefined();
    expect(colorsFor([], { newName: "constructor", digest: "a" })).toBeUndefined();
  });
});
