import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { SEED } from "./seed.ts";
import { PULLS } from "./seed-pulls.ts";

/** Baum der geänderten Dateien neben dem Diff, an einem eigenen Repo mit vielen Dateien (virtualisierte Liste) */

const admin = api();
const REPO = `diff-tree-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const FILES = 60;
const path = (index: number) => `src/part${index % 3}/file-${String(index).padStart(2, "0")}.txt`;
const lines = (index: number) => Array.from({ length: 40 }, (_, line) => `file ${index} line ${line}`).join("\n");
let pull = 0;
let sha = "";

test.beforeAll(async () => {
  const repo = `/repos/${SEED.org}/${REPO}`;
  await admin("POST", `/orgs/${SEED.org}/repos`, { name: REPO, auto_init: true, default_branch: "main" });
  const changed = await admin<{ commit: { sha: string } }>("POST", `${repo}/contents`, {
    branch: "main",
    new_branch: "topic",
    message: "Add many files",
    files: Array.from({ length: FILES }, (_, index) => ({
      operation: "create",
      path: path(index),
      content: Buffer.from(lines(index)).toString("base64"),
    })),
  });
  sha = changed.commit.sha;
  pull = (await admin<{ number: number }>("POST", `${repo}/pulls`, { title: "Many", head: "topic", base: "main" }))
    .number;
});

test.afterAll(() => admin("DELETE", `/repos/${SEED.org}/${REPO}`));

const tree = (page: Page) => page.getByRole("navigation", { name: "Changed files" });
const section = (page: Page, name: string) => page.locator(`section[aria-label="${name}"]`);

/** Die Datei steht oben im Bild, ist aufgeklappt und hat den Fokus */
async function expectJumped(page: Page, name: string, index: number) {
  const toggle = section(page, name).getByRole("button", { name: "Collapse file" });
  await expect(toggle).toBeFocused();
  await expect(section(page, name).getByText(`file ${index} line 0`, { exact: true })).toBeInViewport();
  await expect
    .poll(async () => (await section(page, name).boundingBox())?.y ?? -1, { message: "steht oben" })
    .toBeLessThan(120);
}

test("a click in the tree opens and shows a file far down the list", async ({ page }) => {
  await page.goto(`/${SEED.org}/${REPO}/pulls/${pull}/files`);
  await expect(section(page, path(59))).toHaveCount(0);
  await tree(page).getByRole("searchbox").fill("FILE-59");
  await tree(page)
    .getByRole("button", { name: /^file-59\.txt/ })
    .click();
  await expectJumped(page, path(59), 59);
  await tree(page).getByRole("searchbox").fill("file-30");
  await tree(page)
    .getByRole("button", { name: /^file-30\.txt/ })
    .press("Enter");
  await expectJumped(page, path(30), 30);
});

test("folders close and a filter without a match says so", async ({ page }) => {
  await page.goto(`/${SEED.org}/${REPO}/commit/${sha}`);
  const folder = tree(page).getByRole("button", { name: "part0" });
  await expect(tree(page).getByRole("button", { name: /^file-00\.txt \(added\)/ })).toBeVisible();
  await folder.click();
  await expect(folder).toHaveAttribute("aria-expanded", "false");
  await expect(tree(page).getByRole("button", { name: /^file-00/ })).toHaveCount(0);
  await tree(page).getByRole("searchbox").fill("nothing-like-this");
  await expect(tree(page).getByText("No file matches")).toBeVisible();
});

test("a collapsed file is open again in the parent commit", async ({ page }) => {
  const repo = `/repos/${SEED.org}/${REPO}`;
  const file = await admin<{ sha: string }>("GET", `${repo}/contents/${path(0)}?ref=${sha}`);
  const next = await admin<{ commit: { sha: string } }>("PUT", `${repo}/contents/${path(0)}`, {
    branch: "topic",
    new_branch: "next",
    sha: file.sha,
    content: Buffer.from(lines(0).replace("line 39", "changed")).toString("base64"),
    message: "Change it",
  });
  await page.goto(`/${SEED.org}/${REPO}/commit/${next.commit.sha}`);
  await expect(async () => {
    await section(page, path(0)).getByRole("button", { name: "Collapse file" }).click({ timeout: 1_000 });
    await expect(section(page, path(0)).getByRole("button", { name: "Expand file" })).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await page.getByRole("link", { name: sha.slice(0, 7) }).click();
  await expect(tree(page)).toBeVisible();
  await expect(section(page, path(0)).getByRole("button", { name: "Collapse file" })).toBeVisible();
});

test.describe("als alice", () => {
  test.use({ storageState: ALICE_STATE });

  test("a begun line comment survives collapsing and jumping to other files", async ({ page }) => {
    await page.goto(`/${SEED.org}/${REPO}/pulls/${pull}/files`);
    const comment = section(page, path(0)).getByRole("textbox", { name: "Comment on this line" });
    await expect(async () => {
      await section(page, path(0)).getByRole("button", { name: "Comment on this line" }).nth(35).click();
      await expect(comment).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await comment.fill("Begun, not added yet");
    await section(page, path(3)).getByRole("button", { name: "Collapse file" }).click();
    await expect(section(page, path(3)).getByRole("button", { name: "Expand file" })).toBeVisible();
    await tree(page)
      .getByRole("button", { name: /^file-03/ })
      .click();
    await expect(section(page, path(3)).getByRole("button", { name: "Collapse file" })).toBeFocused();
    await expect(comment).toHaveValue("Begun, not added yet");
  });
});

test("on a phone the tree opens in a dialog and leads to the file", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`/${SEED.org}/${REPO}/pulls/${pull}/files`);
  await expect(tree(page)).toBeHidden();
  await page.getByRole("button", { name: "Files", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Changed files" });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Files", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await dialog.getByRole("searchbox").fill("file-45");
  await dialog.getByRole("button", { name: /^file-45/ }).click();
  await expect(dialog).toHaveCount(0);
  await expectJumped(page, path(45), 45);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("a diff with one file has no tree", async ({ page }) => {
  await page.goto(`/${SEED.org}/${SEED.repo}/pulls/${PULLS.greeting.number}/files`);
  await expect(page.getByText("1 file changed")).toBeVisible();
  await expect(tree(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Files", exact: true })).toHaveCount(0);
});

test("without storage the marks hold until the page reloads", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new Error("full");
    };
  });
  await page.goto(`/${SEED.org}/${REPO}/pulls/${pull}/files`);
  const viewed = (name: string) => section(page, name).getByRole("checkbox", { name: "Viewed" });
  await expect(async () => {
    await viewed(path(0)).check();
    await expect(page.getByText(`1 of ${FILES} viewed`)).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await viewed(path(3)).check();
  await expect(page.getByText(`2 of ${FILES} viewed`)).toBeVisible();
});

test("a viewed file stays collapsed after a reload until a push changes it", async ({ page }) => {
  const repo = `/repos/${SEED.org}/${REPO}`;
  const url = `/${SEED.org}/${REPO}/pulls/${pull}/files`;
  const viewed = (name: string) => section(page, name).getByRole("checkbox", { name: "Viewed" });
  await page.goto(url);
  // Vor der Hydration verpufft ein Klick; der Zähler zeigt, dass er ankam
  await expect(async () => {
    await viewed(path(0)).check();
    await expect(page.getByText(`1 of ${FILES} viewed`)).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await viewed(path(3)).press("Space");
  await expect(page.getByText(`2 of ${FILES} viewed`)).toBeVisible();
  await expect(section(page, path(0)).getByRole("button", { name: "Expand file" })).toBeVisible();

  const current = await admin<{ sha: string }>("GET", `${repo}/contents/${path(0)}?ref=topic`);
  await admin("PUT", `${repo}/contents/${path(0)}`, {
    branch: "topic",
    sha: current.sha,
    content: Buffer.from(`${lines(0)}\nmore`).toString("base64"),
    message: "Change one file",
  });
  await expect(async () => {
    await page.goto(url);
    await expect(page.getByText(`1 of ${FILES} viewed`)).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 25_000 });
  await expect(viewed(path(0))).not.toBeChecked();
  await expect(section(page, path(0)).getByRole("button", { name: "Collapse file" })).toBeVisible();
  await expect(viewed(path(3))).toBeChecked();
  await expect(section(page, path(3)).getByRole("button", { name: "Expand file" })).toBeVisible();
  await expect(tree(page).getByRole("button", { name: /^file-03.*Viewed$/ })).toBeVisible();
});
