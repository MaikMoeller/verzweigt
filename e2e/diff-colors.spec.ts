import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { SEED } from "./seed.ts";
import { writeFile } from "./seed-pulls.ts";

/** Syntaxfarben im Diff, vom Server gerechnet: Pull Request, Commit, nachgeladene Datei, hell und dunkel */

const admin = api();
const REPO = `diff-colors-${Date.now()}`;
const BASE = `/repos/${SEED.org}/${REPO}`;
const BEFORE = `// Greets a person\nexport function greet(name: string): string {\n  return "Hello " + name;\n}\n`;
const AFTER = `// Greets a person politely\nexport function greet(name: string): string {\n  return "Dear " + name;\n}\n`;
const LONG = Array.from({ length: 450 }, (_, index) => `export const value${index} = "text ${index}";`).join("\n");
let pull = 0;
let sha = "";

test.beforeAll(async () => {
  await admin("POST", `/orgs/${SEED.org}/repos`, { name: REPO, auto_init: true, default_branch: "main" });
  await writeFile(admin, { repo: BASE, branch: "main", path: "greet.ts", content: BEFORE, message: "Greet" });
  await writeFile(admin, { repo: BASE, branch: "main", path: "zz.unknown", content: "a\n", message: "Plain" });
  const change = { repo: BASE, branch: "topic", message: "Greet politely" };
  sha = await writeFile(admin, { ...change, from: "main", path: "greet.ts", content: AFTER });
  await writeFile(admin, { ...change, path: "long.ts", content: LONG });
  await writeFile(admin, { ...change, path: "zz.unknown", content: "b\n" });
  // Ein Name, den jedes Objekt in JavaScript kennt
  await writeFile(admin, { ...change, path: "constructor", content: "c\n" });
  pull = (await admin<{ number: number }>("POST", `${BASE}/pulls`, { title: "Greet", head: "topic", base: "main" }))
    .number;
});

test.afterAll(() => admin("DELETE", BASE));

const file = (page: Page, name: string) => page.locator(`section[aria-label="${name}"]`);
/** Farbe eines Stücks Code, so wie der Browser sie zeigt */
const colorOf = (page: Page, name: string, text: string) =>
  file(page, name)
    .locator("span[style*='--shiki-light']", { hasText: text })
    .first()
    .evaluate((node) => getComputedStyle(node).color);

test("a pull request diff has syntax colors in both layouts and both modes", async ({ page }) => {
  for (const [scheme, view] of [
    ["light", "unified"],
    ["dark", "split"],
  ] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto(`/${SEED.org}/${REPO}/pulls/${pull}/files?view=${view}`);
    const [keyword, comment] = [await colorOf(page, "greet.ts", "function"), await colorOf(page, "greet.ts", "Greets")];
    expect(keyword).not.toBe(comment);
    // Der Text bleibt, wie er ist, auch mit der Markierung innerhalb der Zeile
    await expect(file(page, "greet.ts").getByText('return "Dear " + name;')).toBeVisible();
    await expect(file(page, "greet.ts").locator("[data-diff-highlight]", { hasText: "Dear" })).toBeVisible();
    await expect(file(page, "constructor").getByText("c", { exact: true })).toBeVisible();
    await expect(file(page, "zz.unknown").locator("span[style*='--shiki-light']")).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(violations.map((violation) => violation.id)).toEqual([]);
  }
});

test("a commit has them too, and a large file brings them when it expands", async ({ page }) => {
  await page.goto(`/${SEED.org}/${REPO}/commit/${sha}`);
  expect(await colorOf(page, "greet.ts", "function")).toMatch(/^(rgb|color)/);
  await page.goto(`/${SEED.org}/${REPO}/pulls/${pull}/files`);
  // Die Farben der anderen Datei zeigen, dass die Seite Klicks annimmt
  await colorOf(page, "greet.ts", "function");
  await file(page, "long.ts").getByRole("button", { name: "Expand file" }).click();
  expect(await colorOf(page, "long.ts", "export")).toMatch(/^(rgb|color)/);
});

test("without the colors the diff stays readable", async ({ page }) => {
  await page.route(/_serverFn/, (route) => route.abort());
  await page.goto(`/${SEED.org}/${REPO}/pulls/${pull}/files`);
  await expect(file(page, "greet.ts").getByText('return "Dear " + name;')).toBeVisible();
  await expect(file(page, "greet.ts").locator("span[style*='--shiki-light']")).toHaveCount(0);
});

test("colors of a newer push never land on the older diff", async ({ page }) => {
  const branch = `late-${Date.now()}`;
  const push = { repo: BASE, branch, path: "greet.ts", message: "Push" };
  await writeFile(admin, { ...push, from: "main", content: AFTER });
  const head = await writeFile(admin, { ...push, path: "other.ts", content: "export const other = 1;\n" });
  const { number } = await admin<{ number: number }>("POST", `${BASE}/pulls`, {
    title: "Late",
    head: branch,
    base: "main",
  });
  // Forgejo rechnet den Diff nach Anlegen und Push im Hintergrund
  const diffHas = (additions: number) =>
    expect(async () => {
      const files = await admin<{ additions: number }[]>("GET", `${BASE}/pulls/${number}/files`);
      expect(files.some((changed) => changed.additions === additions)).toBe(true);
    }).toPass({ timeout: 20_000 });
  await diffHas(2);
  const gate = Promise.withResolvers<void>();
  await page.route(/_serverFn/, async (route) => {
    // Nur die Farben tragen den Stand; der neue Diff selbst soll hier nicht nachkommen
    if (!decodeURIComponent(route.request().url()).includes(head)) return route.abort();
    await gate.promise;
    await route.continue();
  });
  await page.goto(`/${SEED.org}/${REPO}/pulls/${number}/files`);
  await expect(file(page, "greet.ts").getByText('return "Dear " + name;')).toBeVisible();
  await writeFile(admin, { ...push, content: `// New\n// lines\n${AFTER}` });
  await diffHas(4);
  gate.resolve();
  // Die unveränderte Datei bekommt ihre Farben, die geänderte nicht die falschen
  await colorOf(page, "other.ts", "export");
  await expect(file(page, "greet.ts").locator("span[style*='--shiki-light']")).toHaveCount(0);
});

test.describe("als alice", () => {
  test.use({ storageState: ALICE_STATE });

  test("a line comment begun before the colors arrive survives them", async ({ page }) => {
    const gate = Promise.withResolvers<void>();
    await page.route(/_serverFn/, async (route) => {
      await gate.promise;
      await route.continue();
    });
    await page.goto(`/${SEED.org}/${REPO}/pulls/${pull}/files`);
    const comment = file(page, "greet.ts").getByRole("textbox", { name: "Comment on this line" });
    await expect(async () => {
      await file(page, "greet.ts").getByRole("button", { name: "Comment on this line" }).first().click();
      await expect(comment).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await comment.fill("Begun early");
    await expect(file(page, "greet.ts").locator("span[style*='--shiki-light']")).toHaveCount(0);
    gate.resolve();
    await colorOf(page, "greet.ts", "function");
    await expect(comment).toHaveValue("Begun early");
  });
});
