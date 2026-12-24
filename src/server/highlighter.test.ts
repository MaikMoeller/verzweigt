import { bundledLanguagesInfo } from "shiki";
import { describe, expect, it } from "vitest";
import { MAX_ACTIVE, MAX_LANGUAGES, THEMES, withHighlighter } from "./highlighter.ts";

const tokens = (lang: string, code: string) =>
  withHighlighter(lang, async (shiki) => shiki.codeToTokens(code, { lang: lang as never, themes: THEMES }).tokens);

describe("withHighlighter", () => {
  it("behält nicht jede Sprache, die einmal vorkam", async () => {
    const seen: Set<unknown> = new Set();
    for (const { id } of bundledLanguagesInfo.slice(0, 90))
      await withHighlighter(id, async (shiki) => {
        seen.add(shiki);
      });
    const loaded = await withHighlighter("json", async (shiki) => new Set(shiki.getLoadedLanguages()).size);
    expect(seen.size).toBeGreaterThan(1);
    // Die letzte Sprache darf mit ihren eingebetteten darüber hinausgehen
    expect(loaded).toBeLessThan(MAX_LANGUAGES * 2);
  });

  it("gibt einen Highlighter erst frei, wenn ihn niemand mehr benutzt", async () => {
    const gate = Promise.withResolvers<void>();
    const old: { shiki?: { getLoadedLanguages: () => string[] } } = {};
    const slow = withHighlighter("typescript", async (shiki) => {
      old.shiki = shiki;
      await gate.promise;
      return shiki.codeToTokens("const a = 1;", { lang: "typescript", themes: THEMES }).tokens;
    });
    for (const { id } of bundledLanguagesInfo.slice(90, 180)) await tokens(id, "x");
    gate.resolve();
    expect((await slow)?.[0]?.length).toBeGreaterThan(1);
    expect(() => old.shiki?.getLoadedLanguages()).toThrow();
  });

  it("färbt gleichzeitig in vielen Sprachen", async () => {
    const languages = bundledLanguagesInfo.slice(0, 80).map(({ id }) => id);
    const all = await Promise.all(languages.map((id) => tokens(id, "x")));
    expect(all.every((lines) => lines?.length === 1)).toBe(true);
  }, 20_000);

  it("hält die Grenze auch bei gleichzeitigen Anfragen", async () => {
    const running = { now: 0, most: 0 };
    const sizes = await Promise.all(
      bundledLanguagesInfo.map(({ id }) =>
        withHighlighter(id, async (shiki) => {
          running.now += 1;
          running.most = Math.max(running.most, running.now);
          await new Promise((resolve) => setTimeout(resolve, 5));
          running.now -= 1;
          return new Set(shiki.getLoadedLanguages()).size;
        }),
      ),
    );
    expect(running.most).toBe(MAX_ACTIVE);
    // Manche Sprache bringt über 50 Namen mit; ohne Grenze wären es über 300
    expect(Math.max(...sizes.map(Number))).toBeLessThan(150);
  }, 20_000);

  it("gibt den Platz nach einem Fehler weiter", async () => {
    const failing = Array.from({ length: MAX_ACTIVE * 2 }, () =>
      withHighlighter("json", () => Promise.reject(new Error("kaputt"))),
    );
    expect((await Promise.allSettled(failing)).every((result) => result.status === "rejected")).toBe(true);
    expect(await tokens("json", "{}")).toHaveLength(1);
  });
});
