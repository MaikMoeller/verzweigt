import { describe, expect, it } from "vitest";
import { ISSUE_SEARCH_DEFAULTS, issueSearchSchema, toIssueFilters } from "./issue-search.ts";

describe("issueSearchSchema", () => {
  it("füllt leere Suchparameter mit den Vorgaben", () => {
    expect(issueSearchSchema.parse({})).toEqual(ISSUE_SEARCH_DEFAULTS);
  });

  it("übergeht eine unbekannte Sortierung aus der URL", () => {
    expect(issueSearchSchema.parse({ sort: "quatsch" }).sort).toBe("");
    expect(issueSearchSchema.parse({ sort: "mostcomment" }).sort).toBe("mostcomment");
  });

  it("übergeht zu lange Namen aus der URL", () => {
    expect(issueSearchSchema.parse({ author: "a".repeat(101) }).author).toBe("");
  });

  it("gibt Personen und Sortierung an die Liste weiter", () => {
    const search = issueSearchSchema.parse({ author: "alice", assignee: "bob", sort: "oldest" });
    expect(toIssueFilters(search, "pulls")).toMatchObject({
      type: "pulls",
      author: "alice",
      assignee: "bob",
      sort: "oldest",
    });
  });
});
