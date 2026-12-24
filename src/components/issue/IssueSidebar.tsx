import type { ReactNode } from "react";
import { mutationErrorText } from "~/components/mutation-error.ts";
import type { Dependencies, IssuePage } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { editIssue, setLabels } from "~/server/fns/issue-actions.ts";
import { LabelBadge } from "../IssueBits.tsx";
import { AssigneesSection } from "./AssigneesSection.tsx";
import { DependenciesSection } from "./DependenciesSection.tsx";
import { DueDateSection } from "./DueDateSection.tsx";
import { ManageSection } from "./ManageSection.tsx";
import { Empty, Option, Picker, Section } from "./SidebarParts.tsx";
import { useIssueAction } from "./use-issue-action.ts";

const hasDependencies = ({ blockedBy, blocks, hidden }: Dependencies) => blockedBy.length + blocks.length + hidden > 0;

/** Labels, Meilenstein, Zuständige, Frist und Abhängigkeiten; mit Schreibrecht lassen sie sich setzen, das Issue sperren und anpinnen */
export function IssueSidebar({
  owner,
  repo,
  page,
  top,
}: {
  owner: string;
  repo: string;
  page: IssuePage;
  /** Abschnitte davor, etwa die Reviews eines Pull Requests */
  top?: ReactNode;
}) {
  const { issue, canTriage } = page;
  const key = { owner, repo, number: issue.number };
  const labels = useIssueAction(key, (ids: number[]) => setLabels({ data: { ...key, labels: ids } }));
  const milestone = useIssueAction(key, (id: number) => editIssue({ data: { ...key, milestone: id } }));
  const selected = new Set(issue.labels.map((label) => label.id));
  const toggleLabel = (id: number) =>
    labels.mutate(selected.has(id) ? [...selected].filter((other) => other !== id) : [...selected, id]);
  const error = labels.error ?? milestone.error;
  return (
    <aside className="flex flex-col gap-5 text-sm lg:w-64 lg:shrink-0">
      {top}
      <Section
        title={m.issue_sidebar_labels()}
        picker={
          canTriage ? (
            <Picker label={m.issue_sidebar_labels_edit()}>
              {page.labels.length === 0 ? <Empty>{m.issue_sidebar_no_repo_labels()}</Empty> : null}
              {page.labels.map((label) => (
                <Option
                  key={label.id}
                  checked={selected.has(label.id)}
                  disabled={labels.isPending}
                  onSelect={() => toggleLabel(label.id)}
                >
                  <LabelBadge label={label} />
                </Option>
              ))}
            </Picker>
          ) : null
        }
      >
        {issue.labels.length ? (
          <div className="flex flex-wrap gap-1.5">
            {issue.labels.map((label) => (
              <LabelBadge key={label.id} label={label} />
            ))}
          </div>
        ) : (
          <Empty>{m.issue_sidebar_no_labels()}</Empty>
        )}
      </Section>
      <Section
        title={m.issue_sidebar_milestone()}
        picker={
          canTriage ? (
            <Picker label={m.issue_sidebar_milestone_edit()}>
              {page.milestones.length === 0 ? <Empty>{m.issue_sidebar_no_repo_milestones()}</Empty> : null}
              {page.milestones.map((item) => {
                const checked = issue.milestone?.id === item.id;
                return (
                  <Option
                    key={item.id}
                    checked={checked}
                    disabled={milestone.isPending}
                    onSelect={() => milestone.mutate(checked ? 0 : item.id)}
                  >
                    {item.title}
                  </Option>
                );
              })}
            </Picker>
          ) : null
        }
      >
        {issue.milestone ? <span>{issue.milestone.title}</span> : <Empty>{m.issue_sidebar_no_milestone()}</Empty>}
      </Section>
      <AssigneesSection issueKey={key} assignees={issue.assignees} canEdit={canTriage} />
      <DueDateSection issueKey={key} dueOn={issue.dueOn} open={issue.state === "open"} canEdit={canTriage} />
      {page.dependencies && (canTriage || hasDependencies(page.dependencies)) ? (
        <DependenciesSection issueKey={key} dependencies={page.dependencies} canEdit={canTriage} />
      ) : null}
      {canTriage ? <ManageSection issueKey={key} issue={issue} canPin={page.canPin} /> : null}
      {error ? (
        <p role="alert" className="text-deleted-foreground">
          {mutationErrorText(error)}
        </p>
      ) : null}
    </aside>
  );
}
