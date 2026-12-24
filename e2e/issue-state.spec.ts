import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { ADMIN } from "./forgejo.ts";
import { SEED } from "./seed.ts";
import { aliceRepo } from "./seed-settings.ts";

/** Issues sperren und anpinnen gegen das echte Forgejo, jeder Test in einem eigenen Repo */

const admin = api();
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test.describe("als alice", () => {
  test.use({ storageState: ALICE_STATE });

  test("sperren mit Grund und entsperren", async ({ page }) => {
    const name = await aliceRepo(admin, "lock");
    const issue = `/repos/${SEED.user}/${name}/issues/1`;
    const locked = async () => (await admin<{ is_locked: boolean }>("GET", issue)).is_locked;
    try {
      await admin("POST", `/repos/${SEED.user}/${name}/issues`, { title: "Heated" });
      await page.goto(`/${SEED.user}/${name}/issues/1`);
      await button(page, "Lock conversation").click();
      const form = page.getByRole("form", { name: "Lock conversation" });
      await form.getByLabel("Reason").selectOption("Off-topic");
      await form.getByRole("button", { name: "Lock", exact: true }).click();
      await expect(page.getByText("locked this conversation: Off-topic")).toBeVisible();
      await expect(page.locator("header").getByText("Locked", { exact: true })).toBeVisible();
      expect(await locked()).toBe(true);

      await button(page, "Unlock conversation").click();
      await expect(page.getByText("unlocked this conversation")).toBeVisible();
      await expect(button(page, "Lock conversation")).toBeVisible();
      expect(await locked()).toBe(false);
    } finally {
      await admin("DELETE", `/repos/${SEED.user}/${name}`);
    }
  });

  test("anpinnen bis zur Grenze, oben in der ungefilterten Liste, wieder lösen", async ({ page }) => {
    const name = await aliceRepo(admin, "pin");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      for (const title of ["One", "Two", "Three", "Four"]) await admin("POST", `${repo}/issues`, { title });
      for (const number of [2, 3]) await admin("POST", `${repo}/issues/${number}/pin`);
      await page.goto(`/${SEED.user}/${name}/issues/1`);
      await button(page, "Pin issue").click();
      await expect(page.getByText("pinned this")).toBeVisible();
      await expect(page.locator("header").getByText("Pinned", { exact: true })).toBeVisible();

      await page.goto(`/${SEED.user}/${name}/issues/4`);
      await button(page, "Pin issue").click();
      await expect(page.getByRole("alert")).toContainText("maximum number of pinned issues");

      await page.goto(`/${SEED.user}/${name}/issues`);
      const pinned = page.getByRole("region", { name: "Pinned issues" });
      await expect(pinned.getByRole("listitem")).toHaveText([/Two/, /Three/, /One/]);
      await page.goto(`/${SEED.user}/${name}/issues?q=Four`);
      await expect(page.getByRole("link", { name: "Four" })).toBeVisible();
      await expect(pinned).toHaveCount(0);

      await page.goto(`/${SEED.user}/${name}/issues/1`);
      await button(page, "Unpin issue").click();
      await expect(page.getByText("unpinned this")).toBeVisible();
      await expect(button(page, "Pin issue")).toBeVisible();
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("hat jemand anderes inzwischen gesperrt oder angepinnt, stimmt danach der Stand", async ({ page }) => {
    const name = await aliceRepo(admin, "stale");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      for (const title of ["One", "Two", "Three"]) await admin("POST", `${repo}/issues`, { title });
      await page.goto(`/${SEED.user}/${name}/issues/1`);
      await expect(button(page, "Pin issue")).toBeVisible();
      for (const number of [1, 2, 3]) await admin("POST", `${repo}/issues/${number}/pin`);
      await admin("PUT", `${repo}/issues/1/lock`, { reason: "Spam" });
      await button(page, "Lock conversation").click();
      await page.getByRole("form").getByRole("button", { name: "Lock", exact: true }).click();
      await expect(button(page, "Unlock conversation")).toBeVisible();
      await expect(page.getByRole("alert")).toHaveCount(0);
      await expect(button(page, "Unpin issue")).toBeVisible();

      // Die Seite hält „nicht angepinnt“ für den Stand: Grenze-Meldung nur, solange das Issue nicht angepinnt ist
      await admin("DELETE", `${repo}/issues/1/pin`);
      await page.reload();
      await expect(button(page, "Pin issue")).toBeVisible();
      await admin("POST", `${repo}/issues/1/pin`);
      await button(page, "Pin issue").click();
      await expect(button(page, "Unpin issue")).toBeVisible();
      await expect(page.getByRole("alert")).toHaveCount(0);
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("mit der Tastatur bleibt der Fokus am Knopf", async ({ page }) => {
    const name = await aliceRepo(admin, "lock-focus");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      await admin("POST", `${repo}/issues`, { title: "Keys" });
      await page.goto(`/${SEED.user}/${name}/issues/1`);
      await button(page, "Lock conversation").press("Enter");
      await button(page, "Cancel").press("Enter");
      await expect(button(page, "Lock conversation")).toBeFocused();
      await button(page, "Lock conversation").press("Enter");
      await page.getByRole("form").getByRole("button", { name: "Lock", exact: true }).press("Enter");
      await expect(button(page, "Unlock conversation")).toBeFocused();
      await button(page, "Unlock conversation").press("Enter");
      await expect(button(page, "Lock conversation")).toBeFocused();
      await button(page, "Pin issue").press("Enter");
      await expect(button(page, "Unpin issue")).toBeFocused();
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("mit Schreibrecht sperren, aber nicht anpinnen; ohne Schreibrecht nur zu sehen", async ({ page }) => {
    const name = `issue-state-${Date.now()}`;
    const repo = `/repos/${ADMIN.username}/${name}`;
    try {
      await admin("POST", "/user/repos", { name, auto_init: true });
      await admin("POST", `${repo}/issues`, { title: "Rules" });
      await admin("POST", `${repo}/issues/1/pin`);
      await admin("PUT", `${repo}/issues/1/lock`, { reason: "Spam" });
      await page.goto(`/${ADMIN.username}/${name}/issues/1`);
      await expect(page.locator("header").getByText("Locked", { exact: true })).toBeVisible();
      await expect(page.locator("header").getByText("Pinned", { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: /conversation|(Pin|Unpin) issue/ })).toHaveCount(0);

      await admin("PUT", `${repo}/collaborators/${SEED.user}`, { permission: "write" });
      await page.reload();
      await expect(button(page, "Unlock conversation")).toBeVisible();
      await expect(button(page, "Unpin issue")).toHaveCount(0);
    } finally {
      await admin("DELETE", repo);
    }
  });
});
