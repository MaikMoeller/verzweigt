import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { signIn } from "./auth.ts";
import { createUser, OTHER_PASSWORD } from "./seed-settings.ts";

/** Benachrichtigungen eines Repos als gelesen markieren, mit eigenen Personen und Repos */

const admin = api();

type Thread = { id: number; unread: boolean; pinned: boolean; subject: { title: string } };
const row = (page: Page, title: string) => page.getByRole("listitem").filter({ hasText: title });

test("alle Benachrichtigungen eines Repos als gelesen, andere Repos und Angeheftetes bleiben", async ({ page }) => {
  const author = await createUser(admin, "notify-author");
  const reader = await createUser(admin, "notify-reader");
  const threads = () =>
    api(reader)<Thread[]>("GET", "/notifications?status-types=unread&status-types=read&status-types=pinned");
  try {
    for (const name of ["first", "second"]) {
      await admin("POST", `/admin/users/${author}/repos`, { name, auto_init: true });
      for (const title of [`${name} one`, `${name} two`])
        await api(author)("POST", `/repos/${author}/${name}/issues`, { title, body: `@${reader} please look` });
    }
    // Forgejo legt Benachrichtigungen in einer Warteschlange an
    await expect.poll(async () => (await threads()).length, { timeout: 30_000 }).toBe(4);
    const pinned = (await threads()).find((thread) => thread.subject.title === "first two");
    await api(reader)("PATCH", `/notifications/threads/${pinned?.id}?to-status=pinned`);

    await signIn(page, reader, OTHER_PASSWORD, "/notifications");
    await expect(row(page, "first one")).toBeVisible();
    await page.getByRole("button", { name: "Mark by repository" }).click();
    // Nur Repos mit Ungelesenem auf der Seite, jedes einmal
    await expect(page.getByRole("menuitem")).toHaveText([`${author}/first`, `${author}/second`]);
    await page.getByRole("menuitem", { name: `${author}/first` }).click();
    await expect(row(page, "first one")).toHaveCount(0);
    await expect(row(page, "first two")).toBeVisible();
    await expect(row(page, "second one")).toBeVisible();
    await expect(row(page, "second two")).toBeVisible();

    const state = Object.fromEntries((await threads()).map((t) => [t.subject.title, [t.unread, t.pinned]]));
    expect(state).toEqual({
      "first one": [false, false],
      "first two": [false, true],
      "second one": [true, false],
      "second two": [true, false],
    });

    // Das Repo verschwindet, während die Seite offen ist: Meldung statt Stille
    await admin("DELETE", `/repos/${author}/second`);
    await page.getByRole("button", { name: "Mark by repository" }).click();
    await page.getByRole("menuitem", { name: `${author}/second` }).click();
    await expect(page.getByRole("alert")).toHaveText("It no longer exists.");
  } finally {
    for (const login of [reader, author]) await admin("DELETE", `/admin/users/${login}?purge=true`);
  }
});
