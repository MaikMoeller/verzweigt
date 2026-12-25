import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { ADMIN } from "./forgejo.ts";
import { FORGEJO_URL } from "./ports.ts";
import { SEED } from "./seed.ts";
import { ISSUES } from "./seed-issues.ts";
import { aliceRepo, createUser } from "./seed-settings.ts";

/** Issues, Dashboard, Benachrichtigungen und Sterne gegen das echte Forgejo; jeder Test legt eigene Issues an */

const REPO = `/${SEED.org}/${SEED.repo}`;

test.describe("ohne Anmeldung", () => {
  test("Liste und Issue sind lesbar, Kommentieren verlangt die Anmeldung", async ({ page }) => {
    await page.goto(`${REPO}/issues`);
    await expect(page.getByRole("link", { name: ISSUES.crash.title })).toBeVisible();
    await expect(page.getByRole("link", { name: "New issue" })).toHaveCount(0);

    await page.getByRole("link", { name: ISSUES.crash.title }).click();
    await expect(page.getByRole("heading", { name: ISSUES.crash.title })).toBeVisible();
    await expect(page.getByText("I can reproduce this on")).toBeVisible();
    await expect(page.getByText("to comment.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
  });

  test("Filter nach Label, Zustand und Meilenstein", async ({ page }) => {
    await page.goto(`${REPO}/issues?label=bug`);
    await expect(page.getByRole("link", { name: ISSUES.crash.title })).toBeVisible();
    await expect(page.getByRole("link", { name: ISSUES.darkMode.title })).toHaveCount(0);
    await page.getByRole("button", { name: "Remove filter" }).click();
    await expect(page.getByRole("link", { name: ISSUES.darkMode.title })).toBeVisible();

    await page.getByRole("button", { name: /Closed/ }).click();
    await expect(page.getByRole("link", { name: ISSUES.typo.title })).toBeVisible();

    await page.goto(`${REPO}/milestones`);
    await page.getByRole("link", { name: ISSUES.milestone }).click();
    await expect(page.getByRole("link", { name: ISSUES.crash.title })).toBeVisible();
  });

  test("ohne Anmeldung leitet „Neues Issue“ zu Forgejo", async ({ page }) => {
    await page.goto(`${REPO}/issues/new`);
    await expect(page.locator("#user_name")).toBeVisible();
  });
});

test.describe("als alice", () => {
  test.use({ storageState: ALICE_STATE });

  async function newIssue(page: Page, title: string) {
    await page.goto(`${REPO}/issues`);
    await page.getByRole("link", { name: "New issue" }).click();
    await page.getByLabel("Title").fill(title);
    await page.getByRole("textbox", { name: "Description" }).fill("Steps to reproduce:\n\n1. Open it");
    await page.getByRole("button", { name: "Create issue" }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }

  test("Issue anlegen, kommentieren, Kommentar bearbeiten, schließen und wieder öffnen", async ({ page }) => {
    const title = `Flaky build ${Date.now()}`;
    await newIssue(page, title);
    await expect(page.getByRole("listitem").filter({ hasText: "Open it" })).toBeVisible();

    const editor = page.getByRole("textbox", { name: "New comment" });
    await editor.fill("First **comment**");
    await page.getByRole("tab", { name: "Preview" }).click();
    await expect(page.getByRole("tabpanel").locator("strong", { hasText: "comment" })).toBeVisible();
    await page.getByRole("tab", { name: "Write" }).click();
    await page.getByRole("button", { name: "Comment", exact: true }).click();
    await expect(page.locator("article").filter({ hasText: "First comment" })).toBeVisible();

    await page
      .locator("article")
      .filter({ hasText: "First comment" })
      .getByRole("button", { name: "Edit comment" })
      .click();
    await page.getByRole("textbox", { name: "Edit comment" }).fill("Edited comment");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.locator("article").filter({ hasText: "Edited comment" })).toBeVisible();

    await editor.fill("Fixed on main");
    await page.getByRole("button", { name: "Close with comment" }).click();
    await expect(page.getByText("closed this issue")).toBeVisible();
    await expect(page.locator("header").getByText("Closed", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Reopen issue" }).click();
    await expect(page.getByText("reopened this issue")).toBeVisible();
  });

  test("Titel, Labels und Meilenstein setzen", async ({ page }) => {
    const title = `Slow search ${Date.now()}`;
    await newIssue(page, title);

    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page.getByRole("textbox", { name: "Title" }).fill(`${title} (renamed)`);
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { name: `${title} (renamed)` })).toBeVisible();
    await expect(page.getByText(/changed the title from/)).toBeVisible();

    await page.getByRole("button", { name: "Edit labels" }).click();
    await page.getByRole("button", { name: "bug" }).click();
    await expect(page.getByRole("button", { name: "bug" })).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(page.getByText("added the label")).toBeVisible();

    await page.getByRole("button", { name: "Edit milestone" }).click();
    await page.getByRole("button", { name: ISSUES.milestone }).click();
    await page.keyboard.press("Escape");
    await expect(page.getByText(`added this to the ${ISSUES.milestone} milestone`)).toBeVisible();

    await page.goto(`${REPO}/issues?label=bug`);
    await expect(page.getByRole("link", { name: `${title} (renamed)` })).toBeVisible();
  });

  test("Zuständige setzen und entfernen", async ({ page }) => {
    await newIssue(page, `Assign me ${Date.now()}`);
    await expect(page.getByText("No one assigned")).toBeVisible();

    await page.getByRole("button", { name: "Edit assignees" }).click();
    // Nicht alice: Der Test zu „Meine Issues“ erwartet, dass ihr nichts zugewiesen ist
    const admin = page.getByRole("button", { name: ADMIN.username, exact: true });
    await expect(admin).toHaveAttribute("aria-pressed", "false");
    await admin.click();
    await expect(admin).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("list", { name: "Assignees" }).getByText(ADMIN.username)).toBeVisible();
    await expect(page.getByText(` assigned ${ADMIN.username}`)).toBeVisible();

    await page.getByRole("button", { name: "Edit assignees" }).click();
    await admin.click();
    await expect(admin).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Escape");
    await expect(page.getByText("No one assigned")).toBeVisible();
    await expect(page.getByText(`unassigned ${ADMIN.username}`)).toBeVisible();
  });

  test("Frist setzen, überfällig sehen und entfernen", async ({ page }) => {
    await newIssue(page, `Due soon ${Date.now()}`);
    await expect(page.getByText("No due date")).toBeVisible();

    const edit = page.getByRole("button", { name: "Edit due date" });
    const day = page.getByRole("dialog", { name: "Edit due date" }).getByLabel("Due date");
    await edit.click();
    await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();
    await day.fill("2099-03-04");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Mar 4, 2099")).toBeVisible();
    await expect(page.getByText("Overdue")).toHaveCount(0);
    await expect(page.getByText("set the due date")).toHaveCount(1);

    await edit.click();
    await expect(day).toHaveValue("2099-03-04");
    await day.fill("2020-03-04");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Overdue")).toBeVisible();

    await edit.click();
    await page.getByRole("button", { name: "Remove" }).click();
    await expect(page.getByText("No due date")).toBeVisible();
    await expect(page.getByText("removed the due date")).toBeVisible();
  });

  test("Zuweisen behält Zuständige, die jemand anderes inzwischen gesetzt hat, und den Fokus", async ({ page }) => {
    const admin = api();
    const name = await aliceRepo(admin, "assignees");
    const repo = `/repos/${SEED.user}/${name}`;
    // Nicht alice, siehe oben
    const helper = await createUser(admin, "helper");
    try {
      for (const login of [helper, ADMIN.username])
        await admin("PUT", `${repo}/collaborators/${login}`, { permission: "write" });
      await admin("POST", `${repo}/issues`, { title: "Both" });
      await page.goto(`/${SEED.user}/${name}/issues/1`);
      const edit = page.getByRole("button", { name: "Edit assignees" });
      const option = page.getByRole("button", { name: ADMIN.username, exact: true });
      await edit.click();
      await expect(option).toHaveAttribute("aria-pressed", "false");
      await admin("PATCH", `${repo}/issues/1`, { assignees: [helper] });
      await option.focus();
      await page.keyboard.press("Enter");
      await expect(option).toHaveAttribute("aria-pressed", "true");
      await expect(option).toBeFocused();
      const issue = await admin<{ assignees: { login: string }[] }>("GET", `${repo}/issues/1`);
      expect(issue.assignees.map((person) => person.login).sort()).toEqual([ADMIN.username, helper].sort());
    } finally {
      await admin("DELETE", repo);
      await admin("DELETE", `/admin/users/${helper}`);
    }
  });

  test("ein abgelehnter Kommentar behält Text und Meldung", async ({ page }) => {
    const admin = api();
    const name = `comment-locked-${Date.now()}`;
    const repo = `/repos/${ADMIN.username}/${name}`;
    try {
      await admin("POST", "/user/repos", { name, auto_init: true });
      await admin("POST", `${repo}/issues`, { title: "Locked meanwhile" });
      await page.goto(`/${ADMIN.username}/${name}/issues/1`);
      const editor = page.getByRole("textbox", { name: "New comment" });
      await editor.fill("A long answer");
      await admin("PUT", `${repo}/issues/1/lock`, { reason: "Off-topic" });
      await page.getByRole("button", { name: "Comment", exact: true }).click();
      await expect(page.getByRole("alert")).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(editor).toHaveValue("A long answer");
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("scheitert die Frist nach dem Schließen der Auswahl, steht der Grund im Abschnitt", async ({ page }) => {
    const admin = api();
    const name = await aliceRepo(admin, "due-error");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      await admin("POST", `${repo}/issues`, { title: "Late" });
      await page.goto(`/${SEED.user}/${name}/issues/1`);
      await page.getByRole("button", { name: "Edit due date" }).click();
      await page.getByRole("dialog", { name: "Edit due date" }).getByLabel("Due date").fill("2099-03-04");
      const closed = Promise.withResolvers<void>();
      await page.route("**/_serverFn/**", async (route) => {
        if (route.request().method() === "POST") {
          await closed.promise;
          // Forgejo lehnt Änderungen am archivierten Repo ab
          await admin("PATCH", repo, { archived: true });
        }
        await route.continue();
      });
      await page.getByRole("button", { name: "Save" }).click();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      closed.resolve();
      await expect(page.getByRole("alert")).toBeVisible();
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("ein Verweis zum nächsten Issue nimmt offene Formulare nicht mit", async ({ page }) => {
    const admin = api();
    const name = await aliceRepo(admin, "issue-switch");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      for (const title of ["First", "Second"]) await admin("POST", `${repo}/issues`, { title });
      await admin("POST", `${repo}/issues/2/comments`, { body: "see #1" });
      await page.goto(`/${SEED.user}/${name}/issues/1`);
      await page.getByRole("button", { name: "Edit", exact: true }).click();
      await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue("First");
      await page.getByRole("link", { name: /Second/ }).click();
      await expect(page.getByRole("heading", { name: "Second" })).toBeVisible();
      await expect(page.getByRole("textbox", { name: "Title" })).toHaveCount(0);
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("Zuständige und Frist eines Pull Requests, geschlossen nicht überfällig", async ({ page }) => {
    const admin = api();
    const name = await aliceRepo(admin, "due-pull");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      const content = Buffer.from("x").toString("base64");
      await admin("POST", `${repo}/contents/x.txt`, { content, message: "x", new_branch: "topic" });
      await admin("POST", `${repo}/pulls`, { title: "Topic", head: "topic", base: "main" });
      await page.goto(`/${SEED.user}/${name}/pulls/1`);
      await page.getByRole("button", { name: "Edit assignees" }).click();
      const alice = page.getByRole("button", { name: SEED.user, exact: true });
      await alice.click();
      await expect(alice).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Edit due date" }).click();
      await page.getByRole("dialog", { name: "Edit due date" }).getByLabel("Due date").fill("2020-03-04");
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByText("Overdue")).toBeVisible();
      await admin("PATCH", `${repo}/pulls/1`, { state: "closed" });
      await page.reload();
      await expect(page.getByText("Mar 4, 2020")).toBeVisible();
      await expect(page.getByText("Overdue")).toHaveCount(0);
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("ohne Schreibrecht sind Zuständige und Frist nur zu sehen", async ({ page }) => {
    const admin = api();
    const repo = `readonly-${Date.now()}`;
    await admin("POST", "/user/repos", { name: repo, auto_init: true });
    try {
      await admin("POST", `/repos/${ADMIN.username}/${repo}/issues`, {
        title: "Look only",
        assignees: [ADMIN.username],
        due_date: "2099-03-04T23:59:59Z",
      });
      await page.goto(`/${ADMIN.username}/${repo}/issues/1`);
      await expect(page.getByRole("list", { name: "Assignees" }).getByText(ADMIN.username)).toBeVisible();
      await expect(page.getByText("Mar 4, 2099")).toBeVisible();
      await expect(page.getByRole("button", { name: /^Edit (assignees|due date)$/ })).toHaveCount(0);
    } finally {
      await admin("DELETE", `/repos/${ADMIN.username}/${repo}`);
    }
  });

  test("Meine Issues zeigen, was alice eröffnet hat", async ({ page }) => {
    await page.goto("/issues");
    await expect(page.getByRole("link", { name: ISSUES.darkMode.title })).toBeVisible();
    await expect(page.getByText(`${SEED.org}/${SEED.repo}`).first()).toBeVisible();
    await page.getByRole("link", { name: "Assigned" }).click();
    await expect(page.getByText("No issues")).toBeVisible();
  });

  test("Dashboard mit Aktivität und eigenen Repos", async ({ page }) => {
    // Der Feed zeigt die neuesten 20 Einträge von alice; dieser gehört dazu, sobald Forgejo ihn eingetragen hat
    await api(SEED.user)("POST", `/repos/${SEED.org}/${SEED.repo}/issues`, { title: `Feed ${Date.now()}` });
    await expect(async () => {
      await page.goto("/");
      await expect(page.getByText("opened issue").first()).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByRole("link", { name: new RegExp(`${SEED.org}/${SEED.repo}#\\d+`) }).first()).toBeVisible();
    await page.getByRole("link", { name: "Explore" }).click();
    await expect(page).toHaveURL(/\/explore$/);
  });

  test("Benachrichtigung lesen", async ({ page }) => {
    // alice eröffnet ein Issue, der Administrator antwortet über die API: alice bekommt eine Benachrichtigung
    const title = `Question ${Date.now()}`;
    await newIssue(page, title);
    const number = page.url().split("/").at(-1);
    const reply = await fetch(`${FORGEJO_URL}/api/v1/repos/${SEED.org}/${SEED.repo}/issues/${number}/comments`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${ADMIN.username}:${ADMIN.password}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ body: "Answered." }),
    });
    expect(reply.status).toBe(201);

    // Forgejo legt Benachrichtigungen in einer Warteschlange an; bis dahin neu laden
    await expect(async () => {
      await page.goto("/notifications");
      await expect(page.getByRole("link", { name: title })).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 30_000 });
    await expect(page.getByRole("link", { name: /Notifications.*unread/ })).toBeVisible();
    await page.getByRole("link", { name: title }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page.goto("/notifications");
    await expect(page.getByRole("link", { name: title })).toHaveCount(0);
    await page.getByRole("link", { name: "All", exact: true }).click();
    await expect(page.getByRole("link", { name: title })).toBeVisible();
  });

  test("Stern setzen und wieder entfernen, beobachten", async ({ page }) => {
    await page.goto(`/${SEED.org}/${SEED.mirror}`);
    const star = page.getByRole("button", { name: /^Star/ });
    await expect(star).toHaveAttribute("aria-pressed", "false");
    await star.click();
    await expect(star).toHaveAttribute("aria-pressed", "true");
    await expect(star).toContainText("1");
    await star.click();
    await expect(star).toHaveAttribute("aria-pressed", "false");

    const watch = page.getByRole("button", { name: "Watch" });
    const before = await watch.getAttribute("aria-pressed");
    await watch.click();
    await expect(watch).not.toHaveAttribute("aria-pressed", before ?? "");
    await watch.click();
    await expect(watch).toHaveAttribute("aria-pressed", before ?? "");
  });
});
