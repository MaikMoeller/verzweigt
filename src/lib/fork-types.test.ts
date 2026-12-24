import { describe, expect, it } from "vitest";
import { isReservedRepoName } from "./fork-types.ts";

describe("isReservedRepoName", () => {
  // reservedRepoNames und reservedRepoPatterns in models/repo/repo.go von Forgejo 17.0.5
  it.each([".", "..", "-", "a.git", "A.GIT", "docs.wiki", "news.rss", "news.atom"])("%s ist reserviert", (name) => {
    expect(isReservedRepoName(name)).toBe(true);
  });

  it.each(["a", "--", "git", "dotfiles.github", "wiki", ".git-hooks"])("%s ist erlaubt", (name) => {
    expect(isReservedRepoName(name)).toBe(false);
  });
});
