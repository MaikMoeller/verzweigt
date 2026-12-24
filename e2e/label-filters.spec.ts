import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { api } from "./api.ts";

/** Listen nach Label und Meilenstein filtern, in einer eigenen Organisation mit eigenen Labels */

const admin = api();
const ORG = `filters-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const LIST = `/${ORG}/list`;

test.beforeAll(async () => {
  await admin("POST", "/orgs", { username: ORG });
  await admin("POST", `/orgs/${ORG}/repos`, { name: "list", auto_init: true, default_branch: "main" });
  const label = (path: string, name: string) =>
    admin<{ id: number }>("POST", `${path}/labels`, { name, color: "#22c55e" });
  const shared = await label(`/orgs/${ORG}`, "from the org");
  const own = await label(`/repos/${LIST.slice(1)}`, "own");
  await label(`/repos/${LIST.slice(1)}`, "one, two");
  // An beiden gleich: Forgejo fände nur Issues mit beiden
  await label(`/orgs/${ORG}`, "bug");
  await label(`/repos/${LIST.slice(1)}`, "bug");
  const milestone = await admin<{ id: number }>("POST", `/repos${LIST}/milestones`, { title: "v1" });
  await admin("POST", `/repos${LIST}/milestones`, { title: "v1", state: "closed" });
  // Umgekehrt angelegt: Forgejo nimmt den älteren, hier also den geschlossenen
  const older = await admin<{ id: number }>("POST", `/repos${LIST}/milestones`, { title: "v2", state: "closed" });
  await admin("POST", `/repos${LIST}/milestones`, { title: "v2" });
  const issue = (title: string, labels: number[], more: object = {}) =>
    admin("POST", `/repos${LIST}/issues`, { title, labels, ...more });
  await issue("Shared and planned", [shared.id], { milestone: milestone.id });
  await issue("Shared only", [shared.id]);
  await issue("Own", [own.id]);
  await issue("In the older v2", [], { milestone: older.id });
});

test.afterAll(async () => {
  await admin("DELETE", `/repos${LIST}`);
  await admin("DELETE", `/orgs/${ORG}`);
});

test("filters by a label of the organisation and a milestone, on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`${LIST}/issues?sort=oldest&page=2`);
  const option = (name: string | RegExp) => page.getByRole("option", { name });
  await expect(async () => {
    await page.getByRole("button", { name: "Label", exact: true }).click();
    await expect(option("from the org")).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await expect(option("own")).toBeVisible();
  await expect(option(/^one, two/)).toBeDisabled();
  await expect(option(/^bug.*name exists twice/)).toBeDisabled();
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((violation) => violation.id)).toEqual([]);
  await page.getByPlaceholder("Filter…").fill("org");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "Own" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Shared only" })).toBeVisible();

  await expect(page).not.toHaveURL(/page=2/);

  await page.getByRole("button", { name: "Milestone", exact: true }).click();
  await expect(option(/v1/)).toHaveCount(1);
  await expect(option(/v2/)).toHaveCount(1);
  await expect(option(/v2.*closed/)).toBeVisible();
  await option("v1").click();
  await expect(page.getByRole("link", { name: "Shared only" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Shared and planned" })).toBeVisible();
  await expect(page).toHaveURL(/label=from/);
  await expect(page).toHaveURL(/milestone=v1/);
  await expect(page).toHaveURL(/sort=oldest/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

  // Noch einmal gewählt fällt der Filter weg
  await page.getByRole("button", { name: "Label", exact: true }).click();
  await expect(option(/from the org/).getByRole("img", { name: "Chosen" })).toBeVisible();
  await option(/from the org/).click();
  await expect(page).not.toHaveURL(/label=/);

  await page.getByRole("button", { name: "Milestone", exact: true }).click();
  await option(/v2.*closed/).click();
  await expect(page.getByRole("link", { name: "In the older v2" })).toBeVisible();
});

test("the pull requests have the same menus", async ({ page }) => {
  await page.goto(`${LIST}/pulls`);
  await expect(async () => {
    await page.getByRole("button", { name: "Milestone", exact: true }).click();
    await expect(page.getByRole("option", { name: "v1" })).toBeVisible({ timeout: 2_000 });
  }).toPass();
});

for (const role of ["status", "alert"] as const)
  test(`is accessible while the choices ${role === "status" ? "load" : "fail to load"}`, async ({ page }) => {
    await page.goto(`${LIST}/issues`);
    await page.waitForLoadState("networkidle");
    await page.route(/_serverFn/, (route) => (role === "status" ? new Promise<void>(() => {}) : route.abort()));
    await page.getByRole("button", { name: "Label", exact: true }).click();
    await expect(page.getByRole("dialog").getByRole(role)).toBeVisible({ timeout: 20_000 });
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(violations.map((violation) => violation.id)).toEqual([]);
  });
