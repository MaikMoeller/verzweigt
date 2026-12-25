import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GitFork } from "lucide-react";
import type { ForkSync, SyncFailure } from "~/lib/fork-types.ts";
import type { Repo } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { forkSyncQuery } from "~/queries/forks.ts";
import { syncFork } from "~/server/fns/forks.ts";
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

/** Wer den Stand sieht: Schreibrecht am Fork, und Forgejo kann auf den Branch pushen */
export const showsForkSync = (repo: Repo) =>
  repo.fork && repo.parent !== "" && repo.canPush && !repo.archived && !repo.mirror && !repo.empty;

/** Was der Stand zu sagen hat; nichts, wenn der Fork aktuell ist */
function syncText(sync: ForkSync, branch: string, source: string): string | null {
  if (sync.state === "current") return null;
  if (sync.state === "diverged") return m.fork_sync_diverged({ branch, source });
  const behind = m.fork_sync_behind({ branch, source, count: sync.behind });
  return sync.state === "protected" ? `${behind} ${m.fork_sync_protected({ branch })}` : behind;
}

/**
 * Über der Dateiliste eines Forks: Der Standard-Branch liegt hinter der Quelle, mit „Fork synchronisieren“, wenn das
 * per Fast-forward geht, sonst mit dem Grund. Nach dem Abgleich steht dort, dass der Fork aktuell ist, auch wenn nur die
 * Antwort ausblieb oder jemand anders schneller war. Sind Schreibrecht oder Fork inzwischen weg oder archiviert, bleibt
 * die Ablehnung stehen; deshalb entscheidet `showsForkSync` hier und nicht auf der Seite.
 */
export function ForkSyncNotice({ repo }: { repo: Repo }) {
  const key = { owner: repo.owner, repo: repo.name };
  const client = useQueryClient();
  const shown = showsForkSync(repo);
  const { data } = useQuery({ ...forkSyncQuery({ ...key, branch: repo.defaultBranch }), enabled: shown });
  const sync = shown ? data : null;
  const update = useMutation({
    mutationFn: () => syncFork({ data: key }),
    // Dateien, Commits, README, Branches und der Stand selbst; auch nach einer Ablehnung, denn dann war er veraltet
    onSettled: () =>
      client.invalidateQueries({
        predicate: ({ queryKey }) => queryKey[1] === repo.owner && queryKey[2] === repo.name,
      }),
  });
  const synced = !update.isIdle && (sync?.state === "current" || (update.data?.ok && !sync));
  const state = sync ? syncText(sync, repo.defaultBranch, repo.parent) : null;
  const refused = update.data?.ok === false ? FAILURE_TEXT[update.data.reason]() : null;
  // Eigene Commits, die erst nach dem Laden kamen, sind selbst der Grund der Ablehnung
  const reason = refused && sync?.state === "diverged" ? state : refused;
  const error = synced ? null : update.error ? mutationErrorText(update.error) : reason;
  if (!state && !synced && !error) return null;
  return (
    <section
      aria-label={m.fork_sync_label()}
      className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3"
    >
      <GitFork aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1 basis-60 wrap-anywhere">
        {state && state !== error ? <p>{state}</p> : null}
        {synced ? <p role="status">{m.fork_sync_done({ branch: repo.defaultBranch, source: repo.parent })}</p> : null}
        {error ? (
          <p role="alert" className="text-deleted-foreground">
            {error}
          </p>
        ) : null}
      </div>
      {sync?.state === "behind" ? (
        <Button
          variant="outline"
          size="sm"
          className="ml-7 sm:ml-0"
          disabled={update.isPending}
          onClick={() => update.mutate()}
        >
          {m.fork_sync()}
        </Button>
      ) : null}
    </section>
  );
}
