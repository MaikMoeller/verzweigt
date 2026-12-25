import { describe, expect, it } from "vitest";
import { loadRefNames, REF_LIMIT } from "./ref-list.ts";

const pagesOf = (total: number, size: number) => async (page: number) => ({
  ok: true as const,
  total,
  data: Array.from({ length: Math.max(0, Math.min(size, total - (page - 1) * size)) }, (_, index) => ({
    name: `b${(page - 1) * size + index}`,
  })),
});

describe("loadRefNames", () => {
  it("lädt alle Seiten, auch wenn Forgejo kleinere liefert als verlangt", async () => {
    const { names, more } = await loadRefNames(pagesOf(120, 50));
    expect(names).toHaveLength(120);
    expect(names[119]).toBe("b119");
    expect(more).toBe(false);
  });

  it("hört bei der Grenze auf und sagt es", async () => {
    const { names, more } = await loadRefNames(pagesOf(REF_LIMIT + 1, 100));
    expect(names).toHaveLength(REF_LIMIT);
    expect(more).toBe(true);
  });

  it("zeigt nie mehr als die Grenze, auch wenn die letzte Seite darüber hinausgeht", async () => {
    expect((await loadRefNames(pagesOf(1100, 30))).names).toHaveLength(REF_LIMIT);
  });

  it("begrenzt die Zahl der Anfragen bei sehr kleinen Seiten", async () => {
    const asked: number[] = [];
    const pages = pagesOf(REF_LIMIT, 1);
    const { names, more } = await loadRefNames((page) => {
      asked.push(page);
      return pages(page);
    });
    expect(asked).toHaveLength(40);
    expect(names).toHaveLength(40);
    expect(more).toBe(true);
  });

  it("fragt ohne Einträge nur einmal", async () => {
    expect(await loadRefNames(pagesOf(0, 100))).toEqual({ names: [], more: false });
  });

  it("meldet Fehlendes, wenn eine spätere Seite scheitert", async () => {
    const pages = pagesOf(120, 50);
    const { names, more } = await loadRefNames(async (page) =>
      page === 2 ? { ok: false, error: "unavailable" } : pages(page),
    );
    expect(names).toHaveLength(70);
    expect(more).toBe(true);
  });
});
