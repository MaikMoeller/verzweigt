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

/** Legt den Fork an und geht zu ihm; eine Ablehnung steht als Text in `error` */
export function useCreateFork({ owner, repo }: RepoKey) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const { mutate, isPending, error, data } = useMutation({
    mutationFn: (input: { target: string; name: string }) => createFork({ data: { owner, repo, ...input } }),
    onSuccess: async (result, input) => {
      if (!result.ok) return;
      // Zahl und Liste der Forks an der Quelle, eigene Repos; ohne Namen, denn die URL kann den alten tragen
      await Promise.all([
        client.invalidateQueries({ queryKey: ["repo"] }),
        client.invalidateQueries({ queryKey: ["forks"] }),
        client.invalidateQueries({ queryKey: ["dashboard"] }),
        client.invalidateQueries({ queryKey: ["repos"] }),
      ]);
      await navigate({ to: "/$owner/$repo", params: { owner: input.target, repo: input.name } });
    },
  });
  const refused = data && !data.ok ? FAILURE_TEXT[data.reason]() : null;
  return { create: mutate, isPending, error: error ? mutationErrorText(error) : refused };
}
