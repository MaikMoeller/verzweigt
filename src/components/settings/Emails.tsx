import { type FormEvent, useState } from "react";
import { type AccountEmail, accountKey } from "~/lib/account.ts";
import { emailSchema } from "~/lib/schemas/account.ts";
import { m } from "~/paraglide/messages.js";
import { removeEmail, saveEmail } from "~/server/fns/account.ts";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { TextField } from "../ui/field.tsx";
import { ConfirmButton, FormFooter, SettingsPanel } from "./SettingsPanel.tsx";
import { useScopedAction } from "./use-settings-action.ts";

const KEYS = [accountKey("emails")] as const;

/**
 * E-Mail-Adressen des Kontos. Die Hauptadresse wechseln und Bestätigungsmails erneut senden geht nur im Forgejo-UI
 * (POST /user/settings/account/email in routers/web/web.go, ohne Gegenstück in der API); die Hauptadresse lässt
 * Forgejo nicht löschen.
 */
export function Emails({ emails }: { emails: AccountEmail[] }) {
  const remove = useScopedAction(KEYS, (email: string) => removeEmail({ data: { email } }));
  return (
    <SettingsPanel title={m.settings_emails()} description={m.emails_text()}>
      <ul aria-label={m.settings_emails()} className="divide-y divide-border">
        {emails.map((email) => (
          <li key={email.email} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
            <span className="min-w-0 flex-1 truncate font-medium">{email.email}</span>
            {email.primary ? <Badge variant="accent">{m.email_primary()}</Badge> : null}
            {email.verified ? null : <Badge variant="warning">{m.email_unverified()}</Badge>}
            {email.primary ? null : (
              <ConfirmButton
                title={m.email_remove_title({ email: email.email })}
                text={m.email_remove_text()}
                confirmLabel={m.settings_delete()}
                aria-label={m.settings_delete_named({ name: email.email })}
                disabled={remove.mutation.isPending}
                onConfirm={() => remove.mutation.mutate(email.email)}
              >
                {m.settings_delete()}
              </ConfirmButton>
            )}
          </li>
        ))}
      </ul>
      {remove.error ? (
        <p role="alert" className="border-t border-border px-4 py-2.5 text-deleted-foreground">
          {remove.error}
        </p>
      ) : null}
      <AddEmail />
    </SettingsPanel>
  );
}

function AddEmail() {
  const [email, setEmail] = useState("");
  const add = useScopedAction(
    KEYS,
    (input: { email: string }) => saveEmail({ data: input }),
    () => setEmail(""),
  );
  const parsed = emailSchema.safeParse({ email: email.trim() });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (parsed.success && !add.mutation.isPending) add.mutation.mutate(parsed.data);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 border-t border-border p-4">
      <h4 className="font-medium">{m.email_add()}</h4>
      <TextField
        label={m.email_address()}
        type="email"
        className="max-w-sm"
        value={email}
        maxLength={255}
        autoComplete="email"
        onChange={(event) => setEmail(event.target.value)}
      />
      <FormFooter error={add.error}>
        <Button type="submit" size="sm" disabled={!parsed.success || add.mutation.isPending}>
          {m.email_add_action()}
        </Button>
      </FormFooter>
    </form>
  );
}
