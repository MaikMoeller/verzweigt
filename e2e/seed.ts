/**
 * Testdaten für die E2E-Tests, nur über die Forgejo-API angelegt: Benutzer, Organisation und Repos mit Ordnern,
 * Markdown, Code, Binärdatei, großer Datei, großem Ordner, mehreren Branches, Tags, Releases mit Anhang, vielen Commits
 * (Paginierung), einem großen Diff, einem Mirror, einem leeren und einem privaten Repo; Issues in e2e/seed-issues.ts,
 * Pull Requests in e2e/seed-pulls.ts, Pull Requests in allen Zuständen in e2e/seed-queue.ts, Workflows für Actions in
 * e2e/seed-actions.ts, ein Repo für die Einstellungen in e2e/seed-settings.ts, Webhooks, Mirrors und
 * Actions-Einstellungen in e2e/seed-operations.ts, ein Team der Organisation workshop in e2e/seed-orgs.ts, zwei Forks
 * und ein Stern in e2e/seed-forks.ts.
 */
import type { Forgejo } from "./forgejo.ts";
import { seedActions } from "./seed-actions.ts";
import { seedFiles } from "./seed-files.ts";
import { seedForks } from "./seed-forks.ts";
import { seedIssues } from "./seed-issues.ts";
import { seedLarge } from "./seed-large.ts";
import { seedOperations } from "./seed-operations.ts";
import { seedOrgs } from "./seed-orgs.ts";
import { seedPulls } from "./seed-pulls.ts";
import { seedQueue } from "./seed-queue.ts";
import { seedSettings } from "./seed-settings.ts";

export const SEED = {
  org: "acme",
  user: "alice",
  repo: "showcase",
  mirror: "showcase-mirror",
  empty: "empty",
  private: "secret",
  userRepo: "dotfiles",
  branch: "feature/nested-name",
  manyFiles: 250,
  changelogCommits: 60,
  bigDiffFiles: 30,
  /** Langer Titel, den die Seitenleiste in einer Zeile kürzt: Er darf die Seite auf dem Telefon nicht verbreitern */
  longCommitTitle: "Settings: group the rarely used options under Advanced and show the daily rate only under Details",
} as const;

export type Api = <T = unknown>(method: string, path: string, body?: unknown) => Promise<T>;

/** Aufrufe mit dem Token des Administrators; mit `sudo` im Namen dieser Person (Header Sudo) */
export function client({ url, token }: Forgejo, sudo?: string): Api {
  return async (method, path, body) => {
    const response = await fetch(`${url}/api/v1${path}`, {
      method,
      headers: {
        Authorization: `token ${token}`,
        "Content-Type": "application/json",
        ...(sudo ? { Sudo: sudo } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
    const text = await response.text();
    return (text ? JSON.parse(text) : undefined) as never;
  };
}

const b64 = (text: string | Uint8Array) => Buffer.from(text).toString("base64");

/** Kleines PNG (1×1, Akzentfarbe), als Bild im README und als Binärdatei */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8sOrxfwAHqgL6ZqkJ7AAAAABJRU5ErkJggg==",
  "base64",
);

const README = `# Showcase

A repository with everything **Verzweigt** has to show: folders, code, images and releases.

![Logo](logo.png)

## Getting started

See the [guide](docs/guide.md) and the [source](src/main.ts).

| Feature | State |
| --- | --- |
| Files | ✅ |
| Commits | ✅ |

\`\`\`ts
export const answer = 42;
\`\`\`

- [x] Write a README
- [ ] Ship it

> [!NOTE]
> Rendered by Forgejo, sanitized by Verzweigt.
`;

const MAIN_TS = `import { add } from "./lib/math.ts";

/** Entry point of the showcase */
export function main(): number {
  const result = add(20, 22);
  console.log(\`The answer is \${result}\`);
  return result;
}

main();
`;

const MATH_TS = `export function add(a: number, b: number): number {
  return a + b;
}

export function multiply(a: number, b: number): number {
  return a * b;
}
`;

type FileChange = { operation: "create" | "update" | "delete"; path: string; content?: string; sha?: string };
type FilesResponse = { files: { path: string; sha: string }[]; commit: { sha: string } };

const AUTHORS = [
  { name: "Alice Example", email: "alice@example.org" },
  { name: "Bob Builder", email: "bob@example.org" },
];

function dates(daysAgo: number) {
  const date = new Date(Date.UTC(2026, 10, 30, 12, 0, 0) - daysAgo * 24 * 3600 * 1000).toISOString();
  return { author: date, committer: date };
}

async function commit(
  api: Api,
  repo: string,
  message: string,
  files: FileChange[],
  options: { branch?: string; daysAgo?: number; author?: number } = {},
): Promise<FilesResponse> {
  return api<FilesResponse>("POST", `/repos/${SEED.org}/${repo}/contents`, {
    message,
    branch: options.branch ?? "main",
    files,
    author: AUTHORS[options.author ?? 0],
    committer: AUTHORS[options.author ?? 0],
    dates: dates(options.daysAgo ?? 0),
  });
}

async function people(api: Api) {
  await api("POST", "/admin/users", {
    username: SEED.user,
    email: "alice@example.org",
    password: "alice-Passw0rd-e2e",
    full_name: "Alice Example",
    must_change_password: false,
  });
  await api("POST", "/orgs", {
    username: SEED.org,
    full_name: "Acme Corp",
    description: "Test organisation for Verzweigt",
    website: "https://example.org",
    visibility: "public",
  });
  await api("POST", `/admin/users/${SEED.user}/repos`, {
    name: SEED.userRepo,
    description: "Alice's configuration files",
    auto_init: true,
    readme: "Default",
  });
}

/** Letzter Commit von alice/dotfiles mit langem Titel; nur einmal, auch in einem schon geseedeten Forgejo */
async function longCommit(api: Api) {
  const repo = `/repos/${SEED.user}/${SEED.userRepo}`;
  const root = await api<{ name: string }[]>("GET", `${repo}/contents`);
  if (root.some((entry) => entry.name === ".editorconfig")) return;
  await api("POST", `${repo}/contents`, {
    message: SEED.longCommitTitle,
    branch: "main",
    files: [{ operation: "create", path: ".editorconfig", content: b64("root = true\n") }],
  });
}

function fixture(index: number, version: number): string {
  return Array.from({ length: 300 }, (_, line) => `fixture ${index} line ${line} value ${(line * version) % 97}`).join(
    "\n",
  );
}

async function showcaseFiles(api: Api): Promise<string> {
  await api("POST", `/orgs/${SEED.org}/repos`, {
    name: SEED.repo,
    description: "A showcase repository for Verzweigt",
    website: "https://example.org/showcase",
    auto_init: true,
    readme: "Default",
    default_branch: "main",
  });
  await api("PUT", `/repos/${SEED.org}/${SEED.repo}/topics`, { topics: ["forgejo", "showcase", "demo"] });
  const readme = await api<{ sha: string }>("GET", `/repos/${SEED.org}/${SEED.repo}/contents/README.md`);
  const large = Array.from({ length: 20_000 }, (_, i) => `line ${i}: ${"lorem ipsum ".repeat(3)}`).join("\n");
  const binary = new Uint8Array(2048).map((_, i) => (i * 37) % 256);
  await commit(
    api,
    SEED.repo,
    "Add sources, docs and assets",
    [
      { operation: "update", path: "README.md", content: b64(README), sha: readme.sha },
      { operation: "create", path: "src/main.ts", content: b64(MAIN_TS) },
      { operation: "create", path: "src/lib/math.ts", content: b64(MATH_TS) },
      { operation: "create", path: "docs/guide.md", content: b64("# Guide\n\nRead the [README](../README.md).\n") },
      { operation: "create", path: "logo.png", content: PNG.toString("base64") },
      { operation: "create", path: "data/archive.bin", content: b64(binary) },
      { operation: "create", path: "data/large.txt", content: b64(large) },
      {
        operation: "create",
        path: "Containerfile",
        content: b64('FROM docker.io/oven/bun:1\nCMD ["bun", "src/main.ts"]\n'),
      },
      { operation: "create", path: "CHANGELOG.md", content: b64("# Changelog\n") },
    ],
    { daysAgo: 40 },
  );
  await commit(
    api,
    SEED.repo,
    "Add many files",
    Array.from({ length: SEED.manyFiles }, (_, i) => ({
      operation: "create" as const,
      path: `many/file-${String(i).padStart(3, "0")}.txt`,
      content: b64(`File ${i}\n`),
    })),
    { daysAgo: 39 },
  );
  const fixtures = await commit(
    api,
    SEED.repo,
    "Add fixtures",
    Array.from({ length: SEED.bigDiffFiles }, (_, i) => ({
      operation: "create" as const,
      path: `fixtures/fixture-${i}.txt`,
      content: b64(fixture(i, 1)),
    })),
    { daysAgo: 38 },
  );
  const shas = new Map(fixtures.files.map((file) => [file.path, file.sha]));
  const big = await commit(
    api,
    SEED.repo,
    "Regenerate fixtures\n\nEvery fixture changes, which makes a large diff.",
    Array.from({ length: SEED.bigDiffFiles }, (_, i) => ({
      operation: "update" as const,
      path: `fixtures/fixture-${i}.txt`,
      content: b64(fixture(i, 2)),
      sha: shas.get(`fixtures/fixture-${i}.txt`),
    })),
    { daysAgo: 37, author: 1 },
  );
  return big.commit.sha;
}

async function changelog(api: Api) {
  let sha = (await api<{ sha: string }>("GET", `/repos/${SEED.org}/${SEED.repo}/contents/CHANGELOG.md`)).sha;
  let text = "# Changelog\n";
  for (let i = 1; i <= SEED.changelogCommits; i++) {
    text += `\n- Change ${i}`;
    const result = await commit(
      api,
      SEED.repo,
      `Changelog: entry ${i}`,
      [{ operation: "update", path: "CHANGELOG.md", content: b64(text), sha }],
      { daysAgo: 36 - Math.floor(i / 2), author: i % 2 },
    );
    sha = result.files[0]!.sha;
    if (i === 30) await api("POST", `/repos/${SEED.org}/${SEED.repo}/tags`, { tag_name: "v1.0.0", message: "First" });
  }
}

async function refsAndReleases(api: Api) {
  const repo = `/repos/${SEED.org}/${SEED.repo}`;
  await api("POST", `${repo}/branches`, { new_branch_name: "develop", old_branch_name: "main" });
  await api("POST", `${repo}/branches`, { new_branch_name: SEED.branch, old_branch_name: "main" });
  await commit(
    api,
    SEED.repo,
    "Feature: add notes",
    [{ operation: "create", path: "feature/notes.md", content: b64("# Notes\n\nOnly on the feature branch.\n") }],
    {
      branch: SEED.branch,
      daysAgo: 2,
      author: 1,
    },
  );
  await api("POST", `${repo}/tags`, { tag_name: "v1.1.0", message: "Second" });
  const first = await api<{ id: number }>("POST", `${repo}/releases`, {
    tag_name: "v1.0.0",
    name: "Version 1.0.0",
    body: "## Highlights\n\n- First release\n- See [the guide](docs/guide.md)\n",
  });
  const form = new FormData();
  form.append("attachment", new Blob(["checksum  showcase.tar.gz\n"], { type: "text/plain" }), "checksums.txt");
  await api("POST", `${repo}/releases`, { tag_name: "v1.1.0", name: "Version 1.1.0", body: "Bug fixes and **more**." });
  return first.id;
}

async function attach(forgejo: Forgejo, releaseId: number) {
  const form = new FormData();
  form.append("attachment", new Blob(["abc123  showcase.tar.gz\n"], { type: "text/plain" }), "checksums.txt");
  const response = await fetch(
    `${forgejo.url}/api/v1/repos/${SEED.org}/${SEED.repo}/releases/${releaseId}/assets?name=checksums.txt`,
    { method: "POST", headers: { Authorization: `token ${forgejo.token}` }, body: form },
  );
  if (!response.ok) throw new Error(`Asset: ${response.status} ${await response.text()}`);
}

async function otherRepos(api: Api, forgejo: Forgejo) {
  await api("POST", `/orgs/${SEED.org}/repos`, { name: SEED.empty, description: "Nothing here yet" });
  await api("POST", `/orgs/${SEED.org}/repos`, { name: SEED.private, private: true, auto_init: true });
  await api("POST", "/repos/migrate", {
    clone_addr: `http://localhost:3000/${SEED.org}/${SEED.repo}.git`,
    repo_owner: SEED.org,
    repo_name: SEED.mirror,
    mirror: true,
    description: "Mirror of the showcase",
  });
  // Der Mirror wird im Hintergrund geklont; warten, bis er Inhalt hat
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    const repo = await api<{ empty: boolean }>("GET", `/repos/${SEED.org}/${SEED.mirror}`);
    if (!repo.empty) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Mirror ${forgejo.url}/${SEED.org}/${SEED.mirror} stayed empty`);
}

/** Die Teile in eigenen Dateien; jeder legt nur an, was fehlt, auch in einem schon geseedeten Forgejo */
async function seedParts(forgejo: Forgejo, api: Api) {
  const parts = [
    seedIssues,
    seedPulls,
    seedQueue,
    seedLarge,
    seedFiles,
    seedActions,
    seedSettings,
    seedOperations,
    seedOrgs,
    seedForks,
  ];
  for (const part of parts) await part(forgejo);
  await longCommit(api);
}

/** Legt alle Testdaten an; ist die Organisation schon da, nichts (der Container wird wiederverwendet) */
export async function seed(forgejo: Forgejo): Promise<{ bigDiffSha: string }> {
  const api = client(forgejo);
  const existing = await fetch(`${forgejo.url}/api/v1/orgs/${SEED.org}`, {
    headers: { Authorization: `token ${forgejo.token}` },
  });
  if (existing.ok) {
    await seedParts(forgejo, api);
    const commits = await api<{ sha: string; commit: { message: string } }[]>(
      "GET",
      `/repos/${SEED.org}/${SEED.repo}/commits?limit=100&stat=false&files=false&verification=false&path=fixtures`,
    );
    return { bigDiffSha: commits.find((c) => c.commit.message.startsWith("Regenerate"))?.sha ?? "" };
  }
  await people(api);
  const bigDiffSha = await showcaseFiles(api);
  await changelog(api);
  const releaseId = await refsAndReleases(api);
  await attach(forgejo, releaseId);
  await otherRepos(api, forgejo);
  await seedParts(forgejo, api);
  return { bigDiffSha };
}
