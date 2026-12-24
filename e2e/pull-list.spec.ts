import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { SEED } from "./seed.ts";
import { PULLS, writeFile } from "./seed-pulls.ts";
import { QUEUE } from "./seed-queue.ts";

/**
 * Liste der Pull Requests mit Prüfungen, Konflikt, Entwurf und Reviews je Zeile und den Schnellfiltern, gegen
 * acme/review-queue (e2e/seed-queue.ts, nur gelesen) und den Konflikt in acme/showcase (e2e/seed-pulls.ts).
 */

const QUEUE_PULLS = `/${SEED.org}/${QUEUE.repo}/pulls`;
const ALL = [
  QUEUE.ready,
  QUEUE.readyNoChecks,
  QUEUE.failing,
  QUEUE.conflict,
  QUEUE.draft,
  QUEUE.waiting,
  QUEUE.changes,
];

const row = (page: Page, title: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("link", { name: title, exact: true }) });

/** Titel der sichtbaren Zeilen, sortiert */
async function titles(page: Page): Promise<string[]> {
  const names = await page.getByRole("link").allTextContents();
  return names.filter((name) => (ALL as readonly string[]).includes(name)).sort();
}

test.describe("ohne Anmeldung", () => {
  test("jede Zeile zeigt Prüfungen, Konflikt, Entwurf, Review und Größe", async ({ page }) => {
    await page.goto(QUEUE_PULLS);
    await expect(row(page, QUEUE.ready).getByText("Checks passed")).toBeVisible();
    await expect(row(page, QUEUE.ready).getByText("Approved", { exact: true })).toBeVisible();
    await expect(row(page, QUEUE.ready).getByText("1 file")).toBeVisible();
    await expect(row(page, QUEUE.failing).getByText("Checks failed")).toBeVisible();
    await expect(row(page, QUEUE.conflict).getByText("Conflict", { exact: true })).toBeVisible();
    await expect(row(page, QUEUE.draft).getByText("Draft", { exact: true })).toBeVisible();
    await expect(row(page, QUEUE.draft).getByRole("img", { name: "Draft" })).toBeVisible();
    await expect(row(page, QUEUE.waiting).getByText("Checks running")).toBeVisible();
    await expect(row(page, QUEUE.changes).getByText("Changes requested")).toBeVisible();
    await expect(row(page, QUEUE.readyNoChecks).getByText(/^Checks/)).toHaveCount(0);
    // „Wartet auf mich“ gibt es nur angemeldet
    await expect(page.getByRole("button", { name: /Waiting for me/ })).toHaveCount(0);
  });

  test("die Zeilen stehen da, bevor Prüfungen und Reviews geladen sind", async ({ page }) => {
    // Die Anfrage wird nur aufgehalten; die Antwort kommt von Forgejo
    const gate = Promise.withResolvers<void>();
    await page.route("**/_serverFn/**", async (route) => {
      if (route.request().method() === "POST") await gate.promise;
      await route.continue();
    });
    await page.goto(`${QUEUE_PULLS}?filter=ready`);
    await expect(page.getByRole("button", { name: /^All/ })).toContainText(String(ALL.length));
    await expect(page.getByRole("button", { name: /^Ready/ })).toContainText("…");
    await page.getByRole("button", { name: /^All/ }).click();
    await expect(page.getByRole("link", { name: QUEUE.ready, exact: true })).toBeVisible();
    await expect(page.getByText(/^(Approved|Not approved yet|Checks .+)$/)).toHaveCount(0);
    await expect(page.getByRole("status").getByText("Loading checks and reviews…")).toBeAttached();
    await page.setViewportSize({ width: 390, height: 800 });
    const heights = () =>
      page.locator("main li:has([data-row-link])").evaluateAll((rows) => rows.map((row) => row.clientHeight));
    const before = await heights();
    gate.resolve();
    await expect(row(page, QUEUE.ready).getByText("Approved", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Ready/ })).toContainText("2");
    await expect(page.getByText("Loading checks and reviews…")).toHaveCount(0);
    // Auf dem Telefon bleibt jede Zeile so hoch, wie sie war
    expect(before.length).toBe(ALL.length);
    expect(await heights()).toEqual(before);
  });

  test("lassen sich Prüfungen und Reviews nicht laden, bleibt die Liste und lädt auf Wunsch neu", async ({ page }) => {
    await page.route("**/_serverFn/**", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue(),
    );
    await page.goto(QUEUE_PULLS);
    await expect(page.getByRole("alert")).toContainText("could not be loaded", { timeout: 20_000 });
    await expect(page.getByRole("link", { name: QUEUE.ready, exact: true })).toBeVisible();
    await expect(row(page, QUEUE.ready).getByText("Not approved yet")).toHaveCount(0);
    await page.unroute("**/_serverFn/**");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(row(page, QUEUE.ready).getByText("Approved", { exact: true })).toBeVisible();
  });

  test("der Kopf nennt den Stand auf jedem Tab und führt zum Merge-Panel", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    const status = page.getByRole("list", { name: "Status", exact: true });
    const panel = page.getByRole("region", { name: "Merge" });
    await page.goto(QUEUE_PULLS);
    await page.getByRole("link", { name: QUEUE.failing, exact: true }).click();
    await expect(status.getByText("Checks failed")).toBeVisible();
    const jump = page.getByRole("link", { name: "Go to merge" });
    await expect(jump).not.toHaveAttribute("aria-current");
    // Auch beim zweiten Klick, wenn die Adresse schon auf das Panel zeigt
    for (const _ of [1, 2]) {
      await jump.click();
      await expect(panel).toBeFocused();
      await expect(panel).toBeInViewport();
      await jump.focus();
    }
    await page.getByRole("link", { name: /^Files changed/ }).click();
    await expect(jump).not.toHaveAttribute("aria-current");
    await expect(page.locator("nav a[aria-current=page]")).toHaveText([/^Pull requests/, /^Files changed/]);
    await expect(status.getByText("Checks failed")).toBeVisible();
    await page.getByRole("link", { name: "Go to merge" }).click();
    await expect(page).toHaveURL(/\/pulls\/\d+#merge$/);
    await expect(panel).toBeFocused();
    await expect(panel).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

    await page.goto(`/${SEED.org}/${SEED.repo}/pulls?state=closed&q=${encodeURIComponent(PULLS.merged.title)}`);
    await page.getByRole("link", { name: PULLS.merged.title, exact: true }).click();
    await expect(page.getByRole("heading", { name: PULLS.merged.title })).toBeVisible();
    await expect(status).toHaveCount(0);
  });

  test("„bereit“ und „kaputt“ filtern die Seite und stehen in der Adresse", async ({ page }) => {
    await page.goto(QUEUE_PULLS);
    await expect(page.getByText("Quick filters only look at the pull requests on this page.")).toBeVisible();
    await page.getByRole("button", { name: /^Ready/ }).click();
    await expect(page).toHaveURL(/filter=ready/);
    await expect(page.getByRole("button", { name: /^Ready/ })).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => titles(page)).toEqual([QUEUE.ready, QUEUE.readyNoChecks].sort());

    await page.getByRole("button", { name: /^Broken/ }).click();
    await expect(page).toHaveURL(/filter=broken/);
    await expect.poll(() => titles(page)).toEqual([QUEUE.failing, QUEUE.conflict].sort());

    await page.getByRole("button", { name: /^All/ }).click();
    await expect(page).not.toHaveURL(/filter=/);
    await expect.poll(() => titles(page)).toEqual([...ALL].sort());
  });

  test("der Konflikt der Testdaten in showcase ist kaputt, nicht bereit", async ({ page }) => {
    // Mit Suche, weil andere Tests in showcase Pull Requests anlegen; die Suche lädt über die Issue-Liste
    const search = `q=${encodeURIComponent(PULLS.conflict.title)}`;
    await page.goto(`/${SEED.org}/${SEED.repo}/pulls?${search}&filter=broken`);
    await expect(row(page, PULLS.conflict.title).getByText("Conflict", { exact: true })).toBeVisible();
    await page.goto(`/${SEED.org}/${SEED.repo}/pulls?${search}&filter=ready`);
    await expect(page.getByText("No pull request on this page matches")).toBeVisible();
  });

  test("geschlossene Pull Requests ohne Schnellfilter", async ({ page }) => {
    const search = `q=${encodeURIComponent(PULLS.merged.title)}`;
    await page.goto(`/${SEED.org}/${SEED.repo}/pulls?${search}&state=closed&filter=broken`);
    await expect(row(page, PULLS.merged.title).getByRole("img", { name: "Merged" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Broken/ })).toHaveCount(0);
  });
});

test("„bereit“ ohne Zustimmung, solange der Ziel-Branch keine verlangt", async ({ page }) => {
  // Eigenes Repo, weil der Test einen Branch-Schutz anlegt; acme/review-queue bleibt unverändert
  const admin = api();
  const name = `queue-rule-${Date.now()}`;
  const repo = `/repos/${SEED.org}/${name}`;
  await admin("POST", `/orgs/${SEED.org}/repos`, { name, auto_init: true, readme: "Default" });
  const title = "Unreviewed but green";
  const head = await writeFile(admin, {
    repo,
    branch: "feature/green",
    from: "main",
    path: "green.md",
    content: "# Green\n",
    message: title,
  });
  const pull = await admin<{ number: number }>("POST", `${repo}/pulls`, { title, head: "feature/green", base: "main" });
  await admin("POST", `${repo}/statuses/${head}`, { context: QUEUE.check, state: "success" });
  await expect
    .poll(async () => (await admin<{ mergeable: boolean }>("GET", `${repo}/pulls/${pull.number}`)).mergeable)
    .toBe(true);

  await page.goto(`/${SEED.org}/${name}/pulls?filter=ready`);
  await expect(row(page, title).getByText("Not approved yet")).toBeVisible();

  // Mit Branch-Schutz, der eine Zustimmung verlangt, ist derselbe Pull Request nicht mehr bereit
  await admin("POST", `${repo}/branch_protections`, { rule_name: "main", required_approvals: 1 });
  await page.reload();
  await expect(page.getByText("No pull request on this page matches")).toBeVisible();
  await admin("DELETE", repo);
});

test.describe("als alice", () => {
  test.use({ storageState: ALICE_STATE });

  test("„wartet auf mich“ zeigt die Pull Requests mit angefragtem Review", async ({ page }) => {
    await page.goto(QUEUE_PULLS);
    await expect(row(page, QUEUE.waiting).getByText("Your review is requested")).toBeVisible();
    await page.getByRole("button", { name: /Waiting for me/ }).click();
    await expect(page).toHaveURL(/filter=waiting/);
    await expect.poll(() => titles(page)).toEqual([QUEUE.waiting]);
  });
});
