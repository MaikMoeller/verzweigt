import { Pencil, Quote, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { mutationErrorText } from "~/components/mutation-error.ts";
import type { UploadTarget } from "~/lib/attachments.ts";
import type { Person } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { Avatar } from "../Avatar.tsx";
import { Markdown } from "../Markdown.tsx";
import { MarkdownEditor } from "../MarkdownEditor.tsx";
import { RelativeTime } from "../RelativeTime.tsx";
import { ConfirmButton } from "../settings/SettingsPanel.tsx";
import { Button } from "../ui/button.tsx";
import { useDraftGuard } from "./use-draft-guard.ts";

/**
 * Text des Issues oder ein Kommentar: Kopf mit Person und Zeit, Markdown, auf Wunsch zum Bearbeiten und Löschen (mit
 * Nachfrage); darunter `footer`, etwa die Reaktionen.
 */
export function CommentCard({
  owner,
  repo,
  author,
  createdAt,
  edited,
  body,
  bodyHtml,
  canEdit,
  onSave,
  onDelete,
  badge,
  footer,
  uploads,
  anchor,
  onQuote,
}: {
  owner: string;
  repo: string;
  author: Person;
  createdAt: string;
  edited: boolean;
  body: string;
  bodyHtml: string;
  canEdit: boolean;
  onSave: (body: string) => Promise<unknown>;
  /** Ohne kein Knopf zum Löschen */
  onDelete?: () => Promise<unknown>;
  badge?: ReactNode;
  footer?: ReactNode;
  uploads?: UploadTarget;
  /** Anker der Karte; die Zeit im Kopf wird dann zum Link darauf */
  anchor?: string;
  /** Zitiert den Text in den neuen Kommentar; ohne kein Knopf */
  onQuote?: (body: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteError, setDeleteError] = useState<unknown>(null);
  useDraftGuard(draft !== null && draft !== body);
  const save = async () => {
    if (draft === null || saving || uploading) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(draft);
      setDraft(null);
    } catch (caught) {
      setError(caught);
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    setDeleteError(null);
    try {
      await onDelete?.();
    } catch (caught) {
      setDeleteError(caught);
    }
  };
  return (
    <article id={anchor} className="group/card flex scroll-mt-16 gap-3 md:scroll-mt-4">
      <Avatar src={author.avatar} name={author.login} size={32} className="mt-0.5 hidden sm:flex" />
      <div className="min-w-0 flex-1 overflow-hidden rounded-xl border border-border bg-surface group-target/card:ring-2 group-target/card:ring-ring">
        <header className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border-subtle bg-muted/50 px-4 py-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{author.login}</span>
          {anchor ? (
            // Kein <Link>: Nur nach einer Navigation des Browsers gilt :target
            <a href={`#${anchor}`} title={m.comment_link()} className="hover:text-foreground hover:underline">
              <RelativeTime iso={createdAt} />
            </a>
          ) : (
            <RelativeTime iso={createdAt} />
          )}
          {edited ? <span>· {m.comment_edited()}</span> : null}
          {badge}
          <div className="-my-1.5 ml-auto flex items-center">
            {onQuote && body.trim() && draft === null ? (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={m.comment_quote()}
                title={m.comment_quote()}
                onClick={() => onQuote(body)}
              >
                <Quote aria-hidden="true" />
              </Button>
            ) : null}
            {canEdit && draft === null ? (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={m.comment_edit()}
                title={m.comment_edit()}
                onClick={() => setDraft(body)}
              >
                <Pencil aria-hidden="true" />
              </Button>
            ) : null}
            {onDelete && draft === null ? (
              <ConfirmButton
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground"
                aria-label={m.comment_delete()}
                title={m.comment_delete_title()}
                text={m.comment_delete_text()}
                confirmLabel={m.comment_delete_confirm()}
                onConfirm={remove}
              >
                <Trash2 aria-hidden="true" />
              </ConfirmButton>
            ) : null}
          </div>
        </header>
        {deleteError ? (
          <p role="alert" className="border-b border-border-subtle px-4 py-2 text-deleted-foreground">
            {mutationErrorText(deleteError)}
          </p>
        ) : null}
        {draft !== null ? (
          <div className="flex flex-col gap-3 p-3">
            <MarkdownEditor
              owner={owner}
              repo={repo}
              value={draft}
              onChange={setDraft}
              label={m.comment_edit()}
              autoFocus
              onSubmitShortcut={save}
              onCancel={() => setDraft(null)}
              uploads={uploads}
              onUploading={setUploading}
            />
            {error ? (
              <p role="alert" className="text-deleted-foreground">
                {mutationErrorText(error)}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setDraft(null)}>
                {m.action_cancel()}
              </Button>
              <Button size="sm" onClick={save} disabled={saving || uploading}>
                {m.action_save()}
              </Button>
            </div>
          </div>
        ) : bodyHtml ? (
          <Markdown html={bodyHtml} className="px-4 py-3" />
        ) : (
          <p className="px-4 py-3 text-muted-foreground italic">{m.comment_no_description()}</p>
        )}
        {draft === null ? footer : null}
      </div>
    </article>
  );
}
