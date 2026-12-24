import { describe, expect, it } from "vitest";
import { appendQuote } from "./comments.ts";

describe("appendQuote", () => {
  it("zitiert jede Zeile und lässt darunter Platz", () => {
    expect(appendQuote("", "Eins\r\n\n> Zwei\n")).toBe("> Eins\n>\n> > Zwei\n\n");
  });

  it("behält, was schon im Entwurf steht", () => {
    expect(appendQuote("Hallo\n", "Eins")).toBe("Hallo\n\n> Eins\n\n");
  });
});
