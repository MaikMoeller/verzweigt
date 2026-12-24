import { useSuspenseQuery } from "@tanstack/react-query";
import { isNotFound, Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import { type IssueRef, parseIssueRef, sameIssue, sameRepo } from "~/lib/issue-ref.ts";
import type { Dependencies, IssueSummary } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { appInfoQuery } from "~/queries/index.ts";
import { setDependency } from "~/server/fns/issue-state.ts";
import { errorCodeOf } from "~/server/forgejo/errors.ts";
import { IssueStateIcon } from "../IssueBits.tsx";
import { mutationErrorText } from "../mutation-error.ts";
import { Button } from "../ui/button.tsx";
import { SelectField, TextField } from "../ui/field.tsx";
import { Empty, Section, SectionError, SettingsPopover } from "./SidebarParts.tsx";
import { type IssueKey, useIssueAction } from "./use-issue-action.ts";

type Direction = "blockedBy" | "blocks";
type Change = { direction: Direction; other: IssueRef; add: boolean };

/**
 * Forgejo antwortet auch mit 404, wenn das Recht fehlt: Schreiben muss die Person im Repo des blockierten Issues
 * dürfen, für „blockiert“ also im anderen.
 */
const errorText = (error: unknown) =>
  isNotFound(error) || errorCodeOf(error) === "not_found" ? m.issue_dependency_not_found() : mutationErrorText(error);

/** Was dieses Issue blockiert und was es selbst blockiert; mit Schreibrecht lassen sich beide ändern */
export function DependenciesSection({
  issueKey,
  dependencies,
  canEdit,
}: {
  issueKey: IssueKey;
  dependencies: Dependencies;
  canEdit: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const section = useRef<HTMLDivElement>(null);
  const change = useIssueAction(issueKey, ({ direction, other, add }: Change) => {
    const [issue, blocker] = direction === "blockedBy" ? [issueKey, other] : [other, issueKey];
    return setDependency({ data: { ...issue, blocker, add } });
  });
  const list = (direction: Direction, title: string) => (
    <DependencyList
      title={title}
      home={issueKey}
      issues={dependencies[direction]}
      disabled={change.isPending}
      onRemove={
        canEdit
          ? (other) =>
              change.mutate(
                { direction, other, add: false },
                // Der Knopf ist mit dem Eintrag weg; der Fokus geht zum Zahnrad
                { onSuccess: () => section.current?.querySelector("button")?.focus() },
              )
          : undefined
      }
    />
  );
  const none = dependencies.blockedBy.length + dependencies.blocks.length + dependencies.hidden === 0;
  const error = change.error ? errorText(change.error) : null;
  return (
    <div ref={section}>
      <Section
        title={m.issue_sidebar_dependencies()}
        picker={
          canEdit ? (
            <SettingsPopover
              label={m.issue_dependency_add()}
              open={adding}
              onOpenChange={(open) => {
                change.reset();
                setAdding(open);
              }}
              className="p-3"
            >
              <DependencyForm
                home={issueKey}
                dependencies={dependencies}
                disabled={change.isPending}
                error={error}
                onAdd={(direction, other) =>
                  change.mutate({ direction, other, add: true }, { onSuccess: () => setAdding(false) })
                }
              />
            </SettingsPopover>
          ) : null
        }
      >
        {none ? <Empty>{m.issue_sidebar_no_dependencies()}</Empty> : null}
        {list("blockedBy", m.issue_blocked_by())}
        {list("blocks", m.issue_blocks())}
        {dependencies.hidden > 0 ? <Empty>{m.issue_dependencies_hidden({ count: dependencies.hidden })}</Empty> : null}
        {error && !(adding && canEdit) ? <SectionError>{error}</SectionError> : null}
      </Section>
    </div>
  );
}

const refText = (issue: IssueRef, home: IssueRef) =>
  sameRepo(issue, home) ? `#${issue.number}` : `${issue.owner}/${issue.repo}#${issue.number}`;

function DependencyList({
  title,
  home,
  issues,
  disabled,
  onRemove,
}: {
  title: string;
  home: IssueRef;
  issues: IssueSummary[];
  disabled: boolean;
  onRemove?: (issue: IssueRef) => void;
}) {
  if (issues.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <h4 className="text-xs text-muted-foreground">{title}</h4>
      <ul aria-label={title} className="flex flex-col gap-1.5">
        {issues.map((issue) => {
          const ref = refText(issue, home);
          return (
            <li key={`${issue.owner}/${issue.repo}#${issue.number}`} className="flex items-start gap-2">
              <IssueStateIcon item={issue} className="mt-0.5" />
              <Link
                to={issue.isPull ? "/$owner/$repo/pulls/$number" : "/$owner/$repo/issues/$number"}
                params={{ owner: issue.owner, repo: issue.repo, number: String(issue.number) }}
                className="min-w-0 flex-1 break-words hover:underline"
              >
                {issue.title} <span className="text-muted-foreground">{ref}</span>
              </Link>
              {onRemove ? (
                <button
                  type="button"
                  aria-label={m.issue_dependency_remove({ ref })}
                  title={m.issue_dependency_remove({ ref })}
                  aria-disabled={disabled}
                  onClick={() =>
                    disabled ? undefined : onRemove({ owner: issue.owner, repo: issue.repo, number: issue.number })
                  }
                  className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground aria-disabled:opacity-50"
                >
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Warum sich diese Abhängigkeit nicht hinzufügen lässt; Forgejo antwortet auf die beiden letzten Fälle mit 500 */
function refusal(other: IssueRef | null, home: IssueRef, { blockedBy, blocks }: Dependencies): string | null {
  if (!other) return m.issue_dependency_invalid();
  if (sameIssue(other, home)) return m.issue_dependency_self();
  if ([...blockedBy, ...blocks].some((issue) => sameIssue(issue, other))) return m.issue_dependency_exists();
  return null;
}

function DependencyForm({
  home,
  dependencies,
  disabled,
  error,
  onAdd,
}: {
  home: IssueRef;
  dependencies: Dependencies;
  disabled: boolean;
  error: string | null;
  onAdd: (direction: Direction, other: IssueRef) => void;
}) {
  const { data: app } = useSuspenseQuery(appInfoQuery());
  const [direction, setDirection] = useState<Direction>("blockedBy");
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const other = parseIssueRef(text, home, [window.location.origin, app.forgejoUrl]);
    const reason = refusal(other, home, dependencies);
    setProblem(reason);
    if (other && !reason && !disabled) onAdd(direction, other);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 text-sm">
      <SelectField
        label={m.issue_dependency_direction()}
        value={direction}
        onChange={(event) => setDirection(event.target.value === "blocks" ? "blocks" : "blockedBy")}
      >
        <option value="blockedBy">{m.issue_blocked_by()}</option>
        <option value="blocks">{m.issue_blocks()}</option>
      </SelectField>
      <TextField
        label={m.issue_dependency_ref()}
        hint={m.issue_dependency_ref_hint()}
        placeholder="#12"
        autoComplete="off"
        value={text}
        error={problem ?? error}
        onChange={(event) => {
          setText(event.target.value);
          setProblem(null);
        }}
      />
      <Button type="submit" size="sm" className="self-end" disabled={!text.trim() || disabled}>
        {m.issue_dependency_add_submit()}
      </Button>
    </form>
  );
}
