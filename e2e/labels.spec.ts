import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { SEED } from "./seed.ts";
import { aliceRepo } from "./seed-settings.ts";

/**
 * Labels und Meilensteine verwalten, gegen das echte Forgejo. Jeder Test arbeitet in einem eigenen Repo oder einer
 * eigenen Organisation von alice; acme/showcase liest nur der Test ohne Anmeldung.
 */

const admin = api();

type ApiLabel = {
  id: number;
  name: string;
  color: string;
  description: string;
  exclusive: boolean;
  is_archived: boolean;
};
type ApiMilestone = { id: number; title: string; description: string; state: string; due_on: string | null };

const list = (page: Page, name: string) => page.getByRole("list", { name });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function confirmDelete(page: Page, title: string) {
  const dialog = page.getByRole("dialog", { name: title });
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
}

test("ohne Anmeldung: Labels und Meilensteine nur lesend", async ({ page }) => {
  await page.goto(`/${SEED.org}/${SEED.repo}/issues`);
  await page.getByRole("link", { name: "Labels", exact: true }).click();
  await expect(page).toHaveURL(`/${SEED.org}/${SEED.repo}/labels`);
  await expect(list(page, "Labels").getByRole("link", { name: "Open issues with the label bug" })).toBeVisible();
  await expect(button(page, "New label")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^(Edit|Delete) / })).toHaveCount(0);

  await page.goto(`/${SEED.org}/${SEED.repo}/milestones`);
  await expect(page.getByRole("progressbar").first()).toBeVisible();
  await expect(button(page, "New milestone")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^(Edit|Close|Delete) / })).toHaveCount(0);
});

test.describe("als alice", () => {
  test.use({ storageState: ALICE_STATE });

  test("Label anlegen, bearbeiten, am Issue sehen, löschen", async ({ page }) => {
    const name = await aliceRepo(admin, "labels");
    const repo = `/repos/${SEED.user}/${name}`;
    const labels = () => admin<ApiLabel[]>("GET", `${repo}/labels`);
    try {
      await page.goto(`/${SEED.user}/${name}/labels`);
      await expect(page.getByText("No labels")).toBeVisible();
      await button(page, "New label").click();
      const form = page.getByRole("form", { name: "New label" });
      const create = form.getByRole("button", { name: "Create label" });
      await form.getByLabel("Name").fill("priority/high");
      await form.getByLabel("Hex value").fill("nope");
      await expect(form.getByText("Enter a color such as #207de5.")).toBeVisible();
      await expect(create).toBeDisabled();
      await form.getByRole("button", { name: "#e11d21" }).click();
      await form.getByLabel("Description").fill("Do this first");
      await form.getByLabel("Exclusive").check();
      await expect(form.getByText("starting with priority/")).toBeVisible();
      await create.click();
      const row = list(page, "Labels").getByRole("listitem");
      await expect(row).toContainText("priority/high");
      await expect(row).toContainText("Do this first");
      const [created] = await labels();
      expect(created).toMatchObject({ color: "e11d21", exclusive: true, is_archived: false });

      const issue = await admin<{ number: number }>("POST", `${repo}/issues`, { title: "Slow", labels: [created?.id] });
      await row.getByRole("link").click();
      await expect(page.getByRole("link", { name: "Slow" })).toBeVisible();
      // Neu laden: Das Issue kam über die API, die Zahl im Zwischenspeicher weiß davon nichts
      await page.goto(`/${SEED.user}/${name}/labels`);
      await expect(row).toContainText("1 open issue");

      // Umbenennen und archivieren; die übrigen Felder bleiben
      await button(page, "Edit priority/high").click();
      const edit = page.getByRole("form", { name: "Edit priority/high" });
      await edit.getByLabel("Name").fill("priority/urgent");
      await edit.getByLabel("Archived").check();
      await edit.getByRole("button", { name: "Save" }).click();
      // Das offene Formular zeigt Name und „Archived“ schon vor dem Speichern
      await expect(edit).toHaveCount(0);
      await expect(row).toContainText("priority/urgent");
      await expect(row).toContainText("Archived");
      expect((await labels())[0]).toMatchObject({
        name: "priority/urgent",
        color: "e11d21",
        description: "Do this first",
        exclusive: true,
        is_archived: true,
      });
      // Ohne Neuladen: Die Liste der Issues zeigt den neuen Namen
      await page
        .getByRole("navigation")
        .getByRole("link", { name: /^Issues/ })
        .last()
        .click();
      await expect(page.getByText("priority/urgent")).toBeVisible();

      await page.goto(`/${SEED.user}/${name}/labels`);
      await button(page, "Delete priority/urgent").click();
      await confirmDelete(page, "Delete the label priority/urgent?");
      await expect(page.getByText("No labels")).toBeVisible();
      const after = await admin<{ labels: unknown[] }>("GET", `${repo}/issues/${issue.number}`);
      expect(after.labels).toEqual([]);
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("Links zu den Issues: langer Name filtert, Label mit Komma hat keinen Link", async ({ page }) => {
    const name = await aliceRepo(admin, "label-links");
    const repo = `/repos/${SEED.user}/${name}`;
    const long = `imported ${"x".repeat(200)}`;
    const milestone = "m".repeat(250);
    try {
      const { id } = await admin<ApiLabel>("POST", `${repo}/labels`, { name: long, color: "#207de5" });
      await admin("POST", `${repo}/labels`, { name: "area, ui", color: "#207de5" });
      const { id: due } = await admin<ApiMilestone>("POST", `${repo}/milestones`, { title: milestone });
      await admin("POST", `${repo}/issues`, { title: "Slow", labels: [id], milestone: due });
      await admin("POST", `${repo}/issues`, { title: "Other" });
      await page.goto(`/${SEED.user}/${name}/labels`);
      await expect(list(page, "Labels").getByText("area, ui")).toBeVisible();
      // Forgejo trennt den Filter an Kommas, der Link zeigte alle Issues
      await expect(page.getByRole("link", { name: "area, ui" })).toHaveCount(0);
      await page.getByRole("link", { name: `Open issues with the label ${long}` }).click();
      await expect(page.getByRole("link", { name: "Slow" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Other" })).toHaveCount(0);

      await page.goto(`/${SEED.user}/${name}/milestones`);
      await page.getByRole("link", { name: milestone }).click();
      await expect(page.getByRole("link", { name: "Slow" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Other" })).toHaveCount(0);
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("archiviertes Repo: Labels und Meilensteine nur lesend", async ({ page }) => {
    const name = await aliceRepo(admin, "archived-labels");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      await admin("PATCH", repo, { archived: true });
      await page.goto(`/${SEED.user}/${name}/labels`);
      await expect(page.getByText("No labels")).toBeVisible();
      await expect(button(page, "New label")).toHaveCount(0);
      await page.goto(`/${SEED.user}/${name}/milestones`);
      await expect(page.getByText("No milestones")).toBeVisible();
      await expect(button(page, "New milestone")).toHaveCount(0);
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("mehr als eine Seite Labels und ein langer Name aus der API", async ({ page }) => {
    const name = await aliceRepo(admin, "many-labels");
    const repo = `/repos/${SEED.user}/${name}`;
    const long = `imported ${"x".repeat(60)}`;
    try {
      for (const index of Array.from({ length: 101 }, (_, i) => i))
        await admin("POST", `${repo}/labels`, { name: `label-${index}`, color: "#207de5" });
      await admin("POST", `${repo}/labels`, { name: long, color: "#207de5" });
      await page.goto(`/${SEED.user}/${name}/labels`);
      await expect(list(page, "Labels").getByRole("listitem")).toHaveCount(102);
      await button(page, `Edit ${long}`).click();
      const form = page.getByRole("form", { name: `Edit ${long}` });
      await form.getByLabel("Description").fill("From an import");
      await form.getByRole("button", { name: "Save" }).click();
      await expect(form).toHaveCount(0);
      await expect(page.getByText("From an import")).toBeVisible();
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("Labels der Organisation: anlegen und löschen, an ihren Repos wählbar", async ({ page }) => {
    const org = `labels-${Date.now()}`;
    await api(SEED.user)("POST", "/orgs", { username: org });
    try {
      await page.goto(`/org/${org}/settings`);
      await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "Labels" }).click();
      await button(page, "New label").click();
      const form = page.getByRole("form", { name: "New label" });
      await form.getByLabel("Name").fill("security");
      await form.getByRole("button", { name: "Create label" }).click();
      await expect(list(page, "Labels").getByRole("listitem")).toContainText("security");
      expect((await admin<ApiLabel[]>("GET", `/orgs/${org}/labels`)).map((label) => label.name)).toEqual(["security"]);

      // Am Issue eines Repos der Organisation wählbar, archivierte nicht
      const labels = `/orgs/${org}/labels`;
      const retired = await admin<ApiLabel>("POST", labels, { name: "retired", color: "#000000" });
      await admin("PATCH", `${labels}/${retired.id}`, { is_archived: true });
      await api(SEED.user)("POST", `/orgs/${org}/repos`, { name: "app", private: true });
      await admin("POST", `/repos/${org}/app/labels`, { name: "bug", color: "#ff0000" });
      await admin("POST", `/repos/${org}/app/issues`, { title: "Leak" });
      await page.goto(`/${org}/app/issues/1`);
      await button(page, "Edit labels").click();
      await expect(page.getByRole("button", { name: "bug", exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "retired" })).toHaveCount(0);
      await page.getByRole("button", { name: "security", exact: true }).click();
      await expect
        .poll(async () => (await admin<ApiLabel[]>("GET", `/repos/${org}/app/issues/1/labels`)).map((l) => l.name))
        .toEqual(["security"]);

      await page.goto(`/org/${org}/settings/labels`);
      await button(page, "Delete security").click();
      await confirmDelete(page, "Delete the label security?");
      await expect(list(page, "Labels").getByRole("listitem")).toHaveCount(1);
      expect((await admin<ApiLabel[]>("GET", `/orgs/${org}/labels`)).map((label) => label.name)).toEqual(["retired"]);
    } finally {
      await admin("DELETE", `/repos/${org}/app`).catch(() => undefined);
      await admin("DELETE", `/orgs/${org}`);
    }
  });

  test("Label der Organisation bearbeiten", async ({ page }) => {
    const org = `labels-edit-${Date.now()}`;
    await api(SEED.user)("POST", "/orgs", { username: org });
    try {
      await admin("POST", `/orgs/${org}/labels`, { name: "security", color: "#207de5" });
      await page.goto(`/org/${org}/settings/labels`);
      await button(page, "Edit security").click();
      const form = page.getByRole("form", { name: "Edit security" });
      await form.getByLabel("Name").fill("safety");
      await form.getByLabel("Archived").check();
      await form.getByRole("button", { name: "Save" }).click();
      await expect(form).toHaveCount(0);
      expect(await admin("GET", `/orgs/${org}/labels`)).toMatchObject([{ name: "safety", is_archived: true }]);
    } finally {
      await admin("DELETE", `/orgs/${org}`);
    }
  });

  test("Meilenstein: Verlassen mit Entwurf fragt nach, die Beschreibung lässt sich ändern", async ({ page }) => {
    const name = await aliceRepo(admin, "milestone-draft");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      await admin("POST", `${repo}/milestones`, { title: "v1", description: "old" });
      await page.goto(`/${SEED.user}/${name}/milestones`);
      await button(page, "Edit v1").click();
      const form = page.getByRole("form", { name: "Edit v1" });
      await form.getByLabel("Description").fill("new");
      const asked: string[] = [];
      page.on("dialog", (dialog) => {
        asked.push(dialog.type());
        void dialog.dismiss();
      });
      await page.getByRole("navigation", { name: "Milestones" }).getByRole("link", { name: "Closed" }).click();
      await expect.poll(() => asked).toEqual(["confirm"]);
      await form.getByRole("button", { name: "Save" }).click();
      await expect(form).toHaveCount(0);
      expect(await admin("GET", `${repo}/milestones`)).toMatchObject([{ title: "v1", description: "new" }]);
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("letzten Meilenstein der zweiten Seite löschen führt auf die erste", async ({ page }) => {
    const name = await aliceRepo(admin, "milestone-pages");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      for (const index of Array.from({ length: 26 }, (_, i) => i))
        await admin("POST", `${repo}/milestones`, { title: `m${index}` });
      await page.goto(`/${SEED.user}/${name}/milestones?page=2`);
      await expect(page.getByRole("progressbar")).toHaveCount(1);
      await page.getByRole("button", { name: /^Delete m/ }).click();
      await confirmDelete(page, "Delete the milestone");
      await expect(page.getByRole("progressbar")).toHaveCount(25);
      await expect(page).toHaveURL(/\/milestones$/);

      // Ein neuer kommt auf Seite 2; deren alter, leerer Stand im Zwischenspeicher darf nicht wieder zurückführen
      await button(page, "New milestone").click();
      const form = page.getByRole("form", { name: "New milestone" });
      await form.getByLabel("Title").fill("m-new");
      await form.getByRole("button", { name: "Create milestone" }).click();
      await page.getByRole("link", { name: "Next" }).click();
      await expect(page.getByRole("progressbar")).toHaveCount(1);
      await expect(page).toHaveURL(/page=2$/);
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("Meilenstein anlegen, Frist entfernen, schließen, öffnen, löschen", async ({ page }) => {
    const name = await aliceRepo(admin, "milestones");
    const repo = `/repos/${SEED.user}/${name}`;
    const milestones = () => admin<ApiMilestone[]>("GET", `${repo}/milestones?state=all`);
    try {
      await page.goto(`/${SEED.user}/${name}/milestones`);
      await button(page, "New milestone").click();
      const form = page.getByRole("form", { name: "New milestone" });
      await expect(form.getByRole("button", { name: "Create milestone" })).toBeDisabled();
      await form.getByLabel("Title").fill("v2.0");
      await form.getByLabel("Due date").fill("2030-05-17");
      await form.getByLabel("Description").fill("Second release");
      await form.getByRole("button", { name: "Create milestone" }).click();
      await expect(page.getByRole("link", { name: "v2.0" })).toBeVisible();
      const [created] = await milestones();
      expect(new Date(created?.due_on ?? "").toISOString()).toBe("2030-05-17T23:59:59.000Z");

      // Eine Fälligkeit mit eigener Uhrzeit (aus Forgejo) bleibt, wenn sich nur der Titel ändert
      await admin("PATCH", `${repo}/milestones/${created?.id}`, { due_on: "2030-05-17T10:30:00Z" });
      await page.reload();
      await button(page, "Edit v2.0").click();
      const edit = page.getByRole("form", { name: "Edit v2.0" });
      await expect(edit.getByLabel("Due date")).toHaveValue("2030-05-17");
      await edit.getByLabel("Title").fill("v2.1");
      await edit.getByRole("button", { name: "Save" }).click();
      await expect(page.getByRole("link", { name: "v2.1" })).toBeVisible();
      expect(new Date((await milestones())[0]?.due_on ?? "").toISOString()).toBe("2030-05-17T10:30:00.000Z");

      await button(page, "Edit v2.1").click();
      const clear = page.getByRole("form", { name: "Edit v2.1" });
      await clear.getByLabel("Due date").fill("");
      await clear.getByRole("button", { name: "Save" }).click();
      await expect(clear).toHaveCount(0);
      expect((await milestones())[0]).toMatchObject({ title: "v2.1", description: "Second release", due_on: null });

      await button(page, "Close v2.1").click();
      await expect(page.getByText("No milestones")).toBeVisible();
      await page.getByRole("navigation", { name: "Milestones" }).getByRole("link", { name: "Closed" }).click();
      await button(page, "Reopen v2.1").click();
      await expect(page.getByText("No milestones")).toBeVisible();
      expect((await milestones())[0]?.state).toBe("open");

      await page.getByRole("navigation", { name: "Milestones" }).getByRole("link", { name: "Open" }).click();
      await button(page, "Delete v2.1").click();
      await confirmDelete(page, "Delete the milestone v2.1?");
      await expect(page.getByText("No milestones")).toBeVisible();
      expect(await milestones()).toEqual([]);
    } finally {
      await admin("DELETE", repo);
    }
  });
});
