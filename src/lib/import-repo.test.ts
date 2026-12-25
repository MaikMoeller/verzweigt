import { describe, expect, it } from "vitest";
import { repoNameFrom } from "./import-repo.ts";

describe("repoNameFrom", () => {
  it("nimmt den letzten Teil der Adresse", () => {
    expect(repoNameFrom("https://codeberg.org/forgejo/forgejo.git")).toBe("forgejo");
    expect(repoNameFrom(" https://example.org/a/b.c/?x=1#y ")).toBe("b.c");
    expect(repoNameFrom("https://example.org/a/ä b")).toBe("--b");
    expect(repoNameFrom("")).toBe("");
  });
});
