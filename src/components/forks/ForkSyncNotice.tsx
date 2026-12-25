import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { GitFork } from "lucide-react";
import type { ForkSync, SyncFailure } from "~/lib/fork-types.ts";
import type { Repo } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { forkSyncQuery } from "~/queries/forks.ts";
import { syncFork } from "~/server/fns/forks.ts";
import { errorCodeOf } from "~/server/forgejo/errors.ts";
import { mutationErrorText } from "../mutation-error.ts";
import { Button } from "../ui/button.tsx";

/** Eigene Texte zu den Gründen, aus denen Forgejo nicht abgleicht (syncFailure) */
const FAILURE_TEXT: Record<SyncFailure, () => string> = {
  not_possible: m.fork_sync_failed_not_possible,
  archived: m.branch_failed_archived,
  forbidden: m.action_error_forbidden,
  not_found: m.action_error_not_found,
  unknown: m.fork_sync_failed_unknown,
};

/** Wer den Hinweis sieht: Schreibrecht am Fork, und Forgejo kann auf den Branch pushen */
export const showsForkSync = (repo: Repo) =>
  repo.fork && repo.parent !== "" && repo.canPush && !repo.archived && !repo.mirror && !repo.empty;

function syncText(sync: ForkSync, branch: string, source: string): string {
  if (sync.state === "diverged") return m.fork_sync_diverged({ branch, source });
  const behind = m.fork_sync_behind({ branch, source, count: sync.behind });
  return sync.state === "protected" ? `${behind} ${m.fork_sync_protected({ branch })}` : behind;
}

/**
 * Über der Dateiliste eines Forks: Der Standard-Branch liegt hinter der Quelle, mit „Fork synchronisieren“, wenn das
 * per Fast-forward geht, sonst mit dem Grund. Nach dem Abgleich steht dort, dass der Fork aktuell ist.
 */
export function ForkSyncNotice({ repo }: { repo: Repo }) {
  const key = { owner: repo.owner, repo: repo.name };
  const client = useQueryClient();
  const { data: sync } = useSuspenseQuery(forkSyncQuery({ ...key, branch: repo.defaultBranch }));
  const update = useMutation({
    mutationFn: () => syncFork({ data: key }),
    // Dateien, Commits, README, Branches und der Stand selbst; auch nach einer Ablehnung, denn dann war er veraltet.
    // Nicht ohne Sitzung: Mit dem Schreibrecht verschwände auch der Hinweis samt Meldung
    onSettled: (_, failure) =>
      failure && errorCodeOf(failure) === "forbidden"
        ? undefined
        : client.invalidateQueries({
            predicate: ({ queryKey }) => queryKey[1] === repo.owner && queryKey[2] === repo.name,
          }),
  });
  const synced = update.data?.ok && !sync;
  const error = update.error
    ? mutationErrorText(update.error)
    : update.data && !update.data.ok && sync?.state !== "diverged"
      ? FAILURE_TEXT[update.data.reason]()
      : null;
  if (!sync && !synced && !error) return null;
  return (
    <section
      aria-label={m.fork_sync_label()}
      className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3"
    >
      <GitFork aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1 basis-60">
        {sync ? <p>{syncText(sync, repo.defaultBranch, repo.parent)}</p> : null}
        {synced ? <p role="status">{m.fork_sync_done({ branch: repo.defaultBranch, source: repo.parent })}</p> : null}
        {error ? (
          <p role="alert" className="text-deleted-foreground">
            {error}
          </p>
        ) : null}
      </div>
      {sync?.state === "behind" ? (
        <Button size="sm" disabled={update.isPending} onClick={() => update.mutate()}>
          {m.fork_sync()}
        </Button>
      ) : null}
    </section>
  );
}
