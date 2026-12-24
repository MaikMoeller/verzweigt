import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { ADMIN } from "./forgejo.ts";
import { SEED } from "./seed.ts";
import { aliceRepo } from "./seed-settings.ts";

/** Dateien an Issues hängen und im Text anzeigen, gegen das echte Forgejo, jeder Test in einem eigenen Repo */

const admin = api();
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

async function choose(page: Page, files: { name: string; mimeType: string; buffer: Buffer }[]) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Attach files" }).click();
  await (await chooser).setFiles(files);
}

test.describe("als alice", () => {
  test.use({ storageState: ALICE_STATE });

  test("Bild und Datei anhängen, im privaten Repo sehen, anonym nicht", async ({ page, browser }) => {
    const name = await aliceRepo(admin, "attach");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      await admin("POST", `${repo}/issues`, { title: "With files" });
      const requests: string[] = [];
      page.on("request", (request) => requests.push(request.url()));
      await page.goto(`/${SEED.user}/${name}/issues/1`);
      const editor = page.getByRole("textbox", { name: "New comment" });
      await editor.fill("Before");
      await choose(page, [
        { name: "bild ä.png", mimeType: "image/png", buffer: PNG },
        { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") },
      ]);
      await expect(editor).toHaveValue(
        /^Before\n!\[bild ä\.png\]\(\/attachments\/[0-9a-f-]{36}\)\n\[notes\.txt\]\(\/attachments\/[0-9a-f-]{36}\)\n$/,
      );
      await page.getByRole("button", { name: "Comment", exact: true }).click();
      const image = page.getByRole("img", { name: "bild ä.png" });
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(1);

      const link = page.getByRole("link", { name: "notes.txt" });
      const download = page.waitForEvent("download");
      await link.click();
      expect((await download).suggestedFilename()).toBe("notes.txt");
      // Der Browser lädt nie selbst bei Forgejo
      const own = new URL(page.url()).origin;
      expect(requests.filter((url) => url.startsWith("http") && !url.startsWith(own))).toEqual([]);

      const src = await image.getAttribute("src");
      const anonymous = await browser.newContext({ storageState: { cookies: [], origins: [] } });
      expect((await anonymous.request.get(`${own}${src}`)).status()).toBe(404);
      await anonymous.close();
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("Datei ins Textfeld ziehen, der Name erscheint unverändert", async ({ page }) => {
    const name = await aliceRepo(admin, "attach-drop");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      await admin("POST", `${repo}/issues`, { title: "Drop" });
      await page.goto(`/${SEED.user}/${name}/issues/1`);
      const editor = page.getByRole("textbox", { name: "New comment" });
      await editor.fill("Before");
      const accepted = await editor.evaluate((node) => {
        const drag = (type: string, fill: (data: DataTransfer) => void) => {
          const dataTransfer = new DataTransfer();
          fill(dataTransfer);
          return !node.dispatchEvent(new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true }));
        };
        const file = (data: DataTransfer) => data.items.add(new File(["x"], "__init__<b>.txt", { type: "text/plain" }));
        return {
          text: drag("dragover", (data) => data.setData("text/plain", "Text")),
          over: drag("dragover", file),
          drop: drag("drop", file),
        };
      });
      expect(accepted).toEqual({ text: false, over: true, drop: true });
      await expect(editor).toHaveValue(/\]\(\/attachments\/[0-9a-f-]{36}\)\n$/);
      await page.getByRole("button", { name: "Comment", exact: true }).click();
      await expect(page.getByRole("link", { name: "__init__<b>.txt", exact: true })).toBeVisible();
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("aus der Zwischenablage beim Bearbeiten, verbotener Typ mit Grund", async ({ page }) => {
    const name = await aliceRepo(admin, "attach-paste");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      await admin("POST", `${repo}/issues`, { title: "Paste", body: "Text" });
      await page.goto(`/${SEED.user}/${name}/issues/1`);
      await page.getByRole("button", { name: "Edit comment" }).first().click();
      const editor = page.getByRole("textbox", { name: "Edit comment" });
      await editor.evaluate(
        (node, bytes) => {
          const data = new DataTransfer();
          data.items.add(new File([new Uint8Array(bytes)], "shot.png", { type: "image/png" }));
          node.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
        },
        [...PNG],
      );
      await expect(editor).toHaveValue(/^Text\n!\[shot\.png\]/);
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(page.getByRole("img", { name: "shot.png" })).toBeVisible();

      const exe = (name: string) => ({ name, mimeType: "application/octet-stream", buffer: Buffer.from("MZ") });
      await choose(page, [exe("tool.exe"), exe("other.exe")]);
      await expect(page.getByRole("alert").getByRole("paragraph")).toHaveText([
        "tool.exe: Forgejo doesn't allow this file type.",
        "other.exe: Forgejo doesn't allow this file type.",
      ]);
      const comment = page.getByRole("textbox", { name: "New comment" });
      await expect(comment).toHaveValue("");
      // Der Fehler gehört nicht zum nächsten Kommentar
      await comment.fill("Without it");
      await page.getByRole("button", { name: "Comment", exact: true }).click();
      await expect(comment).toHaveValue("");
      await expect(page.getByRole("alert")).toHaveCount(0);
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("während des Uploads: weitertippen, weitere Dateien, nicht absenden", async ({ page }) => {
    const name = await aliceRepo(admin, "attach-busy");
    const repo = `/repos/${SEED.user}/${name}`;
    const { promise: gate, resolve: release } = Promise.withResolvers<void>();
    const text = (file: string) => ({ name: file, mimeType: "text/plain", buffer: Buffer.from("x") });
    try {
      await admin("POST", `${repo}/issues`, { title: "Busy" });
      await page.goto(`/${SEED.user}/${name}/issues/1`);
      // Hält nur die Anfragen auf, Forgejo antwortet danach selbst
      await page.route("**/upload?name=*", async (route) => {
        await gate;
        await route.continue();
      });
      const editor = page.getByRole("textbox", { name: "New comment" });
      await choose(page, [text("one.txt")]);
      await expect(editor).toHaveValue("[Uploading one.txt…]()\n");
      await editor.press("Control+End");
      await editor.pressSequentially("Hal");
      await choose(page, [text("two.txt")]);
      await editor.pressSequentially("lo");
      await expect(page.getByRole("button", { name: "Comment", exact: true })).toBeDisabled();
      release();
      await expect(editor).toHaveValue(
        /^\[one\.txt\]\(\/attachments\/[0-9a-f-]{36}\)\nHal\n\[two\.txt\]\(\/attachments\/[0-9a-f-]{36}\)\nlo$/,
      );
      await editor.pressSequentially("!");
      await expect(editor).toHaveValue(/lo!$/);
      await expect(page.getByRole("button", { name: "Comment", exact: true })).toBeEnabled();
    } finally {
      release();
      await admin("DELETE", repo);
    }
  });

  test("Abbrechen beendet die übrigen Uploads, die Vorschau zeigt den fertigen Anhang", async ({ page }) => {
    const name = await aliceRepo(admin, "attach-cancel");
    const repo = `/repos/${SEED.user}/${name}`;
    const sent: string[] = [];
    const { promise: gate, resolve: release } = Promise.withResolvers<void>();
    try {
      await admin("POST", `${repo}/issues`, { title: "Cancel", body: "Text" });
      await page.goto(`/${SEED.user}/${name}/issues/1`);
      await page.route("**/upload?name=*", async (route) => {
        sent.push(route.request().url());
        await gate;
        await route.continue().catch(() => undefined);
      });
      await page.getByRole("button", { name: "Edit comment" }).first().click();
      const files = ["a.png", "b.png"].map((file) => ({ name: file, mimeType: "image/png", buffer: PNG }));
      const chooser = page.waitForEvent("filechooser");
      await page.getByRole("button", { name: "Attach files" }).first().click();
      await (await chooser).setFiles(files);
      await expect.poll(() => sent.length).toBe(1);
      await page.getByRole("button", { name: "Cancel", exact: true }).click();

      await choose(page, [{ name: "c.png", mimeType: "image/png", buffer: PNG }]);
      await page.getByRole("tab", { name: "Preview" }).click();
      release();
      await expect(page.getByRole("tabpanel").getByRole("img", { name: "c.png" })).toBeVisible();
      expect(
        (await admin<{ assets: { name: string }[] }>("GET", `${repo}/issues/1`)).assets.map((a) => a.name),
      ).toEqual(["c.png"]);
    } finally {
      release();
      await admin("DELETE", repo);
    }
  });

  test("an fremden Issues ohne Schreibrecht fehlt der Knopf", async ({ page }) => {
    const name = `attach-read-${Date.now()}`;
    try {
      await admin("POST", "/user/repos", { name, auto_init: true });
      await admin("POST", `/repos/${ADMIN.username}/${name}/issues`, { title: "Foreign" });
      await page.goto(`/${ADMIN.username}/${name}/issues/1`);
      await expect(page.getByRole("textbox", { name: "New comment" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Attach files" })).toHaveCount(0);
    } finally {
      await admin("DELETE", `/repos/${ADMIN.username}/${name}`);
    }
  });
});
