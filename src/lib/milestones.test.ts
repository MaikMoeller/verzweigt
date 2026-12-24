import { describe, expect, it } from "vitest";
import { dueFromApi, dueToApi, isDueDay, NO_DUE_DATE } from "./milestones.ts";

describe("due date of a milestone", () => {
  it("is the end of the day in UTC and comes back as the same day", () => {
    expect(dueToApi("2027-03-01")).toBe("2027-03-01T23:59:59Z");
    expect(dueFromApi("2027-03-01T23:59:59Z")).toBe("2027-03-01");
    // Forgejo antwortet in der Zeitzone des Servers
    expect(dueFromApi("2027-03-02T00:59:59+01:00")).toBe("2027-03-01");
  });

  it("removes the due date with Forgejo's placeholder", () => {
    expect(dueToApi("")).toBe(NO_DUE_DATE);
    expect(dueFromApi("")).toBe("");
    expect(dueFromApi("nonsense")).toBe("");
  });

  it("accepts only real days", () => {
    expect(isDueDay("2028-02-29")).toBe(true);
    expect(isDueDay("2027-02-30")).toBe(false);
    expect(isDueDay("2027-13-01")).toBe(false);
    expect(isDueDay("01.03.2027")).toBe(false);
  });
});
