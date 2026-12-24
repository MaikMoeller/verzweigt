import { describe, expect, it } from "vitest";
import { parseFile } from "../lib/diff.ts";
import { colorFiles, colorPatch } from "./diff-colors.ts";

const patch = (name: string, ...lines: string[]) =>
  [`diff --git a/${name} b/${name}`, `--- a/${name}`, `+++ b/${name}`, ...lines].join("\n");

const EDIT = patch("a.ts", "@@ -1,2 +1,2 @@", " /* open", "-const a = 1; */", "+const a = 2; */");

describe("colorPatch", () => {
  it("färbt jede Seite im Zusammenhang und deckt jede Zeile genau ab", async () => {
    const colors = await colorPatch(EDIT, "a.ts");
    // Alles ein Kommentar: je Zeile ein Stück, überall dieselbe Farbe; die Köpfe davor ohne
    expect(colors?.lines.split("\n")).toEqual(["", "", "", "", "7 0", "15 0", "15 0"]);
    expect(colors?.styles).toHaveLength(1);
    expect(colors?.styles[0]).toMatch(/^--shiki-light:#\w+;--shiki-dark:#\w+$/);
  });

  it("lässt unbekannte Sprachen und sehr große Patches einfarbig", async () => {
    expect(await colorPatch(patch("a.unknown", "@@ -1 +1 @@", "+x"), "a.unknown")).toBeNull();
    expect(await colorPatch(patch("a.ts", "@@ -0,0 +1 @@", `+"${"x".repeat(300_000)}"`), "a.ts")).toBeNull();
  });
});

describe("colorFiles", () => {
  it("hört nach der erlaubten Zahl an Zeilen auf und überspringt, was keinen Patch hat", async () => {
    const long = patch("long.ts", "@@ -0,0 +1,5000 @@", ...Array.from({ length: 5000 }, () => "+x"));
    const files = [
      { ...parseFile(["diff --git a/none.ts b/none.ts"]), patch: "" },
      parseFile(EDIT.split("\n")),
      parseFile(long.split("\n")),
      parseFile(patch("late.ts", "@@ -0,0 +1 @@", "+const x = 1;").split("\n")),
    ];
    expect((await colorFiles(files)).map((file) => file.path)).toEqual(["a.ts"]);
  });
});
