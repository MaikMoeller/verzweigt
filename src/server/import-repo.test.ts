import { describe, expect, it } from "vitest";
import { importSchema } from "../lib/schemas/import-repo.ts";
import { importFailure } from "./import-repo.ts";

const reason = (message: string, status = 422) => importFailure(status, JSON.stringify({ message }));

describe("importFailure", () => {
  it("ordnet die Meldungen von Forgejo einem Grund zu", () => {
    expect(reason("Authentication failed: Clone: exit status 128 - fatal: could not read Username")).toBe("sign_in");
    expect(reason("Migration failed: Clone: exit status 128 - fatal: unable to access 'http://x/'")).toBe("clone");
    expect(reason("You can not import from disallowed hosts.")).toBe("address_blocked");
    expect(reason("You are not allowed to import local repositories.")).toBe("address_blocked");
    expect(reason("migration/cloning from 'localhost' is not allowed: the provided url protocol is not allowed")).toBe(
      "address_blocked",
    );
    expect(reason("You have already reached your limit of 0 repositories.")).toBe("limit");
    expect(reason("The repository with the same name already exists.", 409)).toBe("name_taken");
    expect(reason("name is reserved [name: ..]")).toBe("name_invalid");
  });
});

describe("importSchema", () => {
  const base = { user: "", password: "", owner: "a", name: "b", description: "", private: false, mirror: false };
  const isValid = (address: string) => importSchema.safeParse({ ...base, address }).success;

  it("nimmt nur http und https ohne Zugangsdaten und wirft bei ungültigen Adressen nicht", () => {
    expect(isValid("https://example.com/a/b.git")).toBe(true);
    for (const address of ["", "abc", "http://", "https://exa mple/x", "ssh://x/y", "https://a:b@example.com/x"])
      expect(isValid(address)).toBe(false);
  });
});
