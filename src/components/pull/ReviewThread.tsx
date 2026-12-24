import { Link } from "@tanstack/react-router";
import { CircleCheck, FileCode } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "~/lib/cn.ts";
import { commentAnchor } from "~/lib/comments.ts";
import type { ReviewThread as Thread } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { editComment } from "~/server/fns/issue-actions.ts";
import { deleteReviewComment } from "~/server/fns/pull-actions.ts";
import { CommentCard } from "../issue/CommentCard.tsx";
import { useIssueAction } from "../issue/use-issue-action.ts";

/** Zeilen des Diffs, an denen ein Faden steht; Forgejo liefert den Ausschnitt bis zur kommentierten Zeile */
const HUNK_LINES = 4;

function DiffHunk({ hunk }: { hunk: string }) {
  const lines = hunk.split("\n").filter((line) => line && !line.startsWith("@@"));
  if (lines.length === 0) return null;
  return (
    <pre className="border-b border-border-subtle bg-muted/40 py-1 font-mono text-xs">
      {lines.slice(-HUNK_LINES).map((line, index) => (
        <span
          key={index}
          className={cn(
            "block px-3 break-all whitespace-pre-wrap",
            line.startsWith("+") && "bg-added text-added-foreground",
            line.startsWith("-") && "bg-deleted text-deleted-foreground",
          )}
        >
          {line}
        </span>
      ))}
    </pre>
  );
}

/**
 * Ein Faden aus Zeilenkommentaren. In der Unterhaltung mit Datei, Zeile und Ausschnitt des Diffs; im Diff nur die
 * Kommentare. Erledigt markieren geht in Forgejo 17 nur im Web-UI, Verzweigt zeigt den Zustand. Löschen wie bei
 * Kommentaren: Autorin oder Schreibrecht.
 */
export function ReviewThread({
  owner,
  repo,
  number,
  thread,
  context,
  mayEdit,
  footer,
}: {
  owner: string;
  repo: string;
  number: number;
  thread: Thread;
  /** Mit Datei und Ausschnitt (Unterhaltung) oder ohne (im Diff) */
  context: boolean;
  mayEdit: (login: string) => boolean;
  footer?: ReactNode;
}) {
  const key = { owner, repo, number };
  const save = useIssueAction(key, ({ id, body }: { id: number; body: string }) =>
    editComment({ data: { owner, repo, id, body } }),
  );
  const remove = useIssueAction(key, (id: number) =>
    deleteReviewComment({ data: { owner, repo, number, reviewId: thread.reviewId, id } }),
  );
  return (
    <section
      id={`thread-${thread.id}`}
      aria-label={m.thread_label({ path: thread.path, line: thread.line })}
      className="overflow-hidden rounded-xl border border-border bg-surface"
    >
      {context ? (
        <header className="flex flex-wrap items-center gap-2 border-b border-border-subtle bg-muted/50 px-3 py-2 text-xs">
          <FileCode aria-hidden="true" className="size-3.5 text-muted-foreground" />
          <Link
            to="/$owner/$repo/pulls/$number/files"
            params={{ owner, repo, number: String(number) }}
            hash={`thread-${thread.id}`}
            className="min-w-0 truncate font-mono hover:underline"
          >
            {thread.path}
          </Link>
          <span className="text-muted-foreground">{m.thread_line({ line: thread.line })}</span>
          {thread.resolvedBy ? <Resolved login={thread.resolvedBy.login} /> : null}
        </header>
      ) : thread.resolvedBy ? (
        <header className="border-b border-border-subtle px-3 py-2 text-xs">
          <Resolved login={thread.resolvedBy.login} />
        </header>
      ) : null}
      {context ? <DiffHunk hunk={thread.diffHunk} /> : null}
      <div className="flex flex-col gap-3 p-3">
        {thread.comments.map((comment) => (
          <CommentCard
            key={comment.id}
            owner={owner}
            repo={repo}
            author={comment.author}
            createdAt={comment.createdAt}
            edited={comment.updatedAt !== comment.createdAt}
            body={comment.body}
            bodyHtml={comment.bodyHtml}
            // Forgejo verlinkt Zeilenkommentare in der Unterhaltung; unter „Dateien“ gibt es den Anker nicht
            anchor={context ? commentAnchor(comment.id) : undefined}
            canEdit={mayEdit(comment.author.login)}
            onSave={(body) => save.mutateAsync({ id: comment.id, body })}
            onDelete={mayEdit(comment.author.login) ? () => remove.mutateAsync(comment.id) : undefined}
          />
        ))}
        {footer}
      </div>
    </section>
  );
}

function Resolved({ login }: { login: string }) {
  return (
    <span className="flex items-center gap-1 text-muted-foreground">
      <CircleCheck aria-hidden="true" className="size-3.5" />
      {m.thread_resolved({ login })}
    </span>
  );
}
