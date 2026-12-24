import { describe, expect, it } from "vitest";
import { ISSUE_SEARCH_DEFAULTS, issueSearchSchema, toIssueFilters } from "./issue-search.ts";

/** Wie aus der URL: ohne Gewähr für Typen */
const read = (search: object) => issueSearchSchema(search as never);

describe("issueSearchSchema", () => {
  it("füllt leere Suchparameter mit den Vorgaben", () => {
    expect(read({})).toEqual(ISSUE_SEARCH_DEFAULTS);
  });

  it("übergeht eine unbekannte Sortierung aus der URL", () => {
    expect(read({ sort: "quatsch" }).sort).toBe("");
    expect(read({ sort: "mostcomment" }).sort).toBe("mostcomment");
  });

  it("übergeht zu lange Namen aus der URL", () => {
    expect(read({ author: "a".repeat(101) }).author).toBe("");
  });

  it("gibt Personen und Sortierung an die Liste weiter", () => {
    const search = read({ author: "alice", assignee: "bob", sort: "oldest" });
    expect(toIssueFilters(search, "pulls")).toMatchObject({
      type: "pulls",
      author: "alice",
      assignee: "bob",
      sort: "oldest",
    });
  });
});
