import { describe, expect, it } from "vitest";
import { exclusiveScope, issueKeys, labelKeys, normalizeColor } from "./labels.ts";

describe("normalizeColor", () => {
  it("accepts three or six digits with or without #", () => {
    expect(normalizeColor(" #207DE5 ")).toBe("#207de5");
    expect(normalizeColor("abc")).toBe("#aabbcc");
  });

  it("rejects everything else", () => {
    for (const value of ["", "#", "#12", "#12345", "red", "#gggggg", "##aabbcc"])
      expect(normalizeColor(value)).toBeNull();
  });
});

describe("exclusiveScope", () => {
  it("is the name up to the last slash", () => {
    expect(exclusiveScope("priority/high", true)).toBe("priority");
    expect(exclusiveScope("a/b/c", true)).toBe("a/b");
  });

  it("is empty without a scope or when not exclusive", () => {
    expect(exclusiveScope("priority/high", false)).toBe("");
    expect(exclusiveScope("plain", true)).toBe("");
    expect(exclusiveScope("/high", true)).toBe("");
    expect(exclusiveScope("priority/", true)).toBe("");
  });
});

describe("keys to reload", () => {
  it("limits a repository's labels to its issues and pull requests", () => {
    expect(labelKeys({ kind: "repo", owner: "acme", repo: "app" })).toEqual([
      ["labels", "acme", "app"],
      ["issues", "acme", "app"],
      ["issue", "acme", "app"],
      ["pull-list", "acme", "app"],
      ["pull", "acme", "app"],
      ["my-issues"],
    ]);
  });

  it("reloads every repository for an organization's labels", () => {
    expect(labelKeys({ kind: "org", org: "acme" })).toEqual([["org-settings", "acme", "labels"], ...issueKeys()]);
    expect(issueKeys()).toContainEqual(["issues"]);
  });
});
