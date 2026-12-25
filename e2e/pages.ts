import { bigDiffSha, contextSha, sourcesSha } from "./data.ts";
import { ISSUES } from "./seed-issues.ts";
import { LARGE } from "./seed-large.ts";
import { PULLS } from "./seed-pulls.ts";
import { BUG_TEMPLATE } from "./seed-templates.ts";

/** Alle Seiten ohne Anmeldung mit Testdaten; dieselbe Liste prüft axe (accessibility.spec.ts) */
export async function allPages(): Promise<{ name: string; path: string }[]> {
  const [big, small, context] = await Promise.all([bigDiffSha(), sourcesSha(), contextSha()]);
  return [
    { name: "explore", path: "/" },
    { name: "owner", path: "/acme" },
    { name: "user", path: "/alice" },
    { name: "repo", path: "/acme/showcase" },
    { name: "repo-empty", path: "/acme/empty" },
    { name: "repo-mirror", path: "/acme/showcase-mirror" },
    { name: "tree", path: "/acme/showcase/tree/main/src" },
    { name: "tree-large", path: "/acme/showcase/tree/main/many" },
    { name: "blob-code", path: "/acme/showcase/blob/main/src/main.ts" },
    { name: "blob-markdown", path: "/acme/showcase/blob/main/docs/guide.md" },
    { name: "blob-image", path: "/acme/showcase/blob/main/logo.png" },
    { name: "blob-binary", path: "/acme/showcase/blob/main/data/archive.bin" },
    { name: "blob-large", path: "/acme/showcase/blob/main/data/large.txt" },
    { name: "commits", path: "/acme/showcase/commits/main" },
    { name: "commit", path: `/acme/showcase/commit/${small}` },
    { name: "commit-split", path: `/acme/showcase/commit/${big}?view=split` },
    { name: "commit-context", path: `/acme/showcase/commit/${context}` },
    { name: "releases", path: "/acme/showcase/releases" },
    { name: "branches", path: "/acme/showcase/branches" },
    // Forks aus e2e/seed-forks.ts; der von workshop ist nur für Mitglieder sichtbar
    { name: "forks", path: "/acme/upstream/forks" },
    { name: "issues", path: "/acme/showcase/issues" },
    { name: "issues-closed", path: "/acme/showcase/issues?state=closed" },
    { name: "issue", path: `/acme/showcase/issues/${ISSUES.crash.number}` },
    { name: "milestones", path: "/acme/showcase/milestones" },
    { name: "labels", path: "/acme/showcase/labels" },
    { name: "pulls", path: "/acme/showcase/pulls" },
    // Pull Requests in allen Zuständen (e2e/seed-queue.ts), mit Schnellfilter
    { name: "pulls-states", path: "/acme/review-queue/pulls" },
    { name: "pulls-broken", path: "/acme/review-queue/pulls?filter=broken" },
    { name: "pull", path: `/acme/showcase/pulls/${PULLS.greeting.number}` },
    { name: "pull-conflict", path: `/acme/showcase/pulls/${PULLS.conflict.number}` },
    { name: "pull-commits", path: `/acme/showcase/pulls/${PULLS.greeting.number}/commits` },
    { name: "pull-files", path: `/acme/showcase/pulls/${PULLS.greeting.number}/files` },
    // Vergleich zweier Branches (develop hat den gemergten Pull Request aus e2e/seed-pulls.ts), ohne Formular
    { name: "compare", path: "/acme/showcase/compare/main...develop" },
    { name: "compare-same", path: "/acme/showcase/compare/main...main" },
    // Große Diffs (e2e/seed-large.ts): eingeklappte, erzeugte und nachgeladene Dateien
    { name: "pull-files-large", path: `/acme/large-diff/pulls/${LARGE.huge.number}/files` },
    { name: "actions", path: "/acme/pipelines/actions" },
    { name: "action-run", path: "/acme/pipelines/actions/runs/1" },
    { name: "action-dispatch-denied", path: "/acme/pipelines/actions/dispatch" },
    { name: "not-found", path: "/acme/does-not-exist" },
  ];
}

/** Seiten mit Anmeldung als alice (Speicherstand aus auth.setup.ts) */
export function signedInPages(): { name: string; path: string }[] {
  return [
    { name: "dashboard", path: "/" },
    { name: "explore-signed-in", path: "/explore" },
    { name: "my-issues", path: "/issues" },
    // Angelegt wird nur in e2e/new-repo.spec.ts
    { name: "repo-new", path: "/repo/create" },
    { name: "repo-import", path: "/repo/migrate" },
    // Inbox über alle Repos: Review von alice angefordert in acme/review-queue (e2e/seed-queue.ts)
    { name: "inbox", path: "/pulls" },
    { name: "inbox-all-acme", path: "/pulls?group=all&owner=acme&filter=broken" },
    { name: "notifications", path: "/notifications?all=true" },
    { name: "stars", path: "/user/stars" },
    { name: "repo-signed-in", path: "/acme/showcase" },
    // „Neuer Fork“, Hinweis mit „Fork synchronisieren“ und Hinweis ohne Knopf; geändert wird nur in e2e/forks.spec.ts
    { name: "forks-signed-in", path: "/acme/upstream/forks" },
    { name: "fork-behind", path: "/alice/upstream" },
    { name: "fork-diverged", path: "/workshop/upstream" },
    // Mit Schreibrecht: „Neuer Branch“ und „Löschen“; geändert wird nur in e2e/branches.spec.ts, in eigenen Repos
    { name: "branches-signed-in", path: "/acme/showcase/branches" },
    // Mit Schreibrecht: „Neues Release“, „Bearbeiten“ und „Löschen“; geändert wird nur in e2e/releases.spec.ts
    { name: "releases-signed-in", path: "/acme/showcase/releases" },
    // Mit Schreibrecht; geändert wird nur in e2e/file-edit.spec.ts, in eigenen Repos
    { name: "blob-signed-in", path: "/acme/showcase/blob/main/src/main.ts" },
    { name: "file-edit", path: "/acme/showcase/edit/main/docs/guide.md" },
    { name: "file-edit-code", path: "/acme/showcase/edit/main/src/main.ts" },
    { name: "file-new", path: "/acme/showcase/new/main/src" },
    { name: "file-delete", path: "/acme/showcase/delete/main/src/main.ts" },
    { name: "release-new", path: "/acme/showcase/releases/new" },
    { name: "private-repo", path: "/acme/secret" },
    { name: "issue-triage", path: `/acme/showcase/issues/${ISSUES.crash.number}` },
    // Mit Schreibrecht: Knöpfe je Zeile; geändert wird nur in e2e/labels.spec.ts, in eigenen Repos
    { name: "milestones-signed-in", path: "/acme/showcase/milestones" },
    { name: "labels-signed-in", path: "/acme/showcase/labels" },
    { name: "issue-new", path: "/acme/showcase/issues/new" },
    // Vorlagen aus e2e/templates; angelegt wird nur in e2e/templates.spec.ts, in eigenen Repos
    { name: "issue-templates", path: "/acme/review-queue/issues/new" },
    { name: "issue-template", path: `/acme/review-queue/issues/new?template=${encodeURIComponent(BUG_TEMPLATE)}` },
    { name: "pulls-waiting", path: "/acme/review-queue/pulls?filter=waiting" },
    { name: "pull-signed-in", path: `/acme/showcase/pulls/${PULLS.greeting.number}` },
    // Mit Formular „Pull Request erstellen“; angelegt wird nur in e2e/compare.spec.ts, in eigenen Repos
    { name: "compare-signed-in", path: "/acme/showcase/compare/main...develop" },
    { name: "pull-files-review", path: `/acme/showcase/pulls/${PULLS.greeting.number}/files?view=split` },
    // Fremder offener Pull Request mit Schreibrecht: der Kopf zeigt „Zustimmen“
    { name: "pull-approve", path: `/acme/showcase/pulls/${PULLS.conflict.number}` },
    { name: "action-run-signed-in", path: "/acme/pipelines/actions/runs/1" },
    // Formular „Workflow starten“ mit Eingaben aller Arten (e2e/workflows/dispatch.yml); gestartet wird nur in e2e/actions.spec.ts
    { name: "action-dispatch", path: "/acme/pipelines/actions/dispatch?workflow=dispatch.yml" },
    // alice ist Admin von acme/governance (e2e/seed-settings.ts)
    { name: "settings", path: "/acme/governance/settings" },
    { name: "settings-collaboration", path: "/acme/governance/settings/collaboration" },
    { name: "settings-branches", path: "/acme/governance/settings/branches" },
    { name: "settings-tags", path: "/acme/governance/settings/tags" },
    { name: "settings-keys", path: "/acme/governance/settings/keys" },
    // Webhook, Push-Mirror und Actions-Einstellungen aus e2e/seed-operations.ts; an governance ist alice nur Admin
    { name: "settings-hooks", path: "/acme/governance/settings/hooks" },
    { name: "settings-mirrors", path: "/acme/governance/settings/mirrors" },
    { name: "settings-actions-admin", path: "/acme/governance/settings/actions" },
    { name: "settings-actions", path: "/alice/dotfiles/settings/actions" },
    // Organisation workshop: alice ist Owner, Team aus e2e/seed-orgs.ts; Änderungen prüft e2e/settings-org.spec.ts
    { name: "org-settings-profile", path: "/org/workshop/settings" },
    { name: "org-settings-members", path: "/org/workshop/settings/members" },
    { name: "org-settings-teams", path: "/org/workshop/settings/teams" },
    { name: "org-settings-team", path: "/org/workshop/settings/teams/reviewers" },
    { name: "org-settings-actions", path: "/org/workshop/settings/actions" },
    { name: "org-settings-labels", path: "/org/workshop/settings/labels" },
    { name: "org-settings-hooks", path: "/org/workshop/settings/hooks" },
    // Konto von alice: nur lesend, Änderungen prüft e2e/settings-account.spec.ts mit eigenen Personen
    { name: "user-settings-profile", path: "/user/settings" },
    { name: "user-settings-emails", path: "/user/settings/emails" },
    { name: "user-settings-keys", path: "/user/settings/keys" },
    { name: "user-settings-applications", path: "/user/settings/applications" },
    { name: "user-settings-blocked", path: "/user/settings/blocked" },
    { name: "user-settings-actions", path: "/user/settings/actions" },
    { name: "user-settings-agents", path: "/user/settings/agents" },
  ];
}
