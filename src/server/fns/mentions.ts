import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Person } from "../../lib/types.ts";
import { currentSession } from "../auth/session.ts";
import { call, forgejo } from "../forgejo/client.ts";
import { sortedPersons, toIssueSummary } from "../issues.ts";
import { unwrap } from "./shared.ts";

/** Vorschläge im Editor, nur angemeldet: Personen nach `@`, Issues und Pull Requests nach `#` */

const name = z.string().min(1).max(100);
const schema = z.object({ owner: name, repo: name, q: z.string().max(40) });

const LIMIT = 8;

export type IssueSuggestion = Pick<
  ReturnType<typeof toIssueSummary>,
  "number" | "title" | "state" | "isPull" | "merged" | "draft"
>;

const requireSession = async () => {
  if (!(await currentSession())) unwrap({ ok: false, error: "forbidden" });
};

/** Zuerst, wer im Repo schreiben darf, danach alle, die Forgejo zum Namen findet */
export const suggestPersons = createServerFn({ method: "GET" })
  .validator(schema)
  .handler(async ({ data: { owner, repo, q } }): Promise<Person[]> => {
    await requireSession();
    const [members, found] = await Promise.all([
      call(() => forgejo().GET("/repos/{owner}/{repo}/assignees", { params: { path: { owner, repo } } })),
      q ? call(() => forgejo().GET("/users/search", { params: { query: { q, limit: LIMIT } } })) : null,
    ]);
    const needle = q.toLowerCase();
    const near = sortedPersons(members.ok ? members.data : []).filter(({ login }) =>
      login.toLowerCase().includes(needle),
    );
    const others = sortedPersons(found?.ok ? (found.data.data ?? []) : []);
    const known = new Set(near.map((person) => person.login));
    return [...near, ...others.filter((person) => !known.has(person.login))].slice(0, LIMIT);
  });

/** Zuletzt geänderte Issues und Pull Requests, mit Text die passenden; die Suche von Forgejo findet auch Nummern */
export const suggestIssues = createServerFn({ method: "GET" })
  .validator(schema)
  .handler(async ({ data: { owner, repo, q } }): Promise<IssueSuggestion[]> => {
    await requireSession();
    const result = await call(() =>
      forgejo().GET("/repos/{owner}/{repo}/issues", {
        params: { path: { owner, repo }, query: { q, state: "all", sort: "recentupdate", limit: LIMIT } },
      }),
    );
    return unwrap(result).map((issue) => {
      const { number, title, state, isPull, merged, draft } = toIssueSummary(issue);
      return { number, title, state, isPull, merged, draft };
    });
  });
