import { useSuspenseQuery } from "@tanstack/react-query";
import { Archive, LockKeyhole } from "lucide-react";
import type { UploadTarget } from "~/lib/attachments.ts";
import type { Dependencies, Issue, Viewer } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { appInfoQuery } from "~/queries/index.ts";
import { CommentForm } from "./CommentForm.tsx";
import type { CommentDraft } from "./use-comment-draft.ts";

/**
 * Unter der Timeline: das Formular zum Kommentieren oder, warum es fehlt (archiviert, gesperrt, nicht angemeldet).
 * Ohne eingerichtete Anmeldung steht dort nichts.
 */
export function CommentArea({
  owner,
  repo,
  issue,
  viewer,
  dependencies,
  archived,
  canComment,
  canClose,
  returnTo,
  uploads,
  draft,
}: {
  owner: string;
  repo: string;
  issue: Issue;
  viewer: Viewer | null;
  dependencies: Dependencies | null;
  archived: boolean;
  canComment: boolean;
  canClose: boolean;
  /** Seite, auf die die Anmeldung zurückführt */
  returnTo: string;
  uploads?: UploadTarget;
  draft: CommentDraft;
}) {
  const { data: app } = useSuspenseQuery(appInfoQuery());
  if (canComment)
    return (
      <CommentForm
        owner={owner}
        repo={repo}
        issue={issue}
        dependencies={dependencies}
        canClose={canClose}
        uploads={uploads}
        draft={draft}
      />
    );
  if (archived)
    return (
      <p className="flex items-center gap-2 rounded-xl border border-border px-4 py-3 text-muted-foreground">
        <Archive aria-hidden="true" className="size-4" />
        {m.issue_archived()}
      </p>
    );
  if (viewer)
    return (
      <p className="flex items-center gap-2 rounded-xl border border-border px-4 py-3 text-muted-foreground">
        <LockKeyhole aria-hidden="true" className="size-4" />
        {m.issue_locked()}
      </p>
    );
  if (!app.loginEnabled) return null;
  return (
    <p className="rounded-xl border border-border px-4 py-3 text-muted-foreground">
      <a
        href={`/auth/login?redirect=${encodeURIComponent(returnTo)}`}
        className="font-medium text-foreground underline-offset-4 hover:underline"
      >
        {m.sign_in()}
      </a>{" "}
      {m.issue_sign_in_to_comment()}
    </p>
  );
}
