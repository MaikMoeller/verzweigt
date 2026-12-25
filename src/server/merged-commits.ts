/** Welche Commits ein Merge auf den Ziel-Branch gebracht hat; Forgejo nennt nur den letzten und nicht die Variante */

/** `date` ist die Zeit des Autors, `committed` die, zu der dieser Commit entstand */
export type CommitRef = { sha: string; parents: string[]; date: string; committed: string; message: string };

/** Ein Rebase schreibt seine Commits in einem Zug; liegt mehr dazwischen, kam der untere auf anderem Weg ans Ziel */
const REBASE_GAP_MS = 3_000;

const isSameRun = (one: CommitRef, other: CommitRef) =>
  !(Math.abs(Date.parse(one.committed) - Date.parse(other.committed)) > REBASE_GAP_MS);

/** Beim Rebase bleiben Text und Zeit des Autors, nur die SHA ist neu */
const isSame = (one: CommitRef | undefined, other: CommitRef | undefined) =>
  one !== undefined && other !== undefined && one.date === other.date && one.message === other.message;

/**
 * Die Commits, deren Diff zum ersten Vorgänger zusammen der Merge ist, neueste zuerst. Beim Merge-Commit und bei Squash
 * ist es einer, bei Rebase und Fast-forward alle des Pull Requests, die auf dem Ziel noch fehlten. `history` beginnt
 * mit dem gemergten Commit, `own` sind die Commits des Pull Requests, beide neueste zuerst. null, wenn es sich nicht
 * sagen lässt: Bei einem Fast-forward kann ein Merge aus dem Ziel-Branch darunter sein.
 */
export function mergedCommits(history: CommitRef[], own: CommitRef[]): string[] | null {
  const [tip] = history;
  if (!tip) return null;
  const forwarded = tip.sha === own[0]?.sha;
  // Nur die Zeit: Die Nachricht des letzten ersetzt eine REBASE_TEMPLATE.md, und er selbst kann schon am Ziel gewesen sein
  const first = own.findIndex((commit) => commit.date === tip.date);
  if (!forwarded && (tip.parents.length > 1 || first < 0)) return [tip.sha];
  if (forwarded && own.some((commit) => commit.parents.length > 1)) return null;
  const range: CommitRef[] = [tip];
  const left = { at: first + 1 };
  for (const commit of history.slice(1)) {
    const above = range.at(-1);
    if (above?.parents[0] !== commit.sha) break;
    // Lag der Branch schon auf dem Ziel, bleiben die unteren mit alter Zeit, wie sie waren, und nur die Spitze ist neu
    const isKept = own.some((candidate) => candidate.sha === commit.sha);
    if (!isKept && !isSameRun(above, commit)) break;
    const at = own.findIndex((candidate, index) => index >= left.at && isSame(commit, candidate));
    if (at < 0) break;
    if (commit.parents.length > 1) return null;
    range.push(commit);
    left.at = at + 1;
  }
  return range.map((commit) => commit.sha);
}
