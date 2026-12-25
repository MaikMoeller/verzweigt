import { KeyRound } from "lucide-react";
import { type FormEvent, useState } from "react";
import { deployKeySchema } from "~/lib/schemas/access.ts";
import type { DeployKey } from "~/lib/settings-types.ts";
import { m } from "~/paraglide/messages.js";
import { addDeployKey, deleteDeployKey } from "~/server/fns/access-actions.ts";
import { EmptyState } from "../EmptyState.tsx";
import { useDraftGuard } from "../issue/use-draft-guard.ts";
import { RelativeTime } from "../RelativeTime.tsx";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { CheckboxField, TextAreaField, TextField } from "../ui/field.tsx";
import { ConfirmButton, FormFooter, SettingsPanel } from "./SettingsPanel.tsx";
import { useSettingsAction } from "./use-settings-action.ts";

type RepoKey = { owner: string; repo: string };

/** Deploy Keys: SSH-Schlüssel mit Zugriff nur auf dieses Repo, lesend oder auch schreibend */
export function DeployKeys({ repoKey, keys }: { repoKey: RepoKey; keys: DeployKey[] }) {
  const remove = useSettingsAction(repoKey, (id: number) => deleteDeployKey({ data: { ...repoKey, id } }));
  return (
    <SettingsPanel title={m.settings_keys()} description={m.settings_keys_text()}>
      {keys.length === 0 ? (
        <EmptyState icon={<KeyRound />} title={m.settings_keys_empty()} />
      ) : (
        <ul aria-label={m.settings_keys()} className="divide-y divide-border">
          {keys.map((key) => (
            <li key={key.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-medium">{key.title}</span>
                <code className="truncate font-code text-xs text-muted-foreground">{key.fingerprint}</code>
                <span className="text-xs text-muted-foreground">
                  {m.settings_key_added()} <RelativeTime iso={key.createdAt} />
                </span>
              </span>
              <Badge variant={key.readOnly ? "default" : "warning"}>
                {key.readOnly ? m.settings_key_read_only() : m.settings_key_read_write()}
              </Badge>
              <ConfirmButton
                title={m.settings_key_remove_title({ title: key.title })}
                text={m.settings_key_remove_text()}
                confirmLabel={m.settings_delete()}
                aria-label={m.settings_delete_named({ name: key.title })}
                disabled={remove.mutation.isPending}
                onConfirm={() => remove.mutation.mutate(key.id)}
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
      <AddDeployKey repoKey={repoKey} />
    </SettingsPanel>
  );
}

function AddDeployKey({ repoKey }: { repoKey: RepoKey }) {
  const [title, setTitle] = useState("");
  const [key, setKey] = useState("");
  const [readOnly, setReadOnly] = useState(true);
  const guard = useDraftGuard(key.trim() !== "");
  const add = useSettingsAction(
    repoKey,
    (input: { title: string; key: string; readOnly: boolean }) => addDeployKey({ data: { ...repoKey, ...input } }),
    () => {
      guard.release();
      setTitle("");
      setKey("");
      setReadOnly(true);
    },
  );
  const parsed = deployKeySchema.safeParse({ title, key, readOnly });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (parsed.success && !add.mutation.isPending) add.mutation.mutate(parsed.data);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 border-t border-border p-4">
      <h4 className="font-medium">{m.settings_key_add()}</h4>
      <TextField
        label={m.settings_key_title()}
        className="max-w-sm"
        value={title}
        maxLength={255}
        autoComplete="off"
        onChange={(event) => setTitle(event.target.value)}
      />
      <TextAreaField
        label={m.settings_key()}
        hint={m.settings_key_hint()}
        value={key}
        spellCheck={false}
        className="[&_textarea]:font-code [&_textarea]:text-xs"
        onChange={(event) => setKey(event.target.value)}
      />
      <CheckboxField
        label={m.settings_key_read_only()}
        hint={m.settings_key_read_only_hint()}
        checked={readOnly}
        onChange={(event) => setReadOnly(event.target.checked)}
      />
      <FormFooter error={add.error}>
        <Button type="submit" size="sm" disabled={!parsed.success || add.mutation.isPending}>
          {m.settings_key_add_action()}
        </Button>
      </FormFooter>
    </form>
  );
}
