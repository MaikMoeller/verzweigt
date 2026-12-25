import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import type { NewRepoFailure, NewRepoInput, RepoOwner } from "~/lib/new-repo.ts";
import { newRepoSchema } from "~/lib/schemas/new-repo.ts";
import { m } from "~/paraglide/messages.js";
import { newRepoOptionsQuery } from "~/queries/new-repo.ts";
import { createRepo } from "~/server/fns/new-repo.ts";
import { useDraftGuard } from "./issue/use-draft-guard.ts";
import { mutationErrorText } from "./mutation-error.ts";
import { Button } from "./ui/button.tsx";
import { CheckboxField, SelectField, TextField } from "./ui/field.tsx";

export const NEW_REPO_FAILURE_TEXT: Record<NewRepoFailure, () => string> = {
  name_taken: m.repo_new_failed_name_taken,
  name_invalid: m.settings_failed_name_invalid,
  forbidden: m.repo_new_failed_forbidden,
  limit: m.repo_new_failed_limit,
  unknown: m.repo_new_failed_unknown,
};

/** Gründe, die am Feld „Name“ stehen, nicht am Ende des Formulars */
const isNameFailure = (reason: NewRepoFailure) => reason === "name_taken" || reason === "name_invalid";

type SetField = <K extends keyof NewRepoInput>(field: K, value: NewRepoInput[K]) => void;

/** Neues Repo wie templates/repo/create.tmpl, ohne die seltenen Felder (Vorlagen-Repo, Labels, Objektformat) */
export function NewRepoForm({ preferred }: { preferred?: string }) {
  const { data: options } = useSuspenseQuery(newRepoOptionsQuery());
  const owner = options.owners.find(({ login }) => login.toLowerCase() === preferred?.toLowerCase());
  const [draft, setDraft] = useState<NewRepoInput>({
    owner: (owner ?? options.owners[0])?.login ?? "",
    name: "",
    description: "",
    private: false,
    init: false,
    license: "",
    gitignore: "",
  });
  const [invalid, setInvalid] = useState(false);
  const client = useQueryClient();
  const navigate = useNavigate();
  const create = useMutation({
    mutationFn: (input: NewRepoInput) => createRepo({ data: input }),
    onSuccess: async (result) => {
      if (!result.ok) return;
      await navigate({ to: "/$owner/$repo", params: { owner: result.owner, repo: result.repo } });
      await Promise.all(["dashboard", "repos"].map((key) => client.invalidateQueries({ queryKey: [key] })));
    },
  });
  const failure = create.data && !create.data.ok ? create.data.reason : null;
  useDraftGuard(Boolean(draft.name || draft.description) && !create.isPending && !create.data?.ok);

  const set: SetField = (field, value) => {
    setDraft((current) => ({ ...current, [field]: value }));
    // Eine Meldung gilt dem alten Stand
    setInvalid(false);
    if (failure) create.reset();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (create.isPending) return;
    const parsed = newRepoSchema.safeParse(draft);
    setInvalid(!parsed.success);
    if (parsed.success) create.mutate(parsed.data);
  };
  const nameError = invalid
    ? m.settings_name_invalid()
    : failure && isNameFailure(failure)
      ? NEW_REPO_FAILURE_TEXT[failure]()
      : null;
  const error = create.error
    ? mutationErrorText(create.error)
    : failure && !isNameFailure(failure)
      ? NEW_REPO_FAILURE_TEXT[failure]()
      : null;

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-4 sm:p-5"
    >
      <OwnerAndName
        owners={options.owners}
        owner={draft.owner}
        name={draft.name}
        error={nameError}
        onOwner={(owner) => set("owner", owner)}
        onName={(name) => set("name", name)}
      />
      <TextField
        label={m.settings_description()}
        value={draft.description}
        maxLength={2048}
        onChange={(event) => set("description", event.target.value)}
      />
      <CheckboxField
        label={m.settings_private()}
        hint={m.settings_private_hint()}
        checked={draft.private}
        onChange={(event) => set("private", event.target.checked)}
      />
      <StartFields draft={draft} set={set} licenses={options.licenses} gitignores={options.gitignores} />
      <div className="flex flex-wrap items-center gap-3 border-t border-border-subtle pt-4">
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? m.repo_new_creating() : m.repo_new_create()}
        </Button>
        <p role="alert" className="text-deleted-foreground">
          {error}
        </p>
      </div>
    </form>
  );
}

/** Besitzer und Name, auch für den Import */
export function OwnerAndName({
  owners,
  owner,
  name,
  error,
  onOwner,
  onName,
}: {
  owners: RepoOwner[];
  owner: string;
  name: string;
  error: string | null;
  onOwner: (owner: string) => void;
  onName: (name: string) => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <SelectField label={m.repo_new_owner()} value={owner} onChange={({ target }) => onOwner(target.value)}>
        {owners.map(({ login }) => (
          <option key={login}>{login}</option>
        ))}
      </SelectField>
      <TextField
        label={m.repo_new_name()}
        value={name}
        maxLength={100}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        required
        error={error}
        onChange={({ target }) => onName(target.value)}
      />
    </div>
  );
}

/** Erster Commit: README, dazu auf Wunsch Lizenz und .gitignore */
function StartFields({
  draft,
  set,
  licenses,
  gitignores,
}: {
  draft: NewRepoInput;
  set: SetField;
  licenses: string[];
  gitignores: string[];
}) {
  const choices = [
    { field: "license", label: m.repo_new_license(), none: m.repo_new_license_none(), names: licenses },
    { field: "gitignore", label: m.repo_new_gitignore(), none: m.repo_new_gitignore_none(), names: gitignores },
  ] as const;
  return (
    <>
      <CheckboxField
        label={m.repo_new_init()}
        hint={m.repo_new_init_hint()}
        checked={draft.init}
        onChange={(event) => set("init", event.target.checked)}
      />
      {draft.init ? (
        <div className="grid gap-4 pl-6.5 sm:grid-cols-2">
          {choices.map(({ field, label, none, names }) => (
            <SelectField
              key={field}
              label={label}
              value={draft[field]}
              onChange={(event) => set(field, event.target.value)}
            >
              <option value="">{none}</option>
              {names.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </SelectField>
          ))}
        </div>
      ) : null}
    </>
  );
}
