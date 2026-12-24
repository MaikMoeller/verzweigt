import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { SEED } from "./seed.ts";
import { aliceRepo } from "./seed-settings.ts";

/** Einzelne Kommentare verlinken und zitieren; in einem eigenen Repo von alice */

test.use({ storageState: ALICE_STATE, viewport: { width: 1000, height: 500 } });

const admin = api();
let repo = "";
let comments: { id: number; html_url: string }[] = [];

const card = (page: Page, text: string) => page.getByRole("article").filter({ hasText: text });

test.beforeAll(async () => {
  repo = `/${SEED.user}/${await aliceRepo(admin, "comment-links")}`;
  await admin("POST", `/repos${repo}/issues`, { title: "Long talk", body: "The start" });
  const post = (body: string) =>
    admin<{ id: number; html_url: string }>("POST", `/repos${repo}/issues/1/comments`, { body });
  comments = [];
  for (let n = 1; n <= 8; n++) comments.push(await post(`Reply ${n}\nwith **two** lines`));
  await admin("POST", `/repos${repo}/issues/1/comments`, { body: `See ${comments[2]?.html_url}` });
});
test.afterAll(() => admin("DELETE", `/repos${repo}`));

test("der Anker von Forgejo führt zum Kommentar, die Zeit im Kopf verlinkt ihn", async ({ page }) => {
  const hash = new URL(comments[4]?.html_url ?? "").hash;
  await page.goto(`${repo}/issues/1${hash}`);
  await expect(card(page, "Reply 5")).toBeInViewport();
  await expect(card(page, "Reply 1")).not.toBeInViewport();

  await card(page, "Reply 7").getByTitle("Link to this comment").click();
  await expect(page).toHaveURL(`${repo}/issues/1#issuecomment-${comments[6]?.id}`);

  // Ein Link auf den Kommentar im Text bleibt in Verzweigt
  const link = page.getByRole("article").last().locator(".markdown a");
  await expect(link).toHaveAttribute("href", `${repo}/issues/1#issuecomment-${comments[2]?.id}`);
  await link.click();
  await expect(card(page, "Reply 3")).toBeInViewport();
});

test("Zitieren hängt den Text an den Entwurf und holt das Feld nach vorn", async ({ page }) => {
  await page.goto(`${repo}/issues/1`);
  const field = page.getByRole("textbox", { name: "New comment" });
  await field.fill("Hello");
  // Der Entwurf geht beim Sprung zu einem Anker nicht verloren und fragt nicht nach
  page.on("dialog", () => expect(false, "keine Nachfrage").toBe(true));
  await card(page, "Reply 1").getByTitle("Link to this comment").click();
  await expect(page).toHaveURL(/#issuecomment-/);

  await page.getByRole("tab", { name: "Preview" }).last().click();
  await card(page, "Reply 2").getByRole("button", { name: "Quote reply" }).click();
  await expect(field).toBeFocused();
  await page.keyboard.type("Agreed");
  await expect(field).toHaveValue("Hello\n\n> Reply 2\n> with **two** lines\n\nAgreed");
});

test("andere Suchparameter ersetzen das Formular und fragen deshalb nach dem Entwurf", async ({ page }) => {
  await admin("POST", `/repos${repo}/milestones`, { title: "Soon" });
  await page.goto(`${repo}/milestones`);
  await page.getByRole("button", { name: "Edit" }).first().click();
  await page.getByLabel("Title").last().fill("Later");
  const asked = page.waitForEvent("dialog");
  void page
    .getByRole("link", { name: /Closed/ })
    .or(page.getByRole("button", { name: /Closed/ }))
    .first()
    .click();
  await (await asked).dismiss();
  await expect(page.getByLabel("Title").last()).toHaveValue("Later");
});

test("ein Zeilenkommentar hat in der Unterhaltung den Anker von Forgejo", async ({ page }) => {
  await admin("POST", `/repos${repo}/contents/line.txt`, {
    content: Buffer.from("one\n").toString("base64"),
    new_branch: "line",
    message: "Line",
  });
  const pull = await admin<{ number: number }>("POST", `/repos${repo}/pulls`, {
    title: "Line",
    head: "line",
    base: "main",
    body: "Text\n\n".repeat(40),
  });
  const review = await admin<{ id: number }>("POST", `/repos${repo}/pulls/${pull.number}/reviews`, {
    event: "COMMENT",
    body: "",
    comments: [{ path: "line.txt", new_position: 1, body: "On this line" }],
  });
  const [comment] = await admin<{ html_url: string }[]>(
    "GET",
    `/repos${repo}/pulls/${pull.number}/reviews/${review.id}/comments`,
  );
  await page.goto(`${repo}/pulls/${pull.number}${new URL(comment?.html_url ?? "").hash}`);
  await expect(card(page, "On this line").last()).toBeInViewport();
});

test("ohne Anmeldung gibt es den Link, aber kein Zitieren", async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto(`/${SEED.org}/${SEED.repo}/issues/1`);
  await expect(page.locator('a[href^="#issuecomment-"]').first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Quote reply" })).toHaveCount(0);
  await context.close();
});
