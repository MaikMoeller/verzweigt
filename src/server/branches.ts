import type { BranchFailure, BranchRow, ReviewRequestFailure } from "../lib/branch-types.ts";
import type { Person } from "../lib/types.ts";
import type { components } from "./forgejo/schema.gen.ts";
import { sortedPersons } from "./issues.ts";
import { messageOf } from "./merge.ts";

/** Branches anlegen und löschen, Review-Anfragen: Zeilen der Liste und die Antworten von Forgejo als eigene Gründe */

type S = components["schemas"];

/** Eine Zeile der Branch-Liste; die erste Zeile der Commit-Nachricht reicht */
export function toBranchRow(branch: S["Branch"], defaultBranch: string): BranchRow {
  const name = branch.name ?? "";
  return {
    name,
    sha: branch.commit?.id ?? "",
    message: (branch.commit?.message ?? "").split("\n", 1)[0] ?? "",
    author: branch.commit?.author?.username || branch.commit?.author?.name || "",
    date: branch.commit?.timestamp ?? "",
    isDefault: name === defaultBranch,
    protected: branch.protected ?? false,
  };
}

/**
 * Grund einer abgelehnten Änderung an einem Branch, nach CreateBranch und DeleteBranch in
 * routers/api/v1/repo/branch.go: 409, wenn der Name vergeben ist (auch als Tag), 422 für einen ungültigen Namen
 * (Binding `GitRefName`), 403 für den Standard-Branch („can not delete default branch“), geschützte Branches
 * („branch protected“), Mirrors und fehlendes Schreibrecht (reqRepoWriter in routers/api/v1/api.go), 423 für
 * archivierte Repos (mustNotBeArchived), 404, wenn der Branch nicht (mehr) da ist oder der Ausgangs-Branch fehlt.
 */
export function branchFailure(status: number, body: string): BranchFailure {
  const text = messageOf(body).toLowerCase();
  if (status === 409) return "exists";
  if (status === 422) return "name_invalid";
  if (status === 423) return "archived";
  if (status === 403 || status === 401) {
    if (text.includes("default branch")) return "default";
    if (text.includes("protected")) return "protected";
    if (text.includes("mirror")) return "mirror";
    return "forbidden";
  }
  if (status === 404) return text.includes("old branch") ? "ref_not_found" : "not_found";
  return "unknown";
}

/**
 * Wen die Auswahl als Reviewer anbietet: Forgejo nennt unter `GET …/reviewers` alle, die lesen dürfen (GetReviewers in
 * routers/api/v1/repo/collaborators.go, ohne Autorin: posterID 0), lehnt die Autorin aber ab („poster of pr can't be
 * reviewer“, IsValidReviewRequest in services/issue/assignee.go). Nach Login sortiert.
 */
export function reviewerCandidates(users: S["User"][], author: string): Person[] {
  return sortedPersons(users).filter((person) => person.login !== author);
}

/**
 * Grund einer abgelehnten Review-Anfrage (apiReviewRequest in routers/api/v1/repo/pull_review.go): 422, wenn die
 * Person nicht angefragt werden kann oder die angemeldete Person keine Anfragen ändern darf
 * (ErrNotValidReviewRequest), 403 bei geschlossenen und gemergten Pull Requests (ErrReviewRequestOnClosedPR) oder
 * einem eingeschränkten Token, 404, wenn es die Person nicht gibt.
 */
export function reviewRequestFailure(status: number, body: string): ReviewRequestFailure {
  const text = messageOf(body).toLowerCase();
  if (status === 422) return "not_valid";
  if (status === 403 && text.includes("closed or merged")) return "closed";
  if (status === 401 || status === 403) return "forbidden";
  if (status === 404) return "not_found";
  return "unknown";
}

/**
 * Ein schreibender Aufruf, dessen Ablehnung als Grund zurückgeht (wie settingsCall in src/server/settings-calls.ts);
 * ist Forgejo nicht erreichbar, „unknown“.
 */
export async function refusable<R extends string>(
  request: () => Promise<{ response: Response; error?: unknown }>,
  failure: (status: number, body: string) => R,
): Promise<{ ok: true } | { ok: false; reason: R | "unknown" }> {
  try {
    const { response, error } = await request();
    if (response.ok) return { ok: true };
    if (response.status >= 500) console.error(`Forgejo ${response.status} ${response.url}`);
    return {
      ok: false,
      reason: failure(response.status, typeof error === "string" ? error : JSON.stringify(error ?? "")),
    };
  } catch (error) {
    console.error("Forgejo unreachable:", error instanceof Error ? error.message : error);
    return { ok: false, reason: "unknown" };
  }
}
