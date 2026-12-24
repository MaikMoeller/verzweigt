import { describe, expect, it } from "vitest";
import { toDependencies } from "./dependencies.ts";

const list = (...numbers: number[]) => ({
  ok: true as const,
  data: numbers.map((number) => ({ number, repository: { owner: "acme", name: "app" } })),
});

describe("toDependencies", () => {
  it("nimmt beide Richtungen", () => {
    const found = toDependencies(list(2, 3), list(4));
    expect(found?.blockedBy.map((issue) => issue.number)).toEqual([2, 3]);
    expect(found?.blocks.map((issue) => issue.number)).toEqual([4]);
  });

  it("zählt, was die Person nicht lesen darf, statt es zu zeigen", () => {
    const secret = { ok: true as const, data: [{ number: 0, title: "HIDDEN" }] };
    expect(toDependencies(secret, list(4))).toMatchObject({ blockedBy: [], hidden: 1 });
  });

  it("ist null, wenn das Repo keine Abhängigkeiten nutzt", () => {
    expect(toDependencies({ ok: false, error: "not_found" }, list())).toBeNull();
  });
});
