import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { forkNameSchema } from "~/lib/schemas/forks.ts";
import { m } from "~/paraglide/messages.js";
import { forkTargetsQuery } from "~/queries/forks.ts";
import { mutationErrorText } from "../mutation-error.ts";
import { Button } from "../ui/button.tsx";
import { SelectField, TextField } from "../ui/field.tsx";
import { useCreateFork } from "./use-create-fork.ts";

type RepoKey = { owner: string; repo: string };

/** Neuer Fork im eigenen Account oder in einer Organisation; danach geht Verzweigt zum Fork */
export function ForkForm({ repoKey, onClose }: { repoKey: RepoKey; onClose: () => void }) {
  const { data: targets, error: targetsError } = useQuery(forkTargetsQuery(repoKey));
  const [chosen, setChosen] = useState("");
  const [name, setName] = useState(repoKey.repo);
  const target = chosen || (targets?.[0] ?? "");
  const nameValid = forkNameSchema.safeParse(name).success;
  const { create, isPending: creating, error: refused, clearError } = useCreateFork(repoKey);
  const error = targetsError ? mutationErrorText(targetsError) : refused;
  const noTarget = targets?.length === 0;
  return (
    <form
      aria-label={m.fork_new()}
      className="flex flex-col gap-3 border-b border-border px-4 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        create({ target, name: name.trim() });
      }}
    >
      {noTarget ? (
        <p className="text-muted-foreground">{m.fork_no_target()}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField
            label={m.fork_owner()}
            value={target}
            disabled={!targets}
            onChange={(event) => {
              setChosen(event.target.value);
              clearError();
            }}
          >
            {(targets ?? []).map((login) => (
              <option key={login} value={login}>
                {login}
              </option>
            ))}
          </SelectField>
          <TextField
            label={m.fork_name()}
            value={name}
            error={nameValid || name === "" ? null : m.fork_name_invalid()}
            onChange={(event) => {
              setName(event.target.value);
              clearError();
            }}
            required
            maxLength={100}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </div>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {error ? (
          <p role="alert" className="mr-auto text-deleted-foreground">
            {error}
          </p>
        ) : creating ? (
          <p role="status" className="mr-auto text-muted-foreground">
            {m.fork_creating()}
          </p>
        ) : null}
        <Button variant="outline" size="sm" onClick={onClose}>
          {creating ? m.close() : m.settings_cancel()}
        </Button>
        {noTarget ? null : (
          <Button type="submit" size="sm" disabled={creating || !target || !nameValid}>
            {m.fork_create()}
          </Button>
        )}
      </div>
    </form>
  );
}
