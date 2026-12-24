import { expect, type Page, test } from "@playwright/test";
import { SEED } from "./seed.ts";
import { FILES, manyFilePath } from "./seed-files.ts";

/** Tastenkürzel auf den Seiten eines Repos (Issue #3): `t` sucht Dateien, `w` öffnet die Ref-Auswahl, `?` zeigt sie */

const finder = (page: Page) => page.getByRole("dialog", { name: "Go to file" });

/** Erst nach dem Hydrieren hören die Kürzel */
async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

test("t sucht auf jeder Repo-Seite im Standard-Branch, Enter öffnet die Datei", async ({ page }) => {
  await open(page, `/${SEED.org}/${SEED.repo}/issues`);
  await page.keyboard.press("t");
  await expect(finder(page)).toBeVisible();
  await page.keyboard.type("math");
  await expect(finder(page).getByRole("option", { name: "src/lib/math.ts" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`/${SEED.org}/${SEED.repo}/blob/main/src/lib/math.ts`);
  await expect(finder(page)).toHaveCount(0);
});

test("t sucht im Ref der Seite, auch über den Knopf", async ({ page }) => {
  await open(page, `/${SEED.org}/${SEED.repo}/tree/${SEED.branch}`);
  await page.getByRole("button", { name: "Go to file" }).click();
  await finder(page).getByRole("combobox").fill("notes");
  await finder(page).getByRole("option", { name: "feature/notes.md" }).click();
  await expect(page).toHaveURL(`/${SEED.org}/${SEED.repo}/blob/${SEED.branch}/feature/notes.md`);
  await expect(page.getByText("Only on the feature branch.")).toBeVisible();
});

test("w öffnet die Ref-Auswahl, der Pfad bleibt", async ({ page }) => {
  await open(page, `/${SEED.org}/${SEED.repo}/tree/main/src`);
  await page.keyboard.press("w");
  await expect(page.getByPlaceholder("Find a branch or tag…")).toBeFocused();
  await page.keyboard.type("nested");
  await expect(page.getByRole("option", { name: SEED.branch })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`/${SEED.org}/${SEED.repo}/tree/${SEED.branch}/src`);
});

test("? zeigt die Kürzel auf Englisch und Deutsch", async ({ page }) => {
  await open(page, `/${SEED.org}/${SEED.repo}`);
  await page.keyboard.press("?");
  const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(help.getByText("Find a file")).toBeVisible();
  await expect(help.getByText("Switch branch or tag")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.context().addCookies([{ name: "verzweigt-locale", value: "de", url: page.url() }]);
  await open(page, `/${SEED.org}/${SEED.repo}`);
  await page.keyboard.press("?");
  const hilfe = page.getByRole("dialog", { name: "Tastenkürzel" });
  await expect(hilfe.getByText("Datei suchen")).toBeVisible();
  await expect(hilfe.getByText("Branch oder Tag wechseln")).toBeVisible();
});

test("In Eingabefeldern und abgeschaltet lösen die Tasten nichts aus", async ({ page }) => {
  await open(page, `/${SEED.org}/${SEED.repo}/issues`);
  const search = page.getByRole("searchbox", { name: "Search issues…" });
  await search.click();
  await page.keyboard.type("tw?");
  await expect(search).toHaveValue(/tw\?$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "Preferences" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Single-key shortcuts" }).click();
  await page.keyboard.press("t");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await page.waitForLoadState("networkidle");
  await page.keyboard.press("t");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "Preferences" }).click();
  await expect(page.getByRole("menuitemcheckbox", { name: "Single-key shortcuts" })).not.toBeChecked();
  await page.getByRole("menuitemcheckbox", { name: "Single-key shortcuts" }).click();
  await page.keyboard.press("t");
  await expect(finder(page)).toBeVisible();
});

test("Ein Repo mit mehr Dateien, als die Suche lädt, bleibt bedienbar", async ({ page }) => {
  await open(page, `/${SEED.org}/${FILES.repo}`);
  await page.keyboard.press("t");
  await expect(finder(page).getByText("only its first 10,000 entries are searched")).toBeVisible();
  await expect(finder(page).getByText(/^Showing 50 of [\d,]+ matches/)).toBeVisible();
  const path = manyFilePath(4242);
  await page.keyboard.type(path.split("/")[1] ?? "");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`/${SEED.org}/${FILES.repo}/blob/main/${path}`);
  await expect(page.getByText("file 4242")).toBeVisible();
});

/** Eingabe und Enter ohne Pause dazwischen: Die Liste zeigt da noch die Treffer von vorher */
const typeAndEnter = (page: Page, text: string, keyCode = 13) =>
  finder(page)
    .getByRole("combobox")
    .evaluate(
      (input: HTMLInputElement, [value, code]) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, keyCode: code }),
        );
      },
      [text, keyCode] as const,
    );

test("Enter gleich nach dem Tippen öffnet den Treffer der Eingabe, nicht den der alten Liste", async ({ page }) => {
  await open(page, `/${SEED.org}/${FILES.repo}`);
  await page.keyboard.press("t");
  await expect(finder(page).getByText(/^Showing 50 of [\d,]+ matches/)).toBeVisible();
  const path = manyFilePath(4242);
  const name = path.split("/")[1] ?? "";
  // Enter, das nur eine IME-Eingabe bestätigt, öffnet nichts (Safari: keyCode 229)
  await typeAndEnter(page, name, 229);
  await expect(finder(page).getByRole("option")).toHaveCount(1);
  await finder(page).getByRole("combobox").fill("");
  await expect(finder(page).getByText(/^Showing 50 of [\d,]+ matches/)).toBeVisible();
  await typeAndEnter(page, name);
  await expect(page).toHaveURL(`/${SEED.org}/${FILES.repo}/blob/main/${path}`);
});
