import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { ForkFailure } from "~/lib/fork-types.ts";
import { m } from "~/paraglide/messages.js";
import { forkTargetsQuery } from "~/queries/forks.ts";
import { createFork, forkNameSchema } from "~/server/fns/forks.ts";
import { mutationErrorText } from "../mutation-error.ts";
import { Button } from "../ui/button.tsx";
import { SelectField, TextField } from "../ui/field.tsx";

/** Eigene Texte zu den Gründen, aus denen Forgejo einen Fork ablehnt (forkFailure) */
const FAILURE_TEXT: Record<ForkFailure, () => string> = {
  already_forked: m.fork_failed_already_forked,
  name_taken: m.fork_failed_name_taken,
  limit_reached: m.fork_failed_limit_reached,
  quota: m.fork_failed_quota,
  forbidden: m.fork_failed_forbidden,
  not_found: m.fork_failed_not_found,
  unknown: m.fork_failed_unknown,
};

type RepoKey = { owner: string; repo: string };

/** Neuer Fork im eigenen Account oder in einer Organisation; danach geht Verzweigt zum Fork */
export function ForkForm({ repoKey, onClose }: { repoKey: RepoKey; onClose: () => void }) {
  const { owner, repo } = repoKey;
  const navigate = useNavigate();
  const client = useQueryClient();
  const { data: targets, isPending } = useQuery(forkTargetsQuery({ owner }));
  const [chosen, setChosen] = useState("");
  const [name, setName] = useState(repo);
  const target = chosen || (targets?.[0] ?? "");
  const nameValid = forkNameSchema.safeParse(name).success;
  const create = useMutation({
    mutationFn: (input: { target: string; name: string }) => createFork({ data: { ...repoKey, ...input } }),
    onSuccess: async (result, input) => {
      if (!result.ok) return;
      // Zahl und Liste der Forks an der Quelle
      await Promise.all([
        client.invalidateQueries({ queryKey: ["repo", owner, repo] }),
        client.invalidateQueries({ queryKey: ["forks", owner, repo] }),
      ]);
      await navigate({ to: "/$owner/$repo", params: { owner: input.target, repo: input.name } });
    },
  });
  const error = create.error
    ? mutationErrorText(create.error)
    : create.data && !create.data.ok
      ? FAILURE_TEXT[create.data.reason]()
      : null;
  const noTarget = !isPending && !target;
  return (
    <form
      aria-label={m.fork_new()}
      className="flex flex-col gap-3 border-b border-border px-4 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        create.mutate({ target, name: name.trim() });
      }}
    >
      {noTarget ? (
        <p className="text-muted-foreground">{m.fork_no_target()}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField
            label={m.fork_owner()}
            value={target}
            disabled={isPending}
            onChange={(event) => setChosen(event.target.value)}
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
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={100}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {error ? (
          <p role="alert" className="mr-auto text-deleted-foreground">
            {error}
          </p>
        ) : create.isPending ? (
          <p role="status" className="mr-auto text-muted-foreground">
            {m.fork_creating()}
          </p>
        ) : null}
        <Button variant="outline" size="sm" onClick={onClose}>
          {m.settings_cancel()}
        </Button>
        {noTarget ? null : (
          <Button type="submit" size="sm" disabled={create.isPending || !target || !nameValid}>
            {m.fork_create()}
          </Button>
        )}
      </div>
    </form>
  );
}
