import { useMutation } from "@tanstack/react-query";
import { useLocation } from "@tanstack/react-router";
import { CircleAlert, CircleCheck, CircleDot, CircleX, Clock, ExternalLink, GitMerge } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "~/lib/cn.ts";
import { reviewVerdict } from "~/lib/reviews.ts";
import type { Check, CheckState, MergeStyle, PullPage, Review } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { mergePull } from "~/server/fns/pull-actions.ts";
import type { MergeFailure } from "~/server/merge.ts";
import { mutationErrorText } from "../mutation-error.ts";
import { OpenInForgejo } from "../OpenInForgejo.tsx";
import { Button } from "../ui/button.tsx";
import { AutoMergeRow } from "./AutoMergeRow.tsx";
import { CHECK_ICON, CHECK_SUMMARY } from "./CheckBits.tsx";
import { MERGE_ANCHOR } from "./MergeStatus.tsx";
import { PanelRow as Row } from "./PanelRow.tsx";
import { RevertRow } from "./RevertRow.tsx";
import { UpdateBranchRow } from "./UpdateBranchRow.tsx";
import { usePullRefresh } from "./use-pull-refresh.ts";

const STYLE_LABEL: Record<MergeStyle, () => string> = {
  merge: m.merge_style_merge,
  rebase: m.merge_style_rebase,
  "rebase-merge": m.merge_style_rebase_merge,
  squash: m.merge_style_squash,
  "fast-forward-only": m.merge_style_fast_forward,
};

const FAILURE_TEXT: Record<MergeFailure, () => string> = {
  conflict: m.merge_failed_conflict,
  draft: m.merge_failed_draft,
  not_allowed: m.merge_failed_not_allowed,
  blocked: m.merge_failed_blocked,
  outdated: m.merge_failed_outdated,
  already_merged: m.merge_failed_already_merged,
  already_scheduled: m.merge_failed_already_scheduled,
  unknown: m.merge_failed_unknown,
};

function Checks({ state, items }: { state: CheckState; items: Check[] }) {
  return (
    <Row icon={CHECK_ICON[state].icon} className={CHECK_ICON[state].className}>
      <p className="font-medium">{CHECK_SUMMARY[state]()}</p>
      <ul className="flex flex-col gap-1.5">
        {items.map((check) => (
          <li key={check.context} className="flex items-center gap-2 text-sm">
            <span className={cn("shrink-0 [&_svg]:size-3.5", CHECK_ICON[check.state].className)}>
              {CHECK_ICON[check.state].icon}
            </span>
            <span className="font-medium">{check.context}</span>
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{check.description}</span>
            {check.url ? (
              <a
                href={check.url}
                rel="noopener noreferrer nofollow"
                className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                {m.checks_details()}
                <ExternalLink aria-hidden="true" className="size-3" />
                <span className="sr-only">{check.context}</span>
              </a>
            ) : null}
          </li>
        ))}
      </ul>
    </Row>
  );
}

/** Stand der Reviews: angeforderte Änderungen zuerst, sie blockieren in Forgejo je nach Schutzregel den Merge */
function Reviews({ reviews }: { reviews: Review[] }) {
  const { changesRequested, approved } = reviewVerdict(reviews);
  return (
    <>
      {changesRequested.length > 0 ? (
        <Row icon={<CircleX aria-hidden="true" />} className="text-deleted-foreground">
          <p className="font-medium">{m.merge_reviews_changes({ logins: changesRequested.join(", ") })}</p>
        </Row>
      ) : null}
      {approved.length > 0 ? (
        <Row icon={<CircleCheck aria-hidden="true" />} className="text-added-foreground">
          <p className="font-medium">{m.merge_reviews_approved({ logins: approved.join(", ") })}</p>
        </Row>
      ) : null}
      {changesRequested.length === 0 && approved.length === 0 ? (
        <Row icon={<CircleDot aria-hidden="true" />} className="text-muted-foreground">
          <p>{m.merge_reviews_none()}</p>
        </Row>
      ) : null}
    </>
  );
}

/**
 * Unter der Unterhaltung: Prüfungen am Kopf-Commit, ein geplanter Auto-Merge, ob der Branch hinter dem Ziel liegt, ob
 * sich mergen lässt, und mit Recht dazu die Varianten des Repos. Forgejo meldet Konflikte nur als `mergeable: false`,
 * ohne Dateien; gelöst werden sie in Forgejo oder lokal. Nach dem Merge steht hier das Zurücknehmen.
 */
export function MergePanel({ owner, repo, page }: { owner: string; repo: string; page: PullPage }) {
  const { issue: pull, checks } = page;
  const panel = useRef<HTMLElement>(null);
  const targeted = useLocation({ select: (location) => location.hash === MERGE_ANCHOR });
  // Vom Link im Kopf eines anderen Tabs: Der Router scrollt nur, Tastatur und Screenreader sollen mit
  useEffect(() => {
    if (targeted) panel.current?.focus();
  }, [targeted]);
  if (pull.merged) return page.canTriage ? <RevertRow owner={owner} repo={repo} page={page} /> : null;
  return (
    <section
      ref={panel}
      id={MERGE_ANCHOR}
      tabIndex={-1}
      aria-label={m.merge_panel_label()}
      className="scroll-mt-20 divide-y divide-border-subtle overflow-hidden rounded-xl border border-border bg-surface"
    >
      {checks.state ? <Checks state={checks.state} items={checks.items} /> : null}
      {pull.state === "open" ? <Reviews reviews={page.reviews} /> : null}
      {page.autoMerge ? (
        <AutoMergeRow
          owner={owner}
          repo={repo}
          number={pull.number}
          autoMerge={page.autoMerge}
          canCancel={page.canMerge}
        />
      ) : null}
      {page.behind ? <UpdateBranchRow owner={owner} repo={repo} page={page} /> : null}
      {pull.state === "closed" ? (
        <Row icon={<CircleX aria-hidden="true" />} className="text-muted-foreground">
          <p>{m.merge_closed()}</p>
        </Row>
      ) : pull.draft ? (
        <Row icon={<CircleDot aria-hidden="true" />} className="text-muted-foreground">
          <p className="font-medium">{m.merge_draft()}</p>
          <p className="text-muted-foreground">{m.merge_draft_text()}</p>
        </Row>
      ) : !pull.mergeable ? (
        <Row icon={<CircleAlert aria-hidden="true" />} className="text-warning-foreground">
          <p className="font-medium">{m.merge_conflict()}</p>
          <p className="text-muted-foreground">{m.merge_conflict_text()}</p>
          <div>
            <OpenInForgejo page={{ kind: "pull", owner, repo, number: pull.number }} label={m.resolve_in_forgejo()} />
          </div>
        </Row>
      ) : page.dependencies?.blockedBy.some((issue) => issue.state === "open") ? (
        // Forgejo mergt dann nicht und antwortet nur mit 405 „Please try again later“
        <Row icon={<CircleAlert aria-hidden="true" />} className="text-warning-foreground">
          <p className="font-medium">{m.merge_dependencies()}</p>
          <p className="text-muted-foreground">{m.merge_dependencies_text()}</p>
        </Row>
      ) : (
        <Row icon={<CircleCheck aria-hidden="true" />} className="text-added-foreground">
          <p className="font-medium">{m.merge_ready()}</p>
          {page.dependencies && page.dependencies.hidden > 0 ? (
            <p className="text-muted-foreground">{m.merge_dependencies_hidden()}</p>
          ) : null}
          {page.canMerge ? <MergeForm owner={owner} repo={repo} page={page} /> : null}
        </Row>
      )}
    </section>
  );
}

function MergeForm({ owner, repo, page }: { owner: string; repo: string; page: PullPage }) {
  const pull = page.issue;
  const refresh = usePullRefresh(owner, repo, pull.number);
  const styleId = useId();
  const [style, setStyle] = useState<MergeStyle>(page.defaultMergeStyle);
  const sameRepo = pull.head.exists && pull.head.owner === pull.base.owner && pull.head.repo === pull.base.repo;
  const [deleteBranch, setDeleteBranch] = useState(sameRepo && page.deleteBranchAfterMerge);
  // Ein Merge lässt sich kaum zurücknehmen: der erste Klick fragt nach, der zweite mergt
  const [confirming, setConfirming] = useState(false);
  const merge = useMutation({
    mutationFn: (whenChecksSucceed: boolean) =>
      mergePull({
        data: { owner, repo, number: pull.number, style, headCommitId: pull.head.sha, deleteBranch, whenChecksSucceed },
      }),
    // Auch nach einem Fehler neu laden: „bereits gemergt“ oder ein neuer Kopf ändern, was die Seite zeigen muss
    onSettled: refresh,
  });
  // Wie Forgejo: Auto-Merge nur, solange Prüfungen da und nicht alle grün sind (pull.tmpl, generalHideAutoMerge)
  const offerAutoMerge = !page.autoMerge && page.checks.state !== "" && page.checks.state !== "success";
  const failure = merge.data?.ok === false ? FAILURE_TEXT[merge.data.reason]() : null;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!confirming) setConfirming(true);
        else if (!merge.isPending) merge.mutate(false, { onSettled: () => setConfirming(false) });
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={styleId} className="sr-only">
          {m.merge_style()}
        </label>
        <select
          id={styleId}
          value={style}
          onChange={(event) => setStyle(event.target.value as MergeStyle)}
          className="h-8 rounded-md border border-border bg-surface px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {page.mergeStyles.map((option) => (
            <option key={option} value={option}>
              {STYLE_LABEL[option]()}
            </option>
          ))}
        </select>
        <Button type="submit" size="sm" disabled={merge.isPending}>
          <GitMerge aria-hidden="true" />
          {confirming ? m.merge_confirm() : m.merge_submit()}
        </Button>
        {confirming ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setConfirming(false)}>
            {m.action_cancel()}
          </Button>
        ) : offerAutoMerge ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={merge.isPending}
            onClick={() => merge.mutate(true)}
          >
            <Clock aria-hidden="true" />
            {m.merge_auto_submit()}
          </Button>
        ) : null}
      </div>
      {sameRepo ? (
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="accent-accent"
            checked={deleteBranch}
            onChange={(event) => setDeleteBranch(event.target.checked)}
          />
          {m.merge_delete_branch({ branch: pull.head.ref })}
        </label>
      ) : null}
      {failure || merge.isError ? (
        <p role="alert" className="text-deleted-foreground">
          {failure ?? mutationErrorText(merge.error)}
        </p>
      ) : null}
    </form>
  );
}
