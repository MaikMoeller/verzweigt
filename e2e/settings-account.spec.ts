import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { signIn } from "./auth.ts";
import { FORGEJO_URL } from "./ports.ts";
import { createUser, OTHER_PASSWORD, sshPublicKey } from "./seed-settings.ts";

/**
 * Eigenes Konto gegen das echte Forgejo: Profil, Avatar, E-Mails, SSH- und GPG-Schlüssel, OAuth2-Anwendungen und
 * Blockieren. Jeder Test legt eine eigene Person an und meldet sich als sie an, damit alice und die übrigen Tests
 * unberührt bleiben; am Ende wird sie gelöscht.
 */

const admin = api();

/** Öffentlicher Ed25519-Schlüssel ohne Ablauf, ohne privaten Teil; seine Adresse ist der Marker für das Aufräumen */
const GPG_EMAIL = "gpg-e2e@example.org";
const GPG_KEY_ID = "81EDEF17B6CCB922";
const GPG_PUBLIC_KEY = `-----BEGIN PGP PUBLIC KEY BLOCK-----

mDMEaxGqSxYJKwYBBAHaRw8BAQdAIw68YCNIXsBice3HJ6sYrjHrGZcTkJ+egQEs
ct2WZiC0I1Zlcnp3ZWlndCBFMkUgPGdwZy1lMmVAZXhhbXBsZS5vcmc+iJMEExYK
ADsWIQSCrf89ylfVkiYWFsSB7e8Xtsy5IgUCaxGqSwIbAwULCQgHAgIiAgYVCgkI
CwIEFgIDAQIeBwIXgAAKCRCB7e8Xtsy5Iv7eAQDJWpw5Bgka00ZPw8kzN61dIYWW
aAgqD2yAjOEE9uMBxwEAq58rkpLwvIsxSpATGiLA9leWZD85flMRFKlwgxsDRA8=
=5cEK
-----END PGP PUBLIC KEY BLOCK-----`;

/** Ein rotes Pixel als PNG */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==",
  "base64",
);

const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

async function confirm(page: Page, button: string) {
  await page.getByRole("dialog").getByRole("button", { name: button, exact: true }).click();
}

const deleteUser = (login: string) => admin("DELETE", `/admin/users/${login}?purge=true`).catch(() => undefined);

/** Eine neue Person, als sie angemeldet auf `path` */
async function signedInUser(page: Page, prefix: string, path: string): Promise<string> {
  const login = await createUser(admin, prefix);
  await signIn(page, login, OTHER_PASSWORD, path);
  return login;
}

test("Profil speichern, Avatar hochladen und entfernen", async ({ page }) => {
  const login = await signedInUser(page, "profile", "/user/settings");
  await expect(
    page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "Profile" }),
  ).toHaveAttribute("aria-current", "page");

  const profile = region(page, "Profile");
  const save = profile.getByRole("button", { name: "Save" });
  await expect(save).toBeDisabled();
  await profile.getByLabel("Full name").fill("Petra Profil");
  await profile.getByLabel("Pronouns", { exact: true }).fill("she/her");
  await profile.getByLabel("Website").fill("example.org");
  await profile.getByLabel("Location").fill("Hamburg");
  await profile.getByLabel("Bio").fill("Testet Einstellungen.");
  await profile.getByLabel("Hide your email address").check();
  await save.click();
  await expect(profile.getByText("Enter an address starting with http:// or https://.")).toBeVisible();
  await profile.getByLabel("Website").fill("https://example.org");
  await save.click();
  await expect(profile.getByRole("status")).toHaveText("Saved.");
  expect(await api(login)("GET", "/user/settings")).toMatchObject({
    full_name: "Petra Profil",
    pronouns: "she/her",
    website: "https://example.org",
    location: "Hamburg",
    description: "Testet Einstellungen.",
    hide_email: true,
    hide_activity: false,
  });
  // Der Name steht auch in der Sitzung: Kopf der Einstellungen nach dem Neuladen
  await page.reload();
  await expect(page.locator("header").getByText("Petra Profil")).toBeVisible();

  const avatar = region(page, "Avatar");
  const before = (await api(login)("GET", "/user")) as { avatar_url: string };
  await avatar.locator('input[type="file"]').setInputFiles({ name: "a.svg", mimeType: "image/svg+xml", buffer: PNG });
  await expect(avatar.getByRole("alert")).toHaveText("Choose a PNG, JPEG, GIF or WebP image.");
  await avatar.locator('input[type="file"]').setInputFiles({ name: "a.png", mimeType: "image/png", buffer: PNG });
  await expect(avatar.getByRole("status")).toHaveText("Saved.");
  const after = (await api(login)("GET", "/user")) as { avatar_url: string };
  expect(after.avatar_url).not.toBe(before.avatar_url);
  expect(after.avatar_url).toContain("/avatars/");

  await avatar.getByRole("button", { name: "Remove avatar" }).click();
  await confirm(page, "Remove avatar");
  await expect(avatar.getByRole("status")).toHaveText("Saved.");
  expect(((await api(login)("GET", "/user")) as { avatar_url: string }).avatar_url).not.toBe(after.avatar_url);
  await deleteUser(login);
});

test("E-Mails und GPG-Schlüssel hinzufügen, SSH-Schlüssel auflisten, alles löschen", async ({ page }) => {
  // Marker: Wer die Adresse des GPG-Schlüssels aus einem früheren Lauf noch hat, wird gelöscht, samt Schlüssel
  const owners = (await admin("GET", `/admin/emails/search?q=${GPG_EMAIL}`)) as { username: string }[];
  await Promise.all(owners.map((owner) => deleteUser(owner.username)));
  const login = await signedInUser(page, "keys", "/user/settings/keys");

  const ssh = region(page, "SSH keys");
  await expect(ssh.getByText("No SSH keys")).toBeVisible();
  // Neue Schlüssel gehen nur in Forgejo (ab 17.0.5 lehnt POST /user/keys Tokens ab); die Tests melden sich mit Passwort an
  await expect(ssh.getByRole("link", { name: "Add in Forgejo" })).toHaveAttribute(
    "href",
    `${FORGEJO_URL}/user/settings/keys`,
  );
  await api(login)("POST", "/user/keys", { title: "Laptop", key: sshPublicKey() });
  await page.reload();
  const sshRow = ssh.getByRole("list", { name: "SSH keys" }).getByRole("listitem");
  await expect(sshRow).toContainText("Laptop");
  await expect(sshRow).toContainText("SHA256:");
  await sshRow.getByRole("button", { name: "Delete Laptop" }).click();
  await confirm(page, "Delete");
  await expect(ssh.getByText("No SSH keys")).toBeVisible();
  expect(await api(login)("GET", "/user/keys")).toEqual([]);

  // Ohne bestätigte Adresse des Schlüssels: Hinweis und das Token zum Signieren
  const gpg = region(page, "GPG keys");
  await gpg.getByLabel("Public key").fill(GPG_PUBLIC_KEY);
  await gpg.getByRole("button", { name: "Add key" }).click();
  await expect(gpg.getByRole("alert")).toContainText("None of the key's addresses is a verified email");
  await expect(gpg.locator("pre")).toContainText("gpg -a --default-key");
  await expect(gpg.getByLabel("Armored signature")).toBeVisible();
  // Sonst hält die Warnung vor ungesichertem Entwurf die Navigation auf
  await gpg.getByLabel("Public key").fill("");

  await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "Emails" }).click();
  const emails = region(page, "Emails");
  const primary = emails.getByRole("listitem").filter({ hasText: `${login}@example.org` });
  await expect(primary).toContainText("Primary");
  await expect(primary.getByRole("button", { name: /Delete/ })).toHaveCount(0);
  await emails.getByLabel("Email address").fill("alice@example.org");
  await emails.getByRole("button", { name: "Add address" }).click();
  await expect(emails.getByRole("alert")).toHaveText("This address is already in use.");
  await emails.getByLabel("Email address").fill(GPG_EMAIL);
  await emails.getByRole("button", { name: "Add address" }).click();
  await expect(emails.getByRole("listitem").filter({ hasText: GPG_EMAIL })).toBeVisible();
  await expect(emails.getByLabel("Email address")).toHaveValue("");

  await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "SSH / GPG keys" }).click();
  await gpg.getByLabel("Public key").fill(GPG_PUBLIC_KEY);
  await gpg.getByRole("button", { name: "Add key" }).click();
  const gpgRow = gpg.getByRole("list", { name: "GPG keys" }).getByRole("listitem");
  await expect(gpgRow).toContainText(GPG_KEY_ID);
  await expect(gpgRow).toContainText(GPG_EMAIL);
  await expect(gpgRow).not.toContainText("expires");
  await gpgRow.getByRole("button", { name: `Delete ${GPG_KEY_ID}` }).click();
  await confirm(page, "Delete");
  await expect(gpg.getByText("No GPG keys")).toBeVisible();

  await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "Emails" }).click();
  await emails.getByRole("button", { name: `Delete ${GPG_EMAIL}` }).click();
  await confirm(page, "Delete");
  await expect(emails.getByRole("listitem").filter({ hasText: GPG_EMAIL })).toHaveCount(0);
  expect(await api(login)("GET", "/user/emails")).toHaveLength(1);
  await deleteUser(login);
});

/**
 * Ein Schlüsselbund nur für einen Test, ohne Passphrase: Erst er kann das Token signieren. Braucht GnuPG auf dem
 * Rechner (auf den Runnern von GitHub vorhanden).
 */
function tempGpg() {
  const home = mkdtempSync(join(tmpdir(), "verzweigt-gpg-"));
  const run = (args: string[], input?: string) =>
    execFileSync("gpg", ["--homedir", home, "--batch", "--pinentry-mode", "loopback", "--passphrase", "", ...args], {
      input,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "ignore"],
    });
  const dispose = () => {
    execFileSync("gpgconf", ["--homedir", home, "--kill", "gpg-agent"]);
    rmSync(home, { recursive: true, force: true });
  };
  return { run, dispose };
}

test("Einen vorhandenen GPG-Schlüssel nachträglich bestätigen", async ({ page }) => {
  const login = await signedInUser(page, "gpg-verify", "/user/settings/keys");
  const gpg = tempGpg();
  const email = `${login}@example.org`;
  gpg.run(["--quick-gen-key", `${login} <${email}>`, "ed25519", "sign", "never"]);
  // Die Adresse ist bestätigt, also nimmt Forgejo den Schlüssel ohne Signatur, aber unbestätigt (AddGPGKey)
  await api(login)("POST", "/user/gpg_keys", { armored_public_key: gpg.run(["--armor", "--export", email]) });
  const keys = () => api(login)<{ key_id: string; verified: boolean }[]>("GET", "/user/gpg_keys");
  const [added] = await keys();
  const keyId = added?.key_id ?? "";
  expect(added?.verified).toBe(false);
  await page.reload();

  const panel = region(page, "GPG keys");
  const row = panel.getByRole("list", { name: "GPG keys" }).getByRole("listitem");
  await expect(row).toContainText(keyId);
  await expect(row.getByText("Verified", { exact: true })).toHaveCount(0);
  await row.getByRole("button", { name: `Verify ${keyId}` }).click();
  const form = panel.getByRole("form", { name: `Verify ${keyId}` });
  await expect(form.locator("pre")).toContainText(`--default-key ${keyId}`);
  await form.getByLabel("Armored signature").fill("not a signature");
  await form.getByRole("button", { name: "Verify key" }).click();
  await expect(form.getByRole("alert")).toHaveText(
    "The signature doesn't match the key and token, or the token has expired.",
  );

  // Wie der Befehl auf der Seite: echo hängt einen Zeilenumbruch an
  const token = /echo "([0-9a-f]+)"/.exec((await form.locator("pre").textContent()) ?? "")?.[1] ?? "";
  const signature = gpg.run(["--armor", "--detach-sign", "--local-user", keyId], `${token}\n`);
  await form.getByLabel("Armored signature").fill(signature);
  await form.getByRole("button", { name: "Verify key" }).click();
  await expect(form).toHaveCount(0);
  await expect(row.getByText("Verified", { exact: true })).toBeVisible();
  await expect(row.getByRole("button", { name: `Verify ${keyId}` })).toHaveCount(0);
  expect((await keys())[0]?.verified).toBe(true);
  gpg.dispose();
  await deleteUser(login);
});

test("OAuth2-Anwendung anlegen, Secret nur einmal, löschen", async ({ page }) => {
  const login = await signedInUser(page, "oauth", "/user/settings/applications");
  const apps = region(page, "OAuth2 applications");
  await expect(apps.getByText("No OAuth2 applications")).toBeVisible();
  await apps.getByLabel("Application name").fill("Build bot");
  await apps.getByLabel("Redirect URIs").fill("ftp://example.org/cb");
  await expect(apps.getByText("Each line must start with http:// or https://.")).toBeVisible();
  await expect(apps.getByRole("button", { name: "Create application" })).toBeDisabled();
  await apps.getByLabel("Redirect URIs").fill("https://bot.example.org/callback\nhttp://127.0.0.1:8123/cb\n");
  await apps.getByLabel("Confidential client").uncheck();
  await apps.getByRole("button", { name: "Create application" }).click();

  const created = apps.getByRole("status").filter({ hasText: "Created" });
  await expect(created).toContainText("Created Build bot");
  type App = { client_id: string; client_secret: string };
  const [app] = (await api(login)("GET", "/user/applications/oauth2")) as [App];
  expect(app).toMatchObject({
    name: "Build bot",
    confidential_client: false,
    redirect_uris: ["https://bot.example.org/callback", "http://127.0.0.1:8123/cb"],
  });
  // Die Liste der API kennt das Secret nicht; die Seite zeigt es nur in diesem Kasten
  expect(app.client_secret).toBe("");
  await expect(created).toContainText(app.client_id);
  const secret = (await created.locator("code").nth(1).textContent()) ?? "";
  expect(secret.length).toBeGreaterThan(20);
  await expect(created.getByRole("button", { name: "Copy Client secret" })).toBeVisible();
  await created.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText(secret)).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(secret)).toHaveCount(0);

  const row = apps.getByRole("list", { name: "OAuth2 applications" }).getByRole("listitem");
  await expect(row).toContainText("Public client");
  await expect(row).toContainText(app.client_id);
  await row.getByRole("button", { name: "Delete Build bot" }).click();
  await confirm(page, "Delete");
  await expect(apps.getByText("No OAuth2 applications")).toBeVisible();
  await deleteUser(login);
});

test("Personen blockieren und freigeben", async ({ page }) => {
  const other = await createUser(admin, "blocked");
  const login = await signedInUser(page, "blocker", "/user/settings/blocked");
  const blocked = region(page, "Blocked users");
  await expect(blocked.getByText("You haven't blocked anyone")).toBeVisible();

  await blocked.getByLabel("Username").fill("nobody-here-e2e");
  await blocked.getByRole("button", { name: "Block", exact: true }).click();
  await expect(blocked.getByRole("alert")).toHaveText("There is no user with that name.");
  await blocked.getByLabel("Username").fill(other);
  await blocked.getByRole("button", { name: "Block", exact: true }).click();
  const row = blocked.getByRole("list", { name: "Blocked users" }).getByRole("listitem");
  await expect(row).toContainText(other);
  expect(await api(login)("GET", "/user/list_blocked")).toHaveLength(1);

  await row.getByRole("button", { name: `Unblock ${other}` }).click();
  await expect(blocked.getByText("You haven't blocked anyone")).toBeVisible();
  expect(await api(login)("GET", "/user/list_blocked")).toEqual([]);
  await Promise.all([deleteUser(login), deleteUser(other)]);
});

test.describe("ohne Anmeldung", () => {
  test("führen die Kontoseiten zur Anmeldung", async ({ page }) => {
    await page.goto("/user/settings/keys");
    await expect(page.locator("#user_name")).toBeVisible();
  });
});
