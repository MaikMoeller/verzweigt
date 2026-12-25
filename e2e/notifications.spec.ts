import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { signIn } from "./auth.ts";
import { createUser, OTHER_PASSWORD } from "./seed-settings.ts";

/** Benachrichtigungen eines Repos als gelesen markieren, mit eigenen Personen und Repos */

const admin = api();

type Thread = { id: number; unread: boolean; pinned: boolean; subject: { title: string } };
const row = (page: Page, title: string) => page.getByRole("listitem").filter({ hasText: title });

const threads = (reader: string) =>
  api(reader)<Thread[]>("GET", "/notifications?status-types=unread&status-types=read&status-types=pinned");

/** Je Repo von `author` zwei Issues, die `reader` erwähnen */
async function mention(author: string, reader: string, repos: string[]) {
  for (const name of repos) {
    await admin("POST", `/admin/users/${author}/repos`, { name, auto_init: true });
    for (const title of [`${name} one`, `${name} two`])
      await api(author)("POST", `/repos/${author}/${name}/issues`, { title, body: `@${reader} please look` });
  }
  // Forgejo legt Benachrichtigungen in einer Warteschlange an
  await expect.poll(async () => (await threads(reader)).length, { timeout: 30_000 }).toBe(repos.length * 2);
}

test("einzeln und alle als gelesen, ohne Fehlermeldung", async ({ page }) => {
  const author = await createUser(admin, "mark-author");
  const reader = await createUser(admin, "mark-reader");
  try {
    await mention(author, reader, ["first"]);
    await signIn(page, reader, OTHER_PASSWORD, "/notifications");
    await page.getByRole("button", { name: "Mark “first one” as read" }).click();
    await expect(row(page, "first one")).toHaveCount(0);
    await expect(row(page, "first two")).toBeVisible();
    await page.getByRole("button", { name: "Mark all as read" }).click();
    await expect(row(page, "first two")).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
  } finally {
    for (const login of [reader, author]) await admin("DELETE", `/admin/users/${login}?purge=true`);
  }
});

test("Repo markieren, das inzwischen woanders gelesen ist: Liste aktuell, kein Fehler", async ({ page }) => {
  const author = await createUser(admin, "stale-author");
  const reader = await createUser(admin, "stale-reader");
  try {
    await mention(author, reader, ["first"]);
    await signIn(page, reader, OTHER_PASSWORD, "/notifications");
    await expect(row(page, "first one")).toBeVisible();
    await api(reader)("PUT", "/notifications?to-status=read");
    // Forgejo antwortet mit einer leeren Liste
    await page.getByRole("button", { name: "Mark repository as read" }).click();
    await page.getByRole("menuitem", { name: `${author}/first` }).click();
    await expect(row(page, "first one")).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
  } finally {
    for (const login of [reader, author]) await admin("DELETE", `/admin/users/${login}?purge=true`);
  }
});

test("alle Benachrichtigungen eines Repos als gelesen, andere Repos und Angeheftetes bleiben", async ({ page }) => {
  const author = await createUser(admin, "notify-author");
  const reader = await createUser(admin, "notify-reader");
  try {
    await mention(author, reader, ["first", "second"]);
    const pinned = (await threads(reader)).find((thread) => thread.subject.title === "first two");
    await api(reader)("PATCH", `/notifications/threads/${pinned?.id}?to-status=pinned`);

    await signIn(page, reader, OTHER_PASSWORD, "/notifications");
    await expect(row(page, "first one")).toBeVisible();
    await page.getByRole("button", { name: "Mark repository as read" }).click();
    // Nur Repos mit Ungelesenem auf der Seite, jedes einmal
    await expect(page.getByRole("menuitem")).toHaveText([`${author}/first`, `${author}/second`]);
    await page.getByRole("menuitem", { name: `${author}/first` }).click();
    await expect(row(page, "first one")).toHaveCount(0);
    await expect(row(page, "first two")).toBeVisible();
    await expect(row(page, "second one")).toBeVisible();
    await expect(row(page, "second two")).toBeVisible();

    const state = Object.fromEntries((await threads(reader)).map((t) => [t.subject.title, [t.unread, t.pinned]]));
    expect(state).toEqual({
      "first one": [false, false],
      "first two": [false, true],
      "second one": [true, false],
      "second two": [true, false],
    });

    // Das Repo verschwindet, während die Seite offen ist: Meldung statt Stille
    await admin("DELETE", `/repos/${author}/second`);
    await page.getByRole("button", { name: "Mark repository as read" }).click();
    await page.getByRole("menuitem", { name: `${author}/second` }).click();
    await expect(page.getByRole("alert")).toHaveText("It no longer exists.");
  } finally {
    for (const login of [reader, author]) await admin("DELETE", `/admin/users/${login}?purge=true`);
  }
});

test("Nach einem Fehler beim Markieren eines Repos gelingt „Alle“: Die alte Meldung ist weg", async ({ page }) => {
  const author = await createUser(admin, "error-author");
  const reader = await createUser(admin, "error-reader");
  try {
    await mention(author, reader, ["first", "second"]);
    await signIn(page, reader, OTHER_PASSWORD, "/notifications");
    await admin("DELETE", `/repos/${author}/second`);
    await page.getByRole("button", { name: "Mark repository as read" }).click();
    await page.getByRole("menuitem", { name: `${author}/second` }).click();
    await expect(page.getByRole("alert")).toHaveText("It no longer exists.");
    await page.getByRole("button", { name: "Mark all as read" }).click();
    await expect(row(page, "first one")).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
  } finally {
    for (const login of [reader, author]) await admin("DELETE", `/admin/users/${login}?purge=true`);
  }
});

test("Repo nur noch mit Angeheftetem steht nicht im Menü; hinter der letzten Seite steht die letzte", async ({
  page,
}) => {
  const author = await createUser(admin, "pinned-author");
  const reader = await createUser(admin, "pinned-reader");
  try {
    await mention(author, reader, ["first", "second"]);
    const pinned = (await threads(reader)).find((thread) => thread.subject.title === "first two");
    await api(reader)("PATCH", `/notifications/threads/${pinned?.id}?to-status=pinned`);
    await signIn(page, reader, OTHER_PASSWORD, "/notifications");
    await page.getByRole("button", { name: "Mark repository as read" }).click();
    await page.getByRole("menuitem", { name: `${author}/first` }).click();
    await expect(row(page, "first one")).toHaveCount(0);
    await expect(row(page, "first two")).toBeVisible();
    await page.getByRole("button", { name: "Mark repository as read" }).click();
    await expect(page.getByRole("menuitem")).toHaveText([`${author}/second`]);

    await page.goto("/notifications?page=9");
    await expect(row(page, "second one")).toBeVisible();
    await expect(page).toHaveURL("/notifications");
    // Auch dort bleibt es bei „Alle“
    await page.goto("/notifications?all=true&page=9");
    await expect(row(page, "first one")).toBeVisible();
    await expect(page).toHaveURL("/notifications?all=true");
  } finally {
    for (const login of [reader, author]) await admin("DELETE", `/admin/users/${login}?purge=true`);
  }
});
