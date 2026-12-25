import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { RunHeader } from "~/components/actions/RunHeader.tsx";
import { RunJobs } from "~/components/actions/RunJobs.tsx";
import { selectJob } from "~/lib/action-types.ts";
import { toIssueNumber } from "~/lib/issue-search.ts";
import { optionalWhole, searchParams } from "~/lib/search-params.ts";
import { pageTitle } from "~/lib/title.ts";
import { actionRunQuery } from "~/queries/index.ts";

/** `job` ist die Stelle des Jobs im Lauf ab 0, wie in Forgejo (/actions/runs/{run}/jobs/{job}) */
const searchSchema = searchParams({ job: optionalWhole(0) });

/** Ein Lauf nach seiner Nummer im Repo, wie Forgejo sie in der URL nutzt (/actions/runs/{index}) */
export const Route = createFileRoute("/$owner/$repo/actions/runs/$run")({
  validateSearch: searchSchema,
  loader: async ({ context, params }) => {
    const number = toIssueNumber(params.run);
    if (number === null) throw notFound();
    const page = await context.queryClient.ensureQueryData(actionRunQuery({ ...params, number }));
    return { title: `${page.run.title || page.run.workflow} #${number}` };
  },
  head: ({ params, loaderData }) => pageTitle(loaderData?.title, `${params.owner}/${params.repo}`),
  component: RunPage,
});

function RunPage() {
  const { owner, repo, run } = Route.useParams();
  const search = Route.useSearch();
  const { data: page } = useSuspenseQuery(actionRunQuery({ owner, repo, number: toIssueNumber(run) ?? 0 }));
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <RunHeader owner={owner} repo={repo} page={page} />
      <RunJobs owner={owner} repo={repo} page={page} selected={selectJob(page.jobs, search.job)} />
    </div>
  );
}
