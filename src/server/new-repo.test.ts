import { describe, expect, it } from "vitest";
import { newRepoFailure, toCreateRepoOption } from "./new-repo.ts";

const message = (text: string) => JSON.stringify({ message: text });

describe("newRepoFailure", () => {
  it("nennt den Grund zu den Antworten von Forgejo", () => {
    expect(newRepoFailure(409, message("The repository with the same name already exists."))).toBe("name_taken");
    expect(newRepoFailure(422, message("name is reserved [name: ..]"))).toBe("name_invalid");
    expect(newRepoFailure(422, message("[Name]: AlphaDashDot"))).toBe("name_invalid");
    expect(newRepoFailure(403, message("Given user is not allowed to create repository in organization."))).toBe(
      "forbidden",
    );
    expect(newRepoFailure(422, message("You have already reached your limit of 0 repositories."))).toBe("limit");
    expect(newRepoFailure(500, message(""))).toBe("unknown");
  });
});

describe("toCreateRepoOption", () => {
  const input = {
    owner: "acme",
    name: "new",
    description: "Text",
    private: true,
    init: true,
    license: "MIT",
    gitignore: "",
  };

  it("schickt Lizenz und .gitignore nur mit einem ersten Commit", () => {
    expect(toCreateRepoOption(input)).toEqual({
      name: "new",
      description: "Text",
      private: true,
      auto_init: true,
      readme: "Default",
      license: "MIT",
    });
    expect(toCreateRepoOption({ ...input, init: false })).toEqual({ name: "new", description: "Text", private: true });
  });
});
