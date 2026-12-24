import { describe, expect, it } from "vitest";
import { countByLabel } from "./label-counts.ts";

describe("countByLabel", () => {
  it("counts the issues of each label", () => {
    const bug = { id: 1 };
    const docs = { id: 2 };
    expect(countByLabel([{ labels: [bug, docs] }, { labels: [bug] }, { labels: [] }, {}])).toEqual({ 1: 2, 2: 1 });
  });

  it("is empty without issues", () => {
    expect(countByLabel([])).toEqual({});
  });
});
