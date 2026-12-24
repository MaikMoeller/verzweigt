import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Der Browser lädt jede Datei in src/server/fns mit. Aus ihr verschwinden dort nur Schemas, die nicht exportiert sind;
 * ein exportiertes zöge Zod in das Startpaket jeder Seite. Geteilte Schemas gehören nach src/lib/schemas.
 */
describe("Server-Funktionen", () => {
  it("exportieren keine Schemas", () => {
    const folder = new URL("./fns/", import.meta.url);
    const exporting = readdirSync(folder).filter((file) =>
      /^export const \w+ = (z\b|\w+[sS]chema\b)/m.test(readFileSync(new URL(file, folder), "utf8")),
    );
    expect(exporting).toEqual([]);
  });
});
