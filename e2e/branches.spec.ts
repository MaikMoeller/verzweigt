import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { SEED } from "./seed.ts";
import { writeFile } from "./seed-pulls.ts";
import { aliceRepo, createUser } from "./seed-settings.ts";

/**
 * Branches anlegen und löschen, Branch beim Merge löschen und Reviews anfordern, gegen das echte Forgejo. Jeder Test
 * arbeitet in einem eigenen Repo von alice; acme/showcase liest nur der Test ohne Anmeldung.
 */

const admin = api();

const branchList = (page: Page) => page.getByRole("list", { name: "Branches of the repository" });
const row = (page: Page, name: string) =>
  branchList(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name, exact: true }) });

test("ohne Anmeldung: Liste mit Standard-Branch, ohne Knöpfe", async ({ page }) => {
  await page.goto(`/${SEED.org}/${SEED.repo}`);
  await page.getByRole("link", { name: "Branches", exact: true }).click();
  await expect(page).toHaveURL(`/${SEED.org}/${SEED.repo}/branches`);
  await expect(row(page, "main").getByText("Default")).toBeVisible();
  await expect(row(page, SEED.branch)).toBeVisible();
  await expect(page.getByRole("button", { name: "New branch" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Delete branch/ })).toHaveCount(0);
});

test.describe("als alice", () => {
  test.use({ storageState: ALICE_STATE });

  test("Branch anlegen, Fehler als Meldung, geschützte und Standard-Branch bleiben, löschen", async ({ page }) => {
    const name = await aliceRepo(admin, "branches");
    const repo = `/repos/${SEED.user}/${name}`;
    await admin("POST", `${repo}/branches`, { new_branch_name: "keep", old_ref_name: "main" });
    await admin("POST", `${repo}/branch_protections`, { rule_name: "keep" });
    try {
      await page.goto(`/${SEED.user}/${name}/branches`);
      await expect(row(page, "keep").getByText("Protected")).toBeVisible();
      await expect(page.getByRole("button", { name: "Delete branch keep" })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Delete branch main" })).toHaveCount(0);

      await page.getByRole("button", { name: "New branch" }).click();
      const form = page.getByRole("form", { name: "New branch" });
      await expect(form.getByLabel("From branch, tag or commit")).toHaveValue("main");
      await form.getByLabel("Branch name").fill("feature/one");
      await form.getByRole("button", { name: "Create branch" }).click();
      await expect(form.getByRole("status")).toHaveText("Branch feature/one created.");
      await expect(row(page, "feature/one")).toBeVisible();

      // Derselbe Name noch einmal: Forgejo antwortet 409
      await form.getByLabel("Branch name").fill("feature/one");
      await form.getByRole("button", { name: "Create branch" }).click();
      await expect(form.getByRole("alert")).toHaveText("A branch or tag with this name already exists.");

      await form.getByLabel("Branch name").fill("feature/two");
      await form.getByLabel("From branch, tag or commit").fill("no-such-ref");
      await form.getByRole("button", { name: "Create branch" }).click();
      await expect(form.getByRole("alert")).toHaveText("There is no branch, tag or commit with this name.");

      await page.getByRole("button", { name: "Delete branch feature/one" }).click();
      await expect(page.getByRole("dialog", { name: "Delete branch feature/one?" })).toBeVisible();
      await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
      await expect(row(page, "feature/one")).toHaveCount(0);
      await expect(admin("GET", `${repo}/branches/feature%2Fone`)).rejects.toThrow(/404/);
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("Merge mit „Branch danach löschen“ entfernt den Kopf-Branch", async ({ page }) => {
    const name = await aliceRepo(admin, "merge-delete");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      await writeFile(admin, {
        repo,
        branch: "topic",
        from: "main",
        path: "notes.md",
        content: "Merged and gone.\n",
        message: "Add notes",
      });
      const pull = await admin<{ number: number }>("POST", `${repo}/pulls`, {
        title: "Delete after merge",
        head: "topic",
        base: "main",
      });
      await page.goto(`/${SEED.user}/${name}/pulls/${pull.number}`);
      await page.getByLabel("Delete the branch topic afterwards").check();
      await page.getByRole("button", { name: "Merge", exact: true }).click();
      await page.getByRole("button", { name: "Confirm merge" }).click();
      await expect(page.getByText("Merged", { exact: true }).first()).toBeVisible();
      await expect(async () => {
        await expect(admin("GET", `${repo}/branches/topic`)).rejects.toThrow(/404/);
      }).toPass();
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("Review anfordern und Anfrage zurücknehmen", async ({ page }) => {
    const carol = await createUser(admin, "carol");
    const name = await aliceRepo(admin, "reviewers");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      await admin("PUT", `${repo}/collaborators/${carol}`, { permission: "read" });
      await writeFile(admin, {
        repo,
        branch: "topic",
        from: "main",
        path: "notes.md",
        content: "Please review.\n",
        message: "Add notes",
      });
      const pull = await api(SEED.user)<{ number: number }>("POST", `${repo}/pulls`, {
        title: "Needs a review",
        head: "topic",
        base: "main",
      });
      await page.goto(`/${SEED.user}/${name}/pulls/${pull.number}`);
      const sidebar = page.getByRole("complementary").filter({ hasText: "Reviewers" });
      await expect(sidebar.getByText("No reviews yet")).toBeVisible();

      await sidebar.getByRole("button", { name: "Request a review" }).click();
      const picker = page.getByRole("group", { name: "Request a review" });
      // Die Autorin bietet die Auswahl nicht an: Forgejo lehnt sie als Reviewer ab
      await expect(picker.getByRole("button", { name: carol })).toBeVisible();
      await expect(picker.getByRole("button", { name: SEED.user, exact: true })).toHaveCount(0);
      await picker.getByRole("button", { name: carol }).click();
      const entry = sidebar.getByRole("listitem").filter({ hasText: carol });
      await expect(entry.getByRole("img", { name: "Review requested" })).toBeVisible();
      await expect(picker.getByRole("button", { name: carol })).toHaveAttribute("aria-pressed", "true");
      const requested = await admin<{ requested_reviewers: { login: string }[] }>(
        "GET",
        `${repo}/pulls/${pull.number}`,
      );
      expect(requested.requested_reviewers.map((user) => user.login)).toEqual([carol]);

      await picker.getByRole("button", { name: carol }).click();
      await expect(sidebar.getByText("No reviews yet")).toBeVisible();
      await expect(picker.getByRole("button", { name: carol })).toHaveAttribute("aria-pressed", "false");
    } finally {
      await admin("DELETE", repo);
      await admin("DELETE", `/admin/users/${carol}`);
    }
  });
});

test("die Auswahl kennt auch bei über 100 Tags jeden", async ({ page }) => {
  test.setTimeout(60_000);
  const name = await aliceRepo(admin, "many-tags");
  const repo = `/repos/${SEED.user}/${name}`;
  try {
    await admin("PATCH", repo, { private: false });
    const names = Array.from({ length: 105 }, (_, index) => `v${index}`);
    // Nacheinander: Auf einmal bremsen sie Forgejo so, dass gleichzeitig laufende Tests in ihre Zeitgrenze kommen
    for (const tag_name of names) await admin("POST", `${repo}/tags`, { tag_name, target: "main" });
    await page.goto(`/${SEED.user}/${name}`);
    await page.getByRole("button", { name: /^Switch branch or tag/ }).click();
    await expect(page.getByRole("option", { name: /^v\d+$/ })).toHaveCount(names.length);
    await expect(page.getByText("Only some of them are listed.")).toHaveCount(0);
  } finally {
    await admin("DELETE", repo);
  }
});
