import { describe, expect, it } from "vitest";
import { type CommitRef, mergedCommits } from "./merged-commits.ts";

const commit = (sha: string, message: string, ...parents: string[]): CommitRef => ({
  sha,
  message,
  parents,
  date: `date of ${message}`,
  committed: "2026-01-01T12:00:00Z",
});
const own = [commit("p3", "three", "p2"), commit("p2", "two", "p1"), commit("p1", "one", "base")];
const main = commit("main", "before", "older");

describe("mergedCommits", () => {
  it("nimmt bei Merge-Commit und Squash nur den einen", () => {
    expect(mergedCommits([commit("m", "Merge", "main", "p3"), main], own)).toEqual(["m"]);
    expect(mergedCommits([commit("s", "Title (#1)", "main"), main], own)).toEqual(["s"]);
  });

  it("nimmt bei Rebase alle des Pull Requests, auch wenn einer schon auf dem Ziel war", () => {
    const [r3, r2, r1] = [commit("r3", "three", "r2"), commit("r2", "two", "r1"), commit("r1", "one", "main")];
    expect(mergedCommits([r3, r2, r1, main], own)).toEqual(["r3", "r2", "r1"]);
    expect(mergedCommits([r3, commit("r1", "one", "main"), main], own)).toEqual(["r3"]);
    expect(mergedCommits([commit("r3", "three", "r1"), r1, main], own)).toEqual(["r3", "r1"]);
  });

  it("nimmt bei Rebase alle, auch wenn der letzte schon am Ziel war oder eine Vorlage seine Nachricht ersetzt", () => {
    const [r2, r1] = [commit("r2", "two", "r1"), commit("r1", "one", "main")];
    expect(mergedCommits([r2, r1, main], own)).toEqual(["r2", "r1"]);
    const templated = { ...commit("r3", "Title\n\nReviewed", "r2"), date: "date of three" };
    expect(mergedCommits([templated, r2, r1, main], own)).toEqual(["r3", "r2", "r1"]);
  });

  it("nimmt alle, wenn die Vorlage nur die Spitze neu schreibt und die unteren mit alter Zeit bleiben", () => {
    const tip = { ...commit("r3", "Title", "p2"), date: "date of three", committed: "2026-01-01T13:00:00Z" };
    expect(mergedCommits([tip, ...own.slice(1), main], own)).toEqual(["r3", "p2", "p1"]);
  });

  it("nimmt bei Rebase nicht mit, was vorher auf anderem Weg ans Ziel kam", () => {
    const earlier = { ...commit("r1", "one", "main"), committed: "2026-01-01T11:59:00Z" };
    expect(mergedCommits([commit("r3", "three", "r2"), commit("r2", "two", "r1"), earlier, main], own)).toEqual([
      "r3",
      "r2",
    ]);
  });

  it("nimmt bei Fast-forward dieselben Commits und gibt bei einem Merge darunter auf", () => {
    expect(mergedCommits([...own, main], own)).toEqual(["p3", "p2", "p1"]);
    const merged = [commit("p2", "Merge main", "p1", "main"), commit("p1", "one", "base")];
    expect(mergedCommits([...merged, main], merged)).toBeNull();
    expect(mergedCommits([], own)).toBeNull();
  });
});
