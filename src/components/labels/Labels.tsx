import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Tag } from "lucide-react";
import { useState } from "react";
import { canFilterByLabel, ISSUE_SEARCH_DEFAULTS } from "~/lib/issue-search.ts";
import { type LabelScope, labelKeys, type ManagedLabel } from "~/lib/labels.ts";
import { m } from "~/paraglide/messages.js";
import { labelCountsQuery } from "~/queries/index.ts";
import { deleteLabel } from "~/server/fns/labels.ts";
import { EmptyState } from "../EmptyState.tsx";
import { LabelBadge } from "../IssueBits.tsx";
import { ConfirmButton, SettingsPanel } from "../settings/SettingsPanel.tsx";
import { useScopedAction } from "../settings/use-settings-action.ts";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { LabelForm } from "./LabelForm.tsx";

/**
 * Labels eines Repos oder einer Organisation: Liste, mit `canWrite` auch anlegen, bearbeiten (in der Zeile) und löschen
 * nach Rückfrage. Am Repo führt ein Label zu den Issues damit; Labels der Organisation gelten in all ihren Repos.
 */
export function Labels({ scope, labels, canWrite }: { scope: LabelScope; labels: ManagedLabel[]; canWrite: boolean }) {
  // 0 legt ein neues an, sonst die ID des Labels, das gerade bearbeitet wird
  const [editing, setEditing] = useState<number | null>(null);
  const adding = editing === 0;
  // Nur das eigene Formular: Während des Speicherns kann schon ein anderes offen sein
  const close = (id: number) => setEditing((current) => (current === id ? null : current));
  return (
    <SettingsPanel
      title={m.labels_title()}
      description={scope.kind === "org" ? m.labels_text_org() : undefined}
      actions={
        canWrite && !adding ? (
          <Button size="sm" onClick={() => setEditing(0)}>
            {m.labels_new()}
          </Button>
        ) : null
      }
    >
      {adding ? (
        <div className="border-b border-border">
          <LabelForm scope={scope} label={null} onClose={() => close(0)} />
        </div>
      ) : null}
      {labels.length === 0 && !adding ? (
        <EmptyState icon={<Tag />} title={m.labels_empty()} />
      ) : (
        <ul aria-label={m.labels_title()} className="divide-y divide-border">
          {labels.map((label) =>
            editing === label.id ? (
              <li key={label.id}>
                <LabelForm scope={scope} label={label} onClose={() => close(label.id)} />
              </li>
            ) : (
              <LabelRow
                key={label.id}
                scope={scope}
                label={label}
                onEdit={canWrite ? () => setEditing(label.id) : undefined}
              />
            ),
          )}
        </ul>
      )}
    </SettingsPanel>
  );
}

/** Ein Label in der Liste; `onEdit` gibt es nur mit Schreibrecht, dann auch Löschen */
function LabelRow({ scope, label, onEdit }: { scope: LabelScope; label: ManagedLabel; onEdit?: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-2.5">
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2">
          {scope.kind === "repo" && canFilterByLabel(label.name) ? (
            <Link
              to="/$owner/$repo/issues"
              params={{ owner: scope.owner, repo: scope.repo }}
              search={{ ...ISSUE_SEARCH_DEFAULTS, label: label.name }}
              aria-label={m.labels_issues_named({ name: label.name })}
              className="max-w-full rounded-full"
            >
              <LabelBadge label={label} />
            </Link>
          ) : (
            <LabelBadge label={label} />
          )}
          {label.exclusive ? <Badge>{m.labels_exclusive_short()}</Badge> : null}
          {label.archived ? <Badge variant="warning">{m.labels_archived_short()}</Badge> : null}
        </span>
        {label.description ? <span className="break-words text-muted-foreground">{label.description}</span> : null}
      </span>
      {scope.kind === "repo" ? <IssueCount owner={scope.owner} repo={scope.repo} id={label.id} /> : null}
      {onEdit ? <LabelActions scope={scope} label={label} onEdit={onEdit} /> : null}
    </li>
  );
}

/** Offene Issues mit dem Label, nachgeladen; leer, solange sie fehlt oder es zu viele zum Zählen sind */
function IssueCount({ owner, repo, id }: { owner: string; repo: string; id: number }) {
  const { data } = useQuery(labelCountsQuery({ owner, repo }));
  if (!data) return null;
  return (
    <span className="text-xs text-muted-foreground tabular-nums">{m.labels_open_issues({ count: data[id] ?? 0 })}</span>
  );
}

function LabelActions({ scope, label, onEdit }: { scope: LabelScope; label: ManagedLabel; onEdit: () => void }) {
  const remove = useScopedAction(labelKeys(scope), () => deleteLabel({ data: { scope, id: label.id } }));
  return (
    <>
      <Button variant="outline" size="sm" aria-label={m.settings_edit_named({ name: label.name })} onClick={onEdit}>
        {m.settings_edit()}
      </Button>
      <ConfirmButton
        title={m.labels_delete_title({ name: label.name })}
        text={m.labels_delete_text()}
        confirmLabel={m.settings_delete()}
        aria-label={m.settings_delete_named({ name: label.name })}
        disabled={remove.mutation.isPending}
        onConfirm={() => remove.mutation.mutate(undefined)}
      >
        {m.settings_delete()}
      </ConfirmButton>
      {remove.error ? (
        <p role="alert" className="w-full text-deleted-foreground">
          {remove.error}
        </p>
      ) : null}
    </>
  );
}
