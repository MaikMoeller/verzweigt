import { expect, test } from "@playwright/test";
import { ALICE_STATE } from "./auth.ts";
import { SEED } from "./seed.ts";

/** Feinschliff der Oberfläche (#2): Klon-Popover, Bewegung, Farbe der Browserleiste */

test("Klon-Popover zeigt die HTTPS-Adresse ganz", async ({ page }) => {
  await page.goto("/acme/showcase");
  await page.getByRole("button", { name: "Clone" }).click();
  const https = page.getByRole("textbox", { name: "HTTPS" });
  await expect(https).toHaveValue(/\/acme\/showcase\.git$/);
  const fits = await https.evaluate((input: HTMLInputElement) => input.scrollWidth <= input.clientWidth);
  expect(fits).toBe(true);
});

test("Klon-Popover ragt auf dem Telefon nicht über den Rand", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/acme/showcase");
  await page.getByRole("button", { name: "Clone" }).click();
  const popover = page.getByRole("dialog");
  await expect(popover).toBeVisible();
  const box = await popover.boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(360);
});

test("Repo-Übersicht ist auf dem Telefon nicht breiter als der Bildschirm", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`/${SEED.user}/${SEED.userRepo}`);
  await expect(page.getByRole("heading", { name: "Latest commits" })).toBeVisible();
  // Ein langer Commit-Titel in „Letzte Commits“ darf die Spalte des Rasters nicht über die Breite hinaus dehnen
  await expect(page.getByRole("link", { name: SEED.longCommitTitle }).first()).toBeVisible();
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
});

test("Tabs auf dem Telefon: der aktive ist im Bild, der Repo-Kopf auf Unterseiten kleiner", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const nav = page.getByRole("navigation", { name: "Repository" });
  for (const [path, name] of [
    ["releases", /^Releases/],
    ["commits/main", /^Commits/],
    ["pulls", /^Pull requests/],
    ["", /^Code/],
  ] as const) {
    await page.goto(`/${SEED.org}/${SEED.repo}/${path}`);
    const tab = nav.getByRole("link", { name });
    await expect(tab).toHaveAttribute("aria-current", "page");
    await expect(tab).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Clone" })).toBeVisible({ visible: path === "" });
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/${SEED.org}/${SEED.repo}/pulls`);
  await expect(page.getByRole("button", { name: "Clone" })).toBeVisible();
});

test.describe("mit Schreibrecht", () => {
  test.use({ storageState: ALICE_STATE });

  test("„Explore“ nennt angemeldet nicht nur öffentliche Repos", async ({ page }) => {
    await page.goto("/explore");
    await expect(page.getByText(/^Repositories on /)).toBeVisible();
    await expect(page.getByText(/^Public repositories/)).toHaveCount(0);
  });

  test("Repo-Übersicht passt auch mit „Neue Datei“ auf das Telefon", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(`/${SEED.org}/${SEED.repo}`);
    await expect(page.getByRole("link", { name: "New file" })).toBeVisible();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(360);
  });

  test("Menü auf dem Telefon: Konto und Darstellung sind auch mit vielen zuletzt angesehenen Repos erreichbar", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    const recent = Array.from({ length: 6 }, (_, index) => `acme/repo-${index}`);
    await page.addInitScript((list) => localStorage.setItem("verzweigt-recent", JSON.stringify(list)), recent);
    await page.goto("/");
    await page.getByRole("button", { name: "Menu" }).click();
    const menu = page.getByRole("dialog");
    await expect(menu.getByRole("link", { name: "acme/repo-5" })).toBeAttached();
    // Mit dem Rad wie mit dem Finger; ein Skript könnte auch einen Kasten rollen, der sich sonst nicht rollen lässt
    await menu.getByRole("link", { name: "Issues" }).hover();
    await page.mouse.wheel(0, 2_000);
    await expect(menu.getByRole("link", { name: "Source code" })).toBeInViewport({ ratio: 1 });
  });
});

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test(`Skeletons beim Laden, reducedMotion ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/acme/showcase");
    // Server-Funktionen beim Wechsel ohne Neuladen verzögern, damit der Ladezustand stehen bleibt
    await page.route("**/_serverFn/**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await page.getByRole("link", { name: /^Releases\b/ }).click();
    const skeleton = page.locator('[aria-busy="true"] > div[aria-hidden="true"]').first();
    await expect(skeleton).toBeAttached();
    const animation = await skeleton.evaluate((element) => getComputedStyle(element).animationName);
    expect(animation === "none").toBe(reducedMotion === "reduce");
  });
}

test("Farbe der Browserleiste folgt Theme und Modus", async ({ page, context }) => {
  await page.goto("/");
  const colors = () =>
    page
      .locator('meta[name="theme-color"]')
      .evaluateAll((metas) => metas.map((meta) => [meta.getAttribute("content"), meta.getAttribute("media")]));
  expect(await colors()).toEqual([
    ["#fafafa", "(prefers-color-scheme: light)"],
    ["#0f0f11", "(prefers-color-scheme: dark)"],
  ]);
  await context.addCookies([{ name: "verzweigt-mode", value: "dark", url: page.url() }]);
  await page.reload();
  expect(await colors()).toEqual([["#0f0f11", null]]);
});
