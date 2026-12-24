/**
 * Testdaten für die Liste der Pull Requests mit Prüfungen und Schnellfiltern: ein eigenes Repo acme/review-queue mit
 * je einem offenen Pull Request des Administrators pro Zustand; alice darf schreiben, ihre Zustimmung zählt also
 * (official). Tests lesen das Repo nur. Läuft auch auf einem wiederverwendeten Container, solange es fehlt.
 */
import type { Forgejo } from "./forgejo.ts";
import { type Api, client, SEED } from "./seed.ts";
import { writeFile } from "./seed-pulls.ts";
import { seedTemplates } from "./seed-templates.ts";

export const QUEUE = {
  repo: "review-queue",
  /** Prüfung grün, alice stimmt zu */
  ready: "Add retries to the client",
  /** Ohne Prüfungen, alice stimmt zu */
  readyNoChecks: "Fix a typo in the docs",
  /** Prüfung rot */
  failing: "Bump the parser",
  /** README kollidiert mit einem späteren Commit auf main */
  conflict: "Rewrite the README intro",
  /** Entwurf (WIP-Präfix) mit grüner Prüfung */
  draft: "WIP: Sketch the plugin API",
  /** Prüfung läuft, Review von alice angefragt */
  waiting: "Document the CLI flags",
  /** Prüfung grün, alice fordert Änderungen an */
  changes: "Drop the legacy exporter",
  check: "ci / test",
} as const;

// Erst beim Aufruf: seed.ts importiert diese Datei, SEED ist beim Laden noch nicht da
const repoPath = () => `/repos/${SEED.org}/${QUEUE.repo}`;

type Spec = {
  title: string;
  branch: string;
  status?: "success" | "failure" | "pending";
  review?: "APPROVED" | "REQUEST_CHANGES";
  requestReview?: boolean;
};

const SPECS: Spec[] = [
  { title: QUEUE.ready, branch: "feature/retries", status: "success", review: "APPROVED" },
  { title: QUEUE.readyNoChecks, branch: "docs/typo", review: "APPROVED" },
  { title: QUEUE.failing, branch: "deps/parser", status: "failure" },
  { title: QUEUE.draft, branch: "feature/plugins", status: "success" },
  { title: QUEUE.waiting, branch: "docs/cli", status: "pending", requestReview: true },
  { title: QUEUE.changes, branch: "cleanup/exporter", status: "success", review: "REQUEST_CHANGES" },
];

/** Ein Pull Request mit einer eigenen Datei, dazu Status und Review nach `spec` */
async function openPull(admin: Api, alice: Api, spec: Spec): Promise<number> {
  const head = await writeFile(admin, {
    repo: repoPath(),
    branch: spec.branch,
    from: "main",
    path: `changes/${spec.branch.replace("/", "-")}.md`,
    content: `# ${spec.title}\n`,
    message: spec.title,
  });
  const pull = await admin<{ number: number }>("POST", `${repoPath()}/pulls`, {
    title: spec.title,
    head: spec.branch,
    base: "main",
  });
  if (spec.status)
    await admin("POST", `${repoPath()}/statuses/${head}`, {
      context: QUEUE.check,
      state: spec.status,
      description: spec.status === "pending" ? "Running" : "Finished",
    });
  if (spec.review)
    await alice("POST", `${repoPath()}/pulls/${pull.number}/reviews`, {
      event: spec.review,
      body: spec.review === "APPROVED" ? "" : "Please keep the old exporter for one release.",
    });
  if (spec.requestReview)
    await admin("POST", `${repoPath()}/pulls/${pull.number}/requested_reviewers`, { reviewers: [SEED.user] });
  return pull.number;
}

/** Forgejo prüft neue Pull Requests im Hintergrund; bis dahin steht `mergeable` auf false wie bei einem Konflikt */
async function waitUntilChecked(admin: Api, number: number): Promise<void> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const pull = await admin<{ mergeable: boolean; draft: boolean }>("GET", `${repoPath()}/pulls/${number}`);
    if (pull.mergeable || pull.draft) return;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`Pull request #${number} in ${QUEUE.repo} was not checked`);
}

export async function seedQueue(forgejo: Forgejo): Promise<void> {
  const admin = client(forgejo);
  const alice = client(forgejo, SEED.user);
  const exists = await admin("GET", repoPath()).then(
    () => true,
    () => false,
  );
  if (exists) return;
  await admin("POST", `/orgs/${SEED.org}/repos`, {
    name: QUEUE.repo,
    description: "Pull requests in every state",
    auto_init: true,
    readme: "Default",
  });
  await admin("PUT", `${repoPath()}/collaborators/${SEED.user}`, { permission: "write" });

  // Konflikt: der Branch ändert das README, danach ändert main dieselbe Zeile
  await writeFile(admin, {
    repo: repoPath(),
    branch: "docs/readme",
    from: "main",
    path: "README.md",
    content: "# review-queue\n\nA queue of pull requests.\n",
    message: QUEUE.conflict,
  });
  await writeFile(admin, {
    repo: repoPath(),
    branch: "main",
    path: "README.md",
    content: "# review-queue\n\nPull requests in every state.\n",
    message: "Describe the repository",
  });
  // Vor den Branches, damit kein Pull Request dahinter zurückliegt
  await seedTemplates(admin, repoPath());
  await admin("POST", `${repoPath()}/pulls`, { title: QUEUE.conflict, head: "docs/readme", base: "main" });

  for (const spec of SPECS) await waitUntilChecked(admin, await openPull(admin, alice, spec));
}
