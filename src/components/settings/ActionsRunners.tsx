import { useSuspenseQuery } from "@tanstack/react-query";
import { Server } from "lucide-react";
import { type FormEvent, useState } from "react";
import type { ActionRunner, ActionsScope, RegisteredRunner, RunnerStatus } from "~/lib/actions-settings.ts";
import { runnerSchema } from "~/lib/schemas/actions.ts";
import { m } from "~/paraglide/messages.js";
import { appInfoQuery } from "~/queries/index.ts";
import { addRunner, removeRunner } from "~/server/fns/actions-settings.ts";
import { EmptyState } from "../EmptyState.tsx";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { CheckboxField, TextField } from "../ui/field.tsx";
import { useActionsAction } from "./actions-scope.ts";
import { ConfirmButton, FormFooter, SettingsPanel } from "./SettingsPanel.tsx";

const STATUS_TEXT: Record<RunnerStatus, () => string> = {
  offline: m.actions_runner_offline,
  idle: m.actions_runner_idle,
  active: m.actions_runner_active,
};

/**
 * Runner: eigene und sichtbare (von Organisation oder Instanz). Registrieren und Löschen gehen über die API, Name,
 * Beschreibung und Labels ändern nur das Forgejo-UI (/settings/actions/runners/{id}/edit, routers/web/web.go).
 */
export function ActionsRunners({ scope, runners }: { scope: ActionsScope; runners: ActionRunner[] }) {
  const [adding, setAdding] = useState(false);
  const [registered, setRegistered] = useState<RegisteredRunner | null>(null);
  const remove = useActionsAction(scope, (id: number) => removeRunner({ data: { scope, id } }));
  return (
    <SettingsPanel
      title={m.actions_runners()}
      description={m.actions_runners_text()}
      actions={
        adding ? null : (
          <Button
            size="sm"
            onClick={() => {
              setRegistered(null);
              setAdding(true);
            }}
          >
            {m.actions_runner_add()}
          </Button>
        )
      }
    >
      {adding ? (
        <RunnerForm
          scope={scope}
          onClose={() => setAdding(false)}
          onRegistered={(runner) => {
            setAdding(false);
            setRegistered(runner);
          }}
        />
      ) : null}
      {registered ? <RegisteredBox runner={registered} /> : null}
      {runners.length === 0 ? (
        <EmptyState icon={<Server />} title={m.actions_runners_empty()} />
      ) : (
        <ul aria-label={m.actions_runners()} className="divide-y divide-border">
          {runners.map((runner) => (
            <li key={runner.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-medium">{runner.name}</span>
                  <Badge variant={runner.status === "offline" ? "default" : "accent"}>
                    {STATUS_TEXT[runner.status]()}
                  </Badge>
                  {runner.own ? null : <Badge>{m.actions_runner_shared()}</Badge>}
                  {runner.ephemeral ? <Badge>{m.actions_runner_ephemeral()}</Badge> : null}
                </span>
                {runner.description ? <span className="text-muted-foreground">{runner.description}</span> : null}
                <span className="flex flex-wrap gap-1.5 text-xs text-muted-foreground">
                  {runner.labels.map((label) => (
                    <code key={label} className="rounded bg-muted px-1.5 font-code">
                      {label}
                    </code>
                  ))}
                  {runner.version ? <span>{m.actions_runner_version({ version: runner.version })}</span> : null}
                </span>
              </span>
              {runner.own ? (
                <ConfirmButton
                  title={m.actions_runner_remove_title({ name: runner.name })}
                  text={m.actions_runner_remove_text()}
                  confirmLabel={m.settings_delete()}
                  aria-label={m.settings_delete_named({ name: runner.name })}
                  disabled={remove.mutation.isPending}
                  onConfirm={() => remove.mutation.mutate(runner.id)}
                >
                  {m.settings_delete()}
                </ConfirmButton>
              ) : null}
            </li>
          ))}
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

function RunnerForm({
  scope,
  onClose,
  onRegistered,
}: {
  scope: ActionsScope;
  onClose: () => void;
  onRegistered: (runner: RegisteredRunner) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [ephemeral, setEphemeral] = useState(false);
  const save = useActionsAction(
    scope,
    (input: { name: string; description: string; ephemeral: boolean }) => addRunner({ data: { scope, ...input } }),
    (runner) => onRegistered(runner),
  );
  const parsed = runnerSchema.safeParse({ name, description, ephemeral });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (parsed.success && !save.mutation.isPending) save.mutation.mutate(parsed.data);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 border-b border-border p-4">
      <TextField
        label={m.actions_runner_name()}
        className="max-w-sm"
        value={name}
        maxLength={255}
        autoComplete="off"
        onChange={(event) => setName(event.target.value)}
      />
      <TextField
        label={m.actions_runner_description()}
        className="max-w-md"
        value={description}
        maxLength={4096}
        onChange={(event) => setDescription(event.target.value)}
      />
      <CheckboxField
        label={m.actions_runner_ephemeral()}
        hint={m.actions_runner_ephemeral_hint()}
        checked={ephemeral}
        onChange={(event) => setEphemeral(event.target.checked)}
      />
      <FormFooter error={save.error}>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          {m.settings_cancel()}
        </Button>
        <Button type="submit" size="sm" disabled={!parsed.success || save.mutation.isPending}>
          {m.actions_runner_add_action()}
        </Button>
      </FormFooter>
    </form>
  );
}

/** UUID und Token nach dem Registrieren, als Ausschnitt der Konfiguration von forgejo-runner (server.connections) */
function RegisteredBox({ runner }: { runner: RegisteredRunner }) {
  const { data: app } = useSuspenseQuery(appInfoQuery());
  const config = `server:
  connections:
    forgejo:
      url: ${app.forgejoUrl}/
      uuid: ${runner.uuid}
      token: ${runner.token}`;
  return (
    <div role="status" className="flex flex-col gap-2 border-b border-border bg-muted/50 p-4">
      <p className="font-medium">{m.actions_runner_registered()}</p>
      <p className="text-muted-foreground">{m.actions_runner_registered_text()}</p>
      <pre className="rounded-md border border-border bg-surface p-3 font-code text-xs break-all whitespace-pre-wrap">
        {config}
      </pre>
    </div>
  );
}
