import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { ADMIN } from "./forgejo.ts";
import { SEED } from "./seed.ts";
import { aliceRepo } from "./seed-settings.ts";

/** Listen von Issues und Pull Requests nach Personen filtern und sortieren; in einem eigenen Repo von alice */

const row = (page: Page, title: string) => page.getByRole("link", { name: title, exact: true });
const titles = (page: Page) => page.locator("[data-row-link]").allTextContents();

test.describe("als alice", () => {
  test.use({ storageState: ALICE_STATE });
  const admin = api();
  let name = "";

  test.beforeAll(async () => {
    name = await aliceRepo(admin, "issue-filters");
    const repo = `/repos/${SEED.user}/${name}`;
    await admin("PUT", `${repo}/collaborators/${ADMIN.username}`, { permission: "write" });
    await admin("POST", `${repo}/issues`, { title: "Admin first", assignees: [SEED.user] });
    await api(SEED.user)("POST", `${repo}/issues`, { title: "Alice second" });
    await admin("POST", `${repo}/issues/1/comments`, { body: "Any news?" });
  });
  test.afterAll(() => admin("DELETE", `/repos/${SEED.user}/${name}`));

  test("nach Autor und Zuständigen filtern, der Chip hebt den Filter auf", async ({ page }) => {
    await page.goto(`/${SEED.user}/${name}/issues`);
    await page.getByRole("button", { name: "People" }).click();
    await page.getByRole("button", { name: "Created by me" }).click();
    await expect(page).toHaveURL(new RegExp(`author=${SEED.user}`));
    await expect(row(page, "Admin first")).toHaveCount(0);
    await expect(row(page, "Alice second")).toBeVisible();
    await page.getByRole("button", { name: "Remove filter" }).click();
    await expect(row(page, "Admin first")).toBeVisible();

    await page.getByRole("button", { name: "People" }).click();
    await page.getByLabel("Assignees").fill(`@${SEED.user}`);
    await page.keyboard.press("Enter");
    await expect(page.getByText(`Assignee: ${SEED.user}`)).toBeVisible();
    await expect(row(page, "Alice second")).toHaveCount(0);
    await expect(row(page, "Admin first")).toBeVisible();
  });

  test("sortieren, die Wahl steht in der URL", async ({ page }) => {
    await page.goto(`/${SEED.user}/${name}/issues`);
    await expect.poll(() => titles(page)).toEqual(["Alice second", "Admin first"]);
    await page.getByLabel("Sort").selectOption({ label: "Most commented" });
    await expect.poll(() => titles(page)).toEqual(["Admin first", "Alice second"]);
    await page.reload();
    await expect(page.getByLabel("Sort")).toHaveValue("mostcomment");
    await expect.poll(() => titles(page)).toEqual(["Admin first", "Alice second"]);
  });

  test("ein unbekannter Name ergibt eine leere Liste, keinen Fehler", async ({ page }) => {
    await page.goto(`/${SEED.user}/${name}/issues?author=nobody-here`);
    await expect(page.getByText("No issues")).toBeVisible();
    await expect(page.getByText("Author: nobody-here")).toBeVisible();
  });

  test("sind Issues abgeschaltet, bleibt es auch mit Filter bei „nicht gefunden“", async ({ page }) => {
    const closed = await aliceRepo(admin, "no-issues");
    try {
      await admin("PATCH", `/repos/${SEED.user}/${closed}`, { has_issues: false });
      const response = await page.goto(`/${SEED.user}/${closed}/issues?author=${SEED.user}`);
      expect(response?.status()).toBe(404);
    } finally {
      await admin("DELETE", `/repos/${SEED.user}/${closed}`);
    }
  });

  test("Pull Requests nach Autor und Zuständigen filtern und sortieren", async ({ page }) => {
    const repo = `/repos/${SEED.user}/${name}`;
    const pull = async (title: string, sudo?: string) => {
      const branch = title.toLowerCase().replaceAll(" ", "-");
      await admin("POST", `${repo}/contents/${branch}.txt`, { content: "", new_branch: branch, message: title });
      await api(sudo)("POST", `${repo}/pulls`, { title, head: branch, base: "main" });
    };
    await pull("Admin pull");
    await pull("Alice pull", SEED.user);
    const list = `/${SEED.user}/${name}/pulls`;
    await page.goto(list);
    await expect.poll(() => titles(page)).toEqual(["Alice pull", "Admin pull"]);
    await page.goto(`${list}?sort=oldest`);
    await expect.poll(() => titles(page)).toEqual(["Admin pull", "Alice pull"]);
    await page.goto(`${list}?author=${SEED.user}`);
    await expect.poll(() => titles(page)).toEqual(["Alice pull"]);
    await page.goto(`${list}?assignee=${SEED.user}`);
    await expect(page.getByText("No pull requests")).toBeVisible();
  });
});

test("Pull Requests ohne Anmeldung nach Autor filtern", async ({ page }) => {
  await page.goto(`/${SEED.org}/${SEED.repo}/pulls`);
  const before = (await titles(page)).length;
  expect(before).toBeGreaterThan(0);
  await page.getByRole("button", { name: "People" }).click();
  await expect(page.getByRole("button", { name: "Created by me" })).toHaveCount(0);
  await page.getByLabel("Author").fill("nobody-here");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("No pull requests")).toBeVisible();
});
