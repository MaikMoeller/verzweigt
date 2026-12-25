import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { signIn } from "./auth.ts";
import { destroy, forkList, form, syncNotice, world } from "./fork-world.ts";
import { addFile } from "./seed-forks.ts";
import { OTHER_PASSWORD } from "./seed-settings.ts";

/** Forks, während sich in Forgejo etwas ändert, die Antwort ausbleibt oder die Person weitergeht */

const admin = api();

/** Ohne Neuladen auf eine andere Adresse, damit der Cache bleibt */
const go = (page: Page, path: string) =>
  page.evaluate((to) => {
    window.history.pushState({}, "", to);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, path);

/** Der Server führt das Schreiben aus, die Antwort kommt nicht an */
const loseAnswers = (page: Page) =>
  page.route("**/*", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await route.fetch();
    await route.abort();
  });

/** Hält die Antworten auf das Schreiben zurück, bis die gelieferte Funktion sie freigibt */
async function holdAnswers(page: Page) {
  const gate = Promise.withResolvers<void>();
  await page.route("**/*", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const response = await route.fetch();
    await gate.promise;
    await route.fulfill({ response });
  });
  return gate.resolve;
}

test("Antwort beim Synchronisieren verloren, der Fork ist aktuell: keine Fehlermeldung", async ({ page }) => {
  const w = await world("lost-alert");
  try {
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await addFile(admin, w.source, "ONE.md");
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.forker}/source`);
    await expect(syncNotice(page)).toContainText("1 commit behind");
    await loseAnswers(page);
    await syncNotice(page).getByRole("button", { name: "Sync fork" }).click();
    await expect(page.getByRole("link", { name: "ONE.md" }).first()).toBeVisible();
    await expect(syncNotice(page).getByRole("status")).toHaveText(`main is up to date with ${w.owner}/source.`);
    await expect(syncNotice(page).getByRole("alert")).toHaveCount(0);
  } finally {
    await destroy(w);
  }
});

test("Fork inzwischen woanders synchronisiert: aktuell statt Fehler", async ({ page }) => {
  const w = await world("synced-elsewhere");
  try {
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await addFile(admin, w.source, "ONE.md");
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.forker}/source`);
    await expect(syncNotice(page)).toContainText("1 commit behind");
    // Forgejo lehnt danach mit 400 ab, weil nichts zu tun ist
    await api(w.forker)("POST", `/repos/${w.forker}/source/sync_fork`);
    await syncNotice(page).getByRole("button", { name: "Sync fork" }).click();
    await expect(syncNotice(page).getByRole("status")).toHaveText(`main is up to date with ${w.owner}/source.`);
    await expect(syncNotice(page).getByRole("alert")).toHaveCount(0);
  } finally {
    await destroy(w);
  }
});

test("Fork archiviert, während die Seite offen ist: Synchronisieren nennt den Grund", async ({ page }) => {
  const w = await world("archived-fork");
  try {
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await addFile(admin, w.source, "ONE.md");
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.forker}/source`);
    await expect(syncNotice(page)).toContainText("1 commit behind");
    await admin("PATCH", `/repos/${w.forker}/source`, { archived: true });
    await syncNotice(page).getByRole("button", { name: "Sync fork" }).click();
    await expect(syncNotice(page).getByRole("alert")).toHaveText(/archived/);
    await expect(syncNotice(page).getByRole("button")).toHaveCount(0);
  } finally {
    await destroy(w);
  }
});

test("Schreibrecht entzogen, während die Seite offen ist: Synchronisieren nennt den Grund", async ({ page }) => {
  const w = await world("revoked");
  const fork = `/repos/${w.forker}/source`;
  try {
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await addFile(admin, w.source, "ONE.md");
    await admin("PUT", `${fork}/collaborators/${w.owner}`, { permission: "write" });
    await signIn(page, w.owner, OTHER_PASSWORD, `/${w.forker}/source`);
    await expect(syncNotice(page)).toContainText("1 commit behind");
    await admin("DELETE", `${fork}/collaborators/${w.owner}`);
    await syncNotice(page).getByRole("button", { name: "Sync fork" }).click();
    await expect(syncNotice(page).getByRole("alert")).toHaveText("You don't have permission to do that.");
    await expect(syncNotice(page).getByRole("button")).toHaveCount(0);
  } finally {
    await destroy(w);
  }
});

test("Fehler beim Synchronisieren eines Forks steht nicht am nächsten Fork", async ({ page }) => {
  const w = await world("next-fork");
  try {
    await admin("POST", `/admin/users/${w.owner}/repos`, { name: "other", auto_init: true, readme: "Default" });
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await api(w.forker)("POST", `/repos/${w.owner}/other/forks`, {});
    await addFile(admin, w.source, "ONE.md");
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.forker}/other`);
    await expect(page.getByRole("link", { name: "README.md" }).first()).toBeVisible();
    await expect(syncNotice(page)).toHaveCount(0);
    await go(page, `/${w.forker}/source`);
    await expect(syncNotice(page)).toContainText("1 commit behind");
    await admin("PATCH", `/repos/${w.forker}/source`, { name: "moved" });
    await syncNotice(page).getByRole("button", { name: "Sync fork" }).click();
    await expect(syncNotice(page).getByRole("alert")).toBeVisible();
    // Über „Zuletzt angesehen“ direkt zum zweiten Fork, der auf dem Stand seiner Quelle ist
    await page
      .getByRole("link", { name: `${w.forker}/other` })
      .first()
      .click();
    await expect(page).toHaveURL(`/${w.forker}/other`);
    await expect(page.getByText("Forked from")).toContainText(`${w.owner}/other`);
    await expect(syncNotice(page)).toHaveCount(0);
  } finally {
    await destroy(w);
  }
});

test("Angemeldet ohne Schreibrecht am Fork: kein Hinweis", async ({ page }) => {
  const w = await world("stranger");
  try {
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await addFile(admin, w.source, "ONE.md");
    // Die Besitzerin der Quelle darf auf den Fork nicht pushen
    await signIn(page, w.owner, OTHER_PASSWORD, `/${w.forker}/source`);
    await expect(page.getByText("Forked from")).toContainText(`${w.owner}/source`);
    await expect(page.getByRole("link", { name: "README.md" }).first()).toBeVisible();
    await expect(syncNotice(page)).toHaveCount(0);
  } finally {
    await destroy(w);
  }
});

test("Antwort beim Forken verloren: Die Liste zeigt den neuen Fork", async ({ page }) => {
  const w = await world("lost-fork");
  try {
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.owner}/source/forks`);
    await expect(forkList(page).getByText("No forks yet")).toBeVisible();
    await page.getByRole("button", { name: "New fork" }).click();
    await expect(form(page).getByLabel("Owner")).toHaveValue(w.forker);
    await loseAnswers(page);
    await form(page).getByRole("button", { name: "Create fork" }).click();
    await expect(form(page).getByRole("alert")).toBeVisible();
    await expect(forkList(page).getByRole("link", { name: `${w.forker}/source` })).toBeVisible();
  } finally {
    await destroy(w);
  }
});

test("Schon woanders geforkt: Neben der Meldung zeigt die Liste den Fork", async ({ page }) => {
  const w = await world("forked-elsewhere");
  try {
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.owner}/source/forks`);
    await expect(forkList(page).getByText("No forks yet")).toBeVisible();
    await page.getByRole("button", { name: "New fork" }).click();
    await expect(form(page).getByLabel("Owner")).toHaveValue(w.forker);
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await form(page).getByRole("button", { name: "Create fork" }).click();
    await expect(form(page).getByRole("alert")).toHaveText("This account already has a fork of the repository.");
    await expect(forkList(page).getByRole("link", { name: `${w.forker}/source` })).toBeVisible();
    // Die Meldung gilt dem alten Stand des Formulars
    await form(page).getByLabel("Repository name").fill("other-name");
    await expect(form(page).getByRole("alert")).toHaveCount(0);
  } finally {
    await destroy(w);
  }
});

test("Weitergegangen, während Forgejo kopiert: Der fertige Fork holt die Person nicht zurück", async ({ page }) => {
  const w = await world("walked-away");
  try {
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.owner}/source/forks`);
    await page.getByRole("button", { name: "New fork" }).click();
    await expect(form(page).getByLabel("Owner")).toHaveValue(w.forker);
    // Wie bei einem großen Repo: Die Antwort kommt erst, wenn die Person schon woanders ist
    const release = await holdAnswers(page);
    const answered = page.waitForResponse((response) => response.request().method() === "POST");
    await form(page).getByRole("button", { name: "Create fork" }).click();
    await expect(form(page).getByRole("status")).toBeVisible();
    // Abbrechen lässt sich das Kopieren nicht, nur das Formular schließen
    await expect(form(page).getByRole("button", { name: "Cancel" })).toHaveCount(0);
    await form(page).getByRole("button", { name: "Close" }).click();
    await page.getByRole("link", { name: "Stars", exact: true }).click();
    await expect(page).toHaveURL("/user/stars");
    release();
    await answered;
    // Zeit für eine Navigation, die es nicht geben soll
    await page.waitForTimeout(3_000);
    await expect(page).toHaveURL("/user/stars");
  } finally {
    await destroy(w);
  }
});

test("Eigenes Repo: Der Besitzer der Quelle steht nicht zur Auswahl", async ({ page }) => {
  const w = await world("own-source", 1);
  try {
    await signIn(page, w.owner, OTHER_PASSWORD, `/${w.owner}/source/forks`);
    await page.getByRole("button", { name: "New fork" }).click();
    await expect(form(page).getByLabel("Owner").getByRole("option")).toHaveText(w.orgs);
  } finally {
    await destroy(w);
  }
});

test("Nach dem Forken steht der Fork ohne Neuladen auf dem Dashboard", async ({ page }) => {
  const w = await world("own-dashboard");
  try {
    await signIn(page, w.forker, OTHER_PASSWORD, "/");
    const own = page.getByRole("main").getByRole("link", { name: /source/ });
    await page.waitForLoadState("networkidle");
    await expect(own).toHaveCount(0);
    await go(page, `/${w.owner}/source/forks`);
    await page.getByRole("button", { name: "New fork" }).click();
    await form(page).getByRole("button", { name: "Create fork" }).click();
    await expect(page).toHaveURL(`/${w.forker}/source`);
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Dashboard" }).click();
    await expect(page).toHaveURL("/");
    await expect(own.first()).toBeVisible();
  } finally {
    await destroy(w);
  }
});

test("Seite hinter der letzten: zur letzten Seite statt „Noch keine Forks“", async ({ page }) => {
  const w = await world("beyond");
  try {
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await page.goto(`/${w.owner}/source/forks?page=9`);
    await expect(forkList(page).getByRole("link", { name: `${w.forker}/source` })).toBeVisible();
    await expect(page).toHaveURL(`/${w.owner}/source/forks`);
  } finally {
    await destroy(w);
  }
});

test("Fork fertig, seine Seite lädt noch: ein zweiter Klick legt keinen zweiten an", async ({ page }) => {
  const w = await world("twice");
  try {
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.owner}/source/forks`);
    await page.getByRole("button", { name: "New fork" }).click();
    await expect(form(page).getByLabel("Owner")).toHaveValue(w.forker);
    const posts: string[] = [];
    page.on("request", (request) => request.method() === "POST" && posts.push(request.url()));
    await page.route("**/*", async (route) => {
      const request = route.request();
      if (request.method() === "GET" && decodeURIComponent(request.url()).includes(w.forker))
        await new Promise((resolve) => setTimeout(resolve, 2_500));
      await route.fallback();
    });
    const answered = page.waitForResponse((response) => response.request().method() === "POST");
    const submit = form(page).getByRole("button", { name: "Create fork" });
    await submit.click();
    await answered;
    // Gesperrt oder schon weg ist beides recht
    await submit.click({ timeout: 2_000 }).catch(() => undefined);
    await expect(page).toHaveURL(`/${w.forker}/source`);
    expect(posts).toHaveLength(1);
  } finally {
    await destroy(w);
  }
});

test("Zurück, während die Seite des Forks lädt: Das Formular kopiert nicht mehr", async ({ page }) => {
  const w = await world("back");
  try {
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.owner}/source/forks`);
    await page.getByRole("button", { name: "New fork" }).click();
    await expect(form(page).getByLabel("Owner")).toHaveValue(w.forker);
    await page.route("**/*", async (route) => {
      const request = route.request();
      if (request.method() === "GET" && decodeURIComponent(request.url()).includes(w.forker))
        await new Promise((resolve) => setTimeout(resolve, 4_000));
      await route.fallback();
    });
    await form(page).getByRole("button", { name: "Create fork" }).click();
    // Die URL zeigt schon auf den Fork, zu sehen ist noch das Formular
    await page.waitForFunction((path) => window.location.pathname === path, `/${w.forker}/source`);
    await expect(form(page).getByRole("status")).toBeVisible();
    await page.evaluate(() => window.history.back());
    await expect(page).toHaveURL(`/${w.owner}/source/forks`);
    await expect(form(page).getByRole("status")).toHaveCount(0);
    await expect(form(page).getByRole("button", { name: "Create fork" })).toBeEnabled();
  } finally {
    await destroy(w);
  }
});

test("Im Verlauf zu den Forks eines anderen Repos: Der fertige Fork holt nicht zurück", async ({ page }) => {
  const w = await world("jump");
  try {
    await admin("POST", `/admin/users/${w.owner}/repos`, { name: "other", auto_init: true, readme: "Default" });
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.owner}/other/forks`);
    await expect(forkList(page).getByText("No forks yet")).toBeVisible();
    await go(page, `/${w.owner}/source/forks`);
    await expect(page.getByRole("main").getByRole("link", { name: "source" }).first()).toBeVisible();
    await page.getByRole("button", { name: "New fork" }).click();
    await expect(form(page).getByLabel("Owner")).toHaveValue(w.forker);
    const release = await holdAnswers(page);
    const answered = page.waitForResponse((response) => response.request().method() === "POST");
    await form(page).getByRole("button", { name: "Create fork" }).click();
    await expect(form(page).getByRole("status")).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(`/${w.owner}/other/forks`);
    await expect(page.getByRole("main").getByRole("link", { name: "other" }).first()).toBeVisible();
    release();
    await answered;
    // Zeit für eine Navigation, die es nicht geben soll
    await page.waitForTimeout(3_000);
    await expect(page).toHaveURL(`/${w.owner}/other/forks`);
  } finally {
    await destroy(w);
  }
});

test("Woanders synchronisiert und danach selbst committet: aktuell statt Fehler", async ({ page }) => {
  const w = await world("ahead-elsewhere");
  const fork = `/repos/${w.forker}/source`;
  try {
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await addFile(admin, w.source, "ONE.md");
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.forker}/source`);
    await expect(syncNotice(page)).toContainText("1 commit behind");
    await api(w.forker)("POST", `${fork}/sync_fork`);
    await addFile(admin, fork, "OWN.md");
    await syncNotice(page).getByRole("button", { name: "Sync fork" }).click();
    await expect(syncNotice(page).getByRole("status")).toHaveText(`main is up to date with ${w.owner}/source.`);
    await expect(syncNotice(page).getByRole("alert")).toHaveCount(0);
  } finally {
    await destroy(w);
  }
});
