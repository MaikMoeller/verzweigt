import { describe, expect, it } from "vitest";
import { collapsedByDefault, deferHeavy, diffStats, isHeavy, parseDiff } from "./diff.ts";
import type { DiffFile } from "./types.ts";

const DIFF = `diff --git a/src/a.ts b/src/a.ts
index 1111111..2222222 100644
--- a/src/a.ts
+++ b/src/a.ts
@@ -1,3 +1,3 @@
 const a = 1;
-const b = 2;
+const b = 3;
+const c = 4;
diff --git a/new.md b/new.md
new file mode 100644
index 0000000..3333333
--- /dev/null
+++ b/new.md
@@ -0,0 +1 @@
+# New
diff --git a/old.txt b/old.txt
deleted file mode 100644
index 4444444..0000000
--- a/old.txt
+++ /dev/null
@@ -1 +0,0 @@
-gone
diff --git a/x.txt b/y.txt
similarity index 100%
rename from x.txt
rename to y.txt
diff --git a/logo.png b/logo.png
new file mode 100644
index 0000000..5555555
Binary files /dev/null and b/logo.png differ
`;

describe("parseDiff", () => {
  const files = parseDiff(DIFF);

  it("splits into files with status and counts", () => {
    expect(files.map((f) => [f.newName, f.status, f.additions, f.deletions, f.binary])).toEqual([
      ["src/a.ts", "modified", 2, 1, false],
      ["new.md", "added", 1, 0, false],
      ["old.txt", "deleted", 0, 1, false],
      ["y.txt", "renamed", 0, 0, false],
      ["logo.png", "added", 0, 0, true],
    ]);
    expect(files[3]?.oldName).toBe("x.txt");
  });

  it("keeps each file's patch from its header on, without the trailing newline", () => {
    expect(files[0]?.patch.startsWith("diff --git a/src/a.ts b/src/a.ts")).toBe(true);
    expect(files[0]?.patch.endsWith("+const c = 4;")).toBe(true);
    expect(files[4]?.patch.endsWith("differ")).toBe(true);
  });

  it("marks no file as generated or deferred; the server decides", () => {
    expect(files.every((f) => !f.generated && !f.deferred)).toBe(true);
  });

  it("keeps the patch of large files", () => {
    const body = Array.from({ length: 50_000 }, (_, i) => `+line ${i}`).join("\n");
    const [big] = parseDiff(`diff --git a/big.txt b/big.txt\n@@ -0,0 +1,50000 @@\n${body}\n`);
    expect(big?.additions).toBe(50_000);
    expect(big?.patch.endsWith("+line 49999")).toBe(true);
  });

  it("does not count +++ and --- header lines", () => {
    expect(diffStats(files)).toEqual({ additions: 3, deletions: 2, files: 5 });
  });

  it("returns nothing for an empty diff", () => {
    expect(parseDiff("")).toEqual([]);
  });
});

const file: DiffFile = {
  oldName: "a",
  newName: "a",
  status: "modified",
  additions: 1,
  deletions: 1,
  binary: false,
  generated: false,
  deferred: false,
  digest: "",
  patch: "x",
};

describe("collapsedByDefault", () => {
  it("collapses large files and the tail of large commits", () => {
    expect(collapsedByDefault(file, 0, 1)).toBe(false);
    expect(collapsedByDefault({ ...file, additions: 500 }, 0, 1)).toBe(true);
    expect(collapsedByDefault({ ...file, patch: "" }, 0, 1)).toBe(true);
    expect(collapsedByDefault(file, 12, 30)).toBe(true);
    expect(collapsedByDefault(file, 5, 30)).toBe(false);
  });

  it("collapses generated files such as lockfiles", () => {
    expect(collapsedByDefault({ ...file, generated: true }, 0, 1)).toBe(true);
  });
});

describe("isHeavy and deferHeavy", () => {
  it("counts generated files and files over 400 changed lines as heavy", () => {
    expect(isHeavy(file)).toBe(false);
    expect(isHeavy({ ...file, additions: 200, deletions: 201 })).toBe(true);
    expect(isHeavy({ ...file, additions: 200, deletions: 200 })).toBe(false);
    expect(isHeavy({ ...file, generated: true })).toBe(true);
    expect(isHeavy({ ...file, additions: null, deletions: null })).toBe(false);
  });

  it("drops the patch of heavy files and keeps light and binary ones", () => {
    const [light, heavy, binary] = deferHeavy([
      file,
      { ...file, additions: 50_000 },
      { ...file, additions: 50_000, binary: true },
    ]);
    expect(light).toEqual(file);
    expect(heavy).toMatchObject({ patch: "", deferred: true, additions: 50_000 });
    expect(binary).toMatchObject({ patch: "x", deferred: false });
  });
});
