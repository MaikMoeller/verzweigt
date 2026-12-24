import { expect, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { ADMIN } from "./forgejo.ts";
import { SEED } from "./seed.ts";
import { aliceRepo } from "./seed-settings.ts";
import { BUG_TEMPLATE, seedTemplates } from "./seed-templates.ts";

/** Vorlagen beim Anlegen eines Issues gegen das echte Forgejo, in eigenen Repos */

const admin = api();

test.describe("als alice", () => {
  test.use({ storageState: ALICE_STATE });

  test("Formular ausfüllen: Pflichtfelder, Markdown wie in Forgejo, Labels der Vorlage", async ({ page }) => {
    const name = await aliceRepo(admin, "templates");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      await seedTemplates(admin, repo);
      await admin("POST", `${repo}/labels`, { name: "bug", color: "#ff0000" });
      await page.goto(`/${SEED.user}/${name}/issues`);
      await page.getByRole("link", { name: "New issue" }).click();
      const choices = page.getByRole("list", { name: "Templates" });
      await expect(choices.getByRole("link", { name: /Chat/ })).toHaveAttribute("href", "https://example.org/chat");
      await expect(choices.getByRole("listitem")).toHaveCount(3);
      await choices.getByRole("link", { name: /Bug report/ }).click();

      const title = page.getByRole("textbox", { name: "Title" });
      await expect(title).toHaveValue("[Bug] ");
      const intro = page.getByRole("paragraph").filter({ hasText: "Thanks for reporting!" });
      await expect(intro).toBeVisible();
      // Formulare rendert Forgejo wie Dateien: ohne <br> und ohne Verweise
      await expect(intro.getByRole("link")).toHaveCount(0);
      await expect(intro.locator("br")).toHaveCount(0);
      await title.fill("[Bug] Crash");
      const version = page.getByRole("textbox", { name: "Version" });
      await version.fill("1");
      await page.getByRole("button", { name: "Create issue" }).click();
      await expect(version).toBeFocused();
      await expect(page.getByText("This doesn't have the expected format.")).toBeVisible();
      await expect(page.getByText("This is required.")).toHaveCount(3);
      await expect(page.getByRole("link", { name: "guide" })).toHaveAttribute("href", "https://example.org/guide");

      await version.fill("v2");
      await page.getByRole("textbox", { name: "Log" }).fill("$ run\nboom\n\n");
      await page.getByRole("combobox", { name: "OS" }).selectOption("macOS");
      await page.getByRole("button", { name: "Create issue" }).click();
      await expect(page.getByRole("checkbox", { name: "Firefox" })).toBeFocused();
      await page.getByRole("checkbox", { name: "Chrome" }).check();
      await page.getByRole("checkbox", { name: "Firefox" }).check();
      await page.getByRole("checkbox", { name: /I searched/ }).check();
      await page.getByRole("button", { name: "Create issue" }).click();
      await expect(page).toHaveURL(new RegExp(`/${name}/issues/1$`));
      const issue = await admin<{ title: string; body: string; ref: string; labels: { name: string }[] }>(
        "GET",
        `${repo}/issues/1`,
      );
      expect(issue.title).toBe("[Bug] Crash");
      expect(issue.labels.map((label) => label.name)).toEqual(["bug"]);
      expect(issue.body).toBe(
        "### Version\n\nv2\n\n### Log\n\n```shell\n$ run\nboom\n```\n\n### OS\n\nmacOS\n\n### Browsers\n\nFirefox, Chrome\n\n" +
          "### Before you send\n\n- [x] I searched the existing issues\n- [ ] I can help, see the [guide](https://example.org/guide)\n\n",
      );
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("Markdown-Vorlage füllt den Text, leere Issues nur, wenn das Repo sie erlaubt", async ({ page }) => {
    const name = await aliceRepo(admin, "templates-md");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      await seedTemplates(admin, repo);
      await page.goto(`/${SEED.user}/${name}/issues/new?template=blank`);
      await page
        .getByRole("list", { name: "Templates" })
        .getByRole("link", { name: /Feature/ })
        .click();
      await expect(page.getByRole("textbox", { name: "Description" })).toHaveValue(/^## What should change\?/);
      await page.getByRole("link", { name: "Choose another template" }).click();
      await expect(page.getByRole("list", { name: "Templates" })).toBeVisible();
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("beim Wechsel des Repos bleibt nichts vom alten Formular", async ({ page }) => {
    const names = [await aliceRepo(admin, "templates-a"), await aliceRepo(admin, "templates-b")];
    const query = `issues/new?template=${encodeURIComponent(BUG_TEMPLATE)}`;
    try {
      for (const name of names) await seedTemplates(admin, `/repos/${SEED.user}/${name}`);
      const version = page.getByRole("textbox", { name: "Version" });
      await page.goto(`/${SEED.user}/${names[0]}/${query}`);
      await version.fill("v9");
      page.on("dialog", (dialog) => dialog.accept());
      // Direkt von Formular zu Formular, ohne Seite dazwischen; history.push bemerkt der Router
      await page.evaluate((path) => {
        history.pushState(history.state, "", path);
        dispatchEvent(new PopStateEvent("popstate"));
      }, `/${SEED.user}/${names[1]}/${query}`);
      await expect(page.getByRole("link", { name: names[1] as string, exact: true })).toBeVisible();
      await expect(version).toHaveValue("v1");
    } finally {
      for (const name of names) await admin("DELETE", `/repos/${SEED.user}/${name}`);
    }
  });

  test("ohne Schreibrecht fehlen die Labels, eine unbekannte Vorlage gibt es nicht", async ({ page }) => {
    const name = `templates-read-${Date.now()}`;
    const repo = `/repos/${ADMIN.username}/${name}`;
    await admin("POST", "/user/repos", { name, auto_init: true, readme: "Default" });
    try {
      await seedTemplates(admin, repo);
      await admin("POST", `${repo}/labels`, { name: "bug", color: "#ff0000" });
      const path = `/${ADMIN.username}/${name}/issues/new?template=`;
      await page.goto(path + encodeURIComponent(BUG_TEMPLATE));
      await expect(page.getByRole("textbox", { name: "Version" })).toHaveValue("v1");
      await expect(page.getByText("Labels:")).toHaveCount(0);
      expect((await page.goto(`${path}nope.md`))?.status()).toBe(404);
    } finally {
      await admin("DELETE", repo);
    }
  });
});
