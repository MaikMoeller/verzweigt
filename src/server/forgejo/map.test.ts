import { describe, expect, it } from "vitest";
import { toListedCommitFile, toListedPullFile } from "./map.ts";

describe("toListedPullFile", () => {
  it("lists a file without its patch, to be loaded on expand", () => {
    expect(toListedPullFile({ filename: "big.txt", status: "added", additions: 50_000, deletions: 0 })).toEqual({
      oldName: "big.txt",
      newName: "big.txt",
      status: "added",
      additions: 50_000,
      deletions: 0,
      binary: false,
      generated: false,
      deferred: true,
      digest: "",
      patch: "",
    });
  });

  it("keeps the old name of renames and shows other states as modified", () => {
    expect(toListedPullFile({ filename: "b", previous_filename: "a", status: "renamed" })).toMatchObject({
      oldName: "a",
      newName: "b",
      status: "renamed",
    });
    expect(toListedPullFile({ filename: "c", status: "changed" }).status).toBe("modified");
    expect(toListedPullFile({ filename: "d", status: "copied" }).status).toBe("modified");
  });
});

describe("toListedCommitFile", () => {
  it("maps the states of the commit API and leaves the counts open", () => {
    expect(toListedCommitFile({ filename: "x", status: "removed" })).toMatchObject({
      status: "deleted",
      additions: null,
      deletions: null,
      deferred: true,
      digest: "",
    });
    expect(toListedCommitFile({ filename: "y", status: "added" }).status).toBe("added");
    expect(toListedCommitFile({ filename: "z", status: "modified" }).status).toBe("modified");
  });
});
