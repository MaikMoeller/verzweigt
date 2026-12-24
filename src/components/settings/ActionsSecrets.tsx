import { LockKeyhole } from "lucide-react";
import { type FormEvent, type RefObject, useRef, useState } from "react";
import { type ActionSecret, type ActionsScope, actionsNameProblem } from "~/lib/actions-settings.ts";
import { secretSchema } from "~/lib/schemas/actions.ts";
import { m } from "~/paraglide/messages.js";
import { removeSecret, setSecret } from "~/server/fns/actions-settings.ts";
import { EmptyState } from "../EmptyState.tsx";
import { useDraftGuard } from "../issue/use-draft-guard.ts";
import { RelativeTime } from "../RelativeTime.tsx";
import { Button } from "../ui/button.tsx";
import { TextAreaField, TextField } from "../ui/field.tsx";
import { NAME_PROBLEM_TEXT, useActionsAction } from "./actions-scope.ts";
import { ConfirmButton, FormFooter, SettingsPanel } from "./SettingsPanel.tsx";

/**
 * Secrets: nur die Namen, den Wert gibt Forgejo nie heraus. Derselbe Name ersetzt den Wert (CreateOrUpdateSecret);
 * „Ersetzen“ trägt den Namen ins Formular ein.
 */
export function ActionsSecrets({ scope, secrets }: { scope: ActionsScope; secrets: ActionSecret[] }) {
  const [name, setName] = useState("");
  const valueField = useRef<HTMLTextAreaElement>(null);
  const remove = useActionsAction(scope, (secret: string) => removeSecret({ data: { scope, name: secret } }));
  const replace = (secret: string) => {
    setName(secret);
    valueField.current?.focus();
  };
  return (
    <SettingsPanel title={m.actions_secrets()} description={m.actions_secrets_text()}>
      {secrets.length === 0 ? (
        <EmptyState icon={<LockKeyhole />} title={m.actions_secrets_empty()} />
      ) : (
        <ul aria-label={m.actions_secrets()} className="divide-y divide-border">
          {secrets.map((secret) => (
            <li key={secret.name} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <code className="truncate font-code font-medium">{secret.name}</code>
                {secret.createdAt ? (
                  <span className="text-xs text-muted-foreground">
                    {m.actions_secret_added()} <RelativeTime iso={secret.createdAt} />
                  </span>
                ) : null}
              </span>
              <Button
                variant="outline"
                size="sm"
                aria-label={m.actions_secret_replace_named({ name: secret.name })}
                onClick={() => replace(secret.name)}
              >
                {m.actions_secret_replace()}
              </Button>
              <ConfirmButton
                title={m.actions_secret_remove_title({ name: secret.name })}
                text={m.actions_secret_remove_text()}
                confirmLabel={m.settings_delete()}
                aria-label={m.settings_delete_named({ name: secret.name })}
                disabled={remove.mutation.isPending}
                onConfirm={() => remove.mutation.mutate(secret.name)}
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
      <SecretForm
        scope={scope}
        name={name}
        setName={setName}
        valueField={valueField}
        exists={secrets.some((secret) => secret.name === name.trim().toUpperCase())}
      />
    </SettingsPanel>
  );
}

function SecretForm({
  scope,
  name,
  setName,
  valueField,
  exists,
}: {
  scope: ActionsScope;
  name: string;
  setName: (name: string) => void;
  valueField: RefObject<HTMLTextAreaElement | null>;
  /** Der Name ist schon vergeben: Speichern ersetzt den Wert */
  exists: boolean;
}) {
  const [value, setValue] = useState("");
  const guard = useDraftGuard(value !== "");
  const save = useActionsAction(
    scope,
    (input: { name: string; value: string }) => setSecret({ data: { scope, ...input } }),
    () => {
      guard.release();
      setName("");
      setValue("");
    },
  );
  const parsed = secretSchema.safeParse({ name, value });
  const problem = name.trim() === "" ? null : actionsNameProblem(name.trim(), "secret");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (parsed.success && !save.mutation.isPending) save.mutation.mutate(parsed.data);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 border-t border-border p-4">
      <h4 className="font-medium">{m.actions_secret_add()}</h4>
      <TextField
        label={m.actions_name()}
        hint={m.actions_name_hint()}
        error={problem ? NAME_PROBLEM_TEXT[problem]() : null}
        className="max-w-sm [&_input]:font-code"
        value={name}
        maxLength={255}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => setName(event.target.value)}
      />
      <TextAreaField
        ref={valueField}
        label={m.actions_secret_value()}
        hint={m.actions_secret_value_hint()}
        value={value}
        autoComplete="off"
        spellCheck={false}
        className="[&_textarea]:font-code [&_textarea]:text-xs"
        onChange={(event) => setValue(event.target.value)}
      />
      <FormFooter error={save.error} done={save.done}>
        <Button type="submit" size="sm" disabled={!parsed.success || save.mutation.isPending}>
          {exists ? m.actions_secret_replace_action() : m.actions_secret_add_action()}
        </Button>
      </FormFooter>
    </form>
  );
}
