import { describe, expect, it } from "vitest";
import { mentionAt } from "./mention-token.ts";

const at = (text: string) => mentionAt(text, text.length);

describe("mentionAt", () => {
  it("erkennt Personen und Issues am Wortanfang", () => {
    expect(at("@")).toEqual({ kind: "person", query: "", start: 0 });
    expect(at("Danke (@al")).toEqual({ kind: "person", query: "al", start: 7 });
    expect(at("a\nsiehe #12")).toEqual({ kind: "issue", query: "12", start: 8 });
    expect(at("#Über")).toEqual({ kind: "issue", query: "Über", start: 0 });
  });

  it("schweigt mitten im Wort, nach einem Leerzeichen und bei Überschriften", () => {
    for (const text of ["mail@example", "a#1", "@alice ", "# Titel", "##", "https://x.y/#top"])
      expect(at(text)).toBeNull();
    expect(mentionAt("@alice", 3)).toBeNull();
    expect(mentionAt("@al, hi", 3)).toMatchObject({ query: "al" });
  });

  it("schweigt in Code", () => {
    for (const text of [
      "`@al",
      "```\n@al",
      "~~~ts\n```\n@al",
      "    @al",
      "\t#1",
      "> ```\n> @al",
      "- ```\n  @al",
      "1. ```sh\n   #1",
    ])
      expect(at(text)).toBeNull();
    for (const text of ["`x` @al", "```\ncode\n```\n@al", "```foo``` x\n\n@al", "- a\n    - @al", "Text\n    @al"])
      expect(at(text)).toMatchObject({ query: "al" });
  });
});
