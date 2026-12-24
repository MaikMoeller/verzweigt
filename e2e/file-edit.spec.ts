import { expect, type Page, test } from "@playwright/test";
import { api } from "./api.ts";
import { ALICE_STATE } from "./auth.ts";
import { ADMIN } from "./forgejo.ts";
import { SEED } from "./seed.ts";
import { aliceRepo } from "./seed-settings.ts";

/** Dateien im Browser bearbeiten, anlegen und löschen gegen das echte Forgejo, jeder Test in einem eigenen Repo */

const admin = api();
const b64 = (text: string | Uint8Array) => Buffer.from(text).toString("base64");

type Content = { sha: string; content: string };
const read = async (repo: string, path: string, ref = "main") =>
  Buffer.from((await admin<Content>("GET", `${repo}/contents/${path}?ref=${ref}`)).content, "base64").toString("utf8");
const add = (repo: string, path: string, content: string | Uint8Array) =>
  admin<{ content: Content }>("POST", `${repo}/contents/${path}`, { content: b64(content), message: `Add ${path}` });

const commit = (page: Page) => page.getByRole("button", { name: "Commit changes" }).click();
const content = (page: Page) => page.getByRole("textbox", { name: "Content" });

async function withRepo(prefix: string, run: (name: string, repo: string) => Promise<void>) {
  const name = await aliceRepo(admin, prefix);
  const repo = `/repos/${SEED.user}/${name}`;
  try {
    await run(name, repo);
  } finally {
    await admin("DELETE", repo);
  }
}

test.describe("als alice", () => {
  test.use({ storageState: ALICE_STATE });

  test("bearbeiten mit Vorschau und eigener Nachricht, Zeilenenden bleiben", async ({ page }) => {
    await withRepo("edit", async (name, repo) => {
      await add(repo, "docs/a.md", "# Old\r\nText\r\n");
      await page.goto(`/${SEED.user}/${name}/blob/main/docs/a.md`);
      await page.getByRole("link", { name: "Edit file" }).click();
      await expect(content(page)).toHaveValue("# Old\nText\n");
      await expect(page.getByRole("button", { name: "Commit changes" })).toBeDisabled();
      await content(page).fill("# New\n[Other](b.md)\n");
      await page.getByRole("tab", { name: "Preview" }).click();
      await expect(page.getByRole("tabpanel").getByRole("heading", { name: "New" })).toBeVisible();
      await expect(page.getByRole("tabpanel").getByRole("link", { name: "Other" })).toHaveAttribute(
        "href",
        `/${SEED.user}/${name}/blob/main/docs/b.md`,
      );
      await page.getByRole("textbox", { name: "Commit message" }).fill("Rewrite the docs");
      await commit(page);
      await expect(page).toHaveURL(/\/blob\/main\/docs\/a\.md$/);
      await expect(page.getByRole("heading", { name: "New" })).toBeVisible();
      expect(await read(repo, "docs/a.md")).toBe("# New\r\n[Other](b.md)\r\n");
      const [last] = await admin<{ commit: { message: string } }[]>("GET", `${repo}/commits?limit=1`);
      expect(last?.commit.message.trim()).toBe("Rewrite the docs");
    });
  });

  test("anlegen im Ordner, umbenennen, löschen", async ({ page }) => {
    await withRepo("edit-new", async (name, repo) => {
      await add(repo, "src/a.ts", "a\n");
      await page.goto(`/${SEED.user}/${name}/tree/main/src`);
      await page.getByRole("link", { name: "New file" }).click();
      const path = page.getByRole("textbox", { name: "Path" });
      await expect(path).toHaveValue("src/");
      await path.fill("src/a.ts");
      await content(page).fill("export {};\n");
      await commit(page);
      await expect(page.getByRole("alert")).toHaveText("There is already a file with this path.");
      await path.fill("src/../x.ts");
      await expect(page.getByText("Forgejo doesn't accept this path.")).toBeVisible();
      await path.fill("src/deep/new.ts");
      await commit(page);
      await expect(page).toHaveURL(/\/blob\/main\/src\/deep\/new\.ts$/);
      expect(await read(repo, "src/deep/new.ts")).toBe("export {};\n");

      await page.getByRole("link", { name: "Edit file" }).click();
      await path.fill("lib/new.ts");
      await commit(page);
      await expect(page).toHaveURL(/\/blob\/main\/lib\/new\.ts$/);
      await expect(admin("GET", `${repo}/contents/src/deep/new.ts`)).rejects.toThrow("404");

      await page.getByRole("link", { name: "Delete file" }).click();
      await page.getByRole("button", { name: "Delete file" }).click();
      // lib ist jetzt leer, also gibt es den Ordner nicht mehr
      await expect(page).toHaveURL(/\/tree\/main$/);
      await expect(page.getByRole("link", { name: "src" }).first()).toBeVisible();
      await expect(page.getByRole("link", { name: "lib", exact: true })).toHaveCount(0);
      await expect(admin("GET", `${repo}/contents/lib/new.ts`)).rejects.toThrow("404");
    });
  });

  test("geschützter Branch: nur auf einen neuen, danach zum Pull Request", async ({ page }) => {
    await withRepo("edit-protected", async (name, repo) => {
      await add(repo, "a.txt", "one\n");
      await admin("POST", `${repo}/branch_protections`, { rule_name: "main", enable_push: false });
      await page.goto(`/${SEED.user}/${name}/edit/main/a.txt`);
      await expect(page.getByRole("radio", { name: "Directly to main" })).toBeDisabled();
      const branch = page.getByRole("textbox", { name: "Name" });
      await expect(branch).toHaveValue("alice-patch-1");
      await content(page).fill("two\n");
      await branch.fill("a..b");
      await commit(page);
      await expect(page.getByRole("alert")).toBeVisible();
      await branch.fill("fix/two");
      await commit(page);
      await expect(page).toHaveURL(/\/compare\/main\.\.\.fix\/two$/);
      await expect(page.getByRole("button", { name: "Create pull request" })).toBeVisible();
      expect(await read(repo, "a.txt")).toBe("one\n");
      expect(await read(repo, "a.txt", "fix/two")).toBe("two\n");
    });
  });

  test("inzwischen geändert: bearbeiten und löschen scheitern mit Grund, der Text bleibt", async ({ page }) => {
    await withRepo("edit-conflict", async (name, repo) => {
      const { content: first } = await add(repo, "a.txt", "one\n");
      await page.goto(`/${SEED.user}/${name}/edit/main/a.txt`);
      await content(page).fill("mine\n");
      const other = await page.context().newPage();
      await other.goto(`/${SEED.user}/${name}/blob/main/a.txt`);
      await other.getByRole("link", { name: "Delete file" }).click();
      await expect(other.getByRole("button", { name: "Delete file" })).toBeEnabled();
      await admin("PUT", `${repo}/contents/a.txt`, { content: b64("theirs\n"), message: "Theirs", sha: first.sha });
      await commit(page);
      await expect(page.getByRole("alert")).toContainText("The file changed since you opened it.");
      await expect(page.getByRole("button", { name: "Commit changes" })).toBeFocused();
      await expect(content(page)).toHaveValue("mine\n");
      await other.getByRole("button", { name: "Delete file" }).click();
      await expect(other.getByRole("alert")).toContainText("The file changed since you opened it.");
      expect(await read(repo, "a.txt")).toBe("theirs\n");
      // Zurück zur Datei zeigt den fremden Stand, nicht den gemerkten
      await other.getByRole("link", { name: "Cancel" }).click();
      await expect(other.getByText("theirs")).toBeVisible();
    });
  });

  test("löscht genau die geöffnete Datei, auch mit Leerzeichen am Rand des Namens", async ({ page }) => {
    await withRepo("edit-space", async (name, repo) => {
      await add(repo, "a.txt", "same\n");
      const files = [{ operation: "create", path: " a.txt", content: b64("same\n") }];
      await admin("POST", `${repo}/contents`, { files, message: "Add twin" });
      await page.goto(`/${SEED.user}/${name}/delete/main/%20a.txt`);
      await page.getByRole("button", { name: "Delete file" }).click();
      await expect(page).toHaveURL(/\/tree\/main$/);
      const left = await admin<{ name: string }[]>("GET", `${repo}/contents`);
      expect(left.map((file) => file.name)).toEqual(["README.md", "a.txt"]);
    });
  });

  test("ein Ordner mit Leerzeichen am Anfang bleibt beim Anlegen und Umbenennen derselbe", async ({ page }) => {
    await withRepo("edit-folder", async (name, repo) => {
      const files = [{ operation: "create", path: " docs/a.txt", content: b64("a\n") }];
      await admin("POST", `${repo}/contents`, { files, message: "Add folder" });
      await page.goto(`/${SEED.user}/${name}/edit/main/%20docs/a.txt`);
      await page.getByRole("textbox", { name: "Path" }).fill(" docs/b.txt");
      await commit(page);
      await expect(page).toHaveURL(/b\.txt$/);
      await page.goto(`/${SEED.user}/${name}/new/main/%20docs`);
      const path = page.getByRole("textbox", { name: "Path" });
      // Bis zur Hydration ist das Feld schreibgeschützt; anders als fill wartet pressSequentially darauf nicht
      await expect(path).toBeEditable();
      await path.pressSequentially("c.txt");
      await content(page).fill("c\n");
      await commit(page);
      await expect(page).toHaveURL(/c\.txt$/);
      const { tree } = await admin<{ tree: { path: string; type: string }[] }>(
        "GET",
        `${repo}/git/trees/main?recursive=true`,
      );
      expect(tree.filter((entry) => entry.type === "blob").map((entry) => entry.path)).toEqual([
        " docs/b.txt",
        " docs/c.txt",
        "README.md",
      ]);
    });
  });

  test("die letzte Datei gelöscht: leerer Ordner statt „nicht gefunden“", async ({ page }) => {
    await withRepo("edit-last", async (name) => {
      await page.goto(`/${SEED.user}/${name}/delete/main/README.md`);
      await page.getByRole("button", { name: "Delete file" }).click();
      await expect(page).toHaveURL(/\/tree\/main$/);
      await expect(page.getByRole("link", { name: "New file" })).toBeVisible();
      await page.goto(`/${SEED.user}/${name}`);
      await expect(page.getByRole("link", { name: "New file" })).toBeVisible();
    });
  });

  test("zweiter Patch schlägt den nächsten freien Branch vor, eine Regel für alle nennt den Grund", async ({
    page,
  }) => {
    await withRepo("edit-patch", async (name, repo) => {
      await add(repo, "a.md", "one\n");
      await page.goto(`/${SEED.user}/${name}/edit/main/a.md`);
      const patch = async (text: string) => {
        await content(page).fill(text);
        await page.getByRole("radio", { name: /new branch/ }).check();
      };
      await patch("two\n");
      await commit(page);
      await expect(page).toHaveURL(/\/compare\/main\.\.\.alice-patch-1$/);
      // Im Browser zurück, ohne die Seite neu zu laden
      await page.getByRole("link", { name: "Code", exact: true }).click();
      // In der Dateiliste gehört die Größe zum Namen; der Vergleich, von dem der Test kommt, hat auch einen Link „a.md“
      await page.getByRole("link", { name: /^a\.md \d+ B/ }).click();
      await page.getByRole("link", { name: "Edit file" }).click();
      // Über 65.535 Zeichen, die Grenze von Kommentaren; wenige Zeilen, weil fill sonst sehr langsam wird
      await patch(`${"long line ".repeat(100)}\n\n`.repeat(80));
      await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue("alice-patch-2");
      await page.getByRole("tab", { name: "Preview" }).click();
      await expect(page.getByRole("tabpanel").getByText("long line").first()).toBeVisible();
      await admin("POST", `${repo}/branch_protections`, { rule_name: "**", enable_push: false });
      await commit(page);
      await expect(page.getByRole("alert")).toContainText("Forgejo refused this branch");
    });
  });

  test("heißt ein Tag wie der Branch, zählt der Branch", async ({ page }) => {
    await withRepo("edit-tag", async (name, repo) => {
      const { content: first } = await add(repo, "a.txt", "on the tag\n");
      await admin("POST", `${repo}/branches`, { new_branch_name: "both", old_ref_name: "main" });
      await admin("POST", `${repo}/tags`, { tag_name: "both", target: "main" });
      await admin("PUT", `${repo}/contents/a.txt`, {
        content: b64("on the branch\n"),
        message: "Change",
        sha: first.sha,
        branch: "both",
      });
      await page.goto(`/${SEED.user}/${name}/edit/both/a.txt`);
      await expect(content(page)).toHaveValue("on the branch\n");
    });
  });

  test("zu langer Text: Meldung mit Grund, der Text bleibt", async ({ page }) => {
    await page.goto(`/${SEED.org}/${SEED.repo}/new/main`);
    await page.getByRole("textbox", { name: "Path" }).fill("too-long.txt");
    await content(page).fill("x".repeat(1024 * 1024 + 1));
    await commit(page);
    await expect(page.getByRole("alert")).toContainText("The text is too long");
    await expect(content(page)).not.toHaveValue("");
  });

  test("vor der Hydration nimmt der Editor keinen Text an, der verloren ginge", async ({ page }) => {
    await withRepo("edit-early", async (name) => {
      const gate = Promise.withResolvers<void>();
      await page.route(/\.js(\?|$)/, async (route) => {
        await gate.promise;
        await route.continue();
      });
      await page.goto(`/${SEED.user}/${name}/edit/main/README.md`, { waitUntil: "commit" });
      await expect(content(page)).not.toBeEditable();
      await expect(page.getByRole("radio", { name: /new branch/ })).toBeDisabled();
      gate.resolve();
      await expect(content(page)).toBeEditable();
      await content(page).fill("typed\n");
      await expect(page.getByRole("button", { name: "Commit changes" })).toBeEnabled();
    });
  });

  test("Binärdateien und Tags lassen sich nicht bearbeiten", async ({ page }) => {
    await withRepo("edit-binary", async (name, repo) => {
      await add(repo, "data.bin", new Uint8Array([1, 0, 2]));
      await admin("POST", `${repo}/tags`, { tag_name: "v1" });
      await page.goto(`/${SEED.user}/${name}/edit/main/data.bin`);
      await expect(page.getByText("It is not a UTF-8 text file.")).toBeVisible();
      await expect(content(page)).toHaveCount(0);
      await page.goto(`/${SEED.user}/${name}/blob/v1/README.md`);
      await expect(page.getByRole("link", { name: "Raw" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Edit file" })).toHaveCount(0);
      expect((await page.goto(`/${SEED.user}/${name}/edit/v1/README.md`))?.status()).toBe(404);
    });
  });

  test("ohne Schreibrecht gibt es weder Knöpfe noch Seiten", async ({ page }) => {
    const name = `edit-read-${Date.now()}`;
    await admin("POST", "/user/repos", { name, auto_init: true, readme: "Default" });
    try {
      await page.goto(`/${ADMIN.username}/${name}/blob/main/README.md`);
      await expect(page.getByRole("link", { name: "Raw" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Edit file" })).toHaveCount(0);
      for (const path of ["edit/main/README.md", "delete/main/README.md", "new/main"])
        expect((await page.goto(`/${ADMIN.username}/${name}/${path}`))?.status(), path).toBe(404);
    } finally {
      await admin("DELETE", `/repos/${ADMIN.username}/${name}`);
    }
  });
});
