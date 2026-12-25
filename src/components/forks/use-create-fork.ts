import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { ForkFailure } from "~/lib/fork-types.ts";
import { m } from "~/paraglide/messages.js";
import { createFork } from "~/server/fns/forks.ts";
import { mutationErrorText } from "../mutation-error.ts";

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

/**
 * Legt den Fork an und geht zu ihm, solange das Formular offen ist: Forgejo kopiert bis zu zwei Minuten, wer inzwischen
 * woanders ist, bleibt dort. Eine Ablehnung steht als Text in `error`, bis `clearError` sie wegnimmt.
 */
export function useCreateFork({ owner, repo }: RepoKey) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const { mutate, isPending, error, data, reset } = useMutation({
    mutationFn: (input: { target: string; name: string }) => createFork({ data: { owner, repo, ...input } }),
    // Zahl und Liste der Forks an der Quelle, eigene Repos; ohne Namen, denn die URL kann den alten tragen. Auch nach
    // einem Fehler: Der Fork kann trotzdem da sein, wenn nur die Antwort ausblieb oder es ihn schon gab
    onSettled: () =>
      Promise.all(
        ["repo", "forks", "dashboard", "repos"].map((name) => client.invalidateQueries({ queryKey: [name] })),
      ),
  });
  const create = (input: { target: string; name: string }) =>
    mutate(input, {
      onSuccess: (result) => {
        if (result.ok) navigate({ to: "/$owner/$repo", params: { owner: input.target, repo: input.name } });
      },
    });
  const refused = data && !data.ok ? FAILURE_TEXT[data.reason]() : null;
  const failure = error ? mutationErrorText(error) : refused;
  // Nach dem Erfolg weiter beschäftigt, bis die Seite des Forks da ist: Ein zweiter Klick legte sonst noch einen an
  const busy = isPending || data?.ok === true;
  return { create, isPending: busy, error: failure, clearError: () => failure && reset() };
}
