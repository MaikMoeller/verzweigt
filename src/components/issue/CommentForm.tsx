import { useQueryClient } from "@tanstack/react-query";
import { CircleCheck, CircleDot } from "lucide-react";
import { useState } from "react";
import { mutationErrorText } from "~/components/mutation-error.ts";
import type { UploadTarget } from "~/lib/attachments.ts";
import type { Dependencies, Issue } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { addComment, editIssue } from "~/server/fns/issue-actions.ts";
import { errorCodeOf } from "~/server/forgejo/errors.ts";
import { MarkdownEditor } from "../MarkdownEditor.tsx";
import { Button } from "../ui/button.tsx";
import type { CommentDraft } from "./use-comment-draft.ts";
import { useDraftGuard } from "./use-draft-guard.ts";
import { useIssueAction } from "./use-issue-action.ts";

/** Ob etwas Offenes blockiert; bei Abhängigkeiten ohne Leserecht nennt Forgejo den Zustand nicht */
const isBlocked = (dependencies: Dependencies | null) =>
  dependencies !== null && (dependencies.hidden > 0 || dependencies.blockedBy.some((issue) => issue.state === "open"));

/**
 * Neuer Kommentar unter der Timeline, daneben Schließen oder Wieder öffnen; mit Text kommentiert der Knopf zugleich,
 * wie in Forgejo.
 */
export function CommentForm({
  owner,
  repo,
  issue,
  dependencies,
  canClose,
  uploads,
  draft,
}: {
  owner: string;
  repo: string;
  issue: Issue;
  dependencies: Dependencies | null;
  canClose: boolean;
  uploads?: UploadTarget;
  draft: CommentDraft;
}) {
  const key = { owner, repo, number: issue.number };
  const client = useQueryClient();
  const { body, setBody } = draft;
  const comment = useIssueAction(key, (text: string) => addComment({ data: { ...key, body: text } }));
  const toggle = useIssueAction(key, async (text: string) => {
    if (text.trim()) {
      // Eigene Mutation: Scheitert das Schließen danach, steht der Kommentar trotzdem da und nicht noch im Feld
      await comment.mutateAsync(text);
      setBody("");
    } else comment.reset();
    await editIssue({ data: { ...key, state: issue.state === "open" ? "closed" : "open" } });
  });
  useDraftGuard(body.trim() !== "");
  const [uploading, setUploading] = useState(false);
  const pending = comment.isPending || toggle.isPending || uploading;
  // „Noch blockiert“ gilt nur, solange die Seite einen offenen Blocker kennt; onRefused holt den neuen Stand
  const outdated = errorCodeOf(toggle.error) === "open_dependencies" && !isBlocked(dependencies);
  const error = comment.error ?? (outdated ? null : toggle.error);
  const onRefused = (reason: unknown) => {
    if (errorCodeOf(reason) !== "open_dependencies") return;
    for (const page of ["issue", "pull"]) void client.invalidateQueries({ queryKey: [page] });
  };
  const submit = () => {
    if (!body.trim() || pending) return;
    toggle.reset();
    comment.mutate(body, { onSuccess: () => setBody("") });
  };
  const closing = issue.state === "open";
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <MarkdownEditor
        owner={owner}
        repo={repo}
        value={body}
        onChange={setBody}
        label={m.comment_new()}
        placeholder={m.comment_placeholder()}
        onSubmitShortcut={submit}
        uploads={uploads}
        onUploading={setUploading}
        focusKey={draft.quotes}
      />
      {error ? (
        <p role="alert" className="text-deleted-foreground">
          {mutationErrorText(error)}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        {canClose && !issue.merged ? (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => toggle.mutate(body, { onError: onRefused })}
          >
            {closing ? <CircleCheck aria-hidden="true" /> : <CircleDot aria-hidden="true" />}
            {closing
              ? body.trim()
                ? m.issue_close_with_comment()
                : issue.isPull
                  ? m.pull_close()
                  : m.issue_close()
              : body.trim()
                ? m.issue_reopen_with_comment()
                : issue.isPull
                  ? m.pull_reopen()
                  : m.issue_reopen()}
          </Button>
        ) : null}
        <Button type="submit" disabled={!body.trim() || pending}>
          {m.comment_submit()}
        </Button>
      </div>
    </form>
  );
}
