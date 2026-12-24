import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { MERGE_STYLE_OPTION, mergeProblem } from "~/lib/repo-settings.ts";
import { repoOptionsSchema } from "~/lib/schemas/settings.ts";
import { type RepoSettings, UPDATE_STYLES } from "~/lib/settings-types.ts";
import { MERGE_STYLES, type MergeStyle } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { refsQuery } from "~/queries/index.ts";
import { CheckboxField, SelectField, TextAreaField, TextField } from "../ui/field.tsx";
import { FormSection } from "./SettingsPanel.tsx";
import { useOptionsForm } from "./use-options-form.ts";

/** Formulare der allgemeinen Einstellungen, eins je Abschnitt; jedes speichert nur seine geänderten Felder */

type Props = { settings: RepoSettings };

const repoKey = (settings: RepoSettings) => ({ owner: settings.owner, repo: settings.name });

export function AboutForm({ settings }: Props) {
  const form = useOptionsForm(repoKey(settings), settings.options, [
    "description",
    "website",
    "private",
    "template",
  ] as const);
  const [invalid, setInvalid] = useState(false);
  const submit = () => {
    const parsed = repoOptionsSchema.safeParse(form.changed);
    setInvalid(!parsed.success);
    if (parsed.success) form.mutation.mutate(parsed.data);
  };
  return (
    <FormSection
      title={m.settings_about()}
      onSubmit={submit}
      dirty={form.dirty}
      pending={form.mutation.isPending}
      error={form.error}
      done={form.done}
    >
      <TextAreaField
        label={m.settings_description()}
        value={form.draft.description}
        maxLength={2048}
        onChange={(event) => form.set("description", event.target.value)}
      />
      <TextField
        label={m.settings_website()}
        type="url"
        inputMode="url"
        value={form.draft.website}
        maxLength={1024}
        error={invalid ? m.settings_website_invalid() : null}
        onChange={(event) => form.set("website", event.target.value.trim())}
      />
      <CheckboxField
        label={m.settings_private()}
        hint={m.settings_private_hint()}
        checked={form.draft.private}
        onChange={(event) => form.set("private", event.target.checked)}
      />
      <CheckboxField
        label={m.settings_template()}
        hint={m.settings_template_hint()}
        checked={form.draft.template}
        onChange={(event) => form.set("template", event.target.checked)}
      />
    </FormSection>
  );
}

const UNIT_FIELDS = [
  ["hasIssues", m.settings_unit_issues],
  ["hasPulls", m.settings_unit_pulls],
  ["hasWiki", m.settings_unit_wiki],
  ["hasReleases", m.settings_unit_releases],
  ["hasProjects", m.settings_unit_projects],
  ["hasPackages", m.settings_unit_packages],
  ["hasActions", m.settings_unit_actions],
] as const;

export function FeaturesForm({ settings }: Props) {
  const form = useOptionsForm(
    repoKey(settings),
    settings.options,
    UNIT_FIELDS.map(([field]) => field),
  );
  // Ein externer Tracker oder ein externes Wiki gingen beim Umschalten verloren (updateRepoUnits); das bleibt Forgejo
  const external = { hasIssues: settings.externalTracker, hasWiki: settings.externalWiki } as Record<string, boolean>;
  return (
    <FormSection
      title={m.settings_features()}
      description={m.settings_features_text()}
      onSubmit={() => form.mutation.mutate(form.changed)}
      dirty={form.dirty}
      pending={form.mutation.isPending}
      error={form.error}
      done={form.done}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {UNIT_FIELDS.map(([field, label]) => (
          <CheckboxField
            key={field}
            label={label()}
            hint={external[field] ? m.settings_unit_external() : undefined}
            disabled={external[field]}
            checked={form.draft[field]}
            onChange={(event) => form.set(field, event.target.checked)}
          />
        ))}
      </div>
    </FormSection>
  );
}

const MERGE_LABEL: Record<MergeStyle, () => string> = {
  merge: m.merge_style_merge,
  rebase: m.merge_style_rebase,
  "rebase-merge": m.merge_style_rebase_merge,
  squash: m.merge_style_squash,
  "fast-forward-only": m.merge_style_fast_forward,
};

const PULL_FIELDS = [
  ...MERGE_STYLES.map((style) => MERGE_STYLE_OPTION[style]),
  "defaultMergeStyle",
  "allowRebaseUpdate",
  "defaultUpdateStyle",
  "defaultDeleteBranchAfterMerge",
  "defaultAllowMaintainerEdit",
  "ignoreWhitespaceConflicts",
] as const;

export function PullRequestForm({ settings }: Props) {
  const form = useOptionsForm(repoKey(settings), settings.options, PULL_FIELDS);
  const problem = mergeProblem(form.draft);
  const problemText =
    problem === "none_allowed"
      ? m.settings_merge_none_allowed()
      : problem === "default_not_allowed"
        ? m.settings_merge_default_not_allowed()
        : null;
  return (
    <FormSection
      title={m.settings_pulls()}
      onSubmit={() => (problem ? undefined : form.mutation.mutate(form.changed))}
      dirty={form.dirty}
      pending={form.mutation.isPending}
      error={(form.dirty ? problemText : null) ?? form.error}
      done={form.done}
    >
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-medium">{m.settings_merge_styles()}</legend>
        {MERGE_STYLES.map((style) => (
          <CheckboxField
            key={style}
            label={MERGE_LABEL[style]()}
            checked={form.draft[MERGE_STYLE_OPTION[style]]}
            onChange={(event) => form.set(MERGE_STYLE_OPTION[style], event.target.checked)}
          />
        ))}
      </fieldset>
      <SelectField
        label={m.settings_merge_default()}
        className="max-w-xs"
        value={form.draft.defaultMergeStyle}
        onChange={(event) => form.set("defaultMergeStyle", event.target.value as MergeStyle)}
      >
        {MERGE_STYLES.map((style) => (
          <option key={style} value={style}>
            {MERGE_LABEL[style]()}
          </option>
        ))}
      </SelectField>
      <CheckboxField
        label={m.settings_rebase_update()}
        hint={m.settings_rebase_update_hint()}
        checked={form.draft.allowRebaseUpdate}
        onChange={(event) => form.set("allowRebaseUpdate", event.target.checked)}
      />
      <SelectField
        label={m.settings_update_default()}
        className="max-w-xs"
        value={form.draft.defaultUpdateStyle}
        onChange={(event) => form.set("defaultUpdateStyle", event.target.value as (typeof UPDATE_STYLES)[number])}
      >
        <option value={UPDATE_STYLES[0]}>{m.settings_update_merge()}</option>
        <option value={UPDATE_STYLES[1]}>{m.settings_update_rebase()}</option>
      </SelectField>
      <CheckboxField
        label={m.settings_delete_branch()}
        checked={form.draft.defaultDeleteBranchAfterMerge}
        onChange={(event) => form.set("defaultDeleteBranchAfterMerge", event.target.checked)}
      />
      <CheckboxField
        label={m.settings_maintainer_edit()}
        hint={m.settings_maintainer_edit_hint()}
        checked={form.draft.defaultAllowMaintainerEdit}
        onChange={(event) => form.set("defaultAllowMaintainerEdit", event.target.checked)}
      />
      <CheckboxField
        label={m.settings_ignore_whitespace()}
        checked={form.draft.ignoreWhitespaceConflicts}
        onChange={(event) => form.set("ignoreWhitespaceConflicts", event.target.checked)}
      />
    </FormSection>
  );
}

/** Branches für die Auswahl aus derselben Abfrage wie die Branch-Auswahl im Code */
export function DefaultBranchForm({ settings }: Props) {
  const { data: refs } = useSuspenseQuery(refsQuery(repoKey(settings)));
  const form = useOptionsForm(repoKey(settings), settings.options, ["defaultBranch"] as const);
  const branches = refs.branches.includes(form.draft.defaultBranch)
    ? refs.branches
    : [form.draft.defaultBranch, ...refs.branches];
  return (
    <FormSection
      title={m.settings_default_branch()}
      description={m.settings_default_branch_text()}
      onSubmit={() => form.mutation.mutate(form.changed)}
      dirty={form.dirty}
      pending={form.mutation.isPending}
      error={form.error}
      done={form.done}
    >
      <SelectField
        label={m.settings_branch()}
        className="max-w-xs"
        value={form.draft.defaultBranch}
        onChange={(event) => form.set("defaultBranch", event.target.value)}
      >
        {branches.map((branch) => (
          <option key={branch} value={branch}>
            {branch}
          </option>
        ))}
      </SelectField>
    </FormSection>
  );
}
