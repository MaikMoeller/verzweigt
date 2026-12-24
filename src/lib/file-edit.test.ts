import { describe, expect, it } from "vitest";
import { filePath, lineEnding, patchBranch, withLineEnding } from "./file-edit.ts";

describe("Zeilenenden", () => {
  it("erkennt einheitliche, gemischte sind null", () => {
    expect(lineEnding("a\nb\n")).toBe("lf");
    expect(lineEnding("a")).toBe("lf");
    expect(lineEnding("a\r\nb\r\n")).toBe("crlf");
    expect(lineEnding("a\r\nb\n")).toBeNull();
    expect(lineEnding("a\rb")).toBeNull();
  });

  it("stellt sie wieder her", () => {
    expect(withLineEnding("a\nb\n", "crlf")).toBe("a\r\nb\r\n");
    expect(withLineEnding("a\r\nb", "crlf")).toBe("a\r\nb");
    expect(withLineEnding("a\r\nb", "lf")).toBe("a\nb");
  });
});

it("filePath nimmt nur Pfade im Repo", () => {
  expect(filePath("/docs//a.md ")).toBe("docs/a.md");
  for (const path of ["", " ", "/", "docs/", "docs/ ", "docs/ .. ", "../a", "a/../b", "a/%2e%2e/b", "."])
    expect(filePath(path), path).toBeNull();
});

it("filePath lässt den Pfad der geöffneten Datei unverändert", () => {
  expect(filePath("docs/ a.txt ", "docs/ a.txt ")).toBe("docs/ a.txt ");
  expect(filePath(" a.txt", "a.txt")).toBe("a.txt");
});

it("filePath lässt Ordner mit Leerzeichen am Rand unverändert", () => {
  expect(filePath(" docs/ b.txt ")).toBe(" docs/b.txt");
});

it("patchBranch nimmt die nächste freie Zahl", () => {
  expect(patchBranch("Alice", [])).toBe("alice-patch-1");
  expect(patchBranch("alice", ["alice-patch-1", "alice-patch-2"])).toBe("alice-patch-3");
});
