import type { Notification, NotificationType } from "../lib/notification-types.ts";
import type { components } from "./forgejo/schema.gen.ts";

type S = components["schemas"];

const TYPES: Record<string, NotificationType> = {
  Issue: "issue",
  Pull: "pull",
  Commit: "commit",
  Repository: "repository",
};

/** Nummer aus der API-Adresse des Subjekts, etwa …/repos/alice/demo/issues/5 oder …/pulls/5 */
export function subjectNumber(url: string): number | null {
  const match = /\/(?:issues|pulls)\/(\d+)$/.exec(url);
  return match ? Number(match[1]) : null;
}

/** Eine Benachrichtigung aus GET /notifications (Typen nach modules/structs/notifications.go) */
export function toNotification(thread: S["NotificationThread"]): Notification {
  const subject = thread.subject ?? {};
  const type = TYPES[subject.type ?? ""] ?? "repository";
  return {
    id: thread.id ?? 0,
    unread: thread.unread ?? false,
    pinned: thread.pinned ?? false,
    type,
    title: subject.title ?? "",
    state: subject.state ?? "",
    owner: thread.repository?.owner?.login ?? "",
    repo: thread.repository?.name ?? "",
    number: type === "issue" || type === "pull" ? subjectNumber(subject.url ?? "") : null,
    updatedAt: thread.updated_at ?? "",
  };
}
