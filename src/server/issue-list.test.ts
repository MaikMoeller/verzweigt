import { describe, expect, it } from "vitest";
import { toIssueQuery } from "./issue-list.ts";

const EMPTY = { type: "issues", q: "", labels: [], author: "", assignee: "", sort: "" } as const;

describe("toIssueQuery", () => {
  it("lässt leere Filter weg", () => {
    const query = toIssueQuery({ ...EMPTY, labels: [] }, undefined);
    expect(Object.entries(query).filter(([, value]) => value !== undefined)).toEqual([["type", "issues"]]);
  });

  it("übersetzt Personen und Sortierung in die Namen der API", () => {
    const query = toIssueQuery({ ...EMPTY, labels: ["bug"], author: "alice", assignee: "bob", sort: "oldest" }, "v1.0");
    expect(query).toMatchObject({ labels: "bug", milestones: "v1.0", created_by: "alice", assigned_by: "bob" });
    expect(query.sort).toBe("oldest");
  });
});
