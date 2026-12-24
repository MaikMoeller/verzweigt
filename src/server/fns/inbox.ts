import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { INBOX_GROUPS } from "../../lib/inbox.ts";
import type { Inbox } from "../../lib/pull-list-types.ts";
import { currentSession } from "../auth/session.ts";
import { loadInbox, loadOrgs } from "../inbox.ts";
import { ISSUE_LIMIT } from "../issue-list.ts";
import { unwrap } from "./shared.ts";

export const inboxSchema = z.object({
  group: z.enum(INBOX_GROUPS).default("review"),
  owner: z.string().max(100).default(""),
  page: z.number().int().min(1).max(10_000).default(1),
});

/**
 * Inbox der angemeldeten Person: offene Pull Requests aller Repos mit angefordertem Review, eigene oder alle, optional
 * nur die eines Besitzers; je Zeile Prüfungen, Konflikt, Reviews und Größe wie in der Liste eines Repos
 */
export const listInbox = createServerFn({ method: "GET" })
  .validator(inboxSchema)
  .handler(async ({ data }): Promise<Inbox> => {
    const session = await currentSession();
    if (!session) unwrap({ ok: false, error: "forbidden" });
    const [{ items, total }, orgs] = await Promise.all([loadInbox({ ...data, limit: ISSUE_LIMIT }), loadOrgs()]);
    return { items, total, page: data.page, limit: ISSUE_LIMIT, orgs };
  });
