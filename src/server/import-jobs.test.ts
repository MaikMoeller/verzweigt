import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createJobs } from "./import-jobs.ts";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createJobs", () => {
  it("gibt ein schnelles Ergebnis gleich zurück", async () => {
    const jobs = createJobs<string>({ waitMs: 100, keepMs: 1000 });
    expect(await jobs.start("a", () => Promise.resolve("done"))).toBe("done");
  });

  it("meldet eine langsame Aufgabe als laufend und danach ihr Ergebnis, bis es verfällt", async () => {
    const jobs = createJobs<string>({ waitMs: 100, keepMs: 1000 });
    const work = Promise.withResolvers<string>();
    const started = jobs.start("a", () => work.promise);
    await vi.advanceTimersByTimeAsync(100);
    expect(await started).toBeNull();
    expect(jobs.find("a")).toBeNull();
    expect(jobs.find("b")).toBeUndefined();
    work.resolve("done");
    await vi.advanceTimersByTimeAsync(0);
    expect(jobs.find("a")).toBe("done");
    await vi.advanceTimersByTimeAsync(1000);
    expect(jobs.find("a")).toBeUndefined();
  });
});
