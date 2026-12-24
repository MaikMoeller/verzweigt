import { FolderSync } from "lucide-react";
import { type FormEvent, useState } from "react";
import { pushMirrorSchema } from "~/lib/schemas/mirrors.ts";
import type { RepoSettings } from "~/lib/settings-types.ts";
import { DURATION, formatDuration, type PushMirror, type PushMirrorInput } from "~/lib/webhooks.ts";
import { m } from "~/paraglide/messages.js";
import {
  addPushMirror,
  removePushMirror,
  setMirrorInterval,
  syncPullMirror,
  syncPushMirrors,
} from "~/server/fns/mirrors.ts";
import { EmptyState } from "../EmptyState.tsx";
import { useDraftGuard } from "../issue/use-draft-guard.ts";
import { RelativeTime } from "../RelativeTime.tsx";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { CheckboxField, TextField } from "../ui/field.tsx";
import { ConfirmButton, FormFooter, SettingsPanel } from "./SettingsPanel.tsx";
import { useSettingsAction } from "./use-settings-action.ts";

type RepoKey = { owner: string; repo: string };

function LastSync({ iso }: { iso: string }) {
  return iso ? (
    <>
      {m.mirrors_last_sync()} <RelativeTime iso={iso} />
    </>
  ) : (
    m.mirrors_never_synced()
  );
}

/**
 * Ein Pull-Mirror: Quelle, letzter Abgleich, Abstand (mirror_interval) und „Jetzt abgleichen“. Die Zugangsdaten der
 * Quelle ändert nur das Forgejo-UI; EditRepoOption kennt sie nicht.
 */
export function PullMirror({ settings }: { settings: RepoSettings }) {
  const repoKey = { owner: settings.owner, repo: settings.name };
  const mirror = settings.pullMirror;
  const saved = formatDuration(mirror?.interval ?? "");
  const [interval, setIntervalText] = useState(saved);
  // Nach dem Speichern schreibt Forgejo die Dauer in seiner Form („480m“ wird „8h“); der Entwurf übernimmt sie
  const [base, setBase] = useState(saved);
  if (base !== saved) {
    setBase(saved);
    setIntervalText(saved);
  }
  const dirty = interval.trim() !== saved;
  useDraftGuard(dirty);
  const save = useSettingsAction(repoKey, (value: string) =>
    setMirrorInterval({ data: { ...repoKey, interval: value } }),
  );
  const sync = useSettingsAction(repoKey, () => syncPullMirror({ data: repoKey }));
  if (!mirror) return null;
  const valid = DURATION.test(interval.trim());
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid && dirty && !save.mutation.isPending) save.mutation.mutate(interval.trim());
  };
  return (
    <SettingsPanel
      title={m.mirrors_pull()}
      description={m.mirrors_pull_text()}
      actions={
        <Button variant="outline" size="sm" disabled={sync.mutation.isPending} onClick={() => sync.mutation.mutate()}>
          {m.mirrors_sync_now()}
        </Button>
      }
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-3 p-4">
        <p className="flex flex-col gap-0.5">
          <span className="truncate font-code">{mirror.source}</span>
          <span className="text-xs text-muted-foreground">
            <LastSync iso={mirror.updatedAt} />
          </span>
        </p>
        <TextField
          label={m.mirrors_interval()}
          hint={m.mirrors_interval_hint()}
          error={valid || interval.trim() === "" ? null : m.mirrors_interval_invalid()}
          className="max-w-sm [&_input]:w-48 [&_input]:font-code"
          value={interval}
          maxLength={32}
          autoComplete="off"
          onChange={(event) => setIntervalText(event.target.value)}
        />
        <FormFooter error={save.error ?? sync.error} done={save.done && !dirty}>
          {sync.done ? (
            <span role="status" className="mr-auto text-muted-foreground">
              {m.mirrors_sync_queued()}
            </span>
          ) : null}
          <Button type="submit" size="sm" disabled={!valid || !dirty || save.mutation.isPending}>
            {m.settings_save()}
          </Button>
        </FormFooter>
      </form>
    </SettingsPanel>
  );
}

/** Push-Mirrors: Liste, anlegen, löschen und alle jetzt abgleichen. Die API kann sie nicht bearbeiten (nur POST, DELETE). */
export function PushMirrors({ repoKey, mirrors }: { repoKey: RepoKey; mirrors: PushMirror[] }) {
  const remove = useSettingsAction(repoKey, (name: string) => removePushMirror({ data: { ...repoKey, name } }));
  const sync = useSettingsAction(repoKey, () => syncPushMirrors({ data: repoKey }));
  const error = remove.error ?? sync.error;
  return (
    <SettingsPanel
      title={m.mirrors_push()}
      description={m.mirrors_push_text()}
      actions={
        mirrors.length > 0 ? (
          <Button variant="outline" size="sm" disabled={sync.mutation.isPending} onClick={() => sync.mutation.mutate()}>
            {m.mirrors_sync_now()}
          </Button>
        ) : null
      }
    >
      {mirrors.length === 0 ? (
        <EmptyState icon={<FolderSync />} title={m.mirrors_push_empty()} />
      ) : (
        <ul aria-label={m.mirrors_push()} className="divide-y divide-border">
          {mirrors.map((mirror) => (
            <li key={mirror.remoteName} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate font-code font-medium">{mirror.address}</span>
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <Badge>{intervalText(mirror.interval)}</Badge>
                  {mirror.syncOnCommit ? <Badge>{m.mirrors_on_commit_short()}</Badge> : null}
                  <span>
                    <LastSync iso={mirror.lastUpdate} />
                  </span>
                </span>
                {mirror.lastError ? (
                  <span className="text-xs break-words text-deleted-foreground">
                    {m.mirrors_last_error({ error: mirror.lastError })}
                  </span>
                ) : null}
              </span>
              <ConfirmButton
                title={m.mirrors_remove_title()}
                text={m.mirrors_remove_text({ address: mirror.address })}
                confirmLabel={m.settings_delete()}
                aria-label={m.settings_delete_named({ name: mirror.address })}
                disabled={remove.mutation.isPending}
                onConfirm={() => remove.mutation.mutate(mirror.remoteName)}
              >
                {m.settings_delete()}
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
      {error ? (
        <p role="alert" className="border-t border-border px-4 py-2.5 text-deleted-foreground">
          {error}
        </p>
      ) : sync.done ? (
        <p role="status" className="border-t border-border px-4 py-2.5 text-muted-foreground">
          {m.mirrors_synced()}
        </p>
      ) : null}
      <AddPushMirror repoKey={repoKey} />
    </SettingsPanel>
  );
}

function intervalText(interval: string): string {
  const value = formatDuration(interval);
  return value === "0" ? m.mirrors_interval_off() : m.mirrors_every({ interval: value });
}

const EMPTY: PushMirrorInput = { address: "", username: "", password: "", interval: "8h", syncOnCommit: false };

function AddPushMirror({ repoKey }: { repoKey: RepoKey }) {
  const [draft, setDraft] = useState(EMPTY);
  const guard = useDraftGuard(draft.address !== "" || draft.password !== "");
  const add = useSettingsAction(
    repoKey,
    (input: PushMirrorInput) => addPushMirror({ data: { ...repoKey, ...input } }),
    () => {
      guard.release();
      setDraft(EMPTY);
    },
  );
  const set = <K extends keyof PushMirrorInput>(key: K, value: PushMirrorInput[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const parsed = pushMirrorSchema.safeParse(draft);
  const addressInvalid =
    draft.address.trim() !== "" && !pushMirrorSchema.shape.address.safeParse(draft.address).success;
  const intervalInvalid = draft.interval.trim() !== "" && !DURATION.test(draft.interval.trim());
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (parsed.success && !add.mutation.isPending) add.mutation.mutate(parsed.data);
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 border-t border-border p-4">
      <h4 className="font-medium">{m.mirrors_add()}</h4>
      <TextField
        label={m.mirrors_address()}
        hint={m.mirrors_address_hint()}
        error={addressInvalid ? m.mirrors_address_invalid() : null}
        className="max-w-xl"
        type="url"
        value={draft.address}
        maxLength={2048}
        autoComplete="off"
        onChange={(event) => set("address", event.target.value)}
      />
      <div className="flex flex-wrap gap-3">
        <TextField
          label={m.mirrors_username()}
          className="w-full max-w-60"
          value={draft.username}
          maxLength={255}
          autoComplete="off"
          onChange={(event) => set("username", event.target.value)}
        />
        <TextField
          label={m.mirrors_password()}
          className="w-full max-w-60"
          type="password"
          value={draft.password}
          maxLength={4096}
          autoComplete="new-password"
          onChange={(event) => set("password", event.target.value)}
        />
      </div>
      <TextField
        label={m.mirrors_interval()}
        hint={m.mirrors_interval_hint()}
        error={intervalInvalid ? m.mirrors_interval_invalid() : null}
        className="max-w-sm [&_input]:w-48 [&_input]:font-code"
        value={draft.interval}
        maxLength={32}
        autoComplete="off"
        onChange={(event) => set("interval", event.target.value)}
      />
      <CheckboxField
        label={m.mirrors_on_commit()}
        hint={m.mirrors_on_commit_hint()}
        checked={draft.syncOnCommit}
        onChange={(event) => set("syncOnCommit", event.target.checked)}
      />
      <FormFooter error={add.error}>
        <Button type="submit" size="sm" disabled={!parsed.success || add.mutation.isPending}>
          {m.mirrors_add_action()}
        </Button>
      </FormFooter>
    </form>
  );
}
