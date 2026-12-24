import { describe, expect, it } from "vitest";
import { forgejoUrl, rewriteForgejoLink } from "./forgejo-links.ts";

const F = "https://git.example.org";

describe("forgejoUrl", () => {
  it("maps a pull request and a run with its job", () => {
    expect(forgejoUrl(F, { kind: "pull", owner: "acme", repo: "app", number: 7 })).toBe(`${F}/acme/app/pulls/7`);
    expect(forgejoUrl(F, { kind: "action-run", owner: "acme", repo: "app", number: 12 })).toBe(
      `${F}/acme/app/actions/runs/12`,
    );
    expect(forgejoUrl(F, { kind: "action-run", owner: "acme", repo: "app", number: 12, job: 0 })).toBe(
      `${F}/acme/app/actions/runs/12/jobs/0`,
    );
  });
});

describe("forgejoUrl for settings", () => {
  it("maps the settings and their sections", () => {
    expect(forgejoUrl(F, { kind: "settings", owner: "acme", repo: "app", section: "" })).toBe(`${F}/acme/app/settings`);
    expect(forgejoUrl(F, { kind: "settings", owner: "acme", repo: "app", section: "collaboration" })).toBe(
      `${F}/acme/app/settings/collaboration`,
    );
    expect(forgejoUrl(F, { kind: "settings", owner: "acme", repo: "app", section: "branches" })).toBe(
      `${F}/acme/app/settings/branches`,
    );
  });

  it("maps the settings of an organization and of the signed-in person", () => {
    expect(forgejoUrl(F, { kind: "org-settings", org: "acme", section: "actions" })).toBe(
      `${F}/org/acme/settings/actions`,
    );
    expect(forgejoUrl(F, { kind: "user-settings", section: "actions" })).toBe(`${F}/user/settings/actions`);
    expect(forgejoUrl(F, { kind: "user-settings", section: "" })).toBe(`${F}/user/settings`);
  });
});

describe("rewriteForgejoLink", () => {
  it("points attachments with and without a repository at the same address", () => {
    const path = "/attachments/2e434ee2-6eb6-4a9a-9189-5dbc47f24004";
    expect(rewriteForgejoLink(`${F}/acme/app${path}`, F, "image")).toEqual({ href: path, internal: true });
    expect(rewriteForgejoLink(`${F}${path}`, F)).toEqual({ href: path, internal: true });
    expect(rewriteForgejoLink(path, F).href).toBe(path);
    expect(rewriteForgejoLink(`https://example.org${path}`, F).internal).toBe(false);
  });

  it("points files, folders and images at Verzweigt", () => {
    expect(rewriteForgejoLink("/acme/app/src/branch/main/docs/guide.md#setup", F)).toEqual({
      href: "/acme/app/blob/main/docs/guide.md#setup",
      internal: true,
    });
    expect(rewriteForgejoLink(`${F}/acme/app/media/branch/main/logo.png`, F)).toEqual({
      href: "/acme/app/raw/main/logo.png",
      internal: true,
    });
    expect(rewriteForgejoLink(`${F}/acme/app/src/branch/main/logo.png`, F, "image").href).toBe(
      "/acme/app/raw/main/logo.png",
    );
    expect(rewriteForgejoLink("/acme/app/raw/tag/v1/a.txt", F).href).toBe("/acme/app/raw/v1/a.txt");
    expect(rewriteForgejoLink("/acme/app/commit/abc1234", F).href).toBe("/acme/app/commit/abc1234");
  });

  it("points issues, pull requests and single comments at Verzweigt, other anchors at Forgejo", () => {
    expect(rewriteForgejoLink(`${F}/acme/app/issues/3`, F)).toEqual({ href: "/acme/app/issues/3", internal: true });
    expect(rewriteForgejoLink("/acme/app/pulls/3", F)).toEqual({ href: "/acme/app/pulls/3", internal: true });
    const comment = "/acme/app/issues/3#issuecomment-7";
    expect(rewriteForgejoLink(comment, F)).toEqual({ href: comment, internal: true });
    expect(rewriteForgejoLink("/acme/app/issues/3#issue-7", F).internal).toBe(false);
  });

  it("keeps what Verzweigt cannot show at Forgejo", () => {
    expect(rewriteForgejoLink("/acme/app/issues/new", F).internal).toBe(false);
    expect(rewriteForgejoLink("/acme/app/pulls/3.diff", F).internal).toBe(false);
    expect(rewriteForgejoLink("/acme", F)).toEqual({ href: `${F}/acme`, internal: false });
  });

  it("leaves external links and anchors alone", () => {
    expect(rewriteForgejoLink("https://example.com/x", F)).toEqual({ href: "https://example.com/x", internal: false });
    expect(rewriteForgejoLink("//evil.example/x", F).internal).toBe(false);
    expect(rewriteForgejoLink("#user-content-setup", F)).toEqual({ href: "#user-content-setup", internal: true });
  });
});
