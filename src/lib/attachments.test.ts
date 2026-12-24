import { describe, expect, it } from "vitest";
import { attachmentMarkdown, insertLine, issueUploadPath, replacePlaceholder } from "./attachments.ts";

const uuid = "2e434ee2-6eb6-4a9a-9189-5dbc47f24004";

describe("attachmentMarkdown", () => {
  it("zeigt Bilder und verlinkt alles andere", () => {
    expect(attachmentMarkdown("shot.PNG", uuid)).toBe(`![shot.PNG](/attachments/${uuid})`);
    expect(attachmentMarkdown("build.log", uuid)).toBe(`[build.log](/attachments/${uuid})`);
  });

  it("maskiert Markdown und HTML im Namen", () => {
    expect(attachmentMarkdown("__a*b~<i>&amp;.txt", uuid)).toBe(
      `[\\_\\_a\\*b\\~\\<i>\\&amp;.txt](/attachments/${uuid})`,
    );
  });

  it("maskiert Klammern im Namen", () => {
    expect(attachmentMarkdown("a[1]\\b.txt", uuid)).toBe(`[a\\[1\\]\\\\b.txt](/attachments/${uuid})`);
  });
});

const at = (text: string, start: number, end = start) => ({ text, start, end });

it("insertLine setzt in eine eigene Zeile hinter die Auswahl", () => {
  expect(insertLine(at("", 0), "X")).toEqual(at("X\n", 2));
  expect(insertLine(at("ab", 1), "X")).toEqual(at("a\nX\nb", 4));
  expect(insertLine(at("ab\n", 0, 3), "X")).toEqual(at("ab\nX\n", 5));
});

describe("replacePlaceholder", () => {
  it("lässt den Cursor an seiner Stelle im Text", () => {
    expect(replacePlaceholder(at("P\nHal", 5), "P", "long")).toEqual(at("long\nHal", 8));
    expect(replacePlaceholder(at("a\nP\n", 1), "P", "long")).toEqual(at("a\nlong\n", 1));
  });

  it("entfernt ohne Markdown die ganze Zeile", () => {
    expect(replacePlaceholder(at("a\nP\nb", 5), "P", "")).toEqual(at("a\nb", 3));
  });

  it("hängt an, wenn der Platzhalter gelöscht ist, der Cursor bleibt", () => {
    expect(replacePlaceholder(at("ab", 1), "P", "X")).toEqual(at("ab\nX\n", 1));
    expect(replacePlaceholder(at("ab", 1), "P", "")).toEqual(at("ab", 1));
  });
});

it("issueUploadPath kodiert Namen", () => {
  expect(issueUploadPath("a", "b", 3, "ä &.png")).toBe("/a/b/issues/3/upload?name=%C3%A4%20%26.png");
});
