import { describe, expect, it } from "vitest";
import { parseIssueRef, sameIssue } from "./issue-ref.ts";

const home = { owner: "acme", repo: "app" };

describe("parseIssueRef", () => {
  it("nimmt die Nummer im eigenen Repo", () => {
    expect(parseIssueRef("12", home)).toEqual({ ...home, number: 12 });
    expect(parseIssueRef(" #12 ", home)).toEqual({ ...home, number: 12 });
  });

  it("nimmt ein anderes Repo als Kurzform und als Adresse", () => {
    const other = { owner: "a.b", repo: "lib_x", number: 3 };
    expect(parseIssueRef("a.b/lib_x#3", home)).toEqual(other);
    const bases = ["https://verzweigt.example.org", "https://example.org/git"];
    expect(parseIssueRef("https://verzweigt.example.org/a.b/lib_x/issues/3", home, bases)).toEqual(other);
    expect(parseIssueRef("https://example.org/git/a.b/lib_x/pulls/3/files#x", home, bases)).toEqual(other);
  });

  it("nimmt Forgejo auch unter einem Pfad derselben Adresse", () => {
    const bases = ["https://example.org", "https://example.org/git"];
    expect(parseIssueRef("https://example.org/git/a/b/issues/3", home, bases)).toEqual({
      owner: "a",
      repo: "b",
      number: 3,
    });
  });

  it("lehnt Adressen anderer Instanzen ab", () => {
    expect(parseIssueRef("https://github.com/acme/app/issues/3", home, ["https://example.org"])).toBeNull();
    expect(parseIssueRef("https://example.org.evil/acme/app/issues/3", home, ["https://example.org"])).toBeNull();
  });

  it("lehnt alles andere ab", () => {
    for (const text of ["", "#0", "abc", "app#3", "acme/app", "acme/app#", "https://example.org/acme/app/src/3", "1 2"])
      expect(parseIssueRef(text, home)).toBeNull();
  });
});

describe("sameIssue", () => {
  it("vergleicht ohne Groß- und Kleinschreibung", () => {
    expect(sameIssue({ ...home, number: 1 }, { owner: "Acme", repo: "APP", number: 1 })).toBe(true);
    expect(sameIssue({ ...home, number: 1 }, { ...home, number: 2 })).toBe(false);
  });
});
