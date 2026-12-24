import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Person } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { assigneesQuery } from "~/queries/index.ts";
import { setAssignee } from "~/server/fns/issue-actions.ts";
import { Avatar } from "../Avatar.tsx";
import { mutationErrorText } from "../mutation-error.ts";
import { Empty, Option, Picker, Section, SectionError } from "./SidebarParts.tsx";
import { type IssueKey, useIssueAction } from "./use-issue-action.ts";

/** Zuständige; mit Schreibrecht setzt und entfernt sie ein Zahnrad */
export function AssigneesSection({
  issueKey,
  assignees,
  canEdit,
}: {
  issueKey: IssueKey;
  assignees: Person[];
  canEdit: boolean;
}) {
  const assign = useIssueAction(issueKey, (change: { login: string; assigned: boolean }) =>
    setAssignee({ data: { ...issueKey, ...change } }),
  );
  const toggle = (login: string) =>
    assign.mutate({ login, assigned: !assignees.some((person) => person.login === login) });
  return (
    <Section
      title={m.issue_sidebar_assignees()}
      picker={
        canEdit ? (
          <AssigneePicker issueKey={issueKey} assignees={assignees} disabled={assign.isPending} onToggle={toggle} />
        ) : null
      }
    >
      {assignees.length ? (
        <ul aria-label={m.issue_sidebar_assignees()} className="flex flex-col gap-1.5">
          {assignees.map((person) => (
            <li key={person.login} className="flex items-center gap-2">
              <Avatar src={person.avatar} name={person.login} size={20} />
              <span className="min-w-0 truncate">{person.login}</span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{m.issue_sidebar_no_assignees()}</Empty>
      )}
      {assign.error ? <SectionError>{mutationErrorText(assign.error)}</SectionError> : null}
    </Section>
  );
}

/** Alle, denen sich das Issue zuweisen lässt, geladen erst beim Öffnen; wer schon zuständig ist, bleibt immer abwählbar */
function AssigneePicker({
  issueKey,
  assignees,
  disabled,
  onToggle,
}: {
  issueKey: IssueKey;
  assignees: Person[];
  disabled: boolean;
  onToggle: (login: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const { data, isError } = useQuery({ ...assigneesQuery(issueKey), enabled: open });
  const assigned = new Set(assignees.map((person) => person.login));
  const candidates = data ?? [];
  const known = new Set(candidates.map((person) => person.login));
  const people = [...assignees.filter((person) => !known.has(person.login)), ...candidates];
  return (
    <Picker label={m.issue_sidebar_assignees_edit()} onOpenChange={setOpen}>
      {isError ? <Empty>{m.issue_sidebar_assignees_failed()}</Empty> : null}
      {!data && !isError ? <Empty>{m.loading()}</Empty> : null}
      {data && people.length === 0 ? <Empty>{m.issue_sidebar_no_candidates()}</Empty> : null}
      {people.map((person) => (
        <Option
          key={person.login}
          checked={assigned.has(person.login)}
          disabled={disabled}
          onSelect={() => onToggle(person.login)}
        >
          <span className="flex items-center gap-2">
            <Avatar src={person.avatar} name={person.login} size={18} />
            {person.login}
          </span>
        </Option>
      ))}
    </Picker>
  );
}
