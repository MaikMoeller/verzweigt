import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Notification } from "../../lib/notification-types.ts";
import { slugSchema } from "../../lib/schemas/settings.ts";
import type { Page } from "../../lib/types.ts";
import { currentSession } from "../auth/session.ts";
import { call, callNoContent, forgejo } from "../forgejo/client.ts";
import { toNotification } from "../notifications.ts";
import { unwrap, unwrapPage } from "./shared.ts";

const NOTIFICATION_LIMIT = 30;

const notificationListSchema = z.object({
  all: z.boolean().default(false),
  page: z.number().int().min(1).max(10_000).default(1),
});

async function requireSession() {
  if (!(await currentSession())) unwrap({ ok: false, error: "forbidden" });
}

/** Ungelesene (oder alle) Benachrichtigungen, die neuesten zuerst */
export const listNotifications = createServerFn({ method: "GET" })
  .validator(notificationListSchema)
  .handler(async ({ data }): Promise<Page<Notification>> => {
    await requireSession();
    const result = await call(() =>
      forgejo().GET("/notifications", {
        params: {
          query: {
            all: data.all,
            "status-types": data.all ? ["unread", "read", "pinned"] : ["unread", "pinned"],
            page: data.page,
            limit: NOTIFICATION_LIMIT,
          },
        },
      }),
    );
    const { data: items, total } = unwrapPage(result);
    return { items: items.map(toNotification), total, page: data.page, limit: NOTIFICATION_LIMIT };
  });

/** Zahl der ungelesenen Benachrichtigungen für die Seitenleiste; anonym 0 */
export const countUnread = createServerFn({ method: "GET" }).handler(async (): Promise<number> => {
  if (!(await currentSession())) return 0;
  const result = await call(() => forgejo().GET("/notifications/new"));
  return result.ok ? (result.data.new ?? 0) : 0;
});

const MARK_READ = { "to-status": "read" };

/**
 * Auf das Markieren antwortet Forgejo mit 205 und den geänderten Einträgen. Bun liest den Text einer 205 immer leer; der
 * Client scheitert daran, sobald Content-Length dabei ist (kurze Antworten). Er soll ihn deshalb nicht auswerten.
 */
const IGNORE_BODY = { parseAs: "stream" } as const;

export const markNotificationRead = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.number().int().min(1) }))
  .handler(async ({ data }): Promise<void> => {
    await requireSession();
    unwrap(
      await callNoContent(() =>
        forgejo().PATCH("/notifications/threads/{id}", {
          params: { path: { id: data.id }, query: MARK_READ },
          ...IGNORE_BODY,
        }),
      ),
    );
  });

/** Alle ungelesenen als gelesen markieren */
export const markAllNotificationsRead = createServerFn({ method: "POST" }).handler(async (): Promise<void> => {
  await requireSession();
  unwrap(await callNoContent(() => forgejo().PUT("/notifications", { params: { query: MARK_READ }, ...IGNORE_BODY })));
});

/** Alle ungelesenen eines Repos als gelesen markieren; Angeheftetes bleibt (ReadRepoNotifications, notify/repo.go) */
export const markRepoNotificationsRead = createServerFn({ method: "POST" })
  .validator(z.object({ owner: slugSchema, repo: slugSchema }))
  .handler(async ({ data }): Promise<void> => {
    await requireSession();
    unwrap(
      await callNoContent(() =>
        forgejo().PUT("/repos/{owner}/{repo}/notifications", {
          params: { path: data, query: MARK_READ },
          ...IGNORE_BODY,
        }),
      ),
    );
  });
