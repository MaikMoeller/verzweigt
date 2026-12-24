import { describe, expect, it } from "vitest";
import { parseFile } from "../lib/diff.ts";
import { patchDigest } from "./diff-digest.ts";

const text = (index: string, line: string) =>
  parseFile([
    "diff --git a/a.ts b/a.ts",
    `index ${index} 100644`,
    "--- a/a.ts",
    "+++ b/a.ts",
    "@@ -1 +1 @@",
    "-x",
    line,
  ]);
const binary = (index: string) =>
  parseFile(["diff --git a/a.png b/a.png", `index ${index} 100644`, "Binary files a/a.png and b/a.png differ"]);

describe("patchDigest", () => {
  it("ändert sich mit den Zeilen, nicht mit den Blobs und nicht mit dem Commit", () => {
    const before = patchDigest(text("1111111..2222222", "+y"), "a");
    expect(patchDigest(text("3333333..4444444", "+y"), "b")).toBe(before);
    expect(patchDigest(text("1111111..2222222", "+z"), "a")).not.toBe(before);
  });

  it("verwechselt eine Zeile im Inhalt nicht mit den Blobs", () => {
    const line = (value: string) => patchDigest(text("1..2", `+a\nindex ${value}`), "a");
    expect(line("one")).not.toBe(line("two"));
  });

  it("erkennt Binärdateien an den Blobs und Dateien ohne Patch am Commit", () => {
    expect(patchDigest(binary("1..2"), "a")).not.toBe(patchDigest(binary("1..3"), "a"));
    const listed = { ...text("1..2", "+y"), patch: "" };
    expect(patchDigest(listed, "a")).toBe(patchDigest(listed, "a"));
    expect(patchDigest(listed, "a")).not.toBe(patchDigest(listed, "b"));
  });
});
