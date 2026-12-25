import { AppWindow } from "lucide-react";
import { type FormEvent, useState } from "react";
import { accountKey, type CreatedOAuthApp, type OAuthApp, parseRedirectUris } from "~/lib/account.ts";
import { oauthAppSchema } from "~/lib/schemas/account-keys.ts";
import { m } from "~/paraglide/messages.js";
import { addOAuthApp, removeOAuthApp } from "~/server/fns/account-keys.ts";
import { CopyButton } from "../CloneButton.tsx";
import { EmptyState } from "../EmptyState.tsx";
import { useDraftGuard } from "../issue/use-draft-guard.ts";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { CheckboxField, TextAreaField, TextField } from "../ui/field.tsx";
import { ConfirmButton, FormFooter, SettingsPanel } from "./SettingsPanel.tsx";
import { useScopedAction } from "./use-settings-action.ts";

const KEYS = [accountKey("applications")] as const;

/**
 * OAuth2-Anwendungen, mit denen andere Programme sich über Forgejo anmelden. Bearbeiten fehlt bewusst: PATCH erzeugt
 * jedes Mal ein neues Secret (UpdateOauth2Application in routers/api/v1/user/app.go), das Forgejo-UI nicht.
 */
export function OAuthApps({ apps }: { apps: OAuthApp[] }) {
  const [created, setCreated] = useState<CreatedOAuthApp | null>(null);
  const remove = useScopedAction(KEYS, (id: number) => removeOAuthApp({ data: { id } }));
  return (
    <SettingsPanel title={m.oauth_apps()} description={m.oauth_apps_text()}>
      {created ? <CreatedBox app={created} onDismiss={() => setCreated(null)} /> : null}
      {apps.length === 0 ? (
        <EmptyState icon={<AppWindow />} title={m.oauth_apps_empty()} />
      ) : (
        <ul aria-label={m.oauth_apps()} className="divide-y divide-border">
          {apps.map((app) => (
            <li key={app.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-medium">{app.name}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {m.oauth_client_id()} <code className="font-code">{app.clientId}</code>
                </span>
                <span className="truncate text-xs text-muted-foreground">{app.redirectUris.join(", ")}</span>
              </span>
              <Badge>{app.confidential ? m.oauth_confidential() : m.oauth_public()}</Badge>
              <ConfirmButton
                title={m.oauth_remove_title({ name: app.name })}
                text={m.oauth_remove_text()}
                confirmLabel={m.settings_delete()}
                aria-label={m.settings_delete_named({ name: app.name })}
                disabled={remove.mutation.isPending}
                onConfirm={() => remove.mutation.mutate(app.id)}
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
      <AddOAuthApp onCreated={setCreated} />
    </SettingsPanel>
  );
}

/** Client-ID und Secret direkt nach dem Anlegen; das Secret liegt nur in diesem Zustand und ist nach dem Schließen weg */
function CreatedBox({ app, onDismiss }: { app: CreatedOAuthApp; onDismiss: () => void }) {
  return (
    <div role="status" className="flex flex-col gap-3 border-b border-border bg-muted/50 p-4">
      <p className="font-medium">{m.oauth_created({ name: app.name })}</p>
      <p className="text-muted-foreground">{m.oauth_created_text()}</p>
      {(
        [
          [m.oauth_client_id(), app.clientId],
          [m.oauth_client_secret(), app.clientSecret],
        ] as const
      ).map(([label, value]) => (
        <div key={label} className="flex flex-wrap items-center gap-2">
          <span className="w-28 shrink-0 text-muted-foreground">{label}</span>
          <code className="min-w-0 flex-1 rounded-md border border-border bg-surface px-2 py-1 font-code text-xs break-all">
            {value}
          </code>
          <CopyButton text={() => value} label={m.oauth_copy_named({ name: label })} />
        </div>
      ))}
      <div>
        <Button variant="outline" size="sm" onClick={onDismiss}>
          {m.oauth_created_done()}
        </Button>
      </div>
    </div>
  );
}

function AddOAuthApp({ onCreated }: { onCreated: (app: CreatedOAuthApp) => void }) {
  const [name, setName] = useState("");
  const [uris, setUris] = useState("");
  const [confidential, setConfidential] = useState(true);
  const guard = useDraftGuard(name.trim() !== "" || uris.trim() !== "");
  const add = useScopedAction(
    KEYS,
    (input: { name: string; redirectUris: string[]; confidential: boolean }) => addOAuthApp({ data: input }),
    (app) => {
      guard.release();
      setName("");
      setUris("");
      setConfidential(true);
      onCreated(app);
    },
  );
  const redirectUris = parseRedirectUris(uris);
  const parsed = oauthAppSchema.safeParse({ name, redirectUris, confidential });
  const invalidUri = redirectUris.length > 0 && !oauthAppSchema.shape.redirectUris.safeParse(redirectUris).success;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (parsed.success && !add.mutation.isPending) add.mutation.mutate(parsed.data);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 border-t border-border p-4">
      <h4 className="font-medium">{m.oauth_add()}</h4>
      <TextField
        label={m.oauth_name()}
        className="max-w-sm"
        value={name}
        maxLength={255}
        autoComplete="off"
        onChange={(event) => setName(event.target.value)}
      />
      <TextAreaField
        label={m.oauth_redirect_uris()}
        hint={m.oauth_redirect_uris_hint()}
        error={invalidUri ? m.oauth_redirect_uris_invalid() : null}
        value={uris}
        rows={3}
        spellCheck={false}
        className="[&_textarea]:font-code [&_textarea]:text-xs"
        onChange={(event) => setUris(event.target.value)}
      />
      <CheckboxField
        label={m.oauth_confidential()}
        hint={m.oauth_confidential_hint()}
        checked={confidential}
        onChange={(event) => setConfidential(event.target.checked)}
      />
      <FormFooter error={add.error}>
        <Button type="submit" size="sm" disabled={!parsed.success || add.mutation.isPending}>
          {m.oauth_add_action()}
        </Button>
      </FormFooter>
    </form>
  );
}
