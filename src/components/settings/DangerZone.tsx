import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, type ReactNode, useState } from "react";
import { SLUG } from "~/lib/schemas/settings.ts";
import type { RepoSettings } from "~/lib/settings-types.ts";
import { m } from "~/paraglide/messages.js";
import { renameRepo, setArchived, transferRepo } from "~/server/fns/settings-actions.ts";
import { Button } from "../ui/button.tsx";
import { TextField } from "../ui/field.tsx";
import { ConfirmButton, FormFooter, SettingsPanel } from "./SettingsPanel.tsx";
import { UserField } from "./UserField.tsx";
import { useSettingsAction } from "./use-settings-action.ts";

/**
 * Gefahrenzone: Umbenennen, Übertragen, Archivieren. Jede Aktion hat einen eigenen Block mit Erklärung; Übertragen
 * verlangt den Namen des Repos, Archivieren fragt in einem Dialog nach. Löschen bietet Verzweigt nicht an.
 */
export function DangerZone({ settings }: { settings: RepoSettings }) {
  return (
    <SettingsPanel title={m.settings_danger()} tone="danger">
      <div className="flex flex-col divide-y divide-border">
        <RenameBlock settings={settings} />
        {settings.isOwner ? <TransferBlock settings={settings} /> : null}
        <ArchiveBlock settings={settings} />
      </div>
    </SettingsPanel>
  );
}

/** Ein Abschnitt der Gefahrenzone mit Titel und Erklärung; auch für Organisationen (OrgDangerZone) */
export function DangerBlock({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex flex-col gap-0.5">
        <h4 className="font-medium">{title}</h4>
        <p className="text-muted-foreground">{text}</p>
      </div>
      {children}
    </div>
  );
}

function RenameBlock({ settings }: { settings: RepoSettings }) {
  const navigate = useNavigate();
  const [name, setName] = useState(settings.name);
  const key = { owner: settings.owner, repo: settings.name };
  const rename = useSettingsAction(
    key,
    (next: string) => renameRepo({ data: { ...key, name: next } }),
    (data) => navigate({ to: "/$owner/$repo/settings", params: { owner: settings.owner, repo: data.name } }),
  );
  const trimmed = name.trim();
  const valid = SLUG.test(trimmed) && trimmed !== "." && trimmed !== "..";
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid && trimmed !== settings.name) rename.mutation.mutate(trimmed);
  };
  return (
    <DangerBlock title={m.settings_rename()} text={m.settings_rename_text()}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <TextField
          label={m.settings_new_name()}
          className="max-w-sm"
          value={name}
          maxLength={100}
          autoComplete="off"
          error={trimmed && !valid ? m.settings_name_invalid() : null}
          onChange={(event) => setName(event.target.value)}
        />
        <FormFooter error={rename.error}>
          <Button
            type="submit"
            variant="danger"
            size="sm"
            disabled={!valid || trimmed === settings.name || rename.mutation.isPending}
          >
            {m.settings_rename_action()}
          </Button>
        </FormFooter>
      </form>
    </DangerBlock>
  );
}

function TransferBlock({ settings }: { settings: RepoSettings }) {
  const navigate = useNavigate();
  const [owner, setOwner] = useState("");
  const [confirm, setConfirm] = useState("");
  const key = { owner: settings.owner, repo: settings.name };
  const transfer = useSettingsAction(
    key,
    (newOwner: string) => transferRepo({ data: { ...key, newOwner, confirm } }),
    (data) => {
      setOwner("");
      setConfirm("");
      // Sofort übertragen: Das Repo liegt jetzt beim neuen Owner; ausstehend bleibt die Seite und zeigt den Hinweis
      if (data.done) return navigate({ to: "/$owner/$repo", params: { owner: data.owner, repo: settings.name } });
    },
  );
  const ready = SLUG.test(owner.trim()) && confirm === settings.name;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready && !transfer.mutation.isPending) transfer.mutation.mutate(owner.trim());
  };
  if (settings.transfer) {
    return (
      <DangerBlock title={m.settings_transfer()} text={m.settings_transfer_text()}>
        <p
          role="status"
          className="rounded-md border border-warning-border bg-warning px-3 py-2 text-warning-foreground"
        >
          {m.settings_transfer_pending({ recipient: settings.transfer.recipient })}
        </p>
      </DangerBlock>
    );
  }
  return (
    <DangerBlock title={m.settings_transfer()} text={m.settings_transfer_text()}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <UserField label={m.settings_new_owner()} value={owner} onChange={setOwner} className="max-w-sm" />
        <TextField
          label={m.settings_transfer_confirm({ name: settings.name })}
          className="max-w-sm"
          value={confirm}
          autoComplete="off"
          onChange={(event) => setConfirm(event.target.value)}
        />
        <FormFooter error={transfer.error}>
          <Button type="submit" variant="danger" size="sm" disabled={!ready || transfer.mutation.isPending}>
            {m.settings_transfer_action()}
          </Button>
        </FormFooter>
      </form>
    </DangerBlock>
  );
}

function ArchiveBlock({ settings }: { settings: RepoSettings }) {
  const key = { owner: settings.owner, repo: settings.name };
  const archive = useSettingsAction(key, (archived: boolean) => setArchived({ data: { ...key, archived } }));
  if (settings.mirror) {
    return <DangerBlock title={m.settings_archive()} text={m.settings_archive_mirror()} />;
  }
  const archived = settings.archived;
  return (
    <DangerBlock
      title={archived ? m.settings_unarchive() : m.settings_archive()}
      text={archived ? m.settings_unarchive_text() : m.settings_archive_text()}
    >
      <FormFooter error={archive.error}>
        <ConfirmButton
          title={archived ? m.settings_unarchive_confirm_title() : m.settings_archive_confirm_title()}
          text={archived ? m.settings_unarchive_text() : m.settings_archive_text()}
          confirmLabel={archived ? m.settings_unarchive_action() : m.settings_archive_action()}
          disabled={archive.mutation.isPending}
          onConfirm={() => archive.mutation.mutate(!archived)}
        >
          {archived ? m.settings_unarchive_action() : m.settings_archive_action()}
        </ConfirmButton>
      </FormFooter>
    </DangerBlock>
  );
}
