import { KeyRound } from "lucide-react";
import { accountKey, type SshKey } from "~/lib/account.ts";
import { m } from "~/paraglide/messages.js";
import { removeSshKey } from "~/server/fns/account-keys.ts";
import { EmptyState } from "../EmptyState.tsx";
import { OpenInForgejo } from "../OpenInForgejo.tsx";
import { RelativeTime } from "../RelativeTime.tsx";
import { ConfirmButton, SettingsPanel } from "./SettingsPanel.tsx";
import { useScopedAction } from "./use-settings-action.ts";

const KEYS = [accountKey("keys")] as const;

/** SSH-Schlüssel des Kontos: Zugriff per Git auf alle Repos, auf die die Person Zugriff hat */
export function SshKeys({ keys }: { keys: SshKey[] }) {
  const remove = useScopedAction(KEYS, (id: number) => removeSshKey({ data: { id } }));
  return (
    <SettingsPanel title={m.ssh_keys()} description={m.ssh_keys_text()}>
      {keys.length === 0 ? (
        <EmptyState icon={<KeyRound />} title={m.ssh_keys_empty()} />
      ) : (
        <ul aria-label={m.ssh_keys()} className="divide-y divide-border">
          {keys.map((key) => (
            <li key={key.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-medium">{key.title}</span>
                <code className="truncate font-code text-xs text-muted-foreground">{key.fingerprint}</code>
                <span className="text-xs text-muted-foreground">
                  {m.settings_key_added()} <RelativeTime iso={key.createdAt} />
                </span>
              </span>
              <ConfirmButton
                title={m.settings_key_remove_title({ title: key.title })}
                text={m.ssh_key_remove_text()}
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
      <AddSshKey />
    </SettingsPanel>
  );
}

/**
 * Neue Schlüssel nimmt die API ab Forgejo 17.0.5 mit keinem Token an: `POST /user/keys` antwortet mit einem Token immer 401
 * („auth method not allowed“), und Verzweigt hat nur das Token der Anmeldung.
 */
function AddSshKey() {
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-border p-4">
      <p className="min-w-0 flex-1 text-muted-foreground">{m.ssh_key_add_text()}</p>
      <OpenInForgejo page={{ kind: "user-settings", section: "keys" }} label={m.ssh_key_add()} />
    </div>
  );
}
