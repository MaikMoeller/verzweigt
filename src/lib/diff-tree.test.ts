import { describe, expect, it } from "vitest";
import { filterFiles, treeRows } from "./diff-tree.ts";
import type { DiffFile } from "./diff-types.ts";

const file = (newName: string, more: Partial<DiffFile> = {}): DiffFile => ({
  oldName: newName,
  newName,
  status: "modified",
  additions: 1,
  deletions: 0,
  binary: false,
  generated: false,
  deferred: false,
  digest: "",
  patch: "x",
  ...more,
});

const show = (files: DiffFile[], closed: string[] = []) =>
  treeRows(files, new Set(closed)).map(
    (row) => `${"  ".repeat(row.depth)}${row.name}${row.kind === "folder" ? "/" : ""}`,
  );

describe("treeRows", () => {
  const files = [
    file("README.md"),
    file("src/lib/a/one.ts"),
    file("src/lib/a/two.ts"),
    file("src/lib/b.ts"),
    file("e2e/x.ts"),
  ];

  it("zeigt Ordner vor Dateien und fasst Ordner mit nur einem Ordner zusammen", () => {
    expect(show(files)).toEqual([
      "e2e/",
      "  x.ts",
      "src/lib/",
      "  a/",
      "    one.ts",
      "    two.ts",
      "  b.ts",
      "README.md",
    ]);
  });

  it("lässt den Inhalt zugeklappter Ordner weg", () => {
    expect(show(files, ["src/lib/a", "e2e"])).toEqual(["e2e/", "src/lib/", "  a/", "  b.ts", "README.md"]);
  });

  it("nimmt bei gelöschten Dateien den alten Pfad und kommt mit Namen wie __proto__ zurecht", () => {
    expect(show([file("", { oldName: "old/gone.ts", status: "deleted" }), file("__proto__/x")])).toEqual([
      "__proto__/",
      "  x",
      "old/",
      "  gone.ts",
    ]);
  });
});

describe("filterFiles", () => {
  it("sucht im alten und neuen Pfad ohne Groß und Klein", () => {
    const files = [file("src/New.ts", { oldName: "src/old.ts", status: "renamed" }), file("README.md")];
    expect(filterFiles(files, " NEW").map((item) => item.newName)).toEqual(["src/New.ts"]);
    expect(filterFiles(files, "old")).toHaveLength(1);
    expect(filterFiles(files, "")).toBe(files);
    expect(filterFiles(files, "nope")).toEqual([]);
  });
});
