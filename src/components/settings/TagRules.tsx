import { Tag } from "lucide-react";
import { type FormEvent, useState } from "react";
import { parseList } from "~/lib/repo-settings.ts";
import { tagRuleSchema } from "~/lib/schemas/access.ts";
import type { TagRule } from "~/lib/settings-types.ts";
import { m } from "~/paraglide/messages.js";
import { createTagRule, deleteTagRule } from "~/server/fns/access-actions.ts";
import { EmptyState } from "../EmptyState.tsx";
import { Button } from "../ui/button.tsx";
import { TextField } from "../ui/field.tsx";
import { ConfirmButton, FormFooter, SettingsPanel } from "./SettingsPanel.tsx";
import { useSettingsAction } from "./use-settings-action.ts";

type RepoKey = { owner: string; repo: string };

/** Geschützte Tags: Muster und wer Tags dazu anlegen oder löschen darf */
export function TagRules({ repoKey, rules, isOrg }: { repoKey: RepoKey; rules: TagRule[]; isOrg: boolean }) {
  const remove = useSettingsAction(repoKey, (id: number) => deleteTagRule({ data: { ...repoKey, id } }));
  return (
    <SettingsPanel title={m.settings_tags()} description={m.settings_tags_text()}>
      {rules.length === 0 ? (
        <EmptyState icon={<Tag />} title={m.settings_tags_empty()} />
      ) : (
        <ul aria-label={m.settings_tags()} className="divide-y divide-border">
          {rules.map((rule) => (
            <li key={rule.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-code font-medium">{rule.pattern}</span>
                <span className="text-xs text-muted-foreground">
                  {m.settings_tag_allowed({ names: [...rule.users, ...rule.teams].join(", ") })}
                </span>
              </span>
              <ConfirmButton
                title={m.settings_rule_remove_title({ name: rule.pattern })}
                text={m.settings_tag_remove_text()}
                confirmLabel={m.settings_delete()}
                aria-label={m.settings_delete_named({ name: rule.pattern })}
                disabled={remove.mutation.isPending}
                onConfirm={() => remove.mutation.mutate(rule.id)}
              >
                {m.settings_delete()}
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
      {remove.error ? (
        <p role="alert" className="border-t border-border px-4 py-2.5 text-deleted-foreground">
          {remove.error}
        </p>
      ) : null}
      <AddTagRule repoKey={repoKey} isOrg={isOrg} />
    </SettingsPanel>
  );
}

function AddTagRule({ repoKey, isOrg }: { repoKey: RepoKey; isOrg: boolean }) {
  const [pattern, setPattern] = useState("");
  const [users, setUsers] = useState("");
  const [teams, setTeams] = useState("");
  const add = useSettingsAction(
    repoKey,
    (input: { pattern: string; users: string[]; teams: string[] }) => createTagRule({ data: { ...repoKey, ...input } }),
    () => {
      setPattern("");
      setUsers("");
      setTeams("");
    },
  );
  const parsed = tagRuleSchema.safeParse({ pattern, users: parseList(users), teams: isOrg ? parseList(teams) : [] });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (parsed.success && !add.mutation.isPending) add.mutation.mutate(parsed.data);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 border-t border-border p-4">
      <h4 className="font-medium">{m.settings_tag_add()}</h4>
      <TextField
        label={m.settings_tag_pattern()}
        hint={m.settings_tag_pattern_hint()}
        className="max-w-sm [&_input]:font-code"
        value={pattern}
        maxLength={255}
        autoComplete="off"
        onChange={(event) => setPattern(event.target.value)}
      />
      <TextField
        label={m.settings_tag_users()}
        hint={m.settings_users_hint()}
        className="max-w-md"
        value={users}
        autoComplete="off"
        onChange={(event) => setUsers(event.target.value)}
      />
      {isOrg ? (
        <TextField
          label={m.settings_tag_teams()}
          hint={m.settings_teams_hint()}
          className="max-w-md"
          value={teams}
          autoComplete="off"
          onChange={(event) => setTeams(event.target.value)}
        />
      ) : null}
      <FormFooter error={add.error}>
        <Button type="submit" size="sm" disabled={!parsed.success || add.mutation.isPending}>
          {m.settings_tag_add_action()}
        </Button>
      </FormFooter>
    </form>
  );
}
