import { describe, expect, it } from "vitest";
import type { DiffFile } from "./diff-types.ts";
import { markViewed, parseViewed, pullKey, viewedPaths } from "./viewed-files.ts";

const file = (newName: string, digest: string): DiffFile => ({
  oldName: newName,
  newName,
  status: "modified",
  additions: 1,
  deletions: 0,
  binary: false,
  generated: false,
  deferred: false,
  digest,
  patch: "",
});

const PULL = pullKey("Acme", "App", 7);
const paths = (...args: Parameters<typeof viewedPaths>) => [...viewedPaths(...args)];

describe("viewed files", () => {
  it("merkt sich eine Datei, bis ihr Patch sich ändert", () => {
    const stored = markViewed([], PULL, file("a.ts", "1"), true);
    expect(paths(stored, PULL, [file("a.ts", "1"), file("b.ts", "1")])).toEqual(["a.ts"]);
    expect(paths(stored, PULL, [file("a.ts", "2")])).toEqual([]);
  });

  it("gilt je Pull Request, ohne Groß und Klein im Namen des Repos", () => {
    const stored = markViewed([], PULL, file("a.ts", "1"), true);
    expect(paths(stored, pullKey("acme", "app", 7), [file("a.ts", "1")])).toEqual(["a.ts"]);
    expect(paths(stored, pullKey("acme", "app", 8), [file("a.ts", "1")])).toEqual([]);
  });

  it("nimmt die Markierung zurück und räumt leere Pull Requests weg", () => {
    const stored = markViewed([], PULL, file("a.ts", "1"), true);
    expect(markViewed(stored, PULL, file("a.ts", "2"), false)).toEqual([]);
  });

  it("behält die 50 zuletzt geänderten Pull Requests", () => {
    const stored = Array.from({ length: 60 }, (_, index) => index).reduce(
      (current, index) => markViewed(current, pullKey("acme", "app", index), file("a.ts", "1"), true),
      parseViewed(null),
    );
    expect(stored).toHaveLength(50);
    expect(stored[0]?.pull).toBe("acme/app#59");
  });

  it("liest Unlesbares als leer", () => {
    expect(parseViewed("{")).toEqual([]);
    expect(parseViewed('[{"pull":1}]')).toEqual([]);
  });
});
