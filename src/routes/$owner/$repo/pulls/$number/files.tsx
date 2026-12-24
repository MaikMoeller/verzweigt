import { SplitSide } from "@git-diff-view/react";
import { useQueries, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router";
import { MessageSquare, TriangleAlert } from "lucide-react";
import { DiffSummary, DiffTruncated, DiffViewSwitch } from "~/components/DiffNotices.tsx";
import { type DiffAnnotations, DiffViewer } from "~/components/DiffViewer.tsx";
import { commentEditor, issuePermissions } from "~/components/issue/permissions.ts";
import { DraftForm, LineNotesView } from "~/components/pull/LineNotes.tsx";
import { ReviewDialog } from "~/components/pull/ReviewDialog.tsx";
import { useReviewDrafts } from "~/components/pull/use-review-drafts.ts";
import { useViewedFiles } from "~/components/pull/use-viewed-files.ts";
import { Button } from "~/components/ui/button.tsx";
import { lineInPatch } from "~/lib/diff.ts";
import { toIssueNumber } from "~/lib/issue-search.ts";
import { type LineNotes, notesForFile, placeDrafts, threadFits } from "~/lib/review-drafts.ts";
import { oneOf, optionalOneOf, searchParams } from "~/lib/search-params.ts";
import type { DiffFile, ReviewThread } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { type DiffOrigin, filePatchQuery } from "~/queries/diff.ts";
import { pullFilesQuery, pullQuery, viewerQuery } from "~/queries/index.ts";

const searchSchema = searchParams({
  view: oneOf(["split", "unified"], "unified"),
  /** Gesetzt vom Knopf „Zustimmen“, wenn Entwürfe vorliegen: öffnet den Review-Dialog mit vorgewählter Zustimmung */
  review: optionalOneOf(["approve"]),
});

export const Route = createFileRoute("/$owner/$repo/pulls/$number/files")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ view: "unified" as const })] },
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(pullFilesQuery({ ...params, number: toIssueNumber(params.number) ?? 0 })),
  component: PullFiles,
});

/**
 * Geänderte Dateien mit Fäden am aktuellen Kopf. Angemeldet lassen sich Zeilen kommentieren: Die Kommentare sammeln
 * sich als Entwurf im Browser und gehen mit „Review absenden“ zusammen an Forgejo.
 */
function PullFiles() {
  const params = Route.useParams();
  const { view, review } = Route.useSearch();
  const navigate = Route.useNavigate();
  const number = toIssueNumber(params.number) ?? 0;
  const { data: page } = useSuspenseQuery(pullQuery({ ...params, number }));
  const { data: diff } = useSuspenseQuery(pullFilesQuery({ ...params, number }));
  const { data: viewer } = useSuspenseQuery(viewerQuery());
  const drafts = useReviewDrafts(params.owner, params.repo, number);
  const viewed = useViewedFiles(params.owner, params.repo, number, diff.files);
  const { isAuthor } = issuePermissions(page, viewer);
  const mayEdit = commentEditor(page, viewer);
  // Reviews nimmt Forgejo von jeder angemeldeten Person mit Leserecht, nicht im archivierten Repo
  const canReview = viewer !== null && !page.archived && !page.issue.merged && page.issue.state === "open";
  const origin = { owner: params.owner, repo: params.repo, sha: diff.headSha, pull: number };
  const patchOf = useKnownPatches(origin, diff.files);
  const elsewhere = countElsewhere(page.threads, diff.files, patchOf);
  const { placed, stray } = placeDrafts(
    diff.files.map((file) => ({ paths: pathsOf(file), patch: patchOf(file) })),
    drafts.drafts,
  );
  const annotate = (file: DiffFile): DiffAnnotations<LineNotes> => {
    const paths = pathsOf(file);
    const draft = (side: SplitSide, line: number, body: string) => {
      const which = side === SplitSide.old ? "old" : "new";
      drafts.add({ path: paths[which], side: which, line, text: lineInPatch(file.patch, which, line) ?? "", body });
    };
    return {
      extendData: notesForFile(paths, file.patch, page.threads, placed),
      diffViewAddWidget: canReview,
      renderWidgetLine: ({ side, lineNumber, onClose }) => (
        <div className="border-y border-border bg-background font-sans whitespace-normal">
          <DraftForm
            owner={params.owner}
            repo={params.repo}
            onSave={(body) => {
              draft(side, lineNumber, body);
              onClose();
            }}
            onCancel={onClose}
          />
        </div>
      ),
      renderExtendLine: ({ data, side, lineNumber }) => (
        <LineNotesView
          owner={params.owner}
          repo={params.repo}
          number={number}
          notes={data}
          canReview={canReview}
          mayEdit={mayEdit}
          onAdd={(body) => draft(side, lineNumber, body)}
          onEdit={drafts.edit}
          onRemove={drafts.remove}
        />
      ),
    };
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <DiffSummary stats={diff.stats} />
        {viewed.paths.size > 0 ? (
          <p role="status" className="text-muted-foreground">
            {m.diff_viewed_count({ viewed: viewed.paths.size, total: diff.files.length })}
          </p>
        ) : null}
        <DiffViewSwitch view={view} />
        {canReview ? (
          <ReviewDialog
            owner={params.owner}
            repo={params.repo}
            number={number}
            headSha={diff.headSha}
            isAuthor={isAuthor}
            drafts={placed}
            onSubmitted={() => drafts.removeAll(placed.map((draft) => draft.id))}
            requested={review === "approve" ? "APPROVED" : null}
            onRequestSeen={() =>
              void navigate({ search: (previous) => ({ ...previous, review: undefined }), replace: true })
            }
          />
        ) : null}
      </div>
      {canReview ? <p className="text-xs text-muted-foreground">{m.review_hint()}</p> : null}
      {stray.length > 0 ? (
        <StrayDrafts count={stray.length} onDiscard={() => drafts.removeAll(stray.map((draft) => draft.id))} />
      ) : null}
      {elsewhere > 0 ? (
        <p className="flex items-center gap-2 text-muted-foreground">
          <MessageSquare aria-hidden="true" className="size-4" />
          <Link to="/$owner/$repo/pulls/$number" params={params} className="hover:underline">
            {m.review_earlier_threads({ count: elsewhere })}
          </Link>
        </p>
      ) : null}
      <DiffTruncated truncated={diff.truncated} omitted={diff.omitted} />
      <DiffViewer origin={origin} files={diff.files} mode={view} annotate={annotate} viewed={viewed} />
    </div>
  );
}

// Die alte Seite einer umbenannten Datei hat in Forgejo den alten Pfad
const pathsOf = (file: DiffFile) => ({ old: file.oldName || file.newName, new: file.newName || file.oldName });

/** Patch je Datei, nachgeladene aus dem Cache, ohne selbst zu laden; null heißt: noch nicht geladen */
function useKnownPatches(origin: DiffOrigin, files: DiffFile[]): (file: DiffFile) => string | null {
  const deferred = files.filter((file) => file.deferred);
  const loaded = useQueries({
    queries: deferred.map((file) => ({ ...filePatchQuery(origin, file.newName), enabled: false })),
  });
  const patches = new Map(deferred.map((file, index) => [file.newName, loaded[index]?.data?.file?.patch ?? null]));
  return (file) => (file.deferred ? (patches.get(file.newName) ?? null) : file.patch);
}

/** Fäden, die nicht in den Diff passen; an Dateien, deren Patch noch nicht geladen ist, zählen sie nicht */
function countElsewhere(threads: ReviewThread[], files: DiffFile[], patchOf: (file: DiffFile) => string | null) {
  const patches = new Map(
    files.flatMap((file) => {
      const paths = pathsOf(file);
      return [
        [`old\u0000${paths.old}`, patchOf(file)],
        [`new\u0000${paths.new}`, patchOf(file)],
      ] as const;
    }),
  );
  return threads.filter((thread) => {
    const patch = patches.get(`${thread.side}\u0000${thread.path}`);
    return patch !== null && !threadFits(thread, patch ?? "");
  }).length;
}

/** Entwürfe, deren Zeile es nach einem Push nicht mehr gibt; sie gehen nicht mit dem Review hinaus */
function StrayDrafts({ count, onDiscard }: { count: number; onDiscard: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-warning px-4 py-3 text-warning-foreground">
      <TriangleAlert aria-hidden="true" className="size-4" />
      <p className="min-w-0 flex-1">{m.review_stray_drafts({ count })}</p>
      <Button variant="outline" size="sm" onClick={onDiscard}>
        {m.review_discard_stray()}
      </Button>
    </div>
  );
}
