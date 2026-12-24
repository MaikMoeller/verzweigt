import { describe, expect, it } from "vitest";
import { revertBranch, revertFailure, revertTitle } from "./revert.ts";

const reason = (status: number, message: string) => revertFailure(status, JSON.stringify({ message }));

describe("revertFailure", () => {
  it("erkennt den Grund an Status und Meldung", () => {
    expect(reason(500, "Error: Stdout: \nStderr: Applied patch to 'a' with conflicts.")).toBe("conflict");
    expect(reason(500, "")).toBe("conflict");
    expect(reason(422, "branch already exists [name: revert-1]")).toBe("exists");
    expect(reason(404, "branch does not exist [name: nope]")).toBe("base_missing");
    expect(reason(403, "")).toBe("forbidden");
    expect(reason(502, "")).toBe("unknown");
  });
});

describe("revertTitle", () => {
  it("setzt den Titel in Anführungszeichen und bleibt unter 255 Zeichen", () => {
    expect(revertTitle("Add notes")).toBe('Revert "Add notes"');
    expect(revertTitle("x".repeat(255))).toHaveLength(255);
    expect(revertTitle("x".repeat(255))).toMatch(/x…"$/);
  });
});

it("revertBranch weicht nach dem ersten Versuch aus", () => {
  expect([1, 2].map((attempt) => revertBranch(7, attempt))).toEqual(["revert-7", "revert-7-2"]);
});
