import { describe, expect, it } from "vitest";
import { labelsBase, pickableLabels, toLabelOption, toManagedLabel } from "./labels.ts";

describe("labels", () => {
  it("builds the path for a repository and an organization", () => {
    expect(labelsBase({ kind: "repo", owner: "acme", repo: "app" })).toBe("/repos/acme/app/labels");
    expect(labelsBase({ kind: "org", org: "acme" })).toBe("/orgs/acme/labels");
  });

  it("always sends is_archived, because Forgejo unarchives a label without it", () => {
    const label = toManagedLabel({ id: 5, name: "kind/bug", color: "ff0000", exclusive: true, is_archived: true });
    expect(label).toEqual({
      id: 5,
      name: "kind/bug",
      color: "ff0000",
      description: "",
      exclusive: true,
      archived: true,
    });
    expect(toLabelOption({ ...label, color: "#ff0000" })).toEqual({
      name: "kind/bug",
      color: "#ff0000",
      description: "",
      exclusive: true,
      is_archived: true,
    });
  });

  it("offers archived labels only while they are on the issue", () => {
    const labels = [
      toManagedLabel({ id: 1, name: "bug" }),
      toManagedLabel({ id: 2, name: "old", is_archived: true }),
      toManagedLabel({ id: 3, name: "older", is_archived: true }),
    ];
    expect(pickableLabels(labels, [3]).map((label) => label.name)).toEqual(["bug", "older"]);
  });
});
