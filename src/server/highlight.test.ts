import { describe, expect, it } from "vitest";
import {
  chunkLines,
  highlightLines,
  highlightTokens,
  isBinary,
  languageFor,
  plainLines,
  splitLines,
} from "./highlight.ts";

describe("languageFor", () => {
  it("maps names and extensions to Shiki languages", () => {
    expect(languageFor("src/main.ts")).toBe("typescript");
    expect(languageFor("App.tsx")).toBe("tsx");
    expect(languageFor("deploy/compose.yml")).toBe("yaml");
    expect(languageFor("Containerfile")).toBe("docker");
    expect(languageFor("Makefile")).toBe("make");
    expect(languageFor("main.rs")).toBe("rust");
    expect(languageFor("README.md")).toBe("markdown");
    expect(languageFor("notes.unknownext")).toBe("text");
    expect(languageFor("LICENSE")).toBe("text");
    // Namen, die jedes Objekt kennt, sind keine Sprachen
    for (const name of ["constructor", "toString", "a.valueOf", "__proto__"]) expect(languageFor(name)).toBe("text");
  });
});

describe("highlightTokens", () => {
  const text = (lines: { content: string }[][] | null) =>
    lines?.map((line) => line.map((token) => token.content).join(""));

  it("rechnet in Stücken und behält den Zusammenhang über ihre Grenzen", async () => {
    const lines = [
      "/* open",
      ...Array.from({ length: 400 }, () => "const inside = 1; // still a comment"),
      "*/",
      "const a = 1;",
    ];
    expect(chunkLines(lines).length).toBeGreaterThan(1);
    expect(chunkLines(lines).flat()).toEqual(lines);
    const tokens = await highlightTokens(lines.join("\n"), "typescript");
    expect(text(tokens)).toEqual(lines);
    const styles = new Set(tokens?.slice(0, -1).flatMap((line) => line.map((token) => token.style)));
    expect(styles.size).toBe(1);
    expect(tokens?.at(-1)?.[0]?.style).not.toBe([...styles][0]);
  });

  it("lässt sehr lange Zeilen und alles nach der Frist einfarbig, mit vollständigem Text", async () => {
    const long = "*a _b [c](d) ".repeat(1_500);
    const lines = await highlightTokens(`# Title\n\n${long}\n\n# End`, "markdown");
    expect(text(lines)).toEqual(["# Title", "", long, "", "# End"]);
    expect(lines?.[2]).toHaveLength(1);
    expect(lines?.[4]?.some((token) => token.style)).toBe(true);
    expect(await highlightTokens("const a = 1;\n\nb", "typescript", 0)).toEqual([
      [{ content: "const a = 1;", style: "" }],
      [],
      [{ content: "b", style: "" }],
    ]);
  });
});

describe("isBinary", () => {
  it("detects a null byte", () => {
    expect(isBinary(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]))).toBe(true);
    expect(isBinary(new TextEncoder().encode("plain text\n"))).toBe(false);
  });
});

describe("lines", () => {
  it("splits without a trailing empty line and escapes HTML", () => {
    expect(splitLines("a\nb\n")).toEqual(["a", "b"]);
    expect(splitLines("a\r\nb")).toEqual(["a", "b"]);
    expect(splitLines("")).toEqual([""]);
    expect(plainLines('<a href="x">&</a>')).toEqual(["&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;"]);
  });

  it("highlights with both themes as CSS variables, one entry per line", async () => {
    const lines = await highlightLines("const a = 1;\nconst b = '<b>';\n", "typescript");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("--shiki-light:");
    expect(lines[0]).toContain("--shiki-dark:");
    expect(lines[1]).toContain("&lt;b&gt;");
    expect(lines.join("")).not.toContain("<b>");
  });
});
