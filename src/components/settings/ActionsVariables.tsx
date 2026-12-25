import { Braces } from "lucide-react";
import { type FormEvent, useState } from "react";
import { type ActionsScope, type ActionVariable, actionsNameProblem } from "~/lib/actions-settings.ts";
import { variableSchema } from "~/lib/schemas/actions.ts";
import { m } from "~/paraglide/messages.js";
import { removeVariable, saveVariable } from "~/server/fns/actions-settings.ts";
import { EmptyState } from "../EmptyState.tsx";
import { useDraftGuard } from "../issue/use-draft-guard.ts";
import { Button } from "../ui/button.tsx";
import { TextAreaField, TextField } from "../ui/field.tsx";
import { NAME_PROBLEM_TEXT, useActionsAction } from "./actions-scope.ts";
import { ConfirmButton, FormFooter, SettingsPanel } from "./SettingsPanel.tsx";

/** Variablen: Name und Wert, in Workflows als ${{ vars.NAME }}; anlegen und bearbeiten in der Zeile wie Branch-Regeln */
export function ActionsVariables({ scope, variables }: { scope: ActionsScope; variables: ActionVariable[] }) {
  // "" legt eine neue an, sonst der Name der Variable, die gerade bearbeitet wird
  const [editing, setEditing] = useState<string | null>(null);
  const remove = useActionsAction(scope, (name: string) => removeVariable({ data: { scope, name } }));
  const adding = editing === "";
  return (
    <SettingsPanel
      title={m.actions_variables()}
      description={m.actions_variables_text()}
      actions={
        adding ? null : (
          <Button size="sm" onClick={() => setEditing("")}>
            {m.actions_variable_add()}
          </Button>
        )
      }
    >
      {adding ? (
        <div className="border-b border-border">
          <VariableForm scope={scope} variable={null} onClose={() => setEditing(null)} />
        </div>
      ) : null}
      {variables.length === 0 && !adding ? (
        <EmptyState icon={<Braces />} title={m.actions_variables_empty()} />
      ) : (
        <ul aria-label={m.actions_variables()} className="divide-y divide-border">
          {variables.map((variable) =>
            editing === variable.name ? (
              <li key={variable.name}>
                <VariableForm scope={scope} variable={variable} onClose={() => setEditing(null)} />
              </li>
            ) : (
              <li key={variable.name} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <code className="truncate font-code font-medium">{variable.name}</code>
                  <code className="truncate font-code text-xs text-muted-foreground">{variable.value}</code>
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={m.settings_edit_named({ name: variable.name })}
                  onClick={() => setEditing(variable.name)}
                >
                  {m.settings_edit()}
                </Button>
                <ConfirmButton
                  title={m.actions_variable_remove_title({ name: variable.name })}
                  text={m.actions_variable_remove_text()}
                  confirmLabel={m.settings_delete()}
                  aria-label={m.settings_delete_named({ name: variable.name })}
                  disabled={remove.mutation.isPending}
                  onConfirm={() => remove.mutation.mutate(variable.name)}
                >
                  {m.settings_delete()}
                </ConfirmButton>
              </li>
            ),
          )}
        </ul>
      )}
      {remove.error ? (
        <p role="alert" className="border-t border-border px-4 py-2.5 text-deleted-foreground">
          {remove.error}
        </p>
      ) : null}
    </SettingsPanel>
  );
}

function VariableForm({
  scope,
  variable,
  onClose,
}: {
  scope: ActionsScope;
  /** null legt eine neue an */
  variable: ActionVariable | null;
  onClose: () => void;
}) {
  const [name, setName] = useState(variable?.name ?? "");
  const [value, setValue] = useState(variable?.value ?? "");
  const dirty = name !== (variable?.name ?? "") || value !== (variable?.value ?? "");
  const guard = useDraftGuard(dirty);
  const save = useActionsAction(
    scope,
    (input: { name: string; value: string }) => saveVariable({ data: { scope, ...input, previous: variable?.name } }),
    () => {
      guard.release();
      onClose();
    },
  );
  const parsed = variableSchema.safeParse({ name, value });
  const problem = name.trim() === "" ? null : actionsNameProblem(name.trim(), "variable");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (parsed.success && dirty && !save.mutation.isPending) save.mutation.mutate(parsed.data);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 p-4">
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
        label={m.actions_variable_value()}
        value={value}
        spellCheck={false}
        className="[&_textarea]:font-code [&_textarea]:text-xs"
        onChange={(event) => setValue(event.target.value)}
      />
      <FormFooter error={save.error}>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          {m.settings_cancel()}
        </Button>
        <Button type="submit" size="sm" disabled={!parsed.success || !dirty || save.mutation.isPending}>
          {variable ? m.settings_save() : m.actions_variable_add_action()}
        </Button>
      </FormFooter>
    </form>
  );
}
