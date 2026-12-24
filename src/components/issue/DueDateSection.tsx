import { type FormEvent, useState } from "react";
import { dueFromApi, isDueDay, isOverdue } from "~/lib/due-date.ts";
import { formatDate } from "~/lib/format.ts";
import { m } from "~/paraglide/messages.js";
import { getLocale } from "~/paraglide/runtime.js";
import { editIssue } from "~/server/fns/issue-actions.ts";
import { mutationErrorText } from "../mutation-error.ts";
import { Button } from "../ui/button.tsx";
import { TextField } from "../ui/field.tsx";
import { Empty, Section, SectionError, SettingsPopover } from "./SidebarParts.tsx";
import { type IssueKey, useIssueAction } from "./use-issue-action.ts";

/** Frist des Issues, überfällig hervorgehoben; mit Schreibrecht setzt und entfernt sie ein Zahnrad */
export function DueDateSection({
  issueKey,
  dueOn,
  open,
  canEdit,
}: {
  issueKey: IssueKey;
  dueOn: string;
  /** Issue offen: Nur dann ist eine Frist überfällig */
  open: boolean;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const save = useIssueAction(issueKey, (due: string) => editIssue({ data: { ...issueKey, due } }));
  const submit = (due: string) => save.mutate(due, { onSuccess: () => setEditing(false) });
  const error = save.error ? mutationErrorText(save.error) : null;
  return (
    <Section
      title={m.issue_sidebar_due_date()}
      picker={
        canEdit ? (
          <SettingsPopover
            label={m.issue_sidebar_due_date_edit()}
            open={editing}
            onOpenChange={(next) => {
              // Nicht beim Schließen: Was danach scheitert, steht im Abschnitt
              if (next && !save.isPending) save.reset();
              setEditing(next);
            }}
            className="p-3"
          >
            <DueDateForm day={dueFromApi(dueOn)} disabled={save.isPending} error={error} onSave={submit} />
          </SettingsPopover>
        ) : null
      }
    >
      {dueOn ? <DueDate iso={dueOn} open={open} /> : <Empty>{m.issue_sidebar_no_due_date()}</Empty>}
      {error && !(editing && canEdit) ? <SectionError>{error}</SectionError> : null}
    </Section>
  );
}

function DueDate({ iso, open }: { iso: string; open: boolean }) {
  return (
    <p className="flex flex-wrap gap-x-2">
      <time dateTime={dueFromApi(iso)}>{formatDate(dueFromApi(iso), getLocale())}</time>
      {open && isOverdue(iso, new Date()) ? (
        <span className="text-deleted-foreground">{m.issue_sidebar_overdue()}</span>
      ) : null}
    </p>
  );
}

function DueDateForm({
  day,
  disabled,
  error,
  onSave,
}: {
  day: string;
  disabled: boolean;
  error: string | null;
  onSave: (day: string) => void;
}) {
  const [draft, setDraft] = useState(day);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isDueDay(draft) && draft !== day && !disabled) onSave(draft);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 text-sm">
      <TextField
        label={m.issue_sidebar_due_date()}
        type="date"
        max="9998-12-31"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      {error ? <SectionError>{error}</SectionError> : null}
      <div className="flex justify-end gap-2">
        {day ? (
          <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => onSave("")}>
            {m.issue_sidebar_due_date_remove()}
          </Button>
        ) : null}
        <Button type="submit" size="sm" disabled={!isDueDay(draft) || draft === day || disabled}>
          {m.action_save()}
        </Button>
      </div>
    </form>
  );
}
