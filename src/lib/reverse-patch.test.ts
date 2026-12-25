import { describe, expect, it } from "vitest";
import { reversePatch, withBinaries } from "./reverse-patch.ts";

const patch = (...lines: string[]) => `${lines.join("\n")}\n`;
const reversed = (...lines: string[]) => {
  const result = reversePatch(patch(...lines));
  return result.ok ? result.patch.trimEnd().split("\n") : result.reason;
};

describe("reversePatch", () => {
  it("dreht Zeilen, Abschnitte und den Index um", () => {
    expect(
      reversed(
        "diff --git a/a.txt b/a.txt",
        "index 111..222 100644",
        "--- a/a.txt",
        "+++ b/a.txt",
        "@@ -1,2 +1,3 @@ top",
        " same",
        "-old",
        "+new",
        "+more",
        "\\ No newline at end of file",
      ),
    ).toEqual([
      "diff --git a/a.txt b/a.txt",
      "index 222..111 100644",
      "--- a/a.txt",
      "+++ b/a.txt",
      "@@ -1,3 +1,2 @@ top",
      " same",
      "+old",
      "-new",
      "-more",
      "\\ No newline at end of file",
    ]);
  });

  it("macht aus neu gelöscht, dreht Umbenennung und Rechte um, auch mit Anführungszeichen", () => {
    expect(
      reversed(
        "diff --git a/new.txt b/new.txt",
        "new file mode 100644",
        "index 000..222",
        "--- /dev/null",
        "+++ b/new.txt",
        "@@ -0,0 +1 @@",
        "+x",
        'diff --git "a/\\"q\\".sh" b/run.sh',
        "old mode 100644",
        "new mode 100755",
        "similarity index 100%",
        'rename from "\\"q\\".sh"',
        "rename to run.sh",
      ),
    ).toEqual([
      'diff --git a/run.sh "b/\\"q\\".sh"',
      "old mode 100755",
      "new mode 100644",
      "similarity index 100%",
      "rename from run.sh",
      'rename to "\\"q\\".sh"',
      "diff --git a/new.txt b/new.txt",
      "deleted file mode 100644",
      "index 222..000",
      "--- a/new.txt",
      "+++ /dev/null",
      "@@ -1 +0,0 @@",
      "-x",
    ]);
  });

  it("tauscht die beiden Richtungen einer Binärdatei", () => {
    const head = ["diff --git a/b.bin b/b.bin", "index 111..222 100644", "GIT binary patch"];
    expect(reversed(...head, "literal 2", "Jcm", "", "literal 1", "Icm", "")).toEqual([
      "diff --git a/b.bin b/b.bin",
      "index 222..111 100644",
      "GIT binary patch",
      "literal 1",
      "Icm",
      "",
      "literal 2",
      "Jcm",
    ]);
  });

  it("lehnt ab, was git beim Anwenden still ändern würde", () => {
    const body = (...lines: string[]) =>
      reversed("diff --git a/a b/a", "index 1..2 100644", "--- a/a", "+++ b/a", "@@ -1,2 +1,2 @@", ...lines);
    expect(body("-two spaces  ", "+x")).toBe("whitespace");
    expect(body("-tab\t\r", "+x")).toBe("whitespace");
    expect(body("-double\r\r", "+x\r")).toBe("whitespace");
    expect(body("- \tindent", "+x")).toBe("whitespace");
    expect(body(" a", "-")).toBe("whitespace");
    // CRLF kommt nur zurück, wenn die jetzige Datei im Patch selbst welches hat
    expect(body("-a\r", "+x")).toBe("whitespace");
    expect(body("-a\r", "\\ No newline at end of file", "+x\r")).toBe("whitespace");
    expect(body("-a\r", "+x\r")).toHaveLength(7);
    expect(body(" same\r", "-a\r", "+x")).toHaveLength(8);
    // Was nur wegfällt oder in der Mitte steht, bleibt richtig
    expect(body("-a", "+x  ")).toHaveLength(7);
    expect(body("-", " b")).toHaveLength(7);
  });

  it("trennt Dateien nur an Zeilenumbrüchen", () => {
    const line = "-text\u2028diff --git a/x b/x";
    expect(reversed("diff --git a/a b/a", "--- a/a", "+++ b/a", "@@ -1 +1 @@", line, "+y")).toContain(
      `+${line.slice(1)}`,
    );
  });

  it("holt den Inhalt einer Binärdatei nur bei denselben Blobs", () => {
    const commit = (to: string) =>
      patch("diff --git a/b b/b", `index 11..${to} 100644`, "Binary files a/b and b/b differ");
    const whole = patch(
      "diff --git a/b b/b",
      "index 1111..2222 100644",
      "GIT binary patch",
      "literal 1",
      "Icm",
      "",
      "x",
    );
    expect(withBinaries(commit("22"), whole)).toBe(whole);
    expect(withBinaries(commit("33"), whole)).toBe(commit("33"));
  });

  it("lehnt Submodule, Binärdateien ohne Inhalt und einen leeren Diff ab", () => {
    expect(reversed("diff --git a/s b/s", "index 1..2 160000", "--- a/s")).toBe("unsupported");
    expect(reversed("diff --git a/s b/s", "index 1..2 100644", "Binary files a/s and b/s differ")).toBe("unsupported");
    expect(reversed("")).toBe("empty");
  });
});
