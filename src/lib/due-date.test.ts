import { describe, expect, it } from "vitest";
import { dueFromApi, isDueDay, isOverdue, issueDueToApi } from "./due-date.ts";

describe("due date", () => {
  it("comes back as the same day from every time zone of the server", () => {
    expect(dueFromApi("2027-03-01T23:59:59Z")).toBe("2027-03-01");
    expect(dueFromApi("2027-03-02T12:59:59+13:00")).toBe("2027-03-01");
    expect(dueFromApi("2027-03-01T15:59:59-08:00")).toBe("2027-03-01");
  });

  it("set in Forgejo is the day of the server", () => {
    expect(dueFromApi("2027-03-01T23:59:59-05:00")).toBe("2027-03-01");
    expect(dueFromApi("2027-03-01T23:59:59+13:00")).toBe("2027-03-01");
  });

  it("is empty without a valid time", () => {
    expect(dueFromApi("")).toBe("");
    expect(dueFromApi("nonsense")).toBe("");
  });

  it("accepts only real days", () => {
    expect(isDueDay("2028-02-29")).toBe(true);
    expect(isDueDay("2027-02-30")).toBe(false);
    expect(isDueDay("2027-13-01")).toBe(false);
    expect(isDueDay("01.03.2027")).toBe(false);
  });

  it("of an issue is set as the end of the day and removed with its own field", () => {
    expect(issueDueToApi("2027-03-01")).toEqual({ due_date: "2027-03-01T23:59:59Z" });
    expect(issueDueToApi("")).toEqual({ unset_due_date: true });
  });

  it("is over only after the end of the day", () => {
    expect(isOverdue("2027-03-01T23:59:59Z", new Date("2027-03-01T12:00:00Z"))).toBe(false);
    expect(isOverdue("2027-03-01T23:59:59Z", new Date("2027-03-02T00:00:00Z"))).toBe(true);
  });
});
