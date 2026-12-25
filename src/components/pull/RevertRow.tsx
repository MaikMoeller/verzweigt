import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { GitMerge } from "lucide-react";
import { compareSplat } from "~/lib/compare.ts";
import type { PullPage } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { revertPull } from "~/server/fns/revert.ts";
import type { RevertFailure } from "~/server/revert.ts";
import { mutationErrorText } from "../mutation-error.ts";
import { OpenInForgejo } from "../OpenInForgejo.tsx";
import { Button } from "../ui/button.tsx";
import { PanelRow } from "./PanelRow.tsx";
import { usePullRefresh } from "./use-pull-refresh.ts";

const FAILURE_TEXT: Record<RevertFailure, () => string> = {
  whitespace: m.revert_failed_whitespace,
  unsupported: m.revert_failed_unsupported,
  too_large: m.revert_failed_too_large,
  empty: m.revert_failed_empty,
  conflict: m.revert_failed_conflict,
  exists: m.revert_failed_exists,
  open: m.revert_failed_open,
  forbidden: m.revert_failed_forbidden,
  base_missing: m.revert_failed_base_missing,
  partial: m.revert_failed_partial,
  not_merged: m.revert_failed_not_merged,
  pull_failed: m.revert_failed_pull,
  unknown: m.revert_failed_unknown,
};

/** Wo Forgejo den gemergten Commit noch selbst zurücknehmen kann, auf dessen Seite; am Pull Request gibt es das nicht */
const FORGEJO_CAN: RevertFailure[] = ["whitespace", "unsupported", "too_large", "conflict", "unknown"];

/** Am gemergten Pull Request, mit Schreibrecht: legt den Pull Request an, der ihn zurücknimmt, und öffnet ihn */
export function RevertRow({ owner, repo, page }: { owner: string; repo: string; page: PullPage }) {
  const { number, base } = page.issue;
  const navigate = useNavigate();
  const refresh = usePullRefresh(owner, repo, number);
  const revert = useMutation({
    mutationFn: () => revertPull({ data: { owner, repo, number } }),
    onSuccess: async (result) => {
      if (!result.ok) return;
      await navigate({ to: "/$owner/$repo/pulls/$number", params: { owner, repo, number: String(result.number) } });
      await refresh();
    },
  });
  const failure = revert.data?.ok === false ? revert.data : null;
  return (
    <section aria-label={m.merge_panel_label()} className="rounded-xl border border-border bg-surface">
      <PanelRow icon={<GitMerge aria-hidden="true" />} className="text-muted-foreground">
        <p className="font-medium">{m.revert_merged()}</p>
        <p className="text-muted-foreground">{m.revert_text()}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" disabled={revert.isPending} onClick={() => revert.mutate()}>
            {revert.isPending ? m.revert_pending() : m.revert_action()}
          </Button>
          {failure?.sha && FORGEJO_CAN.includes(failure.reason) ? (
            <OpenInForgejo page={{ kind: "commit", owner, repo, sha: failure.sha }} label={m.revert_in_forgejo()} />
          ) : null}
        </div>
        {revert.error || failure ? (
          <div role="alert" className="text-deleted-foreground">
            {revert.error ? mutationErrorText(revert.error) : null}
            {failure ? FAILURE_TEXT[failure.reason]() : null}{" "}
            {failure?.number ? (
              <Link
                to="/$owner/$repo/pulls/$number"
                params={{ owner, repo, number: String(failure.number) }}
                className="underline"
              >
                #{failure.number}
              </Link>
            ) : null}
            {failure?.branch && failure.reason === "partial" ? (
              <Link to="/$owner/$repo/branches" params={{ owner, repo }} className="underline">
                {failure.branch}
              </Link>
            ) : failure?.branch ? (
              <Link
                to="/$owner/$repo/compare/$"
                params={{ owner, repo, _splat: compareSplat(base.ref, failure.branch) }}
                className="underline"
              >
                {failure.branch}
              </Link>
            ) : null}
          </div>
        ) : null}
      </PanelRow>
    </section>
  );
}
