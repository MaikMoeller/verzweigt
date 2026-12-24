import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { SEED } from "./seed.ts";

/** Gemergte Pull Requests zurücknehmen, in einem eigenen Repo; verglichen wird der Baum vor dem Merge */

const admin = api();
const REPO = `revert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const PATH = `/repos/${SEED.org}/${REPO}`;
const base64 = (content: string | Uint8Array) => Buffer.from(content).toString("base64");
const BINARY = Uint8Array.from({ length: 512 }, (_, index) => index % 256);

type Change = { operation: "create" | "update" | "delete"; path: string; content?: string; from_path?: string };

/** Ein Commit mit mehreren Dateien; die nötigen SHAs holt er selbst */
async function commit(branch: string, changes: Change[], from?: string) {
  const files = await Promise.all(
    changes.map(async (change) => {
      if (change.operation === "create") return change;
      const path = change.from_path ?? change.path;
      return { ...change, sha: (await admin<{ sha: string }>("GET", `${PATH}/contents/${path}?ref=main`)).sha };
    }),
  );
  const target = from ? { branch: from, new_branch: branch } : { branch };
  await admin("POST", `${PATH}/contents`, { ...target, message: `Change ${changes[0]?.path}`, files });
}

/** Forgejo prüft neue Pull Requests im Hintergrund und lehnt den Merge solange ab */
const merge = (number: number, style: string) =>
  expect(async () => {
    await admin("POST", `${PATH}/pulls/${number}/merge`, { Do: style });
  }).toPass({ timeout: 20_000 });

async function mergedPull(title: string, branch: string, style: string): Promise<number> {
  const { number } = await admin<{ number: number }>("POST", `${PATH}/pulls`, { title, head: branch, base: "main" });
  await merge(number, style);
  return number;
}

const treeOf = async (ref: string) =>
  (await admin<{ tree: { path: string; sha: string; mode: string }[] }>("GET", `${PATH}/git/trees/${ref}?recursive=1`))
    .tree;

test.use({ storageState: ALICE_STATE });
test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await admin("POST", `/orgs/${SEED.org}/repos`, { name: REPO, auto_init: true, default_branch: "main" });
  await admin("PUT", `${PATH}/collaborators/${SEED.user}`, { permission: "write" });
  await commit("main", [
    { operation: "create", path: "text.txt", content: base64("one\ntwo\nthree\n") },
    { operation: "create", path: "old name.txt", content: base64("a\nb\nc\nd\ne\n") },
    { operation: "create", path: "data.bin", content: base64(BINARY) },
    { operation: "create", path: "gone.txt", content: base64("bye\n") },
    { operation: "create", path: "crlf.txt", content: base64("a\r\nb\r\n") },
    { operation: "create", path: "breaks.md", content: base64("line  \nbreak\n") },
  ]);
});

test.afterAll(() => admin("DELETE", PATH));

for (const style of ["merge", "squash", "rebase"])
  test(`a pull request merged with ${style} is reverted exactly by a new one`, async ({ page }) => {
    const before = await treeOf("main");
    const branch = `topic-${style}`;
    await commit(
      branch,
      [
        { operation: "update", path: "text.txt", content: base64("one\nTWO\nthree\nfour") },
        { operation: "update", path: "new name.txt", from_path: "old name.txt", content: base64("a\nb\nc\nd\nE\n") },
        { operation: "update", path: "data.bin", content: base64(BINARY.toReversed()) },
        { operation: "delete", path: "gone.txt" },
        { operation: "update", path: "crlf.txt", content: base64("a\r\nB\r\n") },
        { operation: "create", path: "added/ü.txt", content: base64("new\n") },
      ],
      "main",
    );
    const number = await mergedPull(`Change with ${style}`, branch, style);
    await page.goto(`/${SEED.org}/${REPO}/pulls/${number}`);
    await page.getByRole("button", { name: "Revert", exact: true }).click();
    await expect(page.getByRole("heading", { name: `Revert "Change with ${style}"` })).toBeVisible();
    await expect(page.getByRole("link", { name: `#${number}` })).toBeVisible();
    expect(await treeOf(`revert-${number}`)).toEqual(before);
    // main steht danach wieder am Anfang, für den nächsten Fall
    await merge(Number(new URL(page.url()).pathname.split("/").at(-1)), "merge");
  });

const revert = async (page: Page, number: number): Promise<number> => {
  await page.goto(`/${SEED.org}/${REPO}/pulls/${number}`);
  await page.getByRole("button", { name: "Revert", exact: true }).click();
  await expect(page).not.toHaveURL(new RegExp(`/pulls/${number}$`));
  return Number(new URL(page.url()).pathname.split("/").at(-1));
};

for (const style of ["squash", "merge", "rebase"])
  test(`reverting a stacked pull request (${style}) keeps what was on the target before`, async ({ page }) => {
    const one = `one-${style}`;
    const two = `two-${style}`;
    await commit(one, [{ operation: "create", path: `${one}.txt`, content: base64("one\n") }], "main");
    await commit(two, [{ operation: "create", path: `${two}.txt`, content: base64("two\n") }], one);
    // Zwei Commits an derselben Datei: Beim Rebase kommen sie einzeln an
    const { sha } = await admin<{ sha: string }>("GET", `${PATH}/contents/${two}.txt?ref=${two}`);
    await admin("PUT", `${PATH}/contents/${two}.txt`, {
      branch: two,
      sha,
      content: base64("two\nmore\n"),
      message: "More",
    });
    await mergedPull(`One ${style}`, one, "squash");
    const before = await treeOf("main");
    const number = await mergedPull(`Two ${style}`, two, style);
    await revert(page, number);
    expect(await treeOf(`revert-${number}`)).toEqual(before);
  });

test("reverting the upper of two stacked pull requests, both merged by rebase, keeps the lower one", async ({
  page,
}) => {
  await commit("low", [{ operation: "create", path: "low.txt", content: base64("low\n") }], "main");
  await commit("high", [{ operation: "create", path: "high.txt", content: base64("high\n") }], "low");
  // main ist inzwischen weiter, die Commits bekommen beim Merge also neue SHAs
  await commit("main", [{ operation: "create", path: "between.txt", content: base64("between\n") }]);
  await mergedPull("Low", "low", "rebase");
  const before = await treeOf("main");
  const number = await mergedPull("High", "high", "rebase");
  await revert(page, number);
  expect(await treeOf(`revert-${number}`)).toEqual(before);
});

test("a commit that reached the target before the rebase stays when the pull request is reverted", async ({ page }) => {
  const picked = (branch: string, committer: string, from?: string) =>
    admin("POST", `${PATH}/contents`, {
      ...(from ? { branch: from, new_branch: branch } : { branch }),
      message: "Picked",
      dates: { author: "2026-01-01T10:00:00Z", committer },
      files: [{ operation: "create", path: "picked.txt", content: base64("picked\n") }],
    });
  await picked("pick", "2026-01-01T10:00:00Z", "main");
  await commit("pick", [{ operation: "create", path: "rest.txt", content: base64("rest\n") }]);
  await picked("main", "2026-01-02T10:00:00Z");
  const before = await treeOf("main");
  const number = await mergedPull("Pick", "pick", "rebase");
  await revert(page, number);
  expect(await treeOf(`revert-${number}`)).toEqual(before);
});

test("a rebase whose template rewrites only the last commit is reverted completely", async ({ page }) => {
  const template = ".forgejo/default_merge_message/REBASE_TEMPLATE.md";
  await commit("main", [{ operation: "create", path: template, content: base64("Reviewed\n") }]);
  const before = await treeOf("main");
  // Der untere Commit ist alt und bleibt beim Merge, wie er ist
  await admin("POST", `${PATH}/contents`, {
    branch: "main",
    new_branch: "templated",
    message: "Lower",
    dates: { author: "2026-01-03T10:00:00Z", committer: "2026-01-03T10:00:00Z" },
    files: [{ operation: "create", path: "lower.txt", content: base64("lower\n") }],
  });
  await commit("templated", [{ operation: "create", path: "upper.txt", content: base64("upper\n") }]);
  const number = await mergedPull("Templated", "templated", "rebase");
  await revert(page, number);
  expect(await treeOf(`revert-${number}`)).toEqual(before);
  await commit("main", [{ operation: "delete", path: template }]);
});

test("changes that are already gone from the target leave no branch behind", async ({ page }) => {
  await commit("main", [{ operation: "create", path: "undone.txt", content: base64("a\nfoo\nb\n") }]);
  await commit("undone", [{ operation: "update", path: "undone.txt", content: base64("a\nbar\nb\n") }], "main");
  const number = await mergedPull("Undone", "undone", "squash");
  await commit("main", [{ operation: "update", path: "undone.txt", content: base64("a\nfoo\nb\n") }]);
  await page.goto(`/${SEED.org}/${REPO}/pulls/${number}`);
  await page.getByRole("button", { name: "Revert", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "no longer contains these changes" })).toBeVisible();
  const branches = (await admin<{ name: string }[]>("GET", `${PATH}/branches`)).map((branch) => branch.name);
  expect(branches).not.toContain(`revert-${number}`);
});

test("an unfinished branch is removed again, or named when a protection rule keeps it", async ({ page }) => {
  await commit("half", [{ operation: "create", path: "half.txt", content: base64("a\n") }], "main");
  await commit("half", [{ operation: "create", path: "whole.txt", content: base64("b\n") }]);
  const number = await mergedPull("Half", "half", "rebase");
  // Der erste Commit lässt sich nicht mehr umkehren, der zweite schon
  await commit("main", [{ operation: "update", path: "half.txt", content: base64("later\n") }]);
  await page.goto(`/${SEED.org}/${REPO}/pulls/${number}`);
  await page.getByRole("button", { name: "Revert", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "No branch was created" })).toBeVisible();
  const branches = (await admin<{ name: string }[]>("GET", `${PATH}/branches`)).map((branch) => branch.name);
  expect(branches).not.toContain(`revert-${number}`);

  await admin("POST", `${PATH}/branch_protections`, { rule_name: "revert-*", enable_push: true });
  await page.goto(`/${SEED.org}/${REPO}/pulls/${number}`);
  await page.getByRole("button", { name: "Revert", exact: true }).click();
  const alert = page.getByRole("alert").filter({ hasText: "protection rule kept the unusable branch" });
  await expect(alert.getByRole("link", { name: `revert-${number}` })).toBeVisible();
  await admin("DELETE", `${PATH}/branch_protections/${encodeURIComponent("revert-*")}`);
});

test("a second revert finds the open one, and after its merge gets a branch of its own", async ({ page }) => {
  await commit("again", [{ operation: "create", path: "again.txt", content: base64("again\n") }], "main");
  const number = await mergedPull("Again", "again", "squash");
  const first = await revert(page, number);
  await page.goto(`/${SEED.org}/${REPO}/pulls/${number}`);
  await page.getByRole("button", { name: "Revert", exact: true }).click();
  await expect(page.getByRole("alert").getByRole("link", { name: `#${first}` })).toBeVisible();
  await merge(first, "squash");
  await merge(await revert(page, first), "squash");
  await revert(page, number);
  expect((await treeOf(`revert-${number}-2`)).map((file) => file.path)).not.toContain("again.txt");
});

test("what can't be reverted safely says why and changes nothing", async ({ page, browser }) => {
  // Leerzeichen am Zeilenende, die Forgejo beim Anwenden still entfernen würde
  await commit("spaces", [{ operation: "update", path: "breaks.md", content: base64("line\nbreak\n") }], "main");
  const spaces = await mergedPull("Drop the spaces", "spaces", "merge");
  await page.goto(`/${SEED.org}/${REPO}/pulls/${spaces}`);
  await page.getByRole("button", { name: "Revert", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "trailing spaces" })).toBeVisible();
  // Zurücknehmen geht in Forgejo auf der Seite des Commits, nicht am Pull Request
  await expect(page.getByRole("link", { name: "Open commit in Forgejo" })).toHaveAttribute(
    "href",
    /\/commit\/[0-9a-f]{40}$/,
  );

  // Dieselbe Zeile später noch einmal geändert
  await commit("first", [{ operation: "update", path: "text.txt", content: base64("one\nTWO\nthree\n") }], "main");
  const first = await mergedPull("First", "first", "merge");
  await commit("main", [{ operation: "update", path: "text.txt", content: base64("one\nzwei\nthree\n") }]);
  await page.goto(`/${SEED.org}/${REPO}/pulls/${first}`);
  await page.getByRole("button", { name: "Revert", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "later commits changed the same lines" })).toBeVisible();
  const branches = (await admin<{ name: string }[]>("GET", `${PATH}/branches`)).map((branch) => branch.name);
  expect(branches).not.toContain(`revert-${spaces}`);
  expect(branches).not.toContain(`revert-${first}`);

  const visitor = await browser.newContext({ storageState: undefined });
  const anonymous = await visitor.newPage();
  await anonymous.goto(page.url());
  await expect(anonymous.getByRole("heading", { name: "First" })).toBeVisible();
  await expect(anonymous.getByRole("button", { name: "Revert", exact: true })).toHaveCount(0);
  await visitor.close();
});
