import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router";
import {
  Bell,
  Check,
  CheckCheck,
  CircleCheck,
  CircleDot,
  GitCommitHorizontal,
  GitPullRequest,
  Pin,
} from "lucide-react";
import { z } from "zod";
import { EmptyState } from "~/components/EmptyState.tsx";
import { MarkRepoRead } from "~/components/MarkRepoRead.tsx";
import { mutationErrorText } from "~/components/mutation-error.ts";
import { Pagination } from "~/components/Pagination.tsx";
import { RelativeTime } from "~/components/RelativeTime.tsx";
import { Button } from "~/components/ui/button.tsx";
import { segmentClass } from "~/components/ui/segmented.ts";
import { cn } from "~/lib/cn.ts";
import type { Notification } from "~/lib/notification-types.ts";
import { pageTitle } from "~/lib/title.ts";
import { m } from "~/paraglide/messages.js";
import { notificationsQuery } from "~/queries/index.ts";
import { requireViewer } from "~/queries/require-viewer.ts";
import {
  markAllNotificationsRead,
  markNotificationRead,
  markRepoNotificationsRead,
} from "~/server/fns/notifications.ts";

const searchSchema = z.object({
  all: z.boolean().default(false).catch(false),
  page: z.number().int().min(1).default(1).catch(1),
});

export const Route = createFileRoute("/notifications")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ all: false, page: 1 })] },
  beforeLoad: ({ context, location }) => requireViewer(context.queryClient, location.href),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(notificationsQuery(deps)),
  head: () => pageTitle(m.nav_notifications()),
  component: NotificationsPage,
});

function NotificationsPage() {
  const search = Route.useSearch();
  const client = useQueryClient();
  const { data } = useSuspenseQuery(notificationsQuery(search));
  const refresh = () => client.invalidateQueries({ queryKey: ["notifications"] });
  const markOne = useMutation({
    mutationFn: (id: number) => markNotificationRead({ data: { id } }),
    onSuccess: refresh,
  });
  const markAll = useMutation({ mutationFn: () => markAllNotificationsRead(), onSuccess: refresh });
  const markRepo = useMutation({
    mutationFn: (repo: { owner: string; repo: string }) => markRepoNotificationsRead({ data: repo }),
    onSuccess: refresh,
  });
  const error = markOne.error ?? markAll.error ?? markRepo.error;
  const tab = (all: boolean, label: string) => (
    <Link
      to="/notifications"
      search={{ all, page: 1 }}
      aria-current={search.all === all ? "page" : undefined}
      className={segmentClass(search.all === all)}
    >
      {label}
    </Link>
  );
  return (
    <div className="flex flex-col gap-5 px-6 pt-6 pb-12 md:px-9">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold">{m.nav_notifications()}</h1>
        <span className="flex-1" />
        <MarkRepoRead items={data.items} pending={markRepo.isPending} onMark={(repo) => markRepo.mutate(repo)} />
        <Button
          variant="outline"
          size="sm"
          disabled={markAll.isPending || !data.items.some((item) => item.unread)}
          onClick={() => markAll.mutate()}
        >
          <CheckCheck aria-hidden="true" />
          {m.notifications_mark_all()}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-deleted-foreground">
          {mutationErrorText(error)}
        </p>
      ) : null}
      <section className="overflow-hidden rounded-xl border border-border bg-surface">
        <nav aria-label={m.nav_notifications()} className="flex gap-2 border-b border-border px-3 py-2.5">
          {tab(false, m.notifications_unread())}
          {tab(true, m.notifications_all())}
        </nav>
        {data.items.length === 0 ? (
          <EmptyState
            icon={<Bell aria-hidden="true" />}
            title={m.notifications_empty()}
            text={search.all ? undefined : m.notifications_empty_text()}
          />
        ) : (
          <ul className="divide-y divide-border-subtle">
            {data.items.map((item) => (
              <NotificationRow
                key={item.id}
                item={item}
                pending={markOne.isPending && markOne.variables === item.id}
                onRead={() => markOne.mutate(item.id)}
              />
            ))}
          </ul>
        )}
      </section>
      <Pagination
        page={data.page}
        total={data.total}
        limit={data.limit}
        link={(page) => ({ to: "/notifications", search: { ...search, page } })}
      />
    </div>
  );
}

function NotificationIcon({ item }: { item: Notification }) {
  const className = cn("size-4 shrink-0", item.state === "open" ? "text-added-foreground" : "text-muted-foreground");
  if (item.type === "pull") return <GitPullRequest aria-hidden="true" className={className} />;
  if (item.type === "commit") return <GitCommitHorizontal aria-hidden="true" className={className} />;
  if (item.type === "issue")
    return item.state === "open" ? (
      <CircleDot aria-hidden="true" className={className} />
    ) : (
      <CircleCheck aria-hidden="true" className={className} />
    );
  return <Bell aria-hidden="true" className={className} />;
}

function NotificationRow({ item, pending, onRead }: { item: Notification; pending: boolean; onRead: () => void }) {
  const repoName = `${item.owner}/${item.repo}`;
  const link =
    item.number !== null
      ? ({
          to: "/$owner/$repo/issues/$number",
          params: { owner: item.owner, repo: item.repo, number: String(item.number) },
        } as const)
      : ({ to: "/$owner/$repo", params: { owner: item.owner, repo: item.repo } } as const);
  return (
    <li className={cn("flex items-center gap-3 px-4 py-3", item.unread ? "" : "text-muted-foreground")}>
      <span
        aria-hidden="true"
        className={cn("size-2 shrink-0 rounded-full", item.unread ? "bg-accent" : "bg-transparent")}
      />
      <NotificationIcon item={item} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-xs text-muted-foreground">
          {repoName}
          {item.number !== null ? ` #${item.number}` : ""}
        </span>
        <Link {...link} onClick={item.unread ? onRead : undefined} className="truncate font-medium hover:underline">
          {item.title}
          {item.unread ? <span className="sr-only"> ({m.notifications_unread()})</span> : null}
        </Link>
      </div>
      {item.pinned ? (
        <Pin aria-label={m.notifications_pinned()} role="img" className="size-4 text-muted-foreground" />
      ) : null}
      <span className="hidden text-xs text-muted-foreground sm:inline">
        <RelativeTime iso={item.updatedAt} />
      </span>
      {item.unread ? (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={m.notifications_mark_read({ title: item.title })}
          title={m.notifications_mark_read({ title: item.title })}
          disabled={pending}
          onClick={onRead}
        >
          <Check aria-hidden="true" />
        </Button>
      ) : (
        <span className="size-8" aria-hidden="true" />
      )}
    </li>
  );
}
