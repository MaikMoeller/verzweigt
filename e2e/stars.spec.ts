import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { signIn } from "./auth.ts";
import { SEED } from "./seed.ts";
import { FORKS } from "./seed-forks.ts";
import { createUser, OTHER_PASSWORD } from "./seed-settings.ts";

/** Die Seite mit den eigenen Sternen; jede Person legt der Test selbst an, damit die Sterne von alice bleiben */

const admin = api();
const stars = (page: Page) => page.getByRole("region", { name: "Stars", exact: true });

test("eigene Sterne: leer, nach dem Setzen in der Liste, nach dem Entfernen weg", async ({ page }) => {
  const login = await createUser(admin, "stargazer");
  try {
    await signIn(page, login, OTHER_PASSWORD);
    const nav = page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Stars" });
    await nav.click();
    await expect(page).toHaveURL("/user/stars");
    await expect(stars(page).getByText("No stars yet")).toBeVisible();

    // Ohne Neuladen über die Oberfläche: Der Stern macht die geladene Liste ungültig
    await page.getByRole("link", { name: "Explore" }).click();
    await page.getByRole("searchbox").fill(FORKS.repo);
    await page.getByRole("searchbox").press("Enter");
    await page.getByRole("link", { name: new RegExp(`${SEED.org}/${FORKS.repo}`) }).click();
    const star = page.getByRole("button", { name: /^Star/ });
    await star.click();
    await expect(star).toHaveAttribute("aria-pressed", "true");
    await nav.click();
    await expect(stars(page).getByRole("listitem")).toHaveCount(1);
    await stars(page)
      .getByRole("link", { name: `${SEED.org}/${FORKS.repo}` })
      .click();
    await expect(star).toHaveAttribute("aria-pressed", "true");
    await star.click();
    await expect(star).toHaveAttribute("aria-pressed", "false");
    await nav.click();
    await expect(stars(page).getByText("No stars yet")).toBeVisible();
  } finally {
    await admin("DELETE", `/admin/users/${login}?purge=true`);
  }
});

test("eigene Sterne seitenweise", async ({ page }) => {
  const login = await createUser(admin, "stars-pages");
  try {
    const names = Array.from({ length: 21 }, (_, index) => `star-${index}`);
    const createStarred = async (name: string) => {
      await admin("POST", `/admin/users/${login}/repos`, { name, private: true });
      await api(login)("PUT", `/user/starred/${login}/${name}`);
    };
    await Promise.all(names.map(createStarred));
    await signIn(page, login, OTHER_PASSWORD, "/user/stars");
    await expect(stars(page).getByRole("listitem")).toHaveCount(20);
    await page.getByRole("link", { name: "Next" }).click();
    await expect(page).toHaveURL(/page=2$/);
    await expect(stars(page).getByRole("listitem")).toHaveCount(1);

    // Der letzte Stern der zweiten Seite fällt weg: zurück auf die erste statt „Noch keine Sterne“
    const last = await stars(page).getByRole("listitem").getByRole("link").first().getAttribute("href");
    await api(login)("DELETE", `/user/starred${last}`);
    await page.reload();
    await expect(stars(page).getByRole("listitem")).toHaveCount(20);
    await expect(page).toHaveURL("/user/stars");

    // Mit einem neuen 21. Stern springt „Weiter“ nicht mit dem alten Stand der zweiten Seite zurück
    await page.evaluate((to) => {
      window.history.pushState({}, "", to);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, last ?? "");
    const star = page.getByRole("button", { name: /^Star/ });
    await star.click();
    await expect(star).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("link", { name: "Stars", exact: true }).click();
    // Ohne Hover, der die Seite schon neu lüde
    await page.getByRole("link", { name: "Next" }).dispatchEvent("click", { button: 0 });
    await expect(stars(page).getByRole("listitem")).toHaveCount(1);
    await expect(page).toHaveURL(/page=2$/);
  } finally {
    await admin("DELETE", `/admin/users/${login}?purge=true`);
  }
});

test("ohne Anmeldung: kein Eintrag in der Seitenleiste, die Seite führt zur Anmeldung", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Explore" })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav.getByRole("link", { name: "Explore" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Stars" })).toHaveCount(0);
  await page.goto("/user/stars");
  await expect(page.locator("#user_name")).toBeVisible();
});
