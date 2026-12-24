/** Verweise auf Issues und Pull Requests in Eingaben, etwa für Abhängigkeiten */

export type IssueRef = { owner: string; repo: string; number: number };

const NUMBER = /^#?([1-9]\d{0,9})$/;
const SHORT = /^([\w.-]+)\/([\w.-]+)#([1-9]\d{0,9})$/;
const PAGE = /^\/([\w.-]+)\/([\w.-]+)\/(?:issues|pulls)\/([1-9]\d{0,9})(?:[/?#]|$)/;

/**
 * „12“, „#12“, „owner/repo#12“ oder die Adresse der Seite unter einer der `bases` (Verzweigt und Forgejo); ohne Repo
 * gilt das eigene. Sonst null, auch für Adressen anderer Instanzen: Dort wäre es ein anderes Issue.
 */
export function parseIssueRef(
  text: string,
  home: { owner: string; repo: string },
  bases: string[] = [],
): IssueRef | null {
  const value = text.trim();
  const own = NUMBER.exec(value);
  if (own) return { owner: home.owner, repo: home.repo, number: Number(own[1]) };
  const [, owner, repo, number] = SHORT.exec(value) ?? PAGE.exec(pageOf(value, bases)) ?? [];
  return owner && repo && number ? { owner, repo, number: Number(number) } : null;
}

/** Der Teil der Adresse nach der längsten passenden Basis (Forgejo kann unter ihr liegen), leer für fremde Adressen */
const pageOf = (value: string, bases: string[]) => {
  const matching = bases.filter((base) => value.startsWith(`${base}/`)).map((base) => base.length);
  return matching.length === 0 ? "" : value.slice(Math.max(...matching));
};

type RepoRef = { owner: string; repo: string };

/** Namen von Besitzern und Repos unterscheidet Forgejo nicht nach Groß- und Kleinschreibung */
export const sameRepo = (a: RepoRef, b: RepoRef) =>
  `${a.owner}/${a.repo}`.toLowerCase() === `${b.owner}/${b.repo}`.toLowerCase();

export const sameIssue = (a: IssueRef, b: IssueRef) => a.number === b.number && sameRepo(a, b);
