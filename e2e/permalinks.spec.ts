import { expect, test } from "@playwright/test";
import { api } from "./api.ts";
import { SEED } from "./seed.ts";

/** Dauerhafte Links auf eine Fassung und Adressen aus Forgejo; gegen das echte Forgejo */

const REPO = `/${SEED.org}/${SEED.repo}`;

const headOf = async (branch: string) =>
  (await api()<{ commit: { id: string } }>("GET", `/repos${REPO}/branches/${encodeURIComponent(branch)}`)).commit.id;

test("der dauerhafte Link nennt den Commit und behält die gewählten Zeilen", async ({ page }) => {
  const sha = await headOf("main");
  await page.goto(`${REPO}/blob/main/CHANGELOG.md`);
  await page.getByRole("button", { name: "Code", exact: true }).click();
  await page.locator('[href="#L2"], #L2 a, a#L2').first().click();
  await expect(page).toHaveURL(/#L2$/);
  await page.getByRole("link", { name: "Permalink" }).click();
  await expect(page).toHaveURL(`${REPO}/blob/${sha}/CHANGELOG.md#L2`);
  await expect(page.getByRole("region", { name: "CHANGELOG.md" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Permalink" })).toHaveCount(0);
});

test("vom Commit zu den Dateien in diesem Stand", async ({ page }) => {
  const sha = await headOf(SEED.branch);
  await page.goto(`${REPO}/commit/${sha}`);
  await expect(page.getByRole("button", { name: "Copy commit hash" })).toBeVisible();
  await page.getByRole("link", { name: "Browse files" }).click();
  await expect(page).toHaveURL(`${REPO}/tree/${sha}`);
});

test("Adressen von Dateien, Ordnern und Verläufen aus Forgejo führen ans Ziel", async ({ page }) => {
  for (const [forgejo, verzweigt] of [
    ["src/branch/main/README.md", "blob/main/README.md"],
    ["src/branch/main/src", "tree/main/src"],
    [`src/branch/${SEED.branch}`, `tree/${SEED.branch}`],
    [`src/commit/${await headOf("main")}/README.md`, `blob/${await headOf("main")}/README.md`],
  ]) {
    const response = await page.goto(`${REPO}/${forgejo}`);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(`${REPO}/${verzweigt}`);
  }
  for (const path of ["commits/branch/main", "raw/branch/main/README.md"])
    expect((await page.request.get(`${REPO}/${path}`)).status(), path).toBe(200);
  // Die Art des Refs fällt nur einmal weg, sonst fragte eine lange Adresse Forgejo beliebig oft
  for (const path of ["src/branch/nope/x", "raw/branch/branch/main/README.md", "commits/..%2f.."])
    expect((await page.request.get(`${REPO}/${path}`)).status(), path).toBe(404);
});
