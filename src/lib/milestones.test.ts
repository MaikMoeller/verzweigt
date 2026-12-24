import { describe, expect, it } from "vitest";
import { dueToApi, NO_DUE_DATE } from "./milestones.ts";

describe("due date of a milestone", () => {
  it("is the end of the day in UTC", () => {
    expect(dueToApi("2027-03-01")).toBe("2027-03-01T23:59:59Z");
  });

  it("removes the due date with Forgejo's placeholder", () => {
    expect(dueToApi("")).toBe(NO_DUE_DATE);
  });
});
