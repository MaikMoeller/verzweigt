import { describe, expect, test } from "vitest";
import { ERROR_PREFIX, errorCodeOf, errorFromStatus } from "./errors.ts";

describe("errorFromStatus", () => {
  test("ordnet die Status den Fällen zu", () => {
    expect(errorFromStatus(404)).toBe("not_found");
    expect(errorFromStatus(403)).toBe("forbidden");
    expect(errorFromStatus(429)).toBe("rate_limited");
    expect(errorFromStatus(502)).toBe("unavailable");
  });
});

test("412 heißt nur mit dieser Meldung offene Abhängigkeiten", () => {
  const blocked = "cannot close this issue because it still has open dependencies";
  expect(errorFromStatus(412, blocked)).toBe("open_dependencies");
  expect(errorFromStatus(412, "cannot change state of this pull request, it was already merged")).toBe("unavailable");
});

describe("errorCodeOf", () => {
  test("liest den Code aus der Meldung", () => {
    expect(errorCodeOf(new Error(`${ERROR_PREFIX}rate_limited`))).toBe("rate_limited");
    expect(errorCodeOf(new Error(`${ERROR_PREFIX}other`))).toBeUndefined();
    expect(errorCodeOf("boom")).toBeUndefined();
  });
});
