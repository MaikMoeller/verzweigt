import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { LoaderCircle } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import type { z } from "zod";
import { type ImportFailure, type ImportState, repoNameFrom } from "~/lib/import-repo.ts";
import { importSchema } from "~/lib/schemas/import-repo.ts";
import { m } from "~/paraglide/messages.js";
import { importStateQuery, isImportOver, newRepoOptionsQuery } from "~/queries/new-repo.ts";
import { importRepo } from "~/server/fns/import-repo.ts";
import { useDraftGuard } from "./issue/use-draft-guard.ts";
import { mutationErrorText } from "./mutation-error.ts";
import { NEW_REPO_FAILURE_TEXT, OwnerAndName } from "./NewRepoForm.tsx";
import { Button } from "./ui/button.tsx";
import { CheckboxField, TextField } from "./ui/field.tsx";

type ImportInput = z.infer<typeof importSchema>;

const FAILURE_TEXT: Record<ImportFailure, () => string> = {
  ...NEW_REPO_FAILURE_TEXT,
  address_blocked: m.repo_import_failed_address_blocked,
  sign_in: m.repo_import_failed_sign_in,
  clone: m.repo_import_failed_clone,
  unknown: m.repo_import_failed_unknown,
};

const EMPTY = { address: "", user: "", password: "", name: "", description: "", private: false, mirror: false };

/**
 * Import von einer Git-Adresse: Code, Branches und Tags, auf Wunsch als Mirror. Issues und Pull Requests von GitHub und
 * anderen holt nur das Forgejo-UI. Dauert das Klonen länger, zeigt das Formular den Stand, bis das Repo da ist.
 */
export function ImportRepoForm() {
  const { data: options } = useSuspenseQuery(newRepoOptionsQuery());
  const [draft, setDraft] = useState<ImportInput>({ ...EMPTY, owner: options.owners[0]?.login ?? "" });
  // Der Name folgt der Adresse, bis ihn jemand selbst schreibt
  const [ownName, setOwnName] = useState(false);
  const [invalid, setInvalid] = useState<ReadonlySet<PropertyKey>>(new Set());
  // gcTime: Zugangsdaten bleiben nach dem Verlassen der Seite nicht im Speicher
  const start = useMutation({ mutationFn: (input: ImportInput) => importRepo({ data: input }), gcTime: 0 });
  const running = start.data?.state === "running";
  const poll = useQuery({ ...importStateQuery({ owner: draft.owner, name: draft.name }), enabled: running });
  const state = running ? (poll.data ?? start.data) : start.data;
  const busy = start.isPending || (state?.state === "running" && !isImportOver(poll.error));
  useOpenWhenDone(state);
  useDraftGuard(Boolean(draft.address) && !busy && state?.state !== "done");

  const change = (part: Partial<ImportInput>) => {
    setDraft((current) => ({ ...current, ...part }));
    setInvalid(new Set());
    if (start.data || start.error) start.reset();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const parsed = importSchema.safeParse(draft);
    setInvalid(new Set(parsed.error?.issues.map((issue) => issue.path[0] ?? "")));
    if (parsed.success) start.mutate(parsed.data);
  };
  const nameError = invalid.has("name")
    ? m.settings_name_invalid()
    : state?.state === "failed" && isNameFailure(state.reason)
      ? FAILURE_TEXT[state.reason]()
      : null;

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-busy={busy}
      className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-4 sm:p-5"
    >
      <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5">
        <TextField
          label={m.repo_import_address()}
          hint={m.repo_import_address_hint()}
          type="url"
          value={draft.address}
          maxLength={2048}
          autoComplete="off"
          required
          error={invalid.has("address") ? m.repo_import_address_invalid() : null}
          onChange={({ target }) =>
            change({ address: target.value, ...(ownName ? {} : { name: repoNameFrom(target.value).slice(0, 100) }) })
          }
        />
        <SignInFields draft={draft} change={change} />
        <OwnerAndName
          owners={options.owners}
          owner={draft.owner}
          name={draft.name}
          error={nameError}
          onOwner={(owner) => change({ owner })}
          onName={(name) => {
            setOwnName(name !== "");
            change({ name });
          }}
        />
        <TextField
          label={m.settings_description()}
          value={draft.description}
          maxLength={2048}
          onChange={({ target }) => change({ description: target.value })}
        />
        <CheckboxField
          label={m.settings_private()}
          hint={m.settings_private_hint()}
          checked={draft.private}
          onChange={({ target }) => change({ private: target.checked })}
        />
        <CheckboxField
          label={m.repo_import_mirror()}
          hint={m.repo_import_mirror_hint()}
          checked={draft.mirror}
          onChange={({ target }) => change({ mirror: target.checked })}
        />
      </fieldset>
      <div className="flex flex-wrap items-center gap-3 border-t border-border-subtle pt-4">
        <Button type="submit" disabled={busy}>
          {m.repo_import_start()}
        </Button>
        <ImportProgress busy={busy} state={state} error={start.error ?? poll.error} source={draft} />
      </div>
    </form>
  );
}

/** Zugangsdaten für private Quellen */
function SignInFields({ draft, change }: { draft: ImportInput; change: (part: Partial<ImportInput>) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField
        label={m.repo_import_user()}
        value={draft.user}
        autoComplete="off"
        autoCapitalize="none"
        onChange={({ target }) => change({ user: target.value })}
      />
      <TextField
        label={m.repo_import_password()}
        hint={m.repo_import_password_hint()}
        type="password"
        value={draft.password}
        autoComplete="new-password"
        onChange={({ target }) => change({ password: target.value })}
      />
    </div>
  );
}

/** Der Name steht am Feld, alles andere hier: was gerade läuft und warum es scheiterte */
const isNameFailure = (reason: ImportFailure) => reason === "name_taken" || reason === "name_invalid";

function ImportProgress({
  busy,
  state,
  error,
  source: { owner, name },
}: {
  busy: boolean;
  state: ImportState | undefined;
  error: Error | null;
  source: { owner: string; name: string };
}) {
  const failure = state?.state === "failed" && !isNameFailure(state.reason) ? state : null;
  const lost = state?.state === "unknown";
  return (
    <>
      <p role="status" className="flex items-center gap-2 text-muted-foreground">
        {busy ? (
          <>
            <LoaderCircle aria-hidden="true" className="size-4 shrink-0 motion-safe:animate-spin" />
            {state?.state === "running" ? m.repo_import_running() : m.repo_import_starting()}
          </>
        ) : null}
      </p>
      <div role="alert" className="text-deleted-foreground">
        {error ? mutationErrorText(error) : null}
        {failure ? FAILURE_TEXT[failure.reason]() : null}
        {lost ? m.repo_import_lost() : null}
        {lost || failure?.leftover ? (
          <>
            {" "}
            {failure ? m.repo_import_leftover() : null}{" "}
            <Link to="/$owner/$repo" params={{ owner, repo: name }} className="underline">
              {owner}/{name}
            </Link>
          </>
        ) : null}
      </div>
    </>
  );
}

/** Führt zum fertigen Repo und lässt die Listen neu laden */
function useOpenWhenDone(state: ImportState | undefined) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const owner = state?.state === "done" ? state.owner : "";
  const repo = state?.state === "done" ? state.repo : "";
  useEffect(() => {
    if (!repo) return;
    for (const key of [["dashboard"], ["repos"], ["repo", owner, repo]])
      void client.invalidateQueries({ queryKey: key });
    void navigate({ to: "/$owner/$repo", params: { owner, repo } });
  }, [client, navigate, owner, repo]);
}
