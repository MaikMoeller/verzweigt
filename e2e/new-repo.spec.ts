import { expect, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_PASSWORD, ALICE_STATE } from "./auth.ts";
import { SEED } from "./seed.ts";

/** Neues Repo anlegen und importieren: für sich, für eine Organisation, und was Forgejo ablehnt */

const admin = api();
const unique = () => `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

test.use({ storageState: ALICE_STATE });

test("creates a private repository with first files from the dashboard", async ({ page }) => {
  const name = unique();
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name: "New repository" }).click();
  await expect(page.getByRole("heading", { name: "New repository" })).toBeVisible();
  await expect(page.getByLabel("Owner")).toHaveValue(SEED.user);
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Description").fill("Made in Verzweigt");
  await page.getByLabel("Private", { exact: true }).check();
  await page.getByLabel("Add a README").check();
  await page.getByLabel("License").selectOption("MIT");
  await page.getByLabel(".gitignore").selectOption("Node");
  await page.getByRole("button", { name: "Create repository" }).click();
  await expect(page).toHaveURL(`/${SEED.user}/${name}`);
  for (const file of [".gitignore", "LICENSE", "README.md"])
    await expect(page.getByRole("link", { name: new RegExp(`^${RegExp.escape(file)} `) })).toBeVisible();
  expect(await admin("GET", `/repos/${SEED.user}/${name}`)).toMatchObject({
    private: true,
    description: "Made in Verzweigt",
  });
  await admin("DELETE", `/repos/${SEED.user}/${name}`);
});

test("creates an empty one in an organisation and reports names that don't work", async ({ page }) => {
  const name = unique();
  await admin("POST", `/admin/users/${SEED.user}/repos`, { name });
  await page.goto("/workshop");
  await page.getByRole("link", { name: "New repository" }).click();
  const owner = page.getByLabel("Owner");
  await expect(owner).toHaveValue("workshop");
  // In acme darf alice keine Repos anlegen
  await expect(owner.getByRole("option")).toHaveText([SEED.user, "workshop"]);
  const field = page.getByLabel("Name", { exact: true });
  const create = page.getByRole("button", { name: "Create repository" });
  await field.fill("not allowed");
  await create.click();
  await expect(field).toHaveAccessibleDescription(/letters/i);
  await field.fill("wiki.git");
  await create.click();
  await expect(field).toHaveAccessibleDescription("Forgejo doesn't allow that name.");
  await field.fill(name);
  await owner.selectOption(SEED.user);
  await create.click();
  await expect(field).toHaveAccessibleDescription("This owner already has a repository with that name.");
  await owner.selectOption("workshop");
  await create.click();
  await expect(page).toHaveURL(`/workshop/${name}`);
  await expect(page.getByText("This repository is empty")).toBeVisible();
  await admin("DELETE", `/repos/${SEED.user}/${name}`);
  await admin("DELETE", `/repos/workshop/${name}`);
});

/** Die Quelle ist dieselbe Instanz, wie Forgejo sie selbst erreicht (ALLOW_LOCALNETWORKS in e2e/forgejo.ts) */
const source = (repo: string) => `http://localhost:3000/${SEED.org}/${repo}.git`;

test("imports a repository and takes its name from the address", async ({ page }) => {
  const name = unique();
  await page.goto("/repo/create");
  await page.getByRole("link", { name: "Import from another address" }).click();
  await page.getByLabel("Address").fill(source(SEED.repo));
  const field = page.getByLabel("Name", { exact: true });
  await expect(field).toHaveValue(SEED.repo);
  await field.fill(name);
  await page.getByLabel("Private", { exact: true }).check();
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page).toHaveURL(`/${SEED.user}/${name}`, { timeout: 20_000 });
  await expect(page.getByRole("link", { name: /^README\.md / })).toBeVisible();
  expect(await admin("GET", `/repos/${SEED.user}/${name}`)).toMatchObject({ private: true, mirror: false });
  await admin("DELETE", `/repos/${SEED.user}/${name}`);
});

test("says so when the address to import is not one", async ({ page }) => {
  await page.goto("/repo/migrate");
  for (const address of [
    "",
    "github.com/acme/showcase",
    "git@github.com:acme/showcase.git",
    "https://a:b@example.com/x",
  ]) {
    await page.getByRole("textbox", { name: "Address" }).fill(address);
    await page.getByRole("button", { name: "Import", exact: true }).click();
    await expect(page.getByText(/Enter an http or https address/)).toBeVisible();
  }
});

test("imports a private source as a mirror and says why an import failed", async ({ page }) => {
  const name = unique();
  await page.goto("/repo/migrate");
  const start = page.getByRole("button", { name: "Import", exact: true });
  const address = page.getByLabel("Address");
  await address.fill("https://user:secret@example.org/a.git");
  await start.click();
  await expect(address).toHaveAccessibleDescription(/without a user name or password/);
  await address.fill(source("secret"));
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("User name").fill(SEED.user);
  await page.getByLabel("Password or token").fill("wrong-password");
  await page.getByLabel("Keep as a mirror").check();
  await start.click();
  const alert = page.getByRole("alert").filter({ hasText: "asks for a sign-in" });
  await expect(alert).toBeVisible({ timeout: 20_000 });
  // Forgejo hat das leere Repo stehen lassen; mit einem anderen Namen und dem richtigen Passwort klappt es
  await expect(alert.getByRole("link", { name: `${SEED.user}/${name}` })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill(`${name}-ok`);
  await page.getByLabel("Password or token").fill(ALICE_PASSWORD);
  await start.click();
  await expect(page).toHaveURL(`/${SEED.user}/${name}-ok`, { timeout: 20_000 });
  expect(await admin("GET", `/repos/${SEED.user}/${name}-ok`)).toMatchObject({ mirror: true });
  for (const repo of [name, `${name}-ok`]) await admin("DELETE", `/repos/${SEED.user}/${repo}`);
});
