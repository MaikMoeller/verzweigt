import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, GitBranch, PackageOpen } from "lucide-react";
import { CloneButton } from "~/components/CloneButton.tsx";
import { CommitBar } from "~/components/CommitBar.tsx";
import { EmptyState } from "~/components/EmptyState.tsx";
import { GoToFile } from "~/components/FileFinder.tsx";
import { FileList } from "~/components/FileList.tsx";
import { NewFileLink } from "~/components/files/NewFileLink.tsx";
import { ForkSyncNotice, showsForkSync } from "~/components/forks/ForkSyncNotice.tsx";
import { Markdown } from "~/components/Markdown.tsx";
import { RefPicker } from "~/components/RefPicker.tsx";
import { RepoSidebar } from "~/components/RepoSidebar.tsx";
import { canEditFiles } from "~/lib/file-edit.ts";
import { pickReadme } from "~/lib/readme.ts";
import type { Repo } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { forkSyncQuery } from "~/queries/forks.ts";
import { latestCommitsQuery, readmeQuery, repoQuery, rootEntriesQuery } from "~/queries/index.ts";

export const Route = createFileRoute("/$owner/$repo/")({
  loader: async ({ context, params }) => {
    const { queryClient } = context;
    const repo = await queryClient.ensureQueryData(repoQuery(params));
    if (repo.empty) return;
    const key = { ...params, ref: repo.defaultBranch };
    const [entries] = await Promise.all([
      queryClient.ensureQueryData(rootEntriesQuery(key)),
      queryClient.ensureQueryData(latestCommitsQuery(key)),
      showsForkSync(repo) && queryClient.ensureQueryData(forkSyncQuery({ ...params, branch: repo.defaultBranch })),
    ]);
    const readme = pickReadme(entries.filter((e) => e.type === "file").map((e) => e.name));
    if (readme) await queryClient.ensureQueryData(readmeQuery({ ...key, name: readme }));
  },
  component: RepoOverview,
});

function RepoOverview() {
  const params = Route.useParams();
  const { data: repo } = useSuspenseQuery(repoQuery(params));
  if (repo.empty) return <EmptyRepo repo={repo} />;
  return <Overview repo={repo} />;
}

function EmptyRepo({ repo }: { repo: Repo }) {
  return (
    <div className="px-6 py-8 md:px-9">
      <div className="rounded-xl border border-border bg-surface">
        <EmptyState icon={<PackageOpen aria-hidden="true" />} title={m.repo_empty_title()} text={m.repo_empty_text()}>
          <div className="mt-2">
            <CloneButton https={repo.cloneUrl} ssh={repo.sshUrl} />
          </div>
        </EmptyState>
      </div>
    </div>
  );
}

function Overview({ repo }: { repo: Repo }) {
  const params = Route.useParams();
  const key = { owner: repo.owner, repo: repo.name, ref: repo.defaultBranch };
  const { data: entries } = useSuspenseQuery(rootEntriesQuery(key));
  const { data: latest } = useSuspenseQuery(latestCommitsQuery(key));
  const readmeName = pickReadme(entries.filter((e) => e.type === "file").map((e) => e.name));
  const current = { ref: repo.defaultBranch, kind: "branch" as const, commit: latest.items[0]?.sha ?? "" };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 px-6 pt-6 pb-12 md:px-9 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3">
          <RefPicker owner={repo.owner} repo={repo.name} current={current} path="" target="tree" />
          <Link
            to="/$owner/$repo/branches"
            params={{ owner: repo.owner, repo: repo.name }}
            className="flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"
          >
            <GitBranch aria-hidden="true" className="size-4" />
            {m.ref_branches()}
          </Link>
          <div className="ml-auto flex items-center gap-3">
            <GoToFile />
            {canEditFiles(repo) ? <NewFileLink owner={repo.owner} repo={repo.name} dir={repo.defaultBranch} /> : null}
          </div>
        </div>
        {/* Nach der URL: Beim nächsten Repo beginnt der Hinweis neu, nach dem Umbenennen bleibt seine Meldung */}
        <ForkSyncNotice key={`${params.owner}/${params.repo}`} repo={repo} />
        <section className="overflow-hidden rounded-xl border border-border bg-surface" aria-label={m.files()}>
          {latest.items[0] ? (
            <CommitBar owner={repo.owner} repo={repo.name} commit={latest.items[0]} historySplat={repo.defaultBranch} />
          ) : null}
          <FileList owner={repo.owner} repo={repo.name} gitRef={repo.defaultBranch} path="" entries={entries} />
        </section>
        {readmeName ? <Readme repo={repo} name={readmeName} /> : null}
      </div>
      <RepoSidebar repo={repo} commits={latest.items} />
    </div>
  );
}

function Readme({ repo, name }: { repo: Repo; name: string }) {
  const { data: readme } = useSuspenseQuery(
    readmeQuery({ owner: repo.owner, repo: repo.name, ref: repo.defaultBranch, name }),
  );
  if (!readme) return null;
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-surface" aria-labelledby="readme-heading">
      <h2
        id="readme-heading"
        className="flex items-center gap-2 border-b border-border px-4 py-3 font-mono text-[13px] font-semibold"
      >
        <BookOpen aria-hidden="true" className="size-4 text-muted-foreground" />
        {readme.name}
      </h2>
      <Markdown html={readme.html} className="px-8 py-7" />
    </section>
  );
}
