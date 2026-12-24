import { describe, expect, it } from "vitest";
import { fileFailure, toEditable } from "./file-edit.ts";

const bytes = (text: string) => new TextEncoder().encode(text);

describe("toEditable", () => {
  it("behält BOM und Zeilenenden", () => {
    expect(toEditable(bytes("\ufeffa\r\n"))).toEqual({ ok: true, text: "\ufeffa\r\n", eol: "crlf" });
    expect(toEditable(bytes(""))).toEqual({ ok: true, text: "", eol: "lf" });
  });

  it("lehnt ab, was sich nicht unverändert zurückschreiben ließe", () => {
    expect(toEditable(new Uint8Array([0x61, 0]))).toEqual({ ok: false, reason: "binary" });
    expect(toEditable(new Uint8Array([0x61, 0xe4, 0x62]))).toEqual({ ok: false, reason: "binary" });
    expect(toEditable(bytes("a\r\nb\n"))).toEqual({ ok: false, reason: "line_endings" });
    expect(toEditable(bytes("version https://git-lfs.github.com/spec/v1\n"))).toEqual({ ok: false, reason: "lfs" });
    expect(toEditable(new Uint8Array(512 * 1024 + 1).fill(97))).toEqual({ ok: false, reason: "large" });
  });
});

it("fileFailure liest die Meldungen von Forgejo 17.0.5", () => {
  const cases: [number, string, string][] = [
    [409, "sha does not match [given: a, expected: b]", "conflict"],
    [422, "repository file already exists [path: a]", "exists"],
    [422, "branch already exists [name: patch-1]", "branch_exists"],
    [422, "[NewBranchName]: GitRefName", "branch_invalid"],
    [422, "path contains a malformed path component [path: .git/config]", "path_invalid"],
    [422, "a file exists where you’re trying to create a subdirectory [path: a]", "path_invalid"],
    [403, "user cannot commit to repo [user: alice]", "protected"],
    [403, "path is protected and can not be changed [path: a]", "file_protected"],
    [403, "user should have a permission to write to this branch", "forbidden"],
    [423, "<Repository 423:a/b> is archived", "archived"],
    [404, "branch does not exist [name: nope]", "not_found"],
    [500, "", "unknown"],
  ];
  for (const [status, message, reason] of cases)
    expect(fileFailure(status, JSON.stringify({ message })), message).toBe(reason);
});
