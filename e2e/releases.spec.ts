import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { SEED } from "./seed.ts";
import { aliceRepo } from "./seed-settings.ts";

/**
 * Releases anlegen, bearbeiten, veröffentlichen und löschen, Anhänge hochladen, laden, umbenennen und löschen, gegen
 * das echte Forgejo. Geändert wird nur in eigenen Repos von alice; acme/showcase wird nur gelesen.
 */

const admin = api();

type ApiRelease = { id: number; name: string; body: string; draft: boolean; prerelease: boolean; tag_name: string };
type ApiAsset = { id: number; name: string };

const card = (page: Page, name: string) => page.getByRole("article", { name });

test("ohne Anmeldung: keine Knöpfe, Anhang lädt über Verzweigt", async ({ page }) => {
  await page.goto(`/${SEED.org}/${SEED.repo}/releases`);
  await expect(card(page, "Version 1.0.0")).toBeVisible();
  await expect(page.getByRole("link", { name: "New release" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Edit release/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Delete release/ })).toHaveCount(0);
  const link = card(page, "Version 1.0.0").getByRole("link", { name: "checksums.txt" });
  const href = await link.getAttribute("href");
  expect(href).toMatch(new RegExp(`^/${SEED.org}/${SEED.repo}/releases/\\d+/assets/\\d+$`));
  const response = await page.request.get(href ?? "");
  expect(response.status()).toBe(200);
  expect(await response.text()).toBe("abc123  showcase.tar.gz\n");
  expect(response.headers()["content-disposition"]).toContain('attachment; filename="checksums.txt"');
  expect(response.headers()["content-type"]).toBe("application/octet-stream");
  // Ein Anhang eines anderen Releases unter dieser ID gibt es nicht
  expect((await page.request.get(href?.replace(/releases\/\d+/, "releases/999999") ?? "")).status()).toBe(404);
});

test("ohne Anmeldung: Upload abgelehnt", async ({ page }) => {
  const response = await page.request.post(`/${SEED.org}/${SEED.repo}/releases/1/upload?name=x.txt`, {
    data: "x",
    headers: { "content-type": "application/octet-stream" },
  });
  expect(response.status()).toBe(403);
});

test.describe("als alice", () => {
  test.use({ storageState: ALICE_STATE });

  test("Entwurf anlegen, Anhang hochladen, umbenennen, löschen, veröffentlichen, Release löschen", async ({ page }) => {
    const name = await aliceRepo(admin, "releases");
    const repo = `/repos/${SEED.user}/${name}`;
    try {
      await page.goto(`/${SEED.user}/${name}/releases`);
      await page.getByRole("link", { name: "New release" }).click();
      const form = page.getByRole("form", { name: "New release" });
      await form.getByLabel("Tag").fill("v1.0.0");
      await expect(form.getByText("New tag: Forgejo creates it")).toBeVisible();
      await expect(form.getByLabel("Target")).toHaveValue("main");
      await form.getByLabel("Title").fill("First");
      await form.getByRole("textbox", { name: "Release notes" }).fill("Hello **world**");
      await form.getByLabel("Pre-release").check();
      await form.getByRole("button", { name: "Save draft" }).click();

      await expect(page.getByRole("status").filter({ hasText: "Release created." })).toBeVisible();
      const [created] = await admin<ApiRelease[]>("GET", `${repo}/releases`);
      expect(created).toMatchObject({ name: "First", body: "Hello **world**", draft: true, prerelease: true });
      await expect(page).toHaveURL(`/${SEED.user}/${name}/releases/${created?.id}/edit?created=true`);
      // Den Tag eines Entwurfs legt Forgejo erst beim Veröffentlichen an
      await expect(admin("GET", `${repo}/tags/v1.0.0`)).rejects.toThrow(/404/);

      const upload = page.getByRole("form", { name: "Upload" });
      await upload.getByLabel("File").setInputFiles({
        name: "notes ä.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("release payload\n"),
      });
      await upload.getByRole("button", { name: "Upload" }).click();
      await expect(upload.getByRole("status")).toHaveText("Asset uploaded.");
      const assets = page.getByRole("region", { name: "Assets" });
      const asset = assets.getByRole("link", { name: "notes ä.txt" });
      await expect(asset).toBeVisible();
      const download = await page.request.get((await asset.getAttribute("href")) ?? "");
      expect(await download.text()).toBe("release payload\n");
      expect(download.headers()["content-disposition"]).toContain("filename*=UTF-8''notes%20%C3%A4.txt");

      await assets.getByRole("button", { name: "Rename asset notes ä.txt" }).click();
      await assets.getByLabel("Asset name").fill("notes.txt");
      await assets.getByRole("button", { name: "Save" }).click();
      await expect(assets.getByRole("link", { name: "notes.txt" })).toBeVisible();
      const renamed = await admin<ApiAsset[]>("GET", `${repo}/releases/${created?.id}/assets`);
      expect(renamed.map((entry) => entry.name)).toEqual(["notes.txt"]);

      await assets.getByRole("button", { name: "Delete asset notes.txt" }).click();
      await page
        .getByRole("dialog", { name: "Delete asset notes.txt?" })
        .getByRole("button", { name: "Delete" })
        .click();
      await expect(assets.getByText("No assets yet.")).toBeVisible();
      expect(await admin<ApiAsset[]>("GET", `${repo}/releases/${created?.id}/assets`)).toEqual([]);

      const edit = page.getByRole("form", { name: "Edit" });
      await edit.getByLabel("Title").fill("First stable");
      await edit.getByLabel("Pre-release").uncheck();
      await edit.getByRole("button", { name: "Publish release" }).click();
      await expect(edit.getByRole("status").filter({ hasText: "Release saved." })).toBeVisible();
      const published = await admin<ApiRelease>("GET", `${repo}/releases/${created?.id}`);
      expect(published).toMatchObject({ name: "First stable", draft: false, prerelease: false });
      await admin("GET", `${repo}/tags/v1.0.0`);

      // Notizen leeren: Forgejo übergeht leere Felder, Verzweigt schickt ein Leerzeichen
      await edit.getByRole("textbox", { name: "Release notes" }).fill("");
      await edit.getByRole("button", { name: "Save", exact: true }).click();
      // „Release saved.“ steht noch vom Veröffentlichen da und sagt nichts über dieses Speichern
      await expect
        .poll(async () => (await admin<ApiRelease>("GET", `${repo}/releases/${created?.id}`)).body.trim())
        .toBe("");

      await page.getByRole("link", { name: /^Releases/ }).click();
      await expect(card(page, "First stable")).toBeVisible();
      await page.getByRole("button", { name: "Delete release First stable" }).click();
      await page
        .getByRole("dialog", { name: "Delete release First stable?" })
        .getByRole("button", { name: "Delete" })
        .click();
      await expect(page.getByText("No releases yet")).toBeVisible();
      await expect(admin("GET", `${repo}/releases/${created?.id}`)).rejects.toThrow(/404/);
      // Der Tag bleibt
      await admin("GET", `${repo}/tags/v1.0.0`);
    } finally {
      await admin("DELETE", repo);
    }
  });

  test("vorhandener Tag, Fehler als Meldung", async ({ page }) => {
    const name = await aliceRepo(admin, "release-errors");
    const repo = `/repos/${SEED.user}/${name}`;
    await admin("POST", `${repo}/tags`, { tag_name: "v0.9", target: "main" });
    await admin("POST", `${repo}/releases`, { tag_name: "taken", name: "Taken" });
    try {
      await page.goto(`/${SEED.user}/${name}/releases/new`);
      const form = page.getByRole("form", { name: "New release" });
      const publish = form.getByRole("button", { name: "Publish release" });

      await form.getByLabel("Tag").fill("bad tag");
      await expect(form.getByText("This isn't a valid tag name.")).toBeVisible();
      await expect(publish).toBeDisabled();

      await form.getByLabel("Tag").fill("v2.0.0");
      await form.getByLabel("Target").fill("no-such-branch");
      await publish.click();
      await expect(form.getByRole("alert")).toHaveText("There is no branch or commit with this name.");

      await form.getByLabel("Tag").fill("taken");
      await publish.click();
      await expect(form.getByRole("alert")).toHaveText("There already is a release for this tag.");

      // Ein vorhandener Tag ohne Release: das Ziel zählt nicht
      await form.getByLabel("Tag").fill("v0.9");
      await expect(form.getByText("Existing tag: the release uses it as it is.")).toBeVisible();
      await expect(form.getByLabel("Target")).toBeDisabled();
      await publish.click();
      await expect(page.getByRole("status").filter({ hasText: "Release created." })).toBeVisible();
      const releases = await admin<ApiRelease[]>("GET", `${repo}/releases`);
      expect(releases.find((release) => release.tag_name === "v0.9")).toMatchObject({ name: "v0.9", draft: false });
    } finally {
      await admin("DELETE", repo);
    }
  });
});
