import { expect, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { ADMIN } from "./forgejo.ts";
import { SEED } from "./seed.ts";
import { aliceRepo } from "./seed-settings.ts";

/** Abhängigkeiten zwischen Issues gegen das echte Forgejo, in eigenen Repos */

const admin = api();

test.describe("als alice", () => {
  test.use({ storageState: ALICE_STATE });

  test("Abhängigkeiten setzen, Schließen scheitert mit Grund, entfernen", async ({ page }) => {
    const name = await aliceRepo(admin, "deps");
    const other = await aliceRepo(admin, "deps-other");
    const repo = `/repos/${SEED.user}/${name}`;
    const add = async (ref: string, direction = "Blocked by") => {
      await page.getByLabel("Direction").selectOption(direction);
      await page.getByLabel("Issue or pull request").fill(ref);
      await page.getByRole("button", { name: "Add", exact: true }).click();
    };
    try {
      for (const title of ["Release", "Fix crash", "Announce"]) await admin("POST", `${repo}/issues`, { title });
      await admin("POST", `/repos/${SEED.user}/${other}/issues`, { title: "Upstream" });
      await page.goto(`/${SEED.user}/${name}/issues/1`);
      const open = page.getByRole("button", { name: "Add dependency" });
      await open.click();
      const dialog = page.getByRole("dialog", { name: "Add dependency" });
      await add("nope");
      await expect(dialog.getByText("Enter a number such as #12")).toBeVisible();
      await add("#1");
      await expect(dialog.getByText("It cannot depend on itself.")).toBeVisible();
      await add(`https://github.com/${SEED.user}/${name}/issues/2`);
      await expect(dialog.getByText("Enter a number such as #12")).toBeVisible();
      await add("99");
      await expect(dialog.getByText("There is no such issue")).toBeVisible();
      await add("#2");
      await expect(dialog).toHaveCount(0);
      const blockedBy = page.getByRole("list", { name: "Blocked by" });
      await expect(blockedBy.getByRole("link", { name: "Fix crash #2" })).toBeVisible();
      await expect(page.getByText("added a dependency:")).toBeVisible();

      await open.click();
      await add("#2", "Blocks");
      await expect(dialog.getByText("The two are already linked.")).toBeVisible();
      await add("3", "Blocks");
      await expect(page.getByRole("list", { name: "Blocks" }).getByRole("link", { name: "Announce #3" })).toBeVisible();
      await open.click();
      await add(`${SEED.user}/${other}#1`);
      await expect(blockedBy.getByRole("link", { name: `Upstream ${SEED.user}/${other}#1` })).toBeVisible();
      expect((await admin<{ number: number }[]>("GET", `${repo}/issues/3/dependencies`)).map((i) => i.number)).toEqual([
        1,
      ]);

      // Der Kommentar ist gespeichert, nur das Schließen scheitert: kein zweites Mal beim nächsten Versuch
      await page.getByRole("textbox", { name: "New comment" }).fill("Shipping it");
      await page.getByRole("button", { name: "Close with comment" }).click();
      await expect(page.getByRole("alert")).toContainText("Something that blocks this is still open.");
      await expect(page.locator("article").filter({ hasText: "Shipping it" })).toHaveCount(1);
      await expect(page.getByRole("textbox", { name: "New comment" })).toHaveValue("");

      // Der Blocker geht zu; zurück über den Link steht der neue Zustand da
      await blockedBy.getByRole("link", { name: "Fix crash #2" }).click();
      await expect(page.getByRole("heading", { name: "Fix crash" })).toBeVisible();
      await page.getByRole("button", { name: "Close issue" }).click();
      await expect(page.getByText("closed this issue")).toBeVisible();
      await page.getByRole("list", { name: "Blocks" }).getByRole("link", { name: "Release #1" }).click();
      await expect(page.getByRole("heading", { name: "Release" })).toBeVisible();
      await expect(
        blockedBy.getByRole("listitem").filter({ hasText: "Fix crash" }).getByRole("img", { name: "Closed" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Close issue" }).click();
      await expect(page.getByRole("alert")).toContainText("Something that blocks this is still open.");

      await page.getByRole("button", { name: "Remove dependency on #2" }).press("Enter");
      await expect(page.getByRole("button", { name: "Remove dependency on #2" })).toHaveCount(0);
      await expect(open).toBeFocused();
      // Der Blocker im anderen Repo ist noch offen
      await expect(page.getByRole("alert")).toBeVisible();
      await page.getByRole("button", { name: `Remove dependency on ${SEED.user}/${other}#1` }).click();
      await expect(blockedBy).toHaveCount(0);
      await expect(page.getByRole("alert")).toHaveCount(0);
      await page.getByRole("button", { name: "Close issue" }).click();
      await expect(page.getByText("closed this issue")).toBeVisible();
    } finally {
      await admin("DELETE", repo);
      await admin("DELETE", `/repos/${SEED.user}/${other}`);
    }
  });

  test("kommt inzwischen ein Blocker dazu, nennt „Close with comment“ den Grund", async ({ page }) => {
    const name = await aliceRepo(admin, "deps-stale");
    const repo = `/repos/${SEED.user}/${name}`;
    const alert = page.getByRole("alert");
    const editor = page.getByRole("textbox", { name: "New comment" });
    try {
      for (const title of ["One", "Two"]) await admin("POST", `${repo}/issues`, { title });
      await page.goto(`/${SEED.user}/${name}/issues/1`);
      await editor.fill("Done");
      await admin("POST", `${repo}/issues/1/dependencies`, { owner: SEED.user, repo: name, index: 2 });
      await page.getByRole("button", { name: "Close with comment" }).click();
      await expect(alert).toContainText("Something that blocks this is still open.");
      await expect(page.getByRole("list", { name: "Blocked by" })).toBeVisible();
      await editor.fill("Later");
      await page.getByRole("button", { name: "Comment", exact: true }).click();
      await expect(editor).toHaveValue("");
      await expect(alert).toHaveCount(0);
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("ist der Blocker gemergt, lässt sich der wartende Pull Request gleich mergen", async ({ page }) => {
    const name = await aliceRepo(admin, "deps-merge");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      for (const branch of ["first", "second"]) {
        const content = Buffer.from(branch).toString("base64");
        await admin("POST", `${repo}/contents/${branch}.txt`, { content, message: branch, new_branch: branch });
        await admin("POST", `${repo}/pulls`, { title: branch, head: branch, base: "main" });
      }
      await admin("POST", `${repo}/issues/2/dependencies`, { owner: SEED.user, repo: name, index: 1 });
      await page.goto(`/${SEED.user}/${name}/pulls/2`);
      await expect(page.getByText("Blocked by an open dependency")).toBeVisible();
      await page.getByRole("list", { name: "Blocked by" }).getByRole("link", { name: "first #1" }).click();
      const panel = page.getByRole("region", { name: "Merge" });
      await panel.getByRole("button", { name: "Merge", exact: true }).click();
      await panel.getByRole("button", { name: "Confirm merge" }).click();
      await expect(page.locator("header").getByText("Merged", { exact: true })).toBeVisible();
      await page.getByRole("list", { name: "Blocks" }).getByRole("link", { name: "second #2" }).click();
      await expect(page.getByRole("heading", { name: "second" })).toBeVisible();
      await expect(page.getByText("Blocked by an open dependency")).toHaveCount(0);
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("was die Person nicht lesen darf, steht nur als Zahl da", async ({ page }) => {
    const name = `deps-hidden-${Date.now()}`;
    const secret = `${name}-secret`;
    try {
      await admin("POST", "/user/repos", { name, auto_init: true });
      await admin("POST", "/user/repos", { name: secret, auto_init: true, private: true });
      for (const repo of [name, secret])
        await admin("POST", `/repos/${ADMIN.username}/${repo}/issues`, { title: repo });
      await admin("POST", `/repos/${ADMIN.username}/${name}/issues/1/dependencies`, {
        owner: ADMIN.username,
        repo: secret,
        index: 1,
      });
      await admin("PUT", `/repos/${ADMIN.username}/${name}/collaborators/${SEED.user}`, { permission: "write" });
      await page.goto(`/${ADMIN.username}/${name}/issues/1`);
      await expect(page.getByText("1 more in repositories you can't see")).toBeVisible();
      await expect(page.getByRole("button", { name: /Remove dependency/ })).toHaveCount(0);
      await expect(page.locator('a[href="/issues/0"]')).toHaveCount(0);
    } finally {
      for (const repo of [name, secret]) await admin("DELETE", `/repos/${ADMIN.username}/${repo}`);
    }
  });

  test("ein Pull Request mit offener Abhängigkeit nennt sie statt des Merges", async ({ page }) => {
    const name = await aliceRepo(admin, "deps-pull");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      const content = Buffer.from("x").toString("base64");
      await admin("POST", `${repo}/contents/x.txt`, { content, message: "x", new_branch: "topic" });
      await admin("POST", `${repo}/pulls`, { title: "Topic", head: "topic", base: "main" });
      await admin("POST", `${repo}/issues`, { title: "First" });
      await admin("POST", `${repo}/issues/1/dependencies`, { owner: SEED.user, repo: name, index: 2 });
      await page.goto(`/${SEED.user}/${name}/pulls/1`);
      await expect(page.getByText("Blocked by an open dependency")).toBeVisible();
      await expect(page.getByRole("button", { name: /^Merge/ })).toHaveCount(0);
      await admin("PATCH", `${repo}/issues/2`, { state: "closed" });
      await page.reload();
      await expect(page.getByRole("button", { name: /^Merge/ })).toBeVisible();
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("ohne Abhängigkeiten im Repo fehlt der Abschnitt", async ({ page }) => {
    const name = await aliceRepo(admin, "no-deps");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      await admin("POST", `${repo}/issues`, { title: "Alone" });
      await admin("PATCH", repo, {
        internal_tracker: {
          enable_time_tracker: true,
          allow_only_contributors_to_track_time: true,
          enable_issue_dependencies: false,
        },
      });
      await page.goto(`/${SEED.user}/${name}/issues/1`);
      await expect(page.getByRole("button", { name: "Edit due date" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Dependencies" })).toHaveCount(0);
    } finally {
      await admin("DELETE", repo);
    }
  });
});
