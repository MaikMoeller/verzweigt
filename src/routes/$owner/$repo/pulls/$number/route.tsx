import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, isNotFound, notFound, Outlet, redirect } from "@tanstack/react-router";
import { IssueHeader } from "~/components/issue/IssueHeader.tsx";
import { issuePermissions } from "~/components/issue/permissions.ts";
import { ApproveButton } from "~/components/pull/ApproveButton.tsx";
import { MergeStatus } from "~/components/pull/MergeStatus.tsx";
import { PullSummary } from "~/components/pull/PullSummary.tsx";
import { PullTabs } from "~/components/pull/PullTabs.tsx";
import { toIssueNumber } from "~/lib/issue-search.ts";
import { quickApproval } from "~/lib/reviews.ts";
import { pageTitle } from "~/lib/title.ts";
import { issueQuery, pullQuery, viewerQuery } from "~/queries/index.ts";

/** Rahmen eines Pull Requests: Titel mit „Zustimmen“, Branches und Tabs; darunter Unterhaltung, Commits oder Dateien */
export const Route = createFileRoute("/$owner/$repo/pulls/$number")({
  loader: async ({ context, params }) => {
    const number = toIssueNumber(params.number);
    if (number === null) throw notFound();
    const page = await context.queryClient.ensureQueryData(pullQuery({ ...params, number })).catch(async (error) => {
      if (!isNotFound(error)) throw error;
      // Wie Forgejo: Ist die Nummer ein Issue, dorthin; `!3` im Text verlinkt immer auf /pulls
      const { issue } = await context.queryClient.ensureQueryData(issueQuery({ ...params, number }));
      if (issue.isPull) throw error;
      throw redirect({ to: "/$owner/$repo/issues/$number", params });
    });
    return { title: `${page.issue.title} #${number}` };
  },
  head: ({ params, loaderData }) => pageTitle(loaderData?.title, `${params.owner}/${params.repo}`),
  component: PullLayout,
});

function PullLayout() {
  const { owner, repo, number } = Route.useParams();
  const { data: page } = useSuspenseQuery(pullQuery({ owner, repo, number: toIssueNumber(number) ?? 0 }));
  const { data: viewer } = useSuspenseQuery(viewerQuery());
  const { canEditIssue } = issuePermissions(page, viewer);
  return (
    // Wie bei Issues: Entwürfe und Meldungen gehen nicht zum nächsten mit
    <div key={`${owner}/${repo}#${number}`} className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <IssueHeader
        owner={owner}
        repo={repo}
        issue={page.issue}
        canEdit={canEditIssue}
        summary={<PullSummary pull={page.issue} />}
        actions={
          <ApproveButton
            owner={owner}
            repo={repo}
            number={page.issue.number}
            headSha={page.issue.head.sha}
            state={quickApproval(page, viewer?.login ?? null)}
          />
        }
      />
      <MergeStatus owner={owner} repo={repo} page={page} />
      <PullTabs owner={owner} repo={repo} pull={page.issue} />
      <Outlet />
    </div>
  );
}
