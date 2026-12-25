import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE, signIn } from "./auth.ts";
import { SEED } from "./seed.ts";
import { addFile, FORKS } from "./seed-forks.ts";
import { OPERATIONS } from "./seed-operations.ts";
import { createUser, OTHER_PASSWORD } from "./seed-settings.ts";

/**
 * Forks anlegen, auflisten und synchronisieren gegen das echte Forgejo. Die Forks aus e2e/seed-forks.ts lesen die
 * Tests nur; wer etwas ändert, tut es als eigene Person mit eigener Quelle, die der Test am Ende löscht.
 */

const admin = api();

const forkList = (page: Page) => page.getByRole("region", { name: "Forks", exact: true });
const form = (page: Page) => page.getByRole("form", { name: "New fork" });
const syncNotice = (page: Page) => page.getByRole("region", { name: "Fork and source" });

type World = { owner: string; forker: string; orgs: string[]; source: string };

/** Eine Person mit Quelle `source`, eine zweite, die forkt, und Organisationen der ersten mit der zweiten im Team */
async function world(prefix: string, orgCount = 0): Promise<World> {
  const owner = await createUser(admin, `${prefix}-owner`);
  const forker = await createUser(admin, `${prefix}-forker`);
  await admin("POST", `/admin/users/${owner}/repos`, { name: "source", auto_init: true, readme: "Default" });
  const orgs = Array.from({ length: orgCount }, (_, index) => `${owner}-org${index}`);
  await Promise.all(orgs.map((username) => admin("POST", `/admin/users/${owner}/orgs`, { username })));
  return { owner, forker, orgs, source: `/repos/${owner}/source` };
}

/** Nimmt `login` in ein Team der Organisation auf, das Repos anlegen darf oder nicht; liefert die ID des Teams */
async function joinTeam(org: string, login: string, canCreate: boolean): Promise<number> {
  const team = await admin<{ id: number }>("POST", `/orgs/${org}/teams`, {
    name: "developers",
    permission: "write",
    can_create_org_repo: canCreate,
    units: ["repo.code", "repo.pulls"],
  });
  await admin("PUT", `/teams/${team.id}/members/${login}`);
  return team.id;
}

async function destroy({ owner, forker, orgs }: World) {
  const destroyOrg = async (org: string) => {
    const repos = await admin<{ name: string }[]>("GET", `/orgs/${org}/repos`);
    await Promise.all(repos.map((repo) => admin("DELETE", `/repos/${org}/${repo.name}`)));
    await admin("DELETE", `/orgs/${org}`);
  };
  await Promise.all(orgs.map(destroyOrg));
  for (const login of [forker, owner]) await admin("DELETE", `/admin/users/${login}?purge=true`);
}

test("ohne Anmeldung: Liste der Forks, ohne „Neuer Fork“ und ohne „Synchronisieren“", async ({ page }) => {
  await page.goto(`/${SEED.org}/${FORKS.repo}`);
  await page.getByRole("link", { name: /^Forks/ }).click();
  await expect(page).toHaveURL(`/${SEED.org}/${FORKS.repo}/forks`);
  await expect(forkList(page).getByRole("link", { name: `${SEED.user}/${FORKS.repo}` })).toBeVisible();
  // workshop ist privat: Forgejo zeigt den Fork nur Mitgliedern
  await expect(forkList(page).getByText(OPERATIONS.org)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New fork" })).toHaveCount(0);
  await page.goto(`/${SEED.user}/${FORKS.repo}`);
  await expect(page.getByRole("link", { name: "README.md" }).first()).toBeVisible();
  await expect(syncNotice(page)).toHaveCount(0);
});

test.describe("als alice", () => {
  test.use({ storageState: ALICE_STATE });

  test("Hinweis nur am Fork: hinter der Quelle mit Knopf, mit eigenen Commits ohne", async ({ page }) => {
    await page.goto(`/${SEED.user}/${FORKS.repo}`);
    await expect(syncNotice(page)).toContainText(`main is 1 commit behind ${SEED.org}/${FORKS.repo}.`);
    await expect(syncNotice(page).getByRole("button", { name: "Sync fork" })).toBeEnabled();

    await page.goto(`/${OPERATIONS.org}/${FORKS.repo}`);
    await expect(syncNotice(page)).toContainText("has commits of its own");
    await expect(syncNotice(page).getByRole("button")).toHaveCount(0);

    await page.goto(`/${SEED.org}/${FORKS.repo}`);
    await expect(page.getByRole("link", { name: "README.md" }).first()).toBeVisible();
    await expect(syncNotice(page)).toHaveCount(0);
  });

  test("ein leeres Repo lässt sich nicht forken", async ({ page }) => {
    await page.goto(`/${SEED.org}/${SEED.empty}/forks`);
    await expect(forkList(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "New fork" })).toHaveCount(0);
  });
});

test("Fork im eigenen Account, danach die Fehler: schon geforkt, Name vergeben, ungültiger Name", async ({ page }) => {
  const w = await world("fork");
  try {
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.owner}/source`);
    await page.getByRole("link", { name: /^Forks/ }).click();
    await expect(forkList(page).getByText("No forks yet")).toBeVisible();
    await page.getByRole("button", { name: "New fork" }).click();
    await expect(form(page).getByLabel("Owner")).toHaveValue(w.forker);
    const name = form(page).getByLabel("Repository name");
    const submit = form(page).getByRole("button", { name: "Create fork" });
    await expect(name).toHaveValue("source");

    // Forgejo antwortet auf solche Namen mit 500 ohne Grund, Verzweigt schickt sie nicht ab
    for (const invalid of ["with space", "-", "source.git"]) {
      await name.fill(invalid);
      await expect(name).toHaveAttribute("aria-invalid", "true");
      await expect(submit).toBeDisabled();
    }

    await admin("POST", `/admin/users/${w.forker}/repos`, { name: "taken" });
    await name.fill("taken");
    await submit.click();
    await expect(form(page).getByRole("alert")).toHaveText("There is already a repository with this name.");

    await name.fill("my-copy");
    await submit.click();
    await expect(page).toHaveURL(`/${w.forker}/my-copy`);
    await expect(page.getByText("Forked from")).toContainText(`${w.owner}/source`);

    // Zurück über den Link zur Quelle: Zahl und Liste zeigen den neuen Fork ohne Neuladen
    await page
      .getByRole("main")
      .getByRole("link", { name: `${w.owner}/source` })
      .click();
    await page.getByRole("link", { name: "Forks 1" }).click();
    await expect(forkList(page).getByRole("link", { name: `${w.forker}/my-copy` })).toBeVisible();
    await page.getByRole("button", { name: "New fork" }).click();
    await name.fill("second-copy");
    await submit.click();
    await expect(form(page).getByRole("alert")).toHaveText("This account already has a fork of the repository.");
  } finally {
    await destroy(w);
  }
});

test("Fork in eine Organisation: nur mit Recht zur Auswahl, entzogenes Recht als Meldung", async ({ page }) => {
  const w = await world("fork-org", 2);
  const [open = "", closed = ""] = w.orgs;
  try {
    const team = await joinTeam(open, w.forker, true);
    await joinTeam(closed, w.forker, false);
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.owner}/source/forks`);
    await page.getByRole("button", { name: "New fork" }).click();
    const owner = form(page).getByLabel("Owner");
    await expect(owner.getByRole("option")).toHaveText([w.forker, open]);
    await owner.selectOption(open);

    await admin("PATCH", `/teams/${team}`, { name: "developers", can_create_org_repo: false });
    await form(page).getByRole("button", { name: "Create fork" }).click();
    await expect(form(page).getByRole("alert")).toHaveText("You don't have permission to create repositories there.");

    await admin("PATCH", `/teams/${team}`, { name: "developers", can_create_org_repo: true });
    await form(page).getByRole("button", { name: "Create fork" }).click();
    await expect(page).toHaveURL(`/${open}/source`);
    await expect(page.getByText("Forked from")).toContainText(`${w.owner}/source`);
  } finally {
    await destroy(w);
  }
});

test("Fork synchronisieren holt die Commits der Quelle; bei gleichem Stand kein Hinweis", async ({ page }) => {
  const w = await world("sync");
  try {
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.forker}/source`);
    await expect(page.getByRole("link", { name: "README.md" }).first()).toBeVisible();
    await expect(syncNotice(page)).toHaveCount(0);

    await addFile(admin, w.source, "ONE.md");
    await addFile(admin, w.source, "TWO.md");
    await page.reload();
    await expect(syncNotice(page)).toContainText(`main is 2 commits behind ${w.owner}/source.`);
    await expect(page.getByRole("link", { name: "TWO.md" })).toHaveCount(0);
    await syncNotice(page).getByRole("button", { name: "Sync fork" }).click();
    await expect(syncNotice(page).getByRole("status")).toHaveText(`main is up to date with ${w.owner}/source.`);
    await expect(page.getByRole("link", { name: "TWO.md" }).first()).toBeVisible();
    await expect(syncNotice(page).getByRole("button")).toHaveCount(0);
  } finally {
    await destroy(w);
  }
});

test("Fork mit geschütztem Branch: Meldung statt Knopf", async ({ page }) => {
  const w = await world("protected");
  const fork = `/repos/${w.forker}/source`;
  try {
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await addFile(admin, w.source, "ONE.md");
    // Auf den Branch darf die Person nicht pushen: Forgejo antwortete beim Synchronisieren mit 500
    await admin("POST", `${fork}/branch_protections`, { rule_name: "main" });
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.forker}/source`);
    await expect(syncNotice(page)).toContainText("main is protected");
    await expect(syncNotice(page).getByRole("button")).toHaveCount(0);
  } finally {
    await destroy(w);
  }
});

test("Eigener Commit, während die Seite offen ist: Meldung beim Synchronisieren", async ({ page }) => {
  const w = await world("diverge");
  const fork = `/repos/${w.forker}/source`;
  try {
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await addFile(admin, w.source, "ONE.md");
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.forker}/source`);
    await expect(syncNotice(page)).toContainText("1 commit behind");
    // Forgejo lehnt jetzt ab, die Seite sagt warum und zeigt den neuen Stand
    await addFile(admin, fork, "OWN.md");
    await syncNotice(page).getByRole("button", { name: "Sync fork" }).click();
    await expect(syncNotice(page)).toContainText("has commits of its own");
    await expect(syncNotice(page).getByRole("button")).toHaveCount(0);
  } finally {
    await destroy(w);
  }
});

test("Eigene Commits, neue der Quelle nur in einem anderen Branch des Forks: Hinweis", async ({ page }) => {
  const w = await world("elsewhere");
  const fork = `/repos/${w.forker}/source`;
  try {
    await admin("POST", `${w.source}/branches`, { new_branch_name: "topic" });
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await addFile(admin, w.source, "ONE.md");
    // Die Spitze von main der Quelle kommt über den Branch topic in den Fork, dessen main eigene Commits hat
    await admin("DELETE", `${w.source}/branches/topic`);
    await admin("POST", `${w.source}/branches`, { new_branch_name: "topic" });
    await api(w.forker)("POST", `${fork}/sync_fork/topic`);
    await addFile(admin, fork, "OWN.md");
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.forker}/source`);
    await expect(syncNotice(page)).toContainText("has commits of its own");
  } finally {
    await destroy(w);
  }
});

test("Repo umbenannt: Fork unter dem alten Namen meldet keinen falschen Erfolg", async ({ page }) => {
  const w = await world("renamed");
  try {
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.owner}/source/forks`);
    await page.getByRole("button", { name: "New fork" }).click();
    await expect(form(page).getByRole("combobox")).toHaveValue(w.forker);
    // Umbenannt, während das Formular offen ist
    await admin("PATCH", w.source, { name: "renamed" });
    await form(page).getByRole("button", { name: "Create fork" }).click();
    await expect(form(page).getByRole("alert")).toHaveText("The repository or the organization no longer exists.");
    // Neu geladen unter dem alten Namen: Das Formular nimmt den neuen
    await page.reload();
    await page.getByRole("button", { name: "New fork" }).click();
    await form(page).getByRole("button", { name: "Create fork" }).click();
    await expect(page).toHaveURL(`/${w.forker}/renamed`);
    await expect(page.getByText("Forked from")).toContainText(`${w.owner}/renamed`);
  } finally {
    await destroy(w);
  }
});

test("Nach dem Forken stehen die eigenen Repos ohne Neuladen aktuell da", async ({ page }) => {
  const w = await world("own-list");
  try {
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.forker}`);
    const own = page.getByRole("main").getByRole("link", { name: /^source\b/ });
    await expect(page.getByRole("heading", { name: w.forker })).toBeVisible();
    await expect(own).toHaveCount(0);
    // Ohne Neuladen zur Quelle und zurück, damit die Liste im Cache bleibt
    await page.evaluate((path) => {
      window.history.pushState({}, "", path);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, `/${w.owner}/source/forks`);
    await page.getByRole("button", { name: "New fork" }).click();
    await form(page).getByRole("button", { name: "Create fork" }).click();
    await expect(page).toHaveURL(`/${w.forker}/source`);
    await page.getByRole("main").getByRole("link", { name: w.forker, exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`/${w.forker}/?$`));
    await expect(own.first()).toBeVisible();
  } finally {
    await destroy(w);
  }
});

test("Antwort beim Synchronisieren verloren: Die Seite zeigt den neuen Stand", async ({ page }) => {
  const w = await world("lost-answer");
  try {
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await addFile(admin, w.source, "ONE.md");
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.forker}/source`);
    await expect(syncNotice(page)).toContainText("1 commit behind");
    // Der Server gleicht ab, die Antwort kommt nicht an
    await page.route("**/*", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      await route.fetch();
      await route.abort();
    });
    await syncNotice(page).getByRole("button", { name: "Sync fork" }).click();
    await expect(page.getByRole("link", { name: "ONE.md" }).first()).toBeVisible();
    await expect(syncNotice(page)).not.toContainText("behind");
  } finally {
    await destroy(w);
  }
});

test("Repo umbenannt: Nach dem Forken zeigt die Liste unter dem alten Namen den neuen Fork", async ({ page }) => {
  const w = await world("renamed-list");
  try {
    await admin("PATCH", w.source, { name: "renamed" });
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.owner}/source/forks`);
    await expect(forkList(page).getByText("No forks yet")).toBeVisible();
    await page.getByRole("button", { name: "New fork" }).click();
    await form(page).getByRole("button", { name: "Create fork" }).click();
    await expect(page).toHaveURL(`/${w.forker}/renamed`);
    await page.goBack();
    await expect(forkList(page).getByRole("link", { name: `${w.forker}/renamed` })).toBeVisible();
  } finally {
    await destroy(w);
  }
});

test("Fork umbenannt, während die Seite offen ist: Synchronisieren meldet keinen falschen Erfolg", async ({ page }) => {
  const w = await world("renamed-fork");
  try {
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await addFile(admin, w.source, "ONE.md");
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.forker}/source`);
    await expect(syncNotice(page)).toContainText("1 commit behind");
    await admin("PATCH", `/repos/${w.forker}/source`, { name: "moved" });
    await syncNotice(page).getByRole("button", { name: "Sync fork" }).click();
    await expect(syncNotice(page).getByRole("alert")).toBeVisible();
    await expect(syncNotice(page).getByRole("status")).toHaveCount(0);
  } finally {
    await destroy(w);
  }
});

test("Sitzung abgelaufen: Synchronisieren nennt den Grund", async ({ page }) => {
  const w = await world("expired-sync");
  try {
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await addFile(admin, w.source, "ONE.md");
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.forker}/source`);
    await expect(syncNotice(page).getByRole("button", { name: "Sync fork" })).toBeVisible();
    await page.context().clearCookies();
    await syncNotice(page).getByRole("button", { name: "Sync fork" }).click();
    await expect(syncNotice(page).getByRole("alert")).toHaveText("You don't have permission to do that.");
  } finally {
    await destroy(w);
  }
});

test("Sitzung abgelaufen: Das Formular nennt den Grund", async ({ page }) => {
  const w = await world("expired");
  try {
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.owner}/source/forks`);
    await expect(page.getByRole("button", { name: "New fork" })).toBeVisible();
    await page.context().clearCookies();
    await page.getByRole("button", { name: "New fork" }).click();
    await expect(form(page).getByRole("alert")).toHaveText("You don't have permission to do that.");
    await expect(form(page).getByText("already yours")).toHaveCount(0);
  } finally {
    await destroy(w);
  }
});

test("Fork nur mit eigenen Commits, ohne neue in der Quelle: kein Hinweis", async ({ page }) => {
  const w = await world("ahead");
  try {
    await api(w.forker)("POST", `${w.source}/forks`, {});
    await addFile(admin, `/repos/${w.forker}/source`, "OWN.md");
    await signIn(page, w.forker, OTHER_PASSWORD, `/${w.forker}/source`);
    await expect(page.getByRole("link", { name: "OWN.md" }).first()).toBeVisible();
    await expect(syncNotice(page)).toHaveCount(0);
  } finally {
    await destroy(w);
  }
});

test("Liste der Forks seitenweise", async ({ page }) => {
  const w = await world("fork-pages", 21);
  try {
    await Promise.all(w.orgs.map((organization) => api(w.owner)("POST", `${w.source}/forks`, { organization })));
    await page.goto(`/${w.owner}/source/forks`);
    await expect(forkList(page).getByRole("listitem")).toHaveCount(20);
    await page.getByRole("link", { name: "Next" }).click();
    await expect(page).toHaveURL(/page=2$/);
    await expect(forkList(page).getByRole("listitem")).toHaveCount(1);
  } finally {
    await destroy(w);
  }
});
