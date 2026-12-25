import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { allPages, signedInPages } from "./pages.ts";
import { SEED } from "./seed.ts";
import { ACTIONS, firstArtifactRun } from "./seed-actions.ts";
import { FILES } from "./seed-files.ts";
import { FORKS } from "./seed-forks.ts";

/**
 * Jede Seite läuft durch axe (WCAG 2.1 A und AA), hell und dunkel. checks pages (checks.json) prüft, dass jede Route
 * hier vorkommt; die Pfade stehen in e2e/pages.ts und zur Sicherheit noch einmal hier:
 * "/" "/acme" "/acme/showcase" "/acme/showcase/tree/main/src" "/acme/showcase/blob/main/src/main.ts"
 * "/acme/showcase/commits/main" "/acme/showcase/commit/0000000" "/acme/showcase/releases" "/acme/showcase/branches"
 * "/acme/showcase/tree/${splat}" "/acme/showcase/blob/${splat}" (Ref und Pfad im Splat)
 * "/acme/showcase/src/${splat}" (zeigt nichts, leitet auf /blob um; e2e/permalinks.spec.ts)
 * "/acme/showcase/issues" "/acme/showcase/issues/1" "/acme/showcase/milestones" "/acme/showcase/labels" "/acme/showcase/pulls"
 * "/acme/showcase/pulls/4" "/acme/showcase/pulls/4/commits" "/acme/showcase/pulls/4/files"
 * "/acme/showcase/compare/${splat}" (Basis...Kopf im Splat, "/acme/showcase/compare/main...develop")
 * "/acme/pipelines/actions" "/acme/pipelines/actions/runs/1" "/acme/pipelines/actions/dispatch"; angemeldet "/explore" "/repo/create" "/repo/migrate" "/issues" "/pulls" "/notifications"
 * "/acme/showcase/releases/new" "/acme/showcase/releases/1/edit" (die ID des Releases v1.0.0, unten nachgeschlagen)
 * "/acme/showcase/edit/${splat}" "/acme/showcase/new/${splat}" "/acme/showcase/delete/${splat}" (Branch und Pfad im Splat)
 * "/acme/showcase/issues/new" "/acme/review-queue/issues/new" "/acme/governance/settings" "/acme/governance/settings/collaboration"
 * "/acme/governance/settings/branches" "/acme/governance/settings/tags" "/acme/governance/settings/keys"
 * "/acme/governance/settings/hooks" "/acme/governance/settings/mirrors" "/acme/governance/settings/actions"
 * "/org/workshop/settings" "/org/workshop/settings/members" "/org/workshop/settings/teams"
 * "/org/workshop/settings/teams/reviewers" "/org/workshop/settings/labels" "/org/workshop/settings/hooks" "/org/workshop/settings/actions"
 * "/user/settings" "/user/settings/emails" "/user/settings/keys" "/user/settings/applications" "/user/settings/blocked"
 * "/user/settings/actions" "/user/settings/agents" "/acme/upstream/forks" "/user/stars"
 */

type AxePage = { name: string; path: string };

async function violations(browser: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page: browser })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

function axeTests(pages: AxePage[]) {
  for (const scheme of ["light", "dark"] as const) {
    for (const page of pages) {
      test(`axe ${scheme}: ${page.name}`, async ({ page: browser }) => {
        await browser.emulateMedia({ colorScheme: scheme });
        await browser.goto(page.path);
        await browser.waitForLoadState("networkidle");
        expect(await violations(browser)).toEqual([]);
      });
    }
  }
}

const anonymous = await allPages();

test.describe("ohne Anmeldung", () => axeTests(anonymous));

test.describe("als alice", () => {
  test.use({ storageState: ALICE_STATE });
  axeTests(signedInPages());
});

/**
 * Artefakte eines Laufs mit Löschen-Knopf: der älteste Lauf von artifact.yml aus dem Seeden. Er wartet nach dem Start
 * auf den Runner; die Prüfung wartet, bis die Artefakte da sind.
 */
test.describe("Artefakte eines Laufs", () => {
  test.use({ storageState: ALICE_STATE });
  for (const scheme of ["light", "dark"] as const) {
    test(`axe ${scheme}: Artefakte`, async ({ page }) => {
      const number = await firstArtifactRun(api());
      await page.emulateMedia({ colorScheme: scheme });
      await expect(async () => {
        await page.goto(`/${SEED.org}/${ACTIONS.repo}/actions/runs/${number}`);
        await expect(page.getByRole("region", { name: "Artifacts" })).toBeVisible({ timeout: 1_000 });
      }).toPass({ timeout: 60_000 });
      await page.waitForLoadState("networkidle");
      expect(await violations(page)).toEqual([]);
    });
  }
});

/** Release bearbeiten mit Anhängen: v1.0.0 aus dem Seeden, die ID schlägt die Prüfung nach; geändert wird nichts */
test.describe("Release bearbeiten", () => {
  test.use({ storageState: ALICE_STATE });
  for (const scheme of ["light", "dark"] as const) {
    test(`axe ${scheme}: Release bearbeiten`, async ({ page }) => {
      const release = await api()<{ id: number }>("GET", `/repos/${SEED.org}/${SEED.repo}/releases/tags/v1.0.0`);
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(`/${SEED.org}/${SEED.repo}/releases/${release.id}/edit`);
      await expect(page.getByRole("region", { name: "Assets" })).toBeVisible();
      await page.waitForLoadState("networkidle");
      expect(await violations(page)).toEqual([]);
    });
  }
});

/** Formular „Neuer Fork“ mit einem ungültigen Namen; angelegt wird nichts */
test.describe("Fork anlegen", () => {
  test.use({ storageState: ALICE_STATE });
  for (const scheme of ["light", "dark"] as const) {
    test(`axe ${scheme}: Fork anlegen`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(`/${SEED.org}/${FORKS.repo}/forks`);
      await page.waitForLoadState("networkidle");
      await page.getByRole("button", { name: "New fork" }).click();
      const form = page.getByRole("form", { name: "New fork" });
      await expect(form.getByLabel("Owner")).toBeEnabled();
      await form.getByLabel("Repository name").fill("not valid");
      await expect(form.getByLabel("Repository name")).toHaveAttribute("aria-invalid", "true");
      expect(await violations(page)).toEqual([]);
    });
  }
});

/** Dialoge der Tastenkürzel (Issue #3): die Dateisuche mit Hinweis auf die gekürzte Liste und die Übersicht `?` */
test.describe("Dateisuche und Kürzel", () => {
  for (const scheme of ["light", "dark"] as const) {
    test(`axe ${scheme}: Dateisuche`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(`/${SEED.org}/${FILES.repo}`);
      await page.waitForLoadState("networkidle");
      await page.getByRole("button", { name: "Go to file" }).click();
      await expect(page.getByRole("option").first()).toBeVisible();
      expect(await violations(page)).toEqual([]);
    });

    test(`axe ${scheme}: Kürzel`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(`/${SEED.org}/${SEED.repo}`);
      await page.waitForLoadState("networkidle");
      await page.keyboard.press("?");
      await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
      expect(await violations(page)).toEqual([]);
    });
  }
});
