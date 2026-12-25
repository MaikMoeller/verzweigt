/**
 * Ziele im Forgejo-UI für Schritte, die nur dort gehen (ARCHITECTURE.md, Abgrenzung), an einer Stelle. Die Pfade
 * folgen den Routen von Forgejo (routers/web/web.go: /{owner}/{repo}/pulls/{index}, /{owner}/{repo}/commit/{sha},
 * /{owner}/{repo}/actions/runs/{index}/jobs/{job}, /{owner}/{repo}/settings/…, /org/{org}/settings/… und
 * /user/settings/…).
 */

export type Page =
  | { kind: "pull"; owner: string; repo: string; number: number }
  | { kind: "commit"; owner: string; repo: string; sha: string }
  | { kind: "action-run"; owner: string; repo: string; number: number; job?: number }
  /** `section` ist der Pfad unter /settings, leer für die allgemeinen Einstellungen */
  | { kind: "settings"; owner: string; repo: string; section: string }
  /** Einstellungen einer Organisation oder der angemeldeten Person, `section` wie bei „settings“ */
  | { kind: "org-settings"; org: string; section: string }
  | { kind: "user-settings"; section: string };

const repoBase = (owner: string, repo: string) => `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

/** URL der Seite im Forgejo-UI */
export function forgejoUrl(forgejo: string, page: Page): string {
  switch (page.kind) {
    case "pull":
      return `${forgejo}${repoBase(page.owner, page.repo)}/pulls/${page.number}`;
    case "commit":
      return `${forgejo}${repoBase(page.owner, page.repo)}/commit/${page.sha}`;
    case "action-run":
      // Der Job ist in Forgejo seine Stelle im Lauf, ab 0 (routers/web/repo/actions/view.go)
      return `${forgejo}${repoBase(page.owner, page.repo)}/actions/runs/${page.number}${page.job !== undefined ? `/jobs/${page.job}` : ""}`;
    case "settings":
      return `${forgejo}${repoBase(page.owner, page.repo)}/settings${page.section ? `/${page.section}` : ""}`;
    case "org-settings":
      return `${forgejo}/org/${encodeURIComponent(page.org)}/settings${page.section ? `/${page.section}` : ""}`;
    case "user-settings":
      return `${forgejo}/user/settings${page.section ? `/${page.section}` : ""}`;
  }
}

/** Was ein Link aus gerendertem Markdown in Verzweigt wird */
export type Rewritten = { href: string; internal: boolean };

/** Anhang eines Issues oder Kommentars, mit oder ohne Repo davor: für beide dieselbe Adresse in Verzweigt */
const ATTACHMENT_LINK = /^(?:\/[^/]+\/[^/]+)?\/attachments\/([0-9a-f-]{36})$/;

/** Issue oder Pull Request; `#3` zeigt auf /issues, `!3` auf /pulls, beide Seiten leiten passend um */
const ISSUE_LINK = /^\/[^/]+\/[^/]+\/(?:issues|pulls)\/[1-9]\d*$/;

const COMMENT_ANCHOR = /^issuecomment-\d+$/;

const FORGEJO_REPO_LINK = /^\/([^/]+)\/([^/]+)\/(src|raw|media|commit|commits|releases)(?:\/(.*))?$/;

/**
 * Schreibt einen Link aus dem HTML von POST /markdown um: Seiten, die Verzweigt kann, zeigen auf Verzweigt, alles
 * andere bleibt bei Forgejo (absolut). Externe Links bleiben, wie sie sind. `forgejo` ohne abschließenden Schrägstrich.
 * Bilder (`target: "image"`) zeigen immer auf die Rohdatei, auch wenn Forgejo /src/… schreibt.
 */
export function rewriteForgejoLink(href: string, forgejo: string, target: "link" | "image" = "link"): Rewritten {
  const trimmed = href.trim();
  if (trimmed.startsWith("#") || trimmed === "") return { href: trimmed, internal: true };
  let pathAndQuery: string;
  if (trimmed.startsWith(`${forgejo}/`)) pathAndQuery = trimmed.slice(forgejo.length);
  else if (trimmed.startsWith("/") && !trimmed.startsWith("//")) pathAndQuery = trimmed;
  else return { href: trimmed, internal: false };

  const [path = "", hash = ""] = pathAndQuery.split("#", 2);
  const suffix = hash ? `#${hash}` : "";
  const attachment = ATTACHMENT_LINK.exec(path.split("?")[0] ?? "");
  if (attachment) return { href: `/attachments/${attachment[1]}`, internal: true };
  // Kommentare haben in Verzweigt denselben Anker; andere kennt nur Forgejo
  if (ISSUE_LINK.test(path) && (!hash || COMMENT_ANCHOR.test(hash))) return { href: path + suffix, internal: true };
  const match = FORGEJO_REPO_LINK.exec(path.split("?")[0] ?? "");
  if (!match) return { href: `${forgejo}${pathAndQuery}`, internal: false };
  const [, owner, repo, section, rest = ""] = match;
  const base = `/${owner}/${repo}`;
  if (target === "image" && (section === "src" || section === "raw" || section === "media")) {
    return { href: `${base}/raw/${stripRefKind(rest)}`, internal: true };
  }
  switch (section) {
    case "src":
      return { href: `${base}/blob/${stripRefKind(rest)}${suffix}`, internal: true };
    case "raw":
    case "media":
      return { href: `${base}/raw/${stripRefKind(rest)}`, internal: true };
    case "commit":
      return { href: `${base}/commit/${rest}${suffix}`, internal: true };
    case "commits":
      return { href: `${base}/commits/${stripRefKind(rest)}`, internal: true };
    default:
      return { href: `${base}/releases`, internal: true };
  }
}

/** „branch/main/docs“ → „main/docs“: Verzweigt löst die Art des Refs selbst auf */
export function stripRefKind(rest: string): string {
  return rest.replace(/^(branch|tag|commit)\//, "");
}
