import { describe, expect, it } from "vitest";
import { pushContent, toTimelineItem } from "./issues.ts";
import { toBranch, toChecks, toPullRef, toPullSummary, toReview, toThreads } from "./pulls.ts";

const user = { login: "alice", login_name: "", avatar_url: "" };

describe("toThreads", () => {
  it("gruppiert nach Review, Datei, Seite und Zeile wie Forgejo", () => {
    const threads = toThreads([
      { id: 1, pull_request_review_id: 7, path: "a.ts", position: 3, body: "one", user },
      { id: 2, pull_request_review_id: 7, path: "a.ts", position: 3, body: "two", user },
      { id: 3, pull_request_review_id: 8, path: "a.ts", position: 3, body: "other review" },
      { id: 4, pull_request_review_id: 7, path: "a.ts", original_position: 3, body: "old side" },
    ]);
    expect(threads.map((thread) => [thread.id, thread.side, thread.line, thread.comments.length])).toEqual([
      [1, "new", 3, 2],
      [3, "new", 3, 1],
      [4, "old", 3, 1],
    ]);
  });

  it("zeigt einen Bereich an seiner letzten Zeile und merkt, wer erledigt hat", () => {
    const [thread] = toThreads([
      { id: 1, pull_request_review_id: 1, path: "b", position: 10, extra_lines_count: 2, resolver: user },
    ]);
    expect(thread).toMatchObject({ line: 12, resolvedBy: { login: "alice" } });
  });
});

describe("toReview", () => {
  it("übersetzt den Zustand und lässt Entwürfe weg", () => {
    expect(toReview({ id: 1, state: "REQUEST_CHANGES", user })).toMatchObject({ state: "changes_requested" });
    expect(toReview({ id: 2, state: "PENDING", user })).toBeNull();
  });
});

describe("toChecks", () => {
  it("ohne Status leer, Links nur mit http(s)", () => {
    expect(toChecks(null)).toEqual({ state: "", items: [] });
    const checks = toChecks({
      state: "failure",
      statuses: [
        { context: "ci / test", status: "failure", target_url: "javascript:alert(1)" },
        { context: "ci / lint", status: "success", target_url: "https://ci.example.org/1" },
      ],
    });
    expect(checks.state).toBe("failure");
    expect(checks.items.map((item) => item.url)).toEqual(["", "https://ci.example.org/1"]);
  });
});

describe("Timeline eines Pull Requests", () => {
  it("liest Pushs aus dem JSON im Text", () => {
    expect(pushContent('{"is_force_push":true,"commit_ids":["a","b"]}')).toEqual({
      commits: ["a", "b"],
      forcePush: true,
    });
    expect(pushContent("kein JSON")).toEqual({ commits: [], forcePush: false });
  });

  it("übersetzt Reviews mit Text und Merges", () => {
    expect(toTimelineItem({ id: 1, type: "review", review_id: 9, body: "LGTM", user })).toMatchObject({
      kind: "review",
      reviewId: 9,
      body: "LGTM",
    });
    expect(toTimelineItem({ id: 2, type: "merge_pull", user })).toMatchObject({ kind: "merge" });
    expect(toTimelineItem({ id: 3, type: "code", user })).toBeNull();
  });

  it("übersetzt geplante und abgebrochene Auto-Merges", () => {
    expect(toTimelineItem({ id: 4, type: "pull_scheduled_merge", user })).toMatchObject({
      kind: "auto_merge",
      added: true,
    });
    expect(toTimelineItem({ id: 5, type: "pull_cancel_scheduled_merge", user })).toMatchObject({
      kind: "auto_merge",
      added: false,
    });
  });
});

describe("toThreads: Zeile aus dem Ausschnitt", () => {
  it("nimmt die letzte Zeile des diff_hunk statt der Position im per Blame gefundenen Commit", () => {
    // Echte Antwort von Forgejo 17.0.2: Kontextzeile 6 am Kopf, Blame findet sie als Zeile 5 im Basis-Commit
    const [thread] = toThreads([
      {
        id: 1,
        pull_request_review_id: 1,
        path: "src/main.ts",
        position: 5,
        diff_hunk:
          "@@ -4,2 +4,3 @@\n export function main() {\n+  const name = process.argv[2];\n   const result = add(20, 22);",
      },
    ]);
    expect(thread).toMatchObject({ side: "new", line: 6 });
  });

  it("die alte Seite zählt ohne die eingefügten Zeilen", () => {
    const [thread] = toThreads([
      { id: 1, pull_request_review_id: 1, path: "a", original_position: 9, diff_hunk: "@@ -3,3 +3,2 @@\n a\n-b\n c" },
    ]);
    expect(thread).toMatchObject({ side: "old", line: 5 });
  });
});

describe("toBranch", () => {
  it("nimmt bei gelöschtem Branch den Namen aus label und verlinkt nicht", () => {
    const repo = { name: "showcase", owner: user };
    expect(toBranch({ label: "p2", ref: "refs/pull/2/head", sha: "abc", repo })).toEqual({
      owner: "alice",
      repo: "showcase",
      ref: "p2",
      sha: "abc",
      exists: false,
    });
    expect(toBranch({ label: "main", ref: "main", sha: "abc", repo }).exists).toBe(true);
    expect(toBranch({ label: "x", ref: "x", sha: "abc" }).exists).toBe(false);
  });
});

describe("toPullSummary", () => {
  const path = { owner: "acme", repo: "app" };
  const pull = {
    number: 9,
    title: "WIP: Add retry",
    state: "open" as const,
    user,
    draft: true,
    mergeable: false,
    additions: 12,
    deletions: 3,
    changed_files: 2,
    requested_reviewers_teams: [{ id: 7 }],
  };

  it("übernimmt Entwurf, Konflikt-Flag und Größe; ohne Details keine Prüfungen und Reviews", () => {
    expect(toPullSummary(path, pull, null, { login: "bob", teams: [7] })).toMatchObject({
      owner: "acme",
      number: 9,
      isPull: true,
      draft: true,
      mergeable: false,
      checks: "",
      review: "none",
      approvals: 0,
      requiredApprovals: 0,
      waitingOnViewer: false,
      additions: 12,
      deletions: 3,
      changedFiles: 2,
    });
  });

  it("nennt, womit sich Prüfungen und Reviews nachladen lassen", () => {
    const head = { ref: "topic", sha: "a".repeat(40) };
    expect(toPullRef({ ...pull, head, base: { ref: "main" } })).toEqual({
      number: 9,
      sha: "a".repeat(40),
      base: "main",
      author: "alice",
      teams: [7],
    });
  });

  it("wertet Prüfungen, Reviews und Team-Anfragen aus", () => {
    const approval = toReview({ id: 1, state: "APPROVED", user, official: true });
    const summary = toPullSummary(
      path,
      pull,
      { checks: "success", reviews: approval ? [approval] : [], requiredApprovals: 2 },
      { login: "bob", teams: [7] },
    );
    expect(summary).toMatchObject({
      checks: "success",
      review: "approved",
      approvals: 1,
      requiredApprovals: 2,
      waitingOnViewer: true,
    });
  });

  it("wartet nicht auf die Autorin, auch wenn ihr Team angefragt ist", () => {
    // Forgejo lässt eigene Pull Requests aus „Review angefragt“ heraus (`issue.poster_id <> ?` in
    // applyReviewRequestedCondition, models/issues/issue_search.go); zustimmen darf sie ohnehin nicht
    const summary = toPullSummary(
      path,
      pull,
      { checks: "", reviews: [], requiredApprovals: 0 },
      { login: "alice", teams: [7] },
    );
    expect(summary.waitingOnViewer).toBe(false);
  });
});
