import { describe, expect, it } from "vitest";
import {
  flag,
  oneOf,
  optionalFlag,
  optionalOneOf,
  optionalText,
  optionalWhole,
  pageNumber,
  searchParams,
  text,
} from "./search-params.ts";

describe("Suchparameter", () => {
  it("nimmt Gültiges und macht aus allem anderen den Ausgangswert", () => {
    const cases: [read: (value: unknown) => unknown, valid: unknown, invalid: unknown[], fallback: unknown][] = [
      [text(3), "abc", ["abcd", 1, null, ["a"]], ""],
      [optionalText({ min: 1, max: 3 }), "abc", ["", "abcd", 1], undefined],
      [oneOf(["open", "closed"], "open"), "closed", ["other", "toString", 0], "open"],
      [optionalOneOf(["a"]), "a", ["b", null], undefined],
      [pageNumber, 7, [0, -1, 1.5, "2", Number.NaN, Number.POSITIVE_INFINITY, 2 ** 60], 1],
      [optionalWhole(0), 0, [-1, 0.5, "0"], undefined],
      [flag, true, ["true", 1, null], false],
      [optionalFlag, false, ["false", 0], undefined],
    ];
    for (const [read, valid, invalid, fallback] of cases) {
      expect(read(valid)).toBe(valid);
      for (const value of [...invalid, undefined]) expect(read(value)).toBe(fallback);
    }
  });

  it("liest jedes Feld für sich und lässt Unbekanntes weg", () => {
    const read = searchParams({ q: text(), page: pageNumber });
    expect(read({ q: "x", page: "quatsch", extra: 1 } as never)).toEqual({ q: "x", page: 1 });
  });
});
