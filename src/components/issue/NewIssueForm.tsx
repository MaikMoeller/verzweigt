import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useId, useRef, useState } from "react";
import { fieldProblem, fieldValue, type IssueTemplate, initialValues, toMarkdown } from "~/lib/issue-templates.ts";
import { m } from "~/paraglide/messages.js";
import { createIssue } from "~/server/fns/issue-actions.ts";
import { LabelBadge } from "../IssueBits.tsx";
import { MarkdownEditor } from "../MarkdownEditor.tsx";
import { mutationErrorText } from "../mutation-error.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { TemplateFields } from "./TemplateFields.tsx";
import { useDraftGuard } from "./use-draft-guard.ts";
import { invalidateIssueLists } from "./use-issue-action.ts";

const BLANK_TEMPLATE: IssueTemplate = { title: "", content: "", fields: [], ref: "", labels: [], mayLabel: false };

/** Neues Issue: Titel und Text, mit einer Formular-Vorlage deren Felder statt des Textes */
export function NewIssueForm({
  owner,
  repo,
  template = BLANK_TEMPLATE,
}: {
  owner: string;
  repo: string;
  template?: IssueTemplate;
}) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const titleId = useId();
  const form = useRef<HTMLFormElement>(null);
  const [title, setTitle] = useState(template.title);
  const [body, setBody] = useState(template.content);
  const [values, setValues] = useState(() => initialValues(template.fields));
  const [touched, setTouched] = useState(false);
  const [checked, setChecked] = useState(false);
  const isForm = template.fields.length > 0;
  const guard = useDraftGuard(touched || title !== template.title || body !== template.content);
  const create = useMutation({
    mutationFn: () =>
      createIssue({
        data: {
          owner,
          repo,
          title,
          body: isForm ? toMarkdown(template.fields, values) : body,
          labels: template.labels.map((label) => label.id),
          ref: template.ref || undefined,
        },
      }),
    onSuccess: async ({ number }) => {
      guard.release();
      await invalidateIssueLists(client, owner, repo);
      return navigate({ to: "/$owner/$repo/issues/$number", params: { owner, repo, number: String(number) } });
    },
  });
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!title.trim() || create.isPending) return;
    setChecked(true);
    if (template.fields.every((field) => fieldProblem(field, fieldValue(values, field.id)) === null)) create.mutate();
    else requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  };
  return (
    <form ref={form} onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={titleId} className="font-medium">
          {m.issue_title_label()}
        </label>
        <Input
          id={titleId}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
          maxLength={255}
          autoFocus
        />
      </div>
      {isForm ? (
        <TemplateFields
          fields={template.fields}
          values={values}
          checked={checked}
          onChange={(id, value) => {
            setTouched(true);
            setValues((current) => ({ ...current, [id]: value }));
          }}
        />
      ) : (
        <MarkdownEditor
          owner={owner}
          repo={repo}
          value={body}
          onChange={setBody}
          label={m.issue_body_label()}
          placeholder={m.issue_body_placeholder()}
          onSubmitShortcut={submit}
        />
      )}
      {template.mayLabel && template.labels.length > 0 ? (
        <p className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
          {m.issue_sidebar_labels()}:
          {template.labels.map((label) => (
            <LabelBadge key={label.id} label={label} />
          ))}
        </p>
      ) : null}
      {create.isError ? (
        <p role="alert" className="text-deleted-foreground">
          {mutationErrorText(create.error)}
        </p>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" disabled={!title.trim() || create.isPending}>
          {m.issue_create()}
        </Button>
      </div>
    </form>
  );
}
