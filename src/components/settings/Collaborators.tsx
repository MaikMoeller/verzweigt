import { Users } from "lucide-react";
import { type FormEvent, useState } from "react";
import { SLUG } from "~/lib/schemas/settings.ts";
import { COLLABORATOR_PERMISSIONS, type Collaborator, type CollaboratorPermission } from "~/lib/settings-types.ts";
import { m } from "~/paraglide/messages.js";
import { removeCollaborator, setCollaborator } from "~/server/fns/access-actions.ts";
import { Avatar } from "../Avatar.tsx";
import { EmptyState } from "../EmptyState.tsx";
import { Button } from "../ui/button.tsx";
import { controlClass, SelectField } from "../ui/field.tsx";
import { ConfirmButton, FormFooter, SettingsPanel } from "./SettingsPanel.tsx";
import { UserField } from "./UserField.tsx";
import { useSettingsAction } from "./use-settings-action.ts";

type RepoKey = { owner: string; repo: string };

export const PERMISSION_LABEL: Record<CollaboratorPermission, () => string> = {
  read: m.settings_permission_read,
  write: m.settings_permission_write,
  admin: m.settings_permission_admin,
};

/** Mitarbeitende mit ihrem Recht; Recht ändern speichert sofort, Entfernen fragt nach */
export function Collaborators({ repoKey, collaborators }: { repoKey: RepoKey; collaborators: Collaborator[] }) {
  const change = useSettingsAction(repoKey, (variables: { login: string; permission: CollaboratorPermission }) =>
    setCollaborator({ data: { ...repoKey, ...variables } }),
  );
  const remove = useSettingsAction(repoKey, (login: string) => removeCollaborator({ data: { ...repoKey, login } }));
  const error = change.error ?? remove.error;
  return (
    <SettingsPanel title={m.settings_collaborators()} description={m.settings_collaborators_text()}>
      {collaborators.length === 0 ? (
        <EmptyState icon={<Users />} title={m.settings_collaborators_empty()} />
      ) : (
        <ul aria-label={m.settings_collaborators()} className="divide-y divide-border">
          {collaborators.map((person) => (
            <li key={person.login} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <Avatar src={person.avatar} name={person.login} size={28} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{person.login}</span>
                {person.fullName ? (
                  <span className="truncate text-xs text-muted-foreground">{person.fullName}</span>
                ) : null}
              </span>
              <select
                aria-label={m.settings_permission_of({ login: person.login })}
                value={person.permission}
                disabled={change.mutation.isPending}
                onChange={(event) =>
                  change.mutation.mutate({
                    login: person.login,
                    permission: event.target.value as CollaboratorPermission,
                  })
                }
                className={`${controlClass} h-8 w-auto px-2`}
              >
                {COLLABORATOR_PERMISSIONS.map((permission) => (
                  <option key={permission} value={permission}>
                    {PERMISSION_LABEL[permission]()}
                  </option>
                ))}
              </select>
              <ConfirmButton
                title={m.settings_collaborator_remove_title({ login: person.login })}
                text={m.settings_collaborator_remove_text()}
                confirmLabel={m.settings_remove()}
                aria-label={m.settings_remove_named({ name: person.login })}
                disabled={remove.mutation.isPending}
                onConfirm={() => remove.mutation.mutate(person.login)}
              >
                {m.settings_remove()}
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
      {error ? (
        <p role="alert" className="border-t border-border px-4 py-2.5 text-deleted-foreground">
          {error}
        </p>
      ) : null}
      <AddCollaborator repoKey={repoKey} />
    </SettingsPanel>
  );
}

function AddCollaborator({ repoKey }: { repoKey: RepoKey }) {
  const [login, setLogin] = useState("");
  const [permission, setPermission] = useState<CollaboratorPermission>("write");
  const add = useSettingsAction(
    repoKey,
    (variables: { login: string; permission: CollaboratorPermission }) =>
      setCollaborator({ data: { ...repoKey, ...variables } }),
    () => setLogin(""),
  );
  const trimmed = login.trim();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (SLUG.test(trimmed) && !add.mutation.isPending) add.mutation.mutate({ login: trimmed, permission });
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 border-t border-border p-4">
      <h4 className="font-medium">{m.settings_collaborator_add()}</h4>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <UserField label={m.settings_username()} value={login} onChange={setLogin} className="sm:max-w-xs sm:flex-1" />
        <SelectField
          label={m.settings_permission()}
          className="sm:w-40"
          value={permission}
          onChange={(event) => setPermission(event.target.value as CollaboratorPermission)}
        >
          {COLLABORATOR_PERMISSIONS.map((value) => (
            <option key={value} value={value}>
              {PERMISSION_LABEL[value]()}
            </option>
          ))}
        </SelectField>
      </div>
      <FormFooter error={add.error}>
        <Button type="submit" size="sm" disabled={!SLUG.test(trimmed) || add.mutation.isPending}>
          {m.settings_collaborator_add_action()}
        </Button>
      </FormFooter>
    </form>
  );
}
