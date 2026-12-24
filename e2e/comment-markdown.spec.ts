import { expect, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { SEED } from "./seed.ts";
import { aliceRepo } from "./seed-settings.ts";

/** Kommentare zeigen Zeilenumbrüche und Verweise wie Forgejo, Dateien nicht; gegen das echte Forgejo */

const admin = api();
const TEXT = `first line\nsecond line, see #1, !2 and ${SEED.org}/${SEED.repo}#1`;

test.use({ storageState: ALICE_STATE });

test("Zeilenumbrüche und Verweise im Kommentar, in der Vorschau und in der Datei", async ({ page }) => {
  const name = await aliceRepo(admin, "comment-md");
  const repo = `/repos/${SEED.user}/${name}`;
  try {
    await admin("POST", `${repo}/issues`, { title: "Target" });
    await admin("POST", `${repo}/issues`, { title: "Lines", body: TEXT });
    const content = Buffer.from(TEXT).toString("base64");
    await admin("POST", `${repo}/contents/lines.md`, { content, message: "Add file" });

    await page.goto(`/${SEED.user}/${name}/blob/main/lines.md`);
    const inFile = page.getByRole("paragraph").filter({ hasText: "second line" });
    await expect(inFile).toBeVisible();
    await expect(inFile.locator("br")).toHaveCount(0);
    await expect(inFile.getByRole("link", { name: "#1", exact: true })).toHaveCount(0);

    await page.goto(`/${SEED.user}/${name}/issues/2`);
    const body = page.getByRole("paragraph").filter({ hasText: "second line" });
    await expect(body.locator("br")).toHaveCount(1);
    await expect(body.getByRole("link", { name: "!2" })).toHaveAttribute("href", `/${SEED.user}/${name}/pulls/2`);
    await expect(body.getByRole("link", { name: `${SEED.org}/${SEED.repo}#1` })).toHaveAttribute(
      "href",
      `/${SEED.org}/${SEED.repo}/issues/1`,
    );

    await page.getByRole("textbox", { name: "New comment" }).fill("one\ntwo #1");
    await page.getByRole("tab", { name: "Preview" }).click();
    const preview = page.getByRole("tabpanel").getByRole("paragraph");
    await expect(preview.locator("br")).toHaveCount(1);
    await page.getByRole("tab", { name: "Write" }).click();
    await page.getByRole("textbox", { name: "New comment" }).fill("");

    // !2 ist hier ein Issue: wie in Forgejo geht es dorthin weiter
    await body.getByRole("link", { name: "!2" }).click();
    await expect(page).toHaveURL(new RegExp(`/${name}/issues/2$`));
    await expect(page.getByRole("heading", { name: "Lines" })).toBeVisible();
    await page.goto(`/${SEED.user}/${name}/pulls/99`);
    await expect(page.getByText("Not found").first()).toBeVisible();
    await page.goto(`/${SEED.user}/${name}/issues/2`);

    await body.getByRole("link", { name: "#1", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${name}/issues/1$`));
    await expect(page.getByRole("heading", { name: "Target" })).toBeVisible();
  } finally {
    await admin("DELETE", repo);
  }
});
