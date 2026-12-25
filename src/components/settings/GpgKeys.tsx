import { KeySquare } from "lucide-react";
import { type FormEvent, useState } from "react";
import { accountKey, type GpgKey } from "~/lib/account.ts";
import { cn } from "~/lib/cn.ts";
import { gpgKeySchema, gpgVerifySchema } from "~/lib/schemas/account-keys.ts";
import { m } from "~/paraglide/messages.js";
import { confirmGpgKey, removeGpgKey, saveGpgKey } from "~/server/fns/account-keys.ts";
import { CopyButton } from "../CloneButton.tsx";
import { EmptyState } from "../EmptyState.tsx";
import { useDraftGuard } from "../issue/use-draft-guard.ts";
import { RelativeTime } from "../RelativeTime.tsx";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { TextAreaField } from "../ui/field.tsx";
import { ConfirmButton, FormFooter, SettingsPanel } from "./SettingsPanel.tsx";
import { useScopedAction } from "./use-settings-action.ts";

const KEYS = [accountKey("keys")] as const;

/** Der Befehl, der das Token mit dem Schlüssel signiert, wie im Forgejo-UI (templates/user/settings/keys_gpg.tmpl) */
const signCommand = (token: string, keyId: string) => `echo "${token}" | gpg -a --default-key ${keyId} --detach-sig`;

/**
 * GPG-Schlüssel des Kontos; Forgejo zeigt signierte Commits damit als bestätigt. Einen unbestätigten bestätigt eine
 * Signatur über das Token nachträglich (VerifyGpgKey), mit denselben Feldern wie beim Hinzufügen.
 */
export function GpgKeys({ keys, token }: { keys: GpgKey[]; token: string }) {
  const remove = useScopedAction(KEYS, (id: number) => removeGpgKey({ data: { id } }));
  const [verifying, setVerifying] = useState<number | null>(null);
  return (
    <SettingsPanel title={m.gpg_keys()} description={m.gpg_keys_text()}>
      {keys.length === 0 ? (
        <EmptyState icon={<KeySquare />} title={m.gpg_keys_empty()} />
      ) : (
        <ul aria-label={m.gpg_keys()} className="divide-y divide-border">
          {keys.map((key) => (
            <li key={key.id}>
              <div className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <code className="truncate font-code font-medium">{key.keyId}</code>
                  {key.emails.length > 0 ? (
                    <span className="truncate text-xs text-muted-foreground">
                      {key.emails.map((email) => email.email).join(", ")}
                    </span>
                  ) : null}
                  <span className="text-xs text-muted-foreground">
                    {m.settings_key_added()} <RelativeTime iso={key.createdAt} />
                    {key.expiresAt ? (
                      <>
                        {" · "}
                        {m.gpg_key_expires()} <RelativeTime iso={key.expiresAt} />
                      </>
                    ) : null}
                  </span>
                </span>
                {key.verified ? <Badge variant="accent">{m.gpg_key_verified()}</Badge> : null}
                {key.canSign ? null : <Badge>{m.gpg_key_cannot_sign()}</Badge>}
                {!key.verified && token && verifying !== key.id ? (
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={m.gpg_key_verify_named({ key: key.keyId })}
                    onClick={() => setVerifying(key.id)}
                  >
                    {m.gpg_key_verify()}
                  </Button>
                ) : null}
                <ConfirmButton
                  title={m.settings_key_remove_title({ title: key.keyId })}
                  text={m.gpg_key_remove_text()}
                  confirmLabel={m.settings_delete()}
                  aria-label={m.settings_delete_named({ name: key.keyId })}
                  disabled={remove.mutation.isPending}
                  onConfirm={() => remove.mutation.mutate(key.id)}
                >
                  {m.settings_delete()}
                </ConfirmButton>
              </div>
              {verifying === key.id ? (
                <VerifyGpgKey keyId={key.keyId} token={token} onClose={() => setVerifying(null)} />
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
      <AddGpgKey token={token} />
    </SettingsPanel>
  );
}

/**
 * Schlüssel einfügen; passt keine Adresse zu einer bestätigten des Kontos, beweist eine Signatur über das Token den
 * Besitz (wie im Forgejo-UI)
 */
function AddGpgKey({ token }: { token: string }) {
  const [key, setKey] = useState("");
  const [signature, setSignature] = useState("");
  const guard = useDraftGuard(key.trim() !== "");
  const add = useScopedAction(
    KEYS,
    (input: { key: string; signature: string }) => saveGpgKey({ data: input }),
    () => {
      guard.release();
      setKey("");
      setSignature("");
    },
  );
  const reason = add.mutation.data && !add.mutation.data.ok ? add.mutation.data.reason : null;
  const parsed = gpgKeySchema.safeParse({ key, signature });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (parsed.success && !add.mutation.isPending) add.mutation.mutate(parsed.data);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 border-t border-border p-4">
      <h4 className="font-medium">{m.gpg_key_add()}</h4>
      <TextAreaField
        label={m.gpg_key()}
        hint={m.gpg_key_hint()}
        value={key}
        spellCheck={false}
        className="[&_textarea]:font-code [&_textarea]:text-xs"
        onChange={(event) => setKey(event.target.value)}
      />
      {token ? (
        <details
          open={reason === "gpg_email_missing" || reason === "signature_invalid" || undefined}
          className="flex flex-col gap-3"
        >
          <summary className="cursor-pointer font-medium">{m.gpg_signature_summary()}</summary>
          <SignatureFields
            className="mt-3"
            text={m.gpg_signature_text()}
            command={signCommand(token, "<KEY-ID>")}
            signature={signature}
            setSignature={setSignature}
          />
        </details>
      ) : null}
      <FormFooter error={add.error}>
        <Button type="submit" size="sm" disabled={!parsed.success || add.mutation.isPending}>
          {m.settings_key_add_action()}
        </Button>
      </FormFooter>
    </form>
  );
}

/** Erklärung, Befehl zum Signieren des Tokens und das Feld für die Signatur; beim Hinzufügen und beim Bestätigen */
function SignatureFields({
  text,
  command,
  signature,
  setSignature,
  className,
}: {
  text: string;
  command: string;
  signature: string;
  setSignature: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <p className="text-muted-foreground">{text}</p>
      <div className="flex items-start gap-2">
        <pre className="min-w-0 flex-1 rounded-md border border-border bg-muted/50 p-3 font-code text-xs break-all whitespace-pre-wrap">
          {command}
        </pre>
        <CopyButton text={() => command} />
      </div>
      <TextAreaField
        label={m.gpg_signature()}
        value={signature}
        spellCheck={false}
        className="[&_textarea]:font-code [&_textarea]:text-xs"
        onChange={(event) => setSignature(event.target.value)}
      />
    </div>
  );
}

/** Bestätigt einen vorhandenen Schlüssel nachträglich (POST /user/gpg_key_verify), in seiner Zeile */
function VerifyGpgKey({ keyId, token, onClose }: { keyId: string; token: string; onClose: () => void }) {
  const [signature, setSignature] = useState("");
  const guard = useDraftGuard(signature.trim() !== "");
  const verify = useScopedAction(
    KEYS,
    (input: { keyId: string; signature: string }) => confirmGpgKey({ data: input }),
    () => {
      guard.release();
      onClose();
    },
  );
  const parsed = gpgVerifySchema.safeParse({ keyId, signature });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (parsed.success && !verify.mutation.isPending) verify.mutation.mutate(parsed.data);
  };
  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={m.gpg_key_verify_named({ key: keyId })}
      className="flex flex-col gap-3 border-t border-border p-4"
    >
      <SignatureFields
        text={m.gpg_key_verify_text()}
        command={signCommand(token, keyId)}
        signature={signature}
        setSignature={setSignature}
      />
      <FormFooter error={verify.error}>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          {m.settings_cancel()}
        </Button>
        <Button type="submit" size="sm" disabled={!parsed.success || verify.mutation.isPending}>
          {m.gpg_key_verify_action()}
        </Button>
      </FormFooter>
    </form>
  );
}
