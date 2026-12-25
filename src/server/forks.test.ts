import { describe, expect, it } from "vitest";
import { forkFailure, syncFailure } from "./forks.ts";

const body = (message: string) => JSON.stringify({ message, url: "http://localhost:3001/api/swagger" });

describe("forkFailure", () => {
  // Antworten von Forgejo 17.0.5; das Limit aus ErrReachLimitOfRepo (models/repo/update.go)
  it.each([
    [
      409,
      "repository is already forked by user [uname: bob, repo path: alice/src, fork path: bob/src]",
      "already_forked",
    ],
    [409, "repository already exists [uname: bob, name: src]", "name_taken"],
    [409, "user has reached maximum limit of repositories [limit: 3]", "limit_reached"],
    [403, "User is not allowed to create repos in Organisation 'acme'", "forbidden"],
    [401, "token is required", "forbidden"],
    [413, "quota exceeded", "quota"],
    [422, "org does not exist [id: 0, name: acme]", "not_found"],
    [404, "The target couldn't be found.", "not_found"],
    [500, "", "unknown"],
  ])("%i „%s“ ist %s", (status, message, reason) => {
    expect(forkFailure(status, body(message))).toBe(reason);
  });
});

describe("syncFailure", () => {
  it.each([
    [400, "not_possible"],
    [401, "forbidden"],
    [403, "forbidden"],
    [404, "not_found"],
    // Umbenanntes Repo: RedirectToRepo in services/context/repo.go
    [301, "not_found"],
    [423, "archived"],
    [500, "unknown"],
  ])("%i ist %s", (status, reason) => {
    expect(syncFailure(status)).toBe(reason);
  });
});
